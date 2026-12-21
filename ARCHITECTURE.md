# Architecture

```
Jira project page (Custom UI, React)  --invoke-->  Forge resolver (Node)  --Forge Remote + FIT-->  ArchLens (FastAPI)
Rovo agent --actions (read/analyse only)-->  same workflow service         --Forge Remote + FIT-->  AdiVirtus (Django)
                                              |-- Jira REST (asUser)
                                              |-- Forge KVS (records, analyses, decisions, activity)
```

- **Forge app (`forge-app/`, TypeScript):** UI, resolvers, Rovo actions, orchestration, impact engine, What-If simulator. Project key and account id come from the Forge context, never the payload. Payloads are validated with zod (`src/app/schemas.ts`).
- **Ports and adapters:** `src/ports.ts` defines `JiraPort`, `StoragePort`, `RemoteTransport`. Forge adapters live in `src/adapters/forge`, local ones (mock Jira, file storage, locally signed tokens) in `src/adapters/local` and `dev/`. The local wiring refuses to load when `NODE_ENV=production`.
- **Analysis state machine (`src/app/workflow.ts`):** three independent stages (scope, capability, jira). The UI polls `advanceAnalysis`, so no call exceeds the 25 s Forge Remote limit. Each failed stage can be retried with a new idempotency key while other stages' data is kept.
- **Impact (`src/domain/impact.ts`, rules R1-R7) and scenarios A-D (`src/domain/scenarios.ts`)** are pure functions. Every number is a `Valued<T>` with kind measured, calculated, assumption or unknown, plus source and trace.
- **Backends:** `/forge/v1` routes verify the Forge Invocation Token (RS256, JWKS, `iss`, `aud`, app id) and take the tenant from `installationId`. State-creating POSTs need an `Idempotency-Key`. Existing Python algorithms are called, not rewritten.
- **Decisions:** a Jira change request is created only after explicit confirmation. It is found by label `archlens-cr-<decisionId>` before creating, so a retry never duplicates it.
- **Rovo:** four actions (`get-scope-baseline`, `analyze-scope-change`, `get-change-analysis`, `get-team-capability`). None can approve scope or write a decision to Jira.

API contracts: PLAN.md section 5.5.
