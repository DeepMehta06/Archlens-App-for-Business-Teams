import uuid

from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models


class CapabilityJob(models.Model):
    STATUS_QUEUED = "queued"
    STATUS_PROCESSING = "processing"
    STATUS_COMPLETED = "completed"
    STATUS_FAILED = "failed"
    STATUSES = [(s, s) for s in (STATUS_QUEUED, STATUS_PROCESSING, STATUS_COMPLETED, STATUS_FAILED)]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    installation_id = models.CharField(max_length=200, db_index=True)
    idempotency_key = models.CharField(max_length=200)
    status = models.CharField(max_length=20, choices=STATUSES, default=STATUS_QUEUED)
    stage = models.CharField(max_length=60, default="queued")
    request_json = models.JSONField()
    result_json = models.JSONField(null=True, blank=True)
    error_message = models.TextField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["installation_id", "idempotency_key"], name="uq_capability_job_idempotency")
        ]


class TeamMember(models.Model):
    installation_id = models.CharField(max_length=200, db_index=True)
    account_id = models.CharField(max_length=128)
    display_name = models.CharField(max_length=200)
    adivirtus_user_id = models.CharField(max_length=64, null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["installation_id", "account_id"], name="uq_team_member")]


class MemberSkillRating(models.Model):
    SOURCE_MANAGER = "manager_rating"

    installation_id = models.CharField(max_length=200, db_index=True)
    account_id = models.CharField(max_length=128)
    skill_id = models.CharField(max_length=128)
    skill_name = models.CharField(max_length=200)
    competency = models.PositiveSmallIntegerField(validators=[MinValueValidator(0), MaxValueValidator(100)])
    source = models.CharField(max_length=40, default=SOURCE_MANAGER)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["installation_id", "account_id", "skill_id"], name="uq_member_skill")
        ]
