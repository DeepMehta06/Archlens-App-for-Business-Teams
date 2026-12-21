"""Forge adapter tests. Run with local backends so the real AdiVirtus skill-matrix and gap code
executes against the in-memory Supabase and the deterministic OpenAI stand-in:

    ADIVIRTUS_LOCAL_BACKENDS=1 python manage.py test forge_adapter
"""
import json
import tempfile
import time
from pathlib import Path
from unittest import mock

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from forge_adapter import authentication, services
from forge_adapter.models import CapabilityJob

APP_ID = "ari:cloud:ecosystem::app/aaaaaaaa-0000-0000-0000-000000000001"
INSTALL_A = "ari:cloud:ecosystem::installation/tenant-a"
INSTALL_B = "ari:cloud:ecosystem::installation/tenant-b"
PRIVATE = rsa.generate_private_key(public_exponent=65537, key_size=2048)
_JWK = json.loads(jwt.algorithms.RSAAlgorithm.to_jwk(PRIVATE.public_key()))
_JWK.update({"kid": "local-test", "alg": "RS256", "use": "sig"})
JWKS_FILE = Path(tempfile.mkdtemp()) / "jwks.json"
JWKS_FILE.write_text(json.dumps({"keys": [_JWK]}), "utf-8")
PAYMENT_REQUIREMENT = {
    "id": "finding-1",
    "title": "Payment gateway",
    "text": "Add payment gateway integration with credit cards, refunds and PCI compliance.",
}


def token(installation=INSTALL_A, app_id=APP_ID, exp_in=60, principal="pm-1"):
    now = int(time.time())
    claims = {
        "app": {"id": app_id, "installationId": installation},
        "context": {"cloudId": "cloud-1"},
        "principal": principal,
        "aud": APP_ID,
        "iss": "forge/invocation-token",
        "iat": now,
        "exp": now + exp_in,
    }
    return jwt.encode(claims, PRIVATE, algorithm="RS256", headers={"kid": "local-test"})


@override_settings(
    FORGE_APP_ID=APP_ID,
    FORGE_AUTH_MODE="local",
    FORGE_LOCAL_JWKS_FILE=str(JWKS_FILE),
    FORGE_JOBS_INLINE=True,
    ADIVIRTUS_ENV="test",
)
class ForgeAdapterTests(TestCase):
    def setUp(self):
        authentication.get_verifier.cache_clear()

    def tearDown(self):
        authentication.get_verifier.cache_clear()

    def client_for(self, installation=INSTALL_A, **kwargs):
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {token(installation, **kwargs)}")
        return client

    def register_team(self, installation=INSTALL_A):
        client = self.client_for(installation)
        for account, name in (("acc-asha", "Asha"), ("acc-ben", "Ben")):
            self.assertEqual(client.put(f"/forge/v1/team-members/{account}", {"display_name": name}, format="json").status_code, 200)
        client.put(
            "/forge/v1/team-members/acc-asha/skills",
            {"skills": [{"skill_name": "Payment Systems", "competency": 85}, {"skill_name": "API Development", "competency": 70}]},
            format="json",
        )
        client.put("/forge/v1/team-members/acc-ben/skills", {"skills": [{"skill_name": "Software Testing", "competency": 55}]}, format="json")
        return client

    def start(self, client, key="cap-key-0001", requirements=None):
        return client.post(
            "/forge/v1/capability-jobs",
            {
                "project": {"key": "PAY", "name": "Clinic app"},
                "requirements": requirements or [PAYMENT_REQUIREMENT],
                "team_account_ids": ["acc-asha", "acc-ben", "acc-unknown"],
            },
            format="json",
            HTTP_IDEMPOTENCY_KEY=key,
        )

    def test_rejects_missing_and_invalid_tokens(self):
        self.assertEqual(APIClient().get("/forge/v1/team-members").status_code, 401)
        self.assertEqual(self.client_for(app_id="ari:cloud:ecosystem::app/other").get("/forge/v1/team-members").status_code, 401)
        expired = self.client_for(exp_in=-120).get("/forge/v1/team-members")
        self.assertEqual(expired.status_code, 401)
        self.assertEqual(expired.json()["error_code"], "expired")

    def test_capability_job_uses_adivirtus_matrix_and_reports_unknowns(self):
        client = self.register_team()
        response = self.start(client)
        self.assertEqual(response.status_code, 202, response.content)
        job = client.get(f"/forge/v1/capability-jobs/{response.json()['job']['id']}").json()
        self.assertEqual(job["status"], "completed", job)
        skills = {s["name"]: s for s in job["result"]["coverage"]["skills"]}
        self.assertTrue(skills["Payment Systems"]["taxonomy_matched"])
        self.assertEqual(skills["Payment Systems"]["status"], "covered")
        self.assertEqual(skills["Payment Systems"]["best_member"]["display_name"], "Asha")
        self.assertEqual(skills["Payment Systems"]["required_by"], ["finding-1"])
        self.assertEqual(skills["Financial Regulations"]["status"], "unassessed")
        self.assertIsNone(skills["Financial Regulations"]["best_competency"])
        self.assertEqual(job["result"]["coverage"]["unknown_members"], ["acc-unknown"])
        summary = job["result"]["coverage"]["summary"]
        self.assertEqual(summary["required_skills"], len(skills))
        self.assertEqual(summary["gap_threshold"], 70)

    def test_gap_statuses_follow_adivirtus_thresholds(self):
        client = self.register_team()
        client.put("/forge/v1/team-members/acc-ben/skills", {"skills": [{"skill_name": "Financial Regulations", "competency": 30}]}, format="json")
        job_id = self.start(client, key="cap-key-0002").json()["job"]["id"]
        skills = {s["name"]: s for s in client.get(f"/forge/v1/capability-jobs/{job_id}").json()["result"]["coverage"]["skills"]}
        regulation = skills["Financial Regulations"]
        self.assertEqual(regulation["status"], "gap")
        self.assertEqual(regulation["gap"], regulation["required_level"] - 30)
        self.assertTrue(regulation["specialist_recommended"])

    def test_tenant_isolation(self):
        client_a = self.register_team(INSTALL_A)
        job_id = self.start(client_a).json()["job"]["id"]
        client_b = self.client_for(INSTALL_B)
        self.assertEqual(client_b.get(f"/forge/v1/capability-jobs/{job_id}").status_code, 404)
        self.assertEqual(client_b.get("/forge/v1/team-members").json(), [])
        self.assertEqual(client_b.put("/forge/v1/team-members/acc-asha/skills", {"skills": []}, format="json").status_code, 404)
        replay_b = self.start(client_b)
        self.assertFalse(replay_b.json()["replayed"])

    def test_idempotent_job_creation(self):
        client = self.register_team()
        first = self.start(client).json()["job"]["id"]
        second = self.start(client).json()
        self.assertTrue(second["replayed"])
        self.assertEqual(second["job"]["id"], first)
        self.assertEqual(CapabilityJob.objects.filter(installation_id=INSTALL_A).count(), 1)
        self.assertEqual(client.post("/forge/v1/capability-jobs", {}, format="json").status_code, 400)

    def test_assessment_and_manager_rating_are_combined_with_existing_rule(self):
        from skill_matrix.gap_analysis import calculate_updated_score, supabase

        client = self.register_team()
        client.put("/forge/v1/team-members/acc-ben", {"display_name": "Ben", "adivirtus_user_id": "user-ben"}, format="json")
        supabase.table("baseline_skill_matrix").insert(
            {"user_id": "user-ben", "skill_matrix": {"technical_skills": {"skills": [
                {"name": "Software Testing", "competency": 80, "assessment_details": {"assessment_type": "coding"}},
                {"name": "Git", "competency": 0},
            ]}}}
        ).execute()
        job_id = self.start(client, key="cap-key-0003", requirements=[{"id": "f2", "text": "Add automated software testing in CI with Git"}]).json()["job"]["id"]
        skills = {s["name"]: s for s in client.get(f"/forge/v1/capability-jobs/{job_id}").json()["result"]["coverage"]["skills"]}
        testing = skills["Software Testing"]
        self.assertEqual(testing["best_competency"], calculate_updated_score(80, 55))
        self.assertEqual(testing["evidence_sources"], ["adivirtus_assessment", "manager_rating"])
        self.assertEqual(skills["Git"]["status"], "unassessed")

    def test_failed_job_is_reported_and_retry_needs_new_key(self):
        client = self.register_team()
        with mock.patch.object(services, "required_skills_for", side_effect=RuntimeError("openai down")):
            job_id = self.start(client, key="cap-fail-0001").json()["job"]["id"]
        job = client.get(f"/forge/v1/capability-jobs/{job_id}").json()
        self.assertEqual(job["status"], "failed")
        self.assertIn("RuntimeError", job["error_message"])
        retry = self.start(client, key="cap-fail-0002").json()["job"]
        self.assertEqual(client.get(f"/forge/v1/capability-jobs/{retry['id']}").json()["status"], "completed")

    def test_input_validation(self):
        client = self.register_team()
        bad = client.put("/forge/v1/team-members/acc-asha/skills", {"skills": [{"skill_name": "Python", "competency": 150}]}, format="json")
        self.assertEqual(bad.status_code, 400)
        too_many = self.start(client, key="cap-key-0009", requirements=[PAYMENT_REQUIREMENT] * 30)
        self.assertEqual(too_many.status_code, 400)

    def test_gap_dashboard_default_behaviour_unchanged(self):
        from skill_matrix.gap_analysis import generate_skill_gap_dashboard

        matrix = {"technical_skills": [{"id": "s1", "name": "React", "competency": 40}]}
        dashboard = generate_skill_gap_dashboard(matrix)
        self.assertEqual(dashboard["technical_skill_gaps"][0]["competency_level"], 100)
        with_ideal = generate_skill_gap_dashboard(matrix, ideal_skill_matrix={"technical_skills": [{"name": "React", "competency_level": 75}]})
        self.assertEqual(with_ideal["technical_skill_gaps"][0]["gap_percentage"], 35)


class ProductionGuardTests(TestCase):
    def test_refuses_local_modes_in_production(self):
        with override_settings(ADIVIRTUS_ENV="production", FORGE_AUTH_MODE="local", FORGE_LOCAL_JWKS_FILE=None,
                               ADIVIRTUS_LOCAL_BACKENDS=False, FORGE_APP_ID=APP_ID):
            with self.assertRaises(RuntimeError):
                authentication.assert_safe_for_environment()
        with override_settings(ADIVIRTUS_ENV="production", FORGE_AUTH_MODE="atlassian", FORGE_LOCAL_JWKS_FILE=None,
                               ADIVIRTUS_LOCAL_BACKENDS=True, FORGE_APP_ID=APP_ID):
            with self.assertRaises(RuntimeError):
                authentication.assert_safe_for_environment()
        with override_settings(ADIVIRTUS_ENV="production", FORGE_AUTH_MODE="atlassian", FORGE_LOCAL_JWKS_FILE=None,
                               ADIVIRTUS_LOCAL_BACKENDS=False, FORGE_APP_ID=APP_ID):
            authentication.assert_safe_for_environment()
