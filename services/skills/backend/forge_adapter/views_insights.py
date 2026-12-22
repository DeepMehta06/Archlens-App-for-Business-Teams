"""/forge/v1 views for assessments, learning paths and team analytics.

Who may do what is decided from the verified Forge token: anyone in the installation can request
an assessment or a path for a team member and read results, but only the person it belongs to
can open the questions, submit answers or tick off learning steps.
"""
import logging
import threading

from django.conf import settings
from django.db import IntegrityError, close_old_connections, transaction
from django.utils import timezone
from rest_framework import serializers
from rest_framework.response import Response

from forge_adapter import assessments, generation, insights
from forge_adapter.models import AssessmentSession, LearningPath, TeamMember
from forge_adapter.views import IDEMPOTENCY_KEY, STALE_AFTER, error, forge_view

logger = logging.getLogger(__name__)


def _principal(request):
    return request.auth.principal


def _require_member(request, account_id: str):
    if _principal(request) != account_id:
        return error("not_your_record", "Only the person this belongs to can do that.", 403)
    return None


def _idempotency(request):
    key = request.headers.get("Idempotency-Key", "")
    if not IDEMPOTENCY_KEY.match(key):
        return None, error("idempotency_key_required", "Send an Idempotency-Key header of 8-200 safe characters.", 400)
    return key, None


class AssessmentSkillSerializer(serializers.Serializer):
    skill_name = serializers.CharField(max_length=200)
    category = serializers.CharField(max_length=60, required=False, allow_blank=True)
    required_level = serializers.IntegerField(min_value=0, max_value=100, required=False)


class AssessmentCreateSerializer(serializers.Serializer):
    account_id = serializers.CharField(max_length=128)
    title = serializers.CharField(max_length=300, required=False, allow_blank=True)
    context = serializers.CharField(max_length=2000, required=False, allow_blank=True)
    skills = AssessmentSkillSerializer(many=True, min_length=1, max_length=5)


class AnswersSerializer(serializers.Serializer):
    answers = serializers.DictField(child=serializers.IntegerField())

    def validate_answers(self, value):
        if len(value) > 60:
            raise serializers.ValidationError("Too many answers.")
        return value


@forge_view(["GET", "POST"])
def assessments_collection(request):
    installation = request.auth.installation_id
    if request.method == "GET":
        rows = AssessmentSession.objects.filter(installation_id=installation).order_by("-created_at")[:200]
        account = request.query_params.get("account_id")
        return Response([assessments.session_out(r, viewer=_principal(request)) for r in rows if not account or r.account_id == account])
    key, failure = _idempotency(request)
    if failure:
        return failure
    serializer = AssessmentCreateSerializer(data=request.data)
    if not serializer.is_valid():
        return Response({"error_code": "invalid_request", "message": serializer.errors}, status=400)
    data = serializer.validated_data
    existing = AssessmentSession.objects.filter(installation_id=installation, idempotency_key=key).first()
    if existing:
        return Response({"assessment": assessments.session_out(existing, viewer=_principal(request)), "replayed": True}, status=202)
    if not TeamMember.objects.filter(installation_id=installation, account_id=data["account_id"]).exists():
        return error("member_not_found", "Register the team member first.", 404)
    try:
        with transaction.atomic():
            session = AssessmentSession.objects.create(
                installation_id=installation,
                idempotency_key=key,
                account_id=data["account_id"],
                requested_by=_principal(request) or "unknown",
                title=data.get("title", ""),
                context=data.get("context", ""),
                skills_json=data["skills"],
            )
    except IntegrityError:
        session = AssessmentSession.objects.get(installation_id=installation, idempotency_key=key)
        return Response({"assessment": assessments.session_out(session, viewer=_principal(request)), "replayed": True}, status=202)
    assessments.start_generation(session)
    session.refresh_from_db()
    return Response({"assessment": assessments.session_out(session, viewer=_principal(request)), "replayed": False}, status=202)


@forge_view(["GET"])
def assessment_detail(request, assessment_id):
    session = AssessmentSession.objects.filter(id=assessment_id, installation_id=request.auth.installation_id).first()
    if session is None:
        return error("assessment_not_found", "Assessment not found.", 404)
    if session.status == AssessmentSession.STATUS_GENERATING and timezone.now() - session.updated_at > STALE_AFTER:
        AssessmentSession.objects.filter(id=session.id).update(
            status=AssessmentSession.STATUS_FAILED, error_message="Question generation stopped responding; request a new assessment."
        )
        session.refresh_from_db()
    return Response(assessments.session_out(session, viewer=_principal(request), include_questions=_principal(request) == session.account_id))


@forge_view(["POST"])
def assessment_submit(request, assessment_id):
    session = AssessmentSession.objects.filter(id=assessment_id, installation_id=request.auth.installation_id).first()
    if session is None:
        return error("assessment_not_found", "Assessment not found.", 404)
    denied = _require_member(request, session.account_id)
    if denied:
        return denied
    serializer = AnswersSerializer(data=request.data)
    if not serializer.is_valid():
        return Response({"error_code": "invalid_request", "message": serializer.errors}, status=400)
    replayed = session.status == AssessmentSession.STATUS_SUBMITTED
    try:
        session = assessments.submit(session, serializer.validated_data["answers"])
    except assessments.AssessmentError as exc:
        return error(exc.code, exc.message, exc.status)
    return Response({"assessment": assessments.session_out(session, viewer=_principal(request)), "replayed": replayed})


class LearningPathSerializer(serializers.Serializer):
    account_id = serializers.CharField(max_length=128)
    skill_name = serializers.CharField(max_length=200)
    category = serializers.CharField(max_length=60, required=False, allow_blank=True)
    current_competency = serializers.IntegerField(min_value=0, max_value=100)
    target_competency = serializers.IntegerField(min_value=1, max_value=100)
    priority = serializers.ChoiceField(choices=["critical", "high", "medium", "low"], required=False)
    context = serializers.CharField(max_length=2000, required=False, allow_blank=True)
    root_problem = serializers.CharField(max_length=1000, required=False, allow_blank=True)


def run_learning_path(path_id) -> None:
    close_old_connections()
    try:
        path = LearningPath.objects.get(id=path_id)
        req = path.request_json
        LearningPath.objects.filter(id=path_id).update(status="processing", stage="designing", updated_at=timezone.now())
        gap = {
            "skill_name": path.skill_name,
            "category": req.get("category") or "technical",
            "current_level": round(req["current_competency"] / 10, 1),
            "target_level": round(req["target_competency"] / 10, 1),
            "priority": req.get("priority", "medium"),
            "context": req.get("context", ""),
            "root_problem": req.get("root_problem", ""),
        }
        result, source = generation.generate_learning_path(gap)
        req["source"] = source
        LearningPath.objects.filter(id=path_id).update(
            status="completed", stage="completed", result_json=result, request_json=req, updated_at=timezone.now()
        )
    except Exception as exc:
        logger.exception("learning_path_failed", extra={"path_id": str(path_id)})
        LearningPath.objects.filter(id=path_id).update(
            status="failed", stage="failed", error_message=f"Learning path generation failed: {type(exc).__name__}", updated_at=timezone.now()
        )
    finally:
        close_old_connections()


@forge_view(["GET", "POST"])
def learning_paths_collection(request):
    installation = request.auth.installation_id
    if request.method == "GET":
        rows = LearningPath.objects.filter(installation_id=installation).order_by("-created_at")[:200]
        account = request.query_params.get("account_id")
        return Response([insights.path_view(r) for r in rows if not account or r.account_id == account])
    key, failure = _idempotency(request)
    if failure:
        return failure
    serializer = LearningPathSerializer(data=request.data)
    if not serializer.is_valid():
        return Response({"error_code": "invalid_request", "message": serializer.errors}, status=400)
    data = serializer.validated_data
    if data["target_competency"] <= data["current_competency"]:
        return error("no_gap", "The target must be above the current level.", 400)
    existing = LearningPath.objects.filter(installation_id=installation, idempotency_key=key).first()
    if existing:
        return Response({"path": insights.path_view(existing), "replayed": True}, status=202)
    if not TeamMember.objects.filter(installation_id=installation, account_id=data["account_id"]).exists():
        return error("member_not_found", "Register the team member first.", 404)
    try:
        with transaction.atomic():
            path = LearningPath.objects.create(
                installation_id=installation,
                idempotency_key=key,
                account_id=data["account_id"],
                skill_name=data["skill_name"],
                request_json={k: v for k, v in data.items() if k != "account_id"},
            )
    except IntegrityError:
        path = LearningPath.objects.get(installation_id=installation, idempotency_key=key)
        return Response({"path": insights.path_view(path), "replayed": True}, status=202)
    if settings.FORGE_JOBS_INLINE:
        run_learning_path(path.id)
    else:
        threading.Thread(target=run_learning_path, args=(path.id,), daemon=True).start()
    path.refresh_from_db()
    return Response({"path": insights.path_view(path), "replayed": False}, status=202)


@forge_view(["GET"])
def learning_path_detail(request, path_id):
    path = LearningPath.objects.filter(id=path_id, installation_id=request.auth.installation_id).first()
    if path is None:
        return error("path_not_found", "Learning path not found.", 404)
    if path.status in ("queued", "processing") and timezone.now() - path.updated_at > STALE_AFTER:
        LearningPath.objects.filter(id=path.id).update(status="failed", stage="failed", error_message="Generation stopped responding; create the path again.")
        path.refresh_from_db()
    return Response(insights.path_view(path))


class ProgressSerializer(serializers.Serializer):
    completed_nodes = serializers.ListField(child=serializers.IntegerField(min_value=1, max_value=50), max_length=50)


@forge_view(["PUT"])
def learning_path_progress(request, path_id):
    path = LearningPath.objects.filter(id=path_id, installation_id=request.auth.installation_id).first()
    if path is None:
        return error("path_not_found", "Learning path not found.", 404)
    denied = _require_member(request, path.account_id)
    if denied:
        return denied
    serializer = ProgressSerializer(data=request.data)
    if not serializer.is_valid():
        return Response({"error_code": "invalid_request", "message": serializer.errors}, status=400)
    valid = {n.get("node_number") for n in (path.result_json or {}).get("nodes", [])}
    chosen = sorted(set(serializer.validated_data["completed_nodes"]))
    if not set(chosen) <= valid:
        return error("unknown_node", "Some steps are not part of this learning path.", 400)
    LearningPath.objects.filter(id=path.id).update(completed_nodes=chosen, updated_at=timezone.now())
    path.refresh_from_db()
    return Response(insights.path_view(path))


@forge_view(["GET"])
def team_analytics(request):
    raw = request.query_params.get("account_ids", "")
    ids = [a for a in (part.strip() for part in raw.split(",")) if a][:100]
    return Response(insights.team_analytics(request.auth.installation_id, ids))
