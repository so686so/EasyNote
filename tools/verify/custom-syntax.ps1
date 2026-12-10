# Scenario (SPEC-037): the Custom Syntax mode and its rules in the settings window.
# The colours are read as pixels of the text lines; the saved values from session.json. Grey
# parts (fences, table bars) are not checked: the edges of light text are grey as well.
# Start through run.ps1. Takes the mouse and the keyboard for about three minutes.
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")
$utf8 = New-Object Text.UTF8Encoding($false)
$LF = "`n"

function Main { $script:p.MainWindowHandle }
function Scale { [W]::GetDpiForWindow((Main)) / 96.0 }
function Origin { $o = New-Object W+POINT; [void][W]::ClientToScreen((Main), [ref]$o); $o }
function Away { [void][W]::SetCursorPos(1300, 950); Start-Sleep -Milliseconds 300 }
function Session { Start-Sleep -Milliseconds 1600; [IO.File]::ReadAllText((Join-Path $dir "session.json")) | ConvertFrom-Json }
function Custom { $c = (Session).settings.customSyntax; if ($c) { $c | ConvertTo-Json -Compress -Depth 6 } else { "" } }
# The pixels of the start of one text line (left of the settings window when it is open).
function Line-Pixels($n, $name) {
  $o = Origin; $s = Scale
  $x = 40; $y = 35 + 21 * ($n - 1); $w = 130; $h = 21
  $bmp = New-Object Drawing.Bitmap ([int]($w * $s)), ([int]($h * $s))
  $g = [Drawing.Graphics]::FromImage($bmp)
  $g.CopyFromScreen([int]($o.X + $x * $s), [int]($o.Y + $y * $s), 0, 0, $bmp.Size); $g.Dispose()
  if ($name) { $bmp.Save((Join-Path $ShotDir $name)) }
  $rect = New-Object Drawing.Rectangle 0, 0, $bmp.Width, $bmp.Height
  $data = $bmp.LockBits($rect, [Drawing.Imaging.ImageLockMode]::ReadOnly, [Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $bytes = New-Object byte[] ($data.Stride * $data.Height)
  [Runtime.InteropServices.Marshal]::Copy($data.Scan0, $bytes, 0, $bytes.Length)
  $bmp.UnlockBits($data); $bmp.Dispose()
  , $bytes
}
# How many pixels are within a small distance of the colour (thin strokes never reach it fully;
# teal comes out with more red, so it gets a wider distance, as in code-languages.ps1).
function Count($bytes, $hex) {
  $within = if ($hex -eq "4ec9b0") { 56 } else { 40 }
  $r = [Convert]::ToInt32($hex.Substring(0, 2), 16); $g = [Convert]::ToInt32($hex.Substring(2, 2), 16); $b = [Convert]::ToInt32($hex.Substring(4, 2), 16)
  $n = 0
  for ($i = 0; $i -lt $bytes.Length; $i += 4) {
    if ([math]::Abs($bytes[$i + 2] - $r) + [math]::Abs($bytes[$i + 1] - $g) + [math]::Abs($bytes[$i] - $b) -le $within) { $n++ }
  }
  $n
}
function Has($n, $hex, $name) { (Count (Line-Pixels $n $name) $hex) -ge 4 }
# Thin strokes (`@`, brackets) never reach their full colour: counted by colour family instead.
function Has-Family($n, $family, $name) {
  $bytes = Line-Pixels $n $name; $count = 0
  for ($i = 0; $i -lt $bytes.Length; $i += 4) {
    $b = $bytes[$i]; $g = $bytes[$i + 1]; $r = $bytes[$i + 2]
    $hit = switch ($family) { "lightblue" { $b -gt 190 -and $r -lt 140 -and $g -gt 140 } "yellow" { $r -gt 170 -and $g -gt 140 -and $b -lt 100 } }
    if ($hit) { $count++ }
  }
  $count -ge 4
}
# Colours go in through the clipboard: typing depends on the IME (Hangul mode turns ff into ㄹㄹ).
function Paste-Field($value) { [Windows.Forms.Clipboard]::SetText($value); Send-Keys "^a" 200; Send-Keys "^v" 700 }
# Red that also shows through the dimmed text behind the settings window.
function Is-Red($n, $name) {
  $bytes = Line-Pixels $n $name; $count = 0
  for ($i = 0; $i -lt $bytes.Length; $i += 4) { if ($bytes[$i + 2] -gt 110 -and $bytes[$i + 1] -lt 70 -and $bytes[$i] -lt 70) { $count++ } }
  $count -ge 8
}

$fence = '```'
$text = (@(
  "=====", "회의 메모", "-----", "@ 김 대리", "-> 다음 단계", "[x] 끝냄 일", "글 (괄호) 끝", "값 42 끝", "#ff0000",
  $fence, "제목", "---", "본문 글자", $fence,
  "| 이름 | 값 |", "|---|---|", "| a | 1 |", "****"
) -join $LF) + $LF
# Line numbers of the checks, and their default colours (3.5).
$expect = [ordered]@{
  "1 ===== separator" = @(1, "569cd6"); "3 ----- separator" = @(3, "4ec9b0")
  "4 @ prefix" = @(4, "lightblue"); "5 -> arrow" = @(5, "c586c0"); "6 [x] whole line" = @(6, "6a9955")
  "7 ( ) pair" = @(7, "yellow"); "8 number" = @(8, "b5cea8"); "11 block title" = @(11, "dcdcaa")
  "13 block body" = @(13, "ce9178"); "15 table header" = @(15, "569cd6")
}
# Opens the settings window; the first time on Custom Syntax (↓ three times to 색상, Tab to
# its first box, → twice to the box of Custom Syntax, Enter: SPEC-037 3.4). Later where it was left.
function Open-Settings([switch]$Fresh) {
  Send-Keys "{ESC}" 900
  if ($Fresh) { for ($i = 0; $i -lt 3; $i++) { Send-Keys "{DOWN}" 300 }; Send-Keys "{TAB}" 300; Send-Keys "{RIGHT}" 300; Send-Keys "{RIGHT}" 300; Send-Keys "{ENTER}" 500; Start-Sleep -Milliseconds 300 }
}
function Tabs($count) { for ($i = 0; $i -lt $count; $i++) { Send-Keys "{TAB}" 120 }; Start-Sleep -Milliseconds 200 }
# The area heads, closed: 가름선 (head, −, +, 모두 기본값), then head and 모두 기본값 of 1칸, 2칸,
# 체크박스, 감싸기, 블록, 표, 기타.
# Shorter separators (− twice: 3) and the arrow group in red through its group line.
function Change-Separator-And-Arrows {
  Tabs 2; Send-Keys "{ENTER}" 300; Send-Keys "{ENTER}" 500         # − − : 3
  Tabs 5; Send-Keys "{ENTER}" 600                                   # +, 모두 기본값, 1칸 head, its 모두 기본값, 2칸 head: open
  Tabs 4                                                            # 모두 기본값, 화살표 on, colour button, field
  Paste-Field "#ff0000"
}

$clip = [Windows.Forms.Clipboard]::GetText()
Seed-Tab 1 $text
# An opaque text background: with the see-through one the window behind shows in the pixels.
[IO.File]::WriteAllText((Join-Path $dir "session.json"), '{"version":1,"settings":{"glass":false}}', $utf8)
Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }
Away

"--- Markdown Syntax first: no rule colours ---"
Check "pre markdown:-> not purple" (-not (Has 5 "c586c0"))
Check "pre markdown:@ not light blue" (-not (Has-Family 4 "lightblue"))
Check "pre markdown:42 not number green" (-not (Has 8 "b5cea8"))

"--- AC-1: Custom Syntax, default colours ---"
Send-Keys "%'" 900; Away
Full-Shot "x1-custom.png"
foreach ($name in $expect.Keys) {
  $line, $hex = $expect[$name]
  $ok = if ($hex -match '^[0-9a-f]{6}$') { Has $line $hex "line-$line.png" } else { Has-Family $line $hex "line-$line.png" }
  Check "037 AC-1 $name $hex" $ok
}
Check "037 AC-2 2 the line between separators is plain" (-not (Has 2 "dcdcaa"))
Check "037 AC-7 9 hex value in its own colour (red)" (Is-Red 9)
Check "037 AC-2 18 **** (4) is no separator at 5" (-not (Has 18 "c586c0"))
$mode = (Session).settings.highlightMode
Check "037 AC-1 mode saved: $mode" ($mode -eq "custom")

"--- AC-11: a rule switched off, saved ---"
Open-Settings -Fresh
Full-Shot "x2-settings-custom.png"
Tabs 17; Send-Keys "{ENTER}" 600                                  # 기타 head: open
Full-Shot "x3-other-open.png"
Tabs 4; Send-Keys " " 500                                         # 모두 기본값, 헥스값 on, 기본값, 숫자 on: off
Send-Keys "^{ENTER}" 900; Away
Check "037 AC-11 number off: 42 not green" (-not (Has 8 "b5cea8"))
Check "037 AC-11 saved only the change: $(Custom)" ((Custom) -eq '{"items":{"num":{"on":false}}}')

"--- AC-2, AC-4, AC-11: shows at once, cancel puts it back ---"
Open-Settings
Change-Separator-And-Arrows
Check "037 AC-4 arrow group red at once" (Is-Red 5 "x4-arrow-red.png")
Full-Shot "x4-p2-open.png"
Send-Keys "{ESC}" 900; Away
Check "037 AC-11 cancel: arrow purple again" ((Has 5 "c586c0") -and -not (Is-Red 5))
Check "037 AC-11 cancel: **** no separator" (-not (Has 18 "c586c0"))

"--- AC-2, AC-4, AC-11: 확인 saves ---"
Open-Settings
Change-Separator-And-Arrows
Send-Keys "^{ENTER}" 900; Away
Check "037 AC-4 arrow red after 확인" (Is-Red 5)
Check "037 AC-2 minimum 3: **** is a separator" (Has 18 "c586c0" "x5-star-separator.png")
$saved = (Session).settings.customSyntax
$arrows = @(1..8 | Where-Object { $saved.items."p2-arrow-$_".color -eq "#ff0000" })
Check "037 AC-11 saved: minimum 3, eight arrows red, number off: $(Custom)" (($saved.minRule -eq 3) -and ($arrows.Count -eq 8) -and ($saved.items.num.on -eq $false))

"--- AC-11: kept after a restart ---"
Close-App
$ms = Start-App; "start: $ms ms"; Park 1000 720; Away
Check "037 AC-11 after restart: arrow red" (Is-Red 5)
Check "037 AC-11 after restart: **** separator" (Has 18 "c586c0")
Check "037 AC-11 after restart: number off" (-not (Has 8 "b5cea8"))

"--- AC-14: wrong values in the session ---"
Close-App
$json = [IO.File]::ReadAllText((Join-Path $dir "session.json")) | ConvertFrom-Json
$json.settings.customSyntax = [pscustomobject]@{
  minRule = 99
  items = [pscustomobject]@{ "p2-arrow-2" = [pscustomobject]@{ color = "red" }; "zzz" = [pscustomobject]@{ on = $false }; "p1-at" = [pscustomobject]@{ color = "#FF0000" } }
}
$json.settings.glass = $false
[IO.File]::WriteAllText((Join-Path $dir "session.json"), ($json | ConvertTo-Json -Depth 8), $utf8)
$ms = Start-App; "start: $ms ms"; Park 1000 720; Away
Check "037 AC-14 wrong arrow colour: default purple" (Has 5 "c586c0")
Check "037 AC-14 wrong minimum: back to 5, **** no separator" (-not (Has 18 "c586c0"))
Check "037 AC-14 the good colour kept: @ red" (Is-Red 4)
Check "037 AC-14 number back on" (Has 8 "b5cea8")
Send-Keys "^s" 300; Close-App
Check "037 AC-14 the other settings kept (glass off)" ((Session).settings.glass -eq $false)
Check "037 AC-14 only the good value kept: $(Custom)" ((Custom) -eq '{"items":{"p1-at":{"color":"#ff0000"}}}')
Hide-Backdrop
if ($clip) { [Windows.Forms.Clipboard]::SetText($clip) }
