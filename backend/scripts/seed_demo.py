"""Install the demo fixtures without resetting changes made during a session."""

from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import database_url
from app.database import make_engine
from app.models import (
    Decision, Document, PersonalMessage, Project, ProjectMember, Sprint,
    SprintMilestone, Task, TaskDependency, User, UserEventCursor, UserPreference,
)


def seed(session: Session) -> None:
    def ensure(model, identity, **values):
        row = session.scalar(select(model).filter_by(**identity))
        if row is None:
            session.add(model(**identity, **values))
            session.flush()

    ensure(User, {"id": "backend"}, name="Backend", profile_label="Профиль backend",
           skill_level="intermediate")
    ensure(User, {"id": "frontend"}, name="Артём", profile_label="Профиль Артёма",
           skill_level="beginner")
    ensure(User, {"id": "outsider"}, name="Гость", profile_label="Профиль гостя",
           skill_level="beginner")
    ensure(Project, {"id": "project-1"}, name="AI-native PDLC тренер",
           description="Команда создаёт Electron-приложение с персональной сводкой проекта.",
           stage="sprint")
    for participant, permissions in [
        ("backend", ["create_decision", "confirm_decision", "confirm_proposal"]),
        ("frontend", []),
    ]:
        membership = {"project_id": "project-1", "user_id": participant}
        ensure(ProjectMember, membership, role=participant, permissions=permissions)
        ensure(UserEventCursor, membership, last_seen_event_id=0)
        ensure(UserPreference, {"user_id": participant}, hint_frequency="normal")

    ensure(Sprint, {"id": "sprint-2"}, project_id="project-1", number=2,
           title="Разработка MVP", status="active",
           starts_at=datetime(2026, 11, 30, tzinfo=UTC),
           ends_at=datetime(2026, 12, 5, 18, tzinfo=UTC))
    ensure(Document, {"id": "doc-1"}, project_id="project-1", title="Спецификация API",
           content="Главная получает сводку из GET /api/projects/{projectId}/recap. "
                   "Поля JSON используют camelCase. При отсутствии событий briefing.status "
                   "равен empty. Для открытия источника используйте decision.document.url.",
           content_type="text/markdown", source_url="/api/documents/doc-1",
           visibility="project", owner_id="backend")
    ensure(Decision, {"id": "decision-17"}, project_id="project-1", author_id="backend",
           title="Формат API", description="Используем camelCase и единый контракт сводки.",
           reason="Frontend должен начать интеграцию", status="draft", document_id="doc-1")
    for position, title, state, decision_id in [
        (1, "Согласовать API", "current", "decision-17"),
        (2, "Реализовать интеграцию", "pending", None),
        (3, "Обновить главную", "pending", None),
        (4, "Подготовить демо", "pending", None),
    ]:
        ensure(SprintMilestone, {"sprint_id": "sprint-2", "position": position},
               title=title, state=state, decision_id=decision_id)
    ensure(Task, {"id": "FE-12"}, project_id="project-1", sprint_id="sprint-2",
           title="Подключить API проектов",
           description="Заменить демонстрационные данные реальными ответами API",
           assignee_id="frontend", status="blocked", priority="high",
           deadline=datetime(2026, 12, 5, 12, tzinfo=UTC),
           next_step="Подключить endpoint recap",
           acceptance_criteria=["Главная получает данные с backend", "Обрабатывается пустая сводка",
                                "Открывается документ спецификации"],
           constraints=["Сохранить визуальную структуру главной страницы",
                        "Сохранить текущую UI-модель", "Обработать empty и needsClarification"])
    ensure(TaskDependency, {"task_id": "FE-12", "decision_id": "decision-17"}, dependency_type="decision")
    ensure(PersonalMessage, {"owner_id": "backend", "project_id": "project-1",
                             "conversation_id": "backend-private", "text": "BACKEND_PRIVATE_SENTINEL_7F3A"},
           role="user")


if __name__ == "__main__":
    engine = make_engine(database_url())
    try:
        with Session(engine) as session, session.begin():
            seed(session)
    finally:
        engine.dispose()
