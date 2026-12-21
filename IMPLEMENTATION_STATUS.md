# Implementation status

Last verified: 2026-12-21. Everything below was run, not assumed. Nothing is deployed and no credentials are in the repo.

## Done and verified locally

| Area | State | Evidence |
|---|---|---|
| ArchLens backend `/forge/v1` API (FIT auth, tenant links, idempotency, jobs) | Done | 117 pytest tests pass in Docker |
| AdiVirtus `forge_adapter` (capability jobs, team ratings, local fakes) | Done | 10 Django tests pass in Docker |
| Forge app backend: domain engines, workflow, resolvers, Rovo actions, adapters | Done | `tsc` clean, 25 vitest tests pass |
| Manifest (`jira:projectPage`, `rovo:agent`, 4 `action`s, remotes, scopes) | Written | Not linted: `forge lint` needs `forge login` |
| Custom UI (React, Vite, Tailwind v4, shadcn), 9 tabs | Done | `npm run build:ui` succeeds; driven in Chrome against the local stack (connect, baseline, change analysis, simulator) |
| Local E2E (15 steps, real Docker backends, mock Jira) | Done | `npm run e2e` -> "All 15 steps passed" |
| `scripts/dev.ps1`, `.env.example` files | Done | |

## Not done (needs the owner)

1. `forge login`, `forge register` (real app id), `forge lint`, `forge deploy`, `forge install --demo-site`.
2. Real services: OpenAI key, Supabase URL and service key. The real-service tests have not been run.
3. Hosting both backends over HTTPS, then replacing the `*.invalid` remote base URLs in `forge-app/manifest.yml`.
4. The UI has only been run in local mode (mock Jira). It has not been loaded inside Jira, so the Custom UI CSP, the `@forge/bridge` invoke path and the Rovo agent are untested.
5. `rovo:mcp` (optional) is not implemented.
6. Submission items: video, Devpost text, installation link.
7. Open decisions in PLAN.md: AdiVirtus licence/IP, GSAP/Vanta/Lenis (not added).

## Known limitations

- The local ArchLens model is a keyword fixture, so classifications depend on word overlap. The e2e input includes a line with no overlap to produce an "addition".
- ArchLens has no "removal" class. Removals appear as contradictions ("Needs clarification").
- The Jira snapshot is capped at 100 issues.
- The `frontend-design`/`impeccable` skills and shadcn MCP named in the owner rules were not available in this session. The UI uses the shadcn components copied from the ArchLens frontend.
