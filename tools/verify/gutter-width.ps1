# Scenario (SPEC-051): the line number column keeps one width (four digits), long documents
# get smaller numbers, and marks and pins run through the fold column.
# Widths and colours are read from the pixels of the window (opaque background), line counts
# and folds from the saved tabs and session.json.
# Start through run.ps1. Takes the mouse and the keyboard for about four minutes.
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")

$utf8 = New-Object Text.UTF8Encoding($false)
$LF = [string][char]10
function Numbered($from, $to) { ($from..$to | ForEach-Object { "WWWW $_" }) -join $LF }
Seed-Tab 1 (Numbered 1 9)
Seed-Tab 2 (Numbered 1 9999)
Seed-Tab 3 (Numbered 1 12000)
Seed-Tab 4 "WWWW only"
Seed-Tab 5 (("WWWW head A", "a2", "a3", "---", "WWWW head B", "b6") -join $LF)
[IO.File]::WriteAllText((Join-Path $dir "session.json"), '{"version":1,"settings":{"glass":false}}', $utf8)
$clipBefore = Get-Clipboard -Raw

function Scale { [W]::GetDpiForWindow($script:p.MainWindowHandle) / 96.0 }
function Client { $h = $script:p.MainWindowHandle; $c = New-Object W+RECT; [void][W]::GetClientRect($h, [ref]$c); $s = Scale; @{ W = $c.R / $s; H = $c.B / $s } }
function Point-At($x, $y) {
  $o = New-Object W+POINT; [void][W]::ClientToScreen($script:p.MainWindowHandle, [ref]$o); $s = Scale
  [void][W]::SetCursorPos([int]($o.X + $x * $s), [int]($o.Y + $y * $s)); Start-Sleep -Milliseconds 60
  [W]::mouse_event(0x0001, 1, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 30
  [W]::mouse_event(0x0001, -1, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 200
}
function Press { [W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 60; [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero) }
function Click-At($x, $y) { Point-At $x $y; Press; Start-Sleep -Milliseconds 500 }
function Away { [void][W]::SetCursorPos(1300, 980); Start-Sleep -Milliseconds 300 }
# Lines are 1.5 x the font size high; the first one starts 4 px under the tab bar (31 px).
$script:lh = 21
function Line-Y($n) { 35 + $script:lh * ($n - 0.5) }
function Saved($n) { Send-Keys "^s" 700; Tab $n }
function Line-Count($n) { ((Saved $n) -split $LF).Count }
function Folds-Of($n) {
  Send-Keys "^s" 600
  $tab = ([IO.File]::ReadAllText((Join-Path $dir "session.json")) | ConvertFrom-Json).tabs | Where-Object { $_.id -eq $n }
  if ($null -eq $tab -or $null -eq $tab.PSObject.Properties["folds"]) { "<none>" } else { @($tab.folds) -join "," }
}
function Paste($text) { Set-Clipboard -Value $text; Send-Keys "^v" 900 }
function Go-Line($n) { Send-Keys "^g" 400; Send-Keys "$n{ENTER}" 600 }
function Expect($label, $actual, $expected) {
  $ok = $actual -ceq $expected
  Check $label $ok
  if (-not $ok) { "  got: $actual"; "  expected: $expected" }
}
function Near($label, $actual, $expected, $tolerance) {
  $ok = [Math]::Abs($actual - $expected) -le $tolerance
  Check $label $ok
  if (-not $ok) { "  got: $actual"; "  expected: $expected (+/- $tolerance)" }
}
function Grab {
  $h = $script:p.MainWindowHandle
  $c = New-Object W+RECT; [void][W]::GetClientRect($h, [ref]$c)
  $o = New-Object W+POINT; [void][W]::ClientToScreen($h, [ref]$o)
  $bmp = New-Object Drawing.Bitmap $c.R, $c.B
  $g = [Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen($o.X, $o.Y, 0, 0, $bmp.Size); $g.Dispose()
  $bmp
}
function Lum($c) { ($c.R + $c.G + $c.B) / 3 }
function Dist($a, $b) { [Math]::Abs($a.R - $b.R) + [Math]::Abs($a.G - $b.G) + [Math]::Abs($a.B - $b.B) }
function Px($bmp, $x, $y) { $s = Scale; $bmp.GetPixel([int]($x * $s), [int]($y * $s)) }
# Where the text of a line starts (CSS px): the first bright pixel of "WWWW" from the left.
function Text-Left($bmp, $n) {
  $s = Scale; $y0 = [int]((Line-Y $n) * $s - 5 * $s); $y1 = [int]((Line-Y $n) * $s + 5 * $s)
  for ($px = 0; $px -lt [int](300 * $s); $px++) { for ($py = $y0; $py -le $y1; $py++) {
    if ((Lum ($bmp.GetPixel($px, $py))) -gt 170) { return [Math]::Round($px / $s, 1) }
  } }
  -1
}
# The box of the line number pixels in a part of the gutter (CSS px), or $null.
function Number-Box($bmp, $x0, $x1, $y0, $y1) {
  $s = Scale; $l = 99999; $r = -1; $t = 99999; $b = -1
  for ($py = [int]($y0 * $s); $py -lt [int]($y1 * $s); $py++) { for ($px = [int]($x0 * $s); $px -lt [int]($x1 * $s); $px++) {
    if ((Lum ($bmp.GetPixel($px, $py))) -gt 60) {
      if ($px -lt $l) { $l = $px }; if ($px -gt $r) { $r = $px }; if ($py -lt $t) { $t = $py }; if ($py -gt $b) { $b = $py }
    }
  } }
  if ($r -lt 0) { return $null }
  @{ L = [Math]::Round($l / $s, 1); R = [Math]::Round(($r + 1) / $s, 1); H = [Math]::Round(($b - $t + 1) / $s, 1); T = [Math]::Round($t / $s, 1) }
}
# The top of the "WWWW" glyphs of a line (CSS px).
function Text-Top($bmp, $n, $x) {
  $s = Scale
  for ($py = [int](((Line-Y $n) - $script:lh / 2) * $s); $py -lt [int](((Line-Y $n) + $script:lh / 2) * $s); $py++) {
    for ($px = [int]($x * $s); $px -lt [int](($x + 30) * $s); $px++) { if ((Lum ($bmp.GetPixel($px, $py))) -gt 170) { return [Math]::Round($py / $s, 1) } }
  }
  -1
}
function Measure-Left($n) { Away; Start-Sleep -Milliseconds 300; $g = Grab; $x = Text-Left $g $n; $g.Dispose(); $x }

Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }
Away
$c = Client; $H = $c.H

try {
"--- AC-1: 9, 10, 100 and 1000 lines start the text at the same place ---"
Send-Keys "^1" 600; Send-Keys "^{HOME}" 200; Send-Keys "{END}" 300
$x9 = Measure-Left 2; "text starts at $x9 px (9 lines)"
Send-Keys "^{END}" 200; Paste ($LF + (Numbered 10 10)); Send-Keys "^{HOME}" 200; Send-Keys "{END}" 300
Expect "051 AC-1 tab 1 has 10 lines" (Line-Count 1) 10
Expect "051 AC-1 10 lines: same start" (Measure-Left 2) $x9
Send-Keys "^{END}" 200; Paste ($LF + (Numbered 11 100)); Send-Keys "^{HOME}" 200; Send-Keys "{END}" 300
Expect "051 AC-1 tab 1 has 100 lines" (Line-Count 1) 100
Expect "051 AC-1 100 lines: same start" (Measure-Left 2) $x9
Send-Keys "^{END}" 200; Paste ($LF + (Numbered 101 1000)); Send-Keys "^{HOME}" 200; Send-Keys "{END}" 300
Expect "051 AC-1 tab 1 has 1000 lines" (Line-Count 1) 1000
Expect "051 AC-1 1000 lines: same start" (Measure-Left 2) $x9
Away; Full-Shot "g1-1000-lines.png"

"--- AC-2: a 1-line tab and a 9999-line tab ---"
Send-Keys "^4" 600; Send-Keys "{END}" 300
Expect "051 AC-2 1 line: same start" (Measure-Left 1) $x9
Send-Keys "^2" 600; Send-Keys "^{HOME}" 200; Send-Keys "{END}" 300
Expect "051 AC-2 9999 lines: same start" (Measure-Left 2) $x9
Send-Keys "^{END}" 600; Away; $g = Grab; Full-Shot "g2-9999-end.png"
$n4 = Number-Box $g 0 ($x9 - 6) 40 ($H - 40); $g.Dispose()
"four-digit numbers: $($n4.L)..$($n4.R) px, $($n4.H) px high"
Check "051 AC-2 9999: the digits start after the left padding (not cut off)" ($n4.L -ge 5)
Check "051 AC-2 9999: the digits end before the fold column (not cut off)" ($n4.R -le $x9 - 20)
Check "051 AC-2 9999: four digits wide" (($n4.R - $n4.L) -ge 25)

"--- AC-4: 12000 lines - same width, smaller numbers ---"
Send-Keys "^4" 600; Send-Keys "{END}" 300; Away; $g = Grab
$one4 = Number-Box $g 0 ($x9 - 20) ((Line-Y 1) - 10) ((Line-Y 1) + 10); $g.Dispose()
Send-Keys "^1" 600; Send-Keys "^{HOME}" 200; Send-Keys "{END}" 300; Away; $g = Grab
$top1 = Text-Top $g 2 $x9; $g.Dispose()
Send-Keys "^3" 600; Send-Keys "^{HOME}" 200; Send-Keys "{END}" 300; Away; $g = Grab
Expect "051 AC-4 12000 lines: same start" (Text-Left $g 2) $x9
$one3 = Number-Box $g 0 ($x9 - 20) ((Line-Y 1) - 10) ((Line-Y 1) + 10)
Expect "051 AC-4 12000 lines: the text line is where it is in other tabs" (Text-Top $g 2 $x9) $top1
$g.Dispose(); Full-Shot "g3-12000-top.png"
$ratio = [Math]::Round($one3.H / $one4.H, 2); "digit '1': $($one4.H) px at full size, $($one3.H) px in 12000 lines (x$ratio)"
Check "051 AC-4 the numbers are smaller (about 4/5)" ($ratio -ge 0.7 -and $ratio -le 0.9)
Send-Keys "^{END}" 600; Away; $g = Grab; Full-Shot "g4-12000-end.png"
$n5 = Number-Box $g 0 ($x9 - 6) 40 ($H - 40); $g.Dispose()
"five-digit numbers: $($n5.L)..$($n5.R) px"
Check "051 AC-4 12000: the digits start after the left padding (not cut off)" ($n5.L -ge 5)
Check "051 AC-4 12000: the digits end before the fold column (not cut off)" ($n5.R -le $x9 - 20)
Near "051 AC-4 12000: five small digits as wide as four full ones" ($n5.R - $n5.L) ($n4.R - $n4.L) 4

"--- AC-8: the pinned band of a 12000-line tab ---"
Go-Line 11000; Send-Keys "^m" 600; Send-Keys "^{END}" 800; Away; $g = Grab; Full-Shot "g5-band-12000.png"
$band = Number-Box $g 0 ($x9 - 6) 33 50
$rows = Number-Box $g 0 ($x9 - 6) 70 ($H - 40); $g.Dispose()
"band number: $($band.L)..$($band.R) px, $($band.H) px high; text numbers: ..$($rows.R) px, $($rows.H) px high"
Check "051 AC-8 the band shows a number" ($null -ne $band)
Check "051 AC-8 the band number is not cut off on the left" ($band.L -ge 5)
Near "051 AC-8 the band number ends where the line numbers end" $band.R $rows.R 1.5
Near "051 AC-8 the band number is as small as the line numbers" $band.H $one3.H 1.5

"--- AC-4: back under 10000 lines, back to full size ---"
Go-Line 10000; Send-Keys "^+{END}" 300; Send-Keys "{DELETE}" 500; Send-Keys "{BACKSPACE}" 600
Expect "051 AC-4 tab 3 has 9999 lines" (Line-Count 3) 9999
Send-Keys "^{HOME}" 300; Send-Keys "{END}" 300; Away; $g = Grab
$back = Number-Box $g 0 ($x9 - 20) ((Line-Y 1) - 10) ((Line-Y 1) + 10); $g.Dispose()
Near "051 AC-4 9999 lines: the digit '1' is full size again" $back.H $one4.H 1

"--- AC-3: Ctrl++ twice widens the column with the font ---"
Send-Keys "^1" 600; Send-Keys "^=" 500; Send-Keys "^=" 900; $script:lh = 24
Send-Keys "^{HOME}" 200; Send-Keys "{END}" 300
$x16 = Measure-Left 2; "text starts at $x16 px at 16 px (1000 lines)"
Away; Full-Shot "g6-font-16.png"
Send-Keys "^4" 600; Send-Keys "{END}" 300
Expect "051 AC-3 16 px: a 1-line tab starts at the same place" (Measure-Left 1) $x16
Near "051 AC-3 the column grew with the font (4 digits x 2/14)" ($x16 - $x9) (4 * 8.4 * 2 / 14) 1.5
Send-Keys "^-" 500; Send-Keys "^-" 900; $script:lh = 21
Send-Keys "^1" 600; Send-Keys "^{HOME}" 200; Send-Keys "{END}" 300
Expect "051 AC-3 back to 14 px: back to the first start" (Measure-Left 2) $x9

"--- AC-5: a marked line is painted through the fold column ---"
Send-Keys "^{HOME}" 200; Send-Keys "{DOWN}{DOWN}" 200; Send-Keys "^h" 500; Send-Keys "^{HOME}" 400; Away
$g = Grab; Full-Shot "g7-marked.png"
$y = Line-Y 3; $fold = $x9 - 6 - 6
$num = Px $g 4 $y; $col = Px $g $fold $y; $body = Px $g ($x9 + 300) $y; $bg = Px $g $fold (Line-Y 4)
"number $num, fold column $col, text line $body, plain $bg"
Check "051 AC-5 the fold column has the number colour" ((Dist $num $col) -le 24)
Check "051 AC-5 the fold column is not the plain background" ((Dist $col $bg) -gt 30)
Check "051 AC-5 the text line is coloured, fainter than the number" ((Dist $body $bg) -gt 6 -and (Dist $body $bg) -lt (Dist $num $bg))
$s = Scale; $gap = 0
for ($px = [int](2 * $s); $px -lt [int](($x9 - 1) * $s); $px++) { if ((Dist ($g.GetPixel($px, [int]($y * $s))) $bg) -le 12) { $gap++ } }
Expect "051 AC-5 no plain pixel between the number and the text" $gap 0
$g.Dispose()

"--- AC-6: the lines of a pinned line run through the fold column ---"
Send-Keys "^{HOME}" 200; Send-Keys "{DOWN}{DOWN}{DOWN}{DOWN}" 200; Send-Keys "^m" 600; Send-Keys "^{HOME}" 400; Away
$g = Grab; Full-Shot "g8-pinned.png"
$bg = Px $g $fold (Line-Y 7)
function Edge-Strength($x, $yEdge) {
  $best = 0
  for ($py = [int](($yEdge - 2) * $s); $py -le [int](($yEdge + 2) * $s); $py++) { $d = Dist ($g.GetPixel([int]($x * $s), $py)) $bg; if ($d -gt $best) { $best = $d } }
  $best
}
$top = 35 + 21 * 4; $bottom = 35 + 21 * 5
foreach ($place in @(@{ Name = "number"; X = 4 }, @{ Name = "fold column"; X = $fold }, @{ Name = "text"; X = $x9 + 300 })) {
  Check ("051 AC-6 line above, " + $place.Name) ((Edge-Strength $place.X $top) -gt 20)
  Check ("051 AC-6 line below, " + $place.Name) ((Edge-Strength $place.X $bottom) -gt 20)
}
# The device row where the line above is strongest in the fold column, followed to the text.
$best = 0; $row = 0
for ($py = [int](($top - 2) * $s); $py -le [int](($top + 2) * $s); $py++) { $d = Dist ($g.GetPixel([int]($fold * $s), $py)) $bg; if ($d -gt $best) { $best = $d; $row = $py } }
$gap = 0
for ($px = [int](2 * $s); $px -lt [int](($x9 + 200) * $s); $px++) { if ((Dist ($g.GetPixel($px, $row)) $bg) -le 10) { $gap++ } }
Expect "051 AC-6 the line above has no gap from the number to the text" $gap 0
$g.Dispose()

"--- AC-7: a marked and pinned head still folds with its button ---"
Send-Keys "^5" 600; Send-Keys "^{HOME}" 200; Send-Keys "^h" 400; Send-Keys "^m" 600
Click-At 300 (Line-Y 2)
Point-At 25 (Line-Y 1); Full-Shot "g9-head-hover.png"
Click-At $fold (Line-Y 1); Away
Expect "051 AC-7 the button folds the marked head" (Folds-Of 5) "1"
Full-Shot "g10-head-folded.png"
Click-At $fold (Line-Y 1); Away
Expect "051 AC-7 the button again unfolds it" (Folds-Of 5) ""
}
finally {
  Close-App; Hide-Backdrop
  if ($null -ne $clipBefore) { Set-Clipboard -Value $clipBefore }
}
