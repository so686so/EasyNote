# Scenario (SPEC-003): the "문자 복구" button of the status bar.
# Broken text is made the way it happens (bytes read as Windows-1252), seeded into the
# tabs, repaired through the button, and read back from the saved tab text (Ctrl+S).
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")

$latin = [Text.Encoding]::GetEncoding(1252)
function A($t) { $latin.GetString([Text.Encoding]::UTF8.GetBytes($t)) }                    # UTF-8 read wrongly
function B($t) { $latin.GetString([Text.Encoding]::GetEncoding(949).GetBytes($t)) }        # CP949 read wrongly
$LF = [string][char]10; $LOST = [string][char]0xFFFD
# PowerShell reads curly quotes as string delimiters, so they are built from their codes.
$quoted = "$([char]0x201C)인용$([char]0x201D) $([char]0x2014) 줄표"
$fine = "정상 글 café ¾컵 English 123"

$broken1 = @("인사: $(A '안녕하세요') 끝", (B '안녕하세요'), (A 'café'), (A '₩1,000'), (A (A '안녕')), (B '똠방각하 뷁'), (A $quoted), $fine) -join $LF
$fixed1 = @("인사: 안녕하세요 끝", "안녕하세요", "café", "₩1,000", "안녕", "똠방각하 뷁", $quoted, $fine) -join $LF
Seed-Tab 1 $broken1
Seed-Tab 2 ((A '첫 줄') + $LF + (A '둘째 줄') + $LF + "끝")
Seed-Tab 3 "깨진 $LOST$LOST 글"
Seed-Tab 4 ((A '안녕하').Remove(4, 1).Insert(4, "?") + " $LOST")
Seed-Tab 5 (A '잠금')
$lostTab4 = (A '안녕하').Remove(4, 1).Insert(4, "?")

# Client-area point from the right and the bottom edge, in CSS pixels.
function Click-FromCorner($fromRight, $fromBottom) {
  $h = $script:p.MainWindowHandle
  $c = New-Object W+RECT; [void][W]::GetClientRect($h, [ref]$c)
  $o = New-Object W+POINT; [void][W]::ClientToScreen($h, [ref]$o)
  $scale = [W]::GetDpiForWindow($h) / 96.0
  [void][W]::SetCursorPos([int]($o.X + $c.R - $fromRight * $scale), [int]($o.Y + $c.B - $fromBottom * $scale)); Start-Sleep -Milliseconds 200
  [W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 60; [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 600
}
# The button sits left of the cursor text, so its place depends on how long that text is.
function Click-Repair([switch]$WithSelection) { if ($WithSelection) { Click-FromCorner 228 11 } else { Click-FromCorner 166 11 } }
function Click-Body { Click-FromCorner 500 400 }
function Away { [void][W]::SetCursorPos(1300, 950); Start-Sleep -Milliseconds 300 }
function Saved($n) { Send-Keys "^s" 500; Tab $n }
function Expect($label, $actual, $expected) { Check $label ($actual -ceq $expected) }

Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }

# AC-5: seven places: five listed, two counted. AC-12: where the button is.
Send-Keys "^{HOME}" 300; Click-Repair; Away
Full-Shot "m1-preview.png"
# AC-6: Esc, then a click outside: nothing changes.
Send-Keys "{ESC}" 400
Click-Repair; Click-Body; Away
Full-Shot "m2-closed-by-click-outside.png"
Send-Keys "^{HOME}" 300
Expect "003 AC-6 cancel and click outside change nothing" (Saved 1) $broken1
# AC-1, 2, 3: apply.
Click-Repair; Send-Keys "{ENTER}" 500; Away
Full-Shot "m3-applied.png"
Expect "003 AC-1,2,3 all seven places repaired, fine text untouched" (Saved 1) $fixed1
# AC-7: one undo.
Send-Keys "^z" 500
Expect "003 AC-7 one undo brings everything back" (Saved 1) $broken1
# AC-11, AC-4: repair again, then nothing is left to repair.
Send-Keys "^{HOME}" 300; Click-Repair; Send-Keys "{ENTER}" 500
# The button is gone once nothing is left (SPEC-058): Alt+R does the same as a press.
Send-Keys "^{HOME}" 300; Send-Keys "%r" 600; Away
Full-Shot "m4-nothing-left.png"
Expect "003 AC-11 a second press changes nothing" (Saved 1) $fixed1

# AC-8: only the selected line.
Send-Keys "^{TAB}" 600; Send-Keys "^{HOME}" 200; Send-Keys "{DOWN}" 200; Send-Keys "+{DOWN}" 300
Click-Repair -WithSelection; Away
Full-Shot "m5-selection-preview.png"
Send-Keys "{ENTER}" 500
Expect "003 AC-8 only the selected line repaired" (Saved 2) ((A '첫 줄') + $LF + "둘째 줄" + $LF + "끝")

# AC-9: only lost characters: a warning, nothing changes.
Send-Keys "^{TAB}" 600; Send-Keys "^{HOME}" 300; Click-Repair; Away
Full-Shot "m6-lost-only.png"
Expect "003 AC-9 lost characters left alone" (Saved 3) "깨진 $LOST$LOST 글"
# AC-9: a lost byte inside a broken run: the rest is repaired and the preview says so.
Send-Keys "^{TAB}" 600; Send-Keys "^{HOME}" 300; Click-Repair; Away
Full-Shot "m7-lost-and-repairable.png"
Send-Keys "{ENTER}" 500
$t = Saved 4
Check "003 AC-9 syllable with a lost byte kept, the rest repaired -> $t" ($t.StartsWith("안") -and $t.EndsWith("하 $LOST") -and $t.Contains("?"))

# AC-10: a locked tab.
Send-Keys "^{TAB}" 600; Send-Keys "%l" 500; Send-Keys "^{HOME}" 300; Click-Repair; Away
Full-Shot "m8-locked.png"
Send-Keys "%l" 500
Expect "003 AC-10 locked tab unchanged" (Saved 5) (A '잠금')

# AC-13: about 1 MB, broken text on every tenth line, paragraphs of five lines.
$big = (1..16000 | ForEach-Object {
    $s = if ($_ % 10 -eq 0) { "line $_ " + (A "깨진 줄 $_ 입니다") + " and plain words to fill the line" } else { "line $_ plain words here, long enough to make this about a megabyte" }
    if ($_ % 5 -eq 0) { "$s$LF" } else { $s } }) -join $LF
$clipboardBefore = [Windows.Forms.Clipboard]::GetText()
[Windows.Forms.Clipboard]::SetText($big); Start-Sleep -Milliseconds 300
Send-Keys "^a" 300; Send-Keys "^v" 1500; Send-Keys "^{HOME}" 500
Click-Repair; Away
Full-Shot "m9-big-preview.png"
Send-Keys "{ENTER}" 1000; Away
Full-Shot "m10-big-applied.png"
$t = Saved 5
"AC-13 document: $([math]::Round($big.Length / 1MB, 2)) MB"
Check "003 AC-13 big document: 1600 lines repaired, none left" ($t.Contains("line 16000 깨진 줄 16000 입니다 and plain") -and (-not $t.Contains([string][char]0xEC)))

Close-App; Hide-Backdrop
if ($clipboardBefore) { [Windows.Forms.Clipboard]::SetText($clipboardBefore) } else { [Windows.Forms.Clipboard]::Clear() }
