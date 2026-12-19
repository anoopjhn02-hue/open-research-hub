import httpx
from route_task import ENDPOINT, TASKS, route


def test_public_prompt_only(monkeypatch):
    monkeypatch.setenv("OMNIROUTE_API_KEY", "synthetic-only")
    def run(request):
        assert str(request.url) == ENDPOINT
        assert request.headers["authorization"] == "Bearer synthetic-only"
        assert TASKS["flashcards"] in request.content.decode()
        assert b"synthetic-only" not in request.content
        return httpx.Response(200, json={"choices": [{"message": {"content": "Review duplicates"}}]})
    with httpx.Client(transport=httpx.MockTransport(run)) as client:
        output = route("flashcards", "auto/best-coding", client)
    assert output["status"] == "review_required"
    assert "synthetic-only" not in str(output)


def test_no_redirects_retries_or_error_body():
    calls = []
    def run(request):
        calls.append(request)
        return httpx.Response(302 if len(calls) == 1 else 429,
            headers={"location": "https://example.org", "Retry-After": "75"},
            text="sensitive failure")
    with httpx.Client(transport=httpx.MockTransport(run)) as client:
        for expected in (302, 429):
            output = route("visuals", "example", client)
            assert output["http_status"] == expected
            assert output["retry_after_seconds"] == 75
            assert "sensitive failure" not in str(output)
    assert len(calls) == 2
