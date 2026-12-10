# Scenario (SPEC-021): Ctrl+click on paths and addresses, the choice popup, and the colour
# while Ctrl is held over them (3.7: mode colour or orange). Web addresses are only checked in
# the popup (opening them would start the browser; the user checks that by hand). Folder
# opening is done for real: the Explorer windows it opens are found and closed again. The
# clipboard is put back as it was after the RTSP copy.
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

# A test folder of its own, with a space in a folder name and a 한글 folder.
$root = Join-Path $env:TEMP "easynote-path-test"
if (Test-Path $root) { Remove-Item $root -Recurse -Force }
New-Item -ItemType Directory -Force (Join-Path $root "My Files") | Out-Null
New-Item -ItemType Directory -Force (Join-Path $root "폴더") | Out-Null
[IO.File]::WriteAllText((Join-Path $root "My Files\a.md"), "x")

$LF = [string][char]10
$lines = @(
  "https://www.google.com 웹 주소",
  "www.naver.com",
  "rtsp://192.168.0.10:554/stream",
  "`"$root\My Files\a.md`" 참고",
  "| $root\폴더 | 한글 폴더 |",
  "(Z:\no\such\path)",
  "plain words here",
  "$root\폴더",
  "[$root\My Files]",
  "sftp://host.example/a.txt",
  "(./relative-note.md) 상대 경로",
  "`"$root\폴더\없는.png`""
)
Seed-Tab 1 ($lines -join $LF)
$clipBefore = Get-Clipboard -Raw

function Scale { [W]::GetDpiForWindow($script:p.MainWindowHandle) / 96.0 }
function Client { $h = $script:p.MainWindowHandle; $c = New-Object W+RECT; [void][W]::GetClientRect($h, [ref]$c); $s = Scale; @{ W = $c.R / $s; H = $c.B / $s } }
function Point-At($x, $y) {
  $h = $script:p.MainWindowHandle
  $o = New-Object W+POINT; [void][W]::ClientToScreen($h, [ref]$o)
  $scale = Scale
  [void][W]::SetCursorPos([int]($o.X + $x * $scale), [int]($o.Y + $y * $scale)); Start-Sleep -Milliseconds 200
}
function Press { [W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 50; [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero) }
# Lines are 21 px high; the first one starts 4 px under the tab bar (31 px). x 100 is a few
# characters into the text, where every line here has its path or address (or plain words).
function Line-Y($n) { 35 + 21 * ($n - 0.5) }
function Ctrl-Click($n) {
  Point-At 100 (Line-Y $n)
  [K]::Down(0x11, 0x1D); Start-Sleep -Milliseconds 60; Press; Start-Sleep -Milliseconds 60; [K]::Up(0x11, 0x1D)
  Start-Sleep -Milliseconds 900
}
function Away { [void][W]::SetCursorPos(1300, 980); Start-Sleep -Milliseconds 300 }
function Saved { Send-Keys "^s" 500; Tab 1 }
function Line-Of($t, $n) { $t.Split($LF)[$n - 1] }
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
# Colours told by their hue (as in mode-hints.ps1).
function Tone($c) {
  if ($c.GetSaturation() -lt 0.22 -or $c.GetBrightness() -lt 0.2 -or $c.GetBrightness() -gt 0.85) { return "" }
  $hue = $c.GetHue()
  if ($hue -ge 195 -and $hue -le 245) { "blue" } elseif ($hue -ge 95 -and $hue -le 160) { "green" } elseif ($hue -ge 15 -and $hue -le 45) { "orange" } else { "" }
}
function Tones($bmp, $x, $y, $w, $h) {
  $b = Box $bmp $x $y $w $h; $n = @{ blue = 0; green = 0; orange = 0 }
  for ($py = $b.T; $py -lt $b.B; $py++) { for ($px = $b.L; $px -lt $b.R; $px++) {
    $tone = Tone ($bmp.GetPixel($px, $py)); if ($tone) { $n[$tone]++ }
  } }
  $n
}
function Look($bmp, $x, $y, $w, $h) {
  $n = Tones $bmp $x $y $w $h
  $found = @("blue", "green", "orange") | Where-Object { $n[$_] -ge 4 }
  if ($found) { $found -join "+" } else { "none" }
}
function Pixel-Diff($a, $z, $x, $y, $w, $h) {
  $b = Box $a $x $y $w $h; $n = 0
  for ($py = $b.T; $py -lt $b.B; $py += 2) { for ($px = $b.L; $px -lt $b.R; $px += 2) {
    $c = $a.GetPixel($px, $py); $d = $z.GetPixel($px, $py)
    if (([Math]::Abs($c.R - $d.R) + [Math]::Abs($c.G - $d.G) + [Math]::Abs($c.B - $d.B)) -gt 24) { $n++ }
  } }
  $n
}
# The strip of line $n from x 90 (past the cursor at the line start).
function Strip-Box($n) { @(90, ((Line-Y $n) - 7), 300, 14) }
# What colour Ctrl gives line $n: the tone that grew most while Ctrl was held ("none" if none
# grew). $ring: pixels below the line that changed (the ring of actions, if it came).
# $rest: the mouse lies still that long first, so the ring of actions comes late (1 s) and is not in the picture.
function Ctrl-Over($n, $shot, $rest = 150) {
  Point-At 100 (Line-Y $n); Start-Sleep -Milliseconds $rest
  $plain = Grab
  [K]::Down(0x11, 0x1D); Start-Sleep -Milliseconds 600
  $held = Grab; if ($shot) { Full-Shot $shot }
  [K]::Up(0x11, 0x1D); Start-Sleep -Milliseconds 400
  $after = Grab
  $sb = Strip-Box $n
  $a = Tones $plain $sb[0] $sb[1] $sb[2] $sb[3]; $b = Tones $held $sb[0] $sb[1] $sb[2] $sb[3]
  $grew = @("blue", "orange") | Where-Object { $b[$_] -gt $a[$_] + 20 } | Sort-Object { - ($b[$_] - $a[$_]) } | Select-Object -First 1
  $result = @{
    Tone = $(if ($grew) { $grew } else { "none" })
    Back = (Pixel-Diff $plain $after $sb[0] $sb[1] $sb[2] $sb[3]) -lt 4
    Ring = Pixel-Diff $plain $held 20 ((Line-Y $n) + 14) 180 50
  }
  $plain.Dispose(); $held.Dispose(); $after.Dispose()
  $result
}
function ToastEdge { $g = Grab; $H = (Client).H; $r = Look $g 16 ($H - 95) 8 55; $g.Dispose(); $r }
function Popup-Open { $g = Grab; $c = Client; $r = Pixel-Diff $g $script:closed ($c.W / 2 - 240) (31 + ($c.H - 53) / 2 - 80) 480 150; $g.Dispose(); $r -gt 200 }
function Toasts-Gone { Start-Sleep -Milliseconds 4500 }
$shell = New-Object -ComObject Shell.Application
function Explorer-Windows { @($shell.Windows() | Where-Object { $_.FullName -like "*explorer.exe" }) }
# Waits for an Explorer window showing the folder named $name, closes it, and tells if it came.
function Close-Explorer($name) {
  for ($i = 0; $i -lt 20; $i++) {
    $w = Explorer-Windows | Where-Object { $_.LocationName -eq $name }
    if ($w) { $w | ForEach-Object { $_.Quit() }; Start-Sleep -Milliseconds 500; return $true }
    Start-Sleep -Milliseconds 250
  }
  $false
}
function Expect($label, $actual, $expected) {
  $ok = $actual -ceq $expected
  Check $label $ok
  if (-not $ok) { "  got: $actual"; "  expected: $expected" }
}

Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }
$before = (Explorer-Windows).Count
Send-Keys "^{END}" 300
Away; $script:closed = Grab

# AC-12, AC-13: the colour while Ctrl is held, and the ring of actions.
$r = Ctrl-Over 1 "p0-hover-address.png"
Expect "021 AC-13 Ctrl over a web address: mode colour" $r.Tone "blue"
Check "021 AC-12 Ctrl let go: back as before" $r.Back
Expect "021 AC-13 Ctrl over a quoted path that exists: mode colour" (Ctrl-Over 4 "p0-hover-quoted.png").Tone "blue"
Expect "021 AC-13 Ctrl over RTSP: mode colour" (Ctrl-Over 3).Tone "blue"
$r = Ctrl-Over 6 "p0-hover-missing.png"
Expect "021 AC-13 Ctrl over a missing path: orange" $r.Tone "orange"
$onPath = $r.Ring
Expect "021 AC-13 Ctrl over sftp://: orange" (Ctrl-Over 10).Tone "orange"
Expect "021 AC-13 Ctrl over a relative path on a tab that is not linked: orange" (Ctrl-Over 11 "p0-hover-relative.png").Tone "orange"
Expect "021 AC-13 Ctrl over a missing file in a folder that exists: mode colour" (Ctrl-Over 12).Tone "blue"
Expect "021 AC-12 Ctrl over a path that is not enclosed: nothing changes" (Ctrl-Over 8 $null 3600).Tone "none"   # no path: the ring would come at once and its split slice is drawn in the mode colour (SPEC-012)
$r = Ctrl-Over 7 "p0-ring-on-words.png"
$onWords = $r.Ring
Check "021 AC-13 the ring comes over plain words ($onWords px) but not over a coloured path ($onPath px)" ($onWords -gt 100 -and $onPath -lt 20)

# AC-1: a web address: the popup with only '웹으로 열기'. Not opened.
Ctrl-Click 1; Away; Full-Shot "p1-google.png"; Send-Keys "{ESC}" 400

# AC-14: RTSP: '주소 복사' is the first choice; Enter copies the address and a toast says so.
Toasts-Gone
Set-Clipboard -Value "before"
Ctrl-Click 3; Away; Full-Shot "p3-rtsp.png"
Send-Keys "{ENTER}" 500
Expect "021 AC-14 RTSP: the address is on the clipboard" ((Get-Clipboard -Raw) -replace "\s+$", "") "rtsp://192.168.0.10:554/stream"
Full-Shot "p3-rtsp-copied.png"
Expect "021 AC-14 RTSP: a toast says it was copied" (ToastEdge) "blue"

# AC-14: sftp://: an orange toast and no popup; what is typed goes into the text.
Toasts-Gone
Ctrl-Click 10; Away; Full-Shot "p10-sftp.png"
Expect "021 AC-14 sftp://: an orange toast" (ToastEdge) "orange"
Check "021 AC-14 sftp://: no popup" (-not (Popup-Open))
# AC-14: a relative path on a tab that is not linked: the warning toast, no popup.
Toasts-Gone
Ctrl-Click 11; Away; Full-Shot "p11-relative.png"
Expect "021 AC-14 relative path, tab not linked: an orange toast" (ToastEdge) "orange"
Check "021 AC-14 relative path, tab not linked: no popup" (-not (Popup-Open))

# AC-4, AC-7, AC-14: www. without a scheme, a path that is not enclosed, plain words: no
# toast, no popup, the cursor goes there.
Toasts-Gone
Ctrl-Click 2; Away; Full-Shot "p2-naver.png"
Expect "021 AC-14 www.naver.com: no toast" (ToastEdge) "none"
Send-Keys "N" 300
$t = Saved
Check "021 AC-4 www.naver.com is not an address: the cursor went into it ($(Line-Of $t 2))" ((Line-Of $t 2).Contains("N") -and (Line-Of $t 2).Replace("N", "") -eq "www.naver.com")
Send-Keys "^z" 300
Ctrl-Click 8; Away; Send-Keys "B" 300
$t = Saved
Check "021 AC-4 a path that is not enclosed is not valid: the cursor went into it" ((Line-Of $t 8).Contains("B"))
Send-Keys "^z" 300
Toasts-Gone
Ctrl-Click 7; Away; Full-Shot "p7-plain.png"
Expect "021 AC-7 plain words: no toast" (ToastEdge) "none"
Send-Keys "Q" 300
$t = Saved
Check "021 AC-7 the cursor went into 'plain words here' ($(Line-Of $t 7))" ((Line-Of $t 7).Contains("Q") -and (Line-Of $t 7).Replace("Q", "") -eq "plain words here")
Send-Keys "^z" 300

# AC-4, AC-2: a quoted path with a space: the file exists, '폴더 열기' selects it.
Ctrl-Click 4; Away; Full-Shot "p4-quoted-file.png"
Send-Keys "{ENTER}" 300
Check "021 AC-2,4 the quoted path with a space: a.md shown in Explorer" (Close-Explorer "My Files")
# AC-3, AC-4: a 한글 folder in a table cell.
Ctrl-Click 5; Away; Full-Shot "p5-table-folder.png"
Send-Keys "{ENTER}" 300
Check "021 AC-3,4 the folder in a table cell opened in Explorer" (Close-Explorer "폴더")
# AC-4: a folder with a space in [].
Ctrl-Click 9; Away; Full-Shot "p9-bracket-folder.png"
Send-Keys "{ENTER}" 300
Check "021 AC-4 the folder with a space in [] opened in Explorer" (Close-Explorer "My Files")
# AC-15: a file that is not there, in a folder that is: '폴더 열기' opens that folder.
Ctrl-Click 12; Away; Full-Shot "p12-missing-file.png"
Send-Keys "{ENTER}" 300
Check "021 AC-15 the folder of the missing file opened in Explorer" (Close-Explorer "폴더")

# AC-6: a missing path: only Cancel; Enter closes and opens nothing.
Ctrl-Click 6; Away; Full-Shot "p6-missing.png"
Send-Keys "{ENTER}" 300; Start-Sleep -Milliseconds 1500
Check "021 AC-6 nothing opened for a missing path" ((Explorer-Windows).Count -eq $before)

# AC-10: Esc, and a press on the text outside the popup, close it; the text has the keyboard.
Ctrl-Click 1; Send-Keys "{ESC}" 400; Send-Keys "^{END}" 200; Send-Keys "E" 300
$t = Saved
Check "021 AC-10 after Esc the text has the keyboard" ($t.EndsWith("E"))
Send-Keys "^z" 300
Ctrl-Click 1; Point-At 100 (Line-Y 7); Press; Start-Sleep -Milliseconds 500; Send-Keys "W" 300
$t = Saved
Check "021 AC-10 a press outside closes it and the text has the keyboard again" ((Line-Of $t 7).Contains("W"))
Send-Keys "^z" 300

Close-App; Hide-Backdrop
$script:closed.Dispose()
if ($clipBefore) { Set-Clipboard -Value $clipBefore } else { cmd /c "echo off | clip" }
Remove-Item $root -Recurse -Force -ErrorAction SilentlyContinue
