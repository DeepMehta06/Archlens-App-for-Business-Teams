# Architecture

```
Jira project page (Custom UI, React)  --invoke-->  Forge resolver (Node)  --Forge Remote + FIT-->  ArchLens (FastAPI)
Rovo agent --actions (read/analyse only)-->  same workflow service         --Forge Remote + FIT-->  Skills service (Django)
                                              |-- Jira REST (asUser)
                                              |-- Forge KVS (records, analyses, decisions, activity)
```

- **Forge app (`forge-app/`, TypeScript):** UI, resolvers, Rovo actions, orchestration, impact engine, What-If simulator. Project key and account id come from the Forge context, never the payload. Payloads are validated with zod (`src/app/schemas.ts`).
- **Ports and adapters:** `src/ports.ts` defines `JiraPort`, `StoragePort`, `RemoteTransport`. Forge adapters live in `src/adapters/forge`, local ones (mock Jira, file storage, locally signed tokens) in `src/adapters/local` and `dev/`. The local wiring refuses to load when `NODE_ENV=production`.
- **Analysis state machine (`src/app/workflow.ts`):** three independent stages (scope, capability, jira). The UI polls `advanceAnalysis`, so no call exceeds the 25 s Forge Remote limit. Each failed stage can be retried with a new idempotency key while other stages' data is kept.
- **Impact (`src/domain/impact.ts`, rules R1-R7) and scenarios A-D (`src/domain/scenarios.ts`)** are pure functions. Every number is a `Valued<T>` with kind measured, calculated, assumption or unknown, plus source and trace.
- **Backends:** `/forge/v1` routes verify the Forge Invocation Token (RS256, JWKS, `iss`, `aud`, app id) and take the tenant from `installationId`. State-creating POSTs need an `Idempotency-Key`. Existing Python algorithms are called, not rewritten.
- **Decisions:** a Jira change request is created only after explicit confirmation. It is found by label `archlens-cr-<decisionId>` before creating, so a retry never duplicates it.
- **Rovo:** six actions (`get-scope-baseline`, `analyze-scope-change`, `get-change-analysis`, `get-team-capability`, `get-team-analytics`, `get-learning-plans`). None can approve scope, write a decision to Jira, or take an assessment.

API contracts: PLAN.md section 5.5.

## Assessments, learning paths and analytics (Skills service features)
- **Who can do what** is decided from the verified token principal in the Skills service adapter, never from the request body: anyone on the installation can request an assessment or path for a team member and read results; only the person it belongs to can see the questions, submit answers or tick steps.
- **Assessments:** questions are generated asynchronously (`generating` to `ready`), the answer key and explanations stay on the server until submission, answers are validated (all questions, option 0-3), scoring is difficulty-weighted, and the result is stored as `MemberSkillAssessment`. `member_evidence` combines it with manager ratings through Skills service' `calculate_updated_score`.
- **Learning paths:** a job per request (idempotent), designed by `ADDIEAgent` in production. Progress is stored per step; the projected level is derived, labelled calculated, and can be applied to the What-If simulator as an explicit assumption.
- **Analytics:** computed per request from recorded evidence, using Skills service' level bands and 70-point threshold. "Single point of failure" (exactly one proficient person) and "team gap" (nobody proficient) are new rules.
- **Skill priority** is a fixed, documented rule (`services.priority_for`), shown with its definition in the UI.
