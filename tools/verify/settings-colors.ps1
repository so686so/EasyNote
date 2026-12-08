# Scenario (SPEC-050): syntax colours in the settings window, with the keyboard only (AC-9).
# The colours are read as pixels of the text lines (red stands out from every default colour);
# the saved values from session.json. Start through run.ps1. Takes the mouse and the keyboard
# for about three minutes.
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")
$utf8 = New-Object Text.UTF8Encoding($false)
$LF = "`n"

function Main { $script:p.MainWindowHandle }
function Scale { [W]::GetDpiForWindow((Main)) / 96.0 }
function Origin { $o = New-Object W+POINT; [void][W]::ClientToScreen((Main), [ref]$o); $o }
function Away { [void][W]::SetCursorPos(1300, 950); Start-Sleep -Milliseconds 300 }
function Session { Start-Sleep -Milliseconds 1600; [IO.File]::ReadAllText((Join-Path $dir "session.json")) | ConvertFrom-Json }
# Nothing saved yet (no session file) counts as no colours.
function Colors { Start-Sleep -Milliseconds 1600; if (-not (Test-Path (Join-Path $dir "session.json"))) { return "" }; $c = (Session).settings.colors; if ($c) { ($c.PSObject.Properties | ForEach-Object { "$($_.Name)=$($_.Value)" }) -join "," } else { "" } }
# Red pixels in a text line (the band of the line, right of the line numbers). The settings
# window dims the text behind it, so red is anything clearly redder than green and blue.
function Red-Count($n, $name) {
  $o = Origin; $s = Scale
  $x = 40; $y = 35 + 21 * ($n - 1); $w = 300; $h = 21
  $bmp = New-Object Drawing.Bitmap ([int]($w * $s)), ([int]($h * $s))
  $g = [Drawing.Graphics]::FromImage($bmp)
  $g.CopyFromScreen([int]($o.X + $x * $s), [int]($o.Y + $y * $s), 0, 0, $bmp.Size); $g.Dispose()
  if ($name) { $bmp.Save((Join-Path $ShotDir $name)) }
  $count = 0
  for ($i = 0; $i -lt $bmp.Width; $i++) { for ($j = 0; $j -lt $bmp.Height; $j++) {
    $c = $bmp.GetPixel($i, $j); if ($c.R -gt 110 -and $c.G -lt 70 -and $c.B -lt 70) { $count++ } } }
  $bmp.Dispose()
  $count
}
function Is-Red($n, $name) { (Red-Count $n $name) -ge 8 }
$heading = 1; $comment = 3
$text = "# 제목 글자$LF``````python${LF}x = 1  # 주석 글자$LF``````$LF"

# Opens the settings window on 색상 and the markdown area: the colour of 제목 is then two Tabs
# away (area head, 모두 기본값, colour button, field).
function Open-Colors([switch]$Fresh) {
  Send-Keys "{ESC}" 900
  if ($Fresh) { Send-Keys "{DOWN}" 300; Send-Keys "{DOWN}" 300; Send-Keys "{DOWN}" 500 }
}
function Type-Field($value) { Send-Keys "^a" 200; Send-Keys $value 600 }

$clip = [Windows.Forms.Clipboard]::GetText()
Seed-Tab 1 $text
Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }
Away
Check "defaults: heading and comment are not red" (-not (Is-Red $heading) -and -not (Is-Red $comment))

"--- AC-1, AC-2: the areas, a typed colour shows at once ---"
Open-Colors -Fresh
Full-Shot "c1-colors-closed.png"
Send-Keys "{TAB}" 300; Send-Keys "{ENTER}" 500          # area head button: open 마크다운
Full-Shot "c2-markdown-open.png"
Send-Keys "{TAB}" 200; Send-Keys "{TAB}" 200; Send-Keys "{TAB}" 300   # 모두 기본값, colour button, field
Type-Field "#ff0000"
Check "AC-2 heading red behind the window" (Is-Red $heading "c3-heading-red.png")

"--- AC-4: Esc puts it back ---"
Send-Keys "{ESC}" 900
Check "AC-4 heading back to its colour" (-not (Is-Red $heading))
Check "AC-4 nothing saved: '$(Colors)'" ((Colors) -eq "")

"--- AC-3: 확인 saves only what differs ---"
Open-Colors
Send-Keys "{TAB}" 300; Send-Keys "{ENTER}" 500
Send-Keys "{TAB}" 200; Send-Keys "{TAB}" 200; Send-Keys "{TAB}" 300
Type-Field "#FF0000"
Send-Keys "^{ENTER}" 900
Check "AC-3 heading red after 확인" (Is-Red $heading)
Check "AC-3 saved in lower case, only the changed one: '$(Colors)'" ((Colors) -eq "md-heading=#ff0000")

"--- AC-6: a wrong colour is not taken ---"
Open-Colors
Send-Keys "{TAB}" 300; Send-Keys "{ENTER}" 500
Send-Keys "{TAB}" 200; Send-Keys "{TAB}" 200; Send-Keys "{TAB}" 300
foreach ($wrong in "#12345", "123456", "#ABC", "#GGGGGG") {
  Type-Field $wrong
  Check "AC-6 '$wrong' not taken: heading still red" (Is-Red $heading)
}
Send-Keys "{TAB}" 300; Send-Keys "+{TAB}" 300            # leave the field and come back
Send-Keys "^a" 200; Send-Keys "^c" 300
Check "AC-6 the field went back to the last good colour: '$([Windows.Forms.Clipboard]::GetText())'" ([Windows.Forms.Clipboard]::GetText() -eq "#ff0000")

"--- AC-2 code colour, AC-5 기본값 ---"
Send-Keys "{TAB}" 300; Send-Keys "{ENTER}" 500           # 기본값 of 제목
Check "AC-5 기본값: heading not red" (-not (Is-Red $heading))
# To the code area head: Tab through the six other markdown colours (button, field, 기본값 each).
for ($i = 0; $i -lt 19; $i++) { Send-Keys "{TAB}" 120 }
Send-Keys "{ENTER}" 500                                   # open 코드 블록
# 모두 기본값, then 키워드, 흐름 키워드, 문자열, 숫자 (3 stops each), then the colour button and field of 주석.
for ($i = 0; $i -lt 15; $i++) { Send-Keys "{TAB}" 120 }
Type-Field "#ff0000"
Check "AC-2 the comment in the code block red" (Is-Red $comment "c4-comment-red.png")
Full-Shot "c5-code-open.png"
Send-Keys "^{ENTER}" 900
Check "AC-3/5 saved: comment changed, heading back to default: '$(Colors)'" ((Colors) -eq "code-comment=#ff0000")

"--- AC-5 모두 기본값 ---"
Open-Colors
Send-Keys "{TAB}" 300                                     # 마크다운 head (closed)
Send-Keys "{TAB}" 200; Send-Keys "{TAB}" 300              # its 모두 기본값, the 코드 블록 head
Send-Keys "{TAB}" 300; Send-Keys "{ENTER}" 600            # 모두 기본값 of 코드 블록
Check "AC-5 모두 기본값: comment not red" (-not (Is-Red $comment))
Send-Keys "{ESC}" 900
Check "AC-4 cancel: comment red again" (Is-Red $comment)

"--- AC-8: saved colours at start ---"
Close-App
$ms = Start-App; "start: $ms ms"; Park 1000 720; Away
Check "AC-8 comment red right after the start" (Is-Red $comment "c6-after-restart.png")

"--- AC-7: wrong values in the session ---"
Close-App
$json = [IO.File]::ReadAllText((Join-Path $dir "session.json")) | ConvertFrom-Json
$json.settings.colors = [pscustomobject]@{ "md-heading" = "blue"; "zzz" = "#123456"; "md-quote" = 5; "code-comment" = "#FF0000" }
$json.settings.glass = $false
[IO.File]::WriteAllText((Join-Path $dir "session.json"), ($json | ConvertTo-Json -Depth 8), $utf8)
$ms = Start-App; "start: $ms ms"; Park 1000 720; Away
Check "AC-7 heading default, comment red" (-not (Is-Red $heading) -and (Is-Red $comment))
Send-Keys "^s" 300; Close-App
$settings = (Session).settings
Check "AC-7 the other settings kept (glass off): $($settings.glass)" ($settings.glass -eq $false)
Check "AC-7 only the good colour kept: '$(Colors)'" ((Colors) -eq "code-comment=#ff0000")
Hide-Backdrop
if ($clip) { [Windows.Forms.Clipboard]::SetText($clip) }
