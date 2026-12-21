"""/forge/v1 views. Every view authenticates with the Forge Invocation Token and scopes all
reads and writes to the token's installation id."""
import logging
import re
import threading
from datetime import timedelta

from django.conf import settings
from django.db import IntegrityError, close_old_connections, transaction
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from forge_adapter import services
from forge_adapter.authentication import ForgeInvocationAuthentication
from forge_adapter.models import CapabilityJob, MemberSkillAssessment, MemberSkillRating, TeamMember

logger = logging.getLogger(__name__)
IDEMPOTENCY_KEY = re.compile(r"^[A-Za-z0-9._:-]{8,200}$")
STALE_AFTER = timedelta(minutes=15)


def forge_view(methods):
    def decorate(fn):
        fn = permission_classes([IsAuthenticated])(fn)
        fn = authentication_classes([ForgeInvocationAuthentication])(fn)
        return api_view(methods)(fn)

    return decorate


def error(code: str, message: str, http_status: int) -> Response:
    return Response({"error_code": code, "message": message}, status=http_status)


class RequirementSerializer(serializers.Serializer):
    id = serializers.CharField(max_length=100)
    title = serializers.CharField(max_length=300, required=False, allow_blank=True)
    text = serializers.CharField(max_length=4000)


class CapabilityJobSerializer(serializers.Serializer):
    project = serializers.DictField(child=serializers.CharField(max_length=200, allow_blank=True))
    requirements = RequirementSerializer(many=True, min_length=1, max_length=25)
    team_account_ids = serializers.ListField(child=serializers.CharField(max_length=128), max_length=100)


class TeamMemberSerializer(serializers.Serializer):
    display_name = serializers.CharField(max_length=200)
    adivirtus_user_id = serializers.CharField(max_length=64, required=False, allow_null=True, allow_blank=True)


class SkillRatingSerializer(serializers.Serializer):
    skill_id = serializers.CharField(max_length=128, required=False, allow_blank=True)
    skill_name = serializers.CharField(max_length=200)
    competency = serializers.IntegerField(min_value=0, max_value=100)


class SkillRatingsSerializer(serializers.Serializer):
    skills = SkillRatingSerializer(many=True, max_length=200)


def job_out(job: CapabilityJob) -> dict:
    return {
        "id": str(job.id),
        "status": job.status,
        "stage": job.stage,
        "result": job.result_json,
        "error_message": job.error_message,
        "created_at": job.created_at.isoformat(),
        "updated_at": job.updated_at.isoformat(),
    }


def _update(job_id, **fields) -> None:
    CapabilityJob.objects.filter(id=job_id).update(updated_at=timezone.now(), **fields)


def run_capability_job(job_id) -> None:
    close_old_connections()
    try:
        job = CapabilityJob.objects.get(id=job_id)
        payload = job.request_json
        _update(job_id, status=CapabilityJob.STATUS_PROCESSING, stage="required_skills")
        required = services.required_skills_for(
            payload["requirements"], payload["project"], str(job.id), settings.ADIVIRTUS_FORGE_SERVICE_USER_ID
        )
        _update(job_id, stage="team_coverage", result_json={"required": required})
        coverage = services.team_coverage(job.installation_id, required["skills"], payload["team_account_ids"])
        _update(
            job_id,
            status=CapabilityJob.STATUS_COMPLETED,
            stage="completed",
            result_json={"required": required, "coverage": coverage},
        )
    except Exception as exc:
        logger.exception("capability_job_failed", extra={"job_id": str(job_id)})
        _update(
            job_id,
            status=CapabilityJob.STATUS_FAILED,
            stage="failed",
            error_message=f"Capability analysis failed: {type(exc).__name__}",
        )
    finally:
        close_old_connections()


def start_job(job: CapabilityJob) -> None:
    if settings.FORGE_JOBS_INLINE:
        run_capability_job(job.id)
    else:
        threading.Thread(target=run_capability_job, args=(job.id,), daemon=True).start()


@forge_view(["GET"])
def health(request):
    return Response({"status": "ok", "local_backends": bool(settings.ADIVIRTUS_LOCAL_BACKENDS)})


@forge_view(["POST"])
def create_capability_job(request):
    key = request.headers.get("Idempotency-Key", "")
    if not IDEMPOTENCY_KEY.match(key):
        return error("idempotency_key_required", "Send an Idempotency-Key header of 8-200 safe characters.", 400)
    serializer = CapabilityJobSerializer(data=request.data)
    if not serializer.is_valid():
        return Response({"error_code": "invalid_request", "message": serializer.errors}, status=400)
    installation = request.auth.installation_id
    existing = CapabilityJob.objects.filter(installation_id=installation, idempotency_key=key).first()
    if existing:
        return Response({"job": job_out(existing), "replayed": True}, status=status.HTTP_202_ACCEPTED)
    try:
        with transaction.atomic():
            job = CapabilityJob.objects.create(
                installation_id=installation, idempotency_key=key, request_json=serializer.validated_data
            )
    except IntegrityError:
        job = CapabilityJob.objects.get(installation_id=installation, idempotency_key=key)
        return Response({"job": job_out(job), "replayed": True}, status=status.HTTP_202_ACCEPTED)
    start_job(job)
    job.refresh_from_db()
    return Response({"job": job_out(job), "replayed": False}, status=status.HTTP_202_ACCEPTED)


@forge_view(["GET"])
def get_capability_job(request, job_id):
    job = CapabilityJob.objects.filter(id=job_id, installation_id=request.auth.installation_id).first()
    if job is None:
        return error("job_not_found", "Capability job not found.", 404)
    if job.status in (CapabilityJob.STATUS_QUEUED, CapabilityJob.STATUS_PROCESSING) and timezone.now() - job.updated_at > STALE_AFTER:
        _update(job.id, status=CapabilityJob.STATUS_FAILED, stage="failed", error_message="The job stopped responding; retry with a new Idempotency-Key.")
        job.refresh_from_db()
    return Response(job_out(job))


@forge_view(["GET"])
def taxonomy(request):
    from skill_matrix.gap_analysis import supabase

    rows = supabase.table("skills_taxonomy").select("*").eq("status", "active").execute().data or []
    return Response(
        [
            {"skill_id": r["skill_id"], "name": r["canonical_name"], "category": r["category"], "subcategory": r.get("subcategory")}
            for r in rows
        ]
    )


@forge_view(["GET"])
def list_team_members(request):
    installation = request.auth.installation_id
    ratings: dict[str, list] = {}
    for r in MemberSkillRating.objects.filter(installation_id=installation).order_by("skill_name"):
        ratings.setdefault(r.account_id, []).append(
            {"skill_id": r.skill_id, "skill_name": r.skill_name, "competency": r.competency, "source": r.source,
             "level": services.competency_label(r.competency), "updated_at": r.updated_at.isoformat()}
        )
    for a in MemberSkillAssessment.objects.filter(installation_id=installation).order_by("skill_name"):
        ratings.setdefault(a.account_id, []).append(
            {"skill_id": a.skill_id, "skill_name": a.skill_name, "competency": a.competency, "source": "quiz_assessment",
             "level": services.competency_label(a.competency), "updated_at": a.assessed_at.isoformat()}
        )
    return Response(
        [
            {"account_id": m.account_id, "display_name": m.display_name, "adivirtus_user_id": m.adivirtus_user_id,
             "skills": ratings.get(m.account_id, [])}
            for m in TeamMember.objects.filter(installation_id=installation).order_by("display_name")
        ]
    )


@forge_view(["PUT"])
def put_team_member(request, account_id):
    serializer = TeamMemberSerializer(data=request.data)
    if not serializer.is_valid():
        return Response({"error_code": "invalid_request", "message": serializer.errors}, status=400)
    member, created = TeamMember.objects.update_or_create(
        installation_id=request.auth.installation_id,
        account_id=account_id[:128],
        defaults={
            "display_name": serializer.validated_data["display_name"],
            "adivirtus_user_id": serializer.validated_data.get("adivirtus_user_id") or None,
        },
    )
    return Response({"account_id": member.account_id, "display_name": member.display_name, "created": created})


@forge_view(["PUT"])
def put_member_skills(request, account_id):
    installation = request.auth.installation_id
    if not TeamMember.objects.filter(installation_id=installation, account_id=account_id).exists():
        return error("member_not_found", "Register the team member first.", 404)
    serializer = SkillRatingsSerializer(data=request.data)
    if not serializer.is_valid():
        return Response({"error_code": "invalid_request", "message": serializer.errors}, status=400)
    with transaction.atomic():
        for skill in serializer.validated_data["skills"]:
            skill_id = skill.get("skill_id") or services._skill_key({"name": skill["skill_name"]})
            MemberSkillRating.objects.update_or_create(
                installation_id=installation,
                account_id=account_id,
                skill_id=skill_id,
                defaults={"skill_name": skill["skill_name"], "competency": skill["competency"]},
            )
    return Response({"account_id": account_id, "updated": len(serializer.validated_data["skills"])})
