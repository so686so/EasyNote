# Scenario (SPEC-036): the emphasis button of the find box.
# Results are read back from the saved tab text (Ctrl+S) and from screenshots.
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")

$doc = @'
plain apple text
* list item
**bold one** and *italic two* and apple
**apple** x *apple*
`*code*` 2 * 3 * 4
***both***
'@
Seed-Tab 1 $doc
Seed-Tab 2 "tab two **only** here and *there*"
$long = (1..300 | ForEach-Object { if ($_ % 40 -eq 0) { "line $_ with **mark $_**" } else { "line $_ plain" } }) -join "`n"
Seed-Tab 3 $long
# About 1 MB with emphasis all over it. A blank line every five lines: without any, the
# whole text is one markdown paragraph, which is parsed again as a whole on every key.
$big = (1..16000 | ForEach-Object { $s = "line $_ plain words here and **bold $_** then *it $_* to the end of it"; if ($_ % 5 -eq 0) { "$s`n" } else { $s } }) -join "`n"
Seed-Tab 4 $big
"big document: $([math]::Round($big.Length / 1MB, 2)) MB"

# Client-area point given from the right/top (or bottom when $y is negative), in CSS pixels.
function Click-At($fromRight, $y) {
  $h = $script:p.MainWindowHandle
  $c = New-Object W+RECT; [void][W]::GetClientRect($h, [ref]$c)
  $o = New-Object W+POINT; [void][W]::ClientToScreen($h, [ref]$o)
  $scale = [W]::GetDpiForWindow($h) / 96.0
  $py = if ($y -lt 0) { $o.Y + $c.B + $y * $scale } else { $o.Y + $y * $scale }
  [void][W]::SetCursorPos([int]($o.X + $c.R - $fromRight * $scale), [int]$py); Start-Sleep -Milliseconds 200
  [W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 60; [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 500
}
# The emphasis button: fourth from the right in the find row (B, up, down, close).
function Click-Emphasis { Click-At 124 47 }
# A point on the third line of text (an empty area below the text does not take the focus).
function Click-Body { Click-At 800 87 }
function Away { [void][W]::SetCursorPos(1300, 950); Start-Sleep -Milliseconds 300 }
function Saved($n) { Send-Keys "^s" 500; Tab $n }

Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }

# AC-1, 2, 3, 4: button on, empty text: five emphasised places, nothing else.
Send-Keys "^f" 500; Click-Emphasis; Away
Full-Shot "e1-all-emphasis.png"
# Third match is **apple**: Esc leaves it selected, typing replaces all of it (marks included).
Send-Keys "{ENTER}" 250; Send-Keys "{ENTER}" 250; Send-Keys "{ESC}" 300; Send-Keys "Q" 300
$t = Saved 1
Check "036 AC-2,3 third emphasis is **apple**, selected with its marks" ($t.Contains("`nQ x *apple*`n"))
Send-Keys "^z" 400

# AC-10 (reopen keeps the button on), AC-5: text inside emphasis only.
Send-Keys "^{HOME}" 200; Send-Keys "^f" 500; Send-Keys "apple" 600; Away
Full-Shot "e2-apple-in-emphasis.png"
# AC-6: replace all changes the two emphasised ones only.
Send-Keys "%{DOWN}" 400; Send-Keys "pear" 300; Send-Keys "^%{ENTER}" 700
Full-Shot "e3-replaced.png"
$t = Saved 1
Check "036 AC-6 only emphasised apple replaced" ($t.Contains("**pear** x *pear*") -and $t.Contains("plain apple text") -and $t.Contains("two* and apple"))
# Undo belongs to the editor: leave the find box first.
Send-Keys "{ESC}" 300; Send-Keys "^z" 400
$t = Saved 1
Check "036 AC-6 one undo restores" ($t.Contains("**apple** x *apple*"))

# AC-7: empty text: replace and replace all do nothing.
Send-Keys "^f" 400; Send-Keys "{DEL}" 400; Send-Keys "%{DOWN}" 300; Send-Keys "zzz" 300
Send-Keys "{ENTER}" 400; Send-Keys "^%{ENTER}" 500
$t = Saved 1
Check "036 AC-7 nothing replaced with an empty text" (-not $t.Contains("zzz") -and $t.Contains("***both***"))

# AC-8: editing with the box open adds a match.
Click-Body; Send-Keys "^{END}" 200; Send-Keys " **new**" 600; Away
Full-Shot "e4-edited.png"

# AC-9: None Syntax finds the same places.
Click-Mode; Click-Mode; Away
Full-Shot "e5-none-syntax.png"
Click-Mode

# AC-10: the button stays on in another tab.
Send-Keys "^{TAB}" 600; Away
Full-Shot "e6-tab2.png"
# AC-11: scroll bar ticks in a long tab, gone when the button is off.
Send-Keys "^{TAB}" 800; Away
Full-Shot "e7-long-ticks.png"
Send-Keys "^f" 300; Click-Emphasis; Away
Full-Shot "e8-long-off.png"

# AC-12: 1 MB. Typing time with the button off, then on (rough: SendWait returns once
# the keys were handled).
Send-Keys "^{TAB}" 1500
function Type-Time { $sw = [Diagnostics.Stopwatch]::StartNew(); Send-Keys "abcdefghij klmnopqrst uvwxyz 0123456789" 0; $sw.ElapsedMilliseconds }
Click-Body; Start-Sleep -Milliseconds 500
"typing 40 keys, button off: $(Type-Time) ms"
Send-Keys "^f" 400; Click-Emphasis; Start-Sleep -Milliseconds 4000; Away
Full-Shot "e9-big-on.png"
Click-Body; Start-Sleep -Milliseconds 500
"typing 40 keys, button on: $(Type-Time) ms"
"typing 40 keys, button on (again): $(Type-Time) ms"
Start-Sleep -Milliseconds 2500; Away
Full-Shot "e10-big-after-typing.png"

Close-App; Hide-Backdrop
