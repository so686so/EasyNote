# Scenario (SPEC-008 AC-19): the note of a table shows with one cursor only, and not while a
# word is suggested. Judged by comparing screen regions, and captured.
# Start through run.ps1. Takes the mouse and the keyboard for about half a minute.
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

Close-App; Hide-Backdrop
if ($clip) { [Windows.Forms.Clipboard]::SetText($clip) } else { [Windows.Forms.Clipboard]::Clear() }
