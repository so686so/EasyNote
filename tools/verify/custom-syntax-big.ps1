# Scenario (SPEC-037 AC-13): typing in a 1 MB document, Markdown Syntax against Custom Syntax.
# Rough timing: SendWait returns once the keys were handled. The typed text is read back with Ctrl+S.
# Start through run.ps1. Takes the mouse and the keyboard for about one minute.
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")
$utf8 = New-Object Text.UTF8Encoding($false)

# About 1 MB with every kind of rule: separators, prefixes, checkboxes, pairs, hex, numbers,
# a block with a title, and a table, repeated.
$fence = '```'
$unit = @(
  "=====", "@ 김 대리 (메모) 값 42", "-> 다음 단계 [확인] #ff8800", "[x] 끝냄 일 3.5", "글 ""인용"" 'a' {b} <c>",
  "~~~~~~~~~~", "! 주의 2026-12-09", "1. 첫째 할 일", $fence, "제목", "---", "본문 글자 12", $fence,
  "| 이름 | 값 |", "|---|---|", "| a | 1 |", "", "plain line with words and 7 numbers", ""
) -join "`n"
$parts = New-Object Collections.Generic.List[string]; $len = 0
while ($len -lt 1048576) { $parts.Add($unit); $len += $utf8.GetByteCount($unit) + 1 }
$big = $parts -join "`n"
Seed-Tab 1 $big
"document: $([math]::Round($utf8.GetByteCount($big) / 1MB, 2)) MB, $($big.Split("`n").Count) lines"
[IO.File]::WriteAllText((Join-Path $dir "session.json"), '{"version":1,"settings":{"glass":false}}', $utf8)

function Away { [void][W]::SetCursorPos(1300, 950); Start-Sleep -Milliseconds 300 }
function Click-Body {
  $h = $script:p.MainWindowHandle
  $o = New-Object W+POINT; [void][W]::ClientToScreen($h, [ref]$o); $s = [W]::GetDpiForWindow($h) / 96.0
  [void][W]::SetCursorPos([int]($o.X + 300 * $s), [int]($o.Y + 87 * $s)); Start-Sleep -Milliseconds 200
  [W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 60; [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 500
}
$keys = "abcdefghij klmnopqrst uvwxyz 0123456789"
function Type-Time { $sw = [Diagnostics.Stopwatch]::StartNew(); Send-Keys $keys 0; $sw.ElapsedMilliseconds }
# Top, middle (Ctrl+End then half way back with PageUp), end. Each typed text is undone after.
function Measure-Typing($label) {
  Send-Keys "^{HOME}" 800; Send-Keys "{END}" 200
  "$label top: $(Type-Time) ms, again: $(Type-Time) ms"; Send-Keys "^z" 600
  Send-Keys "^{END}" 2500; for ($i = 0; $i -lt 40; $i++) { Send-Keys "{PGUP}" 40 }; Start-Sleep -Milliseconds 1500; Send-Keys "{END}" 200
  "$label middle: $(Type-Time) ms, again: $(Type-Time) ms"
  Start-Sleep -Milliseconds 800; Away; Full-Shot "big-$label-middle.png"; Send-Keys "^z" 600
  Send-Keys "^{END}" 2500
  "$label end: $(Type-Time) ms, again: $(Type-Time) ms"
  Start-Sleep -Milliseconds 800; Away; Full-Shot "big-$label-end.png"
}

Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }
Click-Body

"--- Markdown Syntax ---"
Measure-Typing "markdown"
Send-Keys "^z" 600
"--- Custom Syntax ---"
Send-Keys "%'" 1500
Measure-Typing "custom"
Send-Keys "^s" 1500
$saved = [IO.File]::ReadAllText((Join-Path $dir "tab-1.md"))
Check "037 AC-13 typing reached the end of the 1 MB text" ($saved.TrimEnd().EndsWith($keys + $keys))
$mode = if ([IO.File]::ReadAllText((Join-Path $dir "session.json")) -match '"highlightMode"\s*:\s*"(\w+)"') { $Matches[1] } else { "<none>" }
Check "037 AC-13 measured in Custom Syntax: $mode" ($mode -eq "custom")

Close-App; Hide-Backdrop
