# Scenario (SPEC-015 AC-14): Alt+Down and Alt+Up open and fold the replace row of the find box;
# Ctrl+H marks the line and opens no find box. Screen regions and the saved tab.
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

Close-App; Hide-Backdrop
if ($clip) { [Windows.Forms.Clipboard]::SetText($clip) } else { [Windows.Forms.Clipboard]::Clear() }
