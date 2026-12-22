"""/forge/v1: the API the Forge app calls through Forge Remote.

Every endpoint resolves the tenant from the verified invocation token, maps the Jira project
key to the ArchLens project owned by that installation, and then calls the existing ArchLens
route functions and services. Long model work (ingestion, comparison) runs as a job so the
request returns well inside Forge Remote's 25 second limit; callers poll the job.
"""
import base64
import binascii
import re
from typing import Any, Literal, Optional

from fastapi import APIRouter, BackgroundTasks, Depends, Header, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.api import changes as changes_api
from app.api import ledger as ledger_api
from app.api import questions as questions_api
from app.database import get_db
from app.deps import get_embedder, get_llm, get_session_factory_dep
from app.enums import JobStatus, QuestionStatus
from app.forge.auth import ForgeContext, forge_context
from app.forge.models import ForgeIdempotencyKey, ForgeProjectLink
from app.logging_config import get_logger
from app.models import ChangeReport, Job, LedgerItem, Project, ScopeSnapshot, Source, SourceChunk
from app.schemas import (
    JobOut,
    LedgerItemDetail,
    LedgerItemOut,
    LedgerItemPatch,
    QuestionOut,
    SnapshotCreate,
    SnapshotOut,
    SourceOut,
)
from app.services.change_detection import compare_request
from app.services.client_reply import draft_client_reply
from app.services.embeddings import EmbeddingService
from app.services.evidence_verification import quote_from_units, resolve_units
from app.services.hybrid_retrieval import Retriever
from app.services.jobs import create_job, update_job
from app.services.media_ingestion import AUDIO_PROMPT, IMAGE_PROMPT, PDF_PROMPT
from app.services.ollama_client import OllamaError
from app.services.source_ingestion import create_text_source, process_source

logger = get_logger(__name__)
router = APIRouter(prefix="/forge/v1", tags=["forge"])

JIRA_KEY = re.compile(r"^[A-Z][A-Z0-9_]{1,49}$")
IDEMPOTENCY_KEY = re.compile(r"^[A-Za-z0-9._:-]{8,200}$")
SCOPE_CHANGE_TYPE = {
    "already_covered": "unchanged",
    "new_requirement": "addition",
    "contradiction": "modification",
    "unclear": "ambiguous",
}


def _error(status_code: int, code: str, message: str) -> HTTPException:
    return HTTPException(status_code=status_code, detail={"error_code": code, "message": message})


class ProjectLinkIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    description: Optional[str] = Field(default=None, max_length=4000)
    my_name: Optional[str] = Field(default=None, max_length=120)


class ProjectLinkOut(BaseModel):
    project_id: str
    jira_project_key: str
    name: str
    created: bool


class SourceIn(BaseModel):
    text: str = Field(min_length=1, max_length=200_000)
    label: Optional[str] = Field(default=None, max_length=200)
    me: Optional[str] = Field(default=None, max_length=120)


class SourceJobOut(BaseModel):
    source: SourceOut
    job: JobOut
    replayed: bool = False


class CompareJobIn(BaseModel):
    snapshot_id: str = Field(min_length=1, max_length=100)
    incoming_text: str = Field(min_length=1, max_length=50_000)
    # False for read-only checks (a Jira issue, a Rovo question): do not file candidate ledger items
    file_candidates: bool = True


class ClientReplyIn(BaseModel):
    language: Literal["english", "hinglish"] = "english"
    stance: Optional[str] = Field(default=None, max_length=500)


MAX_UPLOAD_BYTES = 350_000


class TranscriptIn(BaseModel):
    data_base64: str = Field(min_length=1, max_length=MAX_UPLOAD_BYTES * 4 // 3 + 4)
    format: Literal["wav", "mp3", "ogg", "m4a", "aac", "flac", "pdf", "png", "jpg", "webp"]


class TranscriptOut(BaseModel):
    text: str
    model: str


class ClientReplyOut(BaseModel):
    draft: str
    language: str
    model: str
    note: str = "AI draft for a person to edit. It contains no prices, dates or effort; add them yourself if you want to."


class CompareJobOut(BaseModel):
    job: JobOut
    replayed: bool = False


class EvidenceQuote(BaseModel):
    quote: Optional[str]
    speaker: Optional[str] = None
    speaker_role: Optional[str] = None
    verification_status: Optional[str] = None
    source_id: Optional[str] = None
    chunk_id: Optional[str] = None


class BaselineRequirement(BaseModel):
    id: str
    display_id: str
    item_type: str
    title: str
    description: str
    evidence_status: str
    evidence: list[EvidenceQuote]


class IncomingEvidence(BaseModel):
    quote: Optional[str]
    unit_numbers: list[int]
    verified: bool
    source_id: Optional[str]
    source_label: Optional[str]


class ScopeFinding(BaseModel):
    index: int
    incoming_claim: str
    classification: str
    scope_change_type: str
    explanation: str
    confidence: str
    original_requirements: list[BaselineRequirement]
    incoming_evidence: IncomingEvidence
    candidate_item_id: Optional[str]
    provenance: dict[str, Any]


class ForgeChangeReport(BaseModel):
    id: str
    project_id: str
    snapshot_id: str
    snapshot_version: Optional[int]
    source_id: Optional[str]
    created_at: str
    model: str
    findings: list[ScopeFinding]
    invalid_ids_removed: int
    retrieval_mode: Optional[str]


def _check_idempotency_key(key: Optional[str]) -> str:
    if not key or not IDEMPOTENCY_KEY.match(key):
        raise _error(400, "idempotency_key_required", "Send an Idempotency-Key header of 8-200 safe characters.")
    return key


async def _replay(session: AsyncSession, ctx: ForgeContext, key: str, operation: str) -> Optional[str]:
    row = (
        await session.execute(
            select(ForgeIdempotencyKey).where(
                ForgeIdempotencyKey.installation_id == ctx.installation_id, ForgeIdempotencyKey.key == key
            )
        )
    ).scalar_one_or_none()
    if row is None:
        return None
    if row.operation != operation:
        raise _error(409, "idempotency_key_reused", "This Idempotency-Key was already used for another operation.")
    return row.resource_id


async def _link(session: AsyncSession, ctx: ForgeContext, jira_key: str) -> ForgeProjectLink:
    if not JIRA_KEY.match(jira_key):
        raise _error(400, "invalid_project_key", "Invalid Jira project key.")
    link = (
        await session.execute(
            select(ForgeProjectLink).where(
                ForgeProjectLink.installation_id == ctx.installation_id,
                ForgeProjectLink.jira_project_key == jira_key,
            )
        )
    ).scalar_one_or_none()
    if link is None:
        raise _error(404, "project_not_linked", "This Jira project is not connected to ArchLens yet.")
    return link


async def _owned(session: AsyncSession, model: Any, object_id: str, project_id: str, label: str) -> Any:
    obj = await session.get(model, object_id)
    if obj is None or obj.project_id != project_id:
        raise _error(404, f"{label}_not_found", f"{label.replace('_', ' ').capitalize()} not found in this project.")
    return obj


@router.get("/health")
async def forge_health(llm=Depends(get_llm)) -> dict[str, Any]:
    status_info = await llm.health()
    return {"status": "ok", "model": status_info["model"], "model_reachable": status_info["reachable"]}


@router.put("/projects/{jira_key}", response_model=ProjectLinkOut)
async def link_project(
    jira_key: str,
    body: ProjectLinkIn,
    ctx: ForgeContext = Depends(forge_context),
    session: AsyncSession = Depends(get_db),
) -> ProjectLinkOut:
    try:
        link = await _link(session, ctx, jira_key)
    except HTTPException as exc:
        if exc.status_code != 404:
            raise
        project = Project(name=body.name.strip(), description=body.description, my_name=body.my_name)
        session.add(project)
        await session.flush()
        session.add(
            ForgeProjectLink(
                installation_id=ctx.installation_id,
                cloud_id=ctx.cloud_id,
                jira_project_key=jira_key,
                project_id=project.id,
            )
        )
        try:
            await session.flush()
        except IntegrityError as race:
            raise _error(409, "link_conflict", "The project was linked concurrently; retry.") from race
        logger.info("forge_project_linked", project_id=project.id, jira_project_key=jira_key)
        return ProjectLinkOut(project_id=project.id, jira_project_key=jira_key, name=project.name, created=True)
    project = await session.get(Project, link.project_id)
    changed = False
    if project.name != body.name.strip():
        project.name = body.name.strip()
        changed = True
    if body.my_name is not None and project.my_name != body.my_name:
        project.my_name = body.my_name
        changed = True
    if changed:
        await session.flush()
    return ProjectLinkOut(project_id=project.id, jira_project_key=jira_key, name=project.name, created=False)


@router.post("/projects/{jira_key}/sources", response_model=SourceJobOut, status_code=status.HTTP_202_ACCEPTED)
async def add_source(
    jira_key: str,
    body: SourceIn,
    background: BackgroundTasks,
    idempotency_key: Optional[str] = Header(default=None, alias="Idempotency-Key"),
    ctx: ForgeContext = Depends(forge_context),
    session: AsyncSession = Depends(get_db),
    factory: async_sessionmaker[AsyncSession] = Depends(get_session_factory_dep),
    llm=Depends(get_llm),
    embedder: EmbeddingService = Depends(get_embedder),
) -> SourceJobOut:
    key = _check_idempotency_key(idempotency_key)
    link = await _link(session, ctx, jira_key)
    existing = await _replay(session, ctx, key, "add_source")
    if existing:
        source = await _owned(session, Source, existing, link.project_id, "source")
        job = (await session.execute(select(Job).where(Job.source_id == source.id))).scalars().first()
        return SourceJobOut(source=SourceOut.model_validate(source), job=JobOut.model_validate(job), replayed=True)
    project = await session.get(Project, link.project_id)
    source = await create_text_source(session, project, body.text, label=body.label, me=body.me)
    job = await create_job(session, project.id, source.id, "ingest")
    session.add(
        ForgeIdempotencyKey(installation_id=ctx.installation_id, key=key, operation="add_source", resource_id=source.id)
    )
    await session.commit()
    background.add_task(process_source, factory, llm, embedder, source.id, job.id)
    return SourceJobOut(source=SourceOut.model_validate(source), job=JobOut.model_validate(job))


@router.get("/projects/{jira_key}/jobs/{job_id}", response_model=JobOut)
async def get_job(
    jira_key: str, job_id: str, ctx: ForgeContext = Depends(forge_context), session: AsyncSession = Depends(get_db)
) -> Job:
    link = await _link(session, ctx, jira_key)
    return await _owned(session, Job, job_id, link.project_id, "job")


@router.get("/projects/{jira_key}/ledger", response_model=list[LedgerItemOut])
async def get_ledger(
    jira_key: str, ctx: ForgeContext = Depends(forge_context), session: AsyncSession = Depends(get_db)
) -> list[LedgerItemOut]:
    link = await _link(session, ctx, jira_key)
    return await ledger_api.list_ledger(
        project_id=link.project_id, evidence_status=None, approval_status=None, item_type=None, session=session
    )


@router.get("/projects/{jira_key}/items/{item_id}", response_model=LedgerItemDetail)
async def get_item(
    jira_key: str, item_id: str, ctx: ForgeContext = Depends(forge_context), session: AsyncSession = Depends(get_db)
) -> LedgerItemDetail:
    link = await _link(session, ctx, jira_key)
    await _owned(session, LedgerItem, item_id, link.project_id, "ledger_item")
    return await ledger_api.get_item(item_id=item_id, session=session)


@router.patch("/projects/{jira_key}/items/{item_id}", response_model=LedgerItemOut)
async def patch_item(
    jira_key: str,
    item_id: str,
    body: LedgerItemPatch,
    ctx: ForgeContext = Depends(forge_context),
    session: AsyncSession = Depends(get_db),
) -> LedgerItemOut:
    link = await _link(session, ctx, jira_key)
    await _owned(session, LedgerItem, item_id, link.project_id, "ledger_item")
    return await ledger_api.patch_item(item_id=item_id, body=body, session=session)


@router.get("/projects/{jira_key}/questions", response_model=list[QuestionOut])
async def get_questions(
    jira_key: str, ctx: ForgeContext = Depends(forge_context), session: AsyncSession = Depends(get_db)
) -> list[Any]:
    link = await _link(session, ctx, jira_key)
    return await questions_api.list_questions(project_id=link.project_id, status=QuestionStatus.OPEN, session=session)


@router.post("/projects/{jira_key}/snapshots", response_model=SnapshotOut, status_code=status.HTTP_201_CREATED)
async def create_snapshot(
    jira_key: str,
    body: SnapshotCreate,
    idempotency_key: Optional[str] = Header(default=None, alias="Idempotency-Key"),
    ctx: ForgeContext = Depends(forge_context),
    session: AsyncSession = Depends(get_db),
) -> ScopeSnapshot:
    key = _check_idempotency_key(idempotency_key)
    link = await _link(session, ctx, jira_key)
    existing = await _replay(session, ctx, key, "create_snapshot")
    if existing:
        return await _owned(session, ScopeSnapshot, existing, link.project_id, "snapshot")
    snapshot = await changes_api.make_snapshot(project_id=link.project_id, body=body, session=session)
    session.add(
        ForgeIdempotencyKey(
            installation_id=ctx.installation_id, key=key, operation="create_snapshot", resource_id=snapshot.id
        )
    )
    await session.flush()
    return snapshot


@router.get("/projects/{jira_key}/snapshots", response_model=list[SnapshotOut])
async def list_snapshots(
    jira_key: str, ctx: ForgeContext = Depends(forge_context), session: AsyncSession = Depends(get_db)
) -> list[ScopeSnapshot]:
    link = await _link(session, ctx, jira_key)
    return await changes_api.list_snapshots(project_id=link.project_id, session=session)


async def run_compare_job(
    factory: async_sessionmaker[AsyncSession],
    llm: Any,
    embedder: EmbeddingService,
    job_id: str,
    project_id: str,
    snapshot_id: str,
    incoming_text: str,
    file_candidates: bool = True,
) -> None:
    await update_job(factory, job_id, status=JobStatus.PROCESSING, stage="comparing", progress=10)
    try:
        async with factory() as session:
            project = await session.get(Project, project_id)
            snapshot = await session.get(ScopeSnapshot, snapshot_id)
            report = await compare_request(
                session,
                llm=llm,
                retriever=Retriever(embedder),
                embedder=embedder,
                project=project,
                snapshot=snapshot,
                incoming_text=incoming_text,
                file_candidates=file_candidates,
            )
            await session.commit()
            report_id = report.id
    except OllamaError as exc:
        await update_job(factory, job_id, status=JobStatus.FAILED, stage="failed", error=str(exc)[:500])
        return
    except Exception as exc:
        logger.error("forge_compare_failed", job_id=job_id, error=type(exc).__name__)
        await update_job(factory, job_id, status=JobStatus.FAILED, stage="failed", error="Comparison failed unexpectedly.")
        return
    await update_job(
        factory, job_id, status=JobStatus.COMPLETED, stage="completed", progress=100, result={"change_report_id": report_id}
    )


@router.post("/projects/{jira_key}/compare-jobs", response_model=CompareJobOut, status_code=status.HTTP_202_ACCEPTED)
async def create_compare_job(
    jira_key: str,
    body: CompareJobIn,
    background: BackgroundTasks,
    idempotency_key: Optional[str] = Header(default=None, alias="Idempotency-Key"),
    ctx: ForgeContext = Depends(forge_context),
    session: AsyncSession = Depends(get_db),
    factory: async_sessionmaker[AsyncSession] = Depends(get_session_factory_dep),
    llm=Depends(get_llm),
    embedder: EmbeddingService = Depends(get_embedder),
) -> CompareJobOut:
    key = _check_idempotency_key(idempotency_key)
    link = await _link(session, ctx, jira_key)
    existing = await _replay(session, ctx, key, "compare")
    if existing:
        job = await _owned(session, Job, existing, link.project_id, "job")
        return CompareJobOut(job=JobOut.model_validate(job), replayed=True)
    await _owned(session, ScopeSnapshot, body.snapshot_id, link.project_id, "snapshot")
    job = await create_job(session, link.project_id, None, "compare")
    job.result_json = {"snapshot_id": body.snapshot_id}
    session.add(ForgeIdempotencyKey(installation_id=ctx.installation_id, key=key, operation="compare", resource_id=job.id))
    await session.commit()
    background.add_task(
        run_compare_job, factory, llm, embedder, job.id, link.project_id, body.snapshot_id, body.incoming_text, body.file_candidates
    )
    return CompareJobOut(job=JobOut.model_validate(job))


def _baseline_requirement(item: dict[str, Any]) -> BaselineRequirement:
    return BaselineRequirement(
        id=item["id"],
        display_id=item["display_id"],
        item_type=item["item_type"],
        title=item["title"],
        description=item["description"],
        evidence_status=item["evidence_status"],
        evidence=[
            EvidenceQuote(
                quote=e.get("quote"),
                speaker=e.get("speaker"),
                speaker_role=e.get("speaker_role"),
                verification_status=e.get("verification_status"),
                source_id=e.get("source_id"),
                chunk_id=e.get("chunk_id"),
            )
            for e in item.get("evidence", [])
        ],
    )


@router.get("/projects/{jira_key}/change-reports/{report_id}", response_model=ForgeChangeReport)
async def get_change_report(
    jira_key: str,
    report_id: str,
    ctx: ForgeContext = Depends(forge_context),
    session: AsyncSession = Depends(get_db),
    llm=Depends(get_llm),
) -> ForgeChangeReport:
    link = await _link(session, ctx, jira_key)
    report: ChangeReport = await _owned(session, ChangeReport, report_id, link.project_id, "change_report")
    snapshot = await session.get(ScopeSnapshot, report.snapshot_id)
    baseline = {i["id"]: i for i in (snapshot.snapshot_json.get("items", []) if snapshot else [])}
    source = await session.get(Source, report.source_id) if report.source_id else None
    chunk = (
        (
            await session.execute(
                select(SourceChunk).where(SourceChunk.source_id == report.source_id).order_by(SourceChunk.ordinal)
            )
        ).scalars().first()
        if report.source_id
        else None
    )
    units = chunk.units_json if chunk else []
    findings = []
    for index, result in enumerate(report.results_json.get("results", [])):
        numbers = result.get("incoming_units") or []
        resolved, _ = resolve_units(units, numbers)
        findings.append(
            ScopeFinding(
                index=index,
                incoming_claim=result["incoming_claim"],
                classification=result["classification"],
                scope_change_type=SCOPE_CHANGE_TYPE.get(result["classification"], "ambiguous"),
                explanation=result["explanation"],
                confidence=result["confidence"],
                original_requirements=[
                    _baseline_requirement(baseline[i]) for i in result.get("related_baseline_item_ids", []) if i in baseline
                ],
                incoming_evidence=IncomingEvidence(
                    quote=quote_from_units(resolved) if resolved else None,
                    unit_numbers=[u["n"] for u in resolved],
                    verified=bool(resolved),
                    source_id=report.source_id,
                    source_label=source.label if source else None,
                ),
                candidate_item_id=result.get("candidate_item_id"),
                provenance={
                    "classified_by": llm.model,
                    "baseline_ids_validated_by_code": True,
                    "incoming_quote_rebuilt_from_source": bool(resolved),
                },
            )
        )
    return ForgeChangeReport(
        id=report.id,
        project_id=report.project_id,
        snapshot_id=report.snapshot_id,
        snapshot_version=snapshot.version if snapshot else None,
        source_id=report.source_id,
        created_at=report.created_at.isoformat(),
        model=llm.model,
        findings=findings,
        invalid_ids_removed=int(report.results_json.get("invalid_ids_removed", 0)),
        retrieval_mode=report.results_json.get("retrieval_mode"),
    )


@router.post("/projects/{jira_key}/transcripts", response_model=TranscriptOut)
async def transcribe_file(
    jira_key: str,
    body: TranscriptIn,
    ctx: ForgeContext = Depends(forge_context),
    session: AsyncSession = Depends(get_db),
    llm=Depends(get_llm),
) -> TranscriptOut:
    await _link(session, ctx, jira_key)
    if not hasattr(llm, "transcribe"):
        raise _error(422, "transcription_unavailable", "Reading this file needs a hosted model; this server is not using one.")
    try:
        data = base64.b64decode(body.data_base64, validate=True)
    except binascii.Error:
        raise _error(400, "invalid_file", "The file could not be read.")
    prompt = IMAGE_PROMPT if body.format in ("png", "jpg", "webp") else PDF_PROMPT if body.format == "pdf" else AUDIO_PROMPT
    try:
        text = await llm.transcribe(data, body.format, prompt)
    except OllamaError as exc:
        raise _error(502, "model_unavailable", str(exc)[:300])
    if not text or text.casefold() == "[no speech]":
        raise _error(422, "nothing_found", "No speech or readable text was found in the file.")
    return TranscriptOut(text=text, model=llm.model)


@router.post("/projects/{jira_key}/change-reports/{report_id}/client-reply", response_model=ClientReplyOut)
async def client_reply(
    jira_key: str,
    report_id: str,
    body: ClientReplyIn,
    ctx: ForgeContext = Depends(forge_context),
    session: AsyncSession = Depends(get_db),
    llm=Depends(get_llm),
) -> ClientReplyOut:
    report = await get_change_report(jira_key, report_id, ctx, session, llm)
    findings = [
        {
            "incoming_claim": f.incoming_claim,
            "classification": f.scope_change_type or f.classification,
            "original_requirements": [{"quotes": [e.quote for e in r.evidence if e.quote]} for r in f.original_requirements],
            "original_text": f.original_requirements[0].description if f.original_requirements else None,
        }
        for f in report.findings
    ]
    try:
        text = await draft_client_reply(llm, findings, body.language, body.stance)
    except ValueError as exc:
        raise _error(422, "reply_unavailable", str(exc))
    except OllamaError as exc:
        raise _error(502, "model_unavailable", str(exc)[:300])
    return ClientReplyOut(draft=text, language=body.language, model=llm.model)
