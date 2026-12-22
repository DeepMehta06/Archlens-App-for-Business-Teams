"""Local stand-ins for Supabase and OpenAI, for development and tests only.

Enabled by ``SKILLS_LOCAL_BACKENDS=1`` (refused when ``SKILLS_ENV=production``) and
installed from settings before any Skills service module is imported. The existing modules keep
calling ``create_client(...)`` and ``openai.OpenAI(...)`` exactly as written; they simply
receive these objects, so the real Skills service code paths (skill-matrix post-processing,
taxonomy standardisation, gap analysis) run unchanged against local data.

- ``FakeSupabaseClient``: the subset of the supabase-py query builder Skills service uses, backed
  by a JSON file and seeded with the real ``INITIAL_SKILLS_TAXONOMY``.
- ``FakeOpenAI``: deterministic, keyword-driven skill matrices for the ideal-skill-matrix
  prompt. Descriptions are prefixed ``[fixture]`` so they can never pass for model output.
"""
import copy
import hashlib
import json
import re
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

_LOCK = threading.RLock()


class FakeAPIError(Exception):
    pass


class _Result:
    def __init__(self, data: Any, count: Optional[int] = None):
        self.data = data
        self.count = count


def _like(value: Any, pattern: str) -> bool:
    if value is None:
        return False
    regex = "^" + ".*".join(re.escape(part) for part in str(pattern).split("%")) + "$"
    return re.match(regex, str(value), re.IGNORECASE) is not None


class _Query:
    def __init__(self, client: "FakeSupabaseClient", table: str):
        self._client = client
        self._table = table
        self._mode = "select"
        self._payload: Any = None
        self._filters: list = []
        self._order: list = []
        self._limit: Optional[int] = None
        self._offset = 0
        self._single = False
        self._maybe_single = False
        self._count = None

    def select(self, *_columns: str, count: Optional[str] = None):
        self._count = count
        return self

    def insert(self, data: Any, **_kwargs: Any):
        self._mode, self._payload = "insert", data
        return self

    def upsert(self, data: Any, **_kwargs: Any):
        self._mode, self._payload = "upsert", data
        return self

    def update(self, data: dict, **_kwargs: Any):
        self._mode, self._payload = "update", data
        return self

    def delete(self, **_kwargs: Any):
        self._mode = "delete"
        return self

    def _add(self, fn):
        self._filters.append(fn)
        return self

    def eq(self, column: str, value: Any):
        return self._add(lambda r: r.get(column) == value)

    def neq(self, column: str, value: Any):
        return self._add(lambda r: r.get(column) != value)

    def gt(self, column: str, value: Any):
        return self._add(lambda r: r.get(column) is not None and r.get(column) > value)

    def gte(self, column: str, value: Any):
        return self._add(lambda r: r.get(column) is not None and r.get(column) >= value)

    def lt(self, column: str, value: Any):
        return self._add(lambda r: r.get(column) is not None and r.get(column) < value)

    def lte(self, column: str, value: Any):
        return self._add(lambda r: r.get(column) is not None and r.get(column) <= value)

    def ilike(self, column: str, pattern: str):
        return self._add(lambda r: _like(r.get(column), pattern))

    def like(self, column: str, pattern: str):
        return self.ilike(column, pattern)

    def in_(self, column: str, values: list):
        return self._add(lambda r: r.get(column) in set(values))

    def is_(self, column: str, value: Any):
        target = None if value in (None, "null") else value
        return self._add(lambda r: r.get(column) is target)

    def contains(self, column: str, values: list):
        lowered = {str(v).casefold() for v in values}
        return self._add(lambda r: lowered <= {str(v).casefold() for v in (r.get(column) or [])})

    def filter(self, column: str, operator: str, value: Any):
        if operator == "eq":
            return self.eq(column, value)
        if operator in ("ilike", "like"):
            return self.ilike(column, value)
        raise NotImplementedError(f"FakeSupabase filter operator {operator!r} is not implemented")

    def or_(self, *_args: Any, **_kwargs: Any):
        raise NotImplementedError("FakeSupabase does not implement or_()")

    def order(self, column: str, desc: bool = False, **_kwargs: Any):
        self._order.append((column, desc))
        return self

    def limit(self, size: int, **_kwargs: Any):
        self._limit = size
        return self

    def range(self, start: int, end: int, **_kwargs: Any):
        self._offset, self._limit = start, end - start + 1
        return self

    def single(self):
        self._single = True
        return self

    def maybe_single(self):
        self._maybe_single = True
        return self

    def _matches(self, row: dict) -> bool:
        return all(fn(row) for fn in self._filters)

    def execute(self) -> _Result:
        with _LOCK:
            rows = self._client._tables.setdefault(self._table, [])
            if self._mode in ("insert", "upsert"):
                items = self._payload if isinstance(self._payload, list) else [self._payload]
                stored = []
                for item in items:
                    row = copy.deepcopy(item)
                    row.setdefault("id", str(uuid.uuid4()))
                    row.setdefault("created_at", datetime.now(timezone.utc).isoformat())
                    if self._mode == "upsert":
                        rows[:] = [r for r in rows if r.get("id") != row["id"]]
                    rows.append(row)
                    stored.append(copy.deepcopy(row))
                self._client._save()
                return _Result(stored)
            matched = [r for r in rows if self._matches(r)]
            if self._mode == "update":
                for row in matched:
                    row.update(copy.deepcopy(self._payload))
                self._client._save()
                return _Result(copy.deepcopy(matched))
            if self._mode == "delete":
                rows[:] = [r for r in rows if not self._matches(r)]
                self._client._save()
                return _Result(copy.deepcopy(matched))
            for column, desc in reversed(self._order):
                matched.sort(key=lambda r: (r.get(column) is None, r.get(column)), reverse=desc)
            matched = matched[self._offset:]
            if self._limit is not None:
                matched = matched[: self._limit]
            data = copy.deepcopy(matched)
            if self._single:
                if len(data) != 1:
                    raise FakeAPIError("JSON object requested, multiple (or no) rows returned")
                return _Result(data[0])
            if self._maybe_single:
                return _Result(data[0] if data else None)
            return _Result(data, len(data) if self._count else None)


class _Rpc:
    def __init__(self, client: "FakeSupabaseClient", name: str, params: dict):
        self._client, self._name, self._params = client, name, params

    def execute(self) -> _Result:
        if self._name == "increment_skill_usage":
            with _LOCK:
                for row in self._client._tables.get("skills_taxonomy", []):
                    if row.get("skill_id") == self._params.get("p_skill_id"):
                        row["usage_count"] = int(row.get("usage_count") or 0) + 1
                self._client._save()
            return _Result(None)
        return _Result([])


class FakeSupabaseClient:
    def __init__(self, path: Path):
        self._path = path
        self._tables: dict[str, list] = {}
        if path.exists():
            self._tables = json.loads(path.read_text("utf-8"))
        if not self._tables.get("skills_taxonomy"):
            self._tables["skills_taxonomy"] = taxonomy_rows()
            self._save()

    def table(self, name: str) -> _Query:
        return _Query(self, name)

    def from_(self, name: str) -> _Query:
        return self.table(name)

    def rpc(self, name: str, params: Optional[dict] = None) -> _Rpc:
        return _Rpc(self, name, params or {})

    def _save(self) -> None:
        self._path.parent.mkdir(parents=True, exist_ok=True)
        tmp = self._path.with_suffix(".tmp")
        tmp.write_text(json.dumps(self._tables, ensure_ascii=False, default=str), "utf-8")
        tmp.replace(self._path)


def taxonomy_rows() -> list[dict]:
    from data.initial_skills_taxonomy import COMPETENCY_RANGES, INITIAL_SKILLS_TAXONOMY

    rows = []
    for category, groups in INITIAL_SKILLS_TAXONOMY.items():
        subgroups = groups.items() if isinstance(groups, dict) else [(None, groups)]
        bounds = COMPETENCY_RANGES.get(category, {"min": 1, "max": 100})
        for subcategory, skills in subgroups:
            for skill in skills:
                rows.append(
                    {
                        "id": str(uuid.uuid5(uuid.NAMESPACE_URL, f"taxonomy:{skill['skill_id']}")),
                        "skill_id": skill["skill_id"],
                        "canonical_name": skill["canonical_name"],
                        "category": category,
                        "subcategory": subcategory,
                        "description": skill.get("description", ""),
                        "aliases": skill.get("aliases", []),
                        "keywords": skill.get("keywords", []),
                        "industry_tags": skill.get("industry_tags", []),
                        "competency_range_min": bounds["min"],
                        "competency_range_max": bounds["max"],
                        "source_type": "manual",
                        "usage_count": 0,
                        "confidence_score": 1.0,
                        "status": "active",
                    }
                )
    return rows


CUE_SKILLS = [
    (r"payment|payments|upi|credit card|debit card|cards?|checkout|gateway|razorpay|stripe|paypal|transaction",
     [("domain_knowledge", "Payment Systems", 80), ("technical_skills", "API Development", 70)]),
    (r"refund|refunds|chargeback|pci|kyc|aml|compliance|regulat\w*",
     [("domain_knowledge", "Financial Regulations", 75)]),
    (r"tests?|testing|qa|uat|quality assurance", [("technical_skills", "Software Testing", 65)]),
    (r"api|apis|integration|integrate|webhook|whatsapp|sms|third[- ]party",
     [("technical_skills", "API Development", 65)]),
    (r"mobile app|android|ios", [("technical_skills", "Mobile App Development", 70)]),
    (r"login|auth|authentication|password|otp|security|encrypt\w*",
     [("technical_skills", "Application Security", 75)]),
    (r"dashboard|report|reports|analytics", [("technical_skills", "SQL", 60)]),
    (r"database|data model|records", [("technical_skills", "PostgreSQL", 60)]),
]


def _job_description_section(prompt: str) -> str:
    start = prompt.find("Job Description:")
    end = prompt.find("Return the response as a JSON", start)
    return prompt[start:end] if start >= 0 else prompt


def fixture_skill_matrix(prompt: str) -> dict:
    text = _job_description_section(prompt)
    lowered = text.casefold()
    chosen: dict[tuple[str, str], int] = {}
    for pattern, skills in CUE_SKILLS:
        if re.search(rf"\b(?:{pattern})\b", lowered):
            for category, name, level in skills:
                chosen[(category, name)] = max(level, chosen.get((category, name), 0))
    for row in taxonomy_rows():
        names = [row["canonical_name"], *row.get("aliases", [])]
        if any(re.search(rf"(?<![\w.]){re.escape(n.casefold())}(?![\w.])", lowered) for n in names if len(n) > 2):
            key = (row["category"], row["canonical_name"])
            chosen.setdefault(key, 60)
    excerpt = " ".join(text.replace("Job Description:", "").split())[:140]
    matrix: dict[str, list] = {"technical_skills": [], "soft_skills": [], "domain_knowledge": []}
    for (category, name), level in sorted(chosen.items()):
        entry = {
            "name": name,
            "competency_level": level,
            "description": f"[fixture] Keyword rule matched in: {excerpt}",
        }
        if category == "domain_knowledge":
            entry.update({"knowledge_areas": [], "business_impact": ""})
        elif category == "technical_skills":
            entry["associated_metrics"] = []
        else:
            entry["key_indicators"] = []
        matrix.setdefault(category, []).append(entry)
    return matrix


class _Message:
    def __init__(self, content: str):
        self.content = content


class _Choice:
    def __init__(self, content: str):
        self.message = _Message(content)
        self.finish_reason = "stop"


class _Completion:
    def __init__(self, content: str):
        self.choices = [_Choice(content)]


class _Completions:
    def create(self, model: str = "", messages: Optional[list] = None, **_kwargs: Any) -> _Completion:
        prompt = (messages or [{}])[-1].get("content", "")
        if "create a comprehensive skill matrix" in prompt:
            return _Completion(json.dumps(fixture_skill_matrix(prompt)))
        raise NotImplementedError("FakeOpenAI only implements the ideal skill matrix prompt")


class _Chat:
    def __init__(self):
        self.completions = _Completions()


class _Embedding:
    def __init__(self, index: int, vector: list[float]):
        self.index = index
        self.embedding = vector


class _EmbeddingResponse:
    def __init__(self, data: list):
        self.data = data


class _Embeddings:
    def create(self, model: str = "", input: Any = None, **_kwargs: Any) -> _EmbeddingResponse:
        texts = input if isinstance(input, list) else [input]
        vectors = []
        for i, text in enumerate(texts):
            digest = hashlib.sha256(str(text).encode("utf-8")).digest()
            vectors.append(_Embedding(i, [b / 255.0 for b in digest[:16]]))
        return _EmbeddingResponse(vectors)


class FakeOpenAI:
    def __init__(self, *_args: Any, **_kwargs: Any):
        self.chat = _Chat()
        self.embeddings = _Embeddings()


def install_local_backends(data_path: Path, environment: str) -> None:
    if environment == "production":
        raise RuntimeError("SKILLS_LOCAL_BACKENDS cannot be enabled in production")
    import openai
    import supabase

    client = FakeSupabaseClient(data_path)
    supabase.create_client = lambda *_args, **_kwargs: client
    openai.OpenAI = FakeOpenAI
