# Scenario (SPEC-055): the line count on the left of the status bar, and the mode colour of a
# heavy memo tab. Colours are told by their hue (the monitor is colour-managed, see
# mode-hints.ps1); the words are checked by eye in the captures.
# Start through run.ps1. Takes the mouse and the keyboard for about three minutes.
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")
$utf8 = New-Object Text.UTF8Encoding($false)
$LF = [string][char]10
function Memo($n) { (1..$n | ForEach-Object { "메모 $_" }) -join $LF }
$work = Join-Path $ShotDir "line-count-files"
Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force $work | Out-Null
$F = Join-Path $work "big.md"
$big = Memo 20000
[IO.File]::WriteAllText($F, $big, $utf8)
Seed-Tab 1 (Memo 9999)
Seed-Tab 2 (Memo 3)
Seed-Tab 3 (Memo 15000)
Seed-Tab 4 (Memo 20000)
Seed-Tab 5 $big
$tabs = @('{"id":1}', '{"id":2}', '{"id":3}', '{"id":4}', ('{"id":5,"link":{"path":' + (ConvertTo-Json $F) + ',"eol":"lf","bom":false,"encoding":"utf8"}}')) -join ","
[IO.File]::WriteAllText((Join-Path $dir "session.json"), ('{"version":1,"activeTab":2,"settings":{"glass":false},"tabs":[' + $tabs + ']}'), $utf8)

function Scale { [W]::GetDpiForWindow($script:p.MainWindowHandle) / 96.0 }
function Client { $h = $script:p.MainWindowHandle; $c = New-Object W+RECT; [void][W]::GetClientRect($h, [ref]$c); $s = Scale; @{ W = $c.R / $s; H = $c.B / $s } }
function Away { [void][W]::SetCursorPos(1300, 980); Start-Sleep -Milliseconds 300 }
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
function Hue-Name($c) {
  if ($c.GetSaturation() -lt 0.25 -or $c.GetBrightness() -lt 0.12) { return "" }
  $h = $c.GetHue()
  if ($h -ge 195 -and $h -le 245) { "blue" } elseif ($h -ge 95 -and $h -le 160) { "green" } elseif ($h -ge 37 -and $h -le 62) { "yellow" } elseif ($h -ge 15 -and $h -lt 37) { "orange" } elseif ($h -lt 12 -or $h -gt 345) { "red" } else { "" }
}
# The colour most of the status bar has (its text is white and does not count).
function Bar-Colour {
  $bmp = Grab; $c = Client; $b = Box $bmp 0 ($c.H - 20) $c.W 18; $n = @{}
  for ($py = $b.T; $py -lt $b.B; $py += 2) { for ($px = $b.L; $px -lt $b.R; $px += 3) {
    $name = Hue-Name ($bmp.GetPixel($px, $py)); if ($name) { $n[$name] = 1 + [int]$n[$name] }
  } }
  $bmp.Dispose()
  if (-not $n.Count) { return "none" }
  ($n.GetEnumerator() | Sort-Object Value -Descending | Select-Object -First 1).Key
}
# White text pixels in a part of the status bar (CSS px from the left, or from the right with -Right).
function Bar-Text($x, $w, [switch]$Right) {
  $bmp = Grab; $c = Client; $left = if ($Right) { $c.W - $x - $w } else { $x }
  $b = Box $bmp $left ($c.H - 20) $w 18; $n = 0
  for ($py = $b.T; $py -lt $b.B; $py++) { for ($px = $b.L; $px -lt $b.R; $px++) {
    $p = $bmp.GetPixel($px, $py); if ($p.R -gt 200 -and $p.G -gt 200 -and $p.B -gt 200) { $n++ }
  } }
  $bmp.Dispose(); $n
}
function Expect($label, $actual, $expected) {
  $ok = $actual -ceq $expected
  Check $label $ok
  if (-not $ok) { "  got: $actual"; "  expected: $expected" }
}

Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }
Away

try {
"--- AC-1: the line count on the left ---"
Send-Keys "^2" 600; Send-Keys "^{END}" 300; Away; Full-Shot "c1-three-lines.png"
$t1 = Bar-Text 0 80
Check "055 AC-1 a count on the left of the status bar ($t1 px)" ($t1 -gt 20)
Expect "055 AC-1 a short memo is blue" (Bar-Colour) "blue"
Send-Keys "{ENTER}" 400; Away; Full-Shot "c2-four-lines.png"
Check "055 AC-1 one more line changes the count (shots c1, c2)" ((Bar-Text 0 80) -gt 20)

"--- AC-2: 9,999 -> 10,000 lines turns a memo yellow, and back ---"
Send-Keys "^1" 800; Send-Keys "^{END}" 300; Away; Full-Shot "c3-9999.png"
Expect "055 AC-2 9,999 lines: blue" (Bar-Colour) "blue"
$n0 = Bar-Text 0 600
Send-Keys "{ENTER}" 600; Away; Full-Shot "c4-10000-yellow.png"
Expect "055 AC-2 10,000 lines: yellow" (Bar-Colour) "yellow"
$n1 = Bar-Text 0 600
Check "055 AC-2 the note follows the count ($n0 -> $n1 white px)" ($n1 -gt $n0 + 200)
Send-Keys "{BACKSPACE}" 600; Away
Expect "055 AC-2 back to 9,999 lines: blue" (Bar-Colour) "blue"
Check "055 AC-2 the note is gone" ((Bar-Text 0 600) -lt $n0 + 100)

"--- AC-3: 15,000 and 20,000 lines ---"
Send-Keys "^3" 900; Away; Full-Shot "c5-15000-orange.png"
Expect "055 AC-3 15,000 lines: orange" (Bar-Colour) "orange"
Send-Keys "^4" 900; Away; Full-Shot "c6-20000-red.png"
Expect "055 AC-3 20,000 lines: red" (Bar-Colour) "red"

"--- AC-4: a linked tab of 20,000 lines stays green ---"
Send-Keys "^5" 1200; Away; Full-Shot "c7-linked-20000.png"
Expect "055 AC-4 linked 20,000 lines: green" (Bar-Colour) "green"
Check "055 AC-4 no note on a linked tab (count only)" ((Bar-Text 0 600) -lt $n0 + 100)

"--- AC-5: a failed save covers the count (the linked file made read-only) ---"
Set-ItemProperty $F -Name IsReadOnly -Value $true
Send-Keys "^{END}" 300; Send-Keys "x" 300; Send-Keys "^s" 1500; Away; Full-Shot "c8-save-failed.png"
Expect "055 AC-5 the save failure turns the bar orange" (Bar-Colour) "orange"
Set-ItemProperty $F -Name IsReadOnly -Value $false
Send-Keys "{BACKSPACE}" 300; Send-Keys "^s" 1500; Away; Full-Shot "c9-saved-again.png"
Expect "055 AC-5 saved again: green with the count back" (Bar-Colour) "green"
Check "055 AC-5 the count is back" ((Bar-Text 0 80) -gt 20)

"--- AC-6: a narrow window cuts the note only ---"
Send-Keys "^1" 900; Send-Keys "^{END}" 300; Send-Keys "{ENTER}" 600
Park 420 500; Away; Full-Shot "c10-narrow.png"
Expect "055 AC-6 narrow: still yellow" (Bar-Colour) "yellow"
Check "055 AC-6 narrow: the count on the left is there ($(Bar-Text 0 70))" ((Bar-Text 0 70) -gt 20)
Check "055 AC-6 narrow: the cursor place and the buttons on the right are there ($(Bar-Text 0 120 -Right))" ((Bar-Text 0 120 -Right) -gt 40)
Send-Keys "{BACKSPACE}" 400; Park 1000 720
}
finally {
  if (Test-Path $F) { Set-ItemProperty $F -Name IsReadOnly -Value $false }
  Close-App; Hide-Backdrop
}
