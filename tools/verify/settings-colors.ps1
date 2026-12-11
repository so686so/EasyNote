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
# SPEC-066 3.2: the piece of text in the upper half of a box of 색상 (0: 공용 코드 문법, 1: Markdown
# Syntax, 2: Custom Syntax). The window is at most 760 x 500 in the middle of the text area; the
# boxes fill the page right of the list (170 px), 10 px apart. Counts the coloured pixels
# (clearly not grey: thin letters seldom reach their full colour, so 40 apart counts) and the
# red ones among them.
function Box-Colors($col, $name) {
  $o = Origin; $s = Scale
  $r = New-Object W+RECT; [void][W]::GetClientRect((Main), [ref]$r); $cw = $r.R / $s; $ch = $r.B / $s
  $hostH = $ch - 31 - 22
  $pw = [Math]::Min(760, 0.9 * ($cw - 24)); $ph = [Math]::Min(500, 0.9 * ($hostH - 24))
  $pl = ($cw - $pw) / 2; $pt = 31 + ($hostH - $ph) / 2
  $bw = ($pw - 170 - 36 - 20) / 3
  $x = $pl + 188 + $col * ($bw + 10) + 4; $y = $pt + 100; $w = $bw - 8; $h = ($ph - 150) / 2 - 20
  $bmp = New-Object Drawing.Bitmap ([int]($w * $s)), ([int]($h * $s))
  $g = [Drawing.Graphics]::FromImage($bmp)
  $g.CopyFromScreen([int]($o.X + $x * $s), [int]($o.Y + $y * $s), 0, 0, $bmp.Size); $g.Dispose()
  if ($name) { $bmp.Save((Join-Path $ShotDir $name)) }
  $colored = 0; $red = 0
  for ($i = 0; $i -lt $bmp.Width; $i++) { for ($j = 0; $j -lt $bmp.Height; $j++) {
    $c = $bmp.GetPixel($i, $j)
    $max = [Math]::Max($c.R, [Math]::Max($c.G, $c.B)); $min = [Math]::Min($c.R, [Math]::Min($c.G, $c.B))
    if ($max - $min -gt 40) { $colored++ }
    if ($c.R -gt 150 -and $c.G -lt 90 -and $c.B -lt 90) { $red++ } } }
  $bmp.Dispose()
  @{ Colored = $colored; Red = $red }
}
$heading = 1; $comment = 3
$text = "# 제목 글자$LF``````python${LF}x = 1  # 주석 글자$LF``````$LF"

# Opens the settings window; the first time on Markdown Syntax (SPEC-037 3.4: ↓ three times to
# 색상, Tab to its first box, → to the box of Markdown Syntax, Enter). The keyboard is then on
# the way back (색상 ›), and the colour field of 제목 is
# three Tabs away (모두 기본값, colour button, field). Later the window opens where it was left.
function Open-Colors([switch]$Fresh) {
  Send-Keys "{ESC}" 900
  if ($Fresh) { for ($i = 0; $i -lt 3; $i++) { Send-Keys "{DOWN}" 300 }; Send-Keys "{TAB}" 300; Send-Keys "{RIGHT}" 300; Send-Keys "{ENTER}" 500; Start-Sleep -Milliseconds 300 }
}
# Through the clipboard: typing depends on the IME (Hangul mode turns ff into ㄹㄹ).
function Type-Field($value) { [Windows.Forms.Clipboard]::SetText($value); Send-Keys "^a" 200; Send-Keys "^v" 600 }

$clip = [Windows.Forms.Clipboard]::GetText()
Seed-Tab 1 $text
Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }
Away
Check "pre defaults: heading and comment are not red" (-not (Is-Red $heading) -and -not (Is-Red $comment))

"--- SPEC-066 AC-3: the boxes of 색상 show a piece of their syntax in its colours ---"
Send-Keys "{ESC}" 900; for ($i = 0; $i -lt 3; $i++) { Send-Keys "{DOWN}" 300 }; Away
Full-Shot "c0-boxes.png"
$b0 = Box-Colors 0 "c0-box-code.png"; $b1 = Box-Colors 1 "c0-box-markdown.png"; $b2 = Box-Colors 2 "c0-box-custom.png"
Check "066 AC-3 each box shows coloured text above its name: $($b0.Colored), $($b1.Colored), $($b2.Colored)" ($b0.Colored -ge 40 -and $b1.Colored -ge 40 -and $b2.Colored -ge 40)
Check "066 AC-4 pre the text in the Markdown box is not red: $($b1.Red)" ($b1.Red -lt 8)
# Back to 보기 before closing: the window opens where it was left, and Open-Colors counts from 보기.
for ($i = 0; $i -lt 3; $i++) { Send-Keys "{UP}" 300 }; Send-Keys "{ESC}" 600

"--- AC-1, AC-2: the list, a typed colour shows at once ---"
Open-Colors -Fresh
Full-Shot "c2-markdown-open.png"
Send-Keys "{TAB}" 200; Send-Keys "{TAB}" 200; Send-Keys "{TAB}" 300   # 모두 기본값, colour button, field
Type-Field "#ff0000"
Check "050 AC-2 heading red behind the window" (Is-Red $heading "c3-heading-red.png")

"--- AC-4: Esc puts it back ---"
Send-Keys "{ESC}" 900
Check "050 AC-4 heading back to its colour" (-not (Is-Red $heading))
Check "050 AC-4 nothing saved: '$(Colors)'" ((Colors) -eq "")

"--- AC-3: 확인 saves only what differs ---"
Open-Colors
Send-Keys "{TAB}" 200; Send-Keys "{TAB}" 200; Send-Keys "{TAB}" 300
Type-Field "#FF0000"
Send-Keys "^{ENTER}" 900
Check "050 AC-3 heading red after 확인" (Is-Red $heading)
Check "050 AC-3 saved in lower case, only the changed one: '$(Colors)'" ((Colors) -eq "md-heading=#ff0000")

"--- AC-6: a wrong colour is not taken ---"
Open-Colors
Send-Keys "{TAB}" 200; Send-Keys "{TAB}" 200; Send-Keys "{TAB}" 300
foreach ($wrong in "#12345", "123456", "#ABC", "#GGGGGG") {
  Type-Field $wrong
  Check "050 AC-6 '$wrong' not taken: heading still red" (Is-Red $heading)
}
Send-Keys "{TAB}" 300; Send-Keys "+{TAB}" 300            # leave the field and come back
Send-Keys "^a" 200; Send-Keys "^c" 300
Check "050 AC-6 the field went back to the last good colour: '$([Windows.Forms.Clipboard]::GetText())'" ([Windows.Forms.Clipboard]::GetText() -eq "#ff0000")

"--- AC-2 code colour, AC-5 기본값 ---"
Send-Keys "{TAB}" 300                                    # 기본값 of 제목, not pressed yet
# SPEC-066 AC-4: back on the boxes (Backspace from a button) the heading of the Markdown piece is red.
Send-Keys "{BS}" 600; Away
$b1 = Box-Colors 1 "c3-box-markdown-red.png"
Check "066 AC-4 the heading in the Markdown box is red after the colour was changed: $($b1.Red)" ($b1.Red -ge 8)
# Into Markdown Syntax again (the keyboard is on its box): 모두 기본값, colour button, field, 기본값 of 제목.
Send-Keys "{ENTER}" 600; for ($i = 0; $i -lt 4; $i++) { Send-Keys "{TAB}" 250 }
Send-Keys "{ENTER}" 500                                  # 기본값 of 제목
Check "050 AC-5 기본값: heading not red" (-not (Is-Red $heading))
# Back to the boxes of 색상 (Backspace, the keyboard is on a button), ← to 공용 코드 문법, Enter into it (SPEC-037 3.4).
Send-Keys "{BS}" 500; Send-Keys "{LEFT}" 400; Send-Keys "{ENTER}" 600
Full-Shot "c1-code-list.png"
# 모두 기본값, then 키워드, 흐름 키워드, 문자열, 숫자 (3 stops each), then the colour button and field of 주석.
for ($i = 0; $i -lt 15; $i++) { Send-Keys "{TAB}" 120 }
Type-Field "#ff0000"
Check "050 AC-2 the comment in the code block red" (Is-Red $comment "c4-comment-red.png")
Full-Shot "c5-code-open.png"
Send-Keys "^{ENTER}" 900
Check "050 AC-3,5 saved: comment changed, heading back to default: '$(Colors)'" ((Colors) -eq "code-comment=#ff0000")

"--- AC-5 모두 기본값 ---"
Open-Colors                                               # opens on 공용 코드 문법, where it was left
Send-Keys "{TAB}" 300; Send-Keys "{ENTER}" 600            # 모두 기본값 of 공용 코드 문법
Check "050 AC-5 모두 기본값: comment not red" (-not (Is-Red $comment))
Send-Keys "{ESC}" 900
Check "050 AC-4 cancel: comment red again" (Is-Red $comment)

"--- AC-8: saved colours at start ---"
Close-App
$ms = Start-App; "start: $ms ms"; Park 1000 720; Away
Check "050 AC-8 comment red right after the start" (Is-Red $comment "c6-after-restart.png")

"--- AC-7: wrong values in the session ---"
Close-App
$json = [IO.File]::ReadAllText((Join-Path $dir "session.json")) | ConvertFrom-Json
$json.settings.colors = [pscustomobject]@{ "md-heading" = "blue"; "zzz" = "#123456"; "md-quote" = 5; "code-comment" = "#FF0000" }
$json.settings.glass = $false
[IO.File]::WriteAllText((Join-Path $dir "session.json"), ($json | ConvertTo-Json -Depth 8), $utf8)
$ms = Start-App; "start: $ms ms"; Park 1000 720; Away
Check "050 AC-7 heading default, comment red" (-not (Is-Red $heading) -and (Is-Red $comment))
Send-Keys "^s" 300; Close-App
$settings = (Session).settings
Check "050 AC-7 the other settings kept (glass off): $($settings.glass)" ($settings.glass -eq $false)
Check "050 AC-7 only the good colour kept: '$(Colors)'" ((Colors) -eq "code-comment=#ff0000")
Hide-Backdrop
if ($clip) { [Windows.Forms.Clipboard]::SetText($clip) }
