# Scenario (SPEC-038 3.6, AC-25): one press on the close button (X) closes the window, also when
# it is always on top, has linked tabs and another program has the focus. Before the fix the
# press brought the window to the front, started the look at the linked files and was dropped.
# Start through run.ps1. Takes the mouse for about a minute.
param([string]$Exe, [string]$ShotDir)
. "$PSScriptRoot\lib.ps1"
Add-Type @'
using System; using System.Runtime.InteropServices;
public static class Taskbar { [DllImport("user32.dll")] public static extern IntPtr FindWindow(string c, string n); }
'@
$utf8 = New-Object Text.UTF8Encoding($false)
$work = Join-Path $ShotDir "close-files"
New-Item -ItemType Directory -Force $work | Out-Null

# A session like a real one: always on top, tabs 1 and 3 linked to files.
function Seed([switch]$NoLinks) {
  if (Test-Path $dir) { Remove-Item $dir -Recurse -Force }
  New-Item -ItemType Directory -Force $dir | Out-Null
  $tabs = @()
  foreach ($n in 1..5) {
    $text = "tab $n`nline two`n"
    [IO.File]::WriteAllText((Join-Path $dir "tab-$n.md"), $text, $utf8)
    $link = $null
    if (-not $NoLinks -and ($n -eq 1 -or $n -eq 3)) {
      $f = Join-Path $work "file-$n.md"
      [IO.File]::WriteAllText($f, $text, $utf8)
      $link = @{ path = $f; eol = "lf"; bom = $false; encoding = "utf8" }
    }
    $tabs += @{ id = $n; cursor = 0; scrollLine = 0; name = $null; protected = $false; marks = @(); pins = @(); folds = @(); link = $link }
  }
  $session = @{ version = 1; activeTab = 1; order = @(1, 2, 3, 4, 5); settings = @{ alwaysOnTop = $true }; tabs = $tabs }
  [IO.File]::WriteAllText((Join-Path $dir "session.json"), ($session | ConvertTo-Json -Depth 6), $utf8)
}
# The X of the title bar: 46 px wide caption buttons, so its middle is 23 px from the right edge.
function Press-Close {
  $h = $script:p.MainWindowHandle
  $u = [W]::GetDpiForWindow($h) / 96.0
  $r = New-Object W+RECT; [void][W]::GetWindowRect($h, [ref]$r)
  if (($r.R - $r.L) -lt 300) { return $false }
  [void][W]::SetCursorPos([int]($r.R - 24 * $u), [int]($r.T + 16 * $u)); Start-Sleep -Milliseconds 120
  [W]::mouse_event(0x2, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 90
  [W]::mouse_event(0x4, 0, 0, 0, [UIntPtr]::Zero)
  $true
}
function Closes-Once($label, [switch]$Inactive, [switch]$NoLinks) {
  Seed -NoLinks:$NoLinks
  [void](Start-App)
  Park
  Start-Sleep -Milliseconds 1500
  if ($Inactive) { [W]::Front([Taskbar]::FindWindow("Shell_TrayWnd", $null)); Start-Sleep -Milliseconds 800 }
  $front = In-Front
  $pressed = Press-Close
  $closed = $pressed -and $script:p.WaitForExit(3000)
  if (-not $script:p.HasExited) { Get-Process easynote -ErrorAction SilentlyContinue | Stop-Process -Force }
  Start-Sleep -Milliseconds 800
  Check "$label (app in front before the press: $front)" $closed
}

Closes-Once "038 AC-25 linked tabs, always on top, another program in front: one press closes" -Inactive
Closes-Once "038 AC-25 the same again" -Inactive
Closes-Once "038 AC-25 linked tabs, the app in front: one press closes"
Closes-Once "038 AC-25 no linked tabs, another program in front: one press closes" -Inactive -NoLinks
