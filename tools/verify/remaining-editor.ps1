# Scenario (remaining checks, 2026-12-09): SPEC-008 AC-19, 015 AC-14, 017 AC-5 and AC-19,
# 036 AC-10, 003 AC-6, 041 AC-5. Text results are read back from the saved tabs (Ctrl+S) and
# session.json; what is only visible (the table note, the replace row) is judged by comparing
# screen regions, and captured.
# Start through run.ps1. Takes the mouse and the keyboard for about four minutes (one restart).
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")

$LF = [string][char]10
function Lines { $args -join $LF }
function Away { [void][W]::SetCursorPos(1300, 950); Start-Sleep -Milliseconds 300 }
function Saved($n) { Send-Keys "^s" 500; Tab $n }
function Expect($label, $actual, $expected) {
  $ok = $actual -ceq $expected
  Check $label $ok
  if (-not $ok) { "--- got ---"; $actual; "--- expected ---"; $expected }
}
function Session { Start-Sleep -Milliseconds 1600; [IO.File]::ReadAllText((Join-Path $dir "session.json")) | ConvertFrom-Json }
function Tab-State($n) { (Session).tabs | Where-Object { $_.id -eq $n } }
function Scale { [W]::GetDpiForWindow($script:p.MainWindowHandle) / 96.0 }
function Client { $h = $script:p.MainWindowHandle; $c = New-Object W+RECT; [void][W]::GetClientRect($h, [ref]$c); $s = Scale; @{ W = $c.R / $s; H = $c.B / $s } }
# A click at a client point in CSS px from the left and top.
function Click-At($x, $y) {
  $h = $script:p.MainWindowHandle
  $o = New-Object W+POINT; [void][W]::ClientToScreen($h, [ref]$o); $s = Scale
  [void][W]::SetCursorPos([int]($o.X + $x * $s), [int]($o.Y + $y * $s)); Start-Sleep -Milliseconds 250
  [W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 60; [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 500
}
# Client point given from the right edge and the top (find-emphasis.ps1).
function Click-FromRight($fromRight, $y) { $c = Client; Click-At ($c.W - $fromRight) $y }
# Client point given from the right and the bottom edge (mojibake-repair.ps1).
function Click-FromCorner($fromRight, $fromBottom) { $c = Client; Click-At ($c.W - $fromRight) ($c.H - $fromBottom) }
# Pixels of a client region in CSS px, as BGRA bytes.
function Region($x, $y, $w, $h, $name) {
  $o = New-Object W+POINT; [void][W]::ClientToScreen($script:p.MainWindowHandle, [ref]$o); $s = Scale
  $bmp = New-Object Drawing.Bitmap ([int]($w * $s)), ([int]($h * $s))
  $g = [Drawing.Graphics]::FromImage($bmp)
  $g.CopyFromScreen([int]($o.X + $x * $s), [int]($o.Y + $y * $s), 0, 0, $bmp.Size); $g.Dispose()
  if ($name) { $bmp.Save((Join-Path $ShotDir $name)) }
  $rect = New-Object Drawing.Rectangle 0, 0, $bmp.Width, $bmp.Height
  $data = $bmp.LockBits($rect, [Drawing.Imaging.ImageLockMode]::ReadOnly, [Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $bytes = New-Object byte[] ($data.Stride * $data.Height)
  [Runtime.InteropServices.Marshal]::Copy($data.Scan0, $bytes, 0, $bytes.Length)
  $bmp.UnlockBits($data); $bmp.Dispose()
  , $bytes
}
# How many pixels differ clearly between two captures of the same region.
function Differ($a, $b) {
  $n = 0
  for ($i = 0; $i -lt $a.Length; $i += 4) {
    if ([math]::Abs($a[$i] - $b[$i]) + [math]::Abs($a[$i + 1] - $b[$i + 1]) + [math]::Abs($a[$i + 2] - $b[$i + 2]) -gt 40) { $n++ }
  }
  $n
}
# Text lines: line n starts at 35 + 21 (n - 1) CSS px (default font size).
function Lines-Region($first, $last, $name) { Region 40 (35 + 21 * ($first - 1)) 560 (21 * ($last - $first + 1)) $name }
# Find and replace text goes in through the clipboard (typing would depend on the IME).
function Paste-Field($value) { [Windows.Forms.Clipboard]::SetText($value); Send-Keys "^a" 200; Send-Keys "^v" 500 }
# The region of the find box and of the replace row below it (top right of the text).
function Find-Region($name) { $c = Client; Region ($c.W - 440) 31 420 70 $name }
# Pixel counts in device pixels: the note and the replace row are boxes with text, hundreds
# of pixels; the caret alone is a few dozen.
$BIG = 400; $SMALL = 150

$clip = [Windows.Forms.Clipboard]::GetText()
$latin = [Text.Encoding]::GetEncoding(1252)
function A($t) { $latin.GetString([Text.Encoding]::UTF8.GetBytes($t)) }
$broken = (A '안녕하세요') + $LF + "정상 글"

Seed-Tab 1 (Lines "| EasyNote | value |" "|---|---|" "| alpha | beta |" "| gamma | delta |" "|  | x |")
Seed-Tab 2 (Lines "EasyNote" "")
Seed-Tab 3 (Lines "plain apple text" "**apple** x" "end")
Seed-Tab 4 (Lines "plain apple text" "**apple** x" "end")
Seed-Tab 5 $broken

Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }

"--- SPEC-008 AC-19: the table note ---"
# One cursor in a cell of line 3: the note is above it (lines 1-2).
Send-Keys "^{HOME}" 300; Send-Keys "{DOWN}{DOWN}" 300; Send-Keys "{HOME}" 200; Send-Keys "{RIGHT}{RIGHT}{RIGHT}" 700; Away
$one = Lines-Region 1 2 "r1-note-one-cursor.png"
Full-Shot "r1-note-one-cursor-full.png"
# A second cursor on the line below (Ctrl+Alt+Down): no note.
Send-Keys "^%{DOWN}" 700; Away
$two = Lines-Region 1 2 "r2-note-two-cursors.png"
Full-Shot "r2-note-two-cursors-full.png"
$twoWide = Lines-Region 1 3
$d1 = Differ $one $two
Check "008 AC-19 two cursors: the note is gone ($d1 px differ)" ($d1 -gt $BIG)
# Esc goes back to one cursor: the note again (shows that the comparison sees the note at
# all). Lines 1-3: the cursor kept may be either of the two.
Send-Keys "{ESC}" 700; Away
$back = Lines-Region 1 3 "r3-note-back.png"
$d2 = Differ $back $twoWide
Check "008 AC-19 back to one cursor: the note is shown again ($d2 px differ)" ($d2 -gt $BIG)
# A word suggestion in the empty cell of line 5: no note while it is shown; Esc turns the
# suggestion down and the note comes.
Send-Keys "^{END}" 300; Send-Keys "{HOME}" 200; Send-Keys "{RIGHT}{RIGHT}" 300; Send-Keys "Ea" 800; Away
$sugg = Lines-Region 3 4 "r4-note-with-suggestion.png"
Full-Shot "r4-note-with-suggestion-full.png"
Send-Keys "{ESC}" 800; Away
$after = Lines-Region 3 4 "r5-note-after-esc.png"
Full-Shot "r5-note-after-esc-full.png"
$d3 = Differ $sugg $after
Check "008 AC-19 no note while a word is suggested, the note after Esc ($d3 px differ)" ($d3 -gt $BIG)

"--- SPEC-017 AC-5 and AC-19: word suggestion ---"
Send-Keys "^2" 600; Send-Keys "^{END}" 300; Send-Keys "Ea" 600; Away
Full-Shot "r6-suggestion.png"
# A click at the end of line 1: the suggestion of line 2 goes; Tab there indents (a kept
# suggestion would take Tab and put its word into line 2). The q keeps the indent from the
# line end trimming of Ctrl+S.
Click-At 600 45; Away
Full-Shot "r7-after-click.png"
Send-Keys "{TAB}" 400; Send-Keys "q" 300
Expect "017 AC-5 a mouse click removes the suggestion (Tab indents, the word is not put in)" (Saved 2) (Lines "EasyNote    q" "Ea")
# Three candidates, then Ctrl+Shift+Tab: no tab switch and nothing else (spec 3.x: "Ctrl+Shift+Tab은
# 아무 일도 하지 않는다"; only Ctrl+Tab takes the shown candidate).
Send-Keys "^{END}" 300; Send-Keys "{ENTER}" 300; Send-Keys "Eagle Earnest" 300; Send-Keys "{ENTER}" 300; Send-Keys "ea" 700; Away
Full-Shot "r8-three-candidates.png"
Send-Keys "^+{TAB}" 600; Send-Keys "!" 300
$last = ((Saved 2) -split $LF)[-1]
Check "017 AC-19 Ctrl+Shift+Tab does nothing and stays on the tab ($last)" ($last -ceq "ea!")
Check "017 AC-19 tab 1 got nothing" (-not (Tab 1).Contains("!"))

"--- SPEC-015 AC-14: Alt+Down and Alt+Up in the find box ---"
Send-Keys "^3" 600; Send-Keys "^{HOME}" 300
Send-Keys "^f" 600; Paste-Field "appl"; Away
$findOnly = Find-Region "r10-find-only.png"
Send-Keys "%{DOWN}" 600; Paste-Field "pear"; Away
$expanded = Find-Region "r11-replace-row.png"
Full-Shot "r11-replace-row-full.png"
$d4 = Differ $findOnly $expanded
Check "015 AC-14 Alt+Down opens the replace row ($d4 px differ)" ($d4 -gt $SMALL)
# Alt+Up: the row folds and the keys go to the find field again ("appl" + "e").
Send-Keys "%{UP}" 600; Send-Keys "{END}" 200; Send-Keys "e" 500; Away
$folded = Find-Region "r12-folded.png"
$d5 = Differ $expanded $folded
Check "015 AC-14 Alt+Up folds the replace row ($d5 px differ)" ($d5 -gt $SMALL)
# Alt+Down again: replace all with what the two fields hold now.
Send-Keys "%{DOWN}" 500; Send-Keys "^%{ENTER}" 700
Send-Keys "{ESC}" 500
Expect "015 AC-14 the replace field kept pear, the find field got the e (apple -> pear everywhere)" (Saved 3) (Lines "plain pear text" "**pear** x" "end")
# Ctrl+H marks the line and opens no find box: the next key goes into the text.
Send-Keys "^z" 500; Send-Keys "^{HOME}" 300; Send-Keys "^h" 700; Away
Full-Shot "r13-ctrl-h.png"
Send-Keys "w" 300
Expect "015 AC-14 Ctrl+H opens no find box (the key goes into the text)" (Saved 3) (Lines "wplain apple text" "**apple** x" "end")
Check "015 AC-14 Ctrl+H marked the line" ((Tab-State 3).marks.Count -eq 1)

"--- SPEC-036 AC-10: the emphasis button is off after a restart ---"
# On: replace all touches only the emphasised apple (as in find-emphasis.ps1 AC-6).
Send-Keys "^4" 600; Send-Keys "^{HOME}" 300; Send-Keys "^f" 600; Paste-Field "apple"
Click-FromRight 124 47; Away
Full-Shot "r14-emphasis-on.png"
Send-Keys "^f" 400; Send-Keys "%{DOWN}" 500; Paste-Field "pear"; Send-Keys "^%{ENTER}" 700; Send-Keys "{ESC}" 500
Expect "036 AC-10 before the restart the button is on (only **apple** replaced)" (Saved 4) (Lines "plain apple text" "**pear** x" "end")
Send-Keys "^z" 500; Send-Keys "^s" 600
Expect "036 AC-10 undone before the restart" (Tab 4) (Lines "plain apple text" "**apple** x" "end")
Close-App
Start-Sleep -Milliseconds 1500
$ms = Start-App; "restart: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front after the restart - aborting"; Close-App; Hide-Backdrop; exit 1 }
Send-Keys "^4" 600; Send-Keys "^{HOME}" 300; Send-Keys "^f" 600; Paste-Field "apple"; Away
Full-Shot "r15-after-restart.png"
Send-Keys "%{DOWN}" 500; Paste-Field "pear"; Send-Keys "^%{ENTER}" 700; Send-Keys "{ESC}" 500
Expect "036 AC-10 after the restart the button is off (every apple replaced)" (Saved 4) (Lines "plain pear text" "**pear** x" "end")

"--- SPEC-003 AC-6: the cancel button of the repair preview ---"
Send-Keys "^5" 600; Send-Keys "^{HOME}" 300
Click-FromCorner 166 11; Away
Full-Shot "r16-repair-preview.png"
# The focus starts on 적용; Tab goes to 취소, Enter presses it (its own click handler).
Send-Keys "{TAB}" 300; Send-Keys "{ENTER}" 600; Away
Full-Shot "r17-repair-cancelled.png"
Send-Keys "^{END}" 200; Send-Keys "z" 300
Expect "003 AC-6 취소: the window closed, the text is unchanged and has the focus" (Saved 5) ($broken + "z")

"--- SPEC-041 AC-5: the close button of the about window ---"
Send-Keys "^1" 600; Send-Keys "^{END}" 300
$before = Saved 1
Send-Keys "^+p" 600; Send-Keys "patch" 500; Send-Keys "{ENTER}" 900; Away
Full-Shot "r19-patch-log.png"
# The change log window is 520 x 440, in the middle of the text area (top 31, bottom 22 px
# of status bar); its × is at the top right inside 16 px of padding.
$c = Client; $cx = $c.W / 2; $cy = 31 + ($c.H - 53) / 2
$o = New-Object W+POINT; [void][W]::ClientToScreen($script:p.MainWindowHandle, [ref]$o); $s = Scale
[void][W]::SetCursorPos([int]($o.X + ($cx + 260 - 29) * $s), [int]($o.Y + ($cy - 220 + 27) * $s)); Start-Sleep -Milliseconds 500
Full-Shot "r20-hover-close.png"
Click-At ($cx + 260 - 29) ($cy - 220 + 27); Away
Full-Shot "r21-closed.png"
Send-Keys "k" 300
$t = Saved 1
Check "041 AC-5 × closes the window, the focus is in the text, nothing else changed" ($t -ceq ($before + "k"))
if ($t -cne ($before + "k")) {
  "  (× missed: closing with Esc to go on)"
  Send-Keys "{ESC}" 500
}

Close-App; Hide-Backdrop
if ($clip) { [Windows.Forms.Clipboard]::SetText($clip) } else { [Windows.Forms.Clipboard]::Clear() }
