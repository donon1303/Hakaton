def submit(client, demo, **material):
    submission = client.post("/api/tasks/FE-12/submissions", headers=demo("frontend"), json=material)
    assert submission.status_code == 201
    return f"/api/submissions/{submission.json()['id']}/review"


def test_review_with_no_acceptance_criteria_requires_clarification(client, demo, db, monkeypatch):
    from app import ai_provider
    from app.models import Task

    monkeypatch.setenv("OPENAI_API_KEY", "local-test-placeholder")
    monkeypatch.setattr(ai_provider, "generate", lambda _, __, schema: schema(findings=[]))
    db.get(Task, "FE-12").acceptance_criteria = []
    db.commit()
    result = client.post(submit(client, demo, description="Готово"), headers=demo("frontend"))
    assert result.status_code == 409
    assert result.json()["error"]["code"] == "NEEDS_CLARIFICATION"


def test_review_requires_project_access_and_configured_provider(client, demo):
    path = submit(client, demo, description="Подключены ответы API")
    assert client.post(path, headers=demo("outsider")).status_code == 403
    unavailable = client.post(path, headers=demo("frontend"))
    assert unavailable.status_code == 503
    assert unavailable.json()["error"]["code"] == "AI_UNAVAILABLE"


def test_links_are_never_claimed_as_reviewed_material(client, demo, monkeypatch):
    from app import ai_provider

    monkeypatch.setenv("OPENAI_API_KEY", "local-test-placeholder")

    def unexpected(*args, **kwargs):
        raise AssertionError("Проверять без доступного текста нечего")

    monkeypatch.setattr(ai_provider, "generate", unexpected)
    path = submit(client, demo, pullRequestUrl="https://example.org/pull/42")
    result = client.post(path, headers=demo("frontend"))
    assert result.status_code == 200
    assert result.json()["status"] == "insufficientMaterials"
    assert result.json()["findings"] == result.json()["reviewedMaterials"] == []


def test_review_sends_only_available_text_and_reports_real_criteria(client, demo, monkeypatch):
    from app import ai_provider

    monkeypatch.setenv("OPENAI_API_KEY", "local-test-placeholder")
    captured = []

    def suggest(instructions, context, output_type):
        captured.append(context)
        return output_type(findings=[{"criterionIndex": 0, "comment": "Приложите пример ответа."}])

    monkeypatch.setattr(ai_provider, "generate", suggest)
    task_path = "/api/tasks/FE-12"
    before = client.get(task_path, headers=demo("frontend")).json()
    path = submit(client, demo, description="Главная работает с API", comment="Проверил сводку",
                  commitUrl="https://example.org/c/edb")
    response = client.post(path, headers=demo("frontend"))
    assert response.status_code == 200, response.text
    result = response.json()
    assert result["reviewedMaterials"] == ["description", "comment"]
    assert result["status"] == "advisory" and result["summary"]
    assert result["findings"] == [{"criterion": before["acceptanceCriteria"][0],
                                   "comment": "Приложите пример ответа."}]
    assert captured[0]["materials"] == {"description": "Главная работает с API", "comment": "Проверил сводку"}
    assert "https://example.org" not in str(captured)
    assert "BACKEND_PRIVATE_SENTINEL_7F3A" not in str(captured)
    assert before == client.get(task_path, headers=demo("frontend")).json()


def test_review_rejects_unknown_criterion_from_provider(client, demo, monkeypatch):
    from app import ai_provider

    monkeypatch.setenv("OPENAI_API_KEY", "local-test-placeholder")
    monkeypatch.setattr(ai_provider, "generate", lambda _, __, schema: schema(
        findings=[{"criterionIndex": 444, "comment": "Некорректная ссылка на критерий"}]
    ))
    path = submit(client, demo, description="Описание результата")
    result = client.post(path, headers=demo("frontend"))
    assert result.status_code == 503
    assert result.json()["error"]["code"] == "AI_UNAVAILABLE"
