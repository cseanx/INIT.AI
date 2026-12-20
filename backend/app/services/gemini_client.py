"""Minimal Gemini REST client (server-side only).

Uses the public Generative Language API with ``x-goog-api-key`` so the key is
never placed in a URL, never logged, and never reaches the browser. Any
network/HTTP/parse failure raises ``GeminiError`` so callers can fall back to
the deterministic answer engine.
"""

from __future__ import annotations

import json
import re
from typing import Any
from urllib.parse import quote

import httpx

from app.core.config import settings

DEFAULT_BASE_URL = "https://generativelanguage.googleapis.com"


class GeminiError(RuntimeError):
    """Safe, provider-agnostic error for logs — never includes secrets."""


class GeminiClient:
    def __init__(
        self,
        *,
        api_key: str | None = None,
        model: str | None = None,
        timeout: float | None = None,
        base_url: str = DEFAULT_BASE_URL,
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        self.api_key = api_key if api_key is not None else settings.gemini_api_key
        self.model = model or settings.gemini_model
        self.timeout = timeout or settings.gemini_timeout_seconds
        self.base_url = base_url.rstrip("/")
        self._transport = transport

    def generate_json(
        self,
        *,
        system_instruction: str,
        user_prompt: str,
        response_schema: dict[str, Any],
    ) -> dict[str, Any]:
        if not self.api_key:
            raise GeminiError("Gemini is not configured.")

        url = (
            f"{self.base_url}/v1beta/models/"
            f"{quote(self.model, safe='-._')}:generateContent"
        )
        payload: dict[str, Any] = {
            "systemInstruction": {"parts": [{"text": system_instruction}]},
            "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
            "generationConfig": {
                "temperature": 0.2,
                "maxOutputTokens": settings.gemini_max_output_tokens,
                "responseMimeType": "application/json",
                "responseSchema": response_schema,
            },
        }
        headers = {
            "x-goog-api-key": self.api_key,
            "Content-Type": "application/json",
        }

        try:
            with httpx.Client(
                timeout=self.timeout,
                transport=self._transport,
            ) as client:
                response = client.post(url, headers=headers, json=payload)
        except httpx.HTTPError as exc:
            raise GeminiError(f"Gemini request failed ({type(exc).__name__}).") from exc

        if response.status_code >= 400:
            raise GeminiError(f"Gemini returned HTTP {response.status_code}.")

        try:
            data = response.json()
        except ValueError as exc:
            raise GeminiError("Gemini returned a non-JSON response.") from exc

        text = _extract_text(data)
        text = _strip_json_fence(text)
        try:
            parsed = json.loads(text)
        except ValueError as exc:
            raise GeminiError("Gemini returned invalid JSON content.") from exc
        if not isinstance(parsed, dict):
            raise GeminiError("Gemini returned a non-object JSON value.")
        return parsed


def _extract_text(data: Any) -> str:
    if not isinstance(data, dict):
        raise GeminiError("Unexpected Gemini response shape.")
    candidates = data.get("candidates")
    if not isinstance(candidates, list) or not candidates:
        feedback = data.get("promptFeedback")
        reason = feedback.get("blockReason") if isinstance(feedback, dict) else None
        raise GeminiError(
            f"Gemini returned no candidates{f' ({reason})' if reason else ''}."
        )
    first = candidates[0] if isinstance(candidates[0], dict) else {}
    content = first.get("content")
    parts = content.get("parts") if isinstance(content, dict) else None
    if not isinstance(parts, list):
        finish = first.get("finishReason")
        raise GeminiError(
            f"Gemini returned no content{f' ({finish})' if finish else ''}."
        )
    texts = [
        part["text"]
        for part in parts
        if isinstance(part, dict) and isinstance(part.get("text"), str)
    ]
    text = "".join(texts).strip()
    if not text:
        finish = first.get("finishReason")
        raise GeminiError(
            f"Gemini returned empty text{f' ({finish})' if finish else ''}."
        )
    return text


_FENCE_RE = re.compile(r"^```(?:json)?\s*(.*?)\s*```$", re.DOTALL | re.IGNORECASE)


def _strip_json_fence(text: str) -> str:
    match = _FENCE_RE.match(text.strip())
    return match.group(1) if match else text.strip()
