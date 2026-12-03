from typing import Annotated, NoReturn

from fastapi import Depends, Header, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Decision, Document, Project, ProjectMember, User

Db = Annotated[Session, Depends(get_db)]


def fail(status: int, code: str, message: str) -> NoReturn:
    raise HTTPException(status, detail={"code": code, "message": message})


def current_user(db: Db, demo_id: Annotated[str | None, Header(alias="X-Demo-User-Id")] = None) -> User:
    if not demo_id:
        fail(401, "DEMO_USER_REQUIRED", "Укажите участника деморежима в X-Demo-User-Id")
    actor = db.get(User, demo_id)
    if actor is None:
        fail(401, "USER_NOT_FOUND", "Демопользователь не найден")
    return actor


Actor = Annotated[User, Depends(current_user)]


def member(db: Session, project_id: str, user_id: str) -> ProjectMember:
    if db.get(Project, project_id) is None:
        fail(404, "PROJECT_NOT_FOUND", "Проект не найден")
    membership = db.get(ProjectMember, {"project_id": project_id, "user_id": user_id})
    if membership is None:
        fail(403, "PROJECT_ACCESS_DENIED", "Пользователь не является участником проекта")
    return membership


def can_read_decision(decision: Decision, user: User, membership: ProjectMember) -> bool:
    return decision.project_id == membership.project_id and membership.user_id == user.id and (
        decision.status == "confirmed" or decision.author_id == user.id
        or "confirm_decision" in membership.permissions
    )


def can_read_document(document: Document, user: User) -> bool:
    # Called after membership and project scope have been checked.
    return document.visibility == "project" or document.owner_id == user.id
