# Scenario (SPEC-044): the ring of actions around the mouse while Ctrl is held. The ring is
# read from the pixels of the window, what it did from the saved tabs and the session file.
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")
Add-Type @'
using System; using System.Runtime.InteropServices;
public static class K {
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  public static void Down(byte vk, byte scan) { keybd_event(vk, scan, 0, UIntPtr.Zero); }
  public static void Up(byte vk, byte scan) { keybd_event(vk, scan, 2, UIntPtr.Zero); }
}
'@
$LF = [string][char]10
$work = Join-Path $ShotDir "radial-files"
Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force $work | Out-Null
$F = Join-Path $work "linked.md"
$fileText = "# File heading" + $LF + "file line" + $LF
[IO.File]::WriteAllText($F, $fileText, (New-Object Text.UTF8Encoding($false)))
# 9,000 lines (AC-2): a long memo below the 10,000 lines that turn a memo tab yellow (SPEC-055), without a line break at the end.
$sb = New-Object Text.StringBuilder
for ($i = 1; $i -le 9000; $i++) { [void]$sb.Append(("line {0:D5} abcdefghijkl" -f $i)); if ($i -lt 9000) { [void]$sb.Append($LF) } }
$long = $sb.ToString()
Seed-Tab 1 $long
Seed-Tab 2 $fileText
$tabs = @('{"id":1}', ('{"id":2,"link":{"path":' + (ConvertTo-Json $F) + ',"eol":"lf","bom":false,"encoding":"utf8"}}'), '{"id":3}', '{"id":4}', '{"id":5}') -join ","
[IO.File]::WriteAllText((Join-Path $dir "session.json"), ('{"version":1,"activeTab":1,"tabs":[' + $tabs + ']}'), (New-Object Text.UTF8Encoding($false)))

function Scale { [W]::GetDpiForWindow($script:p.MainWindowHandle) / 96.0 }
function Client { $h = $script:p.MainWindowHandle; $c = New-Object W+RECT; [void][W]::GetClientRect($h, [ref]$c); $s = Scale; @{ W = $c.R / $s; H = $c.B / $s } }
# Puts the mouse on a point of the client area (CSS px) and nudges it, so that the page hears of it.
function Point-At($x, $y) {
  $o = New-Object W+POINT; [void][W]::ClientToScreen($script:p.MainWindowHandle, [ref]$o); $s = Scale
  [void][W]::SetCursorPos([int]($o.X + $x * $s), [int]($o.Y + $y * $s)); Start-Sleep -Milliseconds 60
  [W]::mouse_event(0x0001, 1, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 30
  [W]::mouse_event(0x0001, -1, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 160
}
function Saved($n) { Send-Keys "^s" 900; Tab $n }
function Preview-Open { [IO.File]::ReadAllText((Join-Path $dir "session.json")) -match '"preview"\s*:\s*\{\s*"open"\s*:\s*true' }
function Grab {
  $h = $script:p.MainWindowHandle
  $c = New-Object W+RECT; [void][W]::GetClientRect($h, [ref]$c)
  $o = New-Object W+POINT; [void][W]::ClientToScreen($h, [ref]$o)
  $bmp = New-Object Drawing.Bitmap $c.R, $c.B
  $g = [Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen($o.X, $o.Y, 0, 0, $bmp.Size); $g.Dispose()
  $bmp
}
function Box($bmp, $x, $y, $w, $h) {
  $s = Scale
  $l = [Math]::Max(0, [int]($x * $s)); $t = [Math]::Max(0, [int]($y * $s))
  @{ L = $l; T = $t; R = [Math]::Min($bmp.Width, [int](($x + $w) * $s)); B = [Math]::Min($bmp.Height, [int](($y + $h) * $s)) }
}
function Pixel-Diff($a, $z, $x, $y, $w, $h) {
  $b = Box $a $x $y $w $h; $n = 0
  for ($py = $b.T; $py -lt $b.B; $py++) { for ($px = $b.L; $px -lt $b.R; $px++) {
    $c = $a.GetPixel($px, $py); $d = $z.GetPixel($px, $py)
    if (([Math]::Abs($c.R - $d.R) + [Math]::Abs($c.G - $d.G) + [Math]::Abs($c.B - $d.B)) -gt 24) { $n++ }
  } }
  $n
}
# The colours are told by their hue: this monitor is colour-managed (see mode-hints.ps1).
function Look($bmp, $x, $y, $w, $h) {
  $b = Box $bmp $x $y $w $h; $n = @{ blue = 0; green = 0 }
  for ($py = $b.T; $py -lt $b.B; $py++) { for ($px = $b.L; $px -lt $b.R; $px++) {
    $c = $bmp.GetPixel($px, $py)
    if ($c.GetSaturation() -ge 0.22 -and $c.GetBrightness() -ge 0.2 -and $c.GetBrightness() -le 0.85) {
      $hue = $c.GetHue(); if ($hue -ge 195 -and $hue -le 245) { $n.blue++ } elseif ($hue -ge 95 -and $hue -le 160) { $n.green++ }
    }
  } }
  if ($n.blue -ge 40) { "blue" } elseif ($n.green -ge 40) { "green" } else { "none" }
}
# The box that explains a slice is dark and grey; the tint around it is bluish (or greenish).
# Read from its top padding, where there is no text: y is the middle of the box.
function Is-Card($bmp, $y) {
  $b = Box $bmp ($W / 2 - 100) ($y - 60) 12 5; $sum = 0; $n = 0
  for ($py = $b.T; $py -lt $b.B; $py++) { for ($px = $b.L; $px -lt $b.R; $px++) { $c = $bmp.GetPixel($px, $py); $sum += [Math]::Max($c.B, $c.G) - $c.R; $n++ } }
  ($sum / [Math]::Max($n, 1)) -lt 10
}
function Ctrl-Down { [K]::Down(0x11, 0x1D) }
function Ctrl-Up { [K]::Up(0x11, 0x1D) }
function Go-Middle { Send-Keys "^g" 500; Send-Keys "4500" 300; Send-Keys "{ENTER}" 600 }
# Holds Ctrl with the mouse on a point, moves by an offset, lets go.
function Pick($x, $y, $dx, $dy, $shot) {
  # From a few pixels away: a nudge that ends where the mouse already was is no move to the page.
  Point-At ($x + 9) ($y + 9); Point-At $x $y; Ctrl-Down; Start-Sleep -Milliseconds 800
  if ($dx -ne 0 -or $dy -ne 0) { Point-At ($x + $dx) ($y + $dy) }
  if ($shot) { Full-Shot $shot }
  $script:held = Grab
  Ctrl-Up
}

Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }
$c = Client; $W = $c.W; $H = $c.H
# Away from the middle of the text: the box that explains a slice lies there, over the ring.
$PX = 800; $PY = 520
# Text right of the first letters of each line (the blinking cursor is left of it).
# (Not the lowest part: toasts come up there.)
function Text-Diff($a, $z) { Pixel-Diff $a $z 120 40 200 ($H - 220) }
function Ring-Diff($a, $z, $x, $y, $r) { Pixel-Diff $a $z ($x - $r) ($y - $r) (2 * $r) (2 * $r) }

"--- AC-1, AC-7: the ring comes up after 0.25 s when the mouse was just moved ---"
Go-Middle; Point-At $PX $PY; $base = Grab
Ctrl-Down; Start-Sleep -Milliseconds 180; $early = Grab
Start-Sleep -Milliseconds 700; $ring = Grab; Full-Shot "radial-full.png"
Ctrl-Up; Start-Sleep -Milliseconds 500; $after = Grab
Check "044 AC-7 nothing in the first 0.2 s ($(Ring-Diff $base $early $PX $PY 70))" ((Ring-Diff $base $early $PX $PY 70) -eq 0)
$n = Ring-Diff $base $ring $PX $PY 70
Check "044 AC-1 a ring around the mouse ($n px)" ($n -gt 3000)
Point-At $PX $PY; Ctrl-Down; Start-Sleep -Milliseconds 330; $quick = Grab; Ctrl-Up; Start-Sleep -Milliseconds 400
Check "044 AC-1 it is there 0.33 s after Ctrl went down, before the hints ($(Ring-Diff $base $quick $PX $PY 70))" (((Ring-Diff $base $quick $PX $PY 70) -gt 3000) -and ((Pixel-Diff $base $quick ($W - 260) 35 250 26) -eq 0))

"--- AC-12: after a pause of the mouse, the outline after 1 s ---"
Start-Sleep -Milliseconds 3300
Ctrl-Down; Start-Sleep -Milliseconds 750; $wait = Grab
Start-Sleep -Milliseconds 550; $line = Grab; Full-Shot "radial-outline.png"
Point-At ($PX + 4) $PY; $whole = Grab
Ctrl-Up; Start-Sleep -Milliseconds 400
$n1 = Ring-Diff $base $wait $PX $PY 70; $n2 = Ring-Diff $base $line $PX $PY 70; $n3 = Ring-Diff $base $whole $PX $PY 70
Check "044 AC-12 nothing 0.75 s after Ctrl went down ($n1)" ($n1 -eq 0)
Check "044 AC-12 the outline alone after 1 s ($n2 px, the whole ring $n3 px)" (($n2 -gt 100) -and ($n2 -lt $n3 / 2))
Check "044 AC-12 the rest once the mouse moves ($n3)" ($n3 -gt 3000)
Check "044 AC-1 on all four sides" (((Pixel-Diff $base $ring ($PX - 10) ($PY - 60) 20 30) -gt 100) -and ((Pixel-Diff $base $ring ($PX + 30) ($PY - 10) 30 20) -gt 100) -and ((Pixel-Diff $base $ring ($PX - 10) ($PY + 30) 20 30) -gt 100) -and ((Pixel-Diff $base $ring ($PX - 60) ($PY - 10) 30 20) -gt 100))
Check "044 AC-1 the hole in the middle is empty" ((Pixel-Diff $base $ring ($PX - 12) ($PY - 12) 24 24) -eq 0)
Check "044 AC-4 Ctrl let go without moving: the ring is gone and nothing moved" (((Ring-Diff $base $after $PX $PY 70) -eq 0) -and ((Text-Diff $base $after) -eq 0))
Ctrl-Down; Start-Sleep -Milliseconds 60; [K]::Down(0x43, 0x2E); Start-Sleep -Milliseconds 40; [K]::Up(0x43, 0x2E)
Start-Sleep -Milliseconds 700; $held = Grab; Ctrl-Up; Start-Sleep -Milliseconds 300
Check "044 AC-7 no ring on Ctrl+C with Ctrl kept down" ((Ring-Diff $base $held $PX $PY 70) -eq 0)

"--- AC-2: to the top and to the bottom ---"
Pick $PX $PY 0 -45 "radial-top-picked.png"
Start-Sleep -Milliseconds 300; $a = Grab; Start-Sleep -Milliseconds 700; $z = Grab; Full-Shot "radial-at-top.png"
Check "044 AC-6 the slice under the mouse is blue on a memo tab" ((Look $script:held ($PX - 30) ($PY - 64) 60 38) -eq "blue")
Check "044 AC-13 the text area is tinted while a slice is picked ($(Pixel-Diff $base $script:held 700 100 200 100))" ((Pixel-Diff $base $script:held 700 100 200 100) -gt 15000)
Check "044 AC-13 the box is in the middle of the text, also with the ring there" ((Is-Card $script:held (31 + ($H - 53) / 2)) -and -not (Is-Card $script:held (31 + ($H - 53) * 0.8)))
Check "044 AC-14 a toast after the slice ran ($(Pixel-Diff $base $z 20 ($H - 80) 120 30))" ((Pixel-Diff $base $z 20 ($H - 80) 120 30) -gt 100)
Check "044 AC-2 50,000 lines: the view moved and stands still 0.3 s after Ctrl was let go" (((Text-Diff $base $a) -gt 0) -and ((Text-Diff $a $z) -eq 0))
Send-Keys "T" 300
Check "044 AC-2 top slice: the cursor is at the start of the text" ((Saved 1).StartsWith("Tline 00001"))
Send-Keys "{BS}" 300; Send-Keys "%{LEFT}" 600; Send-Keys "M" 300
Check "044 AC-2 Alt+Left returns to the place left" ((Saved 1).Contains("${LF}Mline 04500"))
Send-Keys "{BS}" 300
Pick $PX $PY 0 45 $null
Start-Sleep -Milliseconds 300; $a = Grab; Start-Sleep -Milliseconds 700; $z = Grab; Full-Shot "radial-at-bottom.png"
Check "044 AC-2 bottom slice: the view stands still 0.3 s after Ctrl was let go" ((Text-Diff $a $z) -eq 0)
Send-Keys "B" 300
Check "044 AC-2 bottom slice: the cursor is at the end of the text" ((Saved 1).EndsWith("abcdefghijklB"))
Send-Keys "{BS}" 300; Send-Keys "%{LEFT}" 600; Send-Keys "M" 300
Check "044 AC-2 Alt+Left returns from the bottom too" ((Saved 1).Contains("${LF}Mline 04500"))
Send-Keys "{BS}" 300

"--- AC-4, AC-5, AC-7: nothing runs ---"
Go-Middle; Point-At $PX $PY; $base = Grab
Pick $PX $PY 0 -120 $null; Start-Sleep -Milliseconds 600
Check "044 AC-4 let go outside the ring: nothing moved" ((Text-Diff $base (Grab)) -eq 0)
# AC-5 (SPEC-012): the right slice splits the screen, like the button.
Pick $PX $PY 45 0 "radial-split-lit.png"; Start-Sleep -Milliseconds 600
Check "044 AC-5 the split slice lights up in the mode colour" ((Look $script:held ($PX + 26) ($PY - 30) 38 60) -eq "blue")
$split = Grab
Check "044 AC-5 let go on the split slice: the screen is split in two, no preview ($(Pixel-Diff $base $split ($W / 2 - 20) 60 80 200))" (((Pixel-Diff $base $split ($W / 2 - 20) 60 80 200) -gt 0) -and -not (Preview-Open))
Send-Keys "^\" 700; Point-At $PX $PY; Start-Sleep -Milliseconds 300
Check "044 AC-5 Ctrl+\ ends the split: the screen is as before" ((Text-Diff $base (Grab)) -eq 0)
# SPEC-052 AC-4 (was SPEC-044 AC-7): a press in the hole takes the ring away and runs nothing.
Point-At $PX $PY; Ctrl-Down; Start-Sleep -Milliseconds 800; Point-At ($PX + 3) ($PY + 3)
[W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 50; [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 300
# The press puts the cursor there, so the screen is held against the one after Ctrl is let go.
$held = Grab; Ctrl-Up; Start-Sleep -Milliseconds 600; $after = Grab
Check "052 AC-4 a press in the hole takes the ring away ($(Pixel-Diff $after $held ($PX + 30) ($PY - 10) 30 20))" ((Pixel-Diff $after $held ($PX + 30) ($PY - 10) 30 20) -eq 0)
Send-Keys "K" 300
Check "052 AC-4 a press in the hole ran nothing (not at the top)" (-not (Saved 1).StartsWith("K"))
Send-Keys "^z" 300

"--- SPEC-052: a slice pressed and let go on runs ---"
function Mouse-Down { [W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 80 }
function Mouse-Up { [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 300 }
Go-Middle; Point-At $PX $PY; $base = Grab
Ctrl-Down; Start-Sleep -Milliseconds 800; Point-At $PX ($PY + 45); Start-Sleep -Milliseconds 300; $picked = Grab
Mouse-Down; Start-Sleep -Milliseconds 300; $pressed = Grab
# Against the picked slice (tint and box up), not the screen before Ctrl.
Check "052 AC-1 pressed only: nothing ran yet ($(Text-Diff $picked $pressed))" ((Text-Diff $picked $pressed) -eq 0)
# A real keyboard repeats the held Ctrl (about every 33 ms): it must not stop the scrolling.
Mouse-Up; for ($i = 0; $i -lt 15; $i++) { [K]::Down(0x11, 0x1D); Start-Sleep -Milliseconds 33 }
Start-Sleep -Milliseconds 100; $done = Grab; Full-Shot "radial-click-bottom.png"
Start-Sleep -Milliseconds 600; $still = Grab
Check "052 AC-2 Ctrl still down: the ring does not come back ($(Ring-Diff $base $still $PX $PY 70))" ((Pixel-Diff $base $still ($PX - 10) ($PY + 30) 20 30) -eq 0)
Ctrl-Up; Start-Sleep -Milliseconds 600
Check "052 AC-2 Ctrl let go afterwards: nothing more (the view stands)" ((Text-Diff $still (Grab)) -eq 0)
# At the end the scrollbar thumb reaches the bottom of its track (grey just above the status bar).
function Thumb-At-Bottom($bmp) {
  $b = Box $bmp ($W - 8) ($H - 30) 5 6; $n = 0
  for ($py = $b.T; $py -lt $b.B; $py++) { for ($px = $b.L; $px -lt $b.R; $px++) { $c = $bmp.GetPixel($px, $py); if ($c.R -ge 60 -and $c.R -le 140) { $n++ } } }
  $n -gt (($b.R - $b.L) * ($b.B - $b.T) / 2)
}
Check "052 AC-1 Ctrl held and repeating: the view reached the end (the scrollbar thumb at the bottom)" (Thumb-At-Bottom $done)
Send-Keys "B" 300
Check "052 AC-1 pressed and let go on the bottom slice: the cursor is at the end, not where the press was" ((Saved 1).EndsWith("abcdefghijklB"))
Send-Keys "{BS}" 300
Go-Middle; Point-At $PX $PY; $base = Grab
Ctrl-Down; Start-Sleep -Milliseconds 800; Point-At $PX ($PY + 45); Mouse-Down; Point-At ($PX + 2) ($PY + 2); Mouse-Up
$held = Grab; Ctrl-Up; Start-Sleep -Milliseconds 600
Check "052 AC-1b pressed on a slice, let go in the hole: the ring is gone" ((Pixel-Diff $base $held ($PX - 10) ($PY + 30) 20 30) -eq 0)
Check "052 AC-1b ...and nothing ran" ((Text-Diff $base (Grab)) -eq 0)
# The Alt ring: the lower half locks the tab (SPEC-046).
Point-At $PX $PY; [K]::Down(0x12, 0x38); Start-Sleep -Milliseconds 800; Point-At $PX ($PY + 45)
Mouse-Down; Mouse-Up; [K]::Up(0x12, 0x38); Start-Sleep -Milliseconds 800
Send-Keys "^s" 800
Check "052 AC-3 the lock slice of the Alt ring, pressed: the tab is locked" ([IO.File]::ReadAllText((Join-Path $dir "session.json")) -match '"id"\s*:\s*1[^}]*"protected"\s*:\s*true|"protected"\s*:\s*true[^}]*"id"\s*:\s*1\b')
Send-Keys "%l" 600
Go-Middle; Point-At $PX $PY; Ctrl-Down; Start-Sleep -Milliseconds 800; Point-At $PX ($PY - 45); Wheel 1; Ctrl-Up; Start-Sleep -Milliseconds 600
Send-Keys "^0" 400; Send-Keys "K" 300
Check "044 AC-7 Ctrl+wheel on the top slice did not go to the top" (-not (Saved 1).StartsWith("K"))
Send-Keys "{BS}" 300

"--- AC-8: not over the tab bar or the status bar ---"
Point-At $PX $PY; $base = Grab
foreach ($place in @(@{ n = "status bar"; x = 300; y = ($H - 10) }, @{ n = "tab bar"; x = 300; y = 15 })) {
  Point-At $place.x $place.y; Ctrl-Down; Start-Sleep -Milliseconds 800; $held = Grab; Ctrl-Up; Start-Sleep -Milliseconds 400
  $near = if ($place.y -gt 100) { Pixel-Diff $base $held ($place.x - 60) ($place.y - 70) 120 50 } else { Pixel-Diff $base $held ($place.x - 60) ($place.y + 25) 120 50 }
  Check "044 AC-8 no ring with the mouse over the $($place.n) ($near)" ($near -eq 0)
}

"--- AC-10: half and quarter circles ---"
Go-Middle
# Left edge: a half circle to the right. Slices of 45 degrees from the top; the middle radius is 62.
Point-At 6 $PY; $base = Grab
Pick 6 $PY 0 0 "radial-half-left.png"; Start-Sleep -Milliseconds 500
Check "044 AC-10 left edge: drawn to the right, larger than the full circle ($(Pixel-Diff $base $script:held 70 ($PY - 30) 22 60))" ((Pixel-Diff $base $script:held 70 ($PY - 30) 22 60) -gt 200)
Check "044 AC-10 left edge: let go without moving, nothing happens" (((Text-Diff $base (Grab)) -eq 0) -and -not (Preview-Open))
Pick 6 $PY 57 -24 "radial-half-left-preview.png"; Start-Sleep -Milliseconds 2500
Check "044 AC-13 the box is in the middle of the text when the ring is elsewhere" ((Is-Card $script:held (31 + ($H - 53) / 2)) -and -not (Is-Card $script:held (31 + ($H - 53) * 0.8)))
Check "044 AC-3,10 left edge: the second slice from the top is the preview / it opens" (Preview-Open)
Pick 6 $PY 57 -24 $null; Start-Sleep -Milliseconds 2500
Check "044 AC-3 picked again, the preview closes" (-not (Preview-Open))
Pick 6 $PY 24 57 $null; Start-Sleep -Milliseconds 600; Send-Keys "B" 300
Check "044 AC-10 left edge: the lowest slice goes to the bottom" ((Saved 1).EndsWith("abcdefghijklB"))
Send-Keys "{BS}" 300
# Right edge: a half circle to the left, the same order from the top.
Pick ($W - 20) $PY -24 -57 "radial-half-right.png"; Start-Sleep -Milliseconds 600; Send-Keys "T" 300
Check "044 AC-10 right edge: the highest slice goes to the top" ((Saved 1).StartsWith("Tline 00001"))
Send-Keys "{BS}" 300
# Bottom edge: a half circle upwards, the same order from the left.
Pick 500 ($H - 30) -57 -24 "radial-half-bottom.png"; Start-Sleep -Milliseconds 600; Send-Keys "T" 300
Check "044 AC-10 bottom edge: the leftmost slice goes to the top" ((Saved 1).StartsWith("Tline 00001"))
Send-Keys "{BS}" 300
# Top left corner of the text: a quarter circle of two slices of 45 degrees (top, bottom).
Pick 6 40 24 57 "radial-quarter.png"; Start-Sleep -Milliseconds 600; Send-Keys "B" 300
Check "044 AC-10 corner: the lowest slice of the quarter circle goes to the bottom" ((Saved 1).EndsWith("abcdefghijklB"))
Send-Keys "{BS}" 300
Pick 6 40 57 24 $null; Start-Sleep -Milliseconds 600; Send-Keys "T" 300
Check "044 AC-10 corner: the highest slice goes to the top" ((Saved 1).StartsWith("Tline 00001"))
Send-Keys "{BS}" 300

"--- SPEC-046: the ring of Alt (link above, lock below) ---"
function Alt-Pick($dx, $dy, $shot) {
  Point-At ($PX + 9) ($PY + 9); Point-At $PX $PY; [K]::Down(0x12, 0x38); Start-Sleep -Milliseconds 800
  if ($dx -ne 0 -or $dy -ne 0) { Point-At ($PX + $dx) ($PY + $dy) }
  if ($shot) { Full-Shot $shot }
  $script:held = Grab
  [K]::Up(0x12, 0x38)
}
function Locked { Start-Sleep -Milliseconds 2000; [IO.File]::ReadAllText((Join-Path $dir "session.json")) -match '"protected"\s*:\s*true' }
Go-Middle; Point-At $PX $PY; $base = Grab
Alt-Pick 0 0 "radial-alt.png"; Start-Sleep -Milliseconds 500
Check "046 AC-1 Alt held: a ring of two halves around the mouse ($(Ring-Diff $base $script:held $PX $PY 70))" (((Ring-Diff $base $script:held $PX $PY 70) -gt 3000) -and ((Pixel-Diff $base $script:held ($PX - 12) ($PY - 12) 24 24) -eq 0))
Check "046 AC-4 let go without moving: nothing happens" (-not (Locked))
Alt-Pick 30 40 "radial-alt-lock.png"
Check "046 AC-5 the lower half is picked also off its middle: blue, with the tint" (((Look $script:held ($PX - 30) ($PY + 28) 60 34) -eq "blue") -and ((Pixel-Diff $base $script:held 700 100 200 60) -gt 5000))
Check "046 AC-2 lower half: the tab is locked" (Locked)
Alt-Pick 0 45 $null
Check "046 AC-2 lower half again: the lock is off" (-not (Locked))
Alt-Pick -30 -40 "radial-alt-link.png"; Start-Sleep -Milliseconds 900; $open = Grab
Check "046 AC-3 upper half: the choices of the link button open ($(Pixel-Diff $base $open ($W / 2 - 200) (31 + ($H - 53) / 2 - 50) 400 100))" ((Pixel-Diff $base $open ($W / 2 - 200) (31 + ($H - 53) / 2 - 50) 400 100) -gt 3000)
Send-Keys "{ESC}" 600
Send-Keys "q" 300
Check "046 AC-7 after Alt alone the text still has the keyboard" ((Saved 1).Contains("${LF}qline 04500"))
Send-Keys "{BS}" 300

"--- AC-6: green on a linked tab ---"
Send-Keys "^2" 800
Pick $PX $PY 0 -45 "radial-link.png"; Start-Sleep -Milliseconds 500
Check "044 AC-6 the slice under the mouse is green on a linked tab" ((Look $script:held ($PX - 30) ($PY - 64) 60 38) -eq "green")
Send-Keys "^1" 600

function App-Memory {
  $procs = Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId
  $ids = New-Object Collections.Generic.List[uint32]; $ids.Add([uint32]$script:p.Id)
  for ($i = 0; $i -lt $ids.Count; $i++) { foreach ($row in $procs) { if ($row.ParentProcessId -eq $ids[$i] -and -not $ids.Contains($row.ProcessId)) { $ids.Add($row.ProcessId) } } }
  $sum = 0
  foreach ($row in (Get-CimInstance Win32_PerfRawData_PerfProc_Process | Where-Object { $ids.Contains([uint32]$_.IDProcess) })) { $sum += $row.WorkingSetPrivate }
  "{0:N0} MB" -f ($sum / 1MB)
}
"memory after the whole scenario (50,000 lines open): $(App-Memory)"
Close-App; Hide-Backdrop
Check "pre the linked file was not changed" ([IO.File]::ReadAllText($F) -ceq $fileText)
Remove-Item (Join-Path $dir "tab-1.md") -Force -ErrorAction SilentlyContinue
$ms = Start-App; "start again: $ms ms"; Start-Sleep -Seconds 6; "memory, idle after a start: $(App-Memory)"; Close-App
