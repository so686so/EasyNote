# Scenario (SPEC-024): folding the sections between rule lines.
# Folded sections are read back from session.json (Ctrl+S), text from the saved tabs.
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")

$LF = [string][char]10
$text1 = (
  "Section A head", "a2", "a3", "---",
  "Section B head", "b6 findme", "b7", "b8", "===",
  "Section C head", "c11", "c12", "***",
  "tail"
) -join $LF
Seed-Tab 1 $text1
Seed-Tab 2 "other tab"
Seed-Tab 4 (((1..39 | ForEach-Object { "item $_" }) + "---" + (41..80 | ForEach-Object { "item $_" })) -join $LF)
# An opaque text background: AC-7 counts the colours of the bottom band, and windows behind a
# translucent one show through (a failure on 2026-12-09 with VS Code behind).
[IO.File]::WriteAllText((Join-Path $dir "session.json"), '{"version":1,"settings":{"glass":false}}', (New-Object Text.UTF8Encoding($false)))
$clip = Get-Clipboard -Raw

function Client { $h = $script:p.MainWindowHandle; $c = New-Object W+RECT; [void][W]::GetClientRect($h, [ref]$c); $s = [W]::GetDpiForWindow($h) / 96.0; @{ W = $c.R / $s; H = $c.B / $s } }
function Point-At($x, $y) {
  $h = $script:p.MainWindowHandle
  $o = New-Object W+POINT; [void][W]::ClientToScreen($h, [ref]$o)
  $scale = [W]::GetDpiForWindow($h) / 96.0
  [void][W]::SetCursorPos([int]($o.X + $x * $scale), [int]($o.Y + $y * $scale)); Start-Sleep -Milliseconds 200
}
function Press { [W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 60; [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero) }
function Click-At($x, $y) { Point-At $x $y; Press; Start-Sleep -Milliseconds 400 }
function Away { [void][W]::SetCursorPos(1300, 980); Start-Sleep -Milliseconds 300 }
# Lines are 21 px high; the first one starts 4 px under the tab bar (31 px).
function Line-Y($n) { 35 + 21 * ($n - 0.5) }
# The line numbers have room for four digits (SPEC-051): 8 + 4 digits + 4 px, then the 12 px
# column of fold buttons. A digit is 7 px in D2Coding and 8.4 px in Cascadia Mono, so the
# column runs from 40 to 52 or from 45.6 to 57.6; 49 is in both.
$FOLD_X = 49
function Saved($n) { Send-Keys "^s" 600; Tab $n }
# session.json is written with its keys in alphabetical order ("folds" comes before "id"), so it
# is read as JSON instead of matched as text.
function Folds-Of($n) {
  Send-Keys "^s" 600
  $tab = ([IO.File]::ReadAllText((Join-Path $dir "session.json")) | ConvertFrom-Json).tabs | Where-Object { $_.id -eq $n }
  if ($null -eq $tab -or $null -eq $tab.PSObject.Properties["folds"]) { "<none>" } else { @($tab.folds) -join "," }
}
function Expect($label, $actual, $expected) {
  $ok = $actual -ceq $expected
  Check $label $ok
  if (-not $ok) { "  got: $actual"; "  expected: $expected" }
}
function Run-Command($name) { Send-Keys "^+p" 600; Send-Keys $name 500; Send-Keys "{ENTER}" 700 }
function Go-Line($n) { Send-Keys "^g" 400; Send-Keys "$n{ENTER}" 500 }
# How many different colours the row just above the status bar has (one: nothing drawn there).
function Bottom-Colours {
  $h = $script:p.MainWindowHandle
  $o = New-Object W+POINT; [void][W]::ClientToScreen($h, [ref]$o)
  $s = [W]::GetDpiForWindow($h) / 96.0; $c = Client
  $x = [int]($o.X + 70 * $s); $y = [int]($o.Y + ($c.H - 22 - 14) * $s); $w = [int](300 * $s); $hh = [int](8 * $s)
  $bmp = New-Object Drawing.Bitmap $w, $hh
  $g = [Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen($x, $y, 0, 0, $bmp.Size); $g.Dispose()
  $seen = @{}
  for ($i = 0; $i -lt $w; $i += 2) { for ($j = 0; $j -lt $hh; $j += 2) { $seen[$bmp.GetPixel($i, $j).ToArgb()] = 1 } }
  $bmp.Dispose()
  $seen.Count
}

Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }

# AC-1, AC-2: the button beside the line number of the head.
Click-At 300 (Line-Y 1)
Point-At 25 (Line-Y 1); Full-Shot "f0-hover-buttons.png"
Click-At $FOLD_X (Line-Y 1); Away
Expect "024 AC-1 the button on line 1 folds section A" (Folds-Of 1) "1"
Full-Shot "f1-folded-a.png"
Expect "024 AC-1 the text is unchanged" (Saved 1) $text1
Click-At $FOLD_X (Line-Y 1); Away
Expect "024 AC-2 the button again unfolds it" (Folds-Of 1) ""

# AC-4: Ctrl+Shift+[ and Ctrl+Shift+] in section B.
Click-At 300 (Line-Y 6)
Send-Keys "^+[" 500
Expect "024 AC-4 Ctrl+Shift+[ folds the section of the cursor" (Folds-Of 1) "5"
Away; Full-Shot "f2-folded-b.png"
Send-Keys "^+]" 500
Expect "024 AC-4 Ctrl+Shift+] unfolds it" (Folds-Of 1) ""

# AC-2: the "… N줄" note behind the head unfolds too. It starts after the head text
# (14 characters from 58 px in D2Coding or 64 px in Cascadia Mono, SPEC-051).
Click-At 300 (Line-Y 6); Send-Keys "^+[" 500
Click-At 202 (Line-Y 5); Away
Expect "024 AC-2 a click on '... 3줄' unfolds the section" (Folds-Of 1) ""

# AC-5: fold all and unfold all from the command window.
Run-Command "fold all"; Full-Shot "f3-fold-all-toast.png"
Expect "024 AC-5 > fold all folds sections A, B and C (tail has nothing to fold)" (Folds-Of 1) "1,5,10"
Run-Command "unfold all"
Expect "024 AC-5 > unfold all unfolds them" (Folds-Of 1) ""
Run-Command "unfold all"
Expect "024 AC-5 > unfold all with nothing folded does nothing (the line is dim)" (Folds-Of 1) ""

# AC-6: find goes into a folded section and unfolds it.
Click-At 300 (Line-Y 6); Send-Keys "^+[" 500
Send-Keys "^f" 500; Send-Keys "findme" 400; Send-Keys "{ENTER}" 500; Send-Keys "{ESC}" 400
Expect "024 AC-6 find of a word in folded section B unfolds it" (Folds-Of 1) ""

# 3.5: Delete at the end of a folded head, Backspace in front of the rule below.
Click-At 300 (Line-Y 1); Send-Keys "^+[" 500
Send-Keys "{END}" 200; Send-Keys "{DEL}" 500
Expect "pre 3.5 Delete at the end of the folded head unfolds instead of deleting" (Folds-Of 1) ""
Expect "pre 3.5 and the text is unchanged (Delete)" (Saved 1) $text1
Send-Keys "^+[" 500; Go-Line 4; Send-Keys "{BS}" 500
Expect "pre 3.5 Backspace in front of the rule below unfolds instead of deleting" (Folds-Of 1) ""
Expect "pre 3.5 and the text is unchanged (Backspace)" (Saved 1) $text1

# AC-9: taking the rule away unfolds the section.
Click-At 300 (Line-Y 1); Send-Keys "^+[" 500
Go-Line 4; Send-Keys "{HOME}" 100; Send-Keys "+{END}" 200; Send-Keys "{DEL}" 500
Expect "024 AC-9 the rule of folded section A deleted: it is unfolded" (Folds-Of 1) ""
Send-Keys "^z" 500
Expect "024 AC-9 undo brings the rule back" (Saved 1) $text1

# AC-11: a copy over a folded section holds its hidden lines.
Click-At 300 (Line-Y 1); Send-Keys "^+[" 500
Send-Keys "^a" 200; Send-Keys "^c" 400
$copied = (Get-Clipboard -Raw) -replace "`r`n", "`n"
Check "024 AC-11 the copy holds the folded lines" ($copied -ceq $text1)
Send-Keys "{RIGHT}" 200
Expect "024 AC-11 the copy changed no fold" (Folds-Of 1) "1"

# AC-8: a fold stays through switching tabs and a restart.
Send-Keys "^2" 600; Send-Keys "^1" 600
Expect "024 AC-8 back from another tab: still folded" (Folds-Of 1) "1"
Close-App
$ms = Start-App; "restart: $ms ms"; Park 1000 720
Expect "024 AC-8 after a restart: still folded" (Folds-Of 1) "1"
Away; Full-Shot "f4-after-restart.png"
Run-Command "unfold all"

# AC-10: a locked tab folds and unfolds; the text stays.
Send-Keys "%l" 500
Click-At 300 (Line-Y 5); Send-Keys "^+[" 500
Expect "024 AC-10 locked tab: Ctrl+Shift+[ folds" (Folds-Of 1) "5"
Send-Keys "^+]" 500
Expect "024 AC-10 locked tab: Ctrl+Shift+] unfolds" (Folds-Of 1) ""
Send-Keys "%l" 500
Expect "024 AC-10 the text is unchanged" (Saved 1) $text1

# AC-7: a pinned line in a folded section leaves the band at the bottom.
Send-Keys "^4" 600
Go-Line 60; Send-Keys "^m" 400; Send-Keys "^{HOME}" 500; Away
$shown = Bottom-Colours
Full-Shot "f5-pin-band-shown.png"
# The toast of the command lies over the bottom left corner for 1.6 s.
Run-Command "fold all"; Away; Start-Sleep -Milliseconds 2200
$folded = Bottom-Colours
Full-Shot "f6-pin-band-folded.png"
Run-Command "unfold all"; Send-Keys "^{HOME}" 500; Away; Start-Sleep -Milliseconds 2200
$again = Bottom-Colours
Check "024 AC-7 pinned line 60 shows in the bottom band ($shown colours)" ($shown -gt 3)
Check "024 AC-7 folded: the band is gone ($folded colours)" ($folded -le 2)
Check "024 AC-7 unfolded: the band is back ($again colours)" ($again -gt 3)

Close-App; Hide-Backdrop
if ($clip) { Set-Clipboard -Value $clip }
