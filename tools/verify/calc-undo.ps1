# Scenario (SPEC-006 AC-2): one Ctrl+Z takes the result of a calculation away.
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

"--- SPEC-006 AC-2: one Ctrl+Z takes the result away ---"
Send-Keys "^4" 600; Send-Keys "x " 300
Palette; Send-Keys "{(}2{+}3{)}*4" 500; Send-Keys "{ENTER}" 600
Expect "006 AC-2 the result went in" (Saved 4) "x 20"
Send-Keys "^z" 500
Expect "006 AC-2 one Ctrl+Z takes it away" (Saved 4) "x "

Close-App; Hide-Backdrop
