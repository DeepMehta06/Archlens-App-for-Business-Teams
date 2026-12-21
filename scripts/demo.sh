#!/usr/bin/env bash
# Run the real backends locally for a demo video and expose them to Jira through ssh tunnels.
#   bash scripts/demo.sh up      write .demo/*.env from .env, start both backends
#   bash scripts/demo.sh tunnel  open the two tunnels and print their https URLs (keep this running)
#   bash scripts/demo.sh down    stop the backends
# Tunnels (cloudflared quick tunnels) get a NEW random URL every time they start, so
# open them once, put the URLs in forge-app/manifest.yml, deploy, and record without restarting them.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

write_env() {
  mkdir -p .demo
  python - "$root" <<'EOF'
import sys, os
root = sys.argv[1]
env = {}
for line in open(os.path.join(root, ".env"), encoding="utf-8"):
    line = line.strip()
    if line and not line.startswith("#") and "=" in line:
        k, v = line.split("=", 1)
        v = v.strip().strip('"').strip("'")
        if v and "<" not in v:          # last real value wins; placeholders are skipped
            env[k] = v
common = {"LLM_PROVIDER": "gemini", "GEMINI_API_KEY": env["GEMINI_API_KEY"], "FORGE_APP_ID": env["FORGE_APP_ID"],
          "GEMINI_MODEL": env.get("GEMINI_MODEL", "gemini-3.5-flash-lite"), "GEMINI_EMBED_MODEL": env.get("GEMINI_EMBED_MODEL", "gemini-embedding-001"),
          "FORGE_AUTH_MODE": "atlassian"}
archlens = {**common, "APP_ENV": "production", "FORGE_ENABLED": "true", "EXPOSE_LEGACY_API": "false", "ARCHLENS_DATA_DIR": "/data"}
adivirtus = {**common, "ADIVIRTUS_ENV": "production", "DJANGO_SECRET_KEY": env["DJANGO_SECRET_KEY"], "DJANGO_DEBUG": "false",
             "DJANGO_ALLOWED_HOSTS": "*", "DJANGO_SQLITE_PATH": "/data/db.sqlite3", "SUPABASE_URL": env["SUPABASE_URL"],
             "SUPABASE_SERVICE_KEY": env["SUPABASE_SERVICE_KEY"],
             "ADIVIRTUS_FORGE_SERVICE_USER_ID": env.get("ADIVIRTUS_FORGE_SERVICE_USER_ID", "00000000-0000-0000-0000-000000000000")}
for name, values in (("archlens", archlens), ("adivirtus", adivirtus)):
    with open(os.path.join(root, ".demo", name + ".env"), "w", encoding="utf-8", newline="\n") as f:
        f.write("".join(f"{k}={v}\n" for k, v in values.items()))
print("wrote .demo/archlens.env and .demo/adivirtus.env")
EOF
}

case "${1:-}" in
  up)
    docker compose -p archlens-local down >/dev/null 2>&1 || true   # the fixture-mode dev stack uses the same ports
    write_env
    docker compose -f docker-compose.demo.yml up -d --build --wait
    echo "archlens : $(curl -s -m 20 http://127.0.0.1:8001/forge/v1/health)"
    echo "adivirtus: HTTP $(curl -s -m 20 -o /dev/null -w '%{http_code}' http://127.0.0.1:8002/forge/v1/health) (401 = running, waiting for a Forge token)"
    ;;
  tunnel)
    # Cloudflare quick tunnels: no account, URL stays the same while the process runs.
    CF="${CLOUDFLARED:-/c/Program Files (x86)/cloudflared/cloudflared.exe}"
    command -v cloudflared >/dev/null 2>&1 && CF="cloudflared"
    [ -x "$CF" ] || [ "$CF" = "cloudflared" ] || { echo "Install it first: winget install Cloudflare.cloudflared" >&2; exit 1; }
    mkdir -p .demo
    : > .demo/cf-archlens.log; : > .demo/cf-adivirtus.log
    nohup "$CF" tunnel --no-autoupdate --url http://127.0.0.1:8001 > .demo/cf-archlens.log 2>&1 &
    nohup "$CF" tunnel --no-autoupdate --url http://127.0.0.1:8002 > .demo/cf-adivirtus.log 2>&1 &
    for i in $(seq 1 40); do
      a="$(grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' .demo/cf-archlens.log | head -1 || true)"
      b="$(grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' .demo/cf-adivirtus.log | head -1 || true)"
      [ -n "$a" ] && [ -n "$b" ] && break; sleep 1
    done
    echo "ARCHLENS_URL=$a   (put in forge-app/manifest.yml remotes: archlens)"
    echo "ADIVIRTUS_URL=$b   (remotes: adivirtus)"
    echo "A new name can take 1-3 minutes before it resolves. Then: forge deploy -e development --approve MAJOR_VERSION_RULE and forge install --upgrade."
    echo "Do NOT stop these tunnels while recording. Stop them with: bash scripts/demo.sh down"
    ;;
  down)
    docker compose -f docker-compose.demo.yml down
    taskkill //F //IM cloudflared.exe >/dev/null 2>&1 || pkill -f cloudflared 2>/dev/null || true
    ;;
  *) echo "usage: bash scripts/demo.sh up|tunnel|down" >&2; exit 2 ;;
esac
