param(
  [string]$ExeDir = "O:\runtime\EXE",
  [switch]$DryRun,
  [switch]$All,
  [switch]$ActiveOnly,
  [switch]$NoMdb
)

$ErrorActionPreference = "Stop"
$repoRoot = Split-Path -Parent $PSScriptRoot

# 若環境變數或 .env.sync 有設 HTTPS_PROXY，啟用 Node 原生環境變數 Proxy
$env:NODE_USE_ENV_PROXY = "1"

$argsList = @((Join-Path $PSScriptRoot "sync-his.mjs"), "--dir", $ExeDir)
if ($DryRun) { $argsList += "--dry-run" }
if ($All) { $argsList += "--all" }
if ($ActiveOnly) { $argsList += "--active-only" }
if ($NoMdb) { $argsList += "--no-mdb" }

Push-Location $repoRoot
try {
  Write-Host "=== HMSS 院內藥典快速同步（唯讀 O:\runtime\EXE）===" -ForegroundColor Cyan
  & node @argsList
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
} finally {
  Pop-Location
}
