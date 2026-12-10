# Scenario (SPEC-039): files dragged onto the window. The drag comes from a helper window
# (drag-source.ps1) that gives the same data as a file manager; the mouse is moved for real.
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")
$work = Join-Path $ShotDir "drop-files"
Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force $work | Out-Null
$plain = New-Object Text.UTF8Encoding($false)
$A = Join-Path $work "a.md"; $B = Join-Path $work "b.txt"; $SUB = Join-Path $work "folder"
$PIC = Join-Path $work "pic.bin"; $BIG = Join-Path $work "big.txt"
[IO.File]::WriteAllText($A, "alpha", $plain)
[IO.File]::WriteAllText($B, "bravo", $plain)
New-Item -ItemType Directory -Force $SUB | Out-Null
[IO.File]::WriteAllBytes($PIC, [byte[]](0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0xFF))
[IO.File]::WriteAllText($BIG, ("0123456789" * 600000), $plain)

function Scale { [W]::GetDpiForWindow($script:p.MainWindowHandle) / 96.0 }
function Client { $h = $script:p.MainWindowHandle; $c = New-Object W+RECT; [void][W]::GetClientRect($h, [ref]$c); $s = Scale; @{ W = $c.R / $s; H = $c.B / $s } }
# Screen point of a place in the window, given in CSS px.
function Screen-Of($x, $y) {
  $o = New-Object W+POINT; [void][W]::ClientToScreen($script:p.MainWindowHandle, [ref]$o); $s = Scale
  @{ X = [int]($o.X + $x * $s); Y = [int]($o.Y + $y * $s) }
}
function Away { [void][W]::SetCursorPos(1300, 900); Start-Sleep -Milliseconds 300 }
function Expect($label, $actual, $expected) {
  $ok = $actual -ceq $expected
  Check $label $ok
  if (-not $ok) { "  got: $actual"; "  expected: $expected" }
}
# Nothing is written before the first change: no file yet reads as no tabs.
function Session { Start-Sleep -Milliseconds 1600; $f = Join-Path $dir "session.json"; if (Test-Path $f) { [IO.File]::ReadAllText($f) | ConvertFrom-Json } else { @{ tabs = @() } } }
function Link-Path($n) { $l = ((Session).tabs | Where-Object { $_.id -eq $n }).link; if ($l) { $l.path } else { "" } }
function Saved($n) { Send-Keys "^s" 700; Tab $n }
# A tab that never had text has no file in the session folder.
function Empty-Tab($n) { $t = Saved $n; $t -ceq "" -or $t -ceq "<missing>" }
function Move-To($x, $y) { [void][W]::SetCursorPos($x, $y); [W]::mouse_event(0x0001, 0, 0, 0, [UIntPtr]::Zero) }

# The helper window sits right of the app window.
function Source-Point {
  $r = New-Object W+RECT; [void][W]::GetWindowRect($script:p.MainWindowHandle, [ref]$r)
  @{ X = $r.R + 30; Y = $r.T + 60 }
}
# Drags the files from the helper window to a place in the app window (CSS px).
#   -Back: goes there, then back to the helper and lets go there (nothing is dropped)
#   -Shot: a capture while the files are held over the window
function Drag-Files([string[]]$files, $x, $y, [string]$Shot, [switch]$Back) {
  $list = Join-Path $work "drag-list.txt"; $ready = Join-Path $work "drag-ready.txt"
  [IO.File]::WriteAllLines($list, $files, $plain)
  Remove-Item $ready -ErrorAction SilentlyContinue
  $at = Source-Point
  $source = Start-Process powershell -PassThru -WindowStyle Hidden -ArgumentList @(
    "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "`"$(Join-Path $PSScriptRoot 'drag-source.ps1')`"",
    "-X", $at.X, "-Y", $at.Y, "-List", "`"$list`"", "-Ready", "`"$ready`"")
  $sw = [Diagnostics.Stopwatch]::StartNew()
  while (-not (Test-Path $ready) -and $sw.ElapsedMilliseconds -lt 8000) { Start-Sleep -Milliseconds 50 }
  if (-not (Test-Path $ready)) { "  the drag source did not come up"; Stop-Process -Id $source.Id -Force -ErrorAction SilentlyContinue; return }
  Start-Sleep -Milliseconds 300
  $from = @{ X = $at.X + 60; Y = $at.Y + 40 }; $to = Screen-Of $x $y
  Move-To $from.X $from.Y; Start-Sleep -Milliseconds 200
  [W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 200
  $steps = 16
  for ($i = 1; $i -le $steps; $i++) {
    Move-To ([int]($from.X + ($to.X - $from.X) * $i / $steps)) ([int]($from.Y + ($to.Y - $from.Y) * $i / $steps))
    Start-Sleep -Milliseconds 30
  }
  Move-To ($to.X + 2) ($to.Y + 2); Start-Sleep -Milliseconds 600
  if ($Shot) { Full-Shot $Shot }
  if ($Back) {
    for ($i = 1; $i -le $steps; $i++) {
      Move-To ([int]($to.X + ($from.X - $to.X) * $i / $steps)) ([int]($to.Y + ($from.Y - $to.Y) * $i / $steps))
      Start-Sleep -Milliseconds 30
    }
    Start-Sleep -Milliseconds 300
  }
  [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero)
  Start-Sleep -Milliseconds 400
  Stop-Process -Id $source.Id -Force -ErrorAction SilentlyContinue
  # Off the window: a question that opens under the mouse would take the choice below it.
  Away
  Start-Sleep -Milliseconds 900
}

Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }
$c = Client; $midX = $c.W / 2; $midY = $c.H / 2
# Where the files are let go: above the place of the question, which opens in the middle
# (under the mouse it would take the choice the mouse is on).
$dropY = 140

# AC-5: the hint while the file is held over the window; leaving drops nothing.
Drag-Files @($A) $midX $midY -Shot "d1-hint.png" -Back
Away; Full-Shot "d2-left.png"
Expect "039 AC-5 leaving the window: tab 1 is not linked" (Link-Path 1) ""
Check "039 AC-5 leaving the window: tab 1 is still empty" (Empty-Tab 1)

# AC-1: a drop asks the question of Ctrl+O, with the window in front.
Drag-Files @($A) $midX $dropY
Check "039 AC-1 the window is in front after the drop" (In-Front)
Away; Full-Shot "d3-choices.png"
# AC-2: "link and open".
Send-Keys "{ENTER}" 900
Away; Full-Shot "d4-linked.png"
Expect "039 AC-2 tab 1 is linked to a.md" (Link-Path 1) $A
Expect "039 AC-2 the session folder keeps a copy of the file" (Tab 1) "alpha"
Send-Keys "X" 300; Send-Keys "^s" 900
Expect "039 AC-2 Ctrl+S writes the dropped file" ([IO.File]::ReadAllText($A)) "Xalpha"

# AC-3: "take the text only" goes to the cursor, wherever the file was let go (here the
# status bar), and one undo takes it out.
Send-Keys "^2" 600; Send-Keys "ab" 300; Send-Keys "{LEFT}" 300
Drag-Files @($B) $midX ($c.H - 10)
Send-Keys "{RIGHT}" 300; Send-Keys "{ENTER}" 800
Expect "039 AC-3 the text is at the cursor" (Saved 2) "abravob"
Expect "039 AC-3 the tab is not linked" (Link-Path 2) ""
Send-Keys "^z" 400
Expect "039 AC-3 one undo takes it out" (Saved 2) "ab"

# AC-4: a tab with a memo asks before the file takes its place (dropped on the tab bar).
Drag-Files @($B) $midX 16
Send-Keys "{ENTER}" 800; Away; Full-Shot "d5-memo-question.png"
Send-Keys "{RIGHT}" 300; Send-Keys "{ENTER}" 800
Expect "039 AC-4 'do not link': the memo is still there" (Saved 2) "ab"
Expect "039 AC-4 'do not link': not linked" (Link-Path 2) ""

# AC-9: a file that is linked to another tab is not linked twice.
Drag-Files @($A) $midX $dropY
Send-Keys "{ENTER}" 900; Away; Full-Shot "d6-already-linked.png"
$s = Session
Expect "039 AC-9 tab 2 is not linked" ([string](($s.tabs | Where-Object { $_.id -eq 2 }).link.path)) ""
Expect "039 AC-9 the tab of the file is shown" ([string]$s.activeTab) "1"

# AC-6: several files at once are not opened.
Send-Keys "^3" 600
Drag-Files @($A, $B) $midX $dropY
Away; Full-Shot "d7-many.png"
Expect "039 AC-6 several files: tab 3 is not linked" (Link-Path 3) ""
Check "039 AC-6 several files: tab 3 is still empty" (Empty-Tab 3)

# AC-7: a folder, a file that is not text, a file over 5 MB.
Drag-Files @($SUB) $midX $dropY; Away; Full-Shot "d8-folder.png"
Drag-Files @($PIC) $midX $dropY; Away; Full-Shot "d9-not-text.png"
Start-Sleep -Milliseconds 3500
Drag-Files @($BIG) $midX $dropY; Away; Full-Shot "d10-too-large.png"
Expect "039 AC-7 folder, image, big file: tab 3 is not linked" (Link-Path 3) ""
Check "039 AC-7 folder, image, big file: tab 3 is still empty" (Empty-Tab 3)

# AC-8: a locked tab takes no file.
Send-Keys "%l" 600
Drag-Files @($B) $midX $dropY -Shot "d11-locked.png"
Away; Full-Shot "d12-locked-after.png"
Expect "039 AC-8 locked tab: not linked" (Link-Path 3) ""
Send-Keys "%l" 600

# 3.3: while a question is open another file is ignored.
Drag-Files @($B) $midX $dropY
Drag-Files @($A) $midX $dropY -Shot "d13-busy.png"
Send-Keys "{ESC}" 600
Expect "pre 3.3 a drop while a question is open: tab 3 is not linked" (Link-Path 3) ""
Check "pre 3.3 a drop while a question is open: tab 3 is still empty" (Empty-Tab 3)

# AC-10: dragging selected text inside the text area still moves it, and tabs still move.
Send-Keys "^4" 600
Send-Keys "AAAAAAAAAAAAAAAAAAAAAAAA{ENTER}{ENTER}{ENTER}{ENTER}bb" 500
$word = Screen-Of 150 46; $line = Screen-Of 150 112
Move-To $word.X $word.Y; Start-Sleep -Milliseconds 200
foreach ($n in 1, 2) { [W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 80 }
Start-Sleep -Milliseconds 500
[W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 200
for ($i = 1; $i -le 12; $i++) { Move-To $word.X ([int]($word.Y + ($line.Y - $word.Y) * $i / 12)); Start-Sleep -Milliseconds 40 }
Start-Sleep -Milliseconds 400; Full-Shot "d14-text-drag.png"
[W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 600
$moved = Saved 4
Check "039 AC-10 selected text dragged with the mouse moved down" ($moved.Contains("AAAAAAAAAAAAAAAAAAAAAAAA") -and -not $moved.StartsWith("A"))
if ($moved.StartsWith("A")) { "  got: $($moved.Replace([string][char]10, '\n'))" }
Drag-Tab 3 4
$order = (Session).order -join ","
Expect "039 AC-10 a tab dragged to the end moved there" $order "1,2,3,5,4"

Away; Full-Shot "d15-end.png"
Close-App; Hide-Backdrop
