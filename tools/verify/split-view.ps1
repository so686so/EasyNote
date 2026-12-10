# Scenario (SPEC-012): the window split in two. The split button, Ctrl+\, a tab dropped on the
# text, the keyboard between the halves, one text on both halves, the line between them, a
# window too narrow, and the split kept over a restart.
# Read back from session.json and the saved tabs.
# Start through run.ps1. Takes the mouse and the keyboard for about two minutes.
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")
$utf8 = New-Object Text.UTF8Encoding($false)

Seed-Tab 1 "one"
Seed-Tab 2 "two"
Seed-Tab 3 "three"
# An opaque text background; no word suggestions in the way of the typing.
[IO.File]::WriteAllText((Join-Path $dir "session.json"), '{"version":1,"settings":{"glass":false,"wordSuggest":{"english":false,"hangul":false}}}', $utf8)

function Scale { [W]::GetDpiForWindow($script:p.MainWindowHandle) / 96.0 }
# A point of the client area (CSS px) as a point of the screen.
function Screen-Of($x, $y) {
  $o = New-Object W+POINT; [void][W]::ClientToScreen($script:p.MainWindowHandle, [ref]$o); $s = Scale
  @{ X = [int]($o.X + $x * $s); Y = [int]($o.Y + $y * $s) }
}
function Move-To($x, $y) { $q = Screen-Of $x $y; [void][W]::SetCursorPos($q.X, $q.Y); Start-Sleep -Milliseconds 40 }
function Down { [W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 100 }
function Up { [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 500 }
function Click-At($x, $y) { Move-To $x $y; Start-Sleep -Milliseconds 150; Down; Up }
# Presses at one point and lets go at another, in small steps (client CSS px).
function Drag-From($x1, $y1, $x2, $y2, [string]$MidShot) {
  Move-To $x1 $y1; Start-Sleep -Milliseconds 150; Down
  for ($i = 1; $i -le 16; $i++) { Move-To ($x1 + ($x2 - $x1) * $i / 16) ($y1 + ($y2 - $y1) * $i / 16) }
  Start-Sleep -Milliseconds 350
  if ($MidShot) { Full-Shot $MidShot }
  Up
}
# The window is parked 1000 CSS px wide: the tab bar has five tabs and two buttons of 31 px.
$W = 1000; $H = 600
function Client-Width { $c = New-Object W+RECT; [void][W]::GetClientRect($script:p.MainWindowHandle, [ref]$c); $c.R / (Scale) }
function Tab-X($position) { $w = ((Client-Width) - 62) / 5.0; $w * ($position + 0.5) }
function Session { Send-Keys "^s" 300; Start-Sleep -Milliseconds 1700; [IO.File]::ReadAllText((Join-Path $dir "session.json")) | ConvertFrom-Json }
function Split-Of($s) { if ($null -eq $s.split) { "none" } else { "{0}|{1}|{2}" -f $s.split.left, $s.split.right, $s.split.focus } }
function Expect($label, $actual, $expected) {
  $ok = "$actual" -ceq "$expected"
  Check $label $ok
  if (-not $ok) { "  got: $actual"; "  expected: $expected" }
}

"start: {0} ms" -f (Start-App)
Park $W $H
$cw = Client-Width
Click-At 300 300

# --- AC-1, AC-3: Ctrl+\ and the split button ---
Send-Keys "^\" 600
$s = Session
Expect "012 AC-3 Ctrl+\ splits the tab shown with itself, the keyboard on the right" (Split-Of $s) "1|1|right"
Expect "012 AC-3 the left tab of the window is the tab that was shown" $s.activeTab 1
Full-Shot "split-on.png"

# --- AC-16: one text on both halves, one undo history ---
Send-Keys "^{END}" 200
Send-Keys " right" 400
Send-Keys "^%{LEFT}" 500
Send-Keys "^{HOME}" 200
Send-Keys "left " 400
Send-Keys "^s" 900
Expect "012 AC-16 what is typed on either half is one text" (Tab 1) "left one right"
Expect "012 AC-12 Ctrl+Alt+Left puts the keyboard on the left half" (Split-Of (Session)) "1|1|left"
Send-Keys "^%{RIGHT}" 500
Send-Keys "^z" 400
Send-Keys "^s" 900
Expect "012 AC-16 Ctrl+Z on the right half takes back the last change, made on the left" (Tab 1) "one right"
Send-Keys "^z" 400
Send-Keys "^s" 900
Expect "012 AC-16 and the one before it" (Tab 1) "one"

# --- AC-2: the button ends the split and starts it ---
Click-At ($cw - 46) 15
Expect "012 AC-2 the split button ends the split" (Split-Of (Session)) "none"
Click-At ($cw - 46) 15
Expect "012 AC-1 the split button splits" (Split-Of (Session)) "1|1|right"
Send-Keys "^\" 600
Expect "012 AC-3 Ctrl+\ ends the split" (Split-Of (Session)) "none"

# --- AC-4, AC-7: a tab dropped on the text ---
Drag-From (Tab-X 1) 15 ($cw * 0.75) 300 "split-drop-right.png"
$s = Session
Expect "012 AC-4 a tab dropped on the right half goes right, the tab shown stays left" (Split-Of $s) "1|2|right"
Expect "012 AC-4 the left tab of the window is still tab 1" $s.activeTab 1
Send-Keys "^{END}" 200
Send-Keys " R" 300
Send-Keys "^s" 900
Expect "012 AC-4 the half it was dropped on has the keyboard" (Tab 2) "two R"
Expect "012 AC-4 the other tab is untouched" (Tab 1) "one"

Drag-From (Tab-X 2) 15 ($cw * 0.25) 300
$s = Session
Expect "012 AC-7 dropped on the left half of a split window: the new left tab, the right one stays" (Split-Of $s) "3|2|left"
Expect "012 AC-7 the dropped tab is the left tab of the window" $s.activeTab 3
Send-Keys "^{END}" 200
Send-Keys " L" 300
Send-Keys "^s" 900
Expect "012 AC-7 the keyboard is on the left half" (Tab 3) "three L"

# --- AC-8, AC-9: the tab bar while split (the tab lit is the one with the keyboard) ---
Send-Keys "^2" 600
Expect "012 AC-9 Ctrl+2, the tab of the right half: only the keyboard goes there" (Split-Of (Session)) "3|2|right"
Send-Keys "^1" 600
$s = Session
Expect "012 AC-8 a tab that is not in the split is shown alone" $s.activeTab 1
Expect "012 AC-8 the split waits while another tab is shown" (Split-Of $s) "3|2|right"
Send-Keys "^{END}" 200
Send-Keys " alone" 300
Send-Keys "^s" 900
Expect "012 AC-8 the tab shown alone takes the typing" (Tab 1) "one alone"
Send-Keys "^3" 600
Expect "012 AC-8 back by the left tab: the split, the keyboard on the left" (Split-Of (Session)) "3|2|left"
Send-Keys "^1" 600
Send-Keys "^2" 600
Expect "012 AC-8 back by the right tab: the split, the keyboard on the right" (Split-Of (Session)) "3|2|right"
Send-Keys "^{END}" 200
Send-Keys " back" 300
Send-Keys "^s" 900
Expect "012 AC-8 the typing goes to the right tab" (Tab 2) "two R back"

# --- AC-19: the line between the halves ---
$half = $cw / 2
Drag-From $half 300 ($half - 150) 300
$r = (Session).split.ratio
Check ("012 AC-19 the line dragged 150 px left: ratio {0:N3}" -f $r) ([math]::Abs($r - ($half - 150) / ($cw - 1)) -lt 0.02)
Drag-From ($half - 150) 300 40 300
$r = (Session).split.ratio
Check ("012 AC-19 neither half gets under 240 px: ratio {0:N3}" -f $r) ([math]::Abs($r - 240 / ($cw - 1)) -lt 0.01)
Move-To 240 300; Start-Sleep -Milliseconds 200
Down; [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 80; Down; Up
$r = (Session).split.ratio
Check ("012 AC-19 a double click on the line: half and half ({0:N3})" -f $r) ($r -eq 0.5)
Drag-From $half 300 ($half - 100) 300

# --- AC-20: the restart ---
$before = Session
Close-App
"restart: {0} ms" -f (Start-App)
Park $W $H
$s = Session
Expect "012 AC-20 the split is back after a restart" (Split-Of $s) (Split-Of $before)
Expect "012 AC-20 with its ratio" $s.split.ratio $before.split.ratio
Expect "012 AC-20 and its left tab" $s.activeTab 3
Send-Keys "^{END}" 200
Send-Keys "!" 300
Send-Keys "^s" 900
Expect "012 AC-20 the keyboard is on the half it was on" (Tab 2) "two R back!"
Full-Shot "split-restored.png"

# --- AC-2: ending the split leaves the tab that had the keyboard (the right one here) ---
Send-Keys "^\" 600
$s = Session
Expect "012 AC-2 the split is ended" (Split-Of $s) "none"
Expect "012 AC-2 the tab that had the keyboard stays" $s.activeTab 2

# --- AC-21: a window too narrow ---
Park 470 $H
Send-Keys "^\" 800
Full-Shot "split-narrow.png"
Expect "012 AC-21 a window too narrow is not split" (Split-Of (Session)) "none"
Park $W $H
Send-Keys "^\" 600
# The least width holds where the user sizes the window: its right edge is dragged far to the left.
function Drag-Right-Edge($by) {
  $r = New-Object W+RECT; [void][W]::GetWindowRect($script:p.MainWindowHandle, [ref]$r)
  $y = [int](($r.T + $r.B) / 2); $x = $r.R - 4
  [void][W]::SetCursorPos($x, $y); Start-Sleep -Milliseconds 300; Down
  for ($i = 1; $i -le 20; $i++) { [void][W]::SetCursorPos([int]($x + $by * $i / 20), $y); Start-Sleep -Milliseconds 30 }
  Start-Sleep -Milliseconds 300; Up
}
Drag-Right-Edge (-700 * (Scale))
$nw = Client-Width
Check ("012 AC-21 a split window cannot be dragged narrower than its halves ({0:N0} px)" -f $nw) ($nw -gt 480.4 -and $nw -lt 520)   # 481 CSS px is 480.8 on a 125 % screen (601 device px)
Send-Keys "^\" 600
Drag-Right-Edge (-300 * (Scale))
$nw = Client-Width
Check ("012 AC-21 with the split ended the window is dragged narrower again ({0:N0} px)" -f $nw) ($nw -lt 480.4)
Close-App
