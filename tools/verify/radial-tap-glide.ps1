# Scenario (SPEC-044 3.3 and AC-11, SPEC-017 AC-16): a short Ctrl tap with a word suggestion turns
# the word and brings no ring; with the Windows setting "animation effects" off the top slice goes
# to the top at once.
# The setting (SPI_SETCLIENTAREAANIMATION) is turned off for the last part without writing it to
# the profile, and the old value is put back in a finally block (also when the script stops early).
# Read back from session.json, the saved tabs and the pixels of the window.
# Start through run.ps1. Takes the mouse and the keyboard for about two minutes (three starts).
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")
Add-Type @'
using System; using System.Runtime.InteropServices;
public static class K {
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  public static void Down(byte vk, byte scan) { keybd_event(vk, scan, 0, UIntPtr.Zero); }
  public static void Up(byte vk, byte scan) { keybd_event(vk, scan, 2, UIntPtr.Zero); }
}
public static class Sys {
  [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr h, int index);
  [DllImport("user32.dll", EntryPoint = "SystemParametersInfoW")] public static extern bool GetBool(uint action, uint ui, out int value, uint ini);
  [DllImport("user32.dll", EntryPoint = "SystemParametersInfoW")] public static extern bool SetBool(uint action, uint ui, IntPtr value, uint ini);
}
'@
$utf8 = New-Object Text.UTF8Encoding($false)
$LF = [string][char]10
function Lines { $args -join $LF }

Seed-Tab 1 ((1..80 | ForEach-Object { "line $_ text" }) -join $LF)
Seed-Tab 2 (Lines "second one" "second apple" "Eagle Earnest EasyNote")
Seed-Tab 3 (Lines "third apple" "third two")
Seed-Tab 4 ((1..2000 | ForEach-Object { "item $_" }) -join $LF)
Seed-Tab 5 (Lines "rtsp://192.168.0.10:554/stream" "C:\My Files\a.md" "www.naver.com" "https://example.com/pic.png" "plain words")
# An opaque text background (pixels of windows behind stay out); English word suggestions on.
[IO.File]::WriteAllText((Join-Path $dir "session.json"), '{"version":1,"settings":{"glass":false,"wordSuggest":{"english":true,"hangul":false}}}', $utf8)
$clipBefore = Get-Clipboard -Raw

function Scale { [W]::GetDpiForWindow($script:p.MainWindowHandle) / 96.0 }
function Client { $h = $script:p.MainWindowHandle; $c = New-Object W+RECT; [void][W]::GetClientRect($h, [ref]$c); $s = Scale; @{ W = $c.R / $s; H = $c.B / $s } }
# Puts the mouse on a point of the client area (CSS px) and nudges it, so that the page hears of it.
function Point-At($x, $y) {
  $o = New-Object W+POINT; [void][W]::ClientToScreen($script:p.MainWindowHandle, [ref]$o); $s = Scale
  [void][W]::SetCursorPos([int]($o.X + $x * $s), [int]($o.Y + $y * $s)); Start-Sleep -Milliseconds 60
  [W]::mouse_event(0x0001, 1, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 30
  [W]::mouse_event(0x0001, -1, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 160
}
function Press { [W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 50; [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero) }
function Click-At($x, $y) { Point-At $x $y; Press; Start-Sleep -Milliseconds 500 }
function Away { [void][W]::SetCursorPos(1300, 980); Start-Sleep -Milliseconds 300 }
# Lines are 21 px high; the first one starts 4 px under the tab bar (31 px).
function Line-Y($n) { 35 + 21 * ($n - 0.5) }
function Saved($n) { Send-Keys "^s" 700; Tab $n }
function Session { Start-Sleep -Milliseconds 1600; [IO.File]::ReadAllText((Join-Path $dir "session.json")) | ConvertFrom-Json }
function Tab-State($n) { (Session).tabs | Where-Object { $_.id -eq $n } }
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
function Ctrl-Down { [K]::Down(0x11, 0x1D) }
function Ctrl-Up { [K]::Up(0x11, 0x1D) }
# The client area as a bitmap (device pixels).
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
# Colours told by their hue, not their exact value (the monitor is colour-managed, see mode-hints.ps1).
function Tone($c) {
  if ($c.GetSaturation() -lt 0.22 -or $c.GetBrightness() -lt 0.2 -or $c.GetBrightness() -gt 0.85) { return "" }
  $hue = $c.GetHue()
  if ($hue -ge 195 -and $hue -le 245) { "blue" } elseif ($hue -ge 95 -and $hue -le 160) { "green" } elseif ($hue -ge 15 -and $hue -le 45) { "orange" } else { "" }
}
function Tones($bmp, $x, $y, $w, $h, $step = 1) {
  $b = Box $bmp $x $y $w $h; $n = @{ blue = 0; green = 0; orange = 0 }
  for ($py = $b.T; $py -lt $b.B; $py += $step) { for ($px = $b.L; $px -lt $b.R; $px += $step) {
    $tone = Tone ($bmp.GetPixel($px, $py)); if ($tone) { $n[$tone]++ }
  } }
  $n
}
function Look($bmp, $x, $y, $w, $h) {
  $n = Tones $bmp $x $y $w $h
  $found = @("blue", "green", "orange") | Where-Object { $n[$_] -ge 4 }
  if ($found) { $found -join "+" } else { "none" }
}
function Pixel-Diff($a, $z, $x, $y, $w, $h, $step = 1) {
  $b = Box $a $x $y $w $h; $n = 0
  for ($py = $b.T; $py -lt $b.B; $py += $step) { for ($px = $b.L; $px -lt $b.R; $px += $step) {
    $c = $a.GetPixel($px, $py); $d = $z.GetPixel($px, $py)
    if (([Math]::Abs($c.R - $d.R) + [Math]::Abs($c.G - $d.G) + [Math]::Abs($c.B - $d.B)) -gt 24) { $n++ }
  } }
  $n
}

Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }
Away
$c = Client; $W = $c.W; $H = $c.H
function Pin-Button($b) { Look $b ($W - 31) 0 31 31 }
function Toast-Edge($b) { Look $b 16 ($H - 95) 8 55 }
function Topmost { ([Sys]::GetWindowLong($script:p.MainWindowHandle, -20) -band 0x8) -ne 0 }

"--- SPEC-044 3.3: a short Ctrl tap with a word suggestion turns the word, no ring ---"
$PX = 800; $PY = 520
function Ring-Diff($a, $z) { Pixel-Diff $a $z ($PX - 70) ($PY - 70) 140 140 2 }
Send-Keys "^2" 800; Send-Keys "^{END}" 300
# First without a suggestion: Ctrl held 0.7 s right after a mouse move brings the ring (the test works).
Point-At $PX $PY; $base = Grab
Ctrl-Down; Start-Sleep -Milliseconds 700; $held = Grab; Ctrl-Up; Start-Sleep -Milliseconds 500
$n = Ring-Diff $base $held
Check "pre 044 3.3 control: Ctrl held 0.7 s brings the ring ($n px)" ($n -gt 700)
$base.Dispose(); $held.Dispose()
Send-Keys "{ENTER}" 300; Send-Keys "ea" 600; Send-Keys "{TAB}" 400
$w1 = ((Saved 2) -split $LF)[-1]
Send-Keys "{ENTER}" 300; Send-Keys "ea" 600
Point-At $PX $PY; $base = Grab
Ctrl-Down; Start-Sleep -Milliseconds 70; Ctrl-Up
Start-Sleep -Milliseconds 150; $early = Grab; Start-Sleep -Milliseconds 350; $tap = Grab; Full-Shot "r6-ctrl-tap-suggestion.png"
$n = (Ring-Diff $base $early) + (Ring-Diff $base $tap)
Check "pre 044 3.3 a Ctrl tap with a suggestion shown brings no ring ($n px)" ($n -lt 20)
$base.Dispose(); $early.Dispose(); $tap.Dispose()
Send-Keys "{TAB}" 400
$w2 = ((Saved 2) -split $LF)[-1]
$words = @("eagle", "earnest", "easyNote")
Check "017 AC-16 (044 3.3) the tap went to the next candidate ($w1, then $w2)" (($words -ccontains $w1) -and ($words -ccontains $w2) -and ($w1 -cne $w2))

Close-App

"--- SPEC-044 AC-11: animation effects off: the slice goes to the top at once ---"
# Frames right after the top slice of the ring was let go; how many times the text moved.
# Only the light pixels of the letters are compared: the tint of the text area (18 %) fades out
# at the same time and must not count as a move. Left of the box in the middle of the text.
function Mask-Diff($a, $z) {
  $b = Box $a 70 40 180 ($H - 220); $n = 0
  for ($py = $b.T; $py -lt $b.B; $py += 2) { for ($px = $b.L; $px -lt $b.R; $px += 2) {
    $c = $a.GetPixel($px, $py); $d = $z.GetPixel($px, $py)
    if ((($c.R + $c.G + $c.B) -gt 400) -ne (($d.R + $d.G + $d.B) -gt 400)) { $n++ }
  } }
  $n
}
function Go-Middle { Send-Keys "^g" 500; Send-Keys "1000" 300; Send-Keys "{ENTER}" 700 }
function Glide-Moves($label) {
  Send-Keys "^4" 800; Go-Middle; Away; Start-Sleep -Milliseconds 400
  Point-At ($PX + 9) ($PY + 9); Point-At $PX $PY; Ctrl-Down; Start-Sleep -Milliseconds 800
  Point-At $PX ($PY - 45)
  Ctrl-Up
  $frames = @(); $sw = [Diagnostics.Stopwatch]::StartNew()
  while ($sw.ElapsedMilliseconds -lt 400) { $frames += Grab }
  Start-Sleep -Milliseconds 600; $last = Grab
  $moves = 0
  for ($i = 1; $i -lt $frames.Count; $i++) { if ((Mask-Diff $frames[$i - 1] $frames[$i]) -gt 30) { $moves++ } }
  $settled = (Mask-Diff $frames[$frames.Count - 1] $last) -le 30
  $frames[[Math]::Min(1, $frames.Count - 1)].Save((Join-Path $ShotDir "r12-glide-$label.png"))
  foreach ($f in $frames) { $f.Dispose() }; $last.Dispose()
  Send-Keys "T" 300
  $top = (Saved 4).StartsWith("Titem 1" + $LF)
  Send-Keys "{BS}" 300
  @{ Moves = $moves; Frames = $frames.Count; Settled = $settled; Top = $top }
}
$SPI_GET = 0x1042; $SPI_SET = 0x1043
$old = 0; [void][Sys]::GetBool($SPI_GET, 0, [ref]$old, 0)
"animation effects before: $old"
try {
  # Animations on first, to see that the frames catch a glide at all.
  [void][Sys]::SetBool($SPI_SET, 0, [IntPtr]1, 2)
  $ms = Start-App; "start (animations on): $ms ms"; Park 1000 720
  if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }
  $on = Glide-Moves "on"
  "animations on: the text moved $($on.Moves) times in $($on.Frames) frames"
  Check "044 AC-11 control: with animations the view glides (moves $($on.Moves) > 1)" ($on.Moves -gt 1)
  Check "044 AC-11 control: with animations it ends at the top" ($on.Top)
  Close-App
  [void][Sys]::SetBool($SPI_SET, 0, [IntPtr]0, 2)
  $now = 1; [void][Sys]::GetBool($SPI_GET, 0, [ref]$now, 0)
  Check "pre animation effects are off ($now)" ($now -eq 0)
  $ms = Start-App; "start (animations off): $ms ms"; Park 1000 720
  if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }
  $off = Glide-Moves "off"
  "animations off: the text moved $($off.Moves) times in $($off.Frames) frames"
  Check "044 AC-11 animations off: the view jumps (moves $($off.Moves) <= 1)" ($off.Moves -le 1)
  Check "044 AC-11 animations off: it stands at the top at once" ($off.Settled -and $off.Top)
  Close-App
} finally {
  [void][Sys]::SetBool($SPI_SET, 0, [IntPtr]$old, 2)
  $back = -1; [void][Sys]::GetBool($SPI_GET, 0, [ref]$back, 0)
  "animation effects put back: $back (was $old)"
  Hide-Backdrop
  if ($clipBefore) { Set-Clipboard -Value $clipBefore }
}
