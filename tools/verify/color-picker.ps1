# Scenario (SPEC-050 AC-2, AC-4): a colour picked with the colour button of the settings
# window shows in the text at once, and Esc puts it back.
# The picker of WebView2 is a popup of its own; what changed is read from the pixels of the screen.
# Start through run.ps1. Takes the mouse and the keyboard for about a minute.
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")
$utf8 = New-Object Text.UTF8Encoding($false)
$LF = [string][char]10
$latin = [Text.Encoding]::GetEncoding(1252)
$work = Join-Path $ShotDir "colors-files"
Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force $work | Out-Null
$F = Join-Path $work "linked.md"
$fileText = "linked file" + $LF
[IO.File]::WriteAllText($F, $fileText, $utf8)
# Line 1: a heading (SPEC-050 colour); line 2: UTF-8 read as Windows-1252 (the repair button).
$tab1 = "# 제목 글자" + $LF + $latin.GetString([Text.Encoding]::UTF8.GetBytes("안녕하세요")) + $LF + "plain" + $LF
Seed-Tab 1 $tab1
Seed-Tab 2 $fileText
$tabs = @('{"id":1}', ('{"id":2,"link":{"path":' + (ConvertTo-Json $F) + ',"eol":"lf","bom":false,"encoding":"utf8"}}'), '{"id":3}', '{"id":4}', '{"id":5}') -join ","
# An opaque text background: with the see-through one the window behind shows in the pixels.
[IO.File]::WriteAllText((Join-Path $dir "session.json"), ('{"version":1,"activeTab":1,"settings":{"glass":false},"tabs":[' + $tabs + ']}'), $utf8)

function Main { $script:p.MainWindowHandle }
function Scale { [W]::GetDpiForWindow((Main)) / 96.0 }
function Client { $h = Main; $c = New-Object W+RECT; [void][W]::GetClientRect($h, [ref]$c); $s = Scale; @{ W = $c.R / $s; H = $c.B / $s } }
function Point-At($x, $y) {
  $o = New-Object W+POINT; [void][W]::ClientToScreen((Main), [ref]$o); $s = Scale
  [void][W]::SetCursorPos([int]($o.X + $x * $s), [int]($o.Y + $y * $s)); Start-Sleep -Milliseconds 200
}
function Click-At($x, $y) { Point-At $x $y; [W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 50; [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 500 }
function Away { [void][W]::SetCursorPos(1300, 980); Start-Sleep -Milliseconds 300 }
# The client area as a bitmap (device pixels).
function Grab {
  $h = Main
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
# Colours by hue (a colour-managed monitor shows #3794ff a little off), as in mode-hints.ps1.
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
# Blue pixels that one capture has more than the other, in a rectangle (CSS px).
function More-Blue($with, $without, $x, $y, $w, $h) { (Tones $with $x $y $w $h).blue - (Tones $without $x $y $w $h).blue }
function Bar($b) { Look $b 300 ($H - 14) 30 8 }

# --- helpers for SPEC-050 AC-2 ---
# A screen rectangle (device px) as a bitmap.
function Screen-Bitmap($l, $t, $r, $b) {
  $bmp = New-Object Drawing.Bitmap ($r - $l), ($b - $t)
  $g = [Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen($l, $t, 0, 0, $bmp.Size); $g.Dispose()
  $bmp
}
# Around the main window, with room below it: the colour picker of WebView2 is a popup of its
# own that opens under the colour button and may hang out of the window.
function Around {
  $r = New-Object W+RECT; [void][W]::GetWindowRect((Main), [ref]$r)
  $screen = [Windows.Forms.SystemInformation]::VirtualScreen
  @{ L = [Math]::Max($screen.Left, $r.L - 60); T = [Math]::Max($screen.Top, $r.T - 60); R = [Math]::Min($screen.Right, $r.R + 60); B = [Math]::Min($screen.Bottom, $r.B + 360) }
}
function Around-Bitmap { $a = Around; Screen-Bitmap $a.L $a.T $a.R $a.B }
# The band of text line 1 (right of the line numbers), behind the dimmed settings window.
function Line1 {
  $o = New-Object W+POINT; [void][W]::ClientToScreen((Main), [ref]$o); $s = Scale
  Screen-Bitmap ([int]($o.X + 40 * $s)) ([int]($o.Y + 35 * $s)) ([int]($o.X + 340 * $s)) ([int]($o.Y + 56 * $s))
}
# How many pixels differ between two bitmaps of the same size (every $step-th pixel each way).
function Pixel-Diff($a, $z, $step = 1) {
  $n = 0
  $ra = New-Object Drawing.Rectangle 0, 0, $a.Width, $a.Height
  $da = $a.LockBits($ra, [Drawing.Imaging.ImageLockMode]::ReadOnly, [Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $dz = $z.LockBits($ra, [Drawing.Imaging.ImageLockMode]::ReadOnly, [Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $ba = New-Object byte[] ($da.Stride * $da.Height); $bz = New-Object byte[] ($dz.Stride * $dz.Height)
  [Runtime.InteropServices.Marshal]::Copy($da.Scan0, $ba, 0, $ba.Length); [Runtime.InteropServices.Marshal]::Copy($dz.Scan0, $bz, 0, $bz.Length)
  $stride = $da.Stride
  $a.UnlockBits($da); $z.UnlockBits($dz)
  for ($y = 0; $y -lt $a.Height; $y += $step) { for ($x = 0; $x -lt $a.Width; $x += $step) {
    $i = $y * $stride + $x * 4
    if (([Math]::Abs($ba[$i] - $bz[$i]) + [Math]::Abs($ba[$i + 1] - $bz[$i + 1]) + [Math]::Abs($ba[$i + 2] - $bz[$i + 2])) -gt 40) { $n++ }
  } }
  $n
}
# Keys straight to whatever has the keyboard (Send-Keys would bring the main window back to the
# front, which closes a popup).
function Raw($keys, $wait = 250) { [Windows.Forms.SendKeys]::SendWait($keys); Start-Sleep -Milliseconds $wait }
function Field-Value { [Windows.Forms.Clipboard]::Clear(); Send-Keys "^a" 200; Send-Keys "^c" 300; [Windows.Forms.Clipboard]::GetText() }

$clip = [Windows.Forms.Clipboard]::GetText()
Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }
Away
$c = Client; $W = $c.W; $H = $c.H
"--- SPEC-050 AC-2: the colour button ---"
# Settings window on Markdown Syntax (settings-colors.ps1): Esc, ↓ 3 times to 색상, Tab to its
# first box, → and Enter. Then 모두
# 기본값, the colour button and the field of 제목 are 1, 2 and 3 Tabs away.
Send-Keys "^1" 700; Click-At 500 300
Send-Keys "{ESC}" 900
for ($i = 0; $i -lt 3; $i++) { Send-Keys "{DOWN}" 300 }; Send-Keys "{TAB}" 300; Send-Keys "{RIGHT}" 300; Send-Keys "{ENTER}" 500
Send-Keys "{TAB}" 200; Send-Keys "{TAB}" 200; Send-Keys "{TAB}" 300
$first = Field-Value
"heading colour before: $first"
Send-Keys "+{TAB}" 400; Away                              # the colour button
$line0 = Line1; $around0 = Around-Bitmap
Raw " " 1500                                              # opens the colour picker of WebView2
$around1 = Around-Bitmap; $around1.Save((Join-Path $ShotDir "k8-picker-open.png"))
$opened = Pixel-Diff $around0 $around1 3
"foreground is the main window while the picker is open: $(In-Front)"
Check "050 AC-2 the colour button opens a colour picker ($opened changed sample pixels)" ($opened -ge 1500)
# Keyboard only: the arrow keys move the mark of the picker (the colour area or the hue bar,
# whichever has the keyboard first), which changes the colour at once. Typing a value into the
# picker is not done: which of its fields comes first (HEX, RGB, HSL) differs by version.
# Far down the colour area (dark): a small step (#569cd6 -> #57a8ea) is below what the pixel
# compare can tell through the dimming of the settings window.
for ($i = 0; $i -lt 80; $i++) { Raw "{DOWN}" 30 }
Start-Sleep -Milliseconds 700
$line1 = Line1; $line1.Save((Join-Path $ShotDir "k9-line-after-pick.png"))
(Around-Bitmap).Save((Join-Path $ShotDir "k9-picker-moved.png"))
$changed = Pixel-Diff $line0 $line1
Check "050 AC-2 a colour picked in the picker shows in the text behind at once ($changed changed pixels)" ($changed -ge 15)
Raw "{ENTER}" 900                                          # takes the colour and closes the picker
$around2 = Around-Bitmap
$left = Pixel-Diff $around0 $around2 3
if ($left -ge $opened / 2) { "  the picker is still open after Enter ($left) - Esc"; Raw "{ESC}" 900; $around2 = Around-Bitmap; $left = Pixel-Diff $around0 $around2 3 }
$around2.Save((Join-Path $ShotDir "k10-picker-closed.png"))
Check "050 AC-2 the picker is closed ($left changed sample pixels left)" ($left -lt $opened / 2)
Send-Keys "{TAB}" 300                                     # the field
$picked = Field-Value
Check "050 AC-2 the field shows the picked colour: '$first' -> '$picked'" ($picked -match '^#[0-9a-f]{6}$' -and $picked -ne $first)
$line2 = Line1
Check "050 AC-2 the text keeps the picked colour ($(Pixel-Diff $line1 $line2) pixels differ from right after the pick)" ((Pixel-Diff $line0 $line2) -ge 15)
Send-Keys "{ESC}" 900                                     # cancel: the settings window closes
Send-Keys "{ESC}" 900; Away                               # open it again: the same dimming as line0
$line3 = Line1; $line3.Save((Join-Path $ShotDir "k11-line-after-cancel.png"))
Check "050 AC-4 Esc puts the colour back ($(Pixel-Diff $line0 $line3) pixels differ from before)" ((Pixel-Diff $line0 $line3) -lt 15)
Send-Keys "{ESC}" 900                                     # and close it

Close-App; Hide-Backdrop
if ($clip) { [Windows.Forms.Clipboard]::SetText($clip) }
