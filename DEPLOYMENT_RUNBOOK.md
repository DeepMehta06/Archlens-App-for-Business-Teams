# Deployment runbook

Production is one Azure VM running the combined backend image behind Caddy, plus the Forge app in the `production` environment. **Never commit or paste secrets.**

| Item | Value |
|---|---|
| Server | `archlens-dm2026.indiasouthcentral.cloudapp.azure.com` (Azure, `Standard_B1ms`, Ubuntu 22.04, resource group `archlens`) |
| SSH | `ssh -i $HOME\.ssh\archlens_azure azureuser@archlens-dm2026.indiasouthcentral.cloudapp.azure.com` |
| Image | `ghcr.io/deepmehta06/archlens:latest` (private) |
| On the server | `~/archlens/`: `docker-compose.yml`, `Caddyfile`, `site/`, `app.env` |

## Backend: ship a change

```powershell
docker build -t ghcr.io/deepmehta06/archlens:latest services
```

```powershell
docker push ghcr.io/deepmehta06/archlens:latest
```

```powershell
ssh -i $HOME\.ssh\archlens_azure azureuser@archlens-dm2026.indiasouthcentral.cloudapp.azure.com "cd archlens && sudo docker compose pull && sudo docker compose up -d"
```

The server needs `sudo docker login ghcr.io` once, with a token that has only `read:packages`.

## Server config or privacy page

Run from `deploy/vm`:

```powershell
scp -i $HOME\.ssh\archlens_azure -r site Caddyfile docker-compose.yml azureuser@archlens-dm2026.indiasouthcentral.cloudapp.azure.com:archlens/
```

```powershell
ssh -i $HOME\.ssh\archlens_azure azureuser@archlens-dm2026.indiasouthcentral.cloudapp.azure.com "cd archlens && sudo docker compose up -d --force-recreate caddy"
```

## `app.env`

Lives only on the server, mode `600`. Names needed:

`APP_ENV=production`, `SKILLS_ENV=production`, `FORGE_AUTH_MODE=atlassian`, `FORGE_ENABLED=true`, `EXPOSE_LEGACY_API`, `FORGE_APP_ID`, `LLM_PROVIDER=gemini`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_EMBED_MODEL`, `ARCHLENS_DATA_DIR=/data`, `DJANGO_SQLITE_PATH=/data/db.sqlite3`, `DJANGO_SECRET_KEY`, `DJANGO_DEBUG=false`, `DJANGO_ALLOWED_HOSTS=<server domain>,localhost`, `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `SKILLS_FORGE_SERVICE_USER_ID`.

## Forge app

Node 24.22.1 or later. `scripts/forge.sh` reads the Forge login from `.env`.

```bash
cd forge-app
npm run build:ui
bash ../scripts/forge.sh lint
bash ../scripts/forge.sh deploy -e production --non-interactive
```

A change to remotes or scopes is a major version: add `--approve MAJOR_VERSION_RULE`, and each site admin has to approve the update. Use `-e development` to try a change on your own site first. Do not run `forge register`; the app id is already in the manifest.

## Checks

```bash
curl -i https://archlens-dm2026.indiasouthcentral.cloudapp.azure.com/forge/v1/health   # 401 without a Forge token
```

```powershell
ssh -i $HOME\.ssh\archlens_azure azureuser@archlens-dm2026.indiasouthcentral.cloudapp.azure.com "cd archlens && sudo docker compose ps && sudo docker compose logs --since 10m app | tail -50"
```

The `lsa_result` and `lsa_assessment` errors at start-up come from a background task whose tables are not in this Supabase project. The Forge features do not use it.

## Cost and data

- The VM is paid from Azure for Students credit. To stop all charges after judging, delete the `archlens` resource group. This also deletes the data.
- Data lives in the `archlens_data` Docker volume. To remove one site's data on request, delete its rows by installation id in both databases.
