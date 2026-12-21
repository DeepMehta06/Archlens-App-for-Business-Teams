#!/usr/bin/env bash
# Push the secrets a backend needs from the repo's .env to its Fly app. Values are never printed.
#   bash scripts/fly-secrets.sh archlens  <fly-app-name>
#   bash scripts/fly-secrets.sh adivirtus <fly-app-name>
#   add --dry-run to only list the variable names that would be set
set -euo pipefail
service="${1:?service: archlens or adivirtus}"
app="${2:?fly app name}"
dry="${3:-}"
root="$(cd "$(dirname "$0")/.." && pwd)"

case "$service" in
  archlens)  names="GEMINI_API_KEY FORGE_APP_ID" ;;
  adivirtus) names="GEMINI_API_KEY FORGE_APP_ID SUPABASE_URL SUPABASE_SERVICE_KEY DJANGO_SECRET_KEY ADIVIRTUS_FORGE_SERVICE_USER_ID" ;;
  *) echo "service must be archlens or adivirtus" >&2; exit 2 ;;
esac

args=()
for name in $names; do
  # .env has one section per backend, so a name can appear twice: use the last real value
  # (a placeholder like <id from forge register> is skipped).
  value="$(grep -E "^${name}=" "$root/.env" | sed -E "s/^${name}=//; s/^[\"']//; s/[\"']\$//" | grep -v '^$' | grep -v '<' | tail -n 1 || true)"
  if [ -z "$value" ]; then
    if [ "$name" = "ADIVIRTUS_FORGE_SERVICE_USER_ID" ]; then value="00000000-0000-0000-0000-000000000000"
    else echo "missing in .env: $name" >&2; exit 1; fi
  fi
  args+=("${name}=${value}")
  echo "will set: $name"
done

if [ "$dry" = "--dry-run" ]; then exit 0; fi
fly secrets set --app "$app" "${args[@]}"
