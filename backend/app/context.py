"""Construct a bounded model input from data visible in the selected workspace."""
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.access import can_read_decision
from app.models import Decision, Document, PersonalMessage, Project, ProjectMember, Task, User, UserPreference
from app.views import source_view


def build_context(db: Session, user: User, membership: ProjectMember, conversation_id: str) -> dict:
    project_id = membership.project_id
    project = db.get(Project, project_id)
    preference = db.get(UserPreference, user.id)
    decision_query = select(Decision).where(Decision.project_id == project_id)
    if "confirm_decision" not in membership.permissions:
        decision_query = decision_query.where(or_(Decision.status == "confirmed", Decision.author_id == user.id))
    documents = db.scalars(select(Document).where(
        Document.project_id == project_id, or_(Document.visibility == "project", Document.owner_id == user.id)
    ).order_by(Document.updated_at.desc(), Document.id).limit(12)).all()
    visible_ids = {doc.id for doc in documents}
    decisions = db.scalars(decision_query.order_by(Decision.created_at.desc(), Decision.id).limit(16))
    facts, unconfirmed = [], []
    for decision in decisions:
        if can_read_decision(decision, user, membership):
            item = {"id": decision.id, "title": decision.title, "description": decision.description[:1200],
                    "status": decision.status}
            if decision.document_id in visible_ids:
                item["documentId"] = decision.document_id
            (facts if decision.status == "confirmed" else unconfirmed).append(item)
    tasks = db.scalars(select(Task).where(Task.project_id == project_id, Task.assignee_id == user.id)
                       .order_by(Task.updated_at.desc(), Task.id).limit(12))
    history = db.scalars(select(PersonalMessage).where(
        PersonalMessage.project_id == project_id, PersonalMessage.owner_id == user.id,
        PersonalMessage.conversation_id == conversation_id,
    ).order_by(PersonalMessage.id.desc()).limit(12)).all()
    return {
        "project": {"id": project.id, "name": project.name, "stage": project.stage,
                    "description": project.description[:1200]},
        "user": {"id": user.id, "name": user.name, "role": membership.role, "skillLevel": user.skill_level,
                 "hintFrequency": preference.hint_frequency if preference else "normal"},
        "confirmedDecisions": facts, "unconfirmedDecisions": unconfirmed,
        "documents": [{**source_view(doc), "content": doc.content[:1600]} for doc in documents],
        "tasks": [{"id": task.id, "title": task.title, "description": task.description[:1000],
                   "status": task.status, "nextStep": task.next_step[:500]} for task in tasks],
        "history": [{"role": message.role, "text": message.text[:1600]} for message in reversed(history)],
    }
