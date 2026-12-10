# Scenario (SPEC-008 AC-20): a | typed in the header adds a column, one Ctrl+Z takes it away.
# Results are read back from the saved tab text (Ctrl+S) and from session.json.
# Start through run.ps1. Takes the mouse and the keyboard for about half a minute.
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")
$LF = [string][char]10
$plain = New-Object Text.UTF8Encoding($false)
function Lines { $args -join $LF }
function Away { [void][W]::SetCursorPos(1300, 950); Start-Sleep -Milliseconds 300 }
function Saved($n) { Send-Keys "^s" 500; Tab $n }
function Expect($label, $actual, $expected) {
  $ok = $actual -ceq $expected
  Check $label $ok
  if (-not $ok) { "  got: $actual"; "  expected: $expected" }
}
function Palette { Send-Keys "^/" 600 }
function Session { Start-Sleep -Milliseconds 1600; [IO.File]::ReadAllText((Join-Path $dir "session.json")) | ConvertFrom-Json }
function Link-Path($n) { $l = ((Session).tabs | Where-Object { $_.id -eq $n }).link; if ($l) { $l.path } else { "" } }
function System-Palette { Send-Keys "^+p" 600 }
function Run-Command($name) { System-Palette; Send-Keys $name 500; Send-Keys "{ENTER}" 700 }

Seed-Tab 1 ""
Seed-Tab 2 "[a](b)"
Seed-Tab 3 (Lines "| a | b |" "| --- | --- |" "| c | d |")
Seed-Tab 4 ""

Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }
Away

"--- SPEC-008 AC-20: one Ctrl+Z takes the | and its column away ---"
Send-Keys "^3" 600; Send-Keys "^{HOME}" 300; Send-Keys "{END}" 300; Send-Keys "{LEFT}" 200; Send-Keys "|" 500
$t = Saved 3
Check "008 AC-20 | in the header added a column" ((($t -split $LF)[1] -split '\|').Count -eq 5)
Send-Keys "^z" 500
Expect "008 AC-20 one Ctrl+Z: back to the table as it was" (Saved 3) (Lines "| a | b |" "| --- | --- |" "| c | d |")

Close-App; Hide-Backdrop
