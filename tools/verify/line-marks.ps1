# Scenario (SPEC-022): marked lines, pinned lines, the band and the choice popup.
# Marks and pins are read back from session.json (Ctrl+S), text from the saved tabs.
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")
Add-Type @'
using System; using System.Runtime.InteropServices;
public static class H {
  [DllImport("user32.dll")] public static extern bool RegisterHotKey(IntPtr h, int id, uint mods, uint vk);
  [DllImport("user32.dll")] public static extern bool UnregisterHotKey(IntPtr h, int id);
}
'@
$LF = [string][char]10
Seed-Tab 1 ((1..80 | ForEach-Object { "line $_ text" }) -join $LF)
Seed-Tab 2 ("second one" + $LF + "second two")
Seed-Tab 4 ((1..60 | ForEach-Object { "item $_" }) -join $LF)
# The scenario cuts and pastes: the text on the clipboard is put back at the end.
$clip = Get-Clipboard -Raw
Seed-Tab 3 ((1..50000 | ForEach-Object { "row $_ of the long document" }) -join $LF)

function Client { $h = $script:p.MainWindowHandle; $c = New-Object W+RECT; [void][W]::GetClientRect($h, [ref]$c); $s = [W]::GetDpiForWindow($h) / 96.0; @{ W = $c.R / $s; H = $c.B / $s } }
function Point-At($x, $y) {
  $h = $script:p.MainWindowHandle
  $o = New-Object W+POINT; [void][W]::ClientToScreen($h, [ref]$o)
  $scale = [W]::GetDpiForWindow($h) / 96.0
  [void][W]::SetCursorPos([int]($o.X + $x * $scale), [int]($o.Y + $y * $scale)); Start-Sleep -Milliseconds 200
}
function Press { [W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 50; [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero) }
function Click-At($x, $y) { Point-At $x $y; Press; Start-Sleep -Milliseconds 400 }
function Double-At($x, $y) { Point-At $x $y; Press; Start-Sleep -Milliseconds 80; Press; Start-Sleep -Milliseconds 500 }
function Right-At($x, $y) { Point-At $x $y; [W]::mouse_event(0x0008, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 50; [W]::mouse_event(0x0010, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 700 }
function Away { [void][W]::SetCursorPos(1300, 980); Start-Sleep -Milliseconds 300 }
# Lines are 21 px high (14 px text); the first one starts 4 px under the tab bar (31 px).
function Line-Y($n) { 35 + 21 * ($n - 0.5) }
$GUTTER = 25
function Saved($n) { Send-Keys "^s" 600; Tab $n }
function Lines-Of($kind, $n) {
  Send-Keys "^s" 600
  $j = [IO.File]::ReadAllText((Join-Path $dir "session.json"))
  if ($j -match ('"id"\s*:\s*' + $n + '\b[^}]*?"' + $kind + '"\s*:\s*\[([^\]]*)\]')) { ($Matches[1] -replace '\s', '') } else { "<none>" }
}
function Expect($label, $actual, $expected) {
  $ok = $actual -ceq $expected
  Check $label $ok
  if (-not $ok) { "  got: $actual"; "  expected: $expected" }
}
# The popup is in the middle of the text area; its three choices are 76 px wide, 6 px apart.
function Choice($index) { $c = Client; @{ X = $c.W / 2 + 82 * ($index - 1); Y = 31 + ($c.H - 53) / 2 - 24 } }
function App-Memory {
  $all = Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId
  $ids = New-Object Collections.Generic.List[uint32]; $ids.Add([uint32]$script:p.Id)
  for ($i = 0; $i -lt $ids.Count; $i++) { foreach ($c in $all) { if ($c.ParentProcessId -eq $ids[$i] -and -not $ids.Contains($c.ProcessId)) { $ids.Add($c.ProcessId) } } }
  $sum = 0
  foreach ($row in (Get-CimInstance Win32_PerfRawData_PerfProc_Process | Where-Object { $ids.Contains([uint32]$_.IDProcess) })) { $sum += $row.WorkingSetPrivate }
  "{0:N0} MB" -f ($sum / 1MB)
}

Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }

# AC-1: double click on a line number, and Ctrl+H.
Double-At $GUTTER (Line-Y 3); Away
Expect "AC-1 double click on the number of line 3 marks it" (Lines-Of "marks" 1) "3"
Full-Shot "m1-marked.png"
Double-At $GUTTER (Line-Y 3)
Expect "AC-1 double click again takes the mark away" (Lines-Of "marks" 1) ""
Click-At 300 (Line-Y 5); Send-Keys "^h" 400
Expect "AC-1 Ctrl+H marks the line of the cursor" (Lines-Of "marks" 1) "5"
Send-Keys "^h" 400
Expect "AC-1 Ctrl+H again takes it away" (Lines-Of "marks" 1) ""
Send-Keys "^h" 300; Send-Keys "{HOME}" 100; Send-Keys "+{DOWN}" 100; Send-Keys "+{DOWN}" 200; Send-Keys "^h" 400
Expect "3.1 Ctrl+H over lines 5-6, one of them marked: both marked" (Lines-Of "marks" 1) "5,6"
Away; Full-Shot "m2-two-marked.png"

# AC-2: marks follow their lines.
Send-Keys "^{HOME}" 200; Send-Keys "new{ENTER}" 400
Expect "AC-2 a line added above: the marks move down" (Lines-Of "marks" 1) "6,7"
Send-Keys "^z" 300; Send-Keys "^z" 300
Expect "AC-2/12 undo of the text: back on lines 5 and 6" (Lines-Of "marks" 1) "5,6"
Click-At 300 (Line-Y 5); Send-Keys "{HOME}" 100; Send-Keys "+{DOWN}" 200; Send-Keys "{DEL}" 400
Expect "AC-2 marked line 5 deleted: its mark is gone, the other moved up" (Lines-Of "marks" 1) "5"
Send-Keys "^z" 400
Expect "AC-12 undo brings the line back, and its mark" (Lines-Of "marks" 1) "5,6"

# AC-3: dragging over the line numbers still selects lines.
Point-At $GUTTER (Line-Y 10); [W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 150
foreach ($n in 10.5, 11, 11.5, 12) { Point-At $GUTTER (Line-Y $n) }
[W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 400
Send-Keys "Q" 300
$t = Saved 1
Check "AC-3 dragging over the numbers of lines 10-12 selects them" ($t.Contains("line 9 text" + $LF + "Qline 13 text"))
Send-Keys "^z" 400
Expect "AC-3 no mark was made by the drag" (Lines-Of "marks" 1) "5,6"

# AC-4: right click on a line number opens the choice popup.
Right-At $GUTTER (Line-Y 10); Away
Full-Shot "m3-popup.png"
$c = Choice 1; Point-At $c.X $c.Y; Start-Sleep -Milliseconds 400; Full-Shot "m4-popup-hover-pin.png"
$c = Choice 2; Point-At $c.X $c.Y; Start-Sleep -Milliseconds 400; Full-Shot "m5-popup-hover-clear.png"
Away
Send-Keys "{ESC}" 400; Send-Keys "W" 300
$t = Saved 1
Check "AC-4 Esc closes the popup and the focus is back in the text" ($t.Contains("W"))
Send-Keys "^z" 300
Right-At $GUTTER (Line-Y 10); Click-At 700 500; Send-Keys "^{HOME}" 200; Send-Keys "W" 300
$t = Saved 1
Check "AC-4 a press outside closes it" ($t.StartsWith("Wline 1 text"))
Send-Keys "^z" 300
Expect "AC-4 nothing was pinned meanwhile" (Lines-Of "pins" 1) ""
Right-At 400 (Line-Y 8); Away; Full-Shot "m6-right-click-in-text.png"

# AC-5: pin with the popup, with the mouse and with the keyboard.
Right-At $GUTTER (Line-Y 10); $c = Choice 1; Click-At $c.X $c.Y
Expect "AC-5 'pin' pressed in the popup: line 10 pinned" (Lines-Of "pins" 1) "10"
Away; Full-Shot "m7-pinned.png"
Right-At $GUTTER (Line-Y 10); Away; Full-Shot "m8-popup-on-pinned.png"
Send-Keys "{RIGHT}" 200; Send-Keys "{ENTER}" 400
Expect "AC-5 Right and Enter: the pin is released" (Lines-Of "pins" 1) ""
Right-At $GUTTER (Line-Y 10); Send-Keys "{RIGHT}" 200; Send-Keys "{RIGHT}" 200; Send-Keys "{ENTER}" 400; Away
Full-Shot "m9-popup-disabled.png"
Send-Keys "{ESC}" 400
Expect "AC-5 'release all' without pins does nothing" (Lines-Of "pins" 1) ""

# AC-6: Ctrl+M and the note above the cursor.
Click-At 300 (Line-Y 12); Send-Keys "^m" 500
Expect "AC-6 Ctrl+M pins the line of the cursor" (Lines-Of "pins" 1) "12"
Away; Full-Shot "m10-pin-hint.png"
Send-Keys "^m" 400
Expect "AC-6 Ctrl+M again releases it" (Lines-Of "pins" 1) ""
Send-Keys "^m" 300; Click-At 300 (Line-Y 20); Send-Keys "^m" 400
Expect "AC-6 two pinned lines" (Lines-Of "pins" 1) "12,20"

# AC-7: pinned lines that were scrolled past stay in the band.
Send-Keys "^{END}" 600; Send-Keys "^m" 400; Away
Expect "AC-7 the last line pinned too" (Lines-Of "pins" 1) "12,20,80"
Full-Shot "m11-band.png"
# AC-8: a row of the band leads to its line.
Click-At 300 (31 + 10); Send-Keys "Z" 300
$t = Saved 1
Check "AC-8 pressing the first row of the band goes to line 12" ($t.Contains($LF + "Zline 12 text"))
Away; Full-Shot "m12-band-edit.png"
Send-Keys "^z" 300
# Up from the last line until the text has to scroll: the cursor line stays under the band.
Send-Keys "^{END}" 500; Send-Keys "{UP 40}" 800; Away
Full-Shot "m13-cursor-below-band.png"

# AC-9: Ctrl+Alt+Down / Up between pinned lines. Skipped when another program owns the keys
# (some graphics drivers turn the screen with them).
$free = [H]::RegisterHotKey([IntPtr]::Zero, 1, 3, 0x28)
if ($free) { [void][H]::UnregisterHotKey([IntPtr]::Zero, 1) }
if ($free) {
  Send-Keys "^{HOME}" 300; Send-Keys "^%{DOWN}" 400; Send-Keys "A" 300
  $t = Saved 1
  Check "AC-9 Ctrl+Alt+Down from the top: line 12" ($t.Contains($LF + "Aline 12 text"))
  Send-Keys "^z" 300; Send-Keys "^%{DOWN}" 400; Send-Keys "^%{DOWN}" 400; Send-Keys "^%{DOWN}" 400; Away
  Full-Shot "m14-no-next-pin.png"
  Send-Keys "B" 300
  $t = Saved 1
  Check "AC-9 three more: line 80, and no further" ($t.Contains($LF + "Bline 80 text"))
  Send-Keys "^z" 300; Send-Keys "^%{UP}" 400; Send-Keys "C" 300
  $t = Saved 1
  Check "AC-9 Ctrl+Alt+Up: line 20" ($t.Contains($LF + "Cline 20 text"))
  Send-Keys "^z" 300
} else { "AC-9 NOT TRIED: Ctrl+Alt+Down is taken by another program on this PC" }

# AC-10: 'release all' is for this tab only.
Send-Keys "^2" 600; Send-Keys "^m" 400; Send-Keys "^1" 600
Send-Keys "^{HOME}" 400
Right-At $GUTTER (Line-Y 2); $c = Choice 2; Click-At $c.X $c.Y; Away
Full-Shot "m15-released-all.png"
Expect "AC-10 all pins of tab 1 released" (Lines-Of "pins" 1) ""
Expect "AC-10 the pin of tab 2 is still there" (Lines-Of "pins" 2) "1"

# AC-12: a locked tab can be marked.
Send-Keys "%l" 500; Click-At 300 (Line-Y 3); Send-Keys "^h" 400; Send-Keys "^m" 400
Expect "AC-12 locked tab: marked" (Lines-Of "marks" 1) "3,5,6"
Expect "AC-12 locked tab: pinned" (Lines-Of "pins" 1) "3"
Send-Keys "%l" 500

# AC-13: Ctrl+H no longer opens the replace row.
Send-Keys "^f" 500; Send-Keys "^h" 400; Away; Full-Shot "m16-find-ctrl-h.png"
Send-Keys "{ESC}" 400
Expect "AC-13 Ctrl+H in the find box changed no mark" (Lines-Of "marks" 1) "3,5,6"

# --- AC-16..21, in tab 4 (60 lines "item N") ---
Send-Keys "^4" 600
Click-At 300 (Line-Y 2); Send-Keys "^h" 200; Send-Keys "{DOWN}" 100; Send-Keys "^h" 200; Send-Keys "^m" 200; Send-Keys "{DOWN}" 100; Send-Keys "^h" 300
Expect "setup: lines 2-4 of tab 4 marked" (Lines-Of "marks" 4) "2,3,4"
Expect "setup: line 3 of tab 4 pinned" (Lines-Of "pins" 4) "3"

# AC-16: a selection from inside line 1 to inside line 5 is cut.
Click-At 300 (Line-Y 1); Send-Keys "{HOME}" 100; Send-Keys "{RIGHT}" 100; Send-Keys "+{DOWN 4}" 300; Send-Keys "^x" 500; Away
Full-Shot "m20-range-cut-toasts.png"
Expect "AC-16 the marks of the cut lines are gone" (Lines-Of "marks" 4) ""
Expect "AC-16 the pin of the cut line is gone" (Lines-Of "pins" 4) ""
$t = Saved 4
Check "AC-16 lines 2-4 were cut" ($t.StartsWith("item 5" + $LF + "item 6"))
Send-Keys "^z" 500
Expect "AC-16 undo brings the marks back" (Lines-Of "marks" 4) "2,3,4"
Expect "AC-16 undo brings the pin back" (Lines-Of "pins" 4) "3"

# AC-17: a line cut without a selection takes its mark and pin to where it is pasted.
Click-At 300 (Line-Y 3); Send-Keys "^x" 600
Expect "AC-17 line 3 cut: its mark went with it" (Lines-Of "marks" 4) "2,3"
Expect "AC-17 line 3 cut: its pin went with it" (Lines-Of "pins" 4) ""
Send-Keys "{DOWN 5}" 300; Send-Keys "^v" 600
$t = Saved 4
Check "AC-17 pasted as line 8" ($t.Contains("item 8" + $LF + "item 3" + $LF + "item 9"))
Expect "AC-17 the pasted line is marked" (Lines-Of "marks" 4) "2,3,8"
Expect "AC-17 the pasted line is pinned" (Lines-Of "pins" 4) "8"
Away; Full-Shot "m21-line-pasted.png"
Send-Keys "^2" 600; Send-Keys "^{HOME}" 200; Send-Keys "^v" 600
Expect "AC-17 pasted in another tab: marked there" (Lines-Of "marks" 2) "1"
Expect "AC-17 pasted in another tab: pinned there, the old pin moved down" (Lines-Of "pins" 2) "1,2"
Send-Keys "^z" 500
Expect "AC-17 undo of the paste: the mark is gone with the line" (Lines-Of "marks" 2) ""
Expect "AC-17 undo of the paste: the old pin is back on line 1" (Lines-Of "pins" 2) "1"
Send-Keys "^4" 600

# AC-18: a marked line and a pinned line pass each other with Alt+Down / Up.
Click-At 300 (Line-Y 4); Send-Keys "^m" 300
Expect "setup: line 4 pinned" (Lines-Of "pins" 4) "4,8"
Click-At 300 (Line-Y 3); Send-Keys "%{DOWN}" 500
Expect "AC-18 Alt+Down: the marked line went down with its mark" (Lines-Of "marks" 4) "2,4,8"
Expect "AC-18 Alt+Down: the pinned line it passed kept its pin" (Lines-Of "pins" 4) "3,8"
Away; Full-Shot "m22-lines-passed.png"
Send-Keys "%{UP}" 500
Expect "AC-18 Alt+Up: the mark is back on line 3" (Lines-Of "marks" 4) "2,3,8"
Expect "AC-18 Alt+Up: the pin is back on line 4" (Lines-Of "pins" 4) "4,8"
Send-Keys "^z" 500
Expect "AC-18 undo of the move: marks" (Lines-Of "marks" 4) "2,4,8"
Expect "AC-18 undo of the move: pins" (Lines-Of "pins" 4) "3,8"

# AC-20: the nearest pinned line below the screen is shown at the bottom.
Send-Keys "^{END}" 400; Send-Keys "{UP 10}" 300; Send-Keys "^m" 300
Expect "setup: line 50 pinned" (Lines-Of "pins" 4) "3,8,50"
Send-Keys "^{HOME}" 600; Away; Full-Shot "m23-lower-band.png"
# AC-19: the line lights up when it is gone to (the shot is taken right after the press).
$c = Client; Point-At 300 ($c.H - 22 - 10); Press
Full-Shot "m24-flash-after-band.png"
Start-Sleep -Milliseconds 500; Send-Keys "Y" 300
$t = Saved 4
Check "AC-20 pressing the row at the bottom goes to line 50" ($t.Contains($LF + "Yitem 50"))
Away; Full-Shot "m25-after-lower-band.png"
Send-Keys "^z" 300
if ($free) {
  Send-Keys "^{HOME}" 500; Send-Keys "^%{DOWN}" 0; Full-Shot "m26-flash-after-key.png"
  Start-Sleep -Milliseconds 400
}

# AC-21: D, A and F in the popup.
Send-Keys "^{HOME}" 500
Right-At $GUTTER (Line-Y 12); Send-Keys "d" 300; Away; Full-Shot "m27-popup-d.png"
Send-Keys "f" 500
Expect "AC-21 D then F: the second choice (pin) ran on line 12" (Lines-Of "pins" 4) "3,8,12,50"
Right-At $GUTTER (Line-Y 12); Send-Keys "d" 200; Send-Keys "a" 200; Send-Keys "f" 500
Expect "AC-21 D, A, F: the first choice (mark) ran on line 12" (Lines-Of "marks" 4) "2,4,8,12"
$t = Saved 4
Check "AC-21 the letters did not go into the text" (-not ($t -cmatch "[daf]"))
Send-Keys "^1" 600

# AC-11: remembered over a restart.
Send-Keys "^s" 600; Close-App
$ms = Start-App; "start again: $ms ms"; Park 1000 720
Away; Full-Shot "m17-restarted.png"
Send-Keys " " 200; Send-Keys "{BS}" 300
Expect "AC-11 marks of tab 1 after a restart" (Lines-Of "marks" 1) "3,5,6"
Expect "AC-11 pins of tab 1 after a restart" (Lines-Of "pins" 1) "3"
Expect "AC-11 pins of tab 2 after a restart" (Lines-Of "pins" 2) "1"

# AC-14: 50,000 lines, 100 marks; the limits.
Send-Keys "^3" 1500
Start-Sleep -Milliseconds 1000; "memory, 50,000 line tab shown: $(App-Memory)"
Click-At 400 (Line-Y 4); Send-Keys "{END}" 200
$sw = [Diagnostics.Stopwatch]::StartNew(); Send-Keys "abcdefghij klmnopqrst uvwxyz 0123456789" 0; "AC-14 typing 40 keys without marks: $($sw.ElapsedMilliseconds) ms"
$sw = [Diagnostics.Stopwatch]::StartNew(); Send-Keys "{PGDN 30}" 0; "AC-14 30 pages down without marks: $($sw.ElapsedMilliseconds) ms"
Start-Sleep -Milliseconds 500; "memory, after typing and paging: $(App-Memory)"
Send-Keys "^{HOME}" 300; Send-Keys "+{DOWN 100}" 1500; Send-Keys "^h" 800
$marks = Lines-Of "marks" 3
Check "AC-14 100 lines marked at once ($(($marks -split ',').Count))" (($marks -split ',').Count -eq 100)
Send-Keys "{DOWN}" 200; Send-Keys "{DOWN}" 200; Send-Keys "^h" 600; Away
Full-Shot "m18-limit.png"
Send-Keys "{END}" 200
Check "AC-14 a 101st is refused" (((Lines-Of "marks" 3) -split ',').Count -eq 100)
$sw = [Diagnostics.Stopwatch]::StartNew(); Send-Keys "abcdefghij klmnopqrst uvwxyz 0123456789" 0; "AC-14 typing 40 keys with 100 marks: $($sw.ElapsedMilliseconds) ms"
$sw = [Diagnostics.Stopwatch]::StartNew(); Send-Keys "{PGDN 30}" 0; "AC-14 30 pages down: $($sw.ElapsedMilliseconds) ms"
Start-Sleep -Milliseconds 500; Away; Full-Shot "m19-long.png"
"memory, after the long tab: $(App-Memory)"
# The limit of pinned lines: 30.
Send-Keys "^{HOME}" 500; Send-Keys "+{DOWN 30}" 800; Send-Keys "^m" 800
Check "AC-14 30 lines pinned at once" (((Lines-Of "pins" 3) -split ',').Count -eq 30)
Send-Keys "{DOWN}" 200; Send-Keys "{DOWN}" 200; Send-Keys "^m" 600; Away
Full-Shot "m28-pin-limit.png"
Check "AC-14 a 31st is refused" (((Lines-Of "pins" 3) -split ',').Count -eq 30)

Close-App; Hide-Backdrop
if ($null -ne $clip) { Set-Clipboard $clip }
