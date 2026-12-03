import pytest
from sqlalchemy import func, select

from app.models import Event, Task, TaskDependency


PROJECT = "/api/projects/project-1"
TASK = "/api/tasks/FE-12"
PRIVATE = "BACKEND_PRIVATE_SENTINEL_7F3A"


def confirm_format(client, demo):
    response = client.post(
        "/api/decisions/decision-17/confirm",
        headers={**demo("backend"), "Idempotency-Key": "format-for-fe12"},
    )
    assert response.status_code == 200, response.text


def test_tasks_and_submissions_are_project_scoped(client, demo):
    tasks = client.get(PROJECT + "/tasks", headers=demo("frontend"))
    assert tasks.status_code == 200
    assert [(task["id"], task["status"]) for task in tasks.json()] == [("FE-12", "blocked")]
    for path in (PROJECT + "/tasks", TASK, TASK + "/submissions"):
        denied = client.get(path, headers=demo("outsider"))
        assert denied.status_code == 403
        assert denied.json()["error"]["code"] == "PROJECT_ACCESS_DENIED"
    assert client.post(TASK + "/agent-brief", headers=demo("outsider")).status_code == 403


def test_brief_contains_only_permitted_sources_and_is_copyable(client, demo, monkeypatch):
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)
    before = client.post(TASK + "/agent-brief", headers=demo("frontend"))
    assert before.status_code == 200
    assert before.json()["sources"] == []
    assert "decision-17" not in before.text
    confirm_format(client, demo)
    response = client.post(TASK + "/agent-brief", headers=demo("frontend"))
    brief = response.json()
    assert brief["taskId"] == "FE-12"
    assert [source["url"] for source in brief["sources"]] == ["/api/documents/doc-1"]
    assert brief["constraints"] and brief["acceptanceCriteria"]
    for value in [brief["goal"], "decision-17", "Спецификация API", "/api/documents/doc-1",
                  *brief["acceptanceCriteria"], *brief["constraints"]]:
        assert value in brief["promptText"]
    assert PRIVATE not in response.text
    assert client.post(TASK + "/agent-brief", headers=demo("frontend")).json() == brief


def test_blocked_task_cannot_be_started_or_manually_unblocked(client, demo):
    for status in ("in_progress", "ready", "done"):
        response = client.patch(TASK, headers=demo("frontend"), json={"status": status})
        assert response.status_code == 409
        assert response.json()["error"]["code"] == "INVALID_TASK_TRANSITION"
    assert client.get(TASK, headers=demo("frontend")).json()["status"] == "blocked"


def test_only_assignee_can_advance_and_save_result(client, demo):
    confirm_format(client, demo)
    denied = client.patch(TASK, headers=demo("backend"), json={"status": "in_progress"})
    assert denied.status_code == 403
    for status in ("in_progress", "review", "in_progress", "review", "done"):
        response = client.patch(TASK, headers=demo("frontend"), json={"status": status})
        assert response.status_code == 200, response.text
        assert response.json()["status"] == status
    saved = client.patch(TASK, headers=demo("frontend"), json={"result": "Проверено студентом"})
    assert saved.status_code == 200
    assert client.get(TASK, headers=demo("frontend")).json()["result"] == "Проверено студентом"


def test_completing_last_prerequisite_releases_waiting_task(client, db, demo):
    db.add(Task(id="QA-1", project_id="project-1", assignee_id="backend",
                title="Проверить главную", status="blocked"))
    db.flush()
    db.add_all([
        TaskDependency(task_id="QA-1", dependency_type="task", depends_on_task_id="FE-12"),
        TaskDependency(task_id="QA-1", dependency_type="decision", decision_id="decision-17"),
    ])
    db.commit()
    confirm_format(client, demo)
    for status in ("in_progress", "review"):
        assert client.patch(TASK, headers=demo("frontend"), json={"status": status}).status_code == 200
    qa = "/api/tasks/QA-1"
    assert client.get(qa, headers=demo("backend")).json()["status"] == "blocked"
    assert client.patch(TASK, headers=demo("frontend"), json={"status": "done"}).status_code == 200
    assert client.get(qa, headers=demo("backend")).json()["status"] == "ready"


def test_submission_persists_without_marking_task_done(client, demo):
    confirm_format(client, demo)
    data = {"description": "Сводка подключена", "commitUrl": "https://example.org/c/edb",
            "pullRequestUrl": "https://example.org/pr/12", "comment": "Обработан empty"}
    posted = client.post(TASK + "/submissions", headers=demo("frontend"), json=data)
    assert posted.status_code == 201, posted.text
    submission = posted.json()
    assert {field: submission[field] for field in data} == data
    assert submission["taskId"] == "FE-12" and submission["submittedBy"] == "frontend"
    assert submission["id"] and submission["createdAt"] and submission["status"] == "submitted"
    assert client.get(TASK + "/submissions", headers=demo("frontend")).json() == [submission]
    assert client.get(TASK, headers=demo("frontend")).json()["status"] == "ready"


@pytest.mark.parametrize("data", [
    {"userId": "backend", "description": "Impersonate"},
    {"comment": "no materials"},
    {"commitUrl": "file:///etc/hosts"},
])
def test_submission_requires_materials_and_rejects_spoofed_identity(client, demo, data):
    response = client.post(TASK + "/submissions", headers=demo("frontend"), json=data)
    assert response.status_code == 422


def test_only_authorized_confirmation_changes_priority(client, db, demo):
    existing = client.get(TASK, headers=demo("frontend")).json()["priority"]
    assert existing != "low"
    data = {"changeType": "taskPriority", "payload": {"taskId": "FE-12", "priority": "low"}}
    create = client.post(PROJECT + "/proposals", headers=demo("frontend"), json=data)
    assert create.status_code == 201, create.text
    proposal = create.json()
    assert proposal["status"] == "pending" and proposal["confirmedBy"] is None
    confirm = f"/api/proposals/{proposal['id']}/confirm"
    assert client.post(confirm, headers=demo("frontend")).status_code == 403
    assert client.get(TASK, headers=demo("frontend")).json()["priority"] == existing
    applied = client.post(confirm, headers=demo("backend"))
    assert applied.status_code == 200
    assert applied.json()["status"] == "applied" and applied.json()["confirmedBy"] == "backend"
    assert applied.json()["appliedAt"]
    assert client.get(TASK, headers=demo("frontend")).json()["priority"] == "low"
    assert client.post(confirm, headers=demo("backend")).json() == applied.json()
    assert db.scalar(select(func.count()).select_from(Event).where(Event.event_type == "proposal_applied")) == 1


def test_arbitrary_proposal_mutations_blocked(client, demo):
    response = client.post(PROJECT + "/proposals", headers=demo("frontend"), json={
        "changeType": "taskPriority", "payload": {"taskId": "FE-12", "priority": "low",
                                                "permissions": ["confirm_proposal"]},
    })
    assert response.status_code == 422
