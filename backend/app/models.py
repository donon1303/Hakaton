"""Relational schema for the shared project and the participant's private data."""

from datetime import UTC, datetime
from uuid import uuid4

from sqlalchemy import (
    JSON, CheckConstraint, DateTime, ForeignKey, Index, String, Text,
    UniqueConstraint,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column
from sqlalchemy.types import TypeDecorator


class Timestamp(TypeDecorator):
    """Keep UTC offsets on SQLite, which stores datetimes without a time zone."""

    impl = DateTime(timezone=True)
    cache_ok = True

    def process_bind_param(self, value, dialect):
        if value is None:
            return None
        if value.tzinfo is None:
            raise ValueError("Timestamps must have a time zone")
        return value.astimezone(UTC)

    def process_result_value(self, value, dialect):
        if value is not None and value.tzinfo is None:
            return value.replace(tzinfo=UTC)
        return value


def utcnow():
    return datetime.now(UTC)


def new_id():
    return str(uuid4())


class Base(DeclarativeBase):
    type_annotation_map = {datetime: Timestamp()}


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(80), primary_key=True, default=new_id)
    name: Mapped[str]
    profile_label: Mapped[str]
    skill_level: Mapped[str]


class Project(Base):
    __tablename__ = "projects"
    __table_args__ = (
        CheckConstraint(
            "stage IN ('product_idea','research_plan','user_research','smarter',"
            "'canvas','user_story_map','backlog','sprint','daily_demo_retro')",
            name="project_stage",
        ),
    )

    id: Mapped[str] = mapped_column(String(80), primary_key=True, default=new_id)
    name: Mapped[str]
    description: Mapped[str] = mapped_column(Text, default="")
    stage: Mapped[str] = mapped_column(default="product_idea")
    created_at: Mapped[datetime] = mapped_column(default=utcnow)


class ProjectMember(Base):
    __tablename__ = "project_members"

    project_id: Mapped[str] = mapped_column(ForeignKey("projects.id"), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), primary_key=True)
    role: Mapped[str]
    permissions: Mapped[list[str]] = mapped_column(JSON, default=list)


class Sprint(Base):
    __tablename__ = "sprints"
    __table_args__ = (UniqueConstraint("project_id", "number"),)

    id: Mapped[str] = mapped_column(String(80), primary_key=True, default=new_id)
    project_id: Mapped[str] = mapped_column(ForeignKey("projects.id"))
    number: Mapped[int]
    title: Mapped[str]
    status: Mapped[str]
    starts_at: Mapped[datetime]
    ends_at: Mapped[datetime]


class SprintMilestone(Base):
    __tablename__ = "sprint_milestones"
    __table_args__ = (UniqueConstraint("sprint_id", "position"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    sprint_id: Mapped[str] = mapped_column(ForeignKey("sprints.id"))
    title: Mapped[str]
    state: Mapped[str]
    position: Mapped[int]
    decision_id: Mapped[str | None] = mapped_column(ForeignKey("decisions.id"))


class Document(Base):
    __tablename__ = "documents"
    __table_args__ = (
        CheckConstraint("visibility = 'project' OR (visibility = 'private' AND owner_id IS NOT NULL)",
                        name="document_visibility"),
    )

    id: Mapped[str] = mapped_column(String(80), primary_key=True, default=new_id)
    project_id: Mapped[str] = mapped_column(ForeignKey("projects.id"), index=True)
    title: Mapped[str]
    content: Mapped[str] = mapped_column(Text)
    content_type: Mapped[str] = mapped_column(default="text/markdown")
    source_url: Mapped[str | None]
    visibility: Mapped[str] = mapped_column(default="project")
    owner_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(default=utcnow, onupdate=utcnow)


class Decision(Base):
    __tablename__ = "decisions"
    __table_args__ = (CheckConstraint("status IN ('draft','proposed','confirmed','rejected')",
                                      name="decision_status"),)

    id: Mapped[str] = mapped_column(String(80), primary_key=True, default=new_id)
    project_id: Mapped[str] = mapped_column(ForeignKey("projects.id"), index=True)
    author_id: Mapped[str] = mapped_column(ForeignKey("users.id"))
    title: Mapped[str]
    description: Mapped[str] = mapped_column(Text)
    reason: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(default="draft")
    document_id: Mapped[str | None] = mapped_column(ForeignKey("documents.id"))
    created_at: Mapped[datetime] = mapped_column(default=utcnow)
    confirmed_at: Mapped[datetime | None]


class DecisionConfirmation(Base):
    __tablename__ = "decision_confirmations"
    __table_args__ = (UniqueConstraint("participant_id", "idempotency_key"),)

    id: Mapped[str] = mapped_column(String(80), primary_key=True, default=new_id)
    decision_id: Mapped[str] = mapped_column(ForeignKey("decisions.id"), unique=True)
    participant_id: Mapped[str] = mapped_column(ForeignKey("users.id"))
    idempotency_key: Mapped[str]
    created_at: Mapped[datetime] = mapped_column(default=utcnow)


class Task(Base):
    __tablename__ = "tasks"
    __table_args__ = (
        CheckConstraint("status IN ('planned','blocked','ready','in_progress','review','done')",
                        name="task_status"),
    )

    id: Mapped[str] = mapped_column(String(80), primary_key=True, default=new_id)
    project_id: Mapped[str] = mapped_column(ForeignKey("projects.id"), index=True)
    sprint_id: Mapped[str | None] = mapped_column(ForeignKey("sprints.id"))
    title: Mapped[str]
    description: Mapped[str] = mapped_column(Text, default="")
    assignee_id: Mapped[str] = mapped_column(ForeignKey("users.id"))
    status: Mapped[str] = mapped_column(default="planned")
    priority: Mapped[str] = mapped_column(default="normal")
    deadline: Mapped[datetime | None]
    next_step: Mapped[str] = mapped_column(Text, default="")
    acceptance_criteria: Mapped[list[str]] = mapped_column(JSON, default=list)
    constraints: Mapped[list[str]] = mapped_column(JSON, default=list)
    result: Mapped[str | None] = mapped_column(Text)
    unblocked_by: Mapped[str | None] = mapped_column(ForeignKey("decisions.id"))
    created_at: Mapped[datetime] = mapped_column(default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(default=utcnow, onupdate=utcnow)


class TaskDependency(Base):
    __tablename__ = "task_dependencies"
    __table_args__ = (
        UniqueConstraint("task_id", "decision_id"),
        UniqueConstraint("task_id", "depends_on_task_id"),
        CheckConstraint(
            "(dependency_type = 'decision' AND decision_id IS NOT NULL AND depends_on_task_id IS NULL) OR "
            "(dependency_type = 'task' AND decision_id IS NULL AND depends_on_task_id IS NOT NULL "
            "AND depends_on_task_id <> task_id)", name="dependency_target",
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    task_id: Mapped[str] = mapped_column(ForeignKey("tasks.id"))
    decision_id: Mapped[str | None] = mapped_column(ForeignKey("decisions.id"), index=True)
    depends_on_task_id: Mapped[str | None] = mapped_column(ForeignKey("tasks.id"), index=True)
    dependency_type: Mapped[str]


class Event(Base):
    __tablename__ = "events"
    __table_args__ = (
        Index("ix_events_project_id_id", "project_id", "id"),
        CheckConstraint("visibility = 'project' OR (visibility = 'private' AND owner_id IS NOT NULL)",
                        name="event_visibility"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    project_id: Mapped[str] = mapped_column(ForeignKey("projects.id"))
    event_type: Mapped[str]
    actor_id: Mapped[str] = mapped_column(ForeignKey("users.id"))
    entity_type: Mapped[str]
    entity_id: Mapped[str]
    payload: Mapped[dict] = mapped_column(JSON, default=dict)
    visibility: Mapped[str] = mapped_column(default="project")
    owner_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"))
    deduplication_key: Mapped[str] = mapped_column(unique=True, default=new_id)
    created_at: Mapped[datetime] = mapped_column(default=utcnow)


class UserEventCursor(Base):
    __tablename__ = "user_event_cursors"

    project_id: Mapped[str] = mapped_column(ForeignKey("projects.id"), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), primary_key=True)
    last_seen_event_id: Mapped[int] = mapped_column(default=0)


class UserPreference(Base):
    __tablename__ = "user_preferences"

    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), primary_key=True)
    hint_frequency: Mapped[str] = mapped_column(default="normal")


class PersonalMessage(Base):
    __tablename__ = "personal_messages"
    __table_args__ = (Index("ix_messages_owner_conversation", "owner_id", "conversation_id", "id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    owner_id: Mapped[str] = mapped_column(ForeignKey("users.id"))
    project_id: Mapped[str] = mapped_column(ForeignKey("projects.id"))
    conversation_id: Mapped[str]
    role: Mapped[str] = mapped_column(default="user")
    text: Mapped[str] = mapped_column(Text)
    sources: Mapped[list[dict]] = mapped_column(JSON, default=list)
    evidence: Mapped[dict | None] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(default=utcnow)


class TaskSubmission(Base):
    __tablename__ = "task_submissions"

    id: Mapped[str] = mapped_column(String(80), primary_key=True, default=new_id)
    task_id: Mapped[str] = mapped_column(ForeignKey("tasks.id"), index=True)
    submitted_by: Mapped[str] = mapped_column(ForeignKey("users.id"))
    description: Mapped[str] = mapped_column(Text, default="")
    commit_url: Mapped[str | None]
    pull_request_url: Mapped[str | None]
    comment: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(default="submitted")
    created_at: Mapped[datetime] = mapped_column(default=utcnow)


class ChangeProposal(Base):
    __tablename__ = "change_proposals"
    __table_args__ = (CheckConstraint("status IN ('pending','confirmed','rejected','applied')",
                                      name="proposal_status"),)

    id: Mapped[str] = mapped_column(String(80), primary_key=True, default=new_id)
    project_id: Mapped[str] = mapped_column(ForeignKey("projects.id"), index=True)
    proposed_by: Mapped[str] = mapped_column(ForeignKey("users.id"))
    change_type: Mapped[str]
    payload: Mapped[dict] = mapped_column(JSON)
    status: Mapped[str] = mapped_column(default="pending")
    confirmed_by: Mapped[str | None] = mapped_column(ForeignKey("users.id"))
    created_at: Mapped[datetime] = mapped_column(default=utcnow)
    applied_at: Mapped[datetime | None]
