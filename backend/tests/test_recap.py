from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

import pytest
from sqlalchemy import func, select

from app.models import Decision, DecisionConfirmation, Event, Task, TaskDependency


PROJECT = "/api/projects/project-1"
DECISION = "/api/decisions/decision-17"
SENTINEL = "BACKEND_PRIVATE_SENTINEL_7F3A"


def confirm(client, demo, decision_id="decision-17", key="test-confirm", user="backend"):
    return client.post(
        f"/api/decisions/{decision_id}/confirm",
        headers={**demo(user), "Idempotency-Key": key},
    )


def create_draft(client, demo):
    response = client.post(
        PROJECT + "/decisions",
        json={"title": "Вторая спецификация", "description": "Пагинация", "documentId": "doc-1"},
        headers=demo("backend"),
    )
    assert response.status_code == 201, response.text
    data = response.json()
    assert data["status"] == "draft"
    assert data["author"]["id"] == "backend"
    return data["id"]


def test_draft_is_visible_only_to_authorized_member(client, demo):
    assert client.get(DECISION, headers=demo("backend")).json()["status"] == "draft"
    assert client.get(DECISION, headers=demo("frontend")).status_code == 404
    assert client.get(DECISION, headers=demo("outsider")).status_code == 403
    recap = client.get(PROJECT + "/recap", headers=demo("frontend")).json()
    assert recap["briefing"]["status"] == "needsClarification"
    assert recap["briefing"]["responsible"]["id"] == "backend"
    assert recap["briefing"]["unreadEventCount"] == 0
    assert recap["decision"] is None
    assert recap["changes"] == []


def test_confirmation_creates_exactly_one_record_and_explains_unblock(client, db, demo):
    first = confirm(client, demo)
    repeat = confirm(client, demo)
    assert first.status_code == repeat.status_code == 200
    assert first.json() == repeat.json()
    assert db.get(Decision, "decision-17").status == "confirmed"
    assert db.get(Task, "FE-12").status == "ready"
    assert db.scalar(select(func.count()).select_from(DecisionConfirmation)) == 1
    assert db.scalar(select(func.count()).select_from(Event)) == 1
    event = db.scalars(select(Event)).one()
    assert event.event_type == "decision_confirmed"
    recap = client.get(PROJECT + "/recap", headers=demo("frontend")).json()
    assert recap["briefing"]["status"] == "ready"
    assert recap["briefing"]["unreadEventCount"] == 1
    assert recap["changes"][0]["decisionId"] == "decision-17"
    assert recap["changes"][0]["type"] == "decisionConfirmed"
    assert recap["decision"]["document"]["url"] == "/api/documents/doc-1"
    assert recap["nextTask"]["id"] == "FE-12"
    assert recap["nextTask"]["unblockedBy"] == "decision-17"
    assert "decision-17" in recap["nextTask"]["availableBecause"]
    assert recap["sprint"]["number"] == 2
    assert [m["state"] for m in recap["sprint"]["milestones"]][:2] == ["done", "current"]
    edges = [(e["from"], e["to"]) for e in recap["graph"]["edges"]]
    assert (recap["changes"][0]["id"], "decision-17") in edges
    assert ("decision-17", "FE-12") in edges
    assert SENTINEL not in str(recap)


def test_read_acknowledges_only_returned_events_for_one_user(client, demo):
    assert confirm(client, demo).status_code == 200
    old = client.get(PROJECT + "/recap", headers=demo("frontend")).json()["throughEventId"]
    second = create_draft(client, demo)
    assert confirm(client, demo, second, key="second").status_code == 200
    read = lambda n: client.post(
        PROJECT + "/recap/read", headers=demo("frontend"), json={"throughEventId": n}
    )
    assert read(old).status_code == 200
    new = client.get(PROJECT + "/recap", headers=demo("frontend")).json()
    assert [e["decisionId"] for e in new["changes"]] == [second]
    assert read(new["throughEventId"]).status_code == 200
    assert read(old).json()["throughEventId"] == new["throughEventId"]
    assert read(new["throughEventId"] + 100).status_code == 422
    empty = client.get(PROJECT + "/recap", headers=demo("frontend")).json()
    assert empty["changes"] == []
    assert empty["briefing"] == {"status": "empty", "summary": None, "unreadEventCount": 0}
    assert client.get(PROJECT + "/recap", headers=demo("backend")).json()["briefing"]["unreadEventCount"] == 2


def test_concurrent_retries_have_same_receipt(client, db, demo):
    start = Barrier(4)

    def submit(_):
        start.wait(timeout=10)
        response = confirm(client, demo)
        assert response.status_code == 200, response.text
        return response.json()

    with ThreadPoolExecutor(max_workers=4) as pool:
        receipts = list(pool.map(submit, range(4)))
    assert all(receipt == receipts[0] for receipt in receipts)
    assert db.scalar(select(func.count()).select_from(DecisionConfirmation)) == 1
    assert db.scalar(select(func.count()).select_from(Event)) == 1


def test_second_decision_dependency_blocks_until_both_confirmed(client, db, demo):
    second = create_draft(client, demo)
    db.add(TaskDependency(task_id="FE-12", decision_id=second, dependency_type="decision"))
    db.commit()
    assert confirm(client, demo).status_code == 200
    assert db.get(Task, "FE-12").status == "blocked"
    assert confirm(client, demo, second, key="2").status_code == 200
    db.expire_all()
    task = db.get(Task, "FE-12")
    assert task.status == "ready" and task.unblocked_by == second


def test_reused_key_on_second_decision_cannot_partially_commit(client, db, demo):
    second = create_draft(client, demo)
    assert confirm(client, demo).status_code == 200
    assert confirm(client, demo, second).status_code == 409
    assert db.get(Decision, second).status == "draft"
    assert db.scalar(select(func.count()).select_from(Event)) == 1


def test_rejected_decision_and_missing_permission_cannot_unlock(client, db, demo):
    assert confirm(client, demo, user="frontend").json()["error"]["code"] == "DECISION_CONFIRMATION_FORBIDDEN"
    db.get(Decision, "decision-17").status = "rejected"
    db.commit()
    assert confirm(client, demo).json()["error"]["code"] == "DECISION_ALREADY_REJECTED"
    assert db.get(Task, "FE-12").status == "blocked"
    assert db.scalar(select(func.count()).select_from(Event)) == 0


@pytest.mark.parametrize("extra", [{"userId": "frontend"}, {"status": "confirmed"}])
def test_server_assigns_decision_author_and_status(client, demo, extra):
    response = client.post(PROJECT + "/decisions", headers=demo("backend"), json={
        "title": "Новая", "description": "Описание", **extra
    })
    assert response.status_code == 422


def test_private_event_never_appears_in_another_users_feed(client, db, demo):
    db.add(Event(
        project_id="project-1", event_type="personal_note", actor_id="backend",
        entity_type="user", entity_id="backend", payload={"title": SENTINEL},
        visibility="private", owner_id="backend", deduplication_key="private-entry",
    ))
    db.commit()
    assert confirm(client, demo).status_code == 200
    response = client.get(PROJECT + "/recap", headers=demo("frontend"))
    assert response.json()["briefing"]["unreadEventCount"] == 1
    assert SENTINEL not in response.text
