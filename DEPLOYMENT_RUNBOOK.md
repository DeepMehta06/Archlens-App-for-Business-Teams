# Deployment runbook (Forge + backends)

Everything done so far to run ArchLens for Jira, with the exact commands, so any teammate can repeat it.
Changing the UI? See [UI_CHANGE_GUIDE.md](UI_CHANGE_GUIDE.md) for which files to edit.
**Never commit or paste secrets** (Forge token, Gemini key, Supabase secret key, Django secret). Keep them in your
local `.env` (git-ignored) or in Fly secrets.

## 1. What exists

| Piece | Where | Status |
|---|---|---|
| Forge app "Codegeist" (Custom UI, resolver, Rovo agent + 6 actions) | `forge-app/` | Deployed to **development**, installed on the demo site |
| ArchLens backend (FastAPI) | `services/archlens/backend` | Runs locally in Docker. **Not hosted yet** |
| AdiVirtus backend (Django) | `services/adivirtus/backend` | Runs locally in Docker. **Not hosted yet** |
| Supabase project (AdiVirtus DB) | supabase.com | Schema created, 48 skills + embeddings seeded |
| LLM | Google Gemini free tier (`gemini-3.5-flash-lite`, `gemini-embedding-001`) | Tested live from both backends |

Fixed identifiers:
- Forge app id: `ari:cloud:ecosystem::app/98939c5f-6891-47fa-8d78-dd3f42906714` (already in `forge-app/manifest.yml`; **do not run `forge register` again**, it would create a different app)
- Developer Space: `Aashu`, app name: `Codegeist`, environment used: `development`
- Demo Jira site: `https://one-atlas-w1u8l.atlassian.net` (ArchLens shows in a project's left sidebar with a DEV tag)
- Repo: https://github.com/DeepMehta06/Atlassian-Hack

Hosted backends: https://archlens-api.fly.dev and https://adivirtus-api.fly.dev (Fly.io, region sin, one machine + 1 GB volume each; both in `forge-app/manifest.yml`).

## 2. One-time setup on your machine

1. Node **24.22.1 or newer** (or 22.23.4+). Older Node makes the Forge CLI refuse to run. Check: `node -v`.
2. Docker Desktop (for the local backends and tests).
3. Forge CLI: `npm i -g @forge/cli@latest`
4. Clone and install:
   ```bash
   git clone https://github.com/DeepMehta06/Atlassian-Hack.git
   cd Atlassian-Hack/forge-app
   npm install
   npm --prefix static/ui install
   ```
5. Get added to the Developer Space: ask the app owner to add your Atlassian account in the Forge developer console
   (https://developer.atlassian.com/console/myapps/, Developer Space settings), otherwise `forge deploy` will not see the app.

### Forge login (use environment variables)
`forge login` fails on this setup ("couldn't securely store your login credentials"). Use env vars instead:
1. Create **your own** token: https://go.atlassian.com/forge-cli-api-token (never share it; revoke it if it leaks).
2. In Git Bash, per terminal:
   ```bash
   export FORGE_EMAIL="<your atlassian email>"
   export FORGE_API_TOKEN="<your token>"
   forge whoami          # must print your email
   ```
   `setx` also works but only new terminals see it (restart VS Code too).
3. Easier: put the two values in the repo's git-ignored `.env` and run every Forge command through the wrapper:
   ```
   FORGE_EMAIL=<your atlassian email>
   FORGE_API_TOKEN=<your token>
   ```
   ```bash
   bash scripts/forge.sh whoami
   cd forge-app && bash ../scripts/forge.sh deploy -e development
   ```
   (`scripts/forge.sh` only reads those two variables. Below, `forge ...` means either plain `forge` with exported variables or this wrapper.)

## 3. Run everything locally (no Jira, no keys needed)

```powershell
powershell -File scripts/dev.ps1          # backends in Docker + UI at http://127.0.0.1:5180 (mock Jira, fixture AI)
powershell -File scripts/dev.ps1 -Down    # stop the backends
```
Tests (all should pass: 29 / 122 / 22, plus 20 e2e steps):
```bash
cd forge-app && npm run typecheck && npx vitest run && npm run e2e
```
The e2e needs the backends running (`docker compose up -d --build --wait` from the repo root).

## 4. Supabase (AdiVirtus database)

Already done for the team project. For a **new, blank** Supabase project:
1. Supabase dashboard -> SQL Editor -> paste `services/adivirtus/backend/supabase_schema.sql` -> Run (safe to re-run).
2. Seed the skill taxonomy and embeddings (needs `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `GEMINI_API_KEY`, `GEMINI_EMBED_MODEL` in the environment):
   ```bash
   cd services/adivirtus/backend
   pip install -r requirements-forge.txt
   python seed_supabase.py
   ```
   Expected: `skills_taxonomy: 48 rows`, `skills_embeddings: 48 rows`.
3. Keys: `SUPABASE_URL` and the **secret** key (`sb_secret_...`, goes into `SUPABASE_SERVICE_KEY`) are in Project Settings -> API Keys. Needs `supabase>=2.2x`
   (pinned in `requirements.txt`); the old 2.15.2 rejects `sb_secret_` keys. Ignore the publishable key and JWKS URL.

## 5. Host both backends on Fly.io (DONE: archlens-api and adivirtus-api, region sin)

Why Fly: both backends keep SQLite data on disk and run jobs in-process, so each needs one always-on machine with a volume.
1. Install flyctl (https://fly.io/docs/flyctl/install/), sign up (https://fly.io/app/sign-up, card required), then `fly auth login`.
2. **ArchLens** (from `services/archlens/backend`; use `--region sin`, not `singapore`; answer `y` to the one-volume warning, one machine is intended):
   ```bash
   fly launch --copy-config --no-deploy        # name: archlens-api, say no to Postgres/Redis
   fly volumes create archlens_data --size 1   # same region as the app
   bash ../../../scripts/fly-secrets.sh archlens archlens-api   # reads .env, prints only variable names
   fly deploy --app archlens-api
   ```
3. **AdiVirtus** (from `services/adivirtus/backend`):
   ```bash
   fly launch --copy-config --no-deploy        # name: adivirtus-api; answer N when asked to overwrite .dockerignore
   fly volumes create adivirtus_data --size 1
   fly secrets set GEMINI_API_KEY="..." FORGE_APP_ID="ari:cloud:ecosystem::app/98939c5f-6891-47fa-8d78-dd3f42906714" \
       SUPABASE_URL="..." SUPABASE_SERVICE_KEY="..." DJANGO_SECRET_KEY="<long random string>" \
       ADIVIRTUS_FORGE_SERVICE_USER_ID="00000000-0000-0000-0000-000000000000"
   fly deploy
   ```
   If the Fly app name differs from `adivirtus-api`, set `DJANGO_ALLOWED_HOSTS` in `services/adivirtus/backend/fly.toml` to its hostname.
4. Check: `fly status`, `fly logs`, and open `https://<archlens-app>.fly.dev/` in a browser. The services refuse to start with unsafe
   production settings, so a crash loop in `fly logs` usually names the missing variable.
5. Put the two real URLs into `forge-app/manifest.yml` (`remotes[].baseUrl`, replacing `*.invalid`), then redeploy (section 6).

## 5b. Demo-video mode (backends on your laptop, no hosting)

Use this when Fly is not paid for: both backends run locally with the REAL settings (Gemini, Supabase) and Jira reaches them through
Cloudflare quick tunnels. It only works while your laptop, Docker and the tunnels are running.
1. `bash scripts/demo.sh up` (writes git-ignored `.demo/*.env` from `.env`, stops the fixture dev stack, starts both backends on 8001/8002).
2. Install cloudflared once: `winget install Cloudflare.cloudflared`, then start two quick tunnels (each prints a `https://<random>.trycloudflare.com`):
   ```bash
   "/c/Program Files (x86)/cloudflared/cloudflared.exe" tunnel --no-autoupdate --url http://127.0.0.1:8001
   "/c/Program Files (x86)/cloudflared/cloudflared.exe" tunnel --no-autoupdate --url http://127.0.0.1:8002
   ```
   A new tunnel needs a minute or two before its DNS name resolves. (`localhost.run` was tried and is not usable: the URL rotates and requests are throttled.)
3. Put the two URLs in `forge-app/manifest.yml` (`remotes[].baseUrl`: 8001 is archlens, 8002 is adivirtus), then
   `forge deploy -e development --approve MAJOR_VERSION_RULE` and `forge install --upgrade -e development --site <site> --product jira --confirm-scopes`.
4. **Do not restart the tunnels while recording**: the URL changes and you must redeploy.
5. If a new backend database is empty, the Forge app re-links the Jira project by itself; upload the scope document again to re-seed.
   Forge storage still lists old analyses from the previous backend; they cannot be opened again.

## 6. Deploy and install the Forge app

From `forge-app/` with the Forge env vars set:
```bash
npm --prefix static/ui run build     # builds the Custom UI into static/ui/build
forge lint                           # must print: No issues found
forge deploy -e development
forge install -e development --demo-site     # FIRST install only (choose Jira)
forge deploy -e development --approve MAJOR_VERSION_RULE   # needed when backend URLs or scopes changed (a "major version" change)
forge install --upgrade -e development       # later installs, when scopes or egress URLs changed (e.g. after step 5.5)
```
Demo site: `forge site provision` creates a free Rovo-enabled demo site; it is slow and keeps running in the background
(do not re-run it). There is no status command; just retry `forge install ... --demo-site` after a few minutes.
Useful: `forge logs -e development`, `forge environments list`, `forge whoami`.

Then in Jira: open any project -> left sidebar -> **ArchLens**. Rovo -> agent "ArchLens Scope Analyst".

## 7. Redeploy loop (after any change)

- Code or UI change: `npm --prefix static/ui run build` then `forge deploy -e development`.
- Changed `manifest.yml` scopes or remote URLs: also `forge install --upgrade -e development`.
- Backend change: `fly deploy` in that backend's folder.
- Only one person should deploy to the same environment at a time (the last deploy wins).

## 8. Problems we already hit

| Symptom | Cause / fix |
|---|---|
| `Unsupported Node.js version` | Upgrade Node to 24.22.1+ |
| `forge login` cannot store credentials | Use `FORGE_EMAIL` and `FORGE_API_TOKEN` env vars |
| `NOT_LOGGED_IN` after `setx` | `setx` only affects new terminals; open a new one or `export` |
| `forge lint`: function key exceeds 23 characters | Keep `modules.function[].key` at 23 characters or fewer |
| `forge lint`: storage.inScopeEUD | Remote `operations` should list only `compute` (the backends do not use Forge storage) |
| Deploy: `TypeScript emitted no output` | `forge-app/tsconfig.json` must not set `noEmit`, and `forge-app` uses TypeScript 5.9 (7.x has no JS API for ts-loader) |
| `SITE_INVALID` on install | Wrong site URL; use `forge site provision` then `--demo-site` |
| Gemini 404 "model no longer available to new users" | Use `gemini-3.5-flash-lite` (set `GEMINI_MODEL`) |
| Supabase `Invalid API key` | Old supabase-py; use `supabase>=2.2x` (pinned) |
| `invocation token could not be verified` (`ImmatureSignatureError`) | Your machine's clock is behind Atlassian's. Both backends now allow 60 s of skew; otherwise sync the Windows clock |
| Jira UI shows "service is unavailable (HTTP 5xx)" | Backend down or wrong `remotes[].baseUrl` in the manifest. Check `fly status` / `fly logs --app <name>` |
| `DEPLOY_APPROVAL_REQUIRED ... MAJOR_VERSION_RULE` | Backend URLs or scopes changed. Re-run deploy with `--approve MAJOR_VERSION_RULE`, then `install --upgrade` |
| `Site is already at the latest version` right after `install --upgrade` | The deploy did not go through; fix the deploy first |
| `fly: command not found` right after installing | Open a new terminal, or `export PATH="$PATH:/c/Users/<you>/.fly/bin"` |
| `region singapore not found` | Fly region codes: use `sin` |
| `fly launch` asks to overwrite `.dockerignore` | Answer `N` (ours keeps resume PDFs and secrets out of the image) |

## 9. Still to do before submission

1. Redeploy the Forge app with the real URLs and run `forge install --upgrade -e development` (section 6).
2. End-to-end test in Jira with real services: connect a project, import a scope document, run a change analysis, check team skills,
   Rovo agent actions.
3. Not yet exercised against the real services: production-size prompts, the complete ArchLens analysis with Gemini.
4. Demo video, Devpost submission (deadline 23 Dec 2026, 01:30 IST), add teammates on Devpost.
5. Gemini free tier: rate limits apply and prompts may be used by Google; do not send confidential client documents.
6. Keep `services/adivirtus/backend/data/**/temp/` (resume PDFs) out of any public repo.
