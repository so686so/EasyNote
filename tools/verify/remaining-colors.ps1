# Scenario (SPEC-042 AC-1, AC-5, SPEC-050 AC-2): the mode colour on the input focus border, the
# find option button and the repair apply button; the orange status bar of a failed save; a
# colour picked with the colour button of the settings window.
# Colours are read from the pixels of the window (colour family, as in mode-hints.ps1); the
# places that are blue only in one state are compared with a capture of the other state.
# Start through run.ps1. Takes the mouse and the keyboard for about two minutes.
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
try {
  "--- SPEC-042 AC-1: memo tab (blue) ---"
  # The find box: one row under the tab bar, right of the middle; the field comes first, the
  # emphasis button is fourth from the right (find-emphasis.ps1).
  Send-Keys "^f" 600; Away; $focused = Grab; Full-Shot "k1-find-focused.png"
  Click-At 500 300; Away; $plain = Grab; Full-Shot "k2-find-unfocused.png"
  $more = More-Blue $focused $plain ($W - 520) 36 380 22
  Check "042 AC-1 focus border of the find field is blue ($more more blue pixels than without focus)" ($more -ge 40)
  Check "042 AC-1 the find field without focus has no blue: $(Look $plain ($W - 520) 36 380 22)" ((Look $plain ($W - 520) 36 380 22) -eq "none")
  Click-At ($W - 124) 47; Away; $on = Grab; Full-Shot "k3-find-option-on.png"
  $more = More-Blue $on $plain ($W - 137) 35 26 24
  Check "042 AC-1 find option button (emphasis) turned on is blue ($more more blue pixels)" ($more -ge 20)
  Click-At ($W - 124) 47                                   # off again
  Send-Keys "{ESC}" 500                                    # the focus is in the find box: closes it
  Click-At 500 300; Away; $base = Grab

  # The palette input has the keyboard when it opens.
  $top = 31 + ($H - 53) / 2 - 96
  Send-Keys "^/" 700; Away; $pal = Grab; Full-Shot "k4-palette-input.png"
  $more = More-Blue $pal $base ($W / 2 - 200) ($top + 2) 400 35
  Check "042 AC-1 focus border of the palette input is blue ($more more blue pixels)" ($more -ge 40)
  Send-Keys "{ESC}" 500

  # The repair window: 적용 is the button with the mode colour, bottom right over the status bar.
  Click-At 500 300; Send-Keys "^{HOME}" 300; Away; $before = Grab
  Point-At ($W - 166) ($H - 11); [W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 60; [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 700
  Away; $repair = Grab; Full-Shot "k5-repair-apply.png"
  $more = More-Blue $repair $before ($W - 230) ($H - 66) 215 30
  Check "042 AC-1 apply button of the repair window is blue ($more more blue pixels)" ($more -ge 40)
  Send-Keys "{ESC}" 500
  Send-Keys "^s" 700
  Check "003 AC-6 the repair window closed with Esc, tab 1 unchanged" ((Tab 1) -ceq $tab1)

  "--- SPEC-042 AC-5: a failed save of a linked tab ---"
  Send-Keys "^2" 700; Away; $g = Grab
  Check "042 AC-5 the linked tab shows the green bar first: $(Bar $g)" ((Bar $g) -eq "green")
  Set-ItemProperty $F -Name IsReadOnly -Value $true
  Send-Keys "^{END}" 200; Send-Keys "x" 300; Send-Keys "^s" 1500; Away
  $g = Grab; Full-Shot "k6-save-failed.png"
  Check "042 AC-5 the status bar of a failed save is orange: $(Bar $g)" ((Bar $g) -eq "orange")
  Check "042 AC-5 the read-only file is unchanged" ([IO.File]::ReadAllText($F) -ceq $fileText)
  Set-ItemProperty $F -Name IsReadOnly -Value $false
  Send-Keys "^s" 1500; Away; $g = Grab; Full-Shot "k7-saved-again.png"
  Check "042 AC-5 saved again: the bar is green again: $(Bar $g)" ((Bar $g) -eq "green")
  Check "042 AC-5 the file has the change now" ([IO.File]::ReadAllText($F) -ceq ($fileText + "x"))
} finally {
  if (Test-Path $F) { Set-ItemProperty $F -Name IsReadOnly -Value $false }
}

"--- SPEC-050 AC-2: the colour button ---"
# Settings window on Markdown Syntax (settings-colors.ps1): Esc, then ↓ 4 times. Then 모두
# 기본값, the colour button and the field of 제목 are 1, 2 and 3 Tabs away.
Send-Keys "^1" 700; Click-At 500 300
Send-Keys "{ESC}" 900
for ($i = 0; $i -lt 4; $i++) { Send-Keys "{DOWN}" 300 }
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
