<div align="center">

<img src="docs/assets/banner.svg" alt="ArchLens for Jira: scope, capability and delivery decisions backed by evidence" width="100%"/>

<br/>

**The client says _“bas ye bhi add kar do.”_ ArchLens shows what was agreed, what changed, and whether your team can actually deliver it, with a quote for every claim and a label on every number.**

<br/>

![Atlassian Forge](https://img.shields.io/badge/Atlassian-Forge-0052CC?style=for-the-badge&logo=atlassian&logoColor=white)
![Rovo agent](https://img.shields.io/badge/Rovo-agent%20%2B%2010%20actions-6D4CFF?style=for-the-badge)
![Gemini](https://img.shields.io/badge/Google-Gemini%20free%20tier-4285F4?style=for-the-badge&logo=googlegemini&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-forge%20app-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-ArchLens-009688?style=for-the-badge&logo=fastapi&logoColor=white)
![Django](https://img.shields.io/badge/Django-Skills service-092E20?style=for-the-badge&logo=django&logoColor=white)
![Tests](https://img.shields.io/badge/tests-125%20%2B%2022%20%2B%2041%20passing-0FCB8C?style=for-the-badge)

<sub>Built for **Atlassian Codegeist 2026** · Category: _Apps for Business Teams_ · Bonus: _Best Agents (Rovo)_</sub>

</div>

<br/>

<p align="center">
  <img src="docs/assets/tour.gif" alt="A tour of ArchLens: Overview, scope baseline, change analysis, delivery impact, simulator, team and assessments" width="92%"/>
</p>

---

## Contents

1. [The problem](#1-the-problem)
2. [Why we built this](#2-why-we-built-this)
3. [The idea in one picture](#3-the-idea-in-one-picture)
4. [Who uses what: the story, in plain words](#4-who-uses-what-the-story-in-plain-words)
5. [Product tour](#5-product-tour)
6. [The Rovo agent](#6-the-rovo-agent)
7. [The trust model](#7-the-trust-model)
8. [How it works under the hood](#8-how-it-works-under-the-hood)
9. [Tech stack](#9-tech-stack)
10. [Security and privacy](#10-security-and-privacy)
11. [Repository map](#11-repository-map)
12. [Run it yourself](#12-run-it-yourself)
13. [Testing](#13-testing)
14. [Hackathon fit](#14-hackathon-fit)
15. [Honest limitations and what is next](#15-honest-limitations-and-what-is-next)
16. [Credits](#16-credits)

---

## 1. The problem

Every delivery team has lived this message:

> _“Doctor ji ne bola hai ki patients ke liye loyalty points bhi chahiye. Timeline ab 12 weeks kar do, 8 weeks mein nahi hoga. Video consultation bhi add kar dena please.”_

Three things then happen, and all three go wrong:

| What the team needs to know | What actually happens today |
|---|---|
| **Was this in the signed scope?** | Someone scrolls a chat or a PDF from three weeks ago and _remembers_ it was agreed. There is no proof, so the team either does it for free or argues. |
| **Can we even deliver it?** | A manager _guesses_ “Kevin can handle payments.” Jira knows who has which ticket, not who has which skill. |
| **What do we tell the client, and what do we record?** | A reply is improvised. The decision lives in a chat. Jira shows the work, never the agreement behind it. |

Jira is excellent at **tracking work**. It has no idea what the client **agreed to**, and AI summarisers that fill that gap tend to sound confident while making things up.

## 2. Why we built this

We asked one question: **what would a delivery manager trust enough to put in front of a client?**

The answer was not “a smarter summary.” It was three properties that most AI tools skip:

1. **Evidence first.** Every finding comes with the client’s exact words and the exact agreed wording. If a quote cannot be verified in the source text, it is shown as _unverified_, not smoothed over.
2. **No guessed numbers.** Effort, capacity and skill levels are never estimated by the AI. A number is either _measured_, _calculated_ by a documented rule, an _assumption you typed_, or _unknown_, and the label sits next to it.
3. **A human decides.** The AI classifies and drafts. Nothing is written to Jira until a person confirms, and then exactly one change request is created, even if you click twice.

ArchLens lives **inside Jira** (a Forge app) so the evidence, the team, the work items and the decision are all in the same place, and a **Rovo agent** lets you ask for any of it in plain language.

## 3. The idea in one picture

<p align="center"><img src="docs/assets/flow.svg" alt="Client message, scope check, team evidence, plans A to D, human decision" width="100%"/></p>

| Step | What ArchLens does | What you get |
|---|---|---|
| **1. Client message** | Accepts English, Hindi or Hinglish (Roman script), from chat, email or WhatsApp exports. | No cleanup needed. |
| **2. Scope check** | Compares each claim with your frozen, signed-off baseline. | Every claim is **new**, **modified**, **already covered**, or **ambiguous**, with both quotes side by side. |
| **3. Team evidence** | Works out which skills the change needs and what evidence the team has for each. | Gaps, single points of failure, and honest _Unknown_ where nobody has been assessed. |
| **4. Plans A to D** | Evaluates four responses using the effort and capacity **you** enter. | A rule-based suggestion with reasons, never a verdict. |
| **5. You decide** | Records the decision and creates one linked Jira change request. | An audit trail that survives the project. |

## 4. Who uses what: the story, in plain words

ArchLens answers **two questions that always arrive together**:

> **“Is this new scope?”** and **“Can we deliver it?”**

The second question is where people get confused about **assessments**, so here is the full story.

Say the client asks for online payments. ArchLens works out that the change needs a skill like _Payment Gateway Integration (level 75)_. Now: **does your team have it?**

- Jira cannot tell you. A manager’s guess is exactly the mistake ArchLens exists to prevent.
- So the skill either gets a **manager rating**, or the **team member takes a short quiz**, and that result becomes **evidence**: _“Aayush, Payment Systems 73, from a quiz.”_
- Until there is evidence, the dashboard says **Unknown**, never zero and never a guess.

| Who | What they do in ArchLens |
|---|---|
| **Delivery or account manager** (primary user) | Freezes the signed scope, pastes the client’s message, reads the findings, weighs plans A to D, records the decision, and requests an assessment when a skill gap shows up. |
| **Team member** (developer, lawyer, analyst, whoever the work needs) | Takes a five-question quiz on a skill, in their own account, in about five minutes. Their result becomes evidence next to manager ratings. It is **not** an HR grade: it answers “how much evidence do we have for this change?” |
| **Rovo agent** | Answers the manager’s questions in chat: “Is PAY-12 in scope?”, “Who can do this?”, “Draft a reply to the client.” |

A gap is not just reported, it is **closed**: from any gap you can generate a learning path, and its projected progress is labelled _Calculated_, never presented as a measured score.

## 5. Product tour

> The screenshots below are a real session: a clinic-booking project, a signed agreement, a Hinglish client message, and a team with ratings and a quiz result. AI output comes from the live Gemini-backed services, not mock text.

### Overview: decisions first

<img src="docs/screenshots/01-overview.jpg" alt="Overview with pending decisions, approved requirements ring and KPI tiles" width="100%"/>

The page opens on what needs you now: **how many change requests wait for a decision**, one click into each, and one primary action, _Analyse a change_. Beside it, a ring shows how many requirements are approved, and the frozen baseline. Every figure carries its provenance chip. When a backend is unreachable, the tile says so in plain language and offers _Retry_ instead of showing a code. If a newly created Jira issue looks like scope drift, it appears here as an alert (nothing is written to Jira).

### Scope baseline: what the client actually agreed

<img src="docs/screenshots/02-scope.jpg" alt="Scope baseline: extracted requirements with verified quotes and the freeze control" width="100%"/>

Paste an agreement, an email or a chat export. ArchLens extracts requirements, constraints and decisions, and for each one **rebuilds the quote from the source text in code** (the model only points at where the words are). Hedged statements (“maybe”, “shayad”, “pakka nahi”) are downgraded to _tentative_ and never silently promoted to a requirement. You approve or reject each item, then **freeze a baseline**: the signed-off scope every later request is compared against.

### Change analysis: what the client changed

<img src="docs/screenshots/03-analysis.jpg" alt="Change analysis with findings, client quotes, approved wording and required skills" width="100%"/>

Paste the new message exactly as written. Each claim becomes a finding: **new requirement**, **modification** (it contradicts an approved item), **already in scope**, or **needs clarification**. Findings show _“Client now says”_ beside _“Approved baseline says”_, plus the skills the change needs. Long work runs asynchronously, and the page polls, so Forge’s 25-second function limit never blocks you.

### Delivery impact: the consequences, with provenance

<img src="docs/screenshots/04-impact.jpg" alt="Delivery impact with scope change, team capability and Jira work metrics and a risk list" width="100%"/>

Scope change, team capability and affected Jira work are summarised, and every risk comes from a **fixed rule** that cites its evidence (see [the rule table](#impact-rules)). Delivery numbers such as extra effort or weeks show **Unknown** until you enter your own assumptions. ArchLens will not estimate them for you.

### What-if simulator: four plans, your assumptions

<img src="docs/screenshots/05-simulator.jpg" alt="What-if simulator with effort inputs and plans A to D" width="100%"/>

Enter effort per change and team capacity. ArchLens evaluates **A** (accept and add resources), **B** (accept, move baseline work to Phase 2), **C** (accept in milestones) and **D** (defer), shows skills covered or uncovered and whether the target fits, and gives a **rule-based suggestion with its reasons**. Then you record the decision, and ArchLens creates exactly one linked Jira change request. A retry after a failure reuses the same idempotency key, so you never get a duplicate.

### Team capabilities: can we deliver it?

<img src="docs/screenshots/06-team.jpg" alt="Skill gap dashboard with radar chart, per-skill bars and team picker" width="100%"/>

The skills a change needs (derived with the Skills service skill engine) are compared with what the team has evidence for. A radar chart shows **required vs best on team**, each skill shows who is proficient, and anything nobody has been assessed on says **Unknown**, not zero. From a gap you can **assess the skill** or **close the gap** in one click.

### Team analytics: where the team is thin

<img src="docs/screenshots/07-analytics.jpg" alt="Team analytics with competency distribution, critical gaps and a skill heatmap" width="100%"/>

Competency distribution, category averages, and two kinds of **critical gap**: _team gap_ (nobody is at 70+) and _single point of failure_ (only one person is, so if they are away the team has no cover). A heatmap shows who has evidence for what; a dash means unknown.

### Assessments: evidence from the people who will do the work

<img src="docs/screenshots/08-assessments.jpg" alt="Assessments tab with a request form and a scored quiz result" width="100%"/>

A manager requests an assessment for a person and a skill (up to five). Questions are written for that skill **and the level the change needs**, mixing easy, medium, hard and scenario questions. The person answers in their own account. Scoring is **difficulty-weighted** (easy 1, medium 2, hard 3) and happens on the **server**, so the answer key never reaches the browser. The result says what to revisit and is recorded as evidence beside manager ratings.

### Close the gap: learning paths, honestly projected

<img src="docs/screenshots/09-learning.jpg" alt="A learning path built with the ADDIE method, steps and a projected competency" width="100%"/>

Pick a person and a skill, set where they are and where they must be, and ArchLens builds a structured path with Skills service’ **ADDIE** method (analyse, design, develop, implement, evaluate): objectives, success criteria and ordered steps. Ticking steps raises the **projected** level, clearly labelled _Calculated_. Only a new assessment measures real progress.

### Jira work items, activity and settings

<table>
<tr>
<td width="50%"><img src="docs/screenshots/10-work.jpg" alt="Jira work items touched by the selected analysis"/><br/><sub><b>Jira work items.</b> Issues touched by the selected analysis are highlighted, with links and dependencies.</sub></td>
<td width="50%"><img src="docs/screenshots/11-activity.jpg" alt="Decisions and an activity log"/><br/><sub><b>Activity and history.</b> Every decision with the plan, assumptions in force and the Jira change request it produced.</sub></td>
</tr>
</table>

<img src="docs/screenshots/12-settings.jpg" alt="Settings: connection, scope sources and how to read the numbers" width="100%"/>

## 6. The Rovo agent

**ArchLens Scope Analyst** is a Rovo agent with ten actions. It reads and reasons; it cannot approve scope, freeze a baseline, record a decision, or write to Jira.

| Action | Ask it | What it does |
|---|---|---|
| `get-scope-baseline` | “What is the approved scope for PAY?” | The frozen requirements with certainty and verified-evidence counts. |
| `analyze-scope-change` | “The client wrote… analyse it.” | Starts a change analysis (Rovo asks you to confirm, because it creates one). |
| `get-change-analysis` | “What changed?” | Findings with quotes, risks and plans A to D. |
| `get-team-capability` | “Can we deliver it?” | Skills needed, coverage and gaps. |
| `get-team-analytics` | “Where is the team thin?” | Distribution and critical gaps. |
| `get-learning-plans` | “What plans exist?” | Paths with progress and projected levels. |
| **`check-issue-scope`** | “Is PAY-12 in the approved scope?” | Compares one Jira issue with the baseline. Read-only: files nothing in the ledger. |
| **`draft-client-reply`** | “Draft a Hinglish reply.” | A short reply from the verified findings. It contains **no** prices, dates or effort. |
| **`suggest-assignee`** | “Who can do API and payments work?” | Ranks the team from recorded evidence; unknown stays unknown; warns about single points of failure. |
| **`get-scope-alerts`** | “Any scope drift?” | Issues the drift detector flagged on creation. |

A real exchange from our test site:

> **You:** Is Jira issue CLSD-6 in the approved scope of project CLSD?
> **ArchLens Scope Analyst:** No. It **contradicts the approved scope**: _online payment for external counsel fees_ conflicts with **CON-001**, which states _“Payments, mobile apps, and integration with the billing system are out of scope.”_ Client quote: _“We may also need online payment for external counsel fees.”_

> **You:** Who can take API Development and Payment Systems work?
> **ArchLens Scope Analyst:** Based on the recorded evidence, **Aayush Kolte** is the only team member proficient in both (API Development 88, Payment Systems 73). The others are Unknown or below 70.

**Scope drift detector.** A Jira _issue created_ trigger checks each new issue against the baseline in the background. If it looks like new or contradicting scope, an alert appears on the Overview. It runs only for connected projects with a frozen baseline, ignores issues ArchLens created, and **never writes to Jira**.

## 7. The trust model

This is the heart of the product. Four rules, enforced in code rather than promised in a prompt.

### Every number says where it came from

| Label | Meaning | Example |
|---|---|---|
| 🟢 **Measured** | Read directly from Jira, ArchLens or Skills service. | Open issues: 7 of 8. |
| 🔵 **Calculated** | Derived by a documented rule from measured values. | New requirements: 3. |
| 🟡 **Assumption** | Typed by a person. ArchLens never estimates effort, cost or capacity. | Extra effort: 18 days. |
| ⚪ **Unknown** | Not enough data. Shown as unknown, never as zero. | Coverage ratio. |

### A quote is verified by code, not by the model

```mermaid
flowchart LR
    A["Source text<br/>(agreement, chat, email)"] --> B["Split into numbered units<br/>[1] [2] [3]..."]
    B --> C["AI model:<br/>finds the claims and cites<br/>chunk id + unit numbers"]
    C --> D{"Code checks:<br/>do those ids and units<br/>exist in the source?"}
    D -- yes --> E["Quote REBUILT from the source units<br/>marked verified"]
    D -- no --> F["Citation dropped<br/>shown as unverified"]
    E --> G["Finding shown with both quotes"]
    F --> G
```

The model can be wrong about _what_ a sentence means, but it cannot invent _what the client said_: the quote you see is copied from the original text by code, and a cited requirement id that does not exist in the baseline is discarded.

### Hedges stay hedges

Words like _maybe, probably, TBD, shayad, pakka nahi, dekhte hain_ downgrade an item to **tentative**, and a tentative idea is never presented as an agreed requirement.

### The AI proposes, a person disposes

```mermaid
flowchart LR
    AI["AI + rules<br/>classify, draft, suggest"] --> H{{"Human click"}}
    H -->|confirm| J["One Jira change request<br/>(idempotent)"]
    H -->|ignore| X["Nothing happens"]
    R["Rovo agent"] -. cannot approve,<br/>freeze, record or write .-> H
```

## 8. How it works under the hood

### Architecture

```mermaid
flowchart LR
    subgraph JIRA["Atlassian Jira (Forge)"]
        UI["Custom UI<br/>React 19 · 12 tabs"]
        RES["Resolver + workflow engine<br/>(TypeScript, zod-validated)"]
        ROVO["Rovo agent<br/>10 actions"]
        TRG["Issue-created trigger<br/>scope-drift detector"]
        KVS[("Forge KVS<br/>project state, analyses,<br/>decisions, alerts")]
    end
    UI -->|"invoke"| RES
    ROVO --> RES
    TRG --> RES
    RES <--> KVS
    RES <-->|"Jira REST<br/>as user or as app"| JIRAAPI[("Jira")]

    subgraph BACK["Forge Remote backends"]
        AL["ArchLens<br/>FastAPI · async SQLAlchemy<br/>ledger, verification, change detection"]
        AD["Skills service<br/>Django REST<br/>skills, assessments, ADDIE paths"]
    end
    RES -->|"signed Forge Invocation Token"| AL
    RES -->|"signed Forge Invocation Token"| AD
    AL --> LLM{{"Google Gemini"}}
    AD --> LLM
    AD --> SB[("Supabase<br/>skill taxonomy + pgvector")]
```

The Forge app holds the **state of the conversation** (what is approved, which analyses ran, what was decided). The two Python services do the heavy AI work and never see anything the Forge app did not send them, and every call carries a **Forge Invocation Token** that the service verifies (RS256, issuer, audience, app id) before doing anything.

### One change analysis, end to end

```mermaid
sequenceDiagram
    autonumber
    actor M as Manager
    participant UI as Custom UI
    participant F as Forge workflow
    participant A as ArchLens
    participant D as Skills service
    participant J as Jira
    M->>UI: paste the client's message
    UI->>F: startAnalysis (request id)
    F->>A: compare job (idempotency key)
    F->>J: read open issues
    A-->>F: findings with verified quotes (polled)
    F->>D: capability job for changed findings
    D-->>F: required skills + team coverage (polled)
    F-->>UI: analysis view (UI polls every 2 s)
    M->>UI: enter effort assumptions
    UI->>F: updateAssumptions → plans A to D
    M->>UI: approve a plan
    UI->>F: recordDecision
    F->>J: create ONE change request + links
```

Every stage is **idempotent and retryable**: the key is derived from the analysis id and the attempt number, so a failed stage can be retried without ever creating a duplicate.

```mermaid
stateDiagram-v2
    [*] --> pending
    pending --> running: job created
    running --> completed: result stored
    running --> failed: model busy or error
    failed --> running: retry (new attempt key)
    pending --> skipped: nothing changed in scope
    completed --> [*]
    skipped --> [*]
```

### Data model (ArchLens ledger)

```mermaid
erDiagram
    PROJECT ||--o{ SOURCE : "has documents"
    SOURCE ||--o{ SOURCE_CHUNK : "split into"
    PROJECT ||--o{ LEDGER_ITEM : "tracks"
    LEDGER_ITEM ||--o{ EVIDENCE_LINK : "backed by"
    EVIDENCE_LINK }o--|| SOURCE_CHUNK : "quotes"
    PROJECT ||--o{ SCOPE_SNAPSHOT : "frozen baselines"
    SCOPE_SNAPSHOT ||--o{ CHANGE_REPORT : "compared with"
    PROJECT ||--o{ QUESTION : "open clarifications"
    PROJECT ||--o{ JOB : "async work"
```

### Impact rules

Risks are never free text from a model. They come from these fixed rules, each citing its evidence:

| Rule | Fires when |
|---|---|
| **R1** | An incoming request **contradicts** an approved, evidence-backed requirement. |
| **R2** | A required skill has **no one** at or above the gap threshold (70). |
| **R3** | A required skill has **no assessment or rating** for anyone on the team. |
| **R4** | A change **could not be classified** against the baseline. |
| **R5** | The change touches Jira work that is **already in progress or done**. |
| **R6** | An affected issue has **blocking links** to other work. |
| **R7** | The classification has **low confidence**. |

### The four plans

| Plan | Idea | What the numbers use |
|---|---|---|
| **A** Accept and add resources | Take the change now, add people or specialists for missing skills. | Your added capacity and chosen specialist skills. |
| **B** Accept, move baseline work to Phase 2 | Defer selected approved requirements to keep the timeline. | Your deferred effort. |
| **C** Accept in milestones | Deliver what the team can staff today; schedule the rest when skills exist. | Which skills block which milestone. |
| **D** Defer the change | Keep the baseline, record the request as a formal change for later. | Unresolved risks only. |

The suggestion ranks plans by _fewest uncovered skills, then lowest risk score, then C, A, B_, and says so. It does not know your client or your budget; you do.

### Skills, assessments and paths

```mermaid
flowchart TB
    CH["Changed findings"] --> SK["Skills service: required skills + levels<br/>(ideal skill matrix)"]
    SK --> TX[("Skill taxonomy<br/>+ vector search")]
    TX -. new skills are learned<br/>and embedded .-> SK
    EV1["Manager ratings"] --> COV
    EV2["Quiz results<br/>(difficulty-weighted)"] --> COV
    SK --> COV["Coverage: covered, below target,<br/>gap, missing, unassessed"]
    COV --> GAP["Gap dashboard +<br/>team analytics"]
    GAP --> ASM["Assess this skill"]
    GAP --> LP["Close the gap:<br/>ADDIE learning path"]
    ASM --> EV2
    LP -->|"completed steps"| PROJ["Projected level (Calculated)"]
```

## 9. Tech stack

| Layer | Choice |
|---|---|
| **Platform** | Atlassian **Forge**: Custom UI (`jira:projectPage`), resolver functions, **Rovo** `agent` + `action` modules, a Jira `trigger`, KVS storage, **Forge Remote** |
| **Forge app** | TypeScript, zod-validated payloads, ports-and-adapters (Jira, storage, remote transport are swappable), vitest |
| **UI** | React 19, Vite, Tailwind v4, Radix/shadcn components, Recharts, lucide icons, a hand-built SVG/CSS animation layer that honours `prefers-reduced-motion` |
| **ArchLens service** | FastAPI, async SQLAlchemy + SQLite, hybrid retrieval, Pydantic-validated model output with a corrective retry |
| **Skills service service** | Django REST, Supabase (Postgres + pgvector), ADDIE learning-path prompts |
| **AI** | Google **Gemini** (free tier) through its OpenAI-compatible endpoint, JSON mode, retries with backoff for the free tier’s frequent 503s |
| **Quality** | pytest, Django test runner, vitest, a 20-step scripted end-to-end run, `forge lint` |

## 10. Security and privacy

- **Every backend call is authenticated.** A **Forge Invocation Token** is verified on each request: RS256 signature against Atlassian’s JWKS, issuer, audience equal to the app id, and the `app.id` and installation claims. A small clock-skew allowance prevents false rejections.
- **Tenant isolation.** Data is scoped per Forge installation; one site can never read another’s project.
- **Least privilege.** Jira scopes: `read:jira-work`, `write:jira-work`, `read:jira-user`, `storage:app`. Remotes use `compute` only.
- **The quiz answer key never leaves the server**; scoring is server-side.
- **Rovo and the AI cannot approve, freeze, record or write.** Those stay behind a human click, and the one Jira write is idempotent.
- **Input is validated** with strict schemas (unknown fields are rejected); text inside client messages is treated as **data, not instructions**.
- **Unsafe production configuration refuses to start** (local auth, fixture model, missing app id).
- **No secrets in the repository.** Keys live in `.env` (git-ignored) or the host’s secret store.
- **Data egress, plainly:** text you analyse is sent to **Google Gemini**. The free tier may use prompts to improve Google’s products, so do not run confidential client documents through the free tier. A paid key or another provider removes that caveat (`LLM_PROVIDER` is configurable).

## 11. Repository map

```text
.
├─ forge-app/                      # the Forge app
│  ├─ manifest.yml                 # modules, scopes, remotes, Rovo agent + 10 actions, trigger
│  ├─ src/
│  │  ├─ app/                      # workflow engine, resolvers, Rovo actions, schemas, records
│  │  ├─ domain/                   # impact rules, plans A–D, provenance, assignee ranking
│  │  ├─ adapters/                 # forge/ (Jira, KVS, remote)  ·  local/ (mock Jira, file storage)
│  │  └─ remote/clients.ts         # typed clients for the two backends
│  ├─ static/ui/                   # Custom UI (React, 12 tabs, spectrum.css design layer)
│  ├─ resources/agent/prompt.txt   # the Rovo agent's instructions and rules
│  ├─ dev/                         # local dev server, e2e script, local signing keys
│  └─ test/                        # vitest suites + in-memory backend fakes
├─ services/
│  ├─ archlens/backend/            # FastAPI: ledger, evidence verification, change detection, client replies
│  └─ skills/backend/           # Django: skills, assessments, learning paths (forge_adapter/)
├─ docs/                           # README assets (banner, flow, screenshots)
├─ scripts/                        # dev.ps1, demo.sh, forge.sh, fly-secrets.sh
├─ docker-compose.yml              # local stack with fixture AI (no keys)
├─ docker-compose.demo.yml         # real-AI stack for demos
└─ *.md                            # ARCHITECTURE, PLAN, TESTING_REPORT, DEPLOYMENT_RUNBOOK, UI_CHANGE_GUIDE, PRODUCT
```

## 12. Run it yourself

### A. Locally, no keys, nothing public

Needs Docker Desktop and Node 22+. Uses a mock Jira project and a deterministic fixture model (its text is prefixed `[fixture]` so it can never pass for model output).

```powershell
powershell -File scripts/dev.ps1        # backends on 127.0.0.1:8001/8002, UI build, dev server
# open http://127.0.0.1:5180
powershell -File scripts/dev.ps1 -Down  # stop
```

### B. Locally with real AI

Put a free key from [Google AI Studio](https://aistudio.google.com/apikey) in `.env` (see `.env.example`), set `LLM_PROVIDER=gemini`, and for Skills service the Supabase URL and key. Run `services/skills/backend/supabase_schema.sql` once in a new Supabase project, then `python seed_supabase.py`.

### C. In Jira (Forge)

```bash
npm i -g @forge/cli                       # Node 24.22.1+ required by the CLI
cd forge-app
npm --prefix static/ui install && npm --prefix static/ui run build
forge lint
forge deploy -e development
forge install -e development              # first install; later: forge install --upgrade
```

Backends must be reachable over HTTPS from Atlassian; put their URLs in `manifest.yml` under `remotes`. For a laptop demo, `scripts/demo.sh` runs both backends in Docker behind Cloudflare quick tunnels. Every command, the pitfalls we hit, and the redeploy loop are in [`DEPLOYMENT_RUNBOOK.md`](DEPLOYMENT_RUNBOOK.md). To change the UI, see [`UI_CHANGE_GUIDE.md`](UI_CHANGE_GUIDE.md).

## 13. Testing

| Suite | What it covers | Result |
|---|---|---|
| ArchLens (pytest) | ingestion, quote verification, snapshots, change detection, tenant isolation, idempotency, provider retries | **125 passing** |
| Skills service adapter (Django) | token auth, capability jobs, assessments, scoring, learning paths, provider behaviour | **22 passing** |
| Forge app (vitest) | workflow, impact rules, plans, assignee ranking, issue scope checks, drift rules, relinking | **41 passing** |
| End to end | a scripted 20-step run across both backends | **20 / 20** |
| Forge lint | manifest and module rules | **No issues found** |

We also ran the whole product **live inside Jira** against real Gemini and Supabase: extraction, approvals, baseline freeze, change analysis, team ratings, a quiz, a learning path, the simulator, a recorded decision that created a Jira Task, and the Rovo agent’s actions. Details and the bugs this found and fixed are in [`TESTING_REPORT.md`](TESTING_REPORT.md).

## 14. Hackathon fit

| | |
|---|---|
| **Category** | Apps for Business Teams (delivery, account, legal and support teams) |
| **Built on** | Forge: Custom UI, resolver, KVS, **Rovo agent + actions**, Jira event trigger, Forge Remote |
| **Bonus** | **Best Agents (Rovo)**: an agent with ten actions that read, reason and draft, but cannot write |
| **The challenge’s theme** | “Turn organisational data into a decision that actually moves work forward”: the agreement, the team’s skills and the Jira work are joined into one evidenced decision |

## 15. Honest limitations and what is next

- **Hosting.** The Forge app is deployed to a development environment. The backends currently run on one machine behind tunnels for demos; always-on hosting is a deployment step, not a design limit.
- **Free-tier AI.** Gemini’s free tier rate-limits and often answers 503; both services retry with backoff, but heavy use needs a paid key. See the privacy note above.
- **Storage.** The services keep SQLite on one machine. Moving to Postgres is straightforward and needed before real multi-user load.
- **Teamwork Graph.** We do not read from or write to it yet. The natural next step is publishing agreed requirements and decisions into the graph.
- **Skill matching is by name.** If the AI names a skill differently from a manual rating, they will not match until aliased; the taxonomy and embeddings are the path to fixing this.
- **Not on the Marketplace** and not hardened for multi-region.
- **Next:** hosted backends, Postgres, Teamwork Graph publishing, per-project skill aliases, and an assignable Rovo agent for change requests.

## 16. Credits

- **Atlassian Forge and Rovo** for the platform.
- **Skills service**, the skills engine reused here (skill taxonomy, ideal skill matrix, gap analysis, assessments and ADDIE learning paths), called rather than copied.
- **Google Gemini** for the language model.
- The detailed design records live in [`ARCHITECTURE.md`](ARCHITECTURE.md), [`PLAN.md`](PLAN.md), [`REUSE_MAP.md`](REUSE_MAP.md) and [`IMPLEMENTATION_STATUS.md`](IMPLEMENTATION_STATUS.md).

<div align="center"><sub>If a number on screen has no label, that is a bug. Please open an issue.</sub></div>
