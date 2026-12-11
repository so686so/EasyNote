# Scenario (SPEC-053 AC-3, SPEC-063 AC-2 to AC-4, SPEC-025 AC-8): things that were left for the
# eye and can be read from the state or from a picture. The toast of > clear highlights, the
# note of a table under the windows, the two buttons of the 정보 window that open the folder and
# the web page, and how the lock button looks with the lock function off.
# The web button opens a tab in the default browser; it is left open.
# Start through run.ps1. Takes the mouse and the keyboard for about two minutes.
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
$utf8 = New-Object Text.UTF8Encoding($false)
$LF = [string][char]10
function Scale { [W]::GetDpiForWindow($script:p.MainWindowHandle) / 96.0 }
function Client { $h = $script:p.MainWindowHandle; $c = New-Object W+RECT; [void][W]::GetClientRect($h, [ref]$c); $s = Scale; @{ W = $c.R / $s; H = $c.B / $s } }
function Point-At($x, $y) {
  $o = New-Object W+POINT; [void][W]::ClientToScreen($script:p.MainWindowHandle, [ref]$o); $s = Scale
  [void][W]::SetCursorPos([int]($o.X + $x * $s), [int]($o.Y + $y * $s)); Start-Sleep -Milliseconds 60
  [W]::mouse_event(0x0001, 1, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 30
  [W]::mouse_event(0x0001, -1, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 160
}
function Press { [W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 60; [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 400 }
function Session { Send-Keys "^s" 300; Start-Sleep -Milliseconds 1700; [IO.File]::ReadAllText((Join-Path $dir "session.json")) | ConvertFrom-Json }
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
  for ($py = $b.T; $py -lt $b.B; $py += 2) { for ($px = $b.L; $px -lt $b.R; $px += 2) {
    $c = $a.GetPixel($px, $py); $d = $z.GetPixel($px, $py)
    if (([Math]::Abs($c.R - $d.R) + [Math]::Abs($c.G - $d.G) + [Math]::Abs($c.B - $d.B)) -gt 24) { $n++ }
  } }
  $n
}
# The mean colour of a box (every second pixel).
function Mean($bmp, $x, $y, $w, $h) {
  $b = Box $bmp $x $y $w $h; $r = 0; $g = 0; $bl = 0; $n = 0
  for ($py = $b.T; $py -lt $b.B; $py += 2) { for ($px = $b.L; $px -lt $b.R; $px += 2) { $c = $bmp.GetPixel($px, $py); $r += $c.R; $g += $c.G; $bl += $c.B; $n++ } }
  $n = [Math]::Max($n, 1); @{ R = $r / $n; G = $g / $n; B = $bl / $n }
}

function Run-Command($name) { Send-Keys "^+p" 600; Send-Keys $name 500; Send-Keys "{ENTER}" 900 }
function Alt-Down { [K]::Down(0x12, 0x38) }
function Alt-Up { [K]::Up(0x12, 0x38) }
function Back-In-Front { [W]::Front($script:p.MainWindowHandle); Start-Sleep -Milliseconds 700 }
# The explorer windows that show a folder under the notes of the app.
function Explorer-Windows {
  $shell = New-Object -ComObject Shell.Application
  @($shell.Windows() | Where-Object { $_.LocationURL -and ([Uri]::UnescapeDataString($_.LocationURL) -match "com\.easynote\.app") })
}

$table = "| 이름 | 설명 |$LF| --- | --- |$LF| 가 | 나 |"
Seed-Tab 1 (("하나", "둘", "셋", "", $table) -join $LF)
[IO.File]::WriteAllText((Join-Path $dir "session.json"), '{"version":1,"settings":{"glass":false}}', $utf8)

Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }
$c = Client; $W = $c.W; $H = $c.H

try {
"--- 053 AC-3: > clear highlights and its toast ---"
Send-Keys "^{HOME}" 300; Send-Keys "^h" 400; Send-Keys "{DOWN}" 200; Send-Keys "^h" 400
$marked = @(((Session).tabs | Where-Object { $_.id -eq 1 }).marks).Count
Check "pre two lines are highlighted ($marked)" ($marked -eq 2)
$before = Grab
Run-Command "clear highlights"
$after = Grab; Full-Shot "e1-clear-toast.png"
$left = @(((Session).tabs | Where-Object { $_.id -eq 1 }).marks).Count
Check "053 AC-3 > clear highlights took the highlights away ($left left)" ($left -eq 0)
$toast = Pixel-Diff $before $after 0 ($H - 90) 360 66
Check "053 AC-3 a toast came up at the bottom left ($toast px; its words are read in e1-clear-toast)" ($toast -gt 150)
Start-Sleep -Milliseconds 3500

"--- 063 AC-2: the note of a table is not seen over a window ---"
# The cursor into the table: its note comes up beside the line.
Send-Keys "^{END}" 500; Full-Shot "e2-table-note.png"
Send-Keys "{F1}" 1000; Full-Shot "e3-note-under-help.png"; Send-Keys "{ESC}" 600
Send-Keys "{F4}" 1000; Full-Shot "e4-note-under-about.png"; Send-Keys "{ESC}" 600
Send-Keys "{ESC}" 1000; Full-Shot "e5-note-under-settings.png"; Send-Keys "{ESC}" 600

"--- 063 AC-4: the folder button of 정보 opens the folder of the notes ---"
$had = @(Explorer-Windows).Count
# The focus starts on the last button; Shift+Tab over 최신 버전인지 확인 to 폴더 열기.
Send-Keys "{F4}" 1000; Send-Keys "+{TAB}" 300; Send-Keys "+{TAB}" 300
[Windows.Forms.SendKeys]::SendWait("{ENTER}")
$found = @(); for ($i = 0; $i -lt 30 -and $found.Count -le $had; $i++) { Start-Sleep -Milliseconds 300; $found = @(Explorer-Windows) }
Check "063 AC-4 an explorer window shows the folder of the notes ($($found.Count - $had) new)" ($found.Count -gt $had)
# Only the windows this step opened are closed.
if ($found.Count -gt $had) { $found | Select-Object -Last ($found.Count - $had) | ForEach-Object { try { $_.Quit() } catch {} } }
Start-Sleep -Milliseconds 600; Back-In-Front

"--- 063 AC-3: the web button of 정보 opens the page of the repository ---"
# 정보 is still up, the focus on 폴더 열기: two more Shift+Tab (over the copy button of the folder) to 웹으로 열기.
Send-Keys "+{TAB}" 300; Send-Keys "+{TAB}" 300
[Windows.Forms.SendKeys]::SendWait("{ENTER}")
$front = ""; $away = $false
for ($i = 0; $i -lt 40 -and -not $away; $i++) {
  Start-Sleep -Milliseconds 300
  [uint32]$pid2 = 0; [void][W]::GetWindowThreadProcessId([W]::GetForegroundWindow(), [ref]$pid2)
  if ($pid2 -and $pid2 -ne $script:p.Id) { $front = (Get-Process -Id $pid2 -ErrorAction SilentlyContinue).ProcessName; $away = [bool]$front }
}
Check "063 AC-3 another program came to the front for the page ($front)" $away
Start-Sleep -Milliseconds 1500; Back-In-Front
Send-Keys "{ESC}" 600

"--- 025 AC-8: with the lock function off the lock button and the Alt hints are dimmed ---"
# The mouse over the text: Alt shows its ring there (the lower half is the lock) and the L chip on the button.
Point-At 400 300; Start-Sleep -Milliseconds 300
Alt-Down; Start-Sleep -Milliseconds 900; $on = Grab; Full-Shot "e6-alt-lock-on.png"; Alt-Up; Start-Sleep -Milliseconds 500
# 설정 › 탭 › 탭 잠금 기능 off, 확인.
Send-Keys "{ESC}" 1000; Send-Keys "{DOWN}" 300; Send-Keys "{DOWN}" 300; Send-Keys "{TAB}" 300; Send-Keys " " 400; Send-Keys "^{ENTER}" 900
$off = (Session).settings.tabLock
Check "pre the lock function is off in the session ($off)" ($off -eq $false)
Point-At 400 300; Start-Sleep -Milliseconds 300
Alt-Down; Start-Sleep -Milliseconds 900; $dim = Grab; Full-Shot "e7-alt-lock-off.png"; Alt-Up; Start-Sleep -Milliseconds 500
$button = Pixel-Diff $on $dim ($W - 47) ($H - 69) 36 36
$ring = Pixel-Diff $on $dim 320 300 160 90
Check "025 AC-8 the lock button and its chip look different with the function off ($button px)" ($button -gt 20)
Check "025 AC-8 the lock half of the Alt ring looks different with the function off ($ring px)" ($ring -gt 40)
$upper = Pixel-Diff $on $dim 320 215 160 70
Check "025 AC-8 the other half of the ring stays as it was ($upper px)" ($upper -lt $ring)
} finally {
  [K]::Up(0x12, 0x38)
  Close-App; Hide-Backdrop
}
