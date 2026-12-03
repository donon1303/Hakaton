import json
from types import SimpleNamespace
from unittest.mock import patch

from sqlalchemy import select

from app.models import Decision, Document, PersonalMessage

URL = "/api/chat/messages"
PROJECT = "project-1"
PRIVATE = "BACKEND_PRIVATE_SENTINEL_7F3A"


def post(client, demo, user="frontend", **extra):
    return client.post(URL, headers=demo(user), json={
        "projectId": PROJECT, "text": "Расскажи о формате API", **extra})


def test_unavailable_model_has_no_side_effects(client, demo, db):
    response = post(client, demo)
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "AI_UNAVAILABLE"
    assert db.scalars(select(PersonalMessage).where(PersonalMessage.owner_id == "frontend")).all() == []
    assert post(client, demo, user="outsider").status_code == 403
    assert post(client, demo, userId="backend").status_code == 422


def test_private_conversation_access(client, demo):
    url = "/api/chat/conversations/backend-private"
    assert PRIVATE in client.get(url, headers=demo("backend")).text
    response = client.get(url, headers=demo("frontend"))
    assert response.status_code == 404 and PRIVATE not in response.text
    assert post(client, demo, conversationId="backend-private").status_code == 404


def test_chat_sdk_receives_only_visible_context_and_saves_replies(client, demo, db, monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "unit-test-placeholder")
    monkeypatch.setenv("OPENAI_MODEL", "test-model")
    db.add(Document(id="private-doc", project_id=PROJECT, title="Private", content=PRIVATE,
                    visibility="private", owner_id="backend"))
    draft = db.get(Decision, "decision-17")
    draft.description = "UNPUBLISHED_DECISION_X"
    db.commit()

    def model_reply(**call):
        assert call["store"] is False and call["model"] == "test-model"
        payload = json.loads(call["input"])
        assert PRIVATE not in call["input"] and "UNPUBLISHED_DECISION_X" not in call["input"]
        assert payload["user"]["id"] == "frontend"
        assert payload["documents"][0]["id"] == "doc-1"
        return SimpleNamespace(output_parsed=call["text_format"](
            text="Пока доступна спецификация.", sourceIds=["doc-1", "private-doc", "invented"],
            decisionIds=["decision-17", "invented"]))

    with patch("app.ai_provider.OpenAI") as constructor:
        sdk = constructor.return_value
        sdk.__enter__.return_value = sdk
        sdk.responses.parse.side_effect = model_reply
        response = post(client, demo)
        assert response.status_code == 201, response.text
        reply = response.json()
        assert reply["message"]["kind"] == "aiSuggestion"
        assert reply["message"]["evidence"] == {"confirmedDecisions": [], "unconfirmedDecisions": []}
        assert [s["url"] for s in reply["message"]["sources"]] == ["/api/documents/doc-1"]
        conversation = reply["conversationId"]
        second = post(client, demo, conversationId=conversation, text="Что дальше?")
        assert second.status_code == 201, second.text
        history_sent = json.loads(sdk.responses.parse.call_args.kwargs["input"])["history"]
        assert [x["role"] for x in history_sent] == ["user", "assistant"]

    history = "/api/chat/conversations/" + conversation
    messages = client.get(history, headers=demo("frontend")).json()["messages"]
    assert [m["role"] for m in messages] == ["user", "assistant", "user", "assistant"]
    assert PRIVATE not in str(messages)
    assert client.get(history, headers=demo("backend")).status_code == 404
    assert db.get(Decision, "decision-17").status == "draft"


def test_chat_labels_evidence_with_server_verified_status(client, demo, monkeypatch):
    from app import ai_provider

    monkeypatch.setenv("OPENAI_API_KEY", "unit-test-placeholder")
    monkeypatch.setattr(ai_provider, "generate", lambda _, __, schema: schema(
        text="Изучите решение", decisionIds=["decision-17"], sourceIds=["doc-1"]))
    draft = post(client, demo, user="backend").json()["message"]["evidence"]
    assert draft["unconfirmedDecisions"][0]["id"] == "decision-17" and not draft["confirmedDecisions"]
    response = client.post("/api/decisions/decision-17/confirm",
                           headers={**demo("backend"), "Idempotency-Key": "chat-test"})
    assert response.status_code == 200
    answer = post(client, demo).json()
    evidence = answer["message"]["evidence"]
    assert evidence["confirmedDecisions"][0]["id"] == "decision-17" and not evidence["unconfirmedDecisions"]
    history = client.get("/api/chat/conversations/" + answer["conversationId"], headers=demo("frontend"))
    assert history.json()["messages"][-1]["evidence"] == evidence


def test_rejected_model_output_returns_controlled_error_and_no_private_text(client, demo, monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "unit-test-placeholder")
    with patch("app.ai_provider.OpenAI") as constructor:
        sdk = constructor.return_value
        sdk.__enter__.return_value = sdk
        sdk.responses.parse.return_value = SimpleNamespace(output_parsed=None)
        response = post(client, demo)
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "AI_UNAVAILABLE"
    assert PRIVATE not in response.text


def test_provider_failure_never_logs_private_history(client, demo, monkeypatch, caplog):
    import logging
    import httpx
    from openai import OpenAI
    from app import ai_provider

    def offline_response(request):
        assert PRIVATE in json.loads(request.content)["input"]
        return httpx.Response(503, json={"error": {"message": "offline"}})

    def offline_sdk(**options):
        return OpenAI(**options, http_client=httpx.Client(transport=httpx.MockTransport(offline_response)))

    monkeypatch.setenv("OPENAI_API_KEY", "unit-test-placeholder")
    monkeypatch.setattr(ai_provider, "OpenAI", offline_sdk)
    caplog.set_level(logging.DEBUG)
    response = post(client, demo, user="backend", conversationId="backend-private")
    assert response.status_code == 503
    assert PRIVATE not in caplog.text
    assert PRIVATE not in response.text
