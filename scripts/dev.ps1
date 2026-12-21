<#
Single command local environment: signing keys -> Docker backends -> UI build -> local dev server.
Everything runs on 127.0.0.1 with mock Jira and fixture models. Nothing is deployed or public.
  powershell -File scripts/dev.ps1            start and serve http://127.0.0.1:5180
  powershell -File scripts/dev.ps1 -Down      stop the Docker backends
#>
param([switch]$Down, [switch]$SkipBuild)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

if ($Down) { docker compose down; exit 0 }

docker info *> $null
if ($LASTEXITCODE -ne 0) { throw 'Docker is not running. Start Docker Desktop and try again.' }

Push-Location forge-app
if (-not (Test-Path node_modules)) { npm install }
npx tsx dev/keys.ts
if (-not $SkipBuild) {
  if (-not (Test-Path static/ui/node_modules)) { npm --prefix static/ui install }
  npm run build:ui
}
Pop-Location

docker compose up -d --build --wait
if ($LASTEXITCODE -ne 0) { throw 'Backends failed to become healthy. Run: docker compose logs' }

Push-Location forge-app
Write-Host 'Open http://127.0.0.1:5180' -ForegroundColor Green
npm run dev
Pop-Location
