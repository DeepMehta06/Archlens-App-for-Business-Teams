<div align="center">

<img src="docs/assets/banner.svg" alt="ArchLens for Jira: evidence-backed scope decisions" width="100%"/>

<br/>

**The client says _“Can you just add this too?”_ ArchLens shows what was agreed, what changed, and whether your team can deliver it, with a quote for every claim and a label on every number.**

![Atlassian Forge](https://img.shields.io/badge/Atlassian-Forge-0052CC?style=flat-square&logo=atlassian&logoColor=white)
![Rovo agent](https://img.shields.io/badge/Rovo-agent%20%2B%2010%20actions-47796B?style=flat-square)
![Gemini](https://img.shields.io/badge/Google-Gemini-4285F4?style=flat-square&logo=googlegemini&logoColor=white)
![Azure](https://img.shields.io/badge/Microsoft-Azure%20VM-0078D4?style=flat-square)
![Tests](https://img.shields.io/badge/tests-125%20%2B%2022%20%2B%2049%20passing-286B68?style=flat-square)

[**Install on your Jira site**](https://developer.atlassian.com/console/install/98939c5f-6891-47fa-8d78-dd3f42906714?signature=AYABeO2GCR0yZYQ30izE%2FgMwbhQAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB2YKVmKwjG%2BFGpQxjcz6mVgAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDAzeP9pzST5r7mm%2FRgIBEIA7l1WgmN%2FoOgtV%2BLOYt7aAVippcrcRPO23rYMQddyI3fOLi%2Fv4dQZAaVi0wSVHiytxOzhfcAUDwUMahXYAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgH1iZg5t7qtk7ILwF3nZCz2AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMa9RduWvOxY%2BKJEifAgEQgDviaZhYicx2TXfI6%2FY%2FObM9a6QqW4NGK6RzOcU704nXwiIIlWRSwIgcA%2F444iMbDBi4L5%2FXfM3wDfuSbAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAbZ8zGERrBG8fAELUwd1s0EAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAy0OsxFSI4IL2qEzjUCARCAOwsqHNO81HLAJU9kCCXoTiIWyLj56PybTj5%2FhP9v77nVg2jHtmpAcUsCHDYlCh%2FygKOVUiwdYtMOu4tiAgAAAAAMAAAQAAAAAAAAAAAAAAAAAN5J5fupujnqEeMqDdu9VLP%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADLsfqAAeU8tg%2Fn9C1RO3AcXxQISGXxfAwUNKWws2M1RX87f%2BGgOgxJF9QsapaI96MFxsIxHexXhzB7x2koYMpDWknI%3D&product=jira) · [Installation guide](#4-installation-guide) · [Product tour](#5-product-tour) · [Architecture](#8-architecture) · [Privacy](https://archlens-dm2026.indiasouthcentral.cloudapp.azure.com/privacy)

<sub>Built for Atlassian Codegeist 2026 · Apps for Business Teams · Best Agents (Rovo)</sub>

</div>

<p align="center">
  <img src="docs/assets/tour.gif" alt="A tour of the ArchLens screens" width="92%"/>
</p>

---

## Contents

1. [The problem](#1-the-problem)
2. [What ArchLens does](#2-what-archlens-does)
3. [Features](#3-features)
4. [Installation guide](#4-installation-guide)
5. [Product tour](#5-product-tour)
6. [The Rovo agent](#6-the-rovo-agent)
7. [The trust model](#7-the-trust-model)
8. [Architecture](#8-architecture)
9. [Tech stack](#9-tech-stack)
10. [Security and privacy](#10-security-and-privacy)
11. [Run it locally](#11-run-it-locally)
12. [Deploy your own copy](#12-deploy-your-own-copy)
13. [Testing](#13-testing)
14. [Repository map](#14-repository-map)
15. [Known limitations](#15-known-limitations)
16. [Team](#16-team)

---

## 1. The problem

Every delivery team has received this message:

> _“The doctor says patients need loyalty points too. Make the timeline 12 weeks, it can’t be done in 8. And please add video consultation as well.”_

| What the team needs to know | What usually happens |
|---|---|
| **Was this in the signed scope?** | Someone scrolls a three-week-old chat and _remembers_ it was agreed. There is no proof. |
| **Can we deliver it?** | A manager guesses who can handle it. Jira knows who holds which ticket, not who has which skill. |
| **What do we tell the client, and what do we record?** | A reply is improvised and the decision stays in a chat. |

Jira tracks the work. It does not track what the client **agreed to**.

## 2. What ArchLens does

<p align="center"><img src="docs/assets/flow.svg" alt="Client message, scope check, team evidence, plans A to D, human decision" width="100%"/></p>

| Step | What happens | What you get |
|---|---|---|
| **1. Client message** | Paste or upload English, Hindi or Hinglish text, a chat export, a PDF, a screenshot or a voice note. | No clean-up needed. |
| **2. Scope check** | Each claim is compared with your frozen baseline. | **New**, **modified**, **already covered** or **needs clarification**, with both quotes. |
| **3. Team evidence** | ArchLens works out the skills the change needs and what evidence the team has. | Gaps, single points of failure, and _Unknown_ where nobody has been assessed. |
| **4. Plans A to D** | Four responses are evaluated using the effort and capacity **you** enter. | A rule-based suggestion with its reasons. |
| **5. You decide** | The decision is recorded and one linked Jira change request is created. | An audit trail, and a follow-up until the client confirms. |

## 3. Features

| Area | Features |
|---|---|
| **Scope** | Requirement extraction with verified quotes, approve or reject, frozen baseline versions, requirement-to-issue links |
| **Changes** | Change classification against the baseline, traceability graph, client questions, draft client reply |
| **Delivery** | Rule-based risks, what-if simulator, plans A to D, one-click Jira change request |
| **Follow-up** | Client confirmation record, waiting-since ages, copyable scope receipt, backup plan, stale evidence flag |
| **People** | Team capability dashboard, analytics and heatmap, five-question assessments, ADDIE learning paths |
| **Input** | Paste, or upload `.txt`, WhatsApp export, audio, PDF or screenshot |
| **Output** | Branded PDF downloads and print views for analysis, impact, decisions, scope receipts and team analytics |
| **Jira** | Project page, Rovo agent with ten actions, scope-drift alert on newly created issues |

## 4. Installation guide

### Before you start

- A Jira Cloud site where you are an **admin**. A [free site](https://www.atlassian.com/software/jira/free) works.
- At least one project on that site.

### Install

1. Open the [**ArchLens installation link**](https://developer.atlassian.com/console/install/98939c5f-6891-47fa-8d78-dd3f42906714?signature=AYABeO2GCR0yZYQ30izE%2FgMwbhQAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucB2YKVmKwjG%2BFGpQxjcz6mVgAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDAzeP9pzST5r7mm%2FRgIBEIA7l1WgmN%2FoOgtV%2BLOYt7aAVippcrcRPO23rYMQddyI3fOLi%2Fv4dQZAaVi0wSVHiytxOzhfcAUDwUMahXYAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgH1iZg5t7qtk7ILwF3nZCz2AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMa9RduWvOxY%2BKJEifAgEQgDviaZhYicx2TXfI6%2FY%2FObM9a6QqW4NGK6RzOcU704nXwiIIlWRSwIgcA%2F444iMbDBi4L5%2FXfM3wDfuSbAAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAbZ8zGERrBG8fAELUwd1s0EAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAy0OsxFSI4IL2qEzjUCARCAOwsqHNO81HLAJU9kCCXoTiIWyLj56PybTj5%2FhP9v77nVg2jHtmpAcUsCHDYlCh%2FygKOVUiwdYtMOu4tiAgAAAAAMAAAQAAAAAAAAAAAAAAAAAN5J5fupujnqEeMqDdu9VLP%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADLsfqAAeU8tg%2Fn9C1RO3AcXxQISGXxfAwUNKWws2M1RX87f%2BGgOgxJF9QsapaI96MFxsIxHexXhzB7x2koYMpDWknI%3D&product=jira).
2. Choose your site under **Select a site to install this app on**.
3. Review the permissions and select **Install**. Wait for **Installation successful**.

| Permission | Why ArchLens needs it |
|---|---|
| `read:jira-work` | Read issues so changes can be linked to the work they touch. |
| `write:jira-work` | Create the one change request you confirm, and link it. |
| `read:jira-user` | Show assignees and add team members. |
| `storage:app` | Keep project state, analyses and decisions. |

### Open it

1. Open a project and refresh the page.
2. Select **ArchLens** in the tabs at the top. If it is not there, select **+** at the end of the tabs and add **ArchLens**.
3. On the connect screen, enter your name as it appears in chat exports (optional) and select **Connect project**.

<img src="docs/screenshots/00-connect.jpg" alt="Connect screen: connect the Jira project to ArchLens" width="100%"/>

### Your first analysis

Sample files are in [`demo-inputs/`](demo-inputs/) (a fictional client).

| Step | Where | Do this |
|---|---|---|
| 1 | **Scope baseline** | Upload `1-baseline-chat.txt` and select **Extract requirements**. |
| 2 | **Scope baseline** | Approve the firm requirements, then freeze the baseline. |
| 3 | **Change analysis** | Upload `2-change-request.txt` and select **Analyse change**. |
| 4 | **Team capabilities** | Add team members, then rate them or send an assessment. |
| 5 | **What-if simulator** | Enter effort and capacity and recompute the plans. |
| 6 | **What-if simulator** | Approve a plan and create the Jira change request. |
| 7 | **Activity history** | Record the client's reply and copy the scope receipt. |

### If something goes wrong

| You see | What to do |
|---|---|
| No ArchLens tab | Refresh, then add it with **+**. Check that you installed on the same site. |
| The page keeps loading | Hard refresh with `Ctrl+Shift+R`. If the browser cannot resolve Atlassian's app domain, turn on secure DNS. |
| A busy model or a failed analysis | The free AI tier is rate limited. Wait a minute and retry. |
| A file is refused | Audio, PDF and images are limited to 350 KB. |

## 5. Product tour

> Screenshots are from the local harness with a sample project, mock Jira and the deterministic fixture model, so they can be reproduced without any keys.

### Overview: decisions first

<img src="docs/screenshots/01-overview.jpg" alt="Overview with pending decisions, waiting replies and key figures" width="100%"/>

What needs you now: requests waiting for a decision, replies you are waiting on, open risks and skill gaps.

### Scope baseline: what the client agreed

<img src="docs/screenshots/02-scope.jpg" alt="Scope baseline with comparison charts and the upload form" width="100%"/>

Add the agreement or chat. ArchLens extracts requirements, constraints and decisions and rebuilds every quote from the source in code. You approve items and freeze the baseline.

### Change analysis: what the client changed

<img src="docs/screenshots/03-analysis.jpg" alt="Change analysis with classification and traceability" width="100%"/>

Each claim in the new message becomes a finding, traced from the approved requirement to the skill it needs.

### Delivery impact

<img src="docs/screenshots/04-impact.jpg" alt="Delivery impact with risks, plan comparison and Jira work" width="100%"/>

Risks come from fixed rules that cite their evidence. Effort and time stay **Unknown** until you enter assumptions.

### What-if simulator

<img src="docs/screenshots/05-simulator.jpg" alt="What-if simulator with assumptions and decision plans" width="100%"/>

**A** accept and add resources, **B** move baseline work to Phase 2, **C** deliver in milestones, **D** defer.

### Team capabilities

<img src="docs/screenshots/06-team.jpg" alt="Skill gap dashboard comparing required and assessed levels" width="100%"/>

Required level against the best evidence on the team, skill by skill.

### Team analytics

<img src="docs/screenshots/07-analytics.jpg" alt="Team analytics with distribution and coverage" width="100%"/>

Where the team is thin: team gaps and single points of failure.

### Assessments

<img src="docs/screenshots/08-assessments.jpg" alt="Assessment request form and results" width="100%"/>

A short quiz written for the skill and level the change needs, scored on the server. It is evidence, not an HR grade.

### Learning plans

<img src="docs/screenshots/09-learning.jpg" alt="Learning plans with gap closure progress" width="100%"/>

Close a gap with a structured path. Progress is labelled _Calculated_; only a new assessment measures it.

### Jira work, history and settings

<img src="docs/screenshots/10-work.jpg" alt="Jira work items with dependencies" width="100%"/>
<img src="docs/screenshots/11-activity.jpg" alt="Decisions, client follow-up and activity log" width="100%"/>
<img src="docs/screenshots/12-settings.jpg" alt="Settings with connection details and label guide" width="100%"/>

## 6. The Rovo agent

**ArchLens Scope Analyst** reads and reasons. It cannot approve scope, freeze a baseline, record a decision or write to Jira.

| Action | Ask it | What it does |
|---|---|---|
| `get-scope-baseline` | “What is the approved scope?” | The frozen requirements with certainty and evidence counts. |
| `analyze-scope-change` | “The client wrote… analyse it.” | Starts a change analysis after you confirm. |
| `get-change-analysis` | “What changed?” | Findings with quotes, risks and plans. |
| `get-team-capability` | “Can we deliver it?” | Skills needed, coverage and gaps. |
| `get-team-analytics` | “Where is the team thin?” | Distribution and critical gaps. |
| `get-learning-plans` | “What learning plans exist?” | Paths with progress and projected levels. |
| `check-issue-scope` | “Is PAY-12 in the approved scope?” | Compares one issue with the baseline. |
| `draft-client-reply` | “Draft a reply to the client.” | A short reply from verified findings, with no prices or dates. |
| `suggest-assignee` | “Who can do this work?” | Ranks the team from recorded evidence. |
| `get-scope-alerts` | “Any scope drift?” | Issues flagged when they were created. |

The **scope-drift detector** checks each newly created issue against the frozen baseline and raises an alert on the Overview. It never writes to Jira.

## 7. The trust model

### Every number says where it came from

| Label | Meaning |
|---|---|
| **Measured** | Read directly from Jira or ArchLens. |
| **Calculated** | Derived by a documented rule from measured values. |
| **Assumption** | Typed by a person. ArchLens never estimates effort, cost or capacity. |
| **Unknown** | Not enough data. Shown as unknown, never as zero. |

### Quotes are verified by code

```mermaid
flowchart LR
    A["Source text"] --> B["Split into numbered units"]
    B --> C["Model cites<br/>chunk and unit numbers"]
    C --> D{"Do they exist<br/>in the source?"}
    D -- yes --> E["Quote rebuilt from the source<br/>marked verified"]
    D -- no --> F["Citation dropped<br/>shown as unverified"]
```

Hedged statements (_maybe_, _probably_, _not sure yet_) are downgraded to **tentative** and never presented as agreed.

### Impact rules

| Rule | Fires when |
|---|---|
| **R1** | A request contradicts an approved, evidence-backed requirement. |
| **R2** | A required skill has no one at or above 70. |
| **R3** | A required skill has no assessment or rating. |
| **R4** | A change could not be classified. |
| **R5** | The change touches work already in progress or done. |
| **R6** | An affected issue has blocking links. |
| **R7** | The classification has low confidence. |

## 8. Architecture

```mermaid
flowchart TB
    subgraph SITE["Customer's Jira Cloud site (Atlassian Forge)"]
        UI["Custom UI<br/>React 19"]
        ROVO["Rovo agent<br/>10 actions"]
        TRG["Issue-created trigger"]
        RES["Resolvers and workflow engine<br/>TypeScript + zod"]
        KVS[("Forge KVS")]
        JIRA[("Jira REST")]
        UI --> RES
        ROVO --> RES
        TRG --> RES
        RES <--> KVS
        RES <--> JIRA
    end

    subgraph VM["Azure VM, India (Docker Compose)"]
        CADDY["Caddy<br/>HTTPS, Let's Encrypt"]
        subgraph APP["One container: ghcr.io/deepmehta06/archlens"]
            AL["ArchLens service<br/>FastAPI :8001"]
            SK["Skills service<br/>Django :8002"]
        end
        VOL[("Data volume<br/>SQLite")]
        CADDY -->|"/forge/v1/projects*"| AL
        CADDY -->|"other API paths"| SK
        AL --> VOL
        SK --> VOL
    end

    RES -->|"HTTPS + Forge Invocation Token"| CADDY
    AL --> GEM{{"Google Gemini"}}
    SK --> GEM
    SK --> SB[("Supabase<br/>skill taxonomy")]
```

- The **Forge app** holds what was approved, analysed and decided.
- The **two Python services** do the AI work. They run in one image and restart together.
- **Caddy** terminates TLS and serves the [privacy page](https://archlens-dm2026.indiasouthcentral.cloudapp.azure.com/privacy).
- Every backend request carries a **Forge Invocation Token**, verified before anything happens, and data is scoped by installation.

### One change analysis, end to end

```mermaid
sequenceDiagram
    autonumber
    actor M as Manager
    participant UI as Custom UI
    participant F as Forge workflow
    participant A as ArchLens service
    participant S as Skills service
    participant J as Jira
    M->>UI: paste the client's message
    UI->>F: startAnalysis
    F->>A: compare job (idempotency key)
    F->>J: read open issues
    A-->>F: findings with verified quotes
    F->>S: capability job for changed findings
    S-->>F: required skills and coverage
    F-->>UI: analysis (the UI polls)
    M->>UI: enter assumptions and approve a plan
    UI->>F: recordDecision
    F->>J: create one change request with links
```

### Ledger data model

```mermaid
erDiagram
    PROJECT ||--o{ SOURCE : "has documents"
    SOURCE ||--o{ SOURCE_CHUNK : "split into"
    PROJECT ||--o{ LEDGER_ITEM : tracks
    LEDGER_ITEM ||--o{ EVIDENCE_LINK : "backed by"
    EVIDENCE_LINK }o--|| SOURCE_CHUNK : quotes
    PROJECT ||--o{ SCOPE_SNAPSHOT : "frozen baselines"
    SCOPE_SNAPSHOT ||--o{ CHANGE_REPORT : "compared with"
    PROJECT ||--o{ QUESTION : "open clarifications"
    PROJECT ||--o{ JOB : "async work"
```

## 9. Tech stack

| Layer | Choice |
|---|---|
| Platform | Atlassian Forge: Custom UI, resolvers, Rovo agent and actions, trigger, KVS, Forge Remote |
| Forge app | TypeScript, zod, ports and adapters, vitest |
| UI | React 19, Vite, Tailwind v4, shadcn-style components, GSAP, Lenis, PDFKit |
| Services | FastAPI with async SQLAlchemy and SQLite; Django REST with Supabase |
| AI | Google Gemini (`gemini-3.5-flash-lite`) in production; the ArchLens service also supports Ollama and OpenAI |
| Hosting | Docker image on GitHub Container Registry, one Azure VM, Caddy |

## 10. Security and privacy

- Each backend call verifies the Forge Invocation Token: RS256 signature, issuer, audience and installation.
- Data is separated per installation.
- The quiz answer key never reaches the browser.
- Rovo and the AI cannot approve, freeze, record or write.
- Production refuses to start with local auth or the fixture model.
- Secrets are never committed.
- **Text, files and audio you analyse are sent to Google Gemini.** The free tier may use submitted content to improve Google's services and human reviewers may read it. Do not add confidential information.

Full policy: [privacy page](https://archlens-dm2026.indiasouthcentral.cloudapp.azure.com/privacy).

## 11. Run it locally

Needs Docker Desktop and Node 22 or later. No keys are needed: Jira is mocked and the model is a deterministic fixture whose text is prefixed `[fixture]`.

```powershell
powershell -File scripts/dev.ps1
```

Open `http://127.0.0.1:5180`. To stop:

```powershell
powershell -File scripts/dev.ps1 -Down
```

To use real AI, copy `.env.example` to `.env`, add a [Google AI Studio](https://aistudio.google.com/apikey) key and Supabase credentials, then run `services/skills/backend/supabase_schema.sql` once and `python seed_supabase.py`.

## 12. Deploy your own copy

The full runbook is in [`DEPLOYMENT_RUNBOOK.md`](DEPLOYMENT_RUNBOOK.md). In short:

1. Build the combined image: `docker build -t ghcr.io/<you>/archlens:latest services`
2. Push it to your registry.
3. On a VM with Docker, copy `deploy/vm/`, add `app.env`, set your image and domain, and run `docker compose up -d`.
4. Put your domain under `remotes` in `forge-app/manifest.yml`.
5. `forge deploy -e production`, then create an installation link under **Distribution** in the developer console.

## 13. Testing

| Suite | Covers | Result (22 Dec 2026) |
|---|---|---|
| ArchLens service (pytest) | ingestion, quote verification, snapshots, change detection, isolation | 125 passed |
| Skills service adapter (Django) | token auth, capability jobs, assessments, scoring, learning paths | 22 passed |
| Forge app (vitest) | workflow, rules, plans, follow-up, drift | 49 passed |
| End to end | scripted run across both services with fixtures | 20 of 20 steps |
| `forge lint` | manifest and modules | No issues found |

## 14. Repository map

```text
forge-app/            Forge app: manifest, resolvers, Rovo actions, domain rules
  static/ui/          Custom UI (React)
  dev/                local server and end-to-end script
services/             combined Dockerfile and start script
  archlens/backend/   FastAPI: ledger, verification, change detection
  skills/backend/     Django: skills, assessments, learning paths
deploy/vm/            production Compose file, Caddyfile, privacy page
demo-inputs/          sample files for a first run
docs/                 README images
scripts/              dev.ps1, forge.sh
```

Changing the UI: [`UI_CHANGE_GUIDE.md`](UI_CHANGE_GUIDE.md). Design system: [`DESIGN.md`](DESIGN.md).

## 15. Known limitations

- One small VM and SQLite. It suits a demo, not heavy multi-user load.
- The free AI tier is shared by all installations and can be rate limited.
- Uninstalling does not delete server data automatically; email us to have it removed.
- Atlassian's Personal Data Reporting API is not implemented yet.
- Skill matching is by name, so differently named skills do not merge.
- Not listed on the Atlassian Marketplace.

## 16. Team

Built by **Aayush Kolte** and **Deep Mehta** for Atlassian Codegeist 2026. Contact details are on the [privacy and support page](https://archlens-dm2026.indiasouthcentral.cloudapp.azure.com/privacy#contact).

## License

Copyright © 2026 Deep Mehta and Aayush Kolte. All rights reserved. See [LICENSE](LICENSE).
