# Scenario (SPEC-031 AC-1): the lock button locks and unlocks the tab; a locked tab takes no typing.
# Read back from session.json, the saved tabs and the pixels of the window.
# Start through run.ps1. Takes the mouse and the keyboard for about half a minute.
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

"--- SPEC-031 AC-1: the lock button locks and unlocks ---"
# The lock button: bottom right of the 2x2 block (SPEC-043, mode-hints.ps1 Button 0 0).
function Click-Lock { Click-At ($W - 29) ($H - 51) }
Start-Sleep -Milliseconds 3500
Send-Keys "^1" 600; Send-Keys "^{HOME}" 300
Click-Lock; Away; Full-Shot "r2-locked-by-button.png"; $g = Grab
Check "031 AC-1 button: tab 1 is locked (session)" ((Tab-State 1).protected -eq $true)
Expect "031 AC-1 button: the lock button is lit" (Look $g ($W - 44) ($H - 66) 30 30) "blue"
Expect "031 AC-1 button: a toast" (Toast-Edge $g) "blue"
$g.Dispose()
Send-Keys "Q" 300
Check "031 AC-1 locked: typing does not go in" ((Saved 1).StartsWith("line 1 text"))
Click-Lock; Away; Full-Shot "r3-unlocked-by-button.png"
Check "031 AC-1 button again: unlocked (session)" ((Tab-State 1).protected -eq $false)
Send-Keys "^{HOME}" 200; Send-Keys "Q" 300
Check "031 AC-1 unlocked: typing goes in" ((Saved 1).StartsWith("Qline 1 text"))
Send-Keys "^z" 400

Close-App; Hide-Backdrop
if ($clipBefore) { Set-Clipboard -Value $clipBefore }
