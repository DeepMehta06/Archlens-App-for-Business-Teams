"""Content generation for assessments and learning paths.

Production: both go to the configured OpenAI-compatible chat model (OpenAI, or Google Gemini
through its OpenAI-compatible endpoint; see ``LLM_PROVIDER`` in settings). Learning paths use
Skills service' own ADDIE prompt builders and result validator. Local mode
(``SKILLS_LOCAL_BACKENDS=1``, refused in production) uses deterministic fixtures whose text
is prefixed ``[fixture]`` so they can never pass for model output.

The answer key never leaves the server; ``assessments.public_questions`` strips it.
"""
import hashlib
import json
import logging
import os
from typing import Any

from django.conf import settings

logger = logging.getLogger(__name__)

QUESTION_TYPES = ("multiple_choice", "scenario")
DIFFICULTIES = ("easy", "medium", "hard")
MAX_QUESTIONS_PER_SKILL = 8

QUESTION_PROMPT = """You are an expert technical assessor. Write {count} multiple-choice questions that test real, practical competence in the skill below. Mix the difficulty (easy, medium, hard) and include at least one scenario-based question.

SKILL: {skill}
CATEGORY: {category}
TARGET LEVEL: {level}/100 ({label})
CONTEXT (why the team needs it): {context}

Rules:
- Exactly 4 options per question, exactly one correct.
- No trick questions, no questions about unrelated skills, no trivia.
- Each question must name the concept it tests in "concept".
- Explanations are shown to the learner after submission.

Return ONLY JSON: {{"questions": [{{"type": "multiple_choice|scenario", "difficulty": "easy|medium|hard", "concept": "...", "question": "...", "options": ["A","B","C","D"], "correct_index": 0, "explanation": "..."}}]}}"""


class GenerationError(Exception):
    pass


def _reason(exc: Exception) -> str:
    """What the user is told: overload and rate limits are transient, anything else is named."""
    name = type(exc).__name__
    if name in ("InternalServerError", "RateLimitError", "APIConnectionError", "APITimeoutError"):
        return "The AI model is busy right now (it is rate limited or overloaded). Try again in a minute."
    return name


def _local() -> bool:
    return bool(settings.SKILLS_LOCAL_BACKENDS)


def validate_questions(raw: Any, count: int) -> list[dict]:
    """Reject anything that is not a well-formed question; never repair silently."""
    items = raw.get("questions") if isinstance(raw, dict) else raw
    if not isinstance(items, list):
        raise GenerationError("Model returned no question list")
    clean = []
    seen = set()
    for item in items:
        if not isinstance(item, dict):
            continue
        options = item.get("options")
        correct = item.get("correct_index")
        text = str(item.get("question", "")).strip()
        if (
            not text
            or not isinstance(options, list)
            or len(options) != 4
            or len({str(o).strip().lower() for o in options}) != 4
            or not isinstance(correct, int)
            or isinstance(correct, bool)
            or not 0 <= correct <= 3
            or text.lower() in seen
        ):
            continue
        seen.add(text.lower())
        difficulty = item.get("difficulty") if item.get("difficulty") in DIFFICULTIES else "medium"
        qtype = item.get("type") if item.get("type") in QUESTION_TYPES else "multiple_choice"
        clean.append(
            {
                "type": qtype,
                "difficulty": difficulty,
                "concept": str(item.get("concept") or "").strip()[:200] or "general",
                "question": text[:1500],
                "options": [str(o).strip()[:500] for o in options],
                "correct_index": correct,
                "explanation": str(item.get("explanation") or "").strip()[:1500],
            }
        )
    if len(clean) < max(3, count - 2):
        raise GenerationError(f"Model returned only {len(clean)} usable question(s)")
    return clean[:count]


def _fixture_questions(skill: dict, count: int) -> list[dict]:
    name = skill["skill_name"]
    seed = hashlib.sha256(name.lower().encode()).digest()
    difficulties = ["easy", "easy", "medium", "medium", "hard", "medium", "hard", "easy"]
    questions = []
    for i in range(count):
        correct = seed[i] % 4
        options = [f"[fixture] Option {chr(65 + j)} for {name} question {i + 1}" for j in range(4)]
        questions.append(
            {
                "type": "scenario" if i % 3 == 2 else "multiple_choice",
                "difficulty": difficulties[i % len(difficulties)],
                "concept": f"{name} concept {i + 1}",
                "question": f"[fixture] Question {i + 1} on {name}: which option is correct?",
                "options": options,
                "correct_index": correct,
                "explanation": f"[fixture] Option {chr(65 + correct)} is the fixture's correct answer.",
            }
        )
    return questions


def _complete(prompt: str, temperature: float) -> str:
    """One chat completion against the configured provider (OpenAI, or Gemini through its
    OpenAI-compatible endpoint; see LLM_PROVIDER in settings). JSON mode, no streaming."""
    import openai

    options = {}
    if os.getenv("SKILLS_REASONING_EFFORT"):
        options["reasoning_effort"] = os.environ["SKILLS_REASONING_EFFORT"]
    response = openai.OpenAI(api_key=os.getenv("OPENAI_API_KEY"), max_retries=6).chat.completions.create(  # a free-tier model returns 503 in bursts
        model=os.getenv("SKILLS_CHAT_MODEL", "gpt-4o"),
        messages=[{"role": "user", "content": prompt}],
        response_format={"type": "json_object"},
        temperature=temperature,
        timeout=60,
        **options,
    )
    return response.choices[0].message.content


def generate_questions(skill: dict, count: int, context: str) -> list[dict]:
    count = max(3, min(int(count), MAX_QUESTIONS_PER_SKILL))
    if _local():
        return _fixture_questions(skill, count)
    from forge_adapter.services import competency_label

    level = int(skill.get("required_level") or 70)
    prompt = QUESTION_PROMPT.format(
        count=count,
        skill=skill["skill_name"],
        category=skill.get("category") or "technical",
        level=level,
        label=competency_label(level),
        context=(context or "General team delivery")[:800],
    )
    last: Exception = GenerationError("no attempt")
    for _ in range(2):
        try:
            return validate_questions(json.loads(_complete(prompt, temperature=0.4)), count)
        except Exception as exc:  # retried once, then surfaced as a failed assessment
            last = exc
            logger.warning("question_generation_retry", extra={"skill": skill["skill_name"], "error": type(exc).__name__})
    raise GenerationError(f"Question generation failed: {_reason(last)}")


DEFAULT_LEARNER_PROFILE = {
    "learning_approaches": {"primary": "visual", "secondary": "reading"},
    "content_preferences": ["documents", "videos"],
    "cognitive_profile": {"prefers_chunked_learning": True, "cognitive_load_preference": "medium"},
    "optimal_conditions": {"environment": "quiet", "time_of_day": "morning"},
    "phase_duration": "medium",
    "content_recommendations": {"format_preferences": ["structured", "interactive"], "delivery_method": "progressive"},
    "learning_velocity": {"estimated_velocity": 1.0},
    "style_distribution": {"primary_style": "visual"},
}


def _fixture_path(gap: dict) -> dict:
    skill = gap["skill_name"]
    steps = max(3, min(6, round((gap["target_level"] - gap["current_level"]) + 2)))
    nodes = []
    share = round(100 / steps)
    kinds = ["article", "video", "document", "audio", "article", "document"]
    for n in range(1, steps + 1):
        nodes.append(
            {
                "node_number": n,
                "node_type": kinds[(n - 1) % len(kinds)],
                "scope": f"[fixture] {skill} step {n}",
                "description": f"[fixture] Structured study unit {n} for {skill}.",
                "gap_reduction_percentage": share if n < steps else 100 - share * (steps - 1),
                "estimated_duration_minutes": 45 + 15 * n,
                "learning_objectives": [f"[fixture] Objective {n} for {skill}"],
                "key_concepts": [f"{skill} concept {n}"],
                "prerequisites": [] if n == 1 else [f"Step {n - 1}"],
                "difficulty_level": "beginner" if n <= steps // 3 else "intermediate" if n <= 2 * steps // 3 else "advanced",
            }
        )
    return {
        "analysis": {
            "skill_complexity": "intermediate",
            "estimated_total_hours": round(sum(n["estimated_duration_minutes"] for n in nodes) / 60, 1),
            "learning_difficulty": "medium",
            "key_challenges": [f"[fixture] Applying {skill} under delivery pressure"],
            "success_factors": ["[fixture] Practice on real project work"],
        },
        "design": {
            "node_count": len(nodes),
            "progression_strategy": "[fixture] Each step builds on the previous one.",
            "content_strategy": "[fixture] Mixed formats.",
        },
        "learning_objectives": [f"[fixture] Reach the target level in {skill}"],
        "success_criteria": [f"[fixture] Pass a follow-up {skill} assessment"],
        "prerequisites": [],
        "nodes": nodes,
    }


ADDIE_FORMAT = """Return ONLY a JSON object in exactly this shape:
{"analysis": {"skill_complexity": "beginner|intermediate|advanced", "estimated_total_hours": 0, "learning_difficulty": "low|medium|high", "key_challenges": [""], "success_factors": [""]},
 "design": {"node_count": 0, "progression_strategy": "", "content_strategy": ""},
 "learning_objectives": [""], "success_criteria": [""], "prerequisites": [""],
 "nodes": [{"node_number": 1, "node_type": "video|document|article|audio", "scope": "", "description": "", "gap_reduction_percentage": 0, "estimated_duration_minutes": 0, "learning_objectives": [""], "key_concepts": [""], "prerequisites": [""], "difficulty_level": "beginner|intermediate|advanced"}]}
The gap_reduction_percentage values across all nodes should add up to about 100."""


def generate_learning_path(gap: dict) -> tuple[dict, str]:
    """Returns (path, source). ``gap`` uses Skills service' own ADDIE input shape (levels out of 10).

    Production reuses Skills service' ADDIE prompt builders and its result validator unchanged, but
    sends the prompt straight to the configured model instead of through CrewAI, which keeps
    the call to one JSON completion that works the same on OpenAI and Gemini."""
    if _local():
        return _fixture_path(gap), "fixture"
    from personalized_learning.agents.addie_agent import ADDIEAgent

    agent = ADDIEAgent.__new__(ADDIEAgent)  # skip __init__: it builds a CrewAI LLM we do not use
    prompt = agent._create_addie_prompt(agent._build_skill_context(gap), agent._build_learner_context(DEFAULT_LEARNER_PROFILE))
    last: Exception = GenerationError("no attempt")
    for _ in range(2):
        try:
            result = agent._validate_and_clean_result(json.loads(_complete(prompt + "\n\n" + ADDIE_FORMAT, temperature=0.3)))
            if isinstance(result, dict) and result.get("nodes"):
                return result, "addie_prompt"
            last = GenerationError("ADDIE result had no learning nodes")
        except Exception as exc:
            last = exc
            logger.warning("learning_path_retry", extra={"error": type(exc).__name__})
    raise GenerationError(f"Learning path generation failed: {_reason(last)}")
