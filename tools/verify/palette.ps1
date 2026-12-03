# Scenario (SPEC-005, 006, 007): the palette (Ctrl+/), and the table notes of SPEC-008 3.7, 3.8.
# Results are read back from the saved tab text (Ctrl+S); the rest is captured.
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")
Add-Type @'
using System; using System.Runtime.InteropServices;
public static class K {
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  public static void Press(byte vk, byte scan) { keybd_event(vk, scan, 0, UIntPtr.Zero); System.Threading.Thread.Sleep(40); keybd_event(vk, scan, 2, UIntPtr.Zero); }
}
'@

$LF = [string][char]10
function Lines { $args -join $LF }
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
function Toggle-Hangul { [K]::Press(0x15, 0); Start-Sleep -Milliseconds 400 }
function Palette { Send-Keys "^/" 600 }

Seed-Tab 1 ""
Seed-Tab 2 ""
Seed-Tab 3 ""
Seed-Tab 4 ""
Seed-Tab 5 (Lines "| a | b |" "| --- | --- |" "| c | d |")

Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }

# SPEC-005 AC-1: the palette in the middle with its four commands. AC-2: "ta" + Enter.
Away; Palette
Full-Shot "p1-open.png"
Send-Keys "ta" 400; Send-Keys "{ENTER}" 500; Send-Keys "x" 300; Send-Keys "{TAB}" 400; Send-Keys "y" 300
Expect "005 AC-2 table, cursor in the first cell, Tab moves on" (Saved 1) (Lines "| x   | y    |     |" "| --- | --- | --- |" "|     |     |     |" "|     |     |     |")

# SPEC-008 3.8: a | typed at the end of the header adds a column; so does 한글 typed behind it.
Send-Keys "^{HOME}" 300; Send-Keys "{END}" 300; Send-Keys "{LEFT}" 200; Send-Keys "|" 400
Full-Shot "h4-header-column.png"
Send-Keys "n" 300; Send-Keys "{TAB}" 400
Expect "008 AC-20 | in the header adds a column" (Saved 1) (Lines "| x   | y   |     | n   |" "| --- | --- | --- | --- |" "|     |     |     |     |" "|     |     |     |     |")
Send-Keys "^{HOME}" 300; Send-Keys "{END}" 300
Toggle-Hangul
Send-Keys "rk" 500
Toggle-Hangul
Send-Keys "{TAB}" 400
Expect "008 AC-20 한글 behind the last | adds a column" (Saved 1) (Lines "| x   | y   |     | n   | 가  |" "| --- | --- | --- | --- | --- |" "|     |     |     |     |     |" "|     |     |     |     |     |")

# SPEC-005 AC-3: "table 3 5". One undo takes it away.
Send-Keys "^{TAB}" 600; Send-Keys "abc" 300; Palette; Send-Keys "table 2 1" 400
Full-Shot "p2-table-size.png"
Send-Keys "{ENTER}" 500
Expect "005 AC-3/4 table 2 1 below the text" (Saved 2) (Lines "abc" "" "|     |     |" "| --- | --- |" "|     |     |")
Send-Keys "^z" 400
Expect "005 AC-2 one undo" (Saved 2) "abc"

# SPEC-005 AC-5/6, AC-8: the selection becomes a link, found by its 한글 name while composing;
# the cursor is in the round brackets; Shift+Tab goes back, Tab goes on and out.
Send-Keys "{HOME}" 200; Send-Keys "+{END}" 300; Palette
Toggle-Hangul
Send-Keys "fldzm" 600
Send-Keys "{ENTER}" 700
Toggle-Hangul
Away
Full-Shot "p3-link-address.png"
Send-Keys "u" 300; Send-Keys "+{TAB}" 400; Send-Keys "T" 300; Send-Keys "{TAB}" 400; Send-Keys "{TAB}" 400; Send-Keys "!" 300
Expect "005 AC-5/6/8 link: text, address, Tab and Shift+Tab" (Saved 2) "[T](u)!"

# SPEC-005 AC-6: an image without a selection: text first, Tab to the address, Tab out.
Send-Keys "{ENTER}" 300; Palette; Send-Keys "im" 400; Send-Keys "{ENTER}" 500
Away
Full-Shot "p4-image-text.png"
Send-Keys "cat" 300; Send-Keys "{TAB}" 400; Send-Keys "c.png" 300; Send-Keys "{TAB}" 400; Send-Keys "." 300
Expect "005 AC-6 image: Tab through the parts" (Saved 2) (Lines "[T](u)!" "![cat](c.png).")

# SPEC-005 AC-9: nothing matches; Esc closes and the cursor is where it was.
Palette; Send-Keys "zzz" 400
Full-Shot "p5-no-match.png"
Send-Keys "{ENTER}" 400; Send-Keys "{ESC}" 400; Send-Keys "w" 300
Expect "005 AC-9/11 no match, Esc closes, cursor kept" (Saved 2) (Lines "[T](u)!" "![cat](c.png).w")

# SPEC-006: a sum. Enter puts the result in; Down picks the sum with its result.
Send-Keys "{ENTER}" 300; Palette; Send-Keys "{(}2{+}3{)}*4" 500
Full-Shot "c1-sum.png"
Send-Keys "{ENTER}" 500; Send-Keys "{ENTER}" 300; Palette; Send-Keys "10/4" 400; Send-Keys "{DOWN}" 300; Send-Keys "{ENTER}" 500
Expect "006 AC-1/2/3 result, and the sum with its result" (Saved 2) (Lines "[T](u)!" "![cat](c.png).w" "20" "10/4 = 2.5")
Palette; Send-Keys "3/0" 400
Full-Shot "c2-zero.png"
Send-Keys "{ENTER}" 300; Send-Keys "{ESC}" 300

# SPEC-005 AC-7: now / date / time all give the date and time with seconds.
Send-Keys "{ENTER}" 300; Palette; Send-Keys "date" 400
Full-Shot "p6-date.png"
Send-Keys "{ENTER}" 500
$last = ((Saved 2) -split $LF)[-1]
Check "005 AC-7 date and time ($last)" ($last -match '^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$' -and $last.StartsWith((Get-Date -Format "yyyy-MM-dd")))

# SPEC-005 AC-13: Ctrl+Tab closes the palette and switches tabs.
Palette; Send-Keys "^{TAB}" 600; Send-Keys "q" 300
Expect "005 AC-13 Ctrl+Tab closes the palette and switches" (Saved 3) "q"

# SPEC-005 AC-12: a locked tab: no palette, a notice.
Send-Keys "^l" 500; Palette
Full-Shot "p7-locked.png"
Send-Keys "table" 300; Send-Keys "{ENTER}" 300; Send-Keys "^l" 500
Expect "005 AC-12 locked tab unchanged" (Saved 3) "q"

# SPEC-007: in 한글 input mode the keys of "table 2 1" find the table.
Toggle-Hangul
Palette; Send-Keys "table 2 1" 700
Full-Shot "j1-jamo.png"
Send-Keys "{ENTER}" 700
Toggle-Hangul
Send-Keys "z" 300
Expect "007 AC-1/2, 005 AC-14 한글 mode: keys of table 2 1" (Saved 3) (Lines "q" "" "| z    |     |" "| --- | --- |" "|     |     |")

# SPEC-005 AC-10: a click on an item (the second line: link), then a click outside.
Send-Keys "^{TAB}" 600; Palette
Click-Text 500 326
Send-Keys "hi" 300
Expect "005 AC-10 click puts the item in" (Saved 4) "[hi]()"
Palette; Click-Text 500 600; Send-Keys "{END}" 200; Send-Keys "!" 300
Expect "005 AC-11 click outside closes" (Saved 4) "[hi]()!"

# SPEC-008 3.7: the note in a cell, in the last column of the last row, of the header.
Send-Keys "^{TAB}" 600; Send-Keys "^{HOME}" 300; Send-Keys "{RIGHT}{RIGHT}" 400; Away
Full-Shot "h1-cell.png"
Send-Keys "^{END}" 400
Full-Shot "h2-last-column-last-row.png"
Send-Keys "{UP}{UP}" 400
Full-Shot "h3-header-last-column.png"

Close-App; Hide-Backdrop
