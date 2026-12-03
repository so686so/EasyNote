# Runs a scenario script against the release build with the user's real notes kept safe.
#   powershell -NoProfile -ExecutionPolicy Bypass -File tools\verify\run.ps1 tools\verify\<scenario>.ps1 [output folder]
# - refuses to run while LucidNote is open (never close the user's app from a script)
# - moves %APPDATA%\com.lucidnote.app\session to session.user-keep and restores it afterwards
param([Parameter(Mandatory)][string]$Scenario, [string]$ShotDir = (Join-Path $env:TEMP "lucidnote-verify"))
$root = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$exe = Join-Path $root "src-tauri\target\release\lucidnote.exe"
if (-not (Test-Path $exe)) { "release build not found: run 'npm run tauri build' first"; exit 1 }
if (Get-Process lucidnote -ErrorAction SilentlyContinue) { "LucidNote is running - close it first"; exit 1 }
$base = Join-Path $env:APPDATA "com.lucidnote.app"; $s = "$base\session"; $keep = "$base\session.user-keep"
if (Test-Path $keep) { "$keep already exists - a previous run did not finish. Check it by hand before running again."; exit 1 }
New-Item -ItemType Directory -Force $ShotDir | Out-Null
$before = (Get-ChildItem $s -ErrorAction SilentlyContinue).Count
if (Test-Path $s) { Move-Item $s $keep }
try {
  powershell -NoProfile -ExecutionPolicy Bypass -File $Scenario -Exe $exe -ShotDir $ShotDir
} finally {
  Get-Process lucidnote -ErrorAction SilentlyContinue | Stop-Process -Force
  if (Test-Path $s) { Remove-Item $s -Recurse -Force }
  if (Test-Path $keep) { Move-Item $keep $s }
  "notes folder restored: $((Get-ChildItem $s -ErrorAction SilentlyContinue).Count) files (before: $before)"
  "output: $ShotDir"
}