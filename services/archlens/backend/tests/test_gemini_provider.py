"""The hosted provider speaks to Gemini through its OpenAI-compatible endpoint. No network: an
httpx mock transport records what would have been sent."""
import json

import httpx
import pytest
from pydantic import BaseModel

from app.config import Settings
from app.services.ollama_client import OllamaUnavailable
from app.services.openai_client import OpenAIClient


class Answer(BaseModel):
    verdict: str
    confidence: float


def client_for(settings: Settings, handler):
    return OpenAIClient(settings, httpx.AsyncClient(transport=httpx.MockTransport(handler)))


def gemini_settings(**kwargs) -> Settings:
    return Settings(LLM_PROVIDER="gemini", GEMINI_API_KEY="test-gemini-key", **kwargs)


async def test_gemini_requests_use_its_endpoint_key_model_and_json_mode():
    seen = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen["url"] = str(request.url)
        seen["auth"] = request.headers["authorization"]
        seen["body"] = json.loads(request.content)
        return httpx.Response(200, json={"choices": [{"message": {"content": '{"verdict": "ok", "confidence": 0.9}'}, "finish_reason": "stop"}], "usage": {}})

    client = client_for(gemini_settings(), handler)
    answer = await client.chat_json([{"role": "user", "content": "Is it in scope?"}], Answer)

    assert answer == Answer(verdict="ok", confidence=0.9)
    assert seen["url"] == "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"
    assert seen["auth"] == "Bearer test-gemini-key"
    assert seen["body"]["model"] == "gemini-3.5-flash-lite"
    assert seen["body"]["response_format"] == {"type": "json_object"}
    system = seen["body"]["messages"][0]
    assert system["role"] == "system" and '"verdict"' in system["content"]


async def test_gemini_embeddings_use_the_gemini_embedding_model():
    seen = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen["url"] = str(request.url)
        seen["body"] = json.loads(request.content)
        return httpx.Response(200, json={"data": [{"index": 1, "embedding": [0.2]}, {"index": 0, "embedding": [0.1]}]})

    vectors = await client_for(gemini_settings(), handler).embed(["a", "b"])
    assert vectors == [[0.1], [0.2]]
    assert seen["url"].endswith("/v1beta/openai/embeddings")
    assert seen["body"]["model"] == "gemini-embedding-001"


async def test_openai_provider_is_unchanged():
    seen = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen["url"] = str(request.url)
        seen["body"] = json.loads(request.content)
        return httpx.Response(200, json={"choices": [{"message": {"content": '{"verdict": "ok", "confidence": 1}'}, "finish_reason": "stop"}]})

    settings = Settings(LLM_PROVIDER="openai", OPENAI_API_KEY="k")
    await client_for(settings, handler).chat_json([{"role": "user", "content": "x"}], Answer)
    assert seen["url"] == "https://api.openai.com/v1/chat/completions"
    assert seen["body"]["response_format"]["type"] == "json_schema"


async def test_overloaded_model_is_retried_then_succeeds(monkeypatch):
    monkeypatch.setattr("app.services.openai_client.RETRY_DELAYS", (0.0, 0.0))
    calls = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(1)
        if len(calls) < 3:
            return httpx.Response(503, json={"error": "overloaded"})
        return httpx.Response(200, json={"choices": [{"message": {"content": '{"verdict": "ok", "confidence": 1}'}, "finish_reason": "stop"}]})

    answer = await client_for(gemini_settings(), handler).chat_json([{"role": "user", "content": "x"}], Answer)
    assert answer.verdict == "ok" and len(calls) == 3


async def test_persistent_503_still_fails_after_the_retries(monkeypatch):
    monkeypatch.setattr("app.services.openai_client.RETRY_DELAYS", (0.0,))
    calls = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(1)
        return httpx.Response(503, json={})

    with pytest.raises(Exception, match="HTTP 503"):
        await client_for(gemini_settings(), handler).chat([{"role": "user", "content": "x"}])
    assert len(calls) == 2


async def test_missing_key_is_reported_by_its_own_name_and_rate_limits_are_mapped(monkeypatch):
    monkeypatch.setattr("app.services.openai_client.RETRY_DELAYS", ())
    client = client_for(Settings(LLM_PROVIDER="gemini"), lambda request: httpx.Response(200, json={}))
    with pytest.raises(OllamaUnavailable, match="GEMINI_API_KEY"):
        await client.chat([{"role": "user", "content": "x"}])
    health = await client.health()
    assert health["reachable"] is False and "GEMINI_API_KEY" in health["error"]

    limited = client_for(gemini_settings(), lambda request: httpx.Response(429, json={"error": "quota"}))
    with pytest.raises(Exception, match="rate limiting"):
        await limited.chat([{"role": "user", "content": "x"}])


def test_production_requires_the_gemini_key():
    with pytest.raises(RuntimeError, match="GEMINI_API_KEY"):
        Settings(APP_ENV="production", LLM_PROVIDER="gemini", FORGE_ENABLED=False).assert_safe_for_environment()
    Settings(APP_ENV="production", LLM_PROVIDER="gemini", GEMINI_API_KEY="k", FORGE_ENABLED=False).assert_safe_for_environment()
