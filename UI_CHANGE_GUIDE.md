# Changing the UI (which files to touch)

The UI is the Forge Custom UI app in `forge-app/static/ui` (React 19, Vite, Tailwind v4, shadcn-style components, Recharts).
It shows inside Jira, and also runs standalone on your machine against mock Jira, so you can build and check changes without deploying.

## 1. Try your change locally first

```powershell
powershell -File scripts/dev.ps1        # backends in Docker + UI at http://127.0.0.1:5180 (mock Jira, fixture AI text)
```
Faster loop while editing only the UI (backends already running): `cd forge-app/static/ui && npm run dev`.
Before you push: `cd forge-app/static/ui && npm run build` (runs the typecheck, then builds). Then `cd ../.. && npm run e2e` if you
touched anything that calls the backend.

## 2. Which file for which change

All paths are under `forge-app/static/ui/src/`.

| You want to change | Edit |
|---|---|
| Text, layout or charts of an existing screen | `tabs/<Tab>.tsx`: `Overview` (home, connect card), `Scope` (baseline), `Analysis` (change analysis), `Team` + `GapDashboard` (team capabilities), `Analytics`, `Assessments`, `Learning` ("Close the Gap"), `Impact`, `Simulator`, `Misc` (Jira Work Items, Activity, Settings) |
| Tab order, tab names, add a new tab | `App.tsx`: the `TABS` list and the matching `<TabsContent>` block |
| A piece shared by several screens (error box, loading, skill bars, cells) | `components/common.tsx`, `components/skills.tsx` |
| Basic building blocks (button, card, dialog, badge, tabs...) | `components/ui/*.tsx` (shadcn style; change them carefully, they are used everywhere) |
| Colors, fonts, spacing tokens, dark/light theme | `index.css` (Tailwind theme tokens) |
| How numbers, dates and labels are formatted | `lib/format.ts` |
| Analysis polling and the shared "current analysis" state | `lib/analysis.tsx`, `lib/hooks.ts` |
| How the UI calls the backend | `lib/api.ts` (do not change the contract casually) |

## 3. The UI needs new or different data

The UI never calls ArchLens or AdiVirtus directly. It calls a Forge resolver by name, e.g. `api('teamAnalytics')`, and the Forge
function calls the backend. A new data call therefore touches these files (follow an existing handler such as `teamAnalytics` end to end):

1. `forge-app/src/app/schemas.ts`: add the handler name and its strict input schema.
2. `forge-app/src/app/resolvers.ts`: add the handler to the `handlers` map.
3. `forge-app/src/app/workflow.ts`: the business logic (calls the backend client, stores state in Forge storage).
4. `forge-app/src/remote/clients.ts`: the backend call and the zod schema of its response.
5. `forge-app/src/domain/types.ts`: shared types, if the UI needs a new shape.
6. The backend endpoint: `services/archlens/backend/app/forge/routes.py` or `services/adivirtus/backend/forge_adapter/` (`views*.py`, `urls.py`, `services.py`).
7. Tests: `forge-app/test/workflow.test.ts` and `forge-app/test/fakeRemotes.ts` (fake backend used by the tests), `forge-app/dev/e2e.ts` for the scripted run.
8. For the Rovo agent (chat actions) instead of the UI: `forge-app/src/app/actions.ts`, `forge-app/src/index.ts`, `forge-app/manifest.yml`
   (`modules.action` and `modules.function`, function keys max 23 characters) and `forge-app/resources/agent/prompt.txt`.

Rules that keep the product honest (do not break them): numbers shown to the user must say where they come from
(measured, calculated, assumption or unknown, see `Valued<T>` in `domain/types.ts`); never show a made-up number; the project key and account id come
from Jira's context in the resolver, never from what the browser sends; the assessment answer key never leaves the server.

## 4. Get it into Jira

```bash
cd forge-app
npm --prefix static/ui run build
bash ../scripts/forge.sh deploy -e development      # or plain `forge deploy -e development` if your Forge env vars are exported
```
- UI-only changes do not need `forge install --upgrade`. Just reload Jira (hard refresh, Ctrl+F5).
- If you changed `manifest.yml` scopes or backend URLs, also run `bash ../scripts/forge.sh install --upgrade -e development`.
  A changed backend URL is a "major version" change: deploy asks you to approve it with
  `--approve MAJOR_VERSION_RULE`.
- Backend code changed? Deploy that backend too: `fly deploy --app archlens-api` (from `services/archlens/backend`) or
  `fly deploy --app adivirtus-api` (from `services/adivirtus/backend`).
- Tell the team before you deploy: one `development` environment, the last deploy wins.

## 5. Before you commit

```bash
cd forge-app && npm run typecheck && npx vitest run
npm --prefix static/ui run build
```
Never commit: `.env`, tokens or keys, `forge-app/static/ui/build/` and `node_modules/` (already git-ignored), resume PDFs under
`services/adivirtus/backend/data/**/temp/`.
