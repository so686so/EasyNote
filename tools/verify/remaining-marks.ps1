# Scenario (remaining checks, 2026-12-09): SPEC-020 AC-3, SPEC-031 AC-1, SPEC-022 AC-7, 12, 19,
# SPEC-044 3.3 and AC-11, SPEC-021 AC-4, 5, SPEC-032 AC-6.
# Marks, pins, names and the order are read back from session.json, text from the saved tabs,
# the rest from the pixels of the window.
# SPEC-044 AC-11 turns the Windows setting "animation effects" (SPI_SETCLIENTAREAANIMATION) off
# for the last part, without writing it to the profile, and puts the old value back in a
# finally block (also when the script stops early).
# Start through run.ps1. Takes the mouse and the keyboard for about five minutes.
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

"--- SPEC-020 AC-3: Ctrl+P turns always on top off again ---"
Send-Keys "^p" 900; Away; $g = Grab
Check "020 AC-3 Ctrl+P first: on (session)" ((Session).settings.alwaysOnTop -eq $true)
Check "020 AC-3 Ctrl+P first: the window is topmost" (Topmost)
Expect "020 AC-3 Ctrl+P first: the pin button is lit" (Pin-Button $g) "blue"
$g.Dispose(); Start-Sleep -Milliseconds 600
Send-Keys "^p" 700; Away; $g = Grab; Full-Shot "r1-on-top-off.png"
Check "020 AC-3 Ctrl+P again: off (session)" ((Session).settings.alwaysOnTop -eq $false)
Check "020 AC-3 Ctrl+P again: the window is not topmost" (-not (Topmost))
Expect "020 AC-3 Ctrl+P again: the pin button is not lit" (Pin-Button $g) "none"
Expect "020 AC-3 Ctrl+P again: a toast" (Toast-Edge $g) "blue"
$g.Dispose()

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
Expect "setup: tab 2 has no marks or pins again" ((Lines-Of "marks" 2) + "|" + (Lines-Of "pins" 2)) "|"

"--- SPEC-022 AC-7: the band takes at most half of the text area ---"
Send-Keys "^1" 600; Send-Keys "^{HOME}" 300; Send-Keys "+{DOWN 30}" 800; Send-Keys "^m" 800
$pins = Lines-Of "pins" 1
Check "setup: 30 lines of tab 1 pinned ($(($pins -split ',').Count))" (($pins -split ',').Count -eq 30)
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
Expect "setup: the pins of tab 1 released" (Lines-Of "pins" 1) ""

"--- SPEC-022 AC-19: the line gone to with Ctrl+PageDown / PageUp lights up ---"
Send-Keys "^4" 800; Send-Keys "^{HOME}" 300; Send-Keys "{DOWN 9}" 300; Send-Keys "^m" 300; Send-Keys "{DOWN 30}" 300; Send-Keys "^m" 400
Expect "setup: lines 10 and 40 of tab 4 pinned" (Lines-Of "pins" 4) "10,40"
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

"--- SPEC-044 3.3: a short Ctrl tap with a word suggestion turns the word, no ring ---"
$PX = 800; $PY = 520
function Ring-Diff($a, $z) { Pixel-Diff $a $z ($PX - 70) ($PY - 70) 140 140 2 }
Send-Keys "^2" 800; Send-Keys "^{END}" 300
# First without a suggestion: Ctrl held 0.7 s right after a mouse move brings the ring (the test works).
Point-At $PX $PY; $base = Grab
Ctrl-Down; Start-Sleep -Milliseconds 700; $held = Grab; Ctrl-Up; Start-Sleep -Milliseconds 500
$n = Ring-Diff $base $held
Check "044 3.3 control: Ctrl held 0.7 s brings the ring ($n px)" ($n -gt 700)
$base.Dispose(); $held.Dispose()
Send-Keys "{ENTER}" 300; Send-Keys "ea" 600; Send-Keys "{TAB}" 400
$w1 = ((Saved 2) -split $LF)[-1]
Send-Keys "{ENTER}" 300; Send-Keys "ea" 600
Point-At $PX $PY; $base = Grab
Ctrl-Down; Start-Sleep -Milliseconds 70; Ctrl-Up
Start-Sleep -Milliseconds 150; $early = Grab; Start-Sleep -Milliseconds 350; $tap = Grab; Full-Shot "r6-ctrl-tap-suggestion.png"
$n = (Ring-Diff $base $early) + (Ring-Diff $base $tap)
Check "044 3.3 a Ctrl tap with a suggestion shown brings no ring ($n px)" ($n -lt 20)
$base.Dispose(); $early.Dispose(); $tap.Dispose()
Send-Keys "{TAB}" 400
$w2 = ((Saved 2) -split $LF)[-1]
$words = @("eagle", "earnest", "easyNote")
Check "044 3.3 / 017 AC-16 the tap went to the next candidate ($w1, then $w2)" (($words -ccontains $w1) -and ($words -ccontains $w2) -and ($w1 -cne $w2))

"--- SPEC-021 AC-4, AC-5: the current popup and what is no path ---"
function Ctrl-Click($n) {
  Point-At 100 (Line-Y $n)
  Ctrl-Down; Start-Sleep -Milliseconds 60; Press; Start-Sleep -Milliseconds 60; Ctrl-Up
  Start-Sleep -Milliseconds 900
}
Send-Keys "^5" 800; Send-Keys "^{END}" 300; Away; Start-Sleep -Milliseconds 4500
$closed = Grab
function Popup-Open { $g = Grab; $r = Pixel-Diff $g $closed ($W / 2 - 240) (31 + ($H - 53) / 2 - 80) 480 150 2; $g.Dispose(); $r -gt 50 }
Set-Clipboard -Value "before"
Ctrl-Click 1; Away; Full-Shot "r7-rtsp-popup.png"
Check "021 AC-5 RTSP: a popup (its kind name is in r7-rtsp-popup.png)" (Popup-Open)
Send-Keys "{ENTER}" 600
Expect "021 AC-5 RTSP: the first choice copies the address" ((Get-Clipboard -Raw) -replace "\s+$", "") "rtsp://192.168.0.10:554/stream"
Ctrl-Click 4; Away; Full-Shot "r8-image-popup.png"
Check "021 AC-5 image address: a popup (its kind name is in r8-image-popup.png)" (Popup-Open)
Send-Keys "{ESC}" 600; Away
Check "021 AC-5 Esc closes the popup" (-not (Popup-Open))
Ctrl-Click 2; Away
Check "021 AC-4 C:\My Files\a.md not enclosed: no popup" (-not (Popup-Open))
Send-Keys "N" 300
$line = (Saved 5).Split($LF)[1]
Check "021 AC-4 the cursor went into it ($line)" ($line.Contains("N") -and $line.Replace("N", "") -eq "C:\My Files\a.md")
Send-Keys "^z" 400
Ctrl-Click 3; Away
Check "021 AC-4 www.naver.com: no popup" (-not (Popup-Open))
Send-Keys "N" 300
$line = (Saved 5).Split($LF)[2]
Check "021 AC-4 the cursor went into www.naver.com ($line)" ($line.Contains("N") -and $line.Replace("N", "") -eq "www.naver.com")
Send-Keys "^z" 400
$closed.Dispose()

"--- SPEC-032 AC-6: the sidebar follows tab names and order ---"
function Active-Tab { Send-Keys "^s" 600; $j = [IO.File]::ReadAllText((Join-Path $dir "session.json")); if ($j -match '"activeTab"\s*:\s*(\d)') { [int]$Matches[1] } else { -1 } }
# The list starts 104 px under the top of the window's content; heads and rows are 22 px high.
function Row-Y($index) { 104 + 22 * $index + 11 }
Send-Keys "^1" 800
Send-Keys "^+f" 600; Send-Keys "apple" 900; Away; Full-Shot "r9-search-before.png"
Click-At 150 (Row-Y 1)
Expect "032 AC-6 before: the first result is in tab 2" (Active-Tab) 2
Click-At 150 (Row-Y 3)
Expect "032 AC-6 before: the second group is tab 3" (Active-Tab) 3
Send-Keys "{F2}" 500; Send-Keys "Zed{ENTER}" 600; Away
Expect "032 AC-6 tab 3 renamed (session)" ((Tab-State 3).name) "Zed"
Full-Shot "r10-search-renamed.png"
Drag-Tab 2 1; Away
$order = ((Session).order) -join ","
Check "032 AC-6 tab 3 dragged before tab 2 ($order)" ($order.StartsWith("1,3,2"))
Full-Shot "r11-search-reordered.png"
Click-At 150 (Row-Y 3)
Expect "032 AC-6 after: the second group is tab 2 now" (Active-Tab) 2
Click-At 150 (Row-Y 1)
Expect "032 AC-6 after: the first result is in tab 3 (Zed) now" (Active-Tab) 3
# (Tab 2 has the two words of the SPEC-044 3.3 part at its end.)
Check "032 AC-6 no tab text changed" ((Tab 2).StartsWith((Lines "second one" "second apple" "Eagle Earnest EasyNote")) -and ((Tab 3) -ceq (Lines "third apple" "third two")))
Send-Keys "^+f" 500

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
  Check "setup: animation effects are off ($now)" ($now -eq 0)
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
