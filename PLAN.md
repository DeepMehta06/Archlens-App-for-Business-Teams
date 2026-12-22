# ArchLens for Jira — Complete Project Plan and Handoff

Last updated: 2026-12-21 (IST). This file is the single source of truth for anyone picking up
the work without the original chat. Read it top to bottom once.

---

## 0. TL;DR

- **What we are building:** one Atlassian Forge app, **ArchLens — AI-Powered Project Scope,
  Team Capability & Delivery Intelligence**, for the **Codegeist 2026** hackathon
  (category: **Apps for Business Teams**, bonus target: **Best Agents (Rovo)**).
- **Core workflow:** Approved Scope → Incoming Change → Evidence-Based Scope Analysis (ArchLens)
  → Skill & Capability Analysis (Skills service) → Delivery Impact → What-If Scenarios (A–D)
  → Human Decision → Jira Change Request.
- **Architecture (approved by the owner, "Option 2"):** keep both existing **Python backends**
  (ArchLens FastAPI, Skills service Django) and call them from Forge through **Forge Remote**.
  TypeScript is used **only** for the Forge app (UI, resolvers, Jira, Rovo, orchestration,
  impact engine, simulator).
- **Execution order (approved):** 1) code everything locally with mocks → 2) owner supplies
  credentials → 3) unit/integration/security/E2E tests with real services → 4) deploy.
  **Nothing is deployed. Nothing is public. No credentials are in the repo.**
- **DEADLINE: Tue 22 Dec 2026, 12:00 PM PT = Wed 23 Dec 2026, 01:30 AM IST.** Registration closes
  at the same moment. Submission locks at the deadline.

---

## 1. Hard rules for whoever continues (owner's instructions)

1. **Never edit the owner's original repos or zips.** Original ArchLens lives at
   `C:\Users\Deep\OneDrive\Desktop\Hacktoberfest\archlens` (clean `main`, commit `1cca6c6`) — do
   not touch it. Original Skills service zips are in `C:\Users\Deep\Downloads\` — do not touch.
   **All work happens inside this folder: `C:\Users\Deep\OneDrive\Desktop\Atlassian\archlens-atlassian`.**
2. Do **not** rewrite the Python algorithms in TypeScript. Do not replace working code with
   simplified versions. Do not modify existing prompts or evaluation methodology.
3. Every change to existing Python files must be **backward-compatible** and minimal.
4. Never fabricate numbers: effort, cost, capacity, competency or dependencies are shown only if
   measured or entered by a user; otherwise they are shown as **unknown**.
5. No state-changing Jira action without explicit human approval in the UI. Rovo actions are
   read/analyse only — they can never approve scope or write to Jira.
6. Do not deploy, expose services publicly, or commit/push without the owner's approval.
7. Do not claim something works unless it was actually run and tested.
8. Owner's global preferences: no unnecessary code comments (short module docstring only),
   production-quality code, Python via conda base on the host if needed
   (`C:\Users\Deep\anaconda3\shell\condabin\conda-hook.ps1 ; conda activate base`), but the
   backends here run in **Docker** (see §8) because `hnswlib`/`crewai` don't build on the host.
9. Frontend rules from the owner: use the `frontend-design` and `impeccable` skills and the
   shadcn MCP for UI work; shadcn is the primary component source (no FlyonUI mix). Owner's
   animation stack (GSAP, Lenis, Vanta, React Bits) — **decision pending**: recommendation was
   to use GSAP only for small transitions and **skip Vanta/Lenis inside the Jira iframe**
   (non-native look, performance). Confirm with the owner before adding them.

---

## 2. Hackathon facts (verified from official pages on 2026-12-21)

Full detail: `../hackathon-research/codegeist-2026/CODEGEIST-2026-RULES.md`.
Strategy report: `../hackathon-research/codegeist-2026/REPORT.md`.

- Must be built on **Forge** and integrate at least one of Jira / Confluence / JSM / Bitbucket /
  Teamwork Graph / Rovo. Pre-existing projects are allowed **only if rebuilt on Forge after
  27 Oct 2026** with a Forge manifest + at least one module — disclose what was built during the
  submission period.
- Judging: Stage 1 pass/fail (fits theme, uses required APIs). Stage 2: five equal criteria
  (20% each): Technological Implementation, Design, Potential Impact, Innovation/Idea,
  Presentation. Tie-break order = that order.
- Prizes: per category $15k / $8k / $5k. Bonus $1.5k × 6 each: Rovo agents (`rovo:agent`,
  `rovo:agentConnector`, `rovo:skill`/`action`), MCP (`rovo:mcp`), Teamwork Graph, Marketplace.
  One grand + one bonus max per submission.
- Submission checklist: working Forge app + **installation link**; **App ID from Developer
  Console**; testing instructions for every config step; **YouTube public video < 5 min**;
  description + how it meets the tech requirement; category + bonus + bonus write-up;
  **existing-app disclosure**; project start date; Forge feedback + AI tools questions; survey;
  eligibility checkboxes; teammates accepted invites.
- Use the free Rovo-enabled dev site: `forge site provision` (Rovo may be missing on normal
  trials). Install with `forge install --demo-site`.
- Forge facts that drive the design: Forge functions are **Node.js only**; Forge Remote REST
  calls time out at **25 s** with **no retries** → long work must be async jobs + polling;
  remote backends must verify the **Forge Invocation Token (FIT)**: RS256 against
  `https://forge.cdn.prod.atlassian-dev.net/.well-known/jwks.json`, `iss=forge/invocation-token`,
  `aud=<app ARI>`, and `app.id` must equal the configured app id; tenant = `app.installationId`
  (from the token only, never the request body). `rovo:mcp` apps need `app.rovo` metadata from
  5 Jan 2027. Action return value ≤ 1 MB. Automation-triggered agents won't invoke
  CREATE/UPDATE/DELETE actions.

**Data warning:** the proprietary Skills service licence file has been removed at the owner's request
(Skills service is the owner's own product; the contest requires the submission to be solely owned by
the Entrant). `services/skills/backend/data/**/temp/`
contains committed **resume PDFs** — keep them out of any public repo/image (already excluded
from the Docker image via `.dockerignore`).

---

## 3. Folder layout (this is ONE project)

```
archlens-atlassian/
  PLAN.md                         ← this file
  services/
    archlens/                     ← full copy of ArchLens (backend, frontend, docs, tests) + Forge edits
      backend/
        app/forge/                ← NEW: FIT auth, tenant tables, /forge/v1 API
        app/services/openai_client.py   ← NEW: OpenAI provider (same interface as OllamaClient)
        app/services/fixture_llm.py     ← NEW: deterministic local provider (refused in production)
        tests/test_forge_api.py         ← NEW: 8 tests
        Dockerfile, .dockerignore, requirements-forge.txt   ← NEW
    skills/                    ← full copy of Skills service product (backend, frontend, docs) + Forge edits
      backend/
        forge_adapter/            ← NEW Django app: FIT auth, capability jobs, team ratings, local fakes
        Dockerfile, .dockerignore, requirements-forge.txt   ← NEW
  forge-app/                      ← NEW: the Forge app (TypeScript)
    package.json, src/…, (manifest.yml, static/ui, dev/, test/ — pending, see §6)
```

`ai-main` (Skills service RAG chatbot) is **intentionally not integrated** (owner's decision): Rovo
covers chat/Confluence writing; reuse it only if a concrete requirement appears.

---

## 4. What is DONE (and verified)

### 4.1 ArchLens backend (`services/archlens/backend`)
Modified existing files (all backward-compatible; existing behaviour unchanged by default):
| File | Change |
|---|---|
| `app/config.py` | New settings: `LLM_PROVIDER` (ollama/openai/fixture, default ollama), `OPENAI_*`, `FORGE_ENABLED` (default false), `FORGE_APP_ID`, `FORGE_AUTH_MODE` (atlassian/local), `FORGE_JWKS_URL`, `FORGE_LOCAL_JWKS_FILE`, `EXPOSE_LEGACY_API` (default true), `assert_safe_for_environment()` production guard |
| `app/deps.py` | `_llm()` picks provider from `LLM_PROVIDER` |
| `app/main.py` | calls production guard; mounts legacy `/api/*` only if `EXPOSE_LEGACY_API`; mounts `/forge/v1` only if `FORGE_ENABLED` |
| `app/services/change_detection.py` | **one additive line**: each result also stores `incoming_units` so the client's new words can be rebuilt verbatim |

New files: `app/forge/{__init__,auth,models,routes}.py`, `app/services/openai_client.py`,
`app/services/fixture_llm.py`, `tests/test_forge_api.py`, `Dockerfile`, `.dockerignore`,
`requirements-forge.txt` (adds `PyJWT[crypto]`).

Design: `/forge/v1` routes verify the FIT, map `(installationId, jiraProjectKey)` → ArchLens
project via table `forge_project_links`, then **call the existing route functions/services**
(`list_ledger`, `get_item`, `patch_item`, `list_questions`, `make_snapshot`, `list_snapshots`,
`create_text_source`, `process_source`, `compare_request`). Ingestion and comparison run as jobs
(existing `Job` model). Idempotency via table `forge_idempotency_keys`.

**Verified:** all **117 tests pass** in Docker (109 original + 8 new): token rejection cases,
production guards, full flow (link → ingest → approve → freeze → compare → evidence-rich report),
tenant isolation, idempotency + key reuse 409, compare failure keeps the baseline.

### 4.2 Skills service backend (`services/skills/backend`)
Modified existing files:
| File | Change |
|---|---|
| `skills_backend/settings.py` | `SECRET_KEY`, `DEBUG`, `ALLOWED_HOSTS`, SQLite path now env-overridable (same defaults); `forge_adapter` added to `INSTALLED_APPS`; Forge settings block; production guard; optional install of local fakes when `SKILLS_LOCAL_BACKENDS=1` |
| `skills_backend/urls.py` | one line: `path('forge/v1/', include('forge_adapter.urls'))` |
| `skill_matrix/gap_analysis.py` | **2 lines**: `generate_skill_gap_dashboard(..., ideal_skill_matrix=None)` optional parameter; Supabase lookup only when not supplied (default behaviour unchanged, test proves it) |

New Django app `forge_adapter/`: `authentication.py` (FIT DRF auth, only on adapter views —
existing Supabase auth untouched), `models.py` + `migrations/0001_initial.py`
(`CapabilityJob`, `TeamMember`, `MemberSkillRating`), `services.py`, `views.py`, `urls.py`,
`local_backends.py`, `tests.py`.

Reused Skills service code (called, not copied): `generate_ideal_skill_matrix` (one call **per changed
requirement**, requirement passed as the role description → every skill traceable to its
requirement), its taxonomy standardisation, `normalize_skill_name_for_matching`,
`calculate_updated_score` (combines Skills service assessment + manager rating),
`generate_skill_gap_dashboard` (per member, vs the requirement-derived ideal matrix),
`INITIAL_SKILLS_TAXONOMY`, `COMPETENCY_RANGES`, gap threshold 70, level bands
(Expert ≥80, Advanced ≥60, Intermediate ≥40, Basic ≥20, Novice).
New logic only: team aggregation and the explicit **`unassessed`** status (no data ≠ zero).
Skill statuses: `covered` (best ≥ required), `below_target` (≥70 but < required), `gap` (20–69),
`missing` (<20), `unassessed`.

Local fakes (`SKILLS_LOCAL_BACKENDS=1`, refused in production): `FakeSupabaseClient`
(JSON-file-backed subset of supabase-py used by Skills service, seeded with the real taxonomy) and
`FakeOpenAI` (deterministic keyword skill matrices, descriptions prefixed `[fixture]`).
They are injected by replacing `supabase.create_client` / `openai.OpenAI` before Skills service
modules import, so the Skills service code itself is unchanged.

**Verified:** `python manage.py check` clean; migration applies; **10 adapter tests pass**
(auth, full capability job, Skills service thresholds, tenant isolation, idempotency, assessment +
rating combination with the existing rule, failure + retry, validation, default dashboard
behaviour unchanged, production guards).
**Not verified:** the old Skills service `backend/tests/*` scripts need live Supabase/OpenAI — not run.

### 4.3 Forge app (`forge-app/`) — backend code done; **typecheck clean, 25/25 tests pass**
STATUS AT HANDOFF (2026-12-21): Steps A, B (code), D (unit/integration tests) are DONE.
Also written: `src/adapters/forge/{jira,storage,transport}.ts`, `src/app/{schemas,resolvers,actions,container}.ts`,
`src/index.ts`, `manifest.yml`, `resources/agent/prompt.txt`, `src/adapters/local/{storage,mockJira,fit}.ts`,
`dev/{local,keys,server,e2e}.ts`, `test/{fixtures,fakeRemotes,engines.test,workflow.test}.ts`, root
`docker-compose.yml`, root `.gitignore`.
NOT DONE: (1) **`npm run e2e` has not been run yet** — `docker compose up` failed because host
port **127.0.0.1:8001 was already in use** by another program on this machine. Fix: free the port,
or change `8001` in `docker-compose.yml` and set `ARCHLENS_URL=http://127.0.0.1:<port>` before
`npm run e2e`. (2) **`forge lint` not run** — needs `forge login` (credential phase). (3) Custom UI
(Step C) not started — `static/ui/build/index.html` is a placeholder. (4) `scripts/dev.ps1`,
`.env.example` files and the five docs in Step E not written. (5) Forge CLI 14.2.0 installed;
CLI suggests 16.2.0 (`npm install -g @forge/cli@latest`).
Run what exists:
```powershell
cd forge-app; npm install; npx tsc --noEmit -p tsconfig.json; npx vitest run
npx tsx dev/keys.ts            # writes forge-app/.local/jwks.json (gitignored)
cd ..; docker compose up -d --build --wait   # backends on 127.0.0.1:8001 / 8002
cd forge-app; npx tsx dev/e2e.ts             # 15-step local E2E (not yet run)
cd ..; docker compose down                   # stop local backends
```
Written so far:
- `package.json` (deps: `@forge/api`, `@forge/bridge`, `@forge/resolver`, `@forge/kvs`, `zod`;
  dev: `typescript`, `tsx`, `vitest`, `@types/node`), `node_modules` installed.
- `src/domain/provenance.ts` — `Valued<T>` with kind measured/calculated/assumption/unknown.
- `src/domain/types.ts` — contracts for ArchLens report, Skills service result, Jira objects.
- `src/domain/impact.ts` — impact engine (`assessImpact`), rules R1–R7 (§5.3).
- `src/domain/scenarios.ts` — What-If simulator Plans A–D + `recommend()` (rule-based).
- `src/ports.ts` — `JiraPort`, `StoragePort`, `RemoteTransport`, `Clock`.
- `src/remote/clients.ts` — typed, zod-validated `ArchLensClient` / `SkillsClient` over a
  transport; `RemoteError` with `retryable`.
- `src/app/records.ts` — KVS records and key layout.
- `src/app/workflow.ts` — the full workflow service (connect, documents, ledger, approvals,
  baseline, requirement↔issue links, team, ratings, analyses state machine, retries,
  assumptions, decisions, idempotent Jira change request, activity log, overview).

---

### 4.4 Update 2026-12-21 (later)
Done since the handoff: Custom UI (`forge-app/static/ui`, 9 tabs, builds clean), `npm run e2e`
run and passing 15/15 against Docker, `scripts/dev.ps1`, `.env.example` files, and the five docs
(`IMPLEMENTATION_STATUS.md`, `ARCHITECTURE.md`, `REUSE_MAP.md`, `SETUP_AND_DEPLOYMENT.md`,
`TESTING_REPORT.md`). Still pending: everything in Step F (credentials, lint, deploy, hosting).
The model provider is Gemini (free tier) instead of OpenAI, see IMPLEMENTATION_STATUS.md. Skills service features added afterwards (gap dashboard, team analytics, assessments, learning paths, two more Rovo actions): see IMPLEMENTATION_STATUS.md. Sections 4.3 and 6 describe the earlier state; see IMPLEMENTATION_STATUS.md for the current one.

---

## 5. Design reference

### 5.1 Data flow
1. User opens the ArchLens project page in Jira (Custom UI) → resolver gets project key from the
   **Forge context** (never from the payload).
2. Connect project → Jira `GET project` → ArchLens `PUT /forge/v1/projects/{key}`.
3. Upload/paste scope document → ArchLens `POST …/sources` (job) → UI polls `…/jobs/{id}`.
4. Review items (approve/reject, human only) → `PATCH …/items/{id}` → freeze baseline
   `POST …/snapshots`.
5. New client request → `startAnalysis` creates analysis `an-<hash(projectKey, requestId)>`
   with three independent stages:
   - **scope:** ArchLens `POST …/compare-jobs` (key `cmp-<analysisId>-<attempt>`) → poll →
     `GET …/change-reports/{id}`
   - **jira:** Jira search (≤100 issues) snapshot with `fetchedAt`
   - **capability:** after scope; changed findings (addition/modification/ambiguous) →
     Skills service `POST /forge/v1/capability-jobs` (key `cap-<analysisId>-<attempt>`) → poll.
     Skipped if nothing changed.
6. When scope is done and others are terminal → status `ready` (or `partial` if capability/jira
   failed; `failed` if scope failed). Impact + scenarios + recommendation computed and stored.
   Each failed stage can be retried (attempt+1 ⇒ new idempotency key); other stages' data kept.
7. User edits assumptions in the simulator → recompute (pure functions).
8. PM records a decision (`dec-<hash(projectKey, analysisId, requestId)>`). If approved with a
   change request: find issue by label `archlens-cr-<decisionId>` first (prevents duplicates on
   retry) → else create → link affected issues ("Relates") → set issue property
   `archlens-decision` → store issue key. Failure is recorded and retryable.
9. Every step writes an activity record.

### 5.2 IDs kept consistent everywhere
Jira project key; ArchLens `project_id`, ledger item `id`/`display_id` (REQ-001…), snapshot id
+ version, change report id; finding id `F<n>` (index+1 in the report) — used as the
Skills service requirement id, so `required_by` links skills back to findings; analysis id
`an-…`; decision id `dec-…`; Jira change-request key + label `archlens-cr-<decisionId>`.

### 5.3 Impact rules (`forge-app/src/domain/impact.ts`)
R1 contradiction with an approved, evidence-backed requirement (high) · R2 skill gap/missing
(high) or below target (medium) · R3 skill unassessed (medium) · R4 ambiguous change (medium) ·
R5 touches Jira work already started/done (medium) · R6 blocking links on affected work
(medium) · R7 low-confidence classification (low). Affected issues: **measured** if the
requirement is explicitly linked to the issue; **calculated** if matched by term overlap
≥ 0.34 (labelled as a text match, not a confirmed link). Effort/capacity/weeks only from user
assumptions; otherwise **unknown**.

### 5.4 Scenarios (`forge-app/src/domain/scenarios.ts`)
Assumptions: `includedFindingIds`, `effortDays{F#}`, `capacityDaysPerWeek`,
`addedCapacityDaysPerWeek`, `specialistSkills[]`, `deferredRequirementIds[]`,
`deferredEffortDays`, `skillOverrides{skill_key: competency}`, `targetWeeks`.
A = accept + add resources (specialists cover named skills, extra capacity) · B = accept + move
baseline items to Phase 2 (subtract deferred effort; adds a "needs client agreement" risk) ·
C = milestones (M1 = changes whose skills are all covered; M2 = rest, with blocking skills) ·
D = defer (no scope change; contradictions/unclear stay open as risks).
`recommend()` = rule-based: fewest uncovered skills → lowest risk score (high=3, medium=1) →
prefer C, A, B; respects `targetWeeks`. Always labelled "rule-based; the PM decides".

### 5.5 API contracts (backends)
All `/forge/v1` endpoints require `Authorization: Bearer <FIT>`. Errors:
`{"detail": {"error_code": "...", "message": "..."}}` (ArchLens) /
`{"error_code": "...", "message": "..."}` (Skills service). State-creating POSTs require an
`Idempotency-Key` header (8–200 chars `[A-Za-z0-9._:-]`); same key returns `replayed: true`;
same key used for a different operation → 409 `idempotency_key_reused`.

**ArchLens** (`services/archlens/backend/app/forge/routes.py`):
`GET /forge/v1/health` · `PUT /projects/{key}` {name, description?, my_name?} ·
`POST /projects/{key}/sources` {text, label?, me?} → 202 {source, job, replayed} ·
`GET /projects/{key}/jobs/{id}` · `GET /projects/{key}/ledger` · `GET|PATCH /projects/{key}/items/{id}` ·
`GET /projects/{key}/questions` · `POST|GET /projects/{key}/snapshots` ·
`POST /projects/{key}/compare-jobs` {snapshot_id, incoming_text} → 202 {job} (result_json.change_report_id) ·
`GET /projects/{key}/change-reports/{id}` → findings with original requirement(s) + evidence
quotes, incoming verbatim quote + unit numbers + verified flag, classification,
`scope_change_type` (addition / modification / ambiguous / unchanged), explanation, confidence,
candidate item, provenance. Note: ArchLens has **no "removal" class**; removals surface as
contradictions — documented limitation.

**Skills service** (`services/skills/backend/forge_adapter/views.py`):
`GET /forge/v1/health` · `POST /forge/v1/capability-jobs` {project{key,name}, requirements[1..25]{id,title?,text},
team_account_ids[]} → 202 {job, replayed} · `GET /forge/v1/capability-jobs/{uuid}` →
{status, stage, result{required, coverage}, error_message} (stale >15 min ⇒ failed) ·
`GET /forge/v1/taxonomy` · `GET /forge/v1/team-members` · `PUT /forge/v1/team-members/{accountId}`
{display_name, skills_user_id?} · `PUT /forge/v1/team-members/{accountId}/skills`
{skills[{skill_name, competency 0–100, skill_id?}]}.

Versioning: path prefix `/forge/v1`; breaking changes go to `/forge/v2`.

---

## 6. What is PENDING (do in this order; exact files)

### Step A — finish Forge backend code (`forge-app/src`)
1. `src/adapters/forge/jira.ts` — `JiraPort` with `api.asUser().requestJira(route\`…\`)`:
   `GET /rest/api/3/project/{key}`; `GET /rest/api/3/search/jql?jql=project=KEY ORDER BY updated DESC&fields=summary,status,issuetype,assignee,labels,issuelinks,duedate,updated&maxResults=100`
   (verify endpoint in current Jira docs); `GET /rest/api/3/issue/{key}`;
   `GET /rest/api/3/user/assignable/search?project=KEY`;
   `GET /rest/api/3/issue/createmeta/{key}/issuetypes`; `POST /rest/api/3/issue` (description →
   ADF paragraphs); `POST /rest/api/3/issueLink`; `PUT /rest/api/3/issue/{key}/properties/archlens-decision`.
   Map `status.statusCategory.key` → new/indeterminate/done.
2. `src/adapters/forge/storage.ts` — `StoragePort` with `@forge/kvs`
   (`kvs.get/set/delete`, `kvs.query().where('key', WhereConditions.beginsWith(prefix)).limit(n).getMany()`, paginate with `cursor`).
3. `src/adapters/forge/transport.ts` — `RemoteTransport` with `invokeRemote(remoteKey, {path, method, headers:{'Content-Type','Idempotency-Key'}, body})`.
4. `src/app/schemas.ts` — zod schemas for every resolver payload (lengths, enums, ranges).
5. `src/app/resolvers.ts` — map of handler names → workflow methods, returning
   `{ok:true,data}` / `{ok:false,error:{code,message}}`; context `{accountId, projectKey}` from
   Forge context `context.accountId`, `context.extension.project.key`.
6. `src/app/actions.ts` — Rovo action handlers (read/analyse only): `get-scope-baseline`,
   `analyze-scope-change` (starts analysis), `get-change-analysis`, `get-team-capability`.
7. `src/index.ts` — `Resolver` definitions + exported action functions; builds deps with Forge adapters.
8. `manifest.yml` — modules: `jira:projectPage` (Custom UI resource `static/ui/build`),
   `rovo:agent` (prompt resource built from ArchLens `extraction.txt`/`change_detection.txt`
   rules + "you never approve scope or write to Jira"), `action` × 4, `function` handlers,
   `remotes` (`archlens`, `skills`; `operations: [compute, storage]`; baseUrl from env
   variables or placeholders), `permissions.scopes`: `read:jira-work`, `write:jira-work`,
   `read:jira-user`, `storage:app`; `permissions.external.fetch.backend` for the remotes;
   `permissions.content.styles: ['unsafe-inline']` if Radix needs it. Optional `rovo:mcp`
   exposing the 4 read actions + `app.rovo` metadata. Run `forge lint`.

### Step B — local adapters + dev environment
9. `src/adapters/local/memoryStorage.ts`, `fileStorage.ts` (JSON file) — `StoragePort`.
10. `src/adapters/local/mockJira.ts` — `JiraPort` backed by a JSON file, seeded with sample
    project `PAY` ("Clinic Booking App"), ~8 issues (some linked with "Blocks"), 4 users.
    Clearly labelled mock; never used by `src/index.ts`.
11. `src/adapters/local/fitSigner.ts` — node `crypto` RSA key pair → `.local/jwks.json` +
    RS256 JWT with the FIT claim shape (app.id, app.installationId, context.cloudId, principal,
    aud, iss, iat, exp). `src/adapters/local/httpTransport.ts` — `fetch` to
    `ARCHLENS_URL`/`SKILLS_URL` with that token.
12. `dev/keys.ts`, `dev/server.ts` (serves `static/ui/build`, `POST /api/invoke/:name` → same
    resolvers with local adapters), `dev/seed.ts`, `dev/e2e.ts` (scripted 15-step workflow,
    §7), `.env.example`.
13. Root `docker-compose.yml`: `archlens` (port 8001, `LLM_PROVIDER=fixture`,
    `FORGE_ENABLED=true`, `FORGE_AUTH_MODE=local`, `FORGE_LOCAL_JWKS_FILE=/run/forge/jwks.json`,
    `FORGE_APP_ID=ari:cloud:ecosystem::app/local-dev`, **`ARCHLENS_DATA_DIR=/data`** volume —
    important: the copied ArchLens `.env` is not present, and a Windows path there once created a
    stray `C:` folder), `skills` (port 8002, `SKILLS_LOCAL_BACKENDS=1`, `FORGE_AUTH_MODE=local`,
    same JWKS/app id, `DJANGO_ALLOWED_HOSTS=localhost,skills`, data volume). Bind to
    `127.0.0.1` only.
14. `scripts/dev.ps1` — single command: generate keys → `docker compose up -d --build` → wait
    for health → `npm --prefix forge-app run dev` → open http://localhost:5173 (or 8000).

### Step C — Custom UI (`forge-app/static/ui`, React + Vite + Tailwind v4 + shadcn)
15. Reuse/copy from `services/archlens/frontend/src`: `components/ui/*` (shadcn),
    `lib/{utils,badges,types}.ts`, patterns from `components/workspace/{LedgerTab,EvidenceQuote,
    ItemDetailSheet,BaselineTab,QuestionsTab}.tsx`. Replace `lib/api.ts` with an `invoke()`
    wrapper: `@forge/bridge` `invoke` inside Jira, `fetch('/api/invoke/…')` in local dev.
16. Tabs: Overview · Scope Baseline · Change Analysis · Team Capabilities · Delivery Impact ·
    What-If Simulator · Jira Work Items · Activity & History · Settings. Every metric shows a
    provenance chip (Measured / Calculated / Assumption / Unknown). Loading/empty/error states.
    Requirement comparison: original quote vs incoming quote side by side.
17. Load the `frontend-design` + `impeccable` skills and shadcn MCP before UI work (owner rule).

### Step D — tests
18. `forge-app/test/impact.test.ts`, `scenarios.test.ts` (pure engines), `workflow.test.ts`
    (in-memory storage + mock Jira + fake remote transport: full flow, partial failure of each
    backend, polling, idempotent decision/Jira, duplicate prevention via label, tenant/context
    handling), `clients.test.ts` (contract validation, error mapping).
19. `npm run typecheck`, `npm test`, backend suites (commands in §8), then `npm run e2e`
    against docker compose.

### Step E — docs (owner asked for these exact files, describing the ACTUAL implementation)
`IMPLEMENTATION_STATUS.md`, `ARCHITECTURE.md`, `REUSE_MAP.md`, `SETUP_AND_DEPLOYMENT.md`,
`TESTING_REPORT.md` in the project root, plus a final list of every file created/modified.

### Step F — after the owner provides credentials (not before)
Configure real services → real-service tests → `forge register`/`forge deploy` →
`forge install --demo-site` → host backends (HTTPS, always on through 3 Feb 2027) →
create the installation link → record video → submit.

---

## 7. End-to-end local demo script (what `dev/e2e.ts` must do)
1 create/seed sample Jira project `PAY` → 2 upload initial requirements (use
`services/archlens/backend/app/demo/pune_clinic_chat.txt` or a new English agency thread) →
3 extract + verify (ArchLens job) → 4 approve all + freeze baseline v1 → 5 introduce change:
"Add a payment gateway with credit cards and refunds. Timeline ab 12 weeks kar do." →
6 change report (expect addition + modification with quotes) → 7 required skills (Skills service:
Payment Systems, API Development, Financial Regulations…) → 8 team gaps (seed ratings: one
member strong in payments, nobody rated on regulations ⇒ unassessed) → 9 affected Jira issues →
10 impact → 11 scenarios A–D → 12 change assumptions (effort, capacity, specialist) →
13 review recomputed impact → 14 approve Plan C with change request → 15 verify Jira issue
created once (rerun = no duplicate), activity log and all IDs consistent.

---

## 8. How to run what exists today

Images (build once, from this folder):
```powershell
docker build -t archlens-backend:dev services/archlens/backend
docker build -t skills-backend:dev services/skills/backend
```
ArchLens tests (117 expected to pass):
```powershell
cd services/archlens/backend
docker run --rm -e ARCHLENS_DATA_DIR=/tmp/archlens-data -v "${PWD}:/srv/archlens" -w /srv/archlens archlens-backend:dev python -m pytest -q -p no:cacheprovider
```
Skills service adapter tests (10 expected to pass):
```powershell
cd services/skills/backend
docker run --rm -e SKILLS_LOCAL_BACKENDS=1 -e SKILLS_LOCAL_DATA=/tmp/local_supabase.json -e DJANGO_SQLITE_PATH=/tmp/db.sqlite3 -v "${PWD}:/srv/skills" -w /srv/skills skills-backend:dev python manage.py test forge_adapter
```
Forge app (after Step A–D): `cd forge-app; npm install; npm run typecheck; npm test`.
Forge CLI 14.2.0 is installed globally (`npm ls -g @forge/cli`).

---

## 9. Environment variables and credentials (needed later — NOT in repo)

| Where | Variable | Purpose | Local value |
|---|---|---|---|
| ArchLens | `APP_ENV` | `production` enables guards | development |
| ArchLens | `LLM_PROVIDER` | ollama / openai / fixture | fixture |
| ArchLens | `LLM_PROVIDER=gemini`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_EMBED_MODEL` (or the `OPENAI_*` set for OpenAI) | hosted model (free Gemini tier) | unset |
| ArchLens | `OLLAMA_BASE_URL`, `OLLAMA_MODEL` | if keeping Gemma | default |
| ArchLens | `FORGE_ENABLED`, `FORGE_APP_ID`, `FORGE_AUTH_MODE`, `FORGE_JWKS_URL`, `FORGE_LOCAL_JWKS_FILE` | FIT verification | true, local app id, local, –, /run/forge/jwks.json |
| ArchLens | `EXPOSE_LEGACY_API` | must be `false` in production | true |
| ArchLens | `ARCHLENS_DATA_DIR` | SQLite + uploads (persistent volume) | /data |
| Skills service | `SKILLS_ENV` | production guards | development |
| Skills service | `DJANGO_SECRET_KEY`, `DJANGO_DEBUG`, `DJANGO_ALLOWED_HOSTS`, `DJANGO_SQLITE_PATH` | Django | –, true, localhost,skills, /data/db.sqlite3 |
| Skills service | `SUPABASE_URL`, `SUPABASE_SERVICE_KEY` | existing Skills service DB | unset (fakes) |
| Skills service | `LLM_PROVIDER=gemini`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_EMBED_MODEL` (or `OPENAI_API_KEY` + `SKILLS_CHAT_MODEL`) | model calls | unset (fakes) |
| Skills service | `SKILLS_LOCAL_BACKENDS`, `SKILLS_LOCAL_DATA` | local fakes (refused in prod) | 1, /data/local_supabase.json |
| Skills service | `FORGE_APP_ID`, `FORGE_AUTH_MODE`, `FORGE_JWKS_URL`, `FORGE_LOCAL_JWKS_FILE`, `FORGE_JOBS_INLINE` | FIT + job mode | local values |
| Skills service | `SKILLS_FORGE_SERVICE_USER_ID` | user id written into `ideal_skill_matrix` rows | zero UUID |
| Forge | remote base URLs (manifest `remotes`) | where backends are hosted | – |

Credentials the owner will provide in Phase 2: OpenAI key, Supabase URL + service-role key,
Atlassian account + API token for `forge login`, Forge app id (from `forge register`),
backend hosting account, Devpost account.

**Known production risk to check with real Supabase:** `generate_ideal_skill_matrix` inserts
into `ideal_skill_matrix` with `user_id`/`assessment_id`; if those columns have foreign keys,
the service user id and job id must exist or the insert (and the job) fails. Verify the schema.

---

## 10. Risks and open decisions
1. **Deadline** (01:30 IST 23 Dec). If time runs short, cut in this order: rovo:mcp → Jira
   requirement linking UI → What-If editing of skill overrides → keep the core path:
   connect → baseline → change analysis → capability → scenarios → approve → Jira change request.
2. **Hosting two backends** for judges for a month (cost, uptime). Without hosting, judges
   cannot use the app — the installation link would not work end to end.
3. Rovo agent must genuinely call actions (verify on the dev site).
5. Custom UI CSP with Tailwind/Radix (inline styles) — test early; fall back to UI Kit if blocked.
6. Vanta/Lenis decision pending (see §1.9).
7. Forge KVS value-size limits (records are split by key; Jira snapshot capped at 100 issues).
