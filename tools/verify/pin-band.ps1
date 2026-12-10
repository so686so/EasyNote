# Scenario (SPEC-022 AC-12, AC-7, AC-19): a mark or a pin is not undone by Ctrl+Z; the band of
# pinned lines takes at most half of the text area; the line gone to with Ctrl+PageDown/PageUp lights up.
# Read back from session.json, the saved tabs and the pixels of the window.
# Start through run.ps1. Takes the mouse and the keyboard for about a minute and a half.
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

"--- SPEC-022 AC-12: toggling a mark or a pin is not undone by Ctrl+Z ---"
Send-Keys "^2" 600; Click-At 300 (Line-Y 1)
Send-Keys "^h" 400
Expect "022 AC-12 Ctrl+H marks line 1" (Lines-Of "marks" 2) "1"
Send-Keys "^z" 500
Expect "022 AC-12 Ctrl+Z after marking: still marked" (Lines-Of "marks" 2) "1"
Send-Keys "^m" 400
Expect "022 AC-12 Ctrl+M pins line 1" (Lines-Of "pins" 2) "1"
Send-Keys "^z" 500
Expect "022 AC-12 Ctrl+Z after pinning: still pinned" (Lines-Of "pins" 2) "1"
Send-Keys "^h" 400; Send-Keys "^z" 500
Expect "022 AC-12 mark taken off, Ctrl+Z: still off" (Lines-Of "marks" 2) ""
Check "022 AC-12 the text is unchanged" ((Saved 2) -ceq (Lines "second one" "second apple" "Eagle Earnest EasyNote"))
Send-Keys "%l" 500; Send-Keys "{DOWN}" 200; Send-Keys "^h" 400; Send-Keys "^m" 400
Expect "022 AC-12 locked tab: marked" (Lines-Of "marks" 2) "2"
Expect "022 AC-12 locked tab: pinned" (Lines-Of "pins" 2) "1,2"
Send-Keys "%l" 500
Send-Keys "{UP}" 200; Send-Keys "^m" 300; Send-Keys "{DOWN}" 200; Send-Keys "^m" 300; Send-Keys "^h" 400
Expect "pre tab 2 has no marks or pins again" ((Lines-Of "marks" 2) + "|" + (Lines-Of "pins" 2)) "|"

"--- SPEC-022 AC-7: the band takes at most half of the text area ---"
Send-Keys "^1" 600; Send-Keys "^{HOME}" 300; Send-Keys "+{DOWN 30}" 800; Send-Keys "^m" 800
$pins = Lines-Of "pins" 1
Check "pre 30 lines of tab 1 pinned ($(($pins -split ',').Count))" (($pins -split ',').Count -eq 30)
Send-Keys "^{END}" 800; Away; Full-Shot "r4-band-half.png"
# Down a column right of the text: band colour until the band ends, then the text background.
function Band-Height {
  $g = Grab; $s = Scale; $x = [int](($W - 150) * $s); $top = [int](31 * $s)
  $band = $g.GetPixel($x, $top + [int](5 * $s)); $body = $g.GetPixel($x, [int](($H - 100) * $s))
  $differ = ([Math]::Abs($band.R - $body.R) + [Math]::Abs($band.G - $body.G) + [Math]::Abs($band.B - $body.B)) -ge 6
  $end = $top; $run = 0
  if ($differ) {
    for ($y = $top; $y -lt $g.Height; $y++) {
      $p = $g.GetPixel($x, $y)
      $dBody = [Math]::Abs($p.R - $body.R) + [Math]::Abs($p.G - $body.G) + [Math]::Abs($p.B - $body.B)
      $dBand = [Math]::Abs($p.R - $band.R) + [Math]::Abs($p.G - $band.G) + [Math]::Abs($p.B - $band.B)
      # The band ends at its first row that is not band colour (its 1 px edge line counts as band).
      if ($y -gt $top + [int](5 * $s) -and $dBand -gt 12) { $end = $y + 1; break }
    }
  }
  # The text area ends where the status bar (mode colour, blue on a memo tab) starts.
  $bar = $g.Height - 1
  while ($bar -gt $top) { $p = $g.GetPixel($x, $bar); if (-not ($p.B -gt 150 -and $p.B -gt $p.R + 60)) { break }; $bar-- }
  $g.Dispose()
  @{ Differ = $differ; Height = ($end - $top) / $s; Area = ($bar + 1 - $top) / $s }
}
$band = Band-Height; $half = $band.Area / 2
"  band $([math]::Round($band.Height, 1)) px, text area $([math]::Round($band.Area, 1)) px (CSS)"
Check "022 AC-7 a band is there over the text ($([int]$band.Height) px)" ($band.Differ -and $band.Height -gt 40)
Check "022 AC-7 30 pinned lines: the band is not higher than half the text area ($([int]$band.Height) <= $([int]$half) px)" ($band.Height -le $half + 2)
Send-Keys "^{HOME}" 300; Send-Keys "+{DOWN 30}" 800; Send-Keys "^m" 800
Expect "pre the pins of tab 1 released" (Lines-Of "pins" 1) ""

"--- SPEC-022 AC-19: the line gone to with Ctrl+PageDown / PageUp lights up ---"
Send-Keys "^4" 800; Send-Keys "^{HOME}" 300; Send-Keys "{DOWN 9}" 300; Send-Keys "^m" 300; Send-Keys "{DOWN 30}" 300; Send-Keys "^m" 400
Expect "pre lines 10 and 40 of tab 4 pinned" (Lines-Of "pins" 4) "10,40"
Send-Keys "^{HOME}" 800; Away; Start-Sleep -Milliseconds 800
# Blue in the text (not the line numbers, not the buttons at the bottom right), every third pixel.
function Blue-In($b) { (Tones $b 60 33 ($W - 160) ($H - 150) 3).blue }
function Flash($keys, $label) {
  $base = Grab; $before = Blue-In $base; $base.Dispose()
  Send-Keys $keys 0
  $frames = @(); for ($i = 0; $i -lt 6; $i++) { $frames += Grab }
  Start-Sleep -Milliseconds 1500; $late = Grab
  $peak = 0; foreach ($f in $frames) { $n = Blue-In $f; if ($n -gt $peak) { $peak = $n } }
  $frames[0].Save((Join-Path $ShotDir "r5-flash-$label.png")); foreach ($f in $frames) { $f.Dispose() }
  $after = Blue-In $late; $late.Dispose()
  # What stays blue at the new place (the band, the pin mark) is the measure, not the old view.
  Start-Sleep -Milliseconds 1500; $settled = Grab; $still = Blue-In $settled; $settled.Dispose()
  Check "022 AC-19 ${label}: the line lights up blue (before $before, peak $peak)" ($peak -gt $before + 300)
  Check "022 AC-19 ${label}: and goes back (after 1.5 s $after, after 3 s $still)" ($after -le $still + 60 -and $after -lt $peak - 300)
}
Flash "^{PGDN}" "pgdn-line10"
Flash "^{PGDN}" "pgdn-line40"
Flash "^{PGUP}" "pgup-line10"
Send-Keys "Z" 300
Check "022 AC-19 Ctrl+PageUp ended on line 10" ((Saved 4).Contains($LF + "Zitem 10" + $LF))
Send-Keys "{BS}" 300

Close-App; Hide-Backdrop
if ($clipBefore) { Set-Clipboard -Value $clipBefore }
