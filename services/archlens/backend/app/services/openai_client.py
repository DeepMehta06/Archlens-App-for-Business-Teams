"""OpenAI-compatible chat provider (OpenAI, or Google Gemini through its OpenAI-compatible
endpoint) with the same interface as ``OllamaClient``.

It inherits ``chat_json`` (schema-guided output, Pydantic validation, one corrective retry)
from ``OllamaClient`` unchanged and only replaces the transport, so every service that
calls the model behaves the same whichever provider is configured.
"""
import asyncio
import base64
import json
import time
from collections.abc import AsyncIterator
from typing import Any, Optional

import httpx

from app.config import Settings, get_settings
from app.logging_config import get_logger
from app.services.ollama_client import (
    ChatResult,
    OllamaBadResponse,
    OllamaClient,
    OllamaError,
    OllamaTimeout,
    OllamaUnavailable,
)

logger = get_logger(__name__)

TRANSIENT_STATUSES = (429, 500, 502, 503, 504)
RETRY_DELAYS = (1.0, 3.0, 8.0)  # seconds between attempts; tests set this to ()


MEDIA_TYPES = {"m4a": "audio/mp4", "pdf": "application/pdf", "png": "image/png", "jpg": "image/jpeg", "webp": "image/webp"}

class OpenAIClient(OllamaClient):
    def __init__(self, settings: Optional[Settings] = None, http: Optional[httpx.AsyncClient] = None):
        super().__init__(settings, http)
        self._base = self._settings.hosted_base_url.rstrip("/")
        self._gemini = self._settings.LLM_PROVIDER == "gemini"

    @property
    def model(self) -> str:
        return self._settings.hosted_model

    @property
    def embed_model(self) -> str:
        return self._settings.hosted_embed_model or ""

    def _client(self) -> httpx.AsyncClient:
        if self._http is None:
            self._http = httpx.AsyncClient(timeout=self._settings.OPENAI_TIMEOUT_SECONDS)
        return self._http

    def _headers(self) -> dict[str, str]:
        if not self._settings.hosted_api_key:
            raise OllamaUnavailable(f"{self._key_name} is not configured.")
        return {"Authorization": f"Bearer {self._settings.hosted_api_key}"}

    @property
    def _key_name(self) -> str:
        return "GEMINI_API_KEY" if self._gemini else "OPENAI_API_KEY"

    async def _post_openai(
        self, path: str, payload: dict[str, Any], headers: Optional[dict[str, str]] = None
    ) -> dict[str, Any]:
        response = None
        for attempt in range(len(RETRY_DELAYS) + 1):
            try:
                response = await self._client().post(f"{self._base}{path}", json=payload, headers=headers or self._headers())
            except httpx.TimeoutException as exc:
                raise OllamaTimeout("The hosted model timed out.") from exc
            except (httpx.HTTPError, OSError) as exc:
                raise OllamaUnavailable("The hosted model endpoint is not reachable.") from exc
            if response.status_code not in TRANSIENT_STATUSES or attempt == len(RETRY_DELAYS):
                break
            # Overloaded (503) or rate limited (429): a free-tier model does this routinely, so wait and retry.
            try:
                delay = min(float(response.headers.get("retry-after", "")), 20.0)
            except ValueError:
                delay = RETRY_DELAYS[attempt]
            logger.warning("hosted_model_retry", status=response.status_code, attempt=attempt + 1, wait_seconds=delay)
            await asyncio.sleep(delay)
        if response.status_code in (401, 403):
            raise OllamaUnavailable("The hosted model rejected the configured credentials.")
        if response.status_code == 429:
            raise OllamaError("The hosted model is rate limiting requests.")
        if response.status_code >= 400:
            raise OllamaBadResponse(f"The hosted model returned HTTP {response.status_code}.")
        return response.json()

    async def unload_all(self) -> None:
        return None

    async def installed_models(self) -> list[str]:
        return [m for m in (self.model, self.embed_model) if m]

    async def health(self) -> dict[str, Any]:
        configured = bool(self._settings.hosted_api_key)
        return {
            "reachable": configured,
            "model": self.model,
            "model_installed": configured,
            "embed_model": self.embed_model,
            "embed_model_installed": configured and bool(self.embed_model),
            "error": None if configured else f"{self._key_name} is not configured.",
        }

    def _openai_payload(
        self,
        messages: list[dict[str, Any]],
        *,
        schema: Optional[dict[str, Any]],
        temperature: float,
        num_predict: Optional[int],
        stream: bool,
    ) -> dict[str, Any]:
        payload: dict[str, Any] = {
            "model": self.model,
            "messages": [{"role": m["role"], "content": m.get("content") or ""} for m in messages],
            "temperature": temperature,
            "stream": stream,
        }
        if num_predict:
            payload["max_tokens"] = num_predict
        if schema is not None and self._gemini:
            payload["response_format"] = {"type": "json_object"}
            payload["messages"] = [
                {"role": "system", "content": "Reply with a single JSON object and nothing else. It must validate against this JSON Schema. The top level must be one JSON object (never a bare list) and use exactly the schema's property names (never rename, merge or singularize a field; a field typed array is always a list, even for one value): " + json.dumps(schema)},
                *payload["messages"],
            ]
        elif schema is not None:
            payload["response_format"] = {
                "type": "json_schema",
                "json_schema": {"name": str(schema.get("title", "output"))[:64], "schema": schema, "strict": False},
            }
        return payload

    async def transcribe(self, data: bytes, file_format: str, prompt: str) -> str:
        encoded = base64.b64encode(data).decode("ascii")
        if self._gemini:
            # Gemini's OpenAI-compatible endpoint rejects ogg and m4a, which phones and WhatsApp record.
            mime = MEDIA_TYPES.get(file_format, f"audio/{file_format}")
            parts = [{"text": prompt}, {"inline_data": {"mime_type": mime, "data": encoded}}]
            key = self._headers()["Authorization"].removeprefix("Bearer ")
            response = await self._post_openai(
                f"/../models/{self.model}:generateContent",
                {"contents": [{"parts": parts}], "generationConfig": {"temperature": 0.0}},
                headers={"x-goog-api-key": key},
            )
            candidates = response.get("candidates") or []
            if not candidates:
                raise OllamaBadResponse("The hosted model returned no transcript.")
            return "".join(p.get("text", "") for p in (candidates[0].get("content") or {}).get("parts", [])).strip()
        if file_format in MEDIA_TYPES and file_format != "m4a":
            raise OllamaBadResponse("PDF and image files need the Gemini provider.")
        content = [{"type": "text", "text": prompt}, {"type": "input_audio", "input_audio": {"data": encoded, "format": file_format}}]
        response = await self._post_openai(
            "/chat/completions",
            {"model": self.model, "messages": [{"role": "user", "content": content}], "temperature": 0.0},
        )
        choices = response.get("choices") or []
        if not choices:
            raise OllamaBadResponse("The hosted model returned no transcript.")
        return ((choices[0].get("message") or {}).get("content") or "").strip()

    async def chat(
        self,
        messages: list[dict[str, Any]],
        *,
        schema: Optional[dict[str, Any]] = None,
        think: Optional[bool] = None,
        tools: Optional[list[dict[str, Any]]] = None,
        temperature: float = 0.1,
        num_predict: Optional[int] = None,
        media: Optional[list[bytes]] = None,
        stage: str = "chat",
    ) -> ChatResult:
        if media:
            raise OllamaBadResponse("Media input is only supported by the Ollama provider.")
        started = time.monotonic()
        data = await self._post_openai(
            "/chat/completions",
            self._openai_payload(messages, schema=schema, temperature=temperature, num_predict=num_predict, stream=False),
        )
        choices = data.get("choices") or []
        if not choices:
            raise OllamaBadResponse("The hosted model returned no choices.")
        choice = choices[0]
        usage = data.get("usage") or {}
        finish = choice.get("finish_reason")
        result = ChatResult(
            content=(choice.get("message") or {}).get("content") or "",
            prompt_tokens=usage.get("prompt_tokens"),
            completion_tokens=usage.get("completion_tokens"),
            done_reason="length" if finish == "length" else finish,
        )
        logger.info(
            "openai_chat",
            stage=stage,
            seconds=round(time.monotonic() - started, 2),
            prompt_tokens=result.prompt_tokens,
            completion_tokens=result.completion_tokens,
        )
        return result

    async def stream_chat(
        self,
        messages: list[dict[str, Any]],
        *,
        think: Optional[bool] = None,
        temperature: float = 0.2,
        num_predict: Optional[int] = None,
    ) -> AsyncIterator[str]:
        result = await self.chat(messages, temperature=temperature, num_predict=num_predict, stage="stream")
        if result.content:
            yield result.content

    async def embed(self, texts: list[str]) -> list[list[float]]:
        if not self.embed_model:
            raise OllamaUnavailable("The embedding model is not configured (OPENAI_EMBED_MODEL or GEMINI_EMBED_MODEL).")
        data = await self._post_openai("/embeddings", {"model": self.embed_model, "input": texts})
        vectors = [row.get("embedding") for row in sorted(data.get("data", []), key=lambda r: r.get("index", 0))]
        if len(vectors) != len(texts) or not all(isinstance(v, list) for v in vectors):
            raise OllamaBadResponse("The hosted model returned an unexpected embeddings payload.")
        return vectors
