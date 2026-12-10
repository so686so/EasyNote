# Scenario (SPEC-042 AC-5): the orange status bar of a failed save of a linked tab, and the
# green one again when the save works.
# Colours are read from the pixels of the window (colour family, as in mode-hints.ps1).
# Start through run.ps1. Takes the mouse and the keyboard for about half a minute.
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
try {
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

Close-App; Hide-Backdrop
if ($clip) { [Windows.Forms.Clipboard]::SetText($clip) }
