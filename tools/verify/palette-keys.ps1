# Scenario (SPEC-005 AC-10, AC-11, AC-15, AC-16): the palette wraps around, Ctrl+/ closes it and
# keeps the selection, Esc with the find box open closes only the palette, Esc ends the Tab stops
# of a link, Tab in a link that was already there indents.
# Results are read back from the saved tab text (Ctrl+S) and from session.json.
# Start through run.ps1. Takes the mouse and the keyboard for about a minute.
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")
$LF = [string][char]10
$plain = New-Object Text.UTF8Encoding($false)
function Lines { $args -join $LF }
function Away { [void][W]::SetCursorPos(1300, 950); Start-Sleep -Milliseconds 300 }
function Saved($n) { Send-Keys "^s" 500; Tab $n }
function Expect($label, $actual, $expected) {
  $ok = $actual -ceq $expected
  Check $label $ok
  if (-not $ok) { "  got: $actual"; "  expected: $expected" }
}
function Palette { Send-Keys "^/" 600 }
function Session { Start-Sleep -Milliseconds 1600; [IO.File]::ReadAllText((Join-Path $dir "session.json")) | ConvertFrom-Json }
function Link-Path($n) { $l = ((Session).tabs | Where-Object { $_.id -eq $n }).link; if ($l) { $l.path } else { "" } }
function System-Palette { Send-Keys "^+p" 600 }
function Run-Command($name) { System-Palette; Send-Keys $name 500; Send-Keys "{ENTER}" 700 }

# The pixels of a strip at the top right of the text area, where the find box shows (CSS px).
function Find-Strip {
  $h = $script:p.MainWindowHandle
  $c = New-Object W+RECT; [void][W]::GetClientRect($h, [ref]$c)
  $o = New-Object W+POINT; [void][W]::ClientToScreen($h, [ref]$o); $s = [W]::GetDpiForWindow($h) / 96.0
  $w = [int](360 * $s); $hh = [int](26 * $s)
  $bmp = New-Object Drawing.Bitmap $w, $hh
  $g = [Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen([int]($o.X + $c.R - $w - 10 * $s), [int]($o.Y + 36 * $s), 0, 0, $bmp.Size); $g.Dispose()
  $sum = 0; for ($x = 0; $x -lt $w; $x += 3) { for ($y = 0; $y -lt $hh; $y += 3) { $px = $bmp.GetPixel($x, $y); $sum += $px.R + $px.G + $px.B } }
  $bmp.Dispose(); $sum
}

Seed-Tab 1 ""
Seed-Tab 2 "[a](b)"
Seed-Tab 3 (Lines "| a | b |" "| --- | --- |" "| c | d |")
Seed-Tab 4 ""

Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }
Away

"--- SPEC-005 AC-10: Up on the first item goes to the last (지금), Down on the last to the first (표) ---"
Palette; Send-Keys "{UP}" 300; Away; Full-Shot "r1-up-wraps.png"; Send-Keys "{ENTER}" 600
$t = Saved 1
Check "005 AC-10 Up from the first item: the last (date and time) ($t)" ($t -match '^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$')
Send-Keys "^a" 200; Send-Keys "{DEL}" 300
Palette; Send-Keys "{DOWN}{DOWN}{DOWN}{DOWN}" 400; Send-Keys "{ENTER}" 600
$t = Saved 1
Check "005 AC-10 Down four times: back on the first item (table)" ($t.StartsWith("|"))
Send-Keys "^a" 200; Send-Keys "{DEL}" 300

"--- SPEC-005 AC-11: Ctrl+/ closes and keeps the selection; Esc with the find box open ---"
Send-Keys "abc def" 300; Send-Keys "^+{LEFT}" 300
Palette; Send-Keys "^/" 600; Send-Keys "X" 300
Expect "005 AC-11 Ctrl+/ closed it, the selection was kept (X replaced def)" (Saved 1) "abc X"
$closed = Find-Strip
Send-Keys "^f" 600; Send-Keys "abc" 400; Away
# Back into the text with the find box still open (Alt+Enter would select; a click is plain).
$h = $script:p.MainWindowHandle; $o = New-Object W+POINT; [void][W]::ClientToScreen($h, [ref]$o); $s = [W]::GetDpiForWindow($h) / 96.0
[void][W]::SetCursorPos([int]($o.X + 400 * $s), [int]($o.Y + 45 * $s)); Start-Sleep -Milliseconds 200
[W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 60; [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 400
Send-Keys "{END}" 200; Away
# Measured with the focus back in the text (a focused find field has a blue border).
$open = Find-Strip
Palette; Full-Shot "r2-palette-over-find.png"; Send-Keys "{ESC}" 600; Away
$after = Find-Strip
Full-Shot "r3-after-esc.png"
"  strip: closed $closed, open $open, after Esc $after"
Check "pre the find box changed the strip (the check can tell)" ([math]::Abs($open - $closed) -gt 2000)
Check "005 AC-11 one Esc closed only the palette: the find box is still open" ([math]::Abs($after - $open) -lt [math]::Abs($after - $closed))
Send-Keys "Y" 300
Expect "005 AC-11 the cursor is where it was" (Saved 1) "abc XY"
Send-Keys "{ESC}" 500

"--- SPEC-005 AC-15: Esc ends the Tab stops of a link put in by the palette ---"
Send-Keys "^2" 600; Send-Keys "^{END}" 200; Send-Keys "{ENTER}" 200
Palette; Send-Keys "{DOWN}" 300; Send-Keys "{ENTER}" 600
Send-Keys "t" 200; Send-Keys "{TAB}" 300; Send-Keys "u" 200; Away; Full-Shot "r4-link-hint.png"
Send-Keys "{ESC}" 500; Away; Full-Shot "r5-hint-gone.png"
Send-Keys "{TAB}" 300; Send-Keys "!" 300
Expect "005 AC-15 after Esc, Tab indents in place (no jump out of the link)" (Saved 2) (Lines "[a](b)" "[t](u    !)")
"--- SPEC-005 AC-16: Tab in a link that was already there indents ---"
Send-Keys "^{HOME}" 200; Send-Keys "{RIGHT}{RIGHT}{RIGHT}{RIGHT}{RIGHT}" 300; Send-Keys "{TAB}" 300; Send-Keys "?" 300
Expect "005 AC-16 Tab in [a](b) indents" (Saved 2) (Lines "[a](b    ?)" "[t](u    !)")

Close-App; Hide-Backdrop
