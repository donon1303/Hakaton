"""Task workflow, copyable agent instructions and human-approved priority changes."""

from datetime import UTC, datetime
from typing import Annotated, Literal

from fastapi import APIRouter
from pydantic import BaseModel, ConfigDict, Field, HttpUrl, model_validator
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.access import Actor, Db, can_read_decision, fail, member
from app.models import ChangeProposal, Decision, Event, Project, Task, TaskDependency, TaskSubmission
from app.schemas import Source, TaskInfo, TaskStatus
from app.views import decision_view, task_view


router = APIRouter(tags=["Tasks and proposals"])
Priority = Literal["low", "normal", "medium", "high"]
Text = Annotated[str, Field(min_length=1, max_length=12000)]
TRANSITIONS = {
    "planned": {"ready"},
    "blocked": set(),
    "ready": {"in_progress"},
    "in_progress": {"review"},
    "review": {"done", "in_progress"},
    "done": set(),
}


class RequestModel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class TaskPatch(RequestModel):
    status: TaskStatus | None = None
    result: Text | None = None

    @model_validator(mode="after")
    def require_change(self):
        if self.status is None and self.result is None:
            raise ValueError("Укажите статус или результат")
        return self


class SubmissionInput(RequestModel):
    description: Text | None = None
    commitUrl: HttpUrl | None = None
    pullRequestUrl: HttpUrl | None = None
    comment: Text | None = None

    @model_validator(mode="after")
    def require_material(self):
        if not (self.description or self.commitUrl or self.pullRequestUrl):
            raise ValueError("Укажите описание результата или ссылку")
        return self


class SubmissionResponse(BaseModel):
    id: str
    taskId: str
    submittedBy: str
    description: str
    commitUrl: str | None
    pullRequestUrl: str | None
    comment: str | None
    status: str
    createdAt: datetime


class PriorityChange(RequestModel):
    taskId: Annotated[str, Field(min_length=1, max_length=128)]
    priority: Priority


class ProposalInput(RequestModel):
    changeType: Literal["taskPriority"]
    payload: PriorityChange


class ProposalResponse(ProposalInput):
    id: str
    projectId: str
    proposedBy: str
    status: str
    confirmedBy: str | None
    createdAt: datetime
    appliedAt: datetime | None


class AgentBrief(BaseModel):
    taskId: str
    goal: str
    sources: list[Source]
    constraints: list[str]
    acceptanceCriteria: list[str]
    promptText: str


def lock_project(db: Session, project_id: str) -> None:
    """Order project mutations, including confirmations and task dependency updates.

    The UPDATE takes a write lock in SQLite and a row lock in PostgreSQL.
    Refresh objects read during permission checks before applying transitions.
    """
    db.execute(update(Project).where(Project.id == project_id).values(id=Project.id))
    db.expire_all()


def dependencies_satisfied(db: Session, task: Task) -> bool:
    dependencies = db.scalars(select(TaskDependency).where(TaskDependency.task_id == task.id))
    for requirement in dependencies:
        if requirement.decision_id is not None:
            decision = db.get(Decision, requirement.decision_id)
            if not decision or decision.project_id != task.project_id or decision.status != "confirmed":
                return False
        else:
            prior = db.get(Task, requirement.depends_on_task_id)
            if not prior or prior.project_id != task.project_id or prior.status != "done":
                return False
    return True


def unlock_dependents(db: Session, project_id: str, *, decision_id: str | None = None,
                      completed_task_id: str | None = None) -> list[str]:
    """Caller holds the project lock. Only release tasks after their final blocker closes."""
    if (decision_id is None) == (completed_task_id is None):
        raise ValueError("Pass exactly one resolved dependency")
    trigger = (TaskDependency.decision_id == decision_id if decision_id is not None
               else TaskDependency.depends_on_task_id == completed_task_id)
    candidates = db.scalars(select(Task).join(TaskDependency, TaskDependency.task_id == Task.id)
                            .where(Task.project_id == project_id, Task.status == "blocked", trigger)
                            .order_by(Task.id)).unique()
    released = []
    for task in candidates:
        if dependencies_satisfied(db, task):
            task.status = "ready"
            task.unblocked_by = decision_id
            released.append(task.id)
    return released


def project_task(db, task_id, actor):
    task = db.get(Task, task_id)
    if task is None:
        fail(404, "TASK_NOT_FOUND", "Задача не найдена")
    return task, member(db, task.project_id, actor.id)


def require_assignee(task, actor):
    if task.assignee_id != actor.id:
        fail(403, "TASK_WRITE_FORBIDDEN", "Изменить задачу или сдать результат может её исполнитель")


@router.get("/projects/{projectId}/tasks", response_model=list[TaskInfo])
def list_tasks(projectId: str, db: Db, actor: Actor):
    membership = member(db, projectId, actor.id)
    rows = db.scalars(select(Task).where(Task.project_id == projectId).order_by(Task.id))
    return [task_view(db, task, actor, membership) for task in rows]


@router.get("/tasks/{taskId}", response_model=TaskInfo)
def get_task(taskId: str, db: Db, actor: Actor):
    task, membership = project_task(db, taskId, actor)
    return task_view(db, task, actor, membership)


@router.patch("/tasks/{taskId}", response_model=TaskInfo)
def patch_task(taskId: str, body: TaskPatch, db: Db, actor: Actor):
    task, membership = project_task(db, taskId, actor)
    lock_project(db, task.project_id)
    require_assignee(task, actor)
    if body.status is not None and body.status != task.status:
        if body.status not in TRANSITIONS[task.status] or (
            body.status == "ready" and not dependencies_satisfied(db, task)
        ):
            fail(409, "INVALID_TASK_TRANSITION", "Этот переход статуса задачи недоступен")
        task.status = body.status
        if body.status == "done":
            db.flush()
            unlock_dependents(db, task.project_id, completed_task_id=task.id)
        db.add(Event(project_id=task.project_id, event_type="task_status_changed", actor_id=actor.id,
                     entity_type="task", entity_id=task.id, payload={"status": task.status},
                     visibility="project"))
    if body.result is not None:
        task.result = body.result
    db.commit()
    return task_view(db, task, actor, membership)


@router.post("/tasks/{taskId}/agent-brief", response_model=AgentBrief)
def agent_brief(taskId: str, db: Db, actor: Actor):
    task, membership = project_task(db, taskId, actor)
    project = db.get(Project, task.project_id)
    linked = db.scalars(select(Decision).join(TaskDependency, TaskDependency.decision_id == Decision.id)
                        .where(TaskDependency.task_id == task.id, Decision.project_id == task.project_id)
                        .order_by(Decision.id)).unique()
    decisions = []
    sources = {}
    for decision in linked:
        if can_read_decision(decision, actor, membership):
            view = decision_view(db, decision, actor, membership)
            decisions.append(f"{decision.id} [{decision.status}] {decision.title}. {decision.description}")
            if source := view.get("document"):
                sources[source["id"]] = source

    constraints = task.constraints or ["Согласуйте изменения объёма задачи с командой."]
    source_lines = [f"{source['title']} — {source['url']}" for source in sources.values()]
    lines = [
        f"Задача {task.id}. {task.title}",
        task.description,
        f"Проект {project.name}. {project.description}",
        f"Этап проекта: {project.stage}. Уровень участника: {actor.skill_level}.",
        f"Следующий шаг: {task.next_step}",
        "Связанные решения:",
        *(decisions or ["Доступных решений пока нет."]),
        "Источники:",
        *(source_lines or ["Доступных источников пока нет."]),
        "Ограничения:",
        *constraints,
        "Критерии приёмки:",
        *task.acceptance_criteria,
        "Приложите результат и опишите, как проверили каждый критерий.",
    ]
    return AgentBrief(taskId=task.id, goal=task.title, sources=list(sources.values()),
                      constraints=constraints,
                      acceptanceCriteria=task.acceptance_criteria, promptText="\n".join(lines))


def submission_view(row: TaskSubmission) -> SubmissionResponse:
    return SubmissionResponse(id=row.id, taskId=row.task_id, submittedBy=row.submitted_by,
                              description=row.description, commitUrl=row.commit_url,
                              pullRequestUrl=row.pull_request_url, comment=row.comment,
                              status=row.status, createdAt=row.created_at)


@router.post("/tasks/{taskId}/submissions", status_code=201, response_model=SubmissionResponse)
def submit_task(taskId: str, body: SubmissionInput, db: Db, actor: Actor):
    task, _ = project_task(db, taskId, actor)
    require_assignee(task, actor)
    row = TaskSubmission(task_id=task.id, submitted_by=actor.id,
                         description=body.description or "", comment=body.comment,
                         commit_url=str(body.commitUrl) if body.commitUrl else None,
                         pull_request_url=str(body.pullRequestUrl) if body.pullRequestUrl else None,
                         status="submitted")
    db.add(row)
    db.commit()
    return submission_view(row)


@router.get("/tasks/{taskId}/submissions", response_model=list[SubmissionResponse])
def list_submissions(taskId: str, db: Db, actor: Actor):
    task, _ = project_task(db, taskId, actor)
    rows = db.scalars(select(TaskSubmission).where(TaskSubmission.task_id == task.id)
                      .order_by(TaskSubmission.created_at, TaskSubmission.id))
    return [submission_view(row) for row in rows]


def proposal_view(row: ChangeProposal) -> ProposalResponse:
    return ProposalResponse(id=row.id, projectId=row.project_id, proposedBy=row.proposed_by,
                            changeType=row.change_type, payload=row.payload, status=row.status,
                            confirmedBy=row.confirmed_by, createdAt=row.created_at, appliedAt=row.applied_at)


def proposal_target(db, project_id, task_id):
    task = db.get(Task, task_id)
    if task is None or task.project_id != project_id:
        fail(404, "TASK_NOT_FOUND", "Задача не найдена в проекте")
    return task


@router.post("/projects/{projectId}/proposals", status_code=201, response_model=ProposalResponse)
def propose(projectId: str, body: ProposalInput, db: Db, actor: Actor):
    member(db, projectId, actor.id)
    proposal_target(db, projectId, body.payload.taskId)
    proposal = ChangeProposal(project_id=projectId, proposed_by=actor.id,
                              change_type=body.changeType, payload=body.payload.model_dump(), status="pending")
    db.add(proposal)
    db.commit()
    return proposal_view(proposal)


@router.post("/proposals/{proposalId}/confirm", response_model=ProposalResponse)
def confirm_proposal(proposalId: str, db: Db, actor: Actor):
    proposal = db.get(ChangeProposal, proposalId)
    if proposal is None:
        fail(404, "PROPOSAL_NOT_FOUND", "Предложение не найдено")
    membership = member(db, proposal.project_id, actor.id)
    if "confirm_proposal" not in membership.permissions:
        fail(403, "PROPOSAL_CONFIRMATION_FORBIDDEN", "Участник не может подтверждать предложения")
    lock_project(db, proposal.project_id)
    if proposal.status == "applied":
        return proposal_view(proposal)
    if proposal.status != "pending" or proposal.change_type != "taskPriority":
        fail(409, "INVALID_PROPOSAL_STATE", "Это предложение нельзя применить")
    change = PriorityChange.model_validate(proposal.payload)
    target = proposal_target(db, proposal.project_id, change.taskId)
    target.priority = change.priority
    proposal.confirmed_by = actor.id
    proposal.status = "applied"
    proposal.applied_at = datetime.now(UTC)
    db.add(Event(project_id=proposal.project_id, event_type="proposal_applied", actor_id=actor.id,
                 entity_type="proposal", entity_id=proposal.id, payload={"taskId": target.id},
                 visibility="project", deduplication_key=f"proposal-applied:{proposal.id}"))
    db.commit()
    return proposal_view(proposal)
