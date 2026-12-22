"""Tests for assessments, learning paths and team analytics. Run with local backends:

    SKILLS_LOCAL_BACKENDS=1 python manage.py test forge_adapter
"""
from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from forge_adapter import authentication, generation
from forge_adapter.models import AssessmentSession, LearningPath, MemberSkillAssessment
from forge_adapter.tests import APP_ID, INSTALL_A, INSTALL_B, JWKS_FILE, PAYMENT_REQUIREMENT, token


@override_settings(
    FORGE_APP_ID=APP_ID,
    FORGE_AUTH_MODE="local",
    FORGE_LOCAL_JWKS_FILE=str(JWKS_FILE),
    FORGE_JOBS_INLINE=True,
    SKILLS_ENV="test",
)
class InsightsTests(TestCase):
    def setUp(self):
        authentication.get_verifier.cache_clear()
        self.pm = self.client_for("pm-1")
        self.asha = self.client_for("acc-asha")
        self.ben = self.client_for("acc-ben")
        for account, name in (("acc-asha", "Asha"), ("acc-ben", "Ben")):
            self.pm.put(f"/forge/v1/team-members/{account}", {"display_name": name}, format="json")

    def tearDown(self):
        authentication.get_verifier.cache_clear()

    def client_for(self, principal, installation=INSTALL_A):
        client = APIClient()
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {token(installation, principal=principal)}")
        return client

    def request_assessment(self, key="asm-key-0001", account="acc-asha", skills=None):
        return self.pm.post(
            "/forge/v1/assessments",
            {
                "account_id": account,
                "title": "Payments check",
                "context": "Payment gateway change",
                "skills": skills if skills is not None else [{"skill_name": "Payment Systems", "required_level": 80}],
            },
            format="json",
            HTTP_IDEMPOTENCY_KEY=key,
        )

    def correct_answers(self, assessment_id, wrong=0):
        session = AssessmentSession.objects.get(id=assessment_id)
        answers = {q["id"]: q["correct_index"] for q in session.questions_json}
        for qid in list(answers)[:wrong]:
            answers[qid] = (answers[qid] + 1) % 4
        return answers

    def submit(self, client, assessment_id, answers):
        return client.post(f"/forge/v1/assessments/{assessment_id}/submit", {"answers": answers}, format="json")

    def test_assessment_hides_answer_key_and_only_the_member_sees_questions(self):
        created = self.request_assessment()
        self.assertEqual(created.status_code, 202, created.content)
        assessment_id = created.json()["assessment"]["id"]
        member_view = self.asha.get(f"/forge/v1/assessments/{assessment_id}").json()
        self.assertEqual(member_view["status"], "ready")
        self.assertEqual(len(member_view["questions"]), 5)
        for q in member_view["questions"]:
            self.assertNotIn("correct_index", q)
            self.assertNotIn("explanation", q)
        self.assertNotIn("questions", self.pm.get(f"/forge/v1/assessments/{assessment_id}").json())

    def test_submit_scores_on_the_server_and_feeds_capability(self):
        assessment_id = self.request_assessment().json()["assessment"]["id"]
        self.assertEqual(self.submit(self.pm, assessment_id, {}).status_code, 403)
        self.assertEqual(self.submit(self.ben, assessment_id, {}).status_code, 403)
        self.assertEqual(self.submit(self.asha, assessment_id, {}).json()["error_code"], "incomplete_answers")
        answers = self.correct_answers(assessment_id, wrong=3)
        done = self.submit(self.asha, assessment_id, answers)
        self.assertEqual(done.status_code, 200, done.content)
        skill = done.json()["assessment"]["result"]["skills"][0]
        self.assertEqual(skill["questions"], 5)
        self.assertEqual(skill["correct"], 2)
        self.assertTrue(0 < skill["competency"] < 100)
        self.assertTrue(skill["missed_concepts"])
        self.assertTrue(self.submit(self.asha, assessment_id, answers).json()["replayed"])
        url = f"/forge/v1/assessments/{assessment_id}"
        self.assertEqual(len(self.asha.get(url).json()["result"]["review"]), 5)
        for other in (self.pm, self.ben):
            self.assertEqual(other.get(url).json()["result"]["review"], [])
            self.assertEqual(other.get("/forge/v1/assessments").json()[0]["result"]["review"], [])
        self.assertEqual(MemberSkillAssessment.objects.filter(account_id="acc-asha").count(), 1)

        job = self.pm.post(
            "/forge/v1/capability-jobs",
            {"project": {"key": "PAY", "name": "Clinic"}, "requirements": [PAYMENT_REQUIREMENT], "team_account_ids": ["acc-asha", "acc-ben"]},
            format="json",
            HTTP_IDEMPOTENCY_KEY="cap-insight-1",
        ).json()["job"]
        coverage = self.pm.get(f"/forge/v1/capability-jobs/{job['id']}").json()["result"]["coverage"]
        payment = next(s for s in coverage["skills"] if s["name"] == "Payment Systems")
        self.assertEqual(payment["best_competency"], skill["competency"])
        self.assertIn("quiz_assessment", payment["evidence_sources"])
        self.assertIn(payment["priority"], {"critical", "high", "medium", "none"})
        self.assertTrue(any("Missed concepts" in r["text"] for r in payment["root_problems"]))
        self.assertTrue(coverage["categories"])
        self.assertIn("skills", coverage["members"][0])
        regulations = next(s for s in coverage["skills"] if s["name"] == "Financial Regulations")
        self.assertEqual(regulations["priority"], "unknown")

    def test_assessment_rejects_bad_input_and_replays_idempotently(self):
        first = self.request_assessment(key="asm-key-0002")
        again = self.request_assessment(key="asm-key-0002")
        self.assertTrue(again.json()["replayed"])
        self.assertEqual(first.json()["assessment"]["id"], again.json()["assessment"]["id"])
        self.assertEqual(self.request_assessment(key="short").status_code, 400)
        self.assertEqual(self.request_assessment(key="asm-key-0003", account="acc-nobody").status_code, 404)
        self.assertEqual(self.request_assessment(key="asm-key-0004", skills=[]).status_code, 400)
        assessment_id = first.json()["assessment"]["id"]
        self.assertEqual(self.submit(self.asha, assessment_id, {"nope-1": 0}).json()["error_code"], "unknown_question")
        answers = self.correct_answers(assessment_id)
        answers[next(iter(answers))] = 9
        self.assertEqual(self.submit(self.asha, assessment_id, answers).json()["error_code"], "invalid_answer")

    def test_assessments_are_tenant_isolated(self):
        assessment_id = self.request_assessment().json()["assessment"]["id"]
        other = self.client_for("acc-asha", INSTALL_B)
        self.assertEqual(other.get(f"/forge/v1/assessments/{assessment_id}").status_code, 404)
        self.assertEqual(other.get("/forge/v1/assessments").json(), [])

    def test_question_validation_rejects_malformed_model_output(self):
        good = {"question": "Q?", "options": ["a", "b", "c", "d"], "correct_index": 1, "difficulty": "easy", "concept": "c", "explanation": "e"}
        bad_shapes = [
            {**good, "options": ["a", "a", "c", "d"]},
            {**good, "options": ["a", "b", "c"]},
            {**good, "correct_index": 4},
            {**good, "correct_index": True},
            {**good, "question": ""},
        ]
        with self.assertRaises(generation.GenerationError):
            generation.validate_questions({"questions": bad_shapes}, 5)
        many = [{**good, "question": f"Q{i}?"} for i in range(5)]
        self.assertEqual(len(generation.validate_questions({"questions": many + bad_shapes}, 5)), 5)

    def test_learning_path_lifecycle_and_member_only_progress(self):
        body = {"account_id": "acc-ben", "skill_name": "Financial Regulations", "category": "domain_knowledge", "current_competency": 20, "target_competency": 75, "priority": "high", "context": "Payment change"}
        created = self.pm.post("/forge/v1/learning-paths", body, format="json", HTTP_IDEMPOTENCY_KEY="lp-key-0001")
        self.assertEqual(created.status_code, 202, created.content)
        path = self.pm.get(f"/forge/v1/learning-paths/{created.json()['path']['id']}").json()
        self.assertEqual(path["status"], "completed")
        self.assertEqual(path["source"], "fixture")
        nodes = path["path"]["nodes"]
        self.assertGreaterEqual(len(nodes), 3)
        self.assertEqual(path["progress_percent"], 0)
        self.assertEqual(path["projected_competency"], 20)
        url = f"/forge/v1/learning-paths/{path['id']}/progress"
        self.assertEqual(self.pm.put(url, {"completed_nodes": [1]}, format="json").status_code, 403)
        self.assertEqual(self.ben.put(url, {"completed_nodes": [40]}, format="json").json()["error_code"], "unknown_node")
        first = self.ben.put(url, {"completed_nodes": [1]}, format="json").json()
        self.assertTrue(0 < first["progress_percent"] < 100)
        self.assertTrue(20 < first["projected_competency"] < 75)
        done = self.ben.put(url, {"completed_nodes": [n["node_number"] for n in nodes]}, format="json").json()
        self.assertEqual(done["progress_percent"], 100.0)
        self.assertEqual(done["projected_competency"], 75)
        replay = self.pm.post("/forge/v1/learning-paths", body, format="json", HTTP_IDEMPOTENCY_KEY="lp-key-0001")
        self.assertTrue(replay.json()["replayed"])
        no_gap = self.pm.post(
            "/forge/v1/learning-paths",
            {"account_id": "acc-ben", "skill_name": "X", "current_competency": 80, "target_competency": 70},
            format="json",
            HTTP_IDEMPOTENCY_KEY="lp-key-0002",
        )
        self.assertEqual(no_gap.json()["error_code"], "no_gap")
        self.assertEqual(LearningPath.objects.count(), 1)

    def test_team_analytics_reports_gaps_and_single_points_of_failure(self):
        self.pm.put("/forge/v1/team-members/acc-asha/skills", {"skills": [{"skill_name": "Payment Systems", "competency": 85}, {"skill_name": "API Development", "competency": 75}]}, format="json")
        self.pm.put("/forge/v1/team-members/acc-ben/skills", {"skills": [{"skill_name": "API Development", "competency": 72}, {"skill_name": "Software Testing", "competency": 35}]}, format="json")
        data = self.pm.get("/forge/v1/team-analytics?account_ids=acc-asha,acc-ben,acc-ghost").json()
        by_name = {r["name"]: r for r in data["heatmap"]}
        self.assertIsNone(by_name["Payment Systems"]["cells"]["acc-ben"])
        self.assertEqual(by_name["API Development"]["assessed_by"], 2)
        kinds = {(c["skill"], c["kind"]) for c in data["critical_gaps"]}
        self.assertIn(("Payment Systems", "single_point_of_failure"), kinds)
        self.assertIn(("Software Testing", "team_gap"), kinds)
        self.assertNotIn(("API Development", "single_point_of_failure"), kinds)
        self.assertEqual(sum(d["count"] for d in data["distribution"]), data["evidence_points"])
        self.assertEqual(data["unknown_members"], ["acc-ghost"])
        isolated = self.client_for("pm-1", INSTALL_B).get("/forge/v1/team-analytics?account_ids=acc-asha").json()
        self.assertEqual(isolated["heatmap"], [])

    def test_analytics_marks_members_without_evidence(self):
        data = self.pm.get("/forge/v1/team-analytics?account_ids=acc-asha,acc-ben").json()
        self.assertEqual(sorted(data["without_evidence"]), ["Asha", "Ben"])
        self.assertEqual(data["heatmap"], [])


class ProviderTests(TestCase):
    """Production generation path against a stubbed OpenAI-compatible client (no network)."""

    GOOD_QUESTIONS = {
        "questions": [
            {"type": "multiple_choice", "difficulty": ["easy", "medium", "hard"][i % 3], "concept": f"c{i}", "question": f"Q{i}?", "options": ["a", "b", "c", "d"], "correct_index": i % 4, "explanation": "because"}
            for i in range(5)
        ]
    }
    GOOD_PATH = {
        "analysis": {"skill_complexity": "intermediate", "estimated_total_hours": 6, "learning_difficulty": "medium", "key_challenges": ["x"], "success_factors": ["y"]},
        "design": {"node_count": 3, "progression_strategy": "p", "content_strategy": "c"},
        "learning_objectives": ["o"], "success_criteria": ["s"], "prerequisites": [],
        "nodes": [{"node_number": n, "node_type": "article", "scope": f"s{n}", "description": "d", "gap_reduction_percentage": 33, "estimated_duration_minutes": 30, "learning_objectives": ["o"], "key_concepts": ["k"], "prerequisites": [], "difficulty_level": "beginner"} for n in (1, 2, 3)],
    }

    def stub(self, *contents):
        from unittest import mock

        calls = []

        class Completions:
            def create(self_inner, **kwargs):
                calls.append(kwargs)
                content = contents[min(len(calls) - 1, len(contents) - 1)]
                message = mock.Mock(content=content)
                return mock.Mock(choices=[mock.Mock(message=message)])

        client = mock.Mock()
        client.chat.completions = Completions()
        return mock.patch("openai.OpenAI", return_value=client), calls

    def env(self):
        from unittest import mock

        return mock.patch.dict("os.environ", {"SKILLS_CHAT_MODEL": "gemini-3.5-flash-lite", "SKILLS_REASONING_EFFORT": "none", "OPENAI_API_KEY": "test-key"})

    @override_settings(SKILLS_LOCAL_BACKENDS=False)
    def test_questions_use_the_configured_model_and_json_mode(self):
        import json

        patcher, calls = self.stub(json.dumps(self.GOOD_QUESTIONS))
        with self.env(), patcher:
            questions = generation.generate_questions({"skill_name": "Payment Systems", "required_level": 80}, 5, "ctx")
        self.assertEqual(len(questions), 5)
        self.assertEqual(calls[0]["model"], "gemini-3.5-flash-lite")
        self.assertEqual(calls[0]["reasoning_effort"], "none")
        self.assertEqual(calls[0]["response_format"], {"type": "json_object"})

    @override_settings(SKILLS_LOCAL_BACKENDS=False)
    def test_malformed_model_output_is_retried_once_then_fails_cleanly(self):
        patcher, calls = self.stub("not json", "still not json")
        with self.env(), patcher:
            with self.assertRaises(generation.GenerationError):
                generation.generate_questions({"skill_name": "X"}, 5, "")
        self.assertEqual(len(calls), 2)

    @override_settings(SKILLS_LOCAL_BACKENDS=False)
    def test_learning_path_reuses_the_addie_prompt_and_validator(self):
        import json

        patcher, calls = self.stub(json.dumps(self.GOOD_PATH))
        gap = {"skill_name": "Financial Regulations", "category": "domain_knowledge", "current_level": 2, "target_level": 7.5, "priority": "high", "context": "Payment change", "root_problem": ""}
        with self.env(), patcher:
            path, source = generation.generate_learning_path(gap)
        self.assertEqual(source, "addie_prompt")
        self.assertEqual(len(path["nodes"]), 3)
        prompt = calls[0]["messages"][0]["content"]
        self.assertIn("ADDIE", prompt)
        self.assertIn("Financial Regulations", prompt)
        self.assertEqual(calls[0]["model"], "gemini-3.5-flash-lite")

    @override_settings(SKILLS_LOCAL_BACKENDS=False)
    def test_learning_path_without_nodes_is_an_error(self):
        import json

        patcher, _ = self.stub(json.dumps({"analysis": {}, "nodes": []}))
        with self.env(), patcher:
            with self.assertRaises(generation.GenerationError):
                generation.generate_learning_path({"skill_name": "X", "current_level": 1, "target_level": 5})
