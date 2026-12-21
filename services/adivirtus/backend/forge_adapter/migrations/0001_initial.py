import uuid

import django.core.validators
from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True
    dependencies = []

    operations = [
        migrations.CreateModel(
            name="CapabilityJob",
            fields=[
                ("id", models.UUIDField(default=uuid.uuid4, editable=False, primary_key=True, serialize=False)),
                ("installation_id", models.CharField(db_index=True, max_length=200)),
                ("idempotency_key", models.CharField(max_length=200)),
                (
                    "status",
                    models.CharField(
                        choices=[
                            ("queued", "queued"),
                            ("processing", "processing"),
                            ("completed", "completed"),
                            ("failed", "failed"),
                        ],
                        default="queued",
                        max_length=20,
                    ),
                ),
                ("stage", models.CharField(default="queued", max_length=60)),
                ("request_json", models.JSONField()),
                ("result_json", models.JSONField(blank=True, null=True)),
                ("error_message", models.TextField(blank=True, null=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
            ],
            options={
                "constraints": [
                    models.UniqueConstraint(
                        fields=("installation_id", "idempotency_key"), name="uq_capability_job_idempotency"
                    )
                ]
            },
        ),
        migrations.CreateModel(
            name="TeamMember",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("installation_id", models.CharField(db_index=True, max_length=200)),
                ("account_id", models.CharField(max_length=128)),
                ("display_name", models.CharField(max_length=200)),
                ("adivirtus_user_id", models.CharField(blank=True, max_length=64, null=True)),
                ("updated_at", models.DateTimeField(auto_now=True)),
            ],
            options={
                "constraints": [models.UniqueConstraint(fields=("installation_id", "account_id"), name="uq_team_member")]
            },
        ),
        migrations.CreateModel(
            name="MemberSkillRating",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("installation_id", models.CharField(db_index=True, max_length=200)),
                ("account_id", models.CharField(max_length=128)),
                ("skill_id", models.CharField(max_length=128)),
                ("skill_name", models.CharField(max_length=200)),
                (
                    "competency",
                    models.PositiveSmallIntegerField(
                        validators=[
                            django.core.validators.MinValueValidator(0),
                            django.core.validators.MaxValueValidator(100),
                        ]
                    ),
                ),
                ("source", models.CharField(default="manager_rating", max_length=40)),
                ("updated_at", models.DateTimeField(auto_now=True)),
            ],
            options={
                "constraints": [
                    models.UniqueConstraint(
                        fields=("installation_id", "account_id", "skill_id"), name="uq_member_skill"
                    )
                ]
            },
        ),
    ]
