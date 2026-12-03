"""Decision lifecycle and the per-member project event feed."""

from typing import Annotated, Literal

from fastapi import APIRouter, Header
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import case, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, load_only

from app.access import Actor, Db, can_read_decision, can_read_document, fail, member
from app.models import (
    Decision, DecisionConfirmation, Document, Event, Project, ProjectMember, Sprint,
    SprintMilestone, Task, TaskDependency, User, UserEventCursor, utcnow,
)
from app.tasks import lock_project, unlock_dependents
from app.schemas import DecisionInfo, Recap
from app.views import decision_view, iso, person, project_view, sprint_view, task_view, user_view

router = APIRouter(tags=["Решения и сводка"])


class DraftInput(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    title: str = Field(min_length=1, max_length=200)
    description: str = Field(min_length=1, max_length=12000)
    reason: str | None = Field(default=None, max_length=4000)
    document_id: str | None = Field(default=None, alias="documentId", min_length=1, max_length=80)


class ReadPosition(BaseModel):
    model_config = ConfigDict(extra="forbid")
    through_event_id: int = Field(alias="throughEventId", ge=0, le=2**63 - 1, strict=True)


class ConfirmationReceipt(BaseModel):
    id: str
    status: Literal["confirmed"] = "confirmed"
    confirmedAt: str
    confirmationId: str
    eventId: str
    unblockedTaskIds: list[str]


def existing_decision(db: Session, decision_id: str) -> Decision:
    decision = db.get(Decision, decision_id)
    if decision is None:
        fail(404, "DECISION_NOT_FOUND", "Решение не найдено")
    return decision


@router.post("/projects/{projectId}/decisions", status_code=201, response_model=DecisionInfo)
def create_draft(projectId: str, data: DraftInput, db: Db, actor: Actor) -> dict:
    membership = member(db, projectId, actor.id)
    if "create_decision" not in membership.permissions:
        fail(403, "DECISION_CREATE_FORBIDDEN", "Нет права создавать решения")
    if data.document_id:
        doc = db.get(Document, data.document_id)
        if doc is None or doc.project_id != projectId or not can_read_document(doc, actor):
            fail(404, "DOCUMENT_NOT_FOUND", "Документ не найден")
    decision = Decision(project_id=projectId, author_id=actor.id, status="draft", **data.model_dump())
    db.add(decision)
    db.commit()
    return decision_view(db, decision, actor, membership)


@router.get("/decisions/{decisionId}", response_model=DecisionInfo)
def get_decision(decisionId: str, db: Db, actor: Actor) -> dict:
    decision = existing_decision(db, decisionId)
    membership = member(db, decision.project_id, actor.id)
    if not can_read_decision(decision, actor, membership):
        fail(404, "DECISION_NOT_FOUND", "Решение не найдено")
    return decision_view(db, decision, actor, membership)


def advance_milestones(db: Session, decision: Decision) -> None:
    linked = db.scalars(select(SprintMilestone).join(Sprint).where(
        Sprint.project_id == decision.project_id, SprintMilestone.decision_id == decision.id
    )).all()
    for step in linked:
        step.state = "done"
    for sprint_id in {step.sprint_id for step in linked}:
        steps = db.scalars(select(SprintMilestone).where(
            SprintMilestone.sprint_id == sprint_id
        ).order_by(SprintMilestone.position)).all()
        if not any(step.state == "current" for step in steps):
            next_step = next((step for step in steps if step.state == "pending"), None)
            if next_step:
                next_step.state = "current"


def receipt(confirmation: DecisionConfirmation, event: Event) -> ConfirmationReceipt:
    return ConfirmationReceipt(id=confirmation.decision_id, confirmedAt=iso(confirmation.created_at),
                               confirmationId=confirmation.id, eventId=f"event-{event.id}",
                               unblockedTaskIds=event.payload["unblockedTaskIds"])


@router.post("/decisions/{decisionId}/confirm")
def confirm_decision(
    decisionId: str, db: Db, actor: Actor,
    key: Annotated[str, Header(alias="Idempotency-Key", min_length=1, max_length=200)],
) -> ConfirmationReceipt:
    decision = existing_decision(db, decisionId)
    membership = member(db, decision.project_id, actor.id)
    if "confirm_decision" not in membership.permissions:
        fail(403, "DECISION_CONFIRMATION_FORBIDDEN", "Нет права подтверждать решения")

    lock_project(db, decision.project_id)
    dedup_key = f"decision_confirmed:{decision.id}"
    prior_key = select(DecisionConfirmation).where(
        DecisionConfirmation.participant_id == actor.id, DecisionConfirmation.idempotency_key == key,
    )
    prior = db.scalar(prior_key)
    if prior is not None:
        if prior.decision_id != decision.id:
            fail(409, "IDEMPOTENCY_CONFLICT", "Ключ уже использован для другого решения")
        event = db.scalars(select(Event).where(Event.deduplication_key == dedup_key)).one()
        return receipt(prior, event)
    if decision.status == "confirmed":
        fail(409, "DECISION_ALREADY_CONFIRMED", "Решение уже подтверждено")
    if decision.status == "rejected":
        fail(409, "DECISION_ALREADY_REJECTED", "Решение отклонено")

    when = utcnow()
    decision.status = "confirmed"
    decision.confirmed_at = when
    confirmation = DecisionConfirmation(decision_id=decision.id, participant_id=actor.id,
                                        idempotency_key=key, created_at=when)
    db.add(confirmation)
    try:
        db.flush()
    except IntegrityError:
        # A participant can concurrently reuse one key in two different projects.
        db.rollback()
        if db.scalar(prior_key) is not None:
            fail(409, "IDEMPOTENCY_CONFLICT", "Ключ уже использован для другого решения")
        raise
    unlocked = unlock_dependents(db, decision.project_id, decision_id=decision.id)
    advance_milestones(db, decision)
    event = Event(project_id=decision.project_id, actor_id=actor.id, entity_type="decision",
                  entity_id=decision.id, event_type="decision_confirmed", visibility="project",
                  deduplication_key=dedup_key, payload={"unblockedTaskIds": unlocked}, created_at=when)
    db.add(event)
    db.commit()
    return receipt(confirmation, event)


def visible_events(project_id: str, actor: User, membership: ProjectMember):
    """Keep the same visibility predicate for listing and acknowledging events."""
    readable_decisions = select(Decision.id).where(Decision.project_id == project_id)
    if "confirm_decision" not in membership.permissions:
        readable_decisions = readable_decisions.where(or_(
            Decision.status == "confirmed", Decision.author_id == actor.id,
        ))
    readable_documents = select(Document.id).where(
        Document.project_id == project_id, or_(Document.visibility == "project", Document.owner_id == actor.id)
    )
    return select(Event).where(
        Event.project_id == project_id,
        or_(Event.visibility == "project", Event.owner_id == actor.id),
        or_(Event.entity_type != "decision", Event.entity_id.in_(readable_decisions)),
        or_(Event.entity_type != "document", Event.entity_id.in_(readable_documents)),
    )


def change_view(event: Event, decision: Decision | None) -> dict:
    labels = {
        "task_status_changed": ("taskStatusChanged", "Изменился статус задачи"),
        "proposal_applied": ("proposalApplied", "Применено предложение команды"),
    }
    kind, title = labels.get(event.event_type, ("projectUpdated", "Обновление проекта"))
    if decision:
        kind, title = "decisionConfirmed", f"Согласовано решение «{decision.title}»"
    change = {"id": f"event-{event.id}", "type": kind, "title": title, "createdAt": iso(event.created_at)}
    if decision:
        change["decisionId"] = decision.id
    return change


def dependency_graph(change: dict | None, decision: Decision | None, task: dict | None) -> dict:
    nodes, edges = [], []
    if change and decision:
        nodes.append({"id": change["id"], "type": "change", "label": "Изменение", "summary": change["title"]})
        nodes.append({"id": decision.id, "type": "decision", "label": "Решение", "summary": decision.title})
        edges.append({"from": change["id"], "to": decision.id})
        if task and task["unblockedBy"] == decision.id:
            nodes.append({"id": task["id"], "type": "task", "label": f"Задача {task['id']}",
                          "summary": task["statusLabel"]})
            edges.append({"from": decision.id, "to": task["id"]})
    return {"nodes": nodes, "edges": edges}


def briefing_view(db: Session, project_id: str, actor: User, changes: list[dict], focus: dict | None):
    if changes:
        return {"status": "ready", "unreadEventCount": len(changes), "summary": (focus or changes[0])["title"]}
    # Expose only the person responsible for a blocker; the draft content stays private.
    responsible = db.scalar(select(User).join(Decision, Decision.author_id == User.id)
                            .join(TaskDependency, TaskDependency.decision_id == Decision.id)
                            .join(Task, Task.id == TaskDependency.task_id)
                            .where(Decision.project_id == project_id, Decision.status.in_(("draft", "proposed")),
                                   Task.project_id == project_id, Task.assignee_id == actor.id, Task.status == "blocked")
                            .order_by(Task.id, Decision.id).limit(1))
    if responsible:
        return {"status": "needsClarification", "unreadEventCount": 0, "summary": "Для задачи требуется согласование.",
                "responsible": person(responsible)}
    return {"status": "empty", "unreadEventCount": 0, "summary": None}


@router.get("/projects/{projectId}/recap", response_model=Recap, response_model_exclude_unset=True)
def get_recap(projectId: str, db: Db, actor: Actor) -> dict:
    membership = member(db, projectId, actor.id)
    cursor = db.get(UserEventCursor, (projectId, actor.id))
    after = cursor.last_seen_event_id if cursor else 0
    events = db.scalars(visible_events(projectId, actor, membership).where(Event.id > after)
                        .options(load_only(Event.id, Event.event_type, Event.entity_type, Event.entity_id,
                                           Event.created_at)).order_by(Event.id.desc())).all()
    ids = [e.entity_id for e in events if e.entity_type == "decision" and e.event_type == "decision_confirmed"]
    decisions = {d.id: d for d in db.scalars(select(Decision).where(
        Decision.project_id == projectId, Decision.status == "confirmed", Decision.id.in_(ids)
    ))}
    changes = [change_view(e, decisions.get(e.entity_id) if e.event_type == "decision_confirmed" else None)
               for e in events]
    ready_task = db.scalar(select(Task).where(Task.project_id == projectId, Task.assignee_id == actor.id,
                                             Task.status == "ready").order_by(
        case((Task.unblocked_by.in_(ids), 0), else_=1),
        case((Task.priority == "high", 0), else_=1), Task.deadline.asc().nulls_last(), Task.id,
    ).limit(1))
    task = task_view(db, ready_task, actor, membership) if ready_task else None
    confirmation_changes = [c for c in changes if "decisionId" in c]
    relevant = next((c for c in confirmation_changes if task and c["decisionId"] == task["unblockedBy"]), None)
    focus = relevant or next(iter(confirmation_changes), None)
    decision = decisions[focus["decisionId"]] if focus else None
    return {
        "user": {**user_view(actor), "role": membership.role}, "project": project_view(db.get(Project, projectId)),
        "briefing": briefing_view(db, projectId, actor, changes, focus), "changes": changes,
        "throughEventId": events[0].id if events else after,
        "decision": decision_view(db, decision, actor, membership) if decision else None,
        "nextTask": task, "sprint": sprint_view(db, projectId), "graph": dependency_graph(focus, decision, task),
        "notifications": [],
    }


@router.post("/projects/{projectId}/recap/read")
def mark_read(projectId: str, data: ReadPosition, db: Db, actor: Actor) -> ReadPosition:
    membership = member(db, projectId, actor.id)
    lock_project(db, projectId)
    cursor = db.get(UserEventCursor, (projectId, actor.id))
    after = cursor.last_seen_event_id if cursor else 0
    target = data.through_event_id
    if target > after:
        visible = visible_events(projectId, actor, membership).where(Event.id == target)
        if db.scalar(visible.with_only_columns(Event.id)) is None:
            fail(422, "INVALID_RECAP_CURSOR", "Укажите позицию из полученной сводки")
        if cursor is None:
            cursor = UserEventCursor(project_id=projectId, user_id=actor.id)
            db.add(cursor)
        cursor.last_seen_event_id = target
        db.commit()
    return ReadPosition(throughEventId=max(after, target))
