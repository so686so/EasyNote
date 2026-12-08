# Not a check: takes the screenshots and the short animations (GIF) of README.md.
# Start through run.ps1 like a scenario. The files land in the output folder; the ones that
# turned out well are copied to docs/images by hand.
# Frames are taken after each step (the mouse pointer is drawn in, CopyFromScreen leaves it
# out) and put together by the small GIF writer below (no ffmpeg on this PC, no dependency).
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")
Add-Type @'
using System; using System.Text; using System.Runtime.InteropServices;
public static class P {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc cb, IntPtr l);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out RECT r, int size);
  public static IntPtr Other(uint pid, IntPtr main) {
    IntPtr found = IntPtr.Zero;
    EnumWindows((h, l) => {
      uint p; GetWindowThreadProcessId(h, out p);
      if (p != pid || h == main) return true;
      var s = new StringBuilder(200); GetWindowText(h, s, 200);
      if (s.ToString().StartsWith("EasyNote ")) { found = h; return false; }
      return true;
    }, IntPtr.Zero);
    return found;
  }
  public static RECT Frame(IntPtr h) { RECT r; DwmGetWindowAttribute(h, 9, out r, 16); return r; }
}
'@
. (Join-Path $PSScriptRoot "gif.ps1")

$frameDir = Join-Path $ShotDir "frames"
New-Item -ItemType Directory -Force $frameDir | Out-Null
$script:sets = [ordered]@{}
$script:reg = $null
function Main { $script:p.MainWindowHandle }
function Scale { [W]::GetDpiForWindow((Main)) / 96.0 }
function Origin { $o = New-Object W+POINT; [void][W]::ClientToScreen((Main), [ref]$o); $o }
function Client { $c = New-Object W+RECT; [void][W]::GetClientRect((Main), [ref]$c); $s = Scale; @{ W = $c.R / $s; H = $c.B / $s } }
function Away { [void][W]::SetCursorPos(1880, 1000); Start-Sleep -Milliseconds 300 }
# A point of the main window, in CSS px from the top left of its content.
function Point-At($x, $y, $wait = 120) { $o = Origin; $s = Scale; [void][W]::SetCursorPos([int]($o.X + $x * $s), [int]($o.Y + $y * $s)); Start-Sleep -Milliseconds $wait }
function Click { [W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 60; [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero) }
# The part of the screen the next frames are taken from (CSS px of the main window).
function Region($x, $y, $w, $h) { $o = Origin; $s = Scale; $script:reg = @{ X = [int]($o.X + $x * $s); Y = [int]($o.Y + $y * $s); W = [int]($w * $s); H = [int]($h * $s) } }
function Frame($set, $delay = 40, [switch]$Mouse) {
  $r = $script:reg
  $bmp = New-Object Drawing.Bitmap $r.W, $r.H
  $g = [Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen($r.X, $r.Y, 0, 0, $bmp.Size)
  if ($Mouse) {
    $c = [Windows.Forms.Cursor]::Position; $u = Scale; $x = $c.X - $r.X; $y = $c.Y - $r.Y
    $shape = @(@(0, 0), @(0, 16), @(4, 12), @(7, 18), @(9, 17), @(6, 11), @(11, 11)) | ForEach-Object { New-Object Drawing.PointF ($x + $_[0] * $u), ($y + $_[1] * $u) }
    $g.SmoothingMode = 'AntiAlias'
    $g.FillPolygon([Drawing.Brushes]::White, [Drawing.PointF[]]$shape)
    $g.DrawPolygon((New-Object Drawing.Pen ([Drawing.Color]::Black), 1.2), [Drawing.PointF[]]$shape)
  }
  $g.Dispose()
  if (-not $script:sets.Contains($set)) { $script:sets[$set] = @{ files = (New-Object Collections.ArrayList); delays = (New-Object Collections.ArrayList) } }
  $f = Join-Path $frameDir ("{0}-{1:000}.png" -f $set, $script:sets[$set].files.Count)
  $bmp.Save($f); $bmp.Dispose()
  [void]$script:sets[$set].files.Add($f); [void]$script:sets[$set].delays.Add([int]$delay)
}
# Types a text key by key, with a frame after every few keys.
function Type-Text($set, $text, $every = 2, $delay = 12) {
  $i = 0
  foreach ($ch in $text.ToCharArray()) {
    $k = [string]$ch; if ('+^%~(){}[]'.Contains($k)) { $k = "{$k}" }
    Send-Keys $k 70; $i++
    if ($i % $every -eq 0 -or $i -eq $text.Length) { Start-Sleep -Milliseconds 90; Frame $set $delay }
  }
}
function Key($set, $keys, $delay = 60, $wait = 300) { Send-Keys $keys $wait; Frame $set $delay }
# A screenshot of the window as the user sees it (without the invisible resize borders).
function Shot($name) {
  $m = [P]::Frame((Main))
  $bmp = New-Object Drawing.Bitmap ($m.R - $m.L), ($m.B - $m.T)
  $g = [Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen($m.L, $m.T, 0, 0, $bmp.Size); $g.Dispose()
  $bmp.Save((Join-Path $ShotDir $name)); $bmp.Dispose()
}
function Mode-Now { Send-Keys "^s" 600; Mode }
function Set-Mode($want) { for ($i = 0; $i -lt 3 -and (Mode-Now) -ne $want; $i++) { Click-Mode; Away }; "mode: $(Mode-Now) (wanted $want)" }
function Preview { [P]::Other([uint32]$script:p.Id, (Main)) }
function Preview-Shown { $h = Preview; ($h -ne [IntPtr]::Zero) -and [P]::IsWindowVisible($h) }
function Wait-Preview([bool]$shown, $ms = 6000) {
  $sw = [Diagnostics.Stopwatch]::StartNew()
  while ($sw.ElapsedMilliseconds -lt $ms) { if ((Preview-Shown) -eq $shown) { break }; Start-Sleep -Milliseconds 20 }
  Start-Sleep -Milliseconds 500
}

Seed-Tab 1 @'
# EasyNote 메모

가볍고 **핵심 기능만** 쓰기 편한 *마크다운* 메모장.

## 오늘 할 일

- [x] 회의록 정리
- [ ] `README` 고치기
- [ ] 배포 빌드 확인

| 항목      | 예산  | 실측    |
| --------- | ----- | ------- |
| 설치 파일 | 10 MB | 1.35 MB |
| 시작      | 1.5초 | 0.8초   |

> 강조색 #007acc, 경고색 #cca700
'@
Seed-Tab 2 @'
1. 장보기
2. 회의록 정리
3. 메일 답장

price = 100
total = price + price * 2
print(price)
'@
Seed-Tab 3 ""
Seed-Tab 4 @'
# 주간 회의

## 결정한 것

- 배포는 **금요일**
- 설치 파일은 `1.35 MB`

## 할 일

- [x] 회의록 정리
- [ ] 릴리스 노트 쓰기

| 담당 | 일          |
| ---- | ----------- |
| 민수 | 빌드        |
| 지현 | 릴리스 노트 |
'@
Seed-Tab 5 ""

Show-Backdrop
$script:backdrop.SetBounds(0, 0, 1900, 1040); [Windows.Forms.Application]::DoEvents()
$ms = Start-App; "start: $ms ms"; Park 860 600
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }

# README_SHOTS=wrap,table takes only those parts again (all of them when it is not set).
function Want($name) { (-not $env:README_SHOTS) -or (($env:README_SHOTS -split ",") -contains $name) }

# 1. The main screenshot and the syntax modes.
if (Want "stills") {
Away; Start-Sleep -Milliseconds 800; Shot "screenshot-main.png"
Park 520 470; Away
Set-Mode "markdown"; Start-Sleep -Milliseconds 4500; Shot "syntax-markdown.png"
Set-Mode "off"; Start-Sleep -Milliseconds 4500; Shot "syntax-none.png"
Set-Mode "markdown"
}

# 1b. The help window (SPEC-013): F1, the second card (줄 옮기기) opened with its picture.
if (Want "help") {
Park 860 600; Away
Send-Keys "{F1}" 900; Send-Keys "{TAB}" 300; Send-Keys "{DOWN}" 300; Send-Keys "{ENTER}" 1800
Shot "screenshot-help.png"
Send-Keys "{ESC}" 500
}

# 2. The always-on-top pin (right end of the tab bar).
Park 640 440; $c = Client; $W = $c.W
if (Want "pin") {
Region ($W - 280) 0 280 72
Point-At ($W - 150) 52; Frame "pin" 50 -Mouse
Point-At ($W - 70) 34; Frame "pin" 8 -Mouse
Point-At ($W - 15) 15; Frame "pin" 40 -Mouse
Click; Start-Sleep -Milliseconds 350; Frame "pin" 150 -Mouse
Click; Start-Sleep -Milliseconds 350; Frame "pin" 120 -Mouse
Away
}

# 3. Editing: moving a line, Ctrl+D, wrapping a selection.
Send-Keys "^2" 600
Region 0 31 600 176
if (Want "move-line") {
Send-Keys "^{HOME}" 200; Key "move-line" "{DOWN}{DOWN}" 90
Key "move-line" "%{UP}" 60; Key "move-line" "%{UP}" 110
Key "move-line" "%{DOWN}" 60; Key "move-line" "%{DOWN}" 110
}
if (Want "ctrl-d") {
Send-Keys "^{HOME}" 200; Key "ctrl-d" "{DOWN 4}" 70
1..4 | ForEach-Object { Key "ctrl-d" "^d" 50 }
Type-Text "ctrl-d" "cost" 1 28
Frame "ctrl-d" 180
Send-Keys "{ESC}" 200
}
if (Want "wrap") {
Send-Keys "^{HOME}" 200; Send-Keys "{END}" 200; Key "wrap" "+{LEFT 3}" 70
Key "wrap" "{(}" 110
# (Down right after the wrap did not leave the line: go there from the top.)
Send-Keys "^{HOME}" 300; Send-Keys "{DOWN}" 300; Send-Keys "{END}" 300; Key "wrap" "+{LEFT 6}" 70
Key "wrap" "*" 60; Key "wrap" "*" 200
Send-Keys "^s" 500; "wrap text:"; Tab 2
}

# 4. A table: start, fill, a new column.
if (Want "table") {
Send-Keys "^3" 600
Region 0 31 600 160
Frame "table" 50
Type-Text "table" "| Name | Note |" 2 12
Key "table" "{ENTER}" 80 400
Type-Text "table" "EasyNote" 3 12; Key "table" "{TAB}" 60 400
Type-Text "table" "light and fast" 3 12; Key "table" "{TAB}" 90 400
Type-Text "table" "Notepad" 3 12; Key "table" "{TAB}" 50 400
Type-Text "table" "built in" 3 12; Frame "table" 70
Send-Keys "^{HOME}" 200; Send-Keys "{END}" 200; Key "table" "{LEFT}" 60
Key "table" "|" 70 400
Type-Text "table" " Size" 2 14
Key "table" "{TAB}" 100 400
# Tab from the header lands in the first cell of the first row: two more to the new column.
Send-Keys "{TAB}" 300; Key "table" "{TAB}" 40 300
Type-Text "table" "1.35 MB" 2 12; Key "table" "{TAB}" 250 400
Send-Keys "^s" 500; "table text:"; Tab 3
}

# 5. The preview window, opened and closed with its button.
if (Want "preview") {
Send-Keys "^4" 600
$u = Scale
[void][W2]::MoveWindow((Main), [int](640 * $u), 20, [int](560 * $u), [int](460 * $u), $true); Start-Sleep -Milliseconds 800
$c = Client; $bx = $c.W - 61; $by = $c.H - 83
Point-At $bx $by 300; Click; Wait-Preview $true
"preview shown: $(Preview-Shown)"
$m = [P]::Frame((Main)); $v = [P]::Frame((Preview))
"main $($m.L),$($m.T) $($m.R - $m.L)x$($m.B - $m.T)  preview $($v.L),$($v.T) $($v.R - $v.L)x$($v.B - $v.T)"
$script:reg = @{ X = [math]::Min($m.L, $v.L); Y = $m.T; W = [math]::Max($m.R, $v.R) - [math]::Min($m.L, $v.L); H = $m.B - $m.T }
[W]::Front((Main)); Start-Sleep -Milliseconds 300
Point-At $bx $by 200; Click; Wait-Preview $false
Away; Start-Sleep -Milliseconds 600
[W]::Front((Main)); Start-Sleep -Milliseconds 300
Point-At ($bx - 110) ($by - 60); Frame "preview" 60 -Mouse
Point-At ($bx - 40) ($by - 22); Frame "preview" 8 -Mouse
Point-At $bx $by; Frame "preview" 40 -Mouse
Click; Start-Sleep -Milliseconds 120; Frame "preview" 10 -Mouse
Start-Sleep -Milliseconds 150; Frame "preview" 10 -Mouse
Wait-Preview $true; Start-Sleep -Milliseconds 400; Frame "preview" 250 -Mouse
[W]::Front((Main)); Start-Sleep -Milliseconds 300
Click; Start-Sleep -Milliseconds 120; Frame "preview" 10 -Mouse
Wait-Preview $false; Start-Sleep -Milliseconds 300; Frame "preview" 150 -Mouse
Away
}

Close-App; Hide-Backdrop

foreach ($set in $script:sets.Keys) {
  $out = Join-Path $ShotDir "$set.gif"
  [Gif]::Write($out, [string[]]$script:sets[$set].files.ToArray(), [int[]]$script:sets[$set].delays.ToArray())
  $img = [Drawing.Image]::FromFile($out)
  $n = $img.GetFrameCount((New-Object Drawing.Imaging.FrameDimension $img.FrameDimensionsList[0]))
  "{0}.gif: {1}x{2}, {3} frames read back ({4} taken), {5:N0} KB" -f $set, $img.Width, $img.Height, $n, $script:sets[$set].files.Count, ((Get-Item $out).Length / 1KB)
  $img.Dispose()
}
