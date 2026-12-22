# Testing report (2026-12-21)

| Suite | Command | Result |
|---|---|---|
| ArchLens backend | `docker run ... pytest` (PLAN.md section 8) | 122 passed (117 + 5 for the Gemini provider) |
| Skills service adapter | `docker run ... manage.py test forge_adapter` | 22 passed (10 capability/auth, 8 assessments, learning paths, analytics, 4 production generation path with stubbed Gemini-style client) |
| Forge app typecheck | `npx tsc --noEmit -p tsconfig.json` | clean |
| Forge app unit/integration | `npx vitest run` | 29 passed |
| UI typecheck and build | `npm --prefix forge-app/static/ui run build` | clean |
| Local E2E, real Docker backends | `npm run e2e` | 20/20 steps passed (each run uses its own installation id, so reruns are isolated) |
| UI in Chrome (local mode) | manual | Overview, Scope, Change Analysis, Simulator, gap dashboard (radar, category cards, skill cards), Team Analytics (chart, critical gaps), Assessments (request from a gap, take, scored result), Close the Gap (path, steps) |

E2E steps 16-20: assessment generated, answer key absent from the learner view, requester cannot submit for someone else, result flows into the gap dashboard (`quiz_assessment + manager_rating`), team analytics, a learning path whose steps only its owner can tick, and a path applied to the What-If simulator.

E2E highlights (steps 1-15): all extracted evidence verified; change report with a modification and quotes; skills Payment Systems (covered), Financial Regulations (unassessed), API Development (gap); affected issues PAY-6 (measured) and PAY-4 (calculated); recomputed weeks from user assumptions; one Jira change request, and a replay created no duplicate.

Bugs found and fixed while testing: the UI crashed on load outside Jira because `@forge/bridge` threw on import (now loaded lazily); the analyses list showed a stale "running" status.

## Not tested
- The real Gemini API (no key yet), Supabase, or the original Skills service `backend/tests/*` scripts. In particular the production question prompt and `ADDIEAgent` (CrewAI) have never run; only fixtures have.
- Anything inside Jira or Forge: `forge lint`, deploy, the Custom UI CSP, the bridge invoke path, the Rovo agent calling actions.
- Tab-by-tab UI coverage of Team, Delivery Impact, Jira Work Items, Activity, Settings and the decision confirmation flow (typechecked and built, exercised only through the E2E resolvers).
- Security tests beyond the token and tenant cases in the backend suites.
- Accessibility and narrow-width layout audits.
