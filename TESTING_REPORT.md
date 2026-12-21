# Testing report (2026-12-21)

| Suite | Command | Result |
|---|---|---|
| ArchLens backend | `docker run ... pytest` (PLAN.md section 8) | 117 passed |
| AdiVirtus adapter | `docker run ... manage.py test forge_adapter` | 10 passed |
| Forge app typecheck | `npx tsc --noEmit -p tsconfig.json` | clean |
| Forge app unit/integration | `npx vitest run` | 25 passed |
| UI typecheck and build | `npm --prefix forge-app/static/ui run build` | clean |
| Local E2E, real Docker backends | `npm run e2e` | 15/15 steps passed |
| UI in Chrome (local mode) | manual | Overview, Scope, Change Analysis (evidence side by side), Simulator rendered with live data |

E2E highlights: all extracted evidence verified; change report with a modification and quotes; skills Payment Systems (covered), Financial Regulations (unassessed), API Development (gap); affected issues PAY-6 (measured) and PAY-4 (calculated); recomputed weeks from user assumptions; one Jira change request, and a replay created no duplicate.

Bugs found and fixed while testing: the UI crashed on load outside Jira because `@forge/bridge` threw on import (now loaded lazily); the analyses list showed a stale "running" status.

## Not tested
- Real OpenAI, Supabase, or the original AdiVirtus `backend/tests/*` scripts.
- Anything inside Jira or Forge: `forge lint`, deploy, the Custom UI CSP, the bridge invoke path, the Rovo agent calling actions.
- Tab-by-tab UI coverage of Team, Delivery Impact, Jira Work Items, Activity, Settings and the decision confirmation flow (typechecked and built, exercised only through the E2E resolvers).
- Security tests beyond the token and tenant cases in the backend suites.
- Accessibility and narrow-width layout audits.
