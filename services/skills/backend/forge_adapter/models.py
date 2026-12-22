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
    skills_user_id = models.CharField(max_length=64, null=True, blank=True)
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


class MemberSkillAssessment(models.Model):
    """Latest scored assessment result per member and skill. Kept apart from manager ratings so
    both pieces of evidence can be combined with Skills service' ``calculate_updated_score`` rule."""

    installation_id = models.CharField(max_length=200, db_index=True)
    account_id = models.CharField(max_length=128)
    skill_id = models.CharField(max_length=128)
    skill_name = models.CharField(max_length=200)
    competency = models.PositiveSmallIntegerField(validators=[MinValueValidator(0), MaxValueValidator(100)])
    assessment_id = models.UUIDField()
    details = models.JSONField(default=dict)
    assessed_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["installation_id", "account_id", "skill_id"], name="uq_member_skill_assessment")
        ]


class AssessmentSession(models.Model):
    STATUS_GENERATING = "generating"
    STATUS_READY = "ready"
    STATUS_SUBMITTED = "submitted"
    STATUS_FAILED = "failed"
    STATUSES = [(s, s) for s in (STATUS_GENERATING, STATUS_READY, STATUS_SUBMITTED, STATUS_FAILED)]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    installation_id = models.CharField(max_length=200, db_index=True)
    idempotency_key = models.CharField(max_length=200)
    account_id = models.CharField(max_length=128, db_index=True)
    requested_by = models.CharField(max_length=128)
    title = models.CharField(max_length=300, blank=True, default="")
    context = models.TextField(blank=True, default="")
    skills_json = models.JSONField()
    questions_json = models.JSONField(default=list)
    answers_json = models.JSONField(null=True, blank=True)
    result_json = models.JSONField(null=True, blank=True)
    status = models.CharField(max_length=20, choices=STATUSES, default=STATUS_GENERATING)
    error_message = models.TextField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    submitted_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["installation_id", "idempotency_key"], name="uq_assessment_idempotency")
        ]


class LearningPath(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    installation_id = models.CharField(max_length=200, db_index=True)
    idempotency_key = models.CharField(max_length=200)
    account_id = models.CharField(max_length=128, db_index=True)
    skill_name = models.CharField(max_length=200)
    request_json = models.JSONField()
    result_json = models.JSONField(null=True, blank=True)
    completed_nodes = models.JSONField(default=list)
    status = models.CharField(max_length=20, default="queued")
    stage = models.CharField(max_length=60, default="queued")
    error_message = models.TextField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["installation_id", "idempotency_key"], name="uq_learning_path_idempotency")
        ]
