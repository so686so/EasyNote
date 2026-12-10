# Runs scenario scripts against the release build with the user's real notes kept safe.
#   powershell -NoProfile -ExecutionPolicy Bypass -File tools\verify\run.ps1 tools\verify\<scenario>.ps1 [output folder]
#   several in a row: tools\verify\a.ps1,tools\verify\b.ps1 (one argument, commas between)
#   by group or by spec (SPEC-064): run.ps1 -Group 편집   or   run.ps1 -Spec 038   (names and numbers are in scenarios.json)
# - refuses to run while EasyNote is open (never close the user's app from a script)
# - moves %APPDATA%\com.easynote.app\session to session.user-keep and restores it after each scenario
# - SPEC-059: shows the progress board (board.ps1) at the top right while it runs; -NoBoard leaves it out.
#   What the board says about each scenario is in scenarios.json; the time each one took last is
#   kept in .timings.json (not in git) and is the next estimate.
#   The board has a pause button (SPEC-059 3.5): pressed with the real mouse it stops the scenario that is
#   running; this script puts the notes back and waits, and starts that scenario again from its
#   beginning when the button is pressed again (the help pictures: after the last one taken).
# - SPEC-064: writes what every check said to results\<scenario>.json (in git: docs/VERIFICATION.md is made from it).
param([string]$Scenario, [string]$Group, [string]$Spec, [string]$ShotDir = (Join-Path $env:TEMP "easynote-verify"), [switch]$NoBoard)
$root = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$exe = Join-Path $root "src-tauri\target\release\easynote.exe"
if (-not (Test-Path $exe)) { "release build not found: run 'npm run tauri build' first"; exit 1 }
if (Get-Process easynote -ErrorAction SilentlyContinue) { "EasyNote is running - close it first"; exit 1 }
$base = Join-Path $env:APPDATA "com.easynote.app"; $s = "$base\session"; $keep = "$base\session.user-keep"
if (Test-Path $keep) { "$keep already exists - a previous run did not finish. Check it by hand before running again."; exit 1 }
$metaFile = Join-Path $PSScriptRoot "scenarios.json"
$meta = if (Test-Path $metaFile) { Get-Content $metaFile -Raw -Encoding UTF8 | ConvertFrom-Json } else { $null }
$entries = @(if ($meta) { $meta.PSObject.Properties | Where-Object { $_.Name -ne "_" } })
if ($Group -or $Spec) {
  # Scenarios that only make pictures (no specs) are never picked this way.
  $picked = @($entries | Where-Object { ($Group -and $_.Value.group -eq $Group) -or ($Spec -and @($_.Value.specs) -contains $Spec) } | ForEach-Object { Join-Path $PSScriptRoot "$($_.Name).ps1" })
  if (-not $picked.Count) {
    if ($Group) { "no scenario in group '$Group'. groups: $((@($entries | ForEach-Object { $_.Value.group } | Where-Object { $_ } | Sort-Object -Unique)) -join ', ')" }
    else { "no scenario for spec '$Spec'. specs: $((@($entries | ForEach-Object { $_.Value.specs } | Where-Object { $_ } | Sort-Object -Unique)) -join ', ')" }
    exit 1
  }
  $Scenario = $picked -join ","
}
if (-not $Scenario) { "give a scenario file, -Group <name> or -Spec <number>"; exit 1 }
$list = @($Scenario -split "," | ForEach-Object { $_.Trim() } | Where-Object { $_ })
foreach ($one in $list) { if (-not (Test-Path $one)) { "scenario not found: $one"; exit 1 } }
New-Item -ItemType Directory -Force $ShotDir | Out-Null
# SPEC-061: the app looks for a new version some seconds after it starts. Scenarios must not
# depend on the network or on what is released: the look reads this file instead, which is
# not there, so nothing is found and nothing is said. A scenario about updates sets its own.
if (-not $env:EASYNOTE_UPDATE_FILE) { $env:EASYNOTE_UPDATE_FILE = Join-Path $ShotDir "no-update.json" }

# --- the progress board (SPEC-059) ---
$timingFile = Join-Path $PSScriptRoot ".timings.json"
$timings = @{}
if (Test-Path $timingFile) { (Get-Content $timingFile -Raw -Encoding UTF8 | ConvertFrom-Json).PSObject.Properties | ForEach-Object { $timings[$_.Name] = [int]$_.Value } }
$stateFile = Join-Path $env:TEMP "easynote-verify-board-$PID.txt"
$pauseFile = "$stateFile.pause"   # there while the pause button of the board is down
$board = [ordered]@{ index = 0; total = $list.Count; suiteStarted = 0; pass = 0; fail = 0; prevResult = "" }
function Now-Ms { [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() }
function Save-Board {
  if ($NoBoard) { return }
  $text = ($board.GetEnumerator() | ForEach-Object { "{0}={1}" -f $_.Key, ("$($_.Value)" -replace "[\r\n]+", " ") }) -join "`n"
  for ($i = 0; $i -lt 5; $i++) { try { [IO.File]::WriteAllText($stateFile, $text, (New-Object Text.UTF8Encoding $false)); return } catch { Start-Sleep -Milliseconds 20 } }
}
# --- what every check said (SPEC-064 3.4). No PC name and no paths: the repository is public. ---
$resultDir = Join-Path $PSScriptRoot "results"
$version = try { (Get-Content (Join-Path $root "package.json") -Raw -Encoding UTF8 | ConvertFrom-Json).version } catch { "?" }
$scale = try { [int][Math]::Round((Get-ItemProperty "HKCU:\Control Panel\Desktop\WindowMetrics").AppliedDPI / 96 * 100) } catch { 0 }
function Json-Text($t) {
  $b = New-Object Text.StringBuilder
  foreach ($c in "$t".ToCharArray()) {
    if ($c -eq '"') { [void]$b.Append('\"') } elseif ($c -eq '\') { [void]$b.Append('\\') }
    elseif ([int]$c -lt 32) { [void]$b.Append(' ') } else { [void]$b.Append($c) }
  }
  '"' + $b.ToString() + '"'
}
function Last-Result($id) {
  $f = Join-Path $resultDir "$id.json"
  if (-not (Test-Path $f)) { return "" }
  try {
    $r = Get-Content $f -Raw -Encoding UTF8 | ConvertFrom-Json
    $said = if ($r.fail -gt 0) { "실패 $($r.fail)건, 통과 $($r.pass)건" } else { "$($r.pass)건 모두 통과" }
    "확인 $($r.pass + $r.fail)건 · 지난 실행 $($r.date) ($($r.version)): $said"
  } catch { "" }
}
function Save-Result($id, $checks, $pass, $fail, $took) {
  # Nothing to keep for a run without checks (pictures, measurements) or for a part of the help pictures.
  if (-not $checks.Count) { return }
  New-Item -ItemType Directory -Force $resultDir | Out-Null
  $lines = @($checks | ForEach-Object { "    { `"ok`": $(if ($_.ok) { 'true' } else { 'false' }), `"label`": $(Json-Text $_.label) }" })
  $text = "{`n  `"scenario`": $(Json-Text $id),`n  `"version`": $(Json-Text $version),`n  `"date`": `"$(Get-Date -Format 'yyyy-MM-dd')`",`n  `"scale`": $scale,`n  `"seconds`": $([int][Math]::Round($took / 1000)),`n  `"pass`": $pass,`n  `"fail`": $fail,`n  `"checks`": [`n$($lines -join ",`n")`n  ]`n}`n"
  [IO.File]::WriteAllText((Join-Path $resultDir "$id.json"), $text, (New-Object Text.UTF8Encoding $false))
}
function Clock($ms) { $sec = [int][Math]::Floor($ms / 1000); "{0}:{1:00}" -f [Math]::Floor($sec / 60), ($sec % 60) }
$board.suiteStarted = Now-Ms
Save-Board
if (-not $NoBoard) {
  $boardProcess = Start-Process powershell -WindowStyle Hidden -PassThru -ArgumentList @("-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "`"$(Join-Path $PSScriptRoot "board.ps1")`"", "-State", "`"$stateFile`"", "-Owner", $PID) | Out-Null
}

# SPEC-059 3.5: waits while the pause button is down. The notes are back in place by now, so the
# user can use the PC (and EasyNote); going on needs EasyNote closed again.
function Wait-Resume($where, $said) {
  if (-not (Test-Path $pauseFile)) { return }
  $at = Now-Ms
  $board.paused = 1; $board.blocked = 0; $board.resume = $where; Save-Board
  "=== paused: $said"
  while ($true) {
    # The board gone (closed by hand): nothing can press the button again.
    if ($boardProcess -and $boardProcess.HasExited) { Remove-Item $pauseFile -Force -ErrorAction SilentlyContinue }
    if (-not (Test-Path $pauseFile)) {
      if (-not (Get-Process easynote -ErrorAction SilentlyContinue)) { break }
      if (-not $board.blocked) { $board.blocked = 1; Save-Board; "=== waiting: EasyNote is open - close it to go on" }
    } elseif ($board.blocked) { $board.blocked = 0; Save-Board }
    Start-Sleep -Milliseconds 300
  }
  $board.paused = 0; $board.blocked = 0; $board.resume = ""; Save-Board
  "=== resumed after $(Clock ((Now-Ms) - $at))"
  Start-Sleep -Milliseconds 1500   # time to take the hand off the mouse
}
$shotsDone = New-Object Collections.ArrayList   # help pictures taken before a pause
$totalPass = 0; $totalFail = 0; $failed = New-Object Collections.ArrayList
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
    $board.last = Last-Result $id
    $board.pass = $totalPass; $board.fail = $totalFail
    Save-Board
    $where = "재개 지점: [$($n + 1) / $($list.Count)] $id" + $(if ($shotsDone.Count) { " (찍은 그림 $($shotsDone.Count)장 다음부터)" } else { " (처음부터 다시)" })
    Wait-Resume $where "re-entry at [$($n + 1) / $($list.Count)] $id, $(if ($shotsDone.Count) { "after the $($shotsDone.Count) pictures taken" } else { "from its start" })"
    $env:HELP_SHOTS_DONE = $shotsDone -join ","
    $board.estimate = if ($timings.ContainsKey($id)) { $timings[$id] } elseif ($m) { $m.estimate } else { 0 }
    $board.started = Now-Ms
    Save-Board
    if ($list.Count -gt 1) { "=== [$($n + 1) / $($list.Count)] $id" }

    if (Get-Process easynote -ErrorAction SilentlyContinue) { "EasyNote is running - close it first"; break }
    $before = (Get-ChildItem $s -ErrorAction SilentlyContinue).Count
    if (Test-Path $s) { Move-Item $s $keep }
    $pass = 0; $fail = 0; $checks = New-Object Collections.ArrayList
    try {
      powershell -NoProfile -ExecutionPolicy Bypass -File $one -Exe $exe -ShotDir $ShotDir | ForEach-Object {
        $_
        if ($_ -match "^PASS (.*)$") { $pass++; [void]$checks.Add(@{ ok = $true; label = $Matches[1] }); $board.pass = $totalPass + $pass; Save-Board }
        elseif ($_ -match "^([\w.\-]+): css \d+x\d+, file ") { [void]$shotsDone.Add($Matches[1]) }
        elseif ($_ -match "^FAIL (.*)$") { $fail++; [void]$checks.Add(@{ ok = $false; label = $Matches[1] }); [void]$failed.Add("$id | $($Matches[1])"); $board.fail = $totalFail + $fail; Save-Board }
      }
      $code = $LASTEXITCODE
    } finally {
      Get-Process easynote -ErrorAction SilentlyContinue | Stop-Process -Force
      if (Test-Path $s) { Remove-Item $s -Recurse -Force }
      if (Test-Path $keep) { Move-Item $keep $s }
      "notes folder restored: $((Get-ChildItem $s -ErrorAction SilentlyContinue).Count) files (before: $before)"
    }
    # SPEC-059 3.5: cut by the pause button. Nothing of this run is kept: the same scenario is
    # run again from its start (the wait is at the top of the loop).
    if ((Test-Path $pauseFile) -and ((Get-Content $pauseFile -Raw -ErrorAction SilentlyContinue) -match "1")) {
      "=== interrupted by the pause button: $id ($pass PASS, $fail FAIL so far are dropped)"
      foreach ($f in @($failed | Where-Object { $_ -like "$id | *" })) { $failed.Remove($f) }
      try { [IO.File]::WriteAllText($pauseFile, "0") } catch { }
      $resumed = $true; $n--; continue
    }
    $took = (Now-Ms) - $board.started
    $totalPass += $pass; $totalFail += $fail
    try { Save-Result $id $checks $pass $fail $took } catch { "result file not written: $_" }
    # A run of a few help pictures says nothing about the time of all of them.
    # Nor does a run that went on after a pause.
    if (-not (($id -eq "help-shots" -and $env:HELP_SHOTS) -or ($shotsDone.Count -and $resumed))) { $timings[$id] = [int][Math]::Round($took / 1000) }
    $shotsDone.Clear(); $resumed = $false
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
  if ($failed.Count) {
    # Failed checks by spec and AC (the label starts with them), then the scenario.
    "--- failed checks"
    $failed | Sort-Object { ($_ -split " \| ", 2)[1] } | ForEach-Object { $two = $_ -split " \| ", 2; "  $($two[1])   [$($two[0])]" }
  }
  "output: $ShotDir"
  # The board shows the totals for ten more seconds, then closes and deletes the state file.
}
