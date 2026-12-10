# Scenario (SPEC-054): the mouse resting on a chip of the shortcut hints explains it after 0.5 s,
# and some chips are pressed to run their function. Chips are found by their grey in the
# pixels; what ran is read from session.json, the saved tabs and the screen.
# Start through run.ps1. Takes the mouse and the keyboard for about four minutes.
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
$text = ("첫 줄", "둘째 줄", "셋째 줄") -join $LF
Seed-Tab 1 $text
[IO.File]::WriteAllText((Join-Path $dir "session.json"), '{"version":1,"settings":{"glass":false}}', $utf8)

function Scale { [W]::GetDpiForWindow($script:p.MainWindowHandle) / 96.0 }
function Client { $h = $script:p.MainWindowHandle; $c = New-Object W+RECT; [void][W]::GetClientRect($h, [ref]$c); $s = Scale; @{ W = $c.R / $s; H = $c.B / $s } }
function Point-At($x, $y) {
  $o = New-Object W+POINT; [void][W]::ClientToScreen($script:p.MainWindowHandle, [ref]$o); $s = Scale
  [void][W]::SetCursorPos([int]($o.X + $x * $s), [int]($o.Y + $y * $s)); Start-Sleep -Milliseconds 60
  [W]::mouse_event(0x0001, 1, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 30
  [W]::mouse_event(0x0001, -1, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 160
}
function Press { [W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 60; [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 400 }
function Away { [void][W]::SetCursorPos(1300, 980); Start-Sleep -Milliseconds 300 }
function Session { Send-Keys "^s" 800; [IO.File]::ReadAllText((Join-Path $dir "session.json")) | ConvertFrom-Json }
function Tab-State($n) { (Session).tabs | Where-Object { $_.id -eq $n } }
function Saved($n) { Send-Keys "^s" 800; Tab $n }
function Expect($label, $actual, $expected) {
  $ok = $actual -ceq $expected
  Check $label $ok
  if (-not $ok) { "  got: $actual"; "  expected: $expected" }
}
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
  for ($py = $b.T; $py -lt $b.B; $py++) { for ($px = $b.L; $px -lt $b.R; $px++) {
    $c = $a.GetPixel($px, $py); $d = $z.GetPixel($px, $py)
    if (([Math]::Abs($c.R - $d.R) + [Math]::Abs($c.G - $d.G) + [Math]::Abs($c.B - $d.B)) -gt 24) { $n++ }
  } }
  $n
}
# Blue (memo mode colour) told by its hue: the monitor is colour-managed (see mode-hints.ps1).
function Blue-Count($bmp, $x, $y, $w, $h) {
  $b = Box $bmp $x $y $w $h; $n = 0
  for ($py = $b.T; $py -lt $b.B; $py++) { for ($px = $b.L; $px -lt $b.R; $px++) {
    $c = $bmp.GetPixel($px, $py)
    if ($c.GetSaturation() -ge 0.35 -and $c.GetBrightness() -ge 0.2 -and $c.GetHue() -ge 195 -and $c.GetHue() -le 245) { $n++ }
  } }
  $n
}
# The help box: dark grey in its top padding, while the tint around it is bluish (radial-bar.ps1).
function Is-Card($bmp) {
  $y = 31 + ($H - 53) / 2
  $b = Box $bmp ($W / 2 - 100) ($y - 40) 12 5; $sum = 0; $n = 0
  for ($py = $b.T; $py -lt $b.B; $py++) { for ($px = $b.L; $px -lt $b.R; $px++) { $c = $bmp.GetPixel($px, $py); $sum += [Math]::Max($c.B, $c.G) - $c.R; $n++ } }
  ($sum / [Math]::Max($n, 1)) -lt 10
}
# The chips: grey rgb(66 66 72 / 80%) over the text background. Runs of chip pixels along one
# axis inside a box, as CSS ranges with the middle of the other axis.
function Chip-Like($c) { [Math]::Abs($c.R - 59) + [Math]::Abs($c.G - 59) + [Math]::Abs($c.B - 64) -le 18 }
function Chips($bmp, $x, $y, $w, $h, [switch]$Across) {
  $b = Box $bmp $x $y $w $h; $s = Scale
  $outer = if ($Across) { $b.L..($b.R - 1) } else { $b.T..($b.B - 1) }
  $hits = @()
  foreach ($i in $outer) {
    $n = 0; $sum = 0
    if ($Across) { for ($j = $b.T; $j -lt $b.B; $j++) { if (Chip-Like ($bmp.GetPixel($i, $j))) { $n++; $sum += $j } } }
    else { for ($j = $b.L; $j -lt $b.R; $j++) { if (Chip-Like ($bmp.GetPixel($j, $i))) { $n++; $sum += $j } } }
    if ($n -ge 3) { $hits += ,@($i, ($sum / $n)) }
  }
  $runs = @(); $start = $null; $last = $null; $mid = @()
  foreach ($hit in $hits) {
    if ($null -ne $last -and $hit[0] - $last -gt 3) { $runs += ,@($start, $last, (($mid | Measure-Object -Average).Average)); $start = $null; $mid = @() }
    if ($null -eq $start) { $start = $hit[0] }
    $last = $hit[0]; $mid += $hit[1]
  }
  if ($null -ne $start) { $runs += ,@($start, $last, (($mid | Measure-Object -Average).Average)) }
  # As points to aim at (CSS px): the middle of each run.
  $runs | Where-Object { $_[1] - $_[0] -ge [int](8 * $s) } | ForEach-Object {
    if ($Across) { @{ X = (($_[0] + $_[1]) / 2) / $s; Y = $_[2] / $s; L = $_[0] / $s; R = $_[1] / $s } }
    else { @{ X = $_[2] / $s; Y = (($_[0] + $_[1]) / 2) / $s; T = $_[0] / $s; B = $_[1] / $s } }
  }
}
function Ctrl-Down { [K]::Down(0x11, 0x1D) }
function Ctrl-Up { [K]::Up(0x11, 0x1D) }
function Alt-Down { [K]::Down(0x12, 0x38) }
function Alt-Up { [K]::Up(0x12, 0x38) }
# The mouse waits over the tab bar, so that no ring comes up when the modifier goes down.
function Park-Mouse { Point-At 300 15 }

Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }
$c = Client; $W = $c.W; $H = $c.H
# The palette comes up in the middle of the window; its input box is about 70 px above the middle.
$palettePlace = @{ X = $W / 2 - 150; Y = $H / 2 - 120; W = 300; H = 100 }
# Esc to the dialog that has the keyboard (not through Send-Keys, which brings the main window
# to the front first and so sends the key to it).
function Close-Dialog {
  for ($i = 0; $i -lt 4 -and -not (In-Front); $i++) { [Windows.Forms.SendKeys]::SendWait("{ESC}"); Start-Sleep -Milliseconds 600 }
}
function Palette-Diff($a, $z) { Pixel-Diff $a $z $palettePlace.X $palettePlace.Y $palettePlace.W $palettePlace.H }

try {
"--- finding the chips ---"
Send-Keys "^{HOME}" 200; Send-Keys "{END}" 200; Park-Mouse; $base = Grab
Ctrl-Down; Start-Sleep -Milliseconds 700; $held = Grab; Full-Shot "h0-ctrl-chips.png"; Ctrl-Up; Start-Sleep -Milliseconds 400
$corner = @(Chips $held ($W - 200) 33 196 60)
$cursorRow = @(Chips $held 60 36 600 18 -Across)
"top right chips: $($corner.Count) ($(($corner | ForEach-Object { '{0:N0},{1:N0}' -f $_.X, $_.Y }) -join ' / '))"
"chips beside the cursor: $($cursorRow.Count) ($(($cursorRow | ForEach-Object { '{0:N0},{1:N0}' -f $_.X, $_.Y }) -join ' / '))"
Check "pre found the 명령창 and 파일 가져오기 chips" ($corner.Count -ge 2)
Check "pre found the H and M chips beside the cursor (PgUp is dim with no pins)" ($cursorRow.Count -ge 2)
$Pal = $corner[0]; $O = $corner[1]; $Hc = $cursorRow[0]; $Mc = $cursorRow[1]

"--- AC-1: two seconds on the 명령창 chip explain it ---"
Park-Mouse; Ctrl-Down; Start-Sleep -Milliseconds 600; Point-At $Pal.X $Pal.Y
$early = Grab
Start-Sleep -Milliseconds 600; $lit = Grab; Full-Shot "h1-palette-chip-lit.png"
$b1 = Blue-Count $early ($Pal.X - 12) ($Pal.Y - 5) 24 10; $b2 = Blue-Count $lit ($Pal.X - 12) ($Pal.Y - 5) 24 10
Check "054 AC-1 at 0.3 s the chip is still grey ($b1 blue px)" ($b1 -lt 20)
Check "054 AC-1 at 0.9 s the chip is the mode colour ($b2 blue px)" ($b2 -ge 40)
Check "054 AC-1 the help box is in the middle of the text" (Is-Card $lit)
Check "054 AC-1 the text area is tinted ($(Pixel-Diff $early $lit 100 150 200 100))" ((Pixel-Diff $early $lit 100 150 200 100) -gt 5000)

"--- AC-2: pressing the lit chip opens the palette ---"
Press; Start-Sleep -Milliseconds 300; $after = Grab; Ctrl-Up; Start-Sleep -Milliseconds 500; Full-Shot "h2-palette-open.png"
Check "054 AC-2 the palette opened ($(Palette-Diff $base $after))" ((Palette-Diff $base $after) -gt 500)
$b3 = Blue-Count $after ($Pal.X - 12) ($Pal.Y - 5) 24 10
Check "054 AC-2 the lit chip is gone ($b3 blue px)" ($b3 -lt 20)
Send-Keys "abc" 300; Send-Keys "{ESC}" 400
Expect "054 AC-2 what was typed went to the palette, not the text" (Saved 1) $text

"--- AC-1: pressing before the two seconds does nothing ---"
Park-Mouse; $base = Grab; Ctrl-Down; Start-Sleep -Milliseconds 600; Point-At $Pal.X $Pal.Y
Press; Start-Sleep -Milliseconds 300; $early = Grab; Ctrl-Up; Start-Sleep -Milliseconds 400
Check "054 AC-2 3.3 a press before 0.5 s opens no palette ($(Palette-Diff $base $early))" ((Palette-Diff $base $early) -lt 200)

"--- AC-3: the H and M chips mark and pin the line, the O chip opens a file ---"
Send-Keys "^{HOME}" 200; Send-Keys "{END}" 200
Park-Mouse; Ctrl-Down; Start-Sleep -Milliseconds 600; Point-At $Hc.X $Hc.Y; Start-Sleep -Milliseconds 800; Press; Ctrl-Up; Start-Sleep -Milliseconds 800; Full-Shot "h2b-h-chip-pressed.png"
Expect "054 AC-3 the H chip highlights line 1" (@((Tab-State 1).marks) -join ",") "1"
Send-Keys "^{HOME}" 200; Send-Keys "{END}" 200
Park-Mouse; Ctrl-Down; Start-Sleep -Milliseconds 600; Point-At $Mc.X $Mc.Y; Start-Sleep -Milliseconds 800; Press; Ctrl-Up; Start-Sleep -Milliseconds 400
Expect "054 AC-3 the M chip pins line 1" (@((Tab-State 1).pins) -join ",") "1"
Send-Keys "^{HOME}" 200; Send-Keys "{END}" 200
Park-Mouse; Ctrl-Down; Start-Sleep -Milliseconds 600; Point-At $O.X $O.Y; Start-Sleep -Milliseconds 800; Press; Ctrl-Up; Start-Sleep -Milliseconds 1500
Full-Shot "h3-open-file.png"
$front = [W]::GetForegroundWindow()
Check "054 AC-3 the O chip opens the file choice (another window in front)" ($front -ne $script:p.MainWindowHandle)
Close-Dialog
Check "pre the file choice closed again" (In-Front)

"--- AC-4: the Alt chips: line wrap and character repair ---"
Park-Mouse; Alt-Down; Start-Sleep -Milliseconds 700; $held = Grab; Alt-Up; Start-Sleep -Milliseconds 400
$altCorner = @(Chips $held ($W - 200) 33 196 60)
Check "pre found the 줄바꿈 and 문자 복구 chips" ($altCorner.Count -ge 2)
$wrapBefore = (Session).settings.lineWrap
Park-Mouse; Alt-Down; Start-Sleep -Milliseconds 600; Point-At $altCorner[0].X $altCorner[0].Y; Start-Sleep -Milliseconds 800
$lit = Grab; Full-Shot "h4-wrap-chip-lit.png"
Check "054 AC-4 the 줄바꿈 chip is explained" (Is-Card $lit)
Press; Alt-Up; Start-Sleep -Milliseconds 500
Check "054 AC-4 the 줄바꿈 chip switches line wrap ($wrapBefore -> $((Session).settings.lineWrap))" ((Session).settings.lineWrap -ne $wrapBefore)
Send-Keys "%z" 500
Park-Mouse; $base = Grab; Alt-Down; Start-Sleep -Milliseconds 600; Point-At $altCorner[1].X $altCorner[1].Y; Start-Sleep -Milliseconds 800
Press; Alt-Up; Start-Sleep -Milliseconds 600; $after = Grab; Full-Shot "h5-repair.png"
Check "054 AC-4 the 문자 복구 chip runs the repair (a notice or the repair bar, $(Pixel-Diff $base $after 0 ($H - 120) 500 100))" ((Pixel-Diff $base $after 0 ($H - 120) 500 100) -gt 100)
# (No Esc here: with nothing open it opens the settings window, SPEC-025 3.3.)

"--- AC-5: the chip over the preview button is explained; a press is the button's ---"
$pv = @{ X = $W - 61; Y = $H - 83 }
Park-Mouse; Ctrl-Down; Start-Sleep -Milliseconds 600; Point-At $pv.X $pv.Y; Start-Sleep -Milliseconds 800
$lit = Grab; Full-Shot "h6-preview-chip.png"
Check "054 AC-5 the preview chip is explained" (Is-Card $lit)
Ctrl-Up; Start-Sleep -Milliseconds 300; Press; Start-Sleep -Milliseconds 800
Check "054 AC-5 a press there is the preview button's: the preview opens" ([IO.File]::ReadAllText((Join-Path $dir "session.json")) -match '"preview"\s*:\s*\{\s*"open"\s*:\s*true' -or ((Session).preview.open -eq $true))
Send-Keys "^'" 800

"--- AC-6: a dim chip on a locked tab is explained but does not run ---"
Send-Keys "%l" 600
Park-Mouse; $base = Grab; Ctrl-Down; Start-Sleep -Milliseconds 600; Point-At $Pal.X $Pal.Y; Start-Sleep -Milliseconds 800
$lit = Grab; Full-Shot "h7-dim-palette-chip.png"
Check "054 AC-6 the dim 명령창 chip is explained" (Is-Card $lit)
Press; Start-Sleep -Milliseconds 300; $after = Grab; Ctrl-Up; Start-Sleep -Milliseconds 400
Check "054 AC-6 a press opens no palette ($(Palette-Diff $base $after))" ((Palette-Diff $base $after) -lt 200)
Send-Keys "%l" 600

"--- AC-7: over a chip the ring picks nothing ---"
Send-Keys "^{END}" 200; Send-Keys "^{HOME}" 200; Send-Keys "{END}" 200
# The ring comes up 45 px under the H chip; its top slice (to the top) lies on the chip.
Point-At ($Hc.X + 9) ($Hc.Y + 54); Point-At $Hc.X ($Hc.Y + 45); Ctrl-Down; Start-Sleep -Milliseconds 800
Point-At $Hc.X $Hc.Y; Start-Sleep -Milliseconds 300; Full-Shot "h8-ring-and-chip.png"; Ctrl-Up; Start-Sleep -Milliseconds 600
Send-Keys "Z" 300
Check "054 AC-7 Ctrl let go on the chip: the top slice did not run (the cursor stayed at the end of line 1)" ((Saved 1).StartsWith("첫 줄Z"))
Send-Keys "{BS}" 300
}
finally {
  Ctrl-Up; Alt-Up
  Close-App; Hide-Backdrop
}
