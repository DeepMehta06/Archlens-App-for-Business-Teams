"""Skill assessments: generation, answer-key protection and scoring.

Scores are computed on the server from the stored answer key. A result is stored as
``MemberSkillAssessment`` evidence and later combined with the manager's rating by Skills service'
own ``calculate_updated_score`` rule. Nothing here invents a score: an unanswered or failed
assessment leaves the member's skill as unassessed.
"""
import logging
import threading

from django.conf import settings
from django.db import close_old_connections, transaction
from django.utils import timezone

from forge_adapter import generation
from forge_adapter.models import AssessmentSession, MemberSkillAssessment
from forge_adapter.services import _skill_key, competency_label

logger = logging.getLogger(__name__)

WEIGHTS = {"easy": 1, "medium": 2, "hard": 3}
QUESTIONS_PER_SKILL = 5
MIN_QUESTIONS_FOR_CONFIDENCE = 5


class AssessmentError(Exception):
    def __init__(self, code: str, message: str, status: int = 400):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status


def build_questions(skills: list[dict], context: str) -> list[dict]:
    questions = []
    for skill in skills:
        key = _skill_key({"name": skill["skill_name"]})
        generated = generation.generate_questions(skill, QUESTIONS_PER_SKILL, context)
        for n, q in enumerate(generated, start=1):
            questions.append({**q, "id": f"{key}-{n}", "skill_key": key, "skill_name": skill["skill_name"]})
    return questions


def _generate(session_id) -> None:
    close_old_connections()
    try:
        session = AssessmentSession.objects.get(id=session_id)
        questions = build_questions(session.skills_json, session.context)
        AssessmentSession.objects.filter(id=session_id).update(
            questions_json=questions, status=AssessmentSession.STATUS_READY, updated_at=timezone.now()
        )
    except Exception as exc:
        logger.exception("assessment_generation_failed", extra={"assessment_id": str(session_id)})
        message = exc.args[0] if isinstance(exc, generation.GenerationError) and exc.args else "Question generation failed"
        AssessmentSession.objects.filter(id=session_id).update(
            status=AssessmentSession.STATUS_FAILED, error_message=str(message)[:500], updated_at=timezone.now()
        )
    finally:
        close_old_connections()


def start_generation(session: AssessmentSession) -> None:
    if settings.FORGE_JOBS_INLINE:
        _generate(session.id)
    else:
        threading.Thread(target=_generate, args=(session.id,), daemon=True).start()


def public_questions(session: AssessmentSession) -> list[dict]:
    """The learner's view: no answer key, no explanations."""
    return [
        {k: q[k] for k in ("id", "skill_key", "skill_name", "type", "difficulty", "question", "options")}
        for q in session.questions_json
    ]


def session_out(session: AssessmentSession, *, viewer: str | None, include_questions: bool = False) -> dict:
    result = session.result_json
    if result and viewer != session.account_id:
        result = {**result, "review": []}
    out = {
        "id": str(session.id),
        "account_id": session.account_id,
        "requested_by": session.requested_by,
        "title": session.title,
        "context": session.context,
        "skills": session.skills_json,
        "status": session.status,
        "error_message": session.error_message,
        "question_count": len(session.questions_json),
        "created_at": session.created_at.isoformat(),
        "submitted_at": session.submitted_at.isoformat() if session.submitted_at else None,
        "result": result,
    }
    if include_questions and session.status == AssessmentSession.STATUS_READY:
        out["questions"] = public_questions(session)
    return out


def score(session: AssessmentSession, answers: dict) -> dict:
    by_id = {q["id"]: q for q in session.questions_json}
    unknown = [k for k in answers if k not in by_id]
    if unknown:
        raise AssessmentError("unknown_question", "Answers reference questions that are not in this assessment.")
    for value in answers.values():
        if not isinstance(value, int) or isinstance(value, bool) or not 0 <= value <= 3:
            raise AssessmentError("invalid_answer", "Each answer must be an option number from 0 to 3.")
    missing = [q["id"] for q in session.questions_json if q["id"] not in answers]
    if missing:
        raise AssessmentError("incomplete_answers", f"Answer every question first ({len(missing)} left).")

    skills_result = []
    review = []
    for skill in session.skills_json:
        key = _skill_key({"name": skill["skill_name"]})
        questions = [q for q in session.questions_json if q["skill_key"] == key]
        total = sum(WEIGHTS[q["difficulty"]] for q in questions)
        earned = 0
        correct = 0
        missed = []
        for q in questions:
            ok = answers[q["id"]] == q["correct_index"]
            if ok:
                earned += WEIGHTS[q["difficulty"]]
                correct += 1
            else:
                missed.append(q["concept"])
            review.append(
                {
                    "question_id": q["id"],
                    "skill_name": q["skill_name"],
                    "question": q["question"],
                    "options": q["options"],
                    "chosen_index": answers[q["id"]],
                    "correct_index": q["correct_index"],
                    "correct": ok,
                    "explanation": q["explanation"],
                }
            )
        competency = round(100 * earned / total) if total else 0
        skills_result.append(
            {
                "skill_name": skill["skill_name"],
                "skill_key": key,
                "competency": competency,
                "level": competency_label(competency),
                "questions": len(questions),
                "correct": correct,
                "missed_concepts": missed,
                "confidence": "normal" if len(questions) >= MIN_QUESTIONS_FOR_CONFIDENCE else "low",
                "required_level": skill.get("required_level"),
            }
        )
    return {"skills": skills_result, "review": review}


def submit(session: AssessmentSession, answers: dict) -> AssessmentSession:
    if session.status == AssessmentSession.STATUS_SUBMITTED:
        return session
    if session.status != AssessmentSession.STATUS_READY:
        raise AssessmentError("not_ready", "This assessment is not ready to be taken.", 409)
    result = score(session, answers)
    with transaction.atomic():
        locked = AssessmentSession.objects.select_for_update().get(id=session.id)
        if locked.status == AssessmentSession.STATUS_SUBMITTED:
            return locked
        for item in result["skills"]:
            missed = item["missed_concepts"]
            MemberSkillAssessment.objects.update_or_create(
                installation_id=locked.installation_id,
                account_id=locked.account_id,
                skill_id=item["skill_key"],
                defaults={
                    "skill_name": item["skill_name"],
                    "competency": item["competency"],
                    "assessment_id": locked.id,
                    "details": {
                        "assessment_type": "forge_quiz",
                        "root_problem": ("Missed concepts: " + "; ".join(missed)) if missed else "No weak concepts found in this assessment.",
                        "evidence": f"{item['correct']}/{item['questions']} questions correct (difficulty-weighted)",
                        "confidence": item["confidence"],
                    },
                },
            )
        locked.answers_json = answers
        locked.result_json = {"skills": result["skills"], "review": result["review"]}
        locked.status = AssessmentSession.STATUS_SUBMITTED
        locked.submitted_at = timezone.now()
        locked.save()
    return locked
