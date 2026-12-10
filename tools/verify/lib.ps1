# Shared helpers for scripted checks of the release build. Dot-source from a scenario
# script that declares param([string]$Exe, [string]$ShotDir). Always start scenarios through
# run.ps1: it moves the real notes folder aside and puts it back afterwards.
Add-Type -AssemblyName System.Drawing, System.Windows.Forms
Add-Type @'
using System; using System.Runtime.InteropServices;
public static class W {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr h, ref POINT p);
  [DllImport("user32.dll")] public static extern uint GetDpiForWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint flags, int dx, int dy, int data, UIntPtr extra);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint a, uint b, bool attach);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr h);
  public static void Front(IntPtr h) {
    uint pid; uint fg = GetWindowThreadProcessId(GetForegroundWindow(), out pid); uint me = GetCurrentThreadId();
    AttachThreadInput(me, fg, true); BringWindowToTop(h); SetForegroundWindow(h); AttachThreadInput(me, fg, false);
  }
}
'@
[void][W]::SetProcessDPIAware()
# Per-monitor awareness for this thread: with monitors of different scale, a process that is
# only system-aware sees the other monitor's coordinates stretched (a 1920 px wide monitor at
# 100 % next to a 125 % one shows up 2400 px wide), and moves and drags land short.
Add-Type @"
using System; using System.Runtime.InteropServices;
public static class Dpi { [DllImport("user32.dll")] public static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context); }
"@
[void][Dpi]::SetThreadDpiAwarenessContext([IntPtr](-4))
$dir = Join-Path $env:APPDATA "com.easynote.app\session"
$script:p = $null

# SPEC-062: a session a scenario wrote by hand has no "last seen version", and the app would
# open the "what is new" popup over the scenario. Such a session gets the version of the
# build, as if its changes had been shown. -News keeps it as written (the popup's own checks).
function Mark-News-Seen {
  $file = Join-Path $dir "session.json"
  if (-not (Test-Path $file)) { return }
  $text = [IO.File]::ReadAllText($file)
  if ($text -match '"lastSeen"') { return }
  $conf = [IO.File]::ReadAllText((Join-Path $PSScriptRoot "..\..\src-tauri\tauri.conf.json"))
  if ($conf -notmatch '"version"\s*:\s*"([^"]+)"') { return }
  $at = $text.IndexOf("{")
  if ($at -lt 0) { return }
  $text = $text.Insert($at + 1, "`"update`":{`"lastSeen`":`"$($Matches[1])`"},")
  [IO.File]::WriteAllText($file, $text, (New-Object Text.UTF8Encoding($false)))
}

function Start-App([switch]$News) {
  if (-not $News) { Mark-News-Seen }
  $sw = [Diagnostics.Stopwatch]::StartNew()
  $script:p = Start-Process $Exe -PassThru
  while ($sw.ElapsedMilliseconds -lt 15000) {
    $script:p.Refresh()
    if ($script:p.MainWindowHandle -ne 0 -and [W]::IsWindowVisible($script:p.MainWindowHandle)) {
      $r = New-Object W+RECT
      [void][W]::GetWindowRect($script:p.MainWindowHandle, [ref]$r)
      if (($r.R - $r.L) -gt 300) { break }
    }
    Start-Sleep -Milliseconds 5
  }
  $ms = $sw.ElapsedMilliseconds
  Start-Sleep -Milliseconds 1500
  $script:p.Refresh()
  [W]::Front($script:p.MainWindowHandle)
  Start-Sleep -Milliseconds 500
  $ms
}
function In-Front { [W]::GetForegroundWindow() -eq $script:p.MainWindowHandle }
function Send-Keys($keys, $wait = 350) {
  if (-not (In-Front)) { [W]::Front($script:p.MainWindowHandle); Start-Sleep -Milliseconds 500 }
  if (-not (In-Front)) { "  SKIPPED (window not in front): $keys"; return }
  [Windows.Forms.SendKeys]::SendWait($keys)
  Start-Sleep -Milliseconds $wait
}
function Save-Shot($name) {
  $r = New-Object W+RECT
  [void][W]::GetWindowRect($script:p.MainWindowHandle, [ref]$r)
  $w = $r.R - $r.L; $top = 170; $bottom = 110
  $bmp = New-Object Drawing.Bitmap $w, ($top + $bottom)
  $g = [Drawing.Graphics]::FromImage($bmp)
  $g.CopyFromScreen($r.L, $r.T, 0, 0, (New-Object Drawing.Size $w, $top))
  $g.CopyFromScreen($r.L, ($r.B - $bottom), 0, $top, (New-Object Drawing.Size $w, $bottom))
  $bmp.Save((Join-Path $ShotDir $name))
}
function Close-App {
  [void]$script:p.CloseMainWindow()
  if (-not $script:p.WaitForExit(6000)) { Get-Process easynote -ErrorAction SilentlyContinue | Stop-Process -Force }
  Start-Sleep -Milliseconds 600
}
function Tab($n) { $f = Join-Path $dir "tab-$n.md"; if (Test-Path $f) { [IO.File]::ReadAllText($f) } else { "<missing>" } }
function Check($label, $ok) { "{0} {1}" -f $(if ($ok) { "PASS" } else { "FAIL" }), $label }

# Screen position of the middle of the tab at a bar position (0..4).
function Tab-Point($position) {
  $h = $script:p.MainWindowHandle
  $c = New-Object W+RECT; [void][W]::GetClientRect($h, [ref]$c)
  $o = New-Object W+POINT; [void][W]::ClientToScreen($h, [ref]$o)
  $scale = [W]::GetDpiForWindow($h) / 96.0
  $tabWidth = ($c.R - $c.L) / 5.0
  @{ X = [int]($o.X + $tabWidth * ($position + 0.5)); Y = [int]($o.Y + 16 * $scale); W = $tabWidth }
}
function Wheel([int]$notches) {
  # negative data = wheel down
  $sign = if ($notches -gt 0) { -120 } else { 120 }
  for ($i = 0; $i -lt [math]::Abs($notches); $i++) { [W]::mouse_event(0x0800, 0, 0, $sign, [UIntPtr]::Zero); Start-Sleep -Milliseconds 260 }
}
function Drag-Tab($from, $to, [switch]$EscapeMidway, [string]$MidShot) {
  $a = Tab-Point $from; $b = Tab-Point $to
  [void][W]::SetCursorPos($a.X, $a.Y); Start-Sleep -Milliseconds 150
  [W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 120
  $steps = 14
  for ($i = 1; $i -le $steps; $i++) {
    [void][W]::SetCursorPos([int]($a.X + ($b.X - $a.X) * $i / $steps), $a.Y)
    Start-Sleep -Milliseconds 30
  }
  Start-Sleep -Milliseconds 300
  if ($MidShot) { Save-Shot $MidShot }
  if ($EscapeMidway) { [Windows.Forms.SendKeys]::SendWait("{ESC}"); Start-Sleep -Milliseconds 300 }
  [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero)
  Start-Sleep -Milliseconds 500
}
Add-Type @"
using System; using System.Runtime.InteropServices;
public static class W2 { [DllImport("user32.dll")] public static extern bool MoveWindow(IntPtr h, int x, int y, int w, int h2, bool repaint); }
"@
# Keep the window in the top left, clear of notification popups in the screen corner
# (an antivirus popup there once swallowed a scripted click).
# The size is in CSS px (multiplied by the scale of the monitor), so that the points a scenario
# clicks are the same on a 100 % and a 125 % screen.
function Park($w = 1000, $h = 800) { $u = [W]::GetDpiForWindow($script:p.MainWindowHandle) / 96.0; [void][W2]::MoveWindow($script:p.MainWindowHandle, 20, 20, [int]($w * $u), [int]($h * $u), $true); Start-Sleep -Milliseconds 500 }
# The text area is translucent: a black window behind keeps other windows out of screenshots.
function Show-Backdrop {
  $script:backdrop = New-Object Windows.Forms.Form
  $script:backdrop.FormBorderStyle = 'None'; $script:backdrop.BackColor = 'Black'; $script:backdrop.ShowInTaskbar = $false
  $script:backdrop.StartPosition = 'Manual'; $script:backdrop.SetBounds(0, 0, 1400, 1000)
  $script:backdrop.Show(); [Windows.Forms.Application]::DoEvents()
}
function Hide-Backdrop { if ($script:backdrop) { $script:backdrop.Close(); $script:backdrop = $null } }
# Writes the text of a tab before the app starts (tab 1..5).
function Seed-Tab($n, $text) {
  New-Item -ItemType Directory -Force $dir | Out-Null
  [IO.File]::WriteAllText((Join-Path $dir "tab-$n.md"), $text.Replace("`r`n", "`n"), (New-Object Text.UTF8Encoding($false)))
}
function Full-Shot($name) {
  $r = New-Object W+RECT; [void][W]::GetWindowRect($script:p.MainWindowHandle, [ref]$r)
  $bmp = New-Object Drawing.Bitmap ($r.R - $r.L), ($r.B - $r.T)
  $g = [Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen($r.L, $r.T, 0, 0, $bmp.Size)
  $bmp.Save((Join-Path $ShotDir $name))
}
function Click-Mode {
  $h = $script:p.MainWindowHandle
  $c = New-Object W+RECT; [void][W]::GetClientRect($h, [ref]$c)
  $o = New-Object W+POINT; [void][W]::ClientToScreen($h, [ref]$o)
  $scale = [W]::GetDpiForWindow($h) / 96.0
  [void][W]::SetCursorPos([int]($o.X + $c.R - 29 * $scale), [int]($o.Y + $c.B - 83 * $scale)); Start-Sleep -Milliseconds 200
  [W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 600
}
function Mode { $j = [IO.File]::ReadAllText((Join-Path $dir "session.json")); if ($j -match '"highlightMode"\s*:\s*"(\w+)"') { $Matches[1] } else { "<none>" } }
