# Runs scenario scripts against the release build with the user's real notes kept safe.
#   powershell -NoProfile -ExecutionPolicy Bypass -File tools\verify\run.ps1 tools\verify\<scenario>.ps1 [output folder]
#   several in a row: tools\verify\a.ps1,tools\verify\b.ps1 (one argument, commas between)
# - refuses to run while EasyNote is open (never close the user's app from a script)
# - moves %APPDATA%\com.easynote.app\session to session.user-keep and restores it after each scenario
# - SPEC-059: shows the progress board (board.ps1) at the top right while it runs; -NoBoard leaves it out.
#   What the board says about each scenario is in scenarios.json; the time each one took last is
#   kept in .timings.json (not in git) and is the next estimate.
param([Parameter(Mandatory)][string]$Scenario, [string]$ShotDir = (Join-Path $env:TEMP "easynote-verify"), [switch]$NoBoard)
$root = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$exe = Join-Path $root "src-tauri\target\release\easynote.exe"
if (-not (Test-Path $exe)) { "release build not found: run 'npm run tauri build' first"; exit 1 }
if (Get-Process easynote -ErrorAction SilentlyContinue) { "EasyNote is running - close it first"; exit 1 }
$base = Join-Path $env:APPDATA "com.easynote.app"; $s = "$base\session"; $keep = "$base\session.user-keep"
if (Test-Path $keep) { "$keep already exists - a previous run did not finish. Check it by hand before running again."; exit 1 }
$list = @($Scenario -split "," | ForEach-Object { $_.Trim() } | Where-Object { $_ })
foreach ($one in $list) { if (-not (Test-Path $one)) { "scenario not found: $one"; exit 1 } }
New-Item -ItemType Directory -Force $ShotDir | Out-Null
# SPEC-061: the app looks for a new version some seconds after it starts. Scenarios must not
# depend on the network or on what is released: the look reads this file instead, which is
# not there, so nothing is found and nothing is said. A scenario about updates sets its own.
if (-not $env:EASYNOTE_UPDATE_FILE) { $env:EASYNOTE_UPDATE_FILE = Join-Path $ShotDir "no-update.json" }

# --- the progress board (SPEC-059) ---
$metaFile = Join-Path $PSScriptRoot "scenarios.json"; $timingFile = Join-Path $PSScriptRoot ".timings.json"
$meta = if (Test-Path $metaFile) { Get-Content $metaFile -Raw -Encoding UTF8 | ConvertFrom-Json } else { $null }
$timings = @{}
if (Test-Path $timingFile) { (Get-Content $timingFile -Raw -Encoding UTF8 | ConvertFrom-Json).PSObject.Properties | ForEach-Object { $timings[$_.Name] = [int]$_.Value } }
$stateFile = Join-Path $env:TEMP "easynote-verify-board-$PID.txt"
$board = [ordered]@{ index = 0; total = $list.Count; suiteStarted = 0; pass = 0; fail = 0; prevResult = "" }
function Now-Ms { [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() }
function Save-Board {
  if ($NoBoard) { return }
  $text = ($board.GetEnumerator() | ForEach-Object { "{0}={1}" -f $_.Key, ("$($_.Value)" -replace "[\r\n]+", " ") }) -join "`n"
  for ($i = 0; $i -lt 5; $i++) { try { [IO.File]::WriteAllText($stateFile, $text, (New-Object Text.UTF8Encoding $false)); return } catch { Start-Sleep -Milliseconds 20 } }
}
function Clock($ms) { $sec = [int][Math]::Floor($ms / 1000); "{0}:{1:00}" -f [Math]::Floor($sec / 60), ($sec % 60) }
$board.suiteStarted = Now-Ms
Save-Board
if (-not $NoBoard) {
  Start-Process powershell -WindowStyle Hidden -ArgumentList @("-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "`"$(Join-Path $PSScriptRoot "board.ps1")`"", "-State", "`"$stateFile`"", "-Owner", $PID) | Out-Null
}

$totalPass = 0; $totalFail = 0
try {
  for ($n = 0; $n -lt $list.Count; $n++) {
    $one = $list[$n]; $id = [IO.Path]::GetFileNameWithoutExtension($one)
    $m = if ($meta) { $meta.$id } else { $null }
    $board.index = $n + 1
    $board.title = if ($m) { "$($m.title) ($id)" } else { $id }
    $board.summary = if ($m) { $m.summary } else { ((Get-Content $one -TotalCount 1 -Encoding UTF8) -replace "^\W*#\s*", "") }
    $board.criteria = if ($m) { $m.criteria } else { "확인 항목이 모두 PASS면 통과" }
    $board.keyboard = if ($m -and -not $m.keyboard) { 0 } else { 1 }
    $board.mouse = if ($m -and -not $m.mouse) { 0 } else { 1 }
    $board.estimate = if ($timings.ContainsKey($id)) { $timings[$id] } elseif ($m) { $m.estimate } else { 0 }
    $board.started = Now-Ms
    Save-Board
    if ($list.Count -gt 1) { "=== [$($n + 1) / $($list.Count)] $id" }

    if (Get-Process easynote -ErrorAction SilentlyContinue) { "EasyNote is running - close it first"; break }
    $before = (Get-ChildItem $s -ErrorAction SilentlyContinue).Count
    if (Test-Path $s) { Move-Item $s $keep }
    $pass = 0; $fail = 0
    try {
      powershell -NoProfile -ExecutionPolicy Bypass -File $one -Exe $exe -ShotDir $ShotDir | ForEach-Object {
        $_
        if ($_ -match "^PASS ") { $pass++; $board.pass = $totalPass + $pass; Save-Board }
        elseif ($_ -match "^FAIL ") { $fail++; $board.fail = $totalFail + $fail; Save-Board }
      }
      $code = $LASTEXITCODE
    } finally {
      Get-Process easynote -ErrorAction SilentlyContinue | Stop-Process -Force
      if (Test-Path $s) { Remove-Item $s -Recurse -Force }
      if (Test-Path $keep) { Move-Item $keep $s }
      "notes folder restored: $((Get-ChildItem $s -ErrorAction SilentlyContinue).Count) files (before: $before)"
    }
    $took = (Now-Ms) - $board.started
    $totalPass += $pass; $totalFail += $fail
    # A run of a few help pictures says nothing about the time of all of them.
    if (-not ($id -eq "help-shots" -and $env:HELP_SHOTS)) { $timings[$id] = [int][Math]::Round($took / 1000) }
    $board.prevTitle = $board.title
    if ($fail -gt 0) { $board.prevResult = "bad"; $board.prevText = "실패 $fail건 · 통과 $pass건 · $(Clock $took)" }
    elseif ($pass -gt 0) { $board.prevResult = "ok"; $board.prevText = "$pass / $pass 통과 · $(Clock $took)" }
    elseif ($code) { $board.prevResult = "bad"; $board.prevText = "확인 없이 끝남 (종료 코드 $code) · $(Clock $took)" }
    else { $board.prevResult = "none"; $board.prevText = "확인 항목 없음 · $(Clock $took)" }
    Save-Board
  }
} finally {
  try { $timings | ConvertTo-Json | Set-Content $timingFile -Encoding UTF8 } catch { }
  $board.ended = Now-Ms; $board.finished = 1; Save-Board
  if ($list.Count -gt 1) { "=== total: $totalPass PASS, $totalFail FAIL, $(Clock ($board.ended - $board.suiteStarted))" }
  "output: $ShotDir"
  # The board shows the totals for ten more seconds, then closes and deletes the state file.
}
