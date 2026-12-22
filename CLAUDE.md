# ArchLens for Jira: notes for whoever (or whichever Claude) picks this up

Codegeist 2026 hackathon project, deadline 23 Dec 2026 01:30 IST. Read `DEPLOYMENT_RUNBOOK.md` first (every command), then `UI_CHANGE_GUIDE.md` if you touch the UI.

## Layout
- `forge-app/` Forge app: resolvers + Rovo agent (TypeScript), Custom UI in `forge-app/static/ui` (React/Vite).
- `services/archlens/backend` FastAPI (scope ledger, change analysis). `services/skills/backend` Django (skills, assessments, learning paths) with Supabase.
- Both backends use Google Gemini (free tier, `gemini-3.5-flash-lite`). Never commit `.env`, `.demo/`, tokens or keys.

## Current deployment state (check before you assume)
- Backend: one Azure VM runs the combined image (`services/Dockerfile`) behind Caddy; files in `deploy/vm/`, commands in `DEPLOYMENT_RUNBOOK.md`. The manifest remotes point at it.
- Forge app is deployed to `production` (shared by installation link) and `development` (demo site). App id is already in `manifest.yml`; never run `forge register` again.
- Do not generate a new installation link: the current one is in the README and the submission.

## Gotchas already paid for
- Node must be 24.22.1+ for the Forge CLI. `forge-app` pins TypeScript 5.9 and must not set `noEmit`.
- Forge function keys max 23 chars; remote `operations` only `compute`.
- Gemini returns 503 often: both backends retry. Gemini also renames JSON fields; prompts in `services/archlens/backend/app/prompts/*.txt` contain exact JSON examples for that reason. Keep them.
- Token verification allows 60 s of clock skew. A new backend database makes the Forge app re-link the Jira project by itself.
- Supabase needs `services/skills/backend/supabase_schema.sql` run once, then `seed_supabase.py`. Use supabase-py >= 2.2x (new `sb_secret_` keys).
- UI buttons drop clicks while a request is in flight; wait for each approval to finish when scripting the browser.
