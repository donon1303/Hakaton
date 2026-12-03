from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select, update

from app.access import Actor, Db, can_read_document, fail, member
from app.models import Document, Project, ProjectMember, User, UserPreference
from app.schemas import DemoUser, DocumentInfo, Health, Member, Preferences, ProjectInfo, SprintInfo
from app.views import iso, project_view, sprint_view, user_view

router = APIRouter(tags=["Деморежим и проекты"])


@router.get("/health", response_model=Health)
def health():
    return {"status": "ok", "identityMode": "demo"}


@router.get("/me", response_model=DemoUser)
def me(actor: Actor):
    return {**user_view(actor), "skillLevel": actor.skill_level, "identityMode": "demo"}


@router.get("/projects", response_model=list[ProjectInfo])
def projects(db: Db, actor: Actor):
    rows = db.scalars(select(Project).join(ProjectMember).where(ProjectMember.user_id == actor.id)
                      .order_by(Project.id))
    return [project_view(project) for project in rows]


@router.get("/projects/{projectId}", response_model=ProjectInfo)
def project(projectId: str, db: Db, actor: Actor):
    member(db, projectId, actor.id)
    return project_view(db.get(Project, projectId))


@router.get("/projects/{projectId}/team", response_model=list[Member])
def team(projectId: str, db: Db, actor: Actor):
    member(db, projectId, actor.id)
    rows = db.execute(select(User, ProjectMember).join(ProjectMember).where(ProjectMember.project_id == projectId)
                      .order_by(User.id))
    return [{**user_view(user), "role": membership.role} for user, membership in rows]


@router.get("/projects/{projectId}/sprint", response_model=SprintInfo | None)
def sprint(projectId: str, db: Db, actor: Actor):
    member(db, projectId, actor.id)
    return sprint_view(db, projectId)


@router.get("/documents/{documentId}", response_model=DocumentInfo)
def document(documentId: str, db: Db, actor: Actor):
    doc = db.get(Document, documentId)
    if doc is None:
        fail(404, "DOCUMENT_NOT_FOUND", "Документ не найден")
    member(db, doc.project_id, actor.id)
    if not can_read_document(doc, actor):
        fail(404, "DOCUMENT_NOT_FOUND", "Документ не найден")
    return {"id": doc.id, "projectId": doc.project_id, "title": doc.title, "content": doc.content,
            "contentType": doc.content_type, "sourceUrl": doc.source_url,
            "createdAt": iso(doc.created_at), "updatedAt": iso(doc.updated_at)}


class PreferenceUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    hintFrequency: Literal["low", "normal", "high"]


@router.get("/me/preferences", response_model=Preferences)
def preferences(db: Db, actor: Actor):
    setting = db.get(UserPreference, actor.id)
    return {"hintFrequency": setting.hint_frequency if setting else "normal"}


@router.patch("/me/preferences", response_model=Preferences)
def update_preferences(body: PreferenceUpdate, db: Db, actor: Actor):
    # Serialize the first insert as well as later edits for this participant.
    db.execute(update(User).where(User.id == actor.id).values(id=User.id))
    db.merge(UserPreference(user_id=actor.id, hint_frequency=body.hintFrequency))
    db.commit()
    return {"hintFrequency": body.hintFrequency}
