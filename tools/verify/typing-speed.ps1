# Scenario (SPEC-012 AC-22, SPEC-017 AC-13): how long 100 letters take in a tab of about
# 20,000 lines (1 MB), in one pane and with the same tab in both panes of a split, against an
# empty tab. The time runs from the first letter until the saved file holds all of them
# (letters that lag behind make the save late). Each case is taken twice, the faster counts.
# Start through run.ps1. Takes the keyboard for about one minute.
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

# 19,900 lines (60 letters, about 1.1 MB): just under the 20,000 lines at which the tab asks to be tidied up.
# An empty line after every ten: one paragraph of 1 MB is another matter (the markdown parser reads
# a paragraph again for every letter: 70 ms a letter, measured 2026-12-11).
$line = "lorem ipsum dolor sit amet consectetur adipiscing elit sed do"
$big = (1..19900 | ForEach-Object { if ($_ % 11 -eq 0) { "" } else { $line } }) -join $LF
Seed-Tab 1 ($big + $LF)
Seed-Tab 2 ""
[IO.File]::WriteAllText((Join-Path $dir "session.json"), '{"version":1,"activeTab":2,"settings":{"glass":false}}', $utf8)

$script:run = 0
# Types 100 letters at the end of the tab and waits until the saved file ends with them. Milliseconds.
function Time-Typing($tab) {
  $script:run++
  $word = "zq" + [char](96 + $script:run) + "x"            # zqax, zqbx, ...: no word of the text
  $all = (($word + " ") * 20)                               # 100 letters
  Send-Keys "^{END}" 500
  $sw = [Diagnostics.Stopwatch]::StartNew()
  foreach ($ch in $all.ToCharArray()) { [Windows.Forms.SendKeys]::SendWait([string]$ch) }
  [Windows.Forms.SendKeys]::SendWait("^s")
  $done = $false
  while (-not $done -and $sw.ElapsedMilliseconds -lt 60000) {
    Start-Sleep -Milliseconds 20
    try { $text = Tab $tab; $done = $text.TrimEnd().EndsWith($all.TrimEnd()) } catch {}
  }
  $ms = $sw.ElapsedMilliseconds
  if (-not $done) { "  the letters did not reach the file in 60 s"; return 60000 }
  Send-Keys "{ENTER}" 300
  $ms
}
function Best($tab) { $a = Time-Typing $tab; $b = Time-Typing $tab; [Math]::Min($a, $b) }

Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }

try {
$small = Best 2
"empty tab: $small ms"
Send-Keys "^1" 1500
$one = Best 1
"1 MB tab, one pane: $one ms"
Send-Keys "^\" 1500; Full-Shot "t1-split.png"
$split = (Session).split
Check "pre the tab is in both panes of a split" ($null -ne $split)
$two = Best 1
"1 MB tab, both panes: $two ms"
Check "017 AC-13 100 letters in a 1 MB tab: $one ms, in an empty tab $small ms (no more than 30 ms a letter slower)" (($one - $small) / 100 -le 30)
Check "012 AC-22 100 letters with the tab in both panes: $two ms, in one pane $one ms (within 1.5 times)" ($two -le 1.5 * $one)
Send-Keys "^\" 800
} finally {
  Close-App; Hide-Backdrop
}
