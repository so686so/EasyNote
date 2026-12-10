# Scenario (SPEC-042 AC-1, SPEC-003 AC-6): the mode colour on the input focus border, the find
# option button and the apply button of the repair window; Esc in the repair window changes nothing.
# Colours are read from the pixels of the window (colour family, as in mode-hints.ps1); the
# places that are blue only in one state are compared with a capture of the other state.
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

$clip = [Windows.Forms.Clipboard]::GetText()
Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }
Away
$c = Client; $W = $c.W; $H = $c.H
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

Close-App; Hide-Backdrop
if ($clip) { [Windows.Forms.Clipboard]::SetText($clip) }
