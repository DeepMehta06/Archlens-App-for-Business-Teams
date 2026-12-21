#!/usr/bin/env bash
# Run the Forge CLI with FORGE_EMAIL / FORGE_API_TOKEN taken from the repo's git-ignored .env
# (`forge login` cannot store credentials on this setup). Only those two variables are read.
#   bash scripts/forge.sh whoami
#   cd forge-app && bash ../scripts/forge.sh deploy -e development
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
for name in FORGE_EMAIL FORGE_API_TOKEN; do
  value="$(grep -E "^${name}=" "$root/.env" 2>/dev/null | tail -n 1 | sed -E "s/^${name}=//; s/^[\"']//; s/[\"']\$//" || true)"
  if [ -z "$value" ]; then
    echo "Add ${name}=... to $root/.env first (the file is git-ignored)." >&2
    exit 1
  fi
  export "$name=$value"
done
exec forge "$@"
