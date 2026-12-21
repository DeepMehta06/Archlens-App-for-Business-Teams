"""Deterministic local stand-in for the language model (``LLM_PROVIDER=fixture``).

For local development and end-to-end tests only: it is refused in production by
``Settings.assert_safe_for_environment``. It answers the two structured stages the Forge
workflow needs, extraction and change detection, with transparent keyword rules, so the
real ArchLens code around the model (quote rebuilding, hedge downgrades, id validation,
snapshots, candidate filing) runs exactly as it does with Gemma. Every explanation it writes
is prefixed with ``[fixture]`` so its output can never be mistaken for a model judgement.
"""
import json
import re
from typing import Any, Optional

from app.services.hedging import find_hedges
from app.services.ledger import title_tokens
from app.services.lexical_search import STOPWORDS
from app.services.ollama_client import ChatResult, OllamaBadResponse, OllamaClient

_CHUNK_RE = re.compile(r"^\[CHUNK (?P<id>[^\]]+)\]$")
_UNIT_RE = re.compile(r"^\[(?P<n>\d+)\]\s(?P<body>.*)$")
_NUMBER_RE = re.compile(r"\d+(?:[.,]\d+)?")
_REQUIREMENT_CUES = re.compile(
    r"\b(must|should|need|needs|want|wants|require|required|requires|chahiye|zaroori|have to|has to|"
    r"support|allow|allows|integrate|integration|add|deadline|budget|weeks|days|lakh|launch|deliver|"
    r"only|before|within|accept|send|show|enable|let)\b",
    re.IGNORECASE,
)
_CONSTRAINT_CUES = re.compile(r"\b(budget|lakh|crore|rs|inr|usd|weeks?|days?|months?|deadline|timeline|launch)\b|[₹$]", re.IGNORECASE)
_DECISION_CUES = re.compile(r"\b(decided|final|finalised|finalized|confirmed|agreed)\b", re.IGNORECASE)
_HIGH_RISK_CUES = re.compile(
    r"\b(pay|payment|payments|upi|card|cards|refund|refunds|security|password|legal|gdpr|hipaa|compliance|"
    r"budget|lakh|advance|transaction|transactions)\b",
    re.IGNORECASE,
)
_CONFLICT_CUES = re.compile(
    r"\b(instead|change|changed|no longer|not needed|don't|do not|dont|nahi|mat|remove|drop|cancel|"
    r"replace|kar do|ab)\b",
    re.IGNORECASE,
)


_CUE_WORDS = {
    "must", "should", "need", "want", "require", "required", "chahiye", "zaroori", "add", "also", "please",
    "allow", "support", "enable", "let", "kar", "karo", "karna", "hona", "hai", "nahi", "bhi", "sake",
}


def _meaningful(text: str) -> set[str]:
    return {t for t in title_tokens(text) if t not in STOPWORDS and t not in _CUE_WORDS}


def _numbers(text: str) -> set[str]:
    return {n.replace(",", "") for n in _NUMBER_RE.findall(text)}


def _title(text: str) -> str:
    words = [w.strip(".,!?;:\"'()") for w in text.split()]
    words = [w for w in words if w]
    return " ".join(words[:8]) or text[:60]


def _participant_roles(lines: list[str]) -> dict[str, str]:
    for line in lines:
        if line.startswith("PARTICIPANTS:"):
            roles = {}
            for part in line[len("PARTICIPANTS:"):].split(";"):
                if "=" in part:
                    name, role = part.split("=", 1)
                    roles[name.strip()] = "you" if role.strip().startswith("you") else role.strip()
            return roles
    return {}


def _split_sender(body: str, roles: dict[str, str]) -> tuple[Optional[str], str]:
    for name in roles:
        prefix = f"{name}: "
        if body.startswith(prefix):
            return name, body[len(prefix):]
    return None, body


def extraction_payload(rendered: str) -> dict[str, Any]:
    lines = rendered.splitlines()
    roles = _participant_roles(lines)
    items: list[dict[str, Any]] = []
    chunk_id: Optional[str] = None
    for line in lines:
        chunk = _CHUNK_RE.match(line.strip())
        if chunk:
            chunk_id = chunk["id"]
            continue
        unit = _UNIT_RE.match(line.strip())
        if not unit or chunk_id is None:
            continue
        sender, text = _split_sender(unit["body"], roles)
        if sender and roles.get(sender) == "you":
            continue
        if not _REQUIREMENT_CUES.search(text) or len(text.split()) < 3:
            continue
        if _DECISION_CUES.search(text):
            item_type = "decision"
        elif _CONSTRAINT_CUES.search(text):
            item_type = "constraint"
        else:
            item_type = "requirement"
        items.append(
            {
                "item_type": item_type,
                "title": _title(text),
                "description": text.replace(" | ", " ").strip(),
                "evidence_status": "tentative" if find_hedges(text) else "explicit",
                "risk_level": "high" if _HIGH_RISK_CUES.search(text) else "medium",
                "evidence": [{"chunk_id": chunk_id, "units": [int(unit["n"])]}],
            }
        )
    return {"items": items, "questions": []}


def _section(content: str, name: str, following: Optional[str]) -> list[str]:
    start = content.find(f"{name}:\n")
    if start < 0:
        return []
    start += len(name) + 2
    end = content.find(f"\n\n{following}:", start) if following else -1
    return [line for line in content[start: end if end >= 0 else None].splitlines() if line.strip()]


def change_payload(content: str) -> dict[str, Any]:
    baseline = []
    for line in _section(content, "BASELINE", "INCOMING"):
        display_id = line.split(" ", 1)[0]
        text = line.split("] ", 1)[1] if "] " in line else line
        baseline.append((display_id, text, _meaningful(text), _numbers(text)))
    changes: list[dict[str, Any]] = []
    for line in _section(content, "INCOMING", "CONTEXT"):
        unit = _UNIT_RE.match(line.strip())
        if not unit:
            continue
        text = unit["body"]
        tokens = _meaningful(text)
        if not tokens:
            continue
        scored = sorted(
            ((len(tokens & b_tokens) / len(tokens), display_id, b_numbers) for display_id, _, b_tokens, b_numbers in baseline),
            reverse=True,
        )
        best, best_id, best_numbers = scored[0] if scored else (0.0, None, set())
        incoming_numbers = _numbers(text)
        if best >= 0.3 and best_id:
            if incoming_numbers and best_numbers and incoming_numbers != best_numbers:
                classification = "contradiction"
                reason = f"numbers differ from {best_id} ({', '.join(sorted(best_numbers))} vs {', '.join(sorted(incoming_numbers))})"
            elif _CONFLICT_CUES.search(text):
                classification = "contradiction"
                reason = f"change wording found while matching {best_id}"
            else:
                classification = "already_covered"
                reason = f"term overlap {best:.2f} with {best_id}"
            related = [best_id]
        elif best < 0.12:
            classification = "new_requirement"
            reason = f"no baseline item shares its key terms (best overlap {best:.2f})"
            related = []
        else:
            classification = "unclear"
            reason = f"partial term overlap {best:.2f} with {best_id}"
            related = []
        changes.append(
            {
                "incoming_claim": text.strip(),
                "classification": classification,
                "related_baseline_ids": related,
                "units": [int(unit["n"])],
                "explanation": f"[fixture] {reason}.",
                "confidence": "high" if best >= 0.5 or best < 0.05 else "medium",
            }
        )
    return {"changes": changes}


class FixtureLLM(OllamaClient):
    @property
    def model(self) -> str:
        return "fixture-deterministic"

    @property
    def embed_model(self) -> str:
        return ""

    async def unload_all(self) -> None:
        return None

    async def installed_models(self) -> list[str]:
        return [self.model]

    async def health(self) -> dict[str, Any]:
        return {
            "reachable": True,
            "model": self.model,
            "model_installed": True,
            "embed_model": "",
            "embed_model_installed": False,
            "error": None,
        }

    async def chat(self, messages: list[dict[str, Any]], *, schema: Optional[dict[str, Any]] = None, **kwargs: Any) -> ChatResult:
        title = (schema or {}).get("title")
        content = messages[-1].get("content") or ""
        if title == "ExtractionOutput":
            return ChatResult(content=json.dumps(extraction_payload(content), ensure_ascii=False), done_reason="stop")
        if title == "ChangeOutput":
            return ChatResult(content=json.dumps(change_payload(content), ensure_ascii=False), done_reason="stop")
        if schema is not None:
            raise OllamaBadResponse(f"The fixture provider does not implement the {title} stage.")
        return ChatResult(content="[fixture] Free-text answers need a real model provider.", done_reason="stop")

    async def stream_chat(self, messages: list[dict[str, Any]], **kwargs: Any):
        yield "[fixture] Free-text answers need a real model provider."

    async def embed(self, texts: list[str]) -> list[list[float]]:
        raise OllamaBadResponse("The fixture provider has no embedding model.")
