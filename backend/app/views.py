"""Project-scoped representations shared by HTTP routes and the AI context builder."""
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.access import can_read_decision, can_read_document
from app.models import Decision, Document, Project, ProjectMember, Sprint, SprintMilestone, Task, TaskDependency, User

STATUS_LABELS = {
    "planned": "Запланирована", "blocked": "Заблокирована", "ready": "Готова к работе",
    "in_progress": "В работе", "review": "На проверке", "done": "Выполнена",
}


def iso(value: datetime | None) -> str | None:
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=UTC)
    return value.isoformat()


def user_view(user: User) -> dict:
    return {"id": user.id, "name": user.name, "profileLabel": user.profile_label}


def person(user: User) -> dict:
    return {"id": user.id, "name": user.name}


def project_view(project: Project) -> dict:
    return {"id": project.id, "name": project.name, "description": project.description,
            "stage": project.stage, "createdAt": iso(project.created_at)}


def sprint_view(db: Session, project_id: str) -> dict | None:
    sprint = db.scalar(select(Sprint).where(Sprint.project_id == project_id, Sprint.status == "active")
                       .order_by(Sprint.number.desc()).limit(1))
    if sprint is None:
        return None
    milestones = db.scalars(select(SprintMilestone).where(SprintMilestone.sprint_id == sprint.id)
                            .order_by(SprintMilestone.position))
    return {"id": sprint.id, "number": sprint.number, "title": sprint.title, "status": sprint.status,
            "startsAt": iso(sprint.starts_at), "endsAt": iso(sprint.ends_at),
            "milestones": [{"title": step.title, "state": step.state} for step in milestones]}


def source_view(document: Document) -> dict:
    return {"id": document.id, "title": document.title, "url": f"/api/documents/{document.id}"}


def decision_view(db: Session, decision: Decision, user: User, membership: ProjectMember) -> dict:
    document = db.get(Document, decision.document_id) if decision.document_id else None
    source = None
    if document and document.project_id == membership.project_id and can_read_document(document, user):
        source = source_view(document)
    related = db.scalars(select(Task.id).join(TaskDependency, TaskDependency.task_id == Task.id)
                         .where(TaskDependency.decision_id == decision.id, Task.project_id == decision.project_id)
                         .order_by(Task.id))
    return {"id": decision.id, "title": decision.title, "description": decision.description,
            "reason": decision.reason, "status": decision.status, "author": person(db.get(User, decision.author_id)),
            "createdAt": iso(decision.created_at), "confirmedAt": iso(decision.confirmed_at),
            "document": source, "relatedTaskIds": list(related)}


def task_view(db: Session, task: Task, user: User, membership: ProjectMember) -> dict:
    depends_on = []
    unblocked_by = None
    because = None
    for dep in db.scalars(select(TaskDependency).where(TaskDependency.task_id == task.id).order_by(TaskDependency.id)):
        if dep.decision_id:
            decision = db.get(Decision, dep.decision_id)
            if decision and can_read_decision(decision, user, membership):
                depends_on.append(decision.id)
                if decision.id == task.unblocked_by and decision.status == "confirmed":
                    unblocked_by = decision.id
                    because = f"Подтверждено решение {decision.id} «{decision.title}»"
        else:
            prerequisite = db.get(Task, dep.depends_on_task_id)
            if prerequisite and prerequisite.project_id == task.project_id:
                depends_on.append(prerequisite.id)
    assignee = db.get(User, task.assignee_id) if task.assignee_id else None
    label = "Разблокирована" if task.status == "ready" and unblocked_by else STATUS_LABELS[task.status]
    return {"id": task.id, "projectId": task.project_id, "sprintId": task.sprint_id, "title": task.title,
            "description": task.description, "assignee": person(assignee) if assignee else None, "status": task.status,
            "statusLabel": label, "priority": task.priority, "deadline": iso(task.deadline),
            "dependsOn": depends_on, "unblockedBy": unblocked_by, "availableBecause": because,
            "nextStep": task.next_step, "acceptanceCriteria": task.acceptance_criteria, "result": task.result,
            "createdAt": iso(task.created_at), "updatedAt": iso(task.updated_at)}
