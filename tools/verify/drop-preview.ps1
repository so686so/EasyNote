# Scenario (SPEC-039 AC-12): a file dropped on the preview window does nothing: no question in
# the main window, no link, the tab and the preview unchanged. The drag comes from the helper
# window of file-drop.ps1 (drag-source.ps1), placed left of the preview so the mouse never
# crosses the main window; the mouse is moved for real.
# Start through run.ps1. Takes the mouse and the keyboard for about one minute.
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
  // The other top-level window of the app whose title starts with "EasyNote" (preview.ps1).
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
$plain = New-Object Text.UTF8Encoding($false)
$LF = [string][char]10
$work = Join-Path $ShotDir "drop-preview-files"
Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force $work | Out-Null
$A = Join-Path $work "a.md"
[IO.File]::WriteAllText($A, "# dropped file" + $LF + "alpha" + $LF, $plain)
$text = "# 미리보기 제목" + $LF + $LF + "본문 글." + $LF
Seed-Tab 1 $text
[IO.File]::WriteAllText((Join-Path $dir "session.json"), '{"version":1,"settings":{"glass":false}}', $plain)

function Main { $script:p.MainWindowHandle }
function Scale { [W]::GetDpiForWindow((Main)) / 96.0 }
function Preview { [P]::Other([uint32]$script:p.Id, (Main)) }
function Preview-Shown { $h = Preview; ($h -ne [IntPtr]::Zero) -and [P]::IsWindowVisible($h) }
function Wait-Preview([bool]$shown, $ms = 6000) {
  $sw = [Diagnostics.Stopwatch]::StartNew()
  while ($sw.ElapsedMilliseconds -lt $ms) { if ((Preview-Shown) -eq $shown) { break }; Start-Sleep -Milliseconds 20 }
  Start-Sleep -Milliseconds 500; $sw.ElapsedMilliseconds
}
function Away { [void][W]::SetCursorPos(1880, 1000); Start-Sleep -Milliseconds 300 }
function Expect($label, $actual, $expected) {
  $ok = $actual -ceq $expected
  Check $label $ok
  if (-not $ok) { "  got: $actual"; "  expected: $expected" }
}
# Nothing is written before the first change: no file yet reads as no tabs.
function Session { Start-Sleep -Milliseconds 1600; $f = Join-Path $dir "session.json"; if (Test-Path $f) { [IO.File]::ReadAllText($f) | ConvertFrom-Json } else { @{ tabs = @() } } }
function Link-Path($n) { $l = ((Session).tabs | Where-Object { $_.id -eq $n }).link; if ($l) { $l.path } else { "" } }
function Move-To($x, $y) { [void][W]::SetCursorPos($x, $y); [W]::mouse_event(0x0001, 0, 0, 0, [UIntPtr]::Zero) }
# A screen rectangle (device px) as a bitmap, and how many pixels differ between two of them.
function Screen-Bitmap($r) {
  $bmp = New-Object Drawing.Bitmap ($r.R - $r.L), ($r.B - $r.T)
  $g = [Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen($r.L, $r.T, 0, 0, $bmp.Size); $g.Dispose()
  $bmp
}
function Pixel-Diff($a, $z) {
  $n = 0
  for ($y = 0; $y -lt $a.Height; $y += 3) { for ($x = 0; $x -lt $a.Width; $x += 3) {
    $c = $a.GetPixel($x, $y); $d = $z.GetPixel($x, $y)
    if (([Math]::Abs($c.R - $d.R) + [Math]::Abs($c.G - $d.G) + [Math]::Abs($c.B - $d.B)) -gt 40) { $n++ }
  } }
  $n
}
function Main-Rect { $r = New-Object W+RECT; [void][W]::GetWindowRect((Main), [ref]$r); $r }

# Drags the files from the helper window to a screen point (device px) and lets go there.
function Drag-Files-To([string[]]$files, $toX, $toY, $sourceX, $sourceY, [string]$Shot) {
  $list = Join-Path $work "drag-list.txt"; $ready = Join-Path $work "drag-ready.txt"
  [IO.File]::WriteAllLines($list, $files, $plain)
  Remove-Item $ready -ErrorAction SilentlyContinue
  $source = Start-Process powershell -PassThru -WindowStyle Hidden -ArgumentList @(
    "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "`"$(Join-Path $PSScriptRoot 'drag-source.ps1')`"",
    "-X", $sourceX, "-Y", $sourceY, "-List", "`"$list`"", "-Ready", "`"$ready`"")
  $sw = [Diagnostics.Stopwatch]::StartNew()
  while (-not (Test-Path $ready) -and $sw.ElapsedMilliseconds -lt 8000) { Start-Sleep -Milliseconds 50 }
  if (-not (Test-Path $ready)) { "  the drag source did not come up"; Stop-Process -Id $source.Id -Force -ErrorAction SilentlyContinue; return $false }
  Start-Sleep -Milliseconds 300
  $from = @{ X = $sourceX + 60; Y = $sourceY + 40 }
  Move-To $from.X $from.Y; Start-Sleep -Milliseconds 200
  [W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 200
  $steps = 16
  for ($i = 1; $i -le $steps; $i++) {
    Move-To ([int]($from.X + ($toX - $from.X) * $i / $steps)) ([int]($from.Y + ($toY - $from.Y) * $i / $steps))
    Start-Sleep -Milliseconds 30
  }
  Move-To ($toX + 2) ($toY + 2); Start-Sleep -Milliseconds 600
  if ($Shot) { (Screen-Bitmap @{ L = [Math]::Max(0, $sourceX - 10); T = [Math]::Max(0, (Main-Rect).T - 10); R = (Main-Rect).R + 10; B = (Main-Rect).B + 10 }).Save((Join-Path $ShotDir $Shot)) }
  [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero)
  Start-Sleep -Milliseconds 400
  Stop-Process -Id $source.Id -Force -ErrorAction SilentlyContinue
  Away
  Start-Sleep -Milliseconds 1500
  $true
}

Show-Backdrop
$script:backdrop.SetBounds(0, 0, 1920, 1032)
$ms = Start-App; "start: $ms ms"
# The main window right of the middle; the preview (480 CSS px, on the left by default) fits
# left of it, and the helper window left of the preview.
$u = Scale
[void][W2]::MoveWindow((Main), [int](680 * $u), [int](40 * $u), [int](800 * $u), [int](640 * $u), $true); Start-Sleep -Milliseconds 700
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }
Away; Send-Keys "^'" 100
"preview shown after $(Wait-Preview $true) ms"
Check "039 AC-12 the preview window is open" (Preview-Shown)
if (-not (Preview-Shown)) { "no preview window - aborting"; Close-App; Hide-Backdrop; exit 1 }
Start-Sleep -Milliseconds 1500
$v = [P]::Frame((Preview)); $m = [P]::Frame((Main))
"preview $($v.L),$($v.T) $($v.R - $v.L)x$($v.B - $v.T), main $($m.L),$($m.T) $($m.R - $m.L)x$($m.B - $m.T)"
$sourceX = $v.L - [int](160 * $u); $sourceY = $v.T + [int](120 * $u)
if ($sourceX -lt 0) { "  no room left of the preview for the helper window ($sourceX) - it starts at 0"; $sourceX = 0 }
$vRect = @{ L = $v.L; T = $v.T; R = $v.R; B = $v.B }
$mRect = @{ L = $m.L; T = $m.T; R = $m.R; B = $m.B }
$preview0 = Screen-Bitmap $vRect; $preview0.Save((Join-Path $ShotDir "dp1-preview-before.png"))
$main0 = Screen-Bitmap $mRect

$ok = Drag-Files-To @($A) ([int](($v.L + $v.R) / 2)) ([int](($v.T + $v.B) / 2)) $sourceX $sourceY -Shot "dp2-held-over-preview.png"
Check "039 AC-12 the drag ran" ($ok -eq $true)
$preview1 = Screen-Bitmap $vRect; $preview1.Save((Join-Path $ShotDir "dp3-preview-after.png"))
$main1 = Screen-Bitmap $mRect; $main1.Save((Join-Path $ShotDir "dp4-main-after.png"))
$mainDiff = Pixel-Diff $main0 $main1; $previewDiff = Pixel-Diff $preview0 $preview1
# A question would cover the middle of the main window (480 x 150 CSS px and more).
Check "039 AC-12 no question in the main window ($mainDiff changed sample pixels)" ($mainDiff -lt 300)
Check "039 AC-12 the preview still shows the tab, not the file ($previewDiff changed sample pixels)" ($previewDiff -lt 300)
Check "039 AC-12 the preview window is still open" (Preview-Shown)
Send-Keys "^s" 800
Expect "039 AC-12 tab 1 is unchanged" (Tab 1) $text
Expect "039 AC-12 tab 1 is not linked" (Link-Path 1) ""

# Control: the same drag let go over the main window does reach the app (a question comes),
# so the drop above was really delivered to the preview. Esc turns the question down.
$main2 = Screen-Bitmap $mRect
[void](Drag-Files-To @($A) ([int](($m.L + $m.R) / 2)) ([int](($m.T + $m.B) / 2)) $sourceX $sourceY)
$main3 = Screen-Bitmap $mRect; $main3.Save((Join-Path $ShotDir "dp5-main-control.png"))
$controlDiff = Pixel-Diff $main2 $main3
Check "039 AC-12 control: the same drag over the main window brings the question ($controlDiff changed sample pixels)" ($controlDiff -ge 300)
[W]::Front((Main)); Start-Sleep -Milliseconds 400; Send-Keys "{ESC}" 800
Expect "039 AC-12 control: Esc turned it down, tab 1 is not linked" (Link-Path 1) ""

Send-Keys "^'" 100; [void](Wait-Preview $false)
Close-App; Hide-Backdrop
