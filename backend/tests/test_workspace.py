from fastapi.testclient import TestClient
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier


def test_health_and_demo_mode(client, demo):
    assert client.get("/api/health").json()["status"] == "ok"
    response = client.get("/api/me", headers=demo("frontend"))
    assert response.status_code == 200
    assert response.headers["X-Identity-Mode"] == "demo"
    assert response.headers["Cache-Control"] == "no-store"
    assert response.json()["name"] == "Артём"


def test_project_scope_and_identity(client, demo):
    assert client.get("/api/me").json()["error"]["code"] == "DEMO_USER_REQUIRED"
    assert client.get("/api/me", headers=demo("missing")).status_code == 401
    url = "/api/projects/project-1"
    assert client.get(url, headers=demo("outsider")).status_code == 403
    assert client.get("/api/projects", headers=demo("outsider")).json() == []
    headers = demo("frontend")
    assert client.get(url, headers=headers).json()["stage"] == "sprint"
    assert {u["id"] for u in client.get(url + "/team", headers=headers).json()} == {"frontend", "backend"}
    sprint = client.get(url + "/sprint", headers=headers).json()
    assert sprint["number"] == 2 and sprint["milestones"]


def test_preferences_cannot_change_identity_or_permissions(client, demo):
    headers = demo("frontend")
    team_url = "/api/projects/project-1/team"
    before = client.get(team_url, headers=headers).json()
    url = "/api/me/preferences"
    backend_prefs = client.get(url, headers=demo("backend")).json()
    assert client.patch(url, headers=headers, json={"hintFrequency": "low"}).json()["hintFrequency"] == "low"
    for extra in [{"userId": "backend"}, {"permissions": ["confirm_decision"]}]:
        assert client.patch(url, headers=headers, json={"hintFrequency": "high", **extra}).status_code == 422
    assert client.get(url, headers=demo("backend")).json() == backend_prefs
    assert client.get(team_url, headers=headers).json() == before


def test_source_access(client, db, demo):
    from app.models import Document
    url = "/api/documents/doc-1"
    assert client.get(url, headers=demo("frontend")).json()["title"] == "Спецификация API"
    assert client.get(url, headers=demo("outsider")).status_code == 403
    doc = db.get(Document, "doc-1")
    doc.visibility = "private"
    doc.owner_id = "backend"
    db.commit()
    assert client.get(url, headers=demo("frontend")).status_code == 404
    assert client.get(url, headers=demo("backend")).status_code == 200


def test_simultaneous_first_preference_edits(client, demo, db):
    from app.models import UserPreference

    assert db.get(UserPreference, "outsider") is None
    gate = Barrier(3)

    def update(value):
        gate.wait(10)
        return client.patch("/api/me/preferences", json={"hintFrequency": value}, headers=demo("outsider"))

    with ThreadPoolExecutor(max_workers=3) as pool:
        responses = list(pool.map(update, ["high", "normal", "low"]))
    assert all(r.status_code == 200 for r in responses)
    assert db.get(UserPreference, "outsider").hint_frequency in {"low", "normal", "high"}


def test_storage_unavailable_and_method_errors_have_safe_envelope(tmp_path):
    from app.main import create_app

    app = create_app(f"sqlite:///{(tmp_path / 'unmigrated.db').as_posix()}")
    try:
        with TestClient(app) as client:
            response = client.get("/api/me", headers={"X-Demo-User-Id": "frontend"})
            assert response.status_code == 503
            assert response.json()["error"]["code"] == "STORAGE_UNAVAILABLE"
            assert response.headers["X-Identity-Mode"] == "demo"
            response = client.post("/api/me")
            assert response.status_code == 405 and "GET" in response.headers["Allow"]
    finally:
        app.state.engine.dispose()


def test_new_app_and_connection_resume_last_seen_position(app, client, demo):
    from app.main import create_app

    confirm_url = "/api/decisions/decision-17/confirm"
    recap_url = "/api/projects/project-1/recap"
    backend = {**demo("backend"), "Idempotency-Key": "restart-test"}
    receipt = client.post(confirm_url, headers=backend).json()
    current = client.get(recap_url, headers=demo("frontend")).json()
    mark = {"throughEventId": current["throughEventId"]}
    assert client.post(recap_url + "/read", headers=demo("frontend"), json=mark).status_code == 200
    restarted = create_app(str(app.state.engine.url))
    try:
        with TestClient(restarted) as new:
            assert new.post(confirm_url, headers=backend).json() == receipt
            assert new.get("/api/tasks/FE-12", headers=demo("frontend")).json()["status"] == "ready"
            assert new.get(recap_url, headers=demo("frontend")).json()["briefing"]["status"] == "empty"
    finally:
        restarted.state.engine.dispose()
