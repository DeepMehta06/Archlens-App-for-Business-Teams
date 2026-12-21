# ArchLens for Jira: notes for whoever (or whichever Claude) picks this up

Codegeist 2026 hackathon project, deadline 23 Dec 2026 01:30 IST. Read `DEPLOYMENT_RUNBOOK.md` first (every command), then `UI_CHANGE_GUIDE.md` if you touch the UI.

## Layout
- `forge-app/` Forge app: resolvers + Rovo agent (TypeScript), Custom UI in `forge-app/static/ui` (React/Vite).
- `services/archlens/backend` FastAPI (scope ledger, change analysis). `services/adivirtus/backend` Django (skills, assessments, learning paths) with Supabase.
- Both backends use Google Gemini (free tier, `gemini-3.5-flash-lite`). Never commit `.env`, `.demo/`, tokens or keys.

## Current deployment state (check before you assume)
- Forge app is deployed to `development` and installed on the demo Jira site (see runbook). App id is already in `manifest.yml`; never run `forge register` again.
- No always-on hosting. Fly.io apps exist but the account has no card (machines stop after 5 minutes). The working setup is **demo mode**: backends in Docker on one laptop plus two Cloudflare quick tunnels, whose URLs are written in `forge-app/manifest.yml`. Those URLs die when the tunnels stop; the manifest URLs are only valid while that laptop runs them.
- To bring demo mode up on your own machine: `bash scripts/demo.sh up`, `bash scripts/demo.sh tunnel`, put the two printed URLs in `manifest.yml`, `forge deploy -e development --approve MAJOR_VERSION_RULE`, `forge install --upgrade -e development --site <site> --product jira --confirm-scopes`. Use `bash scripts/forge.sh ...` (Forge login from `.env`; plain `forge login` fails here).

## Gotchas already paid for
- Node must be 24.22.1+ for the Forge CLI. `forge-app` pins TypeScript 5.9 and must not set `noEmit`.
- Forge function keys max 23 chars; remote `operations` only `compute`.
- Gemini returns 503 often: both backends retry. Gemini also renames JSON fields; prompts in `services/archlens/backend/app/prompts/*.txt` contain exact JSON examples for that reason. Keep them.
- Token verification allows 60 s of clock skew. A new backend database makes the Forge app re-link the Jira project by itself.
- Supabase needs `services/adivirtus/backend/supabase_schema.sql` run once, then `seed_supabase.py`. Use supabase-py >= 2.2x (new `sb_secret_` keys).
- UI buttons drop clicks while a request is in flight; wait for each approval to finish when scripting the browser.
