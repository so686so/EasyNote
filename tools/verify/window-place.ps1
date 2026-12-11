# Scenario (SPEC-014 AC-14): a saved window place that is on no screen (the monitor it was on
# is gone) is not used: the window comes up on a screen. A place on the screen is kept.
# Read from the rectangle of the window. Start through run.ps1. The window comes to the front
# twice; neither the mouse nor the keyboard is used. About 20 seconds.
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")
$utf8 = New-Object Text.UTF8Encoding($false)
function Rect { $r = New-Object W+RECT; [void][W]::GetWindowRect($script:p.MainWindowHandle, [ref]$r); $r }
# Enough of the title bar on some screen to take hold of the window.
function On-Screen($r) {
  foreach ($s in [Windows.Forms.Screen]::AllScreens) {
    $b = $s.Bounds
    if ($r.R -gt $b.Left + 80 -and $r.L -lt $b.Right - 80 -and $r.T -ge $b.Top - 20 -and $r.T -lt $b.Bottom - 60) { return $true }
  }
  $false
}
function Place($x, $y) {
  New-Item -ItemType Directory -Force $dir | Out-Null
  [IO.File]::WriteAllText((Join-Path $dir "window.json"), "{`"x`":$x,`"y`":$y,`"width`":900,`"height`":700,`"maximized`":false}", $utf8)
}

Seed-Tab 1 "창 자리"
Place 300 200
$ms = Start-App; "start: $ms ms"
$r = Rect
Check "pre a saved place on the screen is used ($($r.L), $($r.T))" ([Math]::Abs($r.L - 300) -le 12 -and [Math]::Abs($r.T - 200) -le 12)
Full-Shot "w1-kept.png"
Close-App

# Far left of and far above every screen, as after a monitor was taken away.
Place -30000 -30000
$ms = Start-App; "start: $ms ms"
$r = Rect
Check "014 AC-14 a saved place on no screen: the window comes up on a screen ($($r.L), $($r.T))" (On-Screen $r)
Full-Shot "w2-back-on-screen.png"
Close-App
