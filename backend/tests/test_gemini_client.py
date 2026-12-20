"""Gemini REST client tests with a mocked HTTP transport (no network)."""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import httpx
import pytest

from app.services.gemini_client import GeminiClient, GeminiError

SCHEMA = {"type": "OBJECT", "properties": {"answer": {"type": "STRING"}}}
KEY = "test-secret-gemini-key"


def test_generate_json_sends_expected_request_and_parses_text():
    captured = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["url"] = str(request.url)
        captured["headers"] = dict(request.headers)
        captured["payload"] = json.loads(request.content)
        body = {
            "candidates": [
                {
                    "content": {
                        "parts": [
                            {"text": json.dumps({"answer": "Grounded answer"})}
                        ]
                    }
                }
            ]
        }
        return httpx.Response(200, json=body)

    client = GeminiClient(
        api_key=KEY,
        model="gemini-3.5-flash-lite",
        transport=httpx.MockTransport(handler),
    )
    result = client.generate_json(
        system_instruction="Only use DATA.",
        user_prompt="DATA: x\nQUESTION: y",
        response_schema=SCHEMA,
    )

    assert result == {"answer": "Grounded answer"}
    assert captured["url"].endswith(
        "/v1beta/models/gemini-3.5-flash-lite:generateContent"
    )
    assert KEY not in captured["url"]
    assert captured["headers"]["x-goog-api-key"] == KEY
    payload = captured["payload"]
    assert payload["systemInstruction"]["parts"][0]["text"] == "Only use DATA."
    assert payload["generationConfig"]["responseMimeType"] == "application/json"
    assert payload["generationConfig"]["responseSchema"] == SCHEMA


def test_generate_json_accepts_fenced_json():
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "candidates": [
                    {
                        "content": {
                            "parts": [
                                {"text": '```json\n{"answer": "ok"}\n```'}
                            ]
                        }
                    }
                ]
            },
        )

    client = GeminiClient(api_key=KEY, transport=httpx.MockTransport(handler))
    assert client.generate_json(
        system_instruction="s", user_prompt="p", response_schema=SCHEMA
    ) == {"answer": "ok"}


@pytest.mark.parametrize(
    "response",
    [
        httpx.Response(429, json={"error": {"message": "quota"}}),
        httpx.Response(500, text="boom"),
        httpx.Response(200, json={"candidates": []}),
        httpx.Response(
            200,
            json={
                "candidates": [
                    {"content": {"parts": [{"text": "not json"}]}}
                ]
            },
        ),
        httpx.Response(200, json={"unexpected": True}),
    ],
)
def test_provider_errors_raise_safe_gemini_error(response):
    client = GeminiClient(
        api_key=KEY,
        transport=httpx.MockTransport(lambda request: response),
    )
    with pytest.raises(GeminiError) as exc_info:
        client.generate_json(
            system_instruction="s", user_prompt="p", response_schema=SCHEMA
        )
    assert KEY not in str(exc_info.value)


def test_missing_key_raises_before_network():
    called = {"count": 0}

    def handler(request: httpx.Request) -> httpx.Response:
        called["count"] += 1
        return httpx.Response(200, json={})

    client = GeminiClient(api_key="", transport=httpx.MockTransport(handler))
    with pytest.raises(GeminiError):
        client.generate_json(
            system_instruction="s", user_prompt="p", response_schema=SCHEMA
        )
    assert called["count"] == 0
