# Scenario (SPEC-041): the "정보" and "변경 기록" windows behind > about and > show patch log.
# The text is read back from the saved tab (Ctrl+S), the state from session.json, what was
# copied from the clipboard; the windows themselves are captured.
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")

function Away { [void][W]::SetCursorPos(1300, 950); Start-Sleep -Milliseconds 300 }
function Saved($n) { Send-Keys "^s" 500; Tab $n }
function Expect($label, $actual, $expected) {
  $ok = $actual -ceq $expected
  Check $label $ok
  if (-not $ok) { "--- got ---"; $actual; "--- expected ---"; $expected }
}
function Click-Text($x, $y) {
  $h = $script:p.MainWindowHandle
  $o = New-Object W+POINT; [void][W]::ClientToScreen($h, [ref]$o)
  $scale = [W]::GetDpiForWindow($h) / 96.0
  [void][W]::SetCursorPos([int]($o.X + $x * $scale), [int]($o.Y + $y * $scale)); Start-Sleep -Milliseconds 300
  [W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 60; [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 400
}
function Session { Start-Sleep -Milliseconds 1600; [IO.File]::ReadAllText((Join-Path $dir "session.json")) | ConvertFrom-Json }
function Tab-State($n) { (Session).tabs | Where-Object { $_.id -eq $n } }
function Run-Command($name) { Send-Keys "^+p" 600; Send-Keys $name 500; Send-Keys "{ENTER}" 900 }
function Copied { Start-Sleep -Milliseconds 400; [Windows.Forms.Clipboard]::GetText() }

# What the user had on the clipboard comes back at the end.
$clip = [Windows.Forms.Clipboard]::GetText()

Seed-Tab 1 ""
Seed-Tab 2 ""
Seed-Tab 3 ""
Seed-Tab 4 ""
Seed-Tab 5 ""

Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }

# AC-1: > about shows the window; the version is in the capture.
Away; Run-Command "about"
Full-Shot "a1-about.png"
# AC-7: letters typed while it is up do not reach the text. Ctrl+P (always on top) is not heard.
Send-Keys "zz" 300; Send-Keys "^p" 600
# AC-2: the focus starts on the last button; Shift+Tab goes back over 최신 버전인지 확인
# (SPEC-061) and 폴더 열기 to the copy button of the folder (SPEC-063: icon buttons).
Send-Keys "+{TAB}" 300; Send-Keys "+{TAB}" 300; Send-Keys "+{TAB}" 300; Send-Keys "{ENTER}" 400
Expect "041 AC-2 the folder of the notes is copied" (Copied) $dir
Full-Shot "a2-copied.png"
# Over 웹으로 열기 to the copy button of the repository.
Send-Keys "+{TAB}" 300; Send-Keys "+{TAB}" 300; Send-Keys "{ENTER}" 400
Expect "041 AC-2 the address of the repository is copied" (Copied) "https://github.com/so686so/EasyNote"
# 3.6: Tab stays inside the window: five more Tabs are back on the last button.
# AC-4: its Enter changes the window to the patch notes.
for ($i = 0; $i -lt 5; $i++) { Send-Keys "{TAB}" 250 }; Send-Keys "{ENTER}" 700
Full-Shot "a3-log-from-about.png"
# SPEC-063 AC-5: Esc goes back to the 정보 window (letters still do not reach the text);
# a second Esc closes it and the text has the focus again; nothing was typed meanwhile.
Send-Keys "{ESC}" 600; Full-Shot "a3b-back-to-about.png"; Send-Keys "zz" 300
Send-Keys "{ESC}" 500; Send-Keys "a" 300
Expect "041 AC-5,7 Esc goes back to 정보 (063 AC-5), Esc closes, the focus is in the text, nothing was typed while open" (Saved 1) "a"
Check "041 AC-7 Ctrl+P was not heard while the window was up" ((Session).settings.alwaysOnTop -ne $true)

# AC-3: > show patch log (found by "patch"); the page keys scroll the list.
Run-Command "patch"
Full-Shot "a4-log.png"
Send-Keys "{PGDN}" 500
Full-Shot "a5-log-scrolled.png"
# 3.6: the key of the palette closes the window and opens the palette.
Send-Keys "^+p" 700
Full-Shot "a6-palette-over.png"
Send-Keys "{ESC}" 400; Send-Keys "b" 300
Expect "041 AC-7 the palette key closes the window; Esc of the palette gives the text back" (Saved 1) "ab"

# AC-5: a press outside the window closes it.
Run-Command "about"
Click-Text 120 560; Send-Keys "^{END}" 300; Send-Keys "c" 300
Expect "041 AC-5 a press outside closes" (Saved 1) "abc"

# AC-6: both commands run on a locked tab.
Run-Command "lock"
Check "pre the tab is locked first" ((Tab-State 1).protected -eq $true)
Send-Keys "^+p" 600; Send-Keys "about" 500; Away; Full-Shot "a7-locked-list.png"; Send-Keys "{ENTER}" 900
Full-Shot "a8-locked-about.png"
Send-Keys "{ESC}" 500
Run-Command "patch"
Full-Shot "a9-locked-log.png"
Send-Keys "{ESC}" 500
Run-Command "unlock"; Send-Keys "d" 300
Expect "041 AC-6 the text after the locked tab" (Saved 1) "abcd"

# SPEC-063 AC-1: F4 opens the 정보 window and closes it again.
Send-Keys "{F4}" 700; Full-Shot "a10-f4.png"; Send-Keys "zz" 300
Send-Keys "{F4}" 500; Send-Keys "e" 300
Expect "063 AC-1 F4 opens and closes the window" (Saved 1) "abcde"

Close-App; Hide-Backdrop
if ($clip) { [Windows.Forms.Clipboard]::SetText($clip) } else { [Windows.Forms.Clipboard]::Clear() }
