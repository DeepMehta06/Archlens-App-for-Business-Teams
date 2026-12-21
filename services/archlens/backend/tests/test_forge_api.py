"""Forge Remote API: token verification, tenant isolation, idempotency and job polling.

Uses the deterministic fixture provider so the real ingestion, verification, snapshot and
change-detection code runs end to end without a model server.
"""
import json
import time
from pathlib import Path

import httpx
import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi import FastAPI

from app.config import Settings
from app.database import get_db
from app.deps import get_embedder, get_llm, get_session_factory_dep
from app.forge import routes as forge_routes
from app.forge.auth import FitVerifier, get_verifier
from app.services.fixture_llm import FixtureLLM, change_payload, extraction_payload
from app.services.ollama_client import OllamaBadResponse
from tests.fakes import UnavailableEmbedder

APP_ID = "ari:cloud:ecosystem::app/11111111-2222-3333-4444-555555555555"
INSTALL_A = "ari:cloud:ecosystem::installation/aaaa"
INSTALL_B = "ari:cloud:ecosystem::installation/bbbb"
DEMO_CHAT = (Path(__file__).resolve().parent.parent / "app" / "demo" / "pune_clinic_chat.txt").read_text("utf-8")


@pytest.fixture(scope="module")
def keys(tmp_path_factory):
    private = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    jwk = json.loads(jwt.algorithms.RSAAlgorithm.to_jwk(private.public_key()))
    jwk.update({"kid": "local-test", "use": "sig", "alg": "RS256"})
    path = tmp_path_factory.mktemp("jwks") / "jwks.json"
    path.write_text(json.dumps({"keys": [jwk]}), "utf-8")
    other = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    return {"private": private, "other": other, "jwks": path}


def mint(keys, installation=INSTALL_A, *, app_id=APP_ID, aud=APP_ID, exp_in=60, kid="local-test", key=None):
    now = int(time.time())
    claims = {
        "app": {"id": app_id, "installationId": installation, "environment": {"type": "DEVELOPMENT"}},
        "context": {"cloudId": "cloud-" + installation[-4:]},
        "principal": "user-1",
        "aud": aud,
        "iss": "forge/invocation-token",
        "iat": now,
        "nbf": now,
        "exp": now + exp_in,
    }
    return jwt.encode(claims, key or keys["private"], algorithm="RS256", headers={"kid": kid})


@pytest.fixture
async def forge(session_factory, keys):
    settings = Settings(FORGE_ENABLED=True, FORGE_APP_ID=APP_ID, FORGE_AUTH_MODE="local", FORGE_LOCAL_JWKS_FILE=keys["jwks"])
    verifier = FitVerifier(settings)
    llm = FixtureLLM()
    app = FastAPI()
    app.include_router(forge_routes.router)

    async def override_db():
        async with session_factory() as session:
            try:
                yield session
                await session.commit()
            except Exception:
                await session.rollback()
                raise

    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[get_session_factory_dep] = lambda: session_factory
    app.dependency_overrides[get_llm] = lambda: llm
    app.dependency_overrides[get_embedder] = lambda: UnavailableEmbedder()
    app.dependency_overrides[get_verifier] = lambda: verifier
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        yield client, llm


def auth(keys, installation=INSTALL_A, **kwargs):
    return {"Authorization": f"Bearer {mint(keys, installation, **kwargs)}"}


async def link(client, keys, installation=INSTALL_A, key="CLINIC"):
    response = await client.put(
        f"/forge/v1/projects/{key}", json={"name": "Clinic app", "my_name": "Riya"}, headers=auth(keys, installation)
    )
    assert response.status_code == 200, response.text
    return response.json()


async def ingest(client, keys, installation=INSTALL_A, key="CLINIC", idem="src-key-0001"):
    response = await client.post(
        f"/forge/v1/projects/{key}/sources",
        json={"text": DEMO_CHAT, "label": "Client WhatsApp", "me": "Riya"},
        headers={**auth(keys, installation), "Idempotency-Key": idem},
    )
    assert response.status_code == 202, response.text
    body = response.json()
    job = (await client.get(f"/forge/v1/projects/{key}/jobs/{body['job']['id']}", headers=auth(keys, installation))).json()
    assert job["status"] == "completed", job
    return body


async def baseline(client, keys, installation=INSTALL_A, key="CLINIC"):
    ledger = (await client.get(f"/forge/v1/projects/{key}/ledger", headers=auth(keys, installation))).json()
    for item in ledger:
        r = await client.patch(
            f"/forge/v1/projects/{key}/items/{item['id']}", json={"approval_status": "approved"}, headers=auth(keys, installation)
        )
        assert r.status_code == 200
    snap = await client.post(
        f"/forge/v1/projects/{key}/snapshots",
        json={"label": "Baseline v1"},
        headers={**auth(keys, installation), "Idempotency-Key": "snap-key-0001"},
    )
    assert snap.status_code == 201, snap.text
    return ledger, snap.json()


def test_fixture_extraction_cites_existing_units_only():
    rendered = "PARTICIPANTS: Dr = client; Riya = you (the freelancer)\n[CHUNK chk_1]\n[1] Dr: we need UPI payments\n[2] Riya: should I add SMS?\n[3] Dr: hello"
    payload = extraction_payload(rendered)
    assert [i["evidence"][0]["units"] for i in payload["items"]] == [[1]]


def test_fixture_change_classifies_numbers_and_new_terms():
    content = (
        "BASELINE:\nCON-001 [constraint|explicit] Timeline 8 weeks: Delivery within 8 weeks.\n"
        "REQ-001 [requirement|explicit] UPI payment: Patients pay by UPI.\n\n"
        "INCOMING:\n[1] Timeline ab 12 weeks kar do\n[2] Loyalty points and referral rewards chahiye\n\nCONTEXT:\n(none)"
    )
    changes = {c["units"][0]: c for c in change_payload(content)["changes"]}
    assert changes[1]["classification"] == "contradiction" and changes[1]["related_baseline_ids"] == ["CON-001"]
    assert changes[2]["classification"] == "new_requirement"
    assert all(c["explanation"].startswith("[fixture]") for c in changes.values())


async def test_rejects_missing_invalid_and_foreign_tokens(forge, keys):
    client, _ = forge
    assert (await client.get("/forge/v1/projects/CLINIC/ledger")).status_code == 401
    cases = [
        auth(keys, aud="ari:cloud:ecosystem::app/other"),
        auth(keys, app_id="ari:cloud:ecosystem::app/other"),
        auth(keys, exp_in=-120),
        auth(keys, kid="unknown"),
        auth(keys, key=keys["other"]),
    ]
    codes = []
    for headers in cases:
        response = await client.get("/forge/v1/projects/CLINIC/ledger", headers=headers)
        assert response.status_code == 401
        codes.append(response.json()["detail"]["error_code"])
    assert codes == ["invalid_token", "app_mismatch", "expired", "unknown_key", "invalid_token"]


def test_production_refuses_local_verification_and_fixture_model(keys):
    with pytest.raises(RuntimeError):
        Settings(APP_ENV="production", FORGE_ENABLED=True, FORGE_APP_ID=APP_ID, FORGE_AUTH_MODE="local",
                 FORGE_LOCAL_JWKS_FILE=keys["jwks"], EXPOSE_LEGACY_API=False).assert_safe_for_environment()
    with pytest.raises(RuntimeError):
        Settings(APP_ENV="production", LLM_PROVIDER="fixture").assert_safe_for_environment()
    with pytest.raises(RuntimeError):
        Settings(APP_ENV="production", FORGE_ENABLED=True, FORGE_APP_ID=APP_ID).assert_safe_for_environment()
    Settings(APP_ENV="production", FORGE_ENABLED=True, FORGE_APP_ID=APP_ID, EXPOSE_LEGACY_API=False).assert_safe_for_environment()


async def test_full_flow_scope_change_with_evidence(forge, keys):
    client, _ = forge
    created = await link(client, keys)
    assert created["created"] is True
    again = await link(client, keys)
    assert again["created"] is False and again["project_id"] == created["project_id"]
    await ingest(client, keys)
    ledger, snapshot = await baseline(client, keys)
    assert ledger and all(i["evidence_verified"] == i["evidence_total"] >= 1 for i in ledger)
    assert any(i["evidence_status"] == "tentative" for i in ledger)

    start = await client.post(
        "/forge/v1/projects/CLINIC/compare-jobs",
        json={"snapshot_id": snapshot["id"], "incoming_text": "Timeline ab 12 weeks kar do, 8 weeks mein nahi hoga.\nLoyalty points aur referral rewards bhi chahiye."},
        headers={**auth(keys), "Idempotency-Key": "cmp-key-0001"},
    )
    assert start.status_code == 202
    job = (await client.get(f"/forge/v1/projects/CLINIC/jobs/{start.json()['job']['id']}", headers=auth(keys))).json()
    assert job["status"] == "completed", job
    report = (
        await client.get(f"/forge/v1/projects/CLINIC/change-reports/{job['result_json']['change_report_id']}", headers=auth(keys))
    ).json()
    by_type = {f["scope_change_type"]: f for f in report["findings"]}
    modification = by_type["modification"]
    assert modification["original_requirements"] and "8 weeks" in modification["original_requirements"][0]["evidence"][0]["quote"]
    assert modification["incoming_evidence"]["verified"] and "12 weeks" in modification["incoming_evidence"]["quote"]
    addition = by_type["addition"]
    assert addition["candidate_item_id"] and addition["original_requirements"] == []
    assert report["model"] == "fixture-deterministic" and report["snapshot_version"] == 1

    replay = await client.post(
        "/forge/v1/projects/CLINIC/compare-jobs",
        json={"snapshot_id": snapshot["id"], "incoming_text": "different text"},
        headers={**auth(keys), "Idempotency-Key": "cmp-key-0001"},
    )
    assert replay.json()["replayed"] is True and replay.json()["job"]["id"] == job["id"]


async def test_tenant_isolation(forge, keys):
    client, _ = forge
    await link(client, keys, INSTALL_A)
    body = await ingest(client, keys, INSTALL_A)
    job_id = body["job"]["id"]
    assert (await client.get("/forge/v1/projects/CLINIC/ledger", headers=auth(keys, INSTALL_B))).status_code == 404
    await link(client, keys, INSTALL_B)
    assert (await client.get("/forge/v1/projects/CLINIC/ledger", headers=auth(keys, INSTALL_B))).json() == []
    assert (await client.get(f"/forge/v1/projects/CLINIC/jobs/{job_id}", headers=auth(keys, INSTALL_B))).status_code == 404
    item_id = (await client.get("/forge/v1/projects/CLINIC/ledger", headers=auth(keys, INSTALL_A))).json()[0]["id"]
    foreign = await client.patch(
        f"/forge/v1/projects/CLINIC/items/{item_id}", json={"approval_status": "approved"}, headers=auth(keys, INSTALL_B)
    )
    assert foreign.status_code == 404
    replay_other_tenant = await client.post(
        "/forge/v1/projects/CLINIC/sources",
        json={"text": "hello there we need payments"},
        headers={**auth(keys, INSTALL_B), "Idempotency-Key": "src-key-0001"},
    )
    assert replay_other_tenant.json()["replayed"] is False


async def test_idempotent_source_and_key_reuse(forge, keys):
    client, _ = forge
    await link(client, keys)
    first = await ingest(client, keys, idem="same-key-0001")
    second = await client.post(
        "/forge/v1/projects/CLINIC/sources", json={"text": DEMO_CHAT}, headers={**auth(keys), "Idempotency-Key": "same-key-0001"}
    )
    assert second.json()["replayed"] is True and second.json()["source"]["id"] == first["source"]["id"]
    reuse = await client.post(
        "/forge/v1/projects/CLINIC/snapshots", json={}, headers={**auth(keys), "Idempotency-Key": "same-key-0001"}
    )
    assert reuse.status_code == 409 and reuse.json()["detail"]["error_code"] == "idempotency_key_reused"
    missing = await client.post("/forge/v1/projects/CLINIC/sources", json={"text": "x"}, headers=auth(keys))
    assert missing.status_code == 400


async def test_compare_failure_keeps_baseline(forge, keys, monkeypatch):
    client, llm = forge
    await link(client, keys)
    await ingest(client, keys)
    _, snapshot = await baseline(client, keys)

    async def broken(*args, **kwargs):
        raise OllamaBadResponse("model unavailable")

    monkeypatch.setattr(llm, "chat_json", broken)
    start = await client.post(
        "/forge/v1/projects/CLINIC/compare-jobs",
        json={"snapshot_id": snapshot["id"], "incoming_text": "Add credit cards"},
        headers={**auth(keys), "Idempotency-Key": "cmp-fail-0001"},
    )
    job = (await client.get(f"/forge/v1/projects/CLINIC/jobs/{start.json()['job']['id']}", headers=auth(keys))).json()
    assert job["status"] == "failed" and "model unavailable" in job["error_message"]
    snapshots = (await client.get("/forge/v1/projects/CLINIC/snapshots", headers=auth(keys))).json()
    assert [s["id"] for s in snapshots] == [snapshot["id"]]
    unknown = await client.post(
        "/forge/v1/projects/CLINIC/compare-jobs",
        json={"snapshot_id": "snp_missing", "incoming_text": "x"},
        headers={**auth(keys), "Idempotency-Key": "cmp-miss-0001"},
    )
    assert unknown.status_code == 404


async def test_read_only_check_files_no_candidates_and_reply_is_drafted(forge, keys):
    client, _ = forge
    await link(client, keys)
    await ingest(client, keys)
    _, snapshot = await baseline(client, keys)
    ledger_before = (await client.get("/forge/v1/projects/CLINIC/ledger", headers=auth(keys))).json()

    start = await client.post(
        "/forge/v1/projects/CLINIC/compare-jobs",
        json={"snapshot_id": snapshot["id"], "incoming_text": "Loyalty points aur referral rewards bhi chahiye.", "file_candidates": False},
        headers={**auth(keys), "Idempotency-Key": "chk-key-0001"},
    )
    job = (await client.get(f"/forge/v1/projects/CLINIC/jobs/{start.json()['job']['id']}", headers=auth(keys))).json()
    assert job["status"] == "completed", job
    report_id = job["result_json"]["change_report_id"]
    report = (await client.get(f"/forge/v1/projects/CLINIC/change-reports/{report_id}", headers=auth(keys))).json()
    assert [f["scope_change_type"] for f in report["findings"]] == ["addition"]
    assert report["findings"][0]["candidate_item_id"] is None
    assert len((await client.get("/forge/v1/projects/CLINIC/ledger", headers=auth(keys))).json()) == len(ledger_before)

    reply = await client.post(
        f"/forge/v1/projects/CLINIC/change-reports/{report_id}/client-reply",
        json={"language": "english", "stance": "milestones"},
        headers=auth(keys),
    )
    assert reply.status_code == 200, reply.text
    assert reply.json()["draft"] and reply.json()["language"] == "english"
    missing = await client.post(
        "/forge/v1/projects/CLINIC/change-reports/nope/client-reply", json={}, headers=auth(keys)
    )
    assert missing.status_code == 404
