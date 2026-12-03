def test_openapi_exposes_typed_recap_and_task_shapes(client):
    schema = client.get("/openapi.json").json()
    components = schema["components"]["schemas"]

    def fields(path):
        response = schema["paths"][path]["get"]["responses"]["200"]
        ref = response["content"]["application/json"]["schema"]["$ref"]
        return components[ref.split("/")[-1]]["properties"]

    task = fields("/api/tasks/{taskId}")
    assert "blocked" in task["status"]["enum"]
    assert task["acceptanceCriteria"]["items"]["type"] == "string"
    recap = fields("/api/projects/{projectId}/recap")
    assert recap["throughEventId"]["type"] == "integer"
    assert "$ref" in recap["changes"]["items"]
