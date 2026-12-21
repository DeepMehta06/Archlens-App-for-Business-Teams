# Setup and deployment

## Local (no credentials, nothing public)
Requirements: Docker Desktop, Node 22+.
```powershell
powershell -File scripts/dev.ps1        # keys, backends on 127.0.0.1:8001/8002, UI build, dev server
# open http://127.0.0.1:5180  (mock Jira project PAY, fixture model)
powershell -File scripts/dev.ps1 -Down  # stop the backends
```
Manual steps and the 15-step scripted run:
```powershell
cd forge-app; npm install; npm --prefix static/ui install
npm run build:ui; npx tsx dev/keys.ts
cd ..; docker compose up -d --build --wait
cd forge-app; npm run e2e
```
If port 8001 or 8002 is busy, change it in `docker-compose.yml` and set `ARCHLENS_URL` / `ADIVIRTUS_URL`.

## Deployment (owner credentials required; not done)
1. Host both backends over HTTPS, always on. Production values: `.env.example` (`APP_ENV=production`, `LLM_PROVIDER=openai`, `FORGE_AUTH_MODE=atlassian`, `EXPOSE_LEGACY_API=false`). The services refuse to start with unsafe settings. Verify the `ideal_skill_matrix` foreign keys first (PLAN.md section 9).
2. `npm i -g @forge/cli@latest`, `forge login`.
3. `forge register`, then put the app id in `forge-app/manifest.yml` and set `FORGE_APP_ID` on both backends.
4. Replace the two `remotes[].baseUrl` values (`*.invalid`) with the hosted URLs.
5. `npm --prefix forge-app/static/ui run build`, `forge lint`, `forge deploy`.
6. `forge site provision` (Rovo-enabled dev site), then `forge install --demo-site`.
7. Test as in TESTING_REPORT.md against real services, create the installation link, record the video, submit.

Before publishing the repo: resolve the AdiVirtus licence question and keep `services/adivirtus/backend/data/**/temp/` (resume PDFs) out of it.
