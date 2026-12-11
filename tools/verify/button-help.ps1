# Scenario (SPEC-045, SPEC-004 AC-14): the mouse resting on a button for a second covers the
# text with the mode colour and explains the button in the middle of it. The cover is read as
# pixels of the text area (changed, and bluish or greenish), the box as the dark grey in the
# middle; what the box says is in the pictures. Start through run.ps1. Takes the mouse and the
# keyboard for about two minutes.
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

$work = Join-Path $env:TEMP "easynote-button-help"
New-Item -ItemType Directory -Force $work | Out-Null
$F = Join-Path $work "linked.md"
[IO.File]::WriteAllText($F, "linked file$LF", $utf8)
Seed-Tab 1 (("첫 줄", "둘째 줄", "셋째 줄") -join $LF)
Seed-Tab 2 "linked file$LF"
$tabs = @('{"id":1}', ('{"id":2,"link":{"path":' + (ConvertTo-Json $F) + ',"eol":"lf","bom":false,"encoding":"utf8"}}'), '{"id":3}', '{"id":4}', '{"id":5}') -join ","
# An opaque text background: with the see-through one the window behind shows in the pixels.
[IO.File]::WriteAllText((Join-Path $dir "session.json"), ('{"version":1,"activeTab":1,"settings":{"glass":false},"tabs":[' + $tabs + ']}'), $utf8)

# The mouse waits over the left of the tab bar: no button, no text.
function Park-Mouse { Point-At 300 15; Start-Sleep -Milliseconds 500 }
# The cover: a piece of the text area left of the box changed against the picture without it.
$cover = @{ X = 100; Y = 150; W = 200; H = 100 }
function Covered($base, $now) { (Pixel-Diff $base $now $cover.X $cover.Y $cover.W $cover.H) -gt 1200 }
# The help box: dark grey in its top padding, while the cover around it is tinted.
function Is-Card($bmp) {
  $y = 31 + ($H - 53) / 2
  $m = Mean $bmp ($W / 2 - 100) ($y - 40) 12 5
  ([Math]::Max($m.B, $m.G) - $m.R) -lt 10
}
function Shown($base, $now) { (Covered $base $now) -and (Is-Card $now) }

Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }
$c = Client; $W = $c.W; $H = $c.H
# The four buttons at the bottom right (2 x 2, 32 px apart) and the split button at the right of the tab bar.
$buttons = @(
  @{ Name = "미리보기"; X = $W - 61; Y = $H - 83; File = "preview" },
  @{ Name = "강조 모드"; X = $W - 29; Y = $H - 83; File = "mode" },
  @{ Name = "링크"; X = $W - 61; Y = $H - 51; File = "link" },
  @{ Name = "자물쇠"; X = $W - 29; Y = $H - 51; File = "lock" },
  @{ Name = "화면 분할"; X = $W - 46.5; Y = 15; File = "split" }
)

try {
Send-Keys "^{HOME}" 300; Park-Mouse; $base = Grab

"--- AC-1, AC-3: a second on a button explains it, half a second does not ---"
$cards = @{}
foreach ($b in $buttons) {
  Point-At $b.X $b.Y; Start-Sleep -Milliseconds 350; $early = Grab
  Start-Sleep -Milliseconds 1000; $lit = Grab; Full-Shot "b1-$($b.File).png"
  Check "045 AC-1 the $($b.Name) button is explained after a second (the cover and the box)" (Shown $base $lit)
  if ($b.File -eq "mode") { Check "004 AC-14 the mode button is explained; the name of the mode is read in b1-mode" (Shown $base $lit) }
  Check "045 AC-3 the $($b.Name) button is not explained at 0.6 s" (-not (Covered $base $early))
  $cards[$b.File] = $lit
  Park-Mouse; $gone = Grab
  Check "045 AC-2 leaving the $($b.Name) button takes the explanation away" (-not (Covered $base $gone))
}

# The pin of 항상 맨 위 is not one of them (SPEC-045 3.1: its plain tooltip stays).
Point-At ($W - 15.5) 15; Start-Sleep -Milliseconds 1400; Full-Shot "b1-pin.png"
Check "pre the 항상 맨 위 button is not explained this way (nothing over the text)" (-not (Covered $base (Grab)))
Park-Mouse

"--- AC-2: moving on the button keeps it ---"
$lock = $buttons[3]
Point-At $lock.X $lock.Y; Start-Sleep -Milliseconds 1300
Point-At ($lock.X + 4) ($lock.Y + 3); Start-Sleep -Milliseconds 300; Point-At ($lock.X - 3) ($lock.Y - 2); Start-Sleep -Milliseconds 300
Check "045 AC-2 the explanation stays while the mouse moves on the button" (Shown $base (Grab))
Park-Mouse

"--- AC-3: passing over a button does not explain it ---"
Point-At $lock.X $lock.Y; Park-Mouse; Start-Sleep -Milliseconds 1200
Check "045 AC-3 passing over the button: nothing comes up" (-not (Covered $base (Grab)))

"--- AC-4: the words follow the state (a locked tab) ---"
Send-Keys "%l" 700; Park-Mouse; $baseLocked = Grab
Point-At $lock.X $lock.Y; Start-Sleep -Milliseconds 1400; $litLocked = Grab; Full-Shot "b2-lock-locked.png"
Check "045 AC-4 the lock button is explained on a locked tab" (Shown $baseLocked $litLocked)
# The box of the locked tab says something else than that of the open one (잠금 풀기): its middle differs.
$boxY = 31 + ($H - 53) / 2
$words = Pixel-Diff $cards["lock"] $litLocked ($W / 2 - 140) ($boxY - 30) 280 60
Check "045 AC-4 the words in the box differ from those of the open tab ($words px; read in b1-lock, b2-lock-locked)" ($words -gt 40)
Park-Mouse; Send-Keys "%l" 700

"--- AC-5: on a linked tab the cover is green ---"
$m1 = Mean $cards["lock"] $cover.X $cover.Y $cover.W $cover.H
Check "045 AC-5 pre on a memo tab the cover is bluish (R $([int]$m1.R) G $([int]$m1.G) B $([int]$m1.B))" ($m1.B -gt $m1.G -and $m1.B - $m1.R -ge 6)
Send-Keys "^2" 800; Park-Mouse; $baseLink = Grab
Point-At $lock.X $lock.Y; Start-Sleep -Milliseconds 1400; $litLink = Grab; Full-Shot "b3-lock-linked.png"
$m2 = Mean $litLink $cover.X $cover.Y $cover.W $cover.H
Check "045 AC-5 on a linked tab the button is explained" (Shown $baseLink $litLink)
Check "045 AC-5 on a linked tab the cover is greenish (R $([int]$m2.R) G $([int]$m2.G) B $([int]$m2.B))" ($m2.G -gt $m2.B -and $m2.G - $m2.R -ge 6)
Park-Mouse; Send-Keys "^1" 600
} finally {
  Close-App; Hide-Backdrop
  Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue
}
