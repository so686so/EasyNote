# Scenario (SPEC-058): the "문자 복구" button shows only when the tab has broken characters.
# Whether it is there is read from the white letters at its place in the status bar (left of
# the cursor text, which is "줄 1, 열 1" here). Start through run.ps1. About three minutes.
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")

$latin = [Text.Encoding]::GetEncoding(1252)
function A($t) { $latin.GetString([Text.Encoding]::UTF8.GetBytes($t)) }
$LF = [string][char]10; $LOST = [string][char]0xFFFD
# Characters broken text is made of, in fine text: the finder runs and finds nothing.
$clueLine = "It$([char]0x2019)s a caf$([char]0xE9) $([char]0x2014) 한글 메모 줄입니다 123 abc"
$plainLine = "Its a cafe - 한글 메모 줄입니다 1234 abcdefgh"
Seed-Tab 1 "한글 메모 English 123"
Seed-Tab 2 ("인사: " + (A '안녕하세요') + " 끝")
Seed-Tab 3 "깨진 $LOST 글"
Seed-Tab 4 ((1..20000 | ForEach-Object { if ($_ % 5 -eq 0) { "$clueLine$LF" } else { $clueLine } }) -join $LF)
Seed-Tab 5 ((1..20000 | ForEach-Object { if ($_ % 5 -eq 0) { "$plainLine$LF" } else { $plainLine } }) -join $LF)
[IO.File]::WriteAllText((Join-Path $dir "session.json"), '{"version":1,"settings":{"glass":false}}', (New-Object Text.UTF8Encoding($false)))

function Scale { [W]::GetDpiForWindow($script:p.MainWindowHandle) / 96.0 }
function Away { [void][W]::SetCursorPos(1300, 980); Start-Sleep -Milliseconds 300 }
function Grab {
  $h = $script:p.MainWindowHandle
  $c = New-Object W+RECT; [void][W]::GetClientRect($h, [ref]$c)
  $o = New-Object W+POINT; [void][W]::ClientToScreen($h, [ref]$o)
  $bmp = New-Object Drawing.Bitmap $c.R, $c.B
  $g = [Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen($o.X, $o.Y, 0, 0, $bmp.Size); $g.Dispose()
  $bmp
}
# White letter pixels of the button: 140 to 195 CSS px from the right edge, in the status bar.
function Button-Px {
  $bmp = Grab; $s = Scale; $n = 0
  for ($py = $bmp.Height - [int](20 * $s); $py -lt $bmp.Height - [int](3 * $s); $py++) {
    for ($px = $bmp.Width - [int](195 * $s); $px -lt $bmp.Width - [int](140 * $s); $px++) {
      $c = $bmp.GetPixel($px, $py); if ($c.R -gt 200 -and $c.G -gt 200 -and $c.B -gt 200) { $n++ }
    }
  }
  $bmp.Dispose(); $n
}
function Shown { (Button-Px) -gt 15 }
function Top { Send-Keys "^{HOME}" 200; Away; Start-Sleep -Milliseconds 500 }
function Saved($n) { Send-Keys "^s" 500; Tab $n }
function Type-Time($keys) { $sw = [Diagnostics.Stopwatch]::StartNew(); Send-Keys $keys 0; $sw.ElapsedMilliseconds }

Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }
$clipboardBefore = [Windows.Forms.Clipboard]::GetText()

try {
"--- AC-1: fine text, no button ---"
Top; Full-Shot "b1-fine.png"
Check "058 AC-1 no button on a tab of fine text ($(Button-Px) px)" (-not (Shown))

"--- AC-2: pasting broken text brings it; repairing takes it away ---"
Send-Keys "^{END}" 200; [Windows.Forms.Clipboard]::SetText(" " + (A '반갑습니다')); Start-Sleep -Milliseconds 200
Send-Keys "^v" 300; Top; Full-Shot "b2-pasted.png"
Check "058 AC-2 the button is there after the paste ($(Button-Px) px)" (Shown)
Send-Keys "%r" 700; Send-Keys "{ENTER}" 500; Top; Full-Shot "b3-repaired.png"
Check "058 AC-2 repaired: the button is gone ($(Button-Px) px)" (-not (Shown))
Check "058 AC-2 the text was repaired" ((Saved 1) -ceq "한글 메모 English 123 반갑습니다")
Send-Keys "^z" 300; Top
Check "058 AC-2 Ctrl+Z: broken again, the button is back" (Shown)
Send-Keys "%r" 700; Send-Keys "{ENTER}" 500

"--- AC-3: tabs with and without ---"
Send-Keys "^2" 600; Top
Check "058 AC-3 tab 2 (broken): the button is there" (Shown)
Send-Keys "^1" 600; Top
Check "058 AC-3 tab 1 (repaired): no button" (-not (Shown))
Send-Keys "^2" 600; Top
Check "058 AC-3 tab 2 again: the button is there" (Shown)

"--- AC-4: Alt+R without the button ---"
Send-Keys "^1" 600; Top; Send-Keys "%r" 400; Full-Shot "b4-alt-r-nothing.png"
Check "058 AC-4 Alt+R on a fine tab changes nothing (the notice is in shot b4)" ((Saved 1) -ceq "한글 메모 English 123 반갑습니다")

"--- AC-5: only a lost character: the button is there and warns ---"
Send-Keys "^3" 600; Top
Check "058 AC-5 tab 3 (only a lost character): the button is there" (Shown)
Send-Keys "%r" 500; Full-Shot "b5-lost-warning.png"
Check "058 AC-5 nothing changes (the warning is in shot b5)" ((Saved 3) -ceq "깨진 $LOST 글")

"--- clue characters in fine text: no button ---"
Send-Keys "^4" 1200; Top; Full-Shot "b6-clue-fine.png"
Check "058 AC-1 smart quotes, an accent and a dash in fine text (3.3): no button" (-not (Shown))

"--- AC-6: typing in 1 MB with and without clue characters ---"
$keys = "abcdefghijklmnopqrstuvwxyz0123"
$with = @(); $without = @()
foreach ($round in 1..3) {
  Send-Keys "^4" 900; Send-Keys "^{END}" 300; $with += Type-Time $keys; Start-Sleep -Milliseconds 700
  Send-Keys "^5" 900; Send-Keys "^{END}" 300; $without += Type-Time $keys; Start-Sleep -Milliseconds 700
}
"typing 30 keys, with clue characters: $($with -join ', ') ms; without: $($without -join ', ') ms"
$w = ($with | Measure-Object -Average).Average; $o = ($without | Measure-Object -Average).Average
Check "058 AC-6 typing is as fast with clue characters (avg $([int]$w) vs $([int]$o) ms)" ($w -le $o * 1.2 + 30)
}
finally {
  Close-App; Hide-Backdrop
  if ($clipboardBefore) { [Windows.Forms.Clipboard]::SetText($clipboardBefore) } else { [Windows.Forms.Clipboard]::Clear() }
}
