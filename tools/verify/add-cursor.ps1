# Scenario (SPEC-047): Ctrl+Alt+Up / Down add a cursor on the line above / below.
# Results are read back from the saved tab text (Ctrl+S) and from screenshots.
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")
Add-Type @"
using System; using System.Runtime.InteropServices;
public class HK {
  [DllImport("user32.dll")] public static extern bool RegisterHotKey(IntPtr h, int id, uint mods, uint vk);
  [DllImport("user32.dll")] public static extern bool UnregisterHotKey(IntPtr h, int id);
}
"@

# Lines:  1-4 the column and a short line, 6-8 line ends, 10-13 한글 (two cells) and a tab, 14 the last.
$doc = @(
  "abcdefgh", "ab", "abcdefgh", "abcdefgh", "",
  "short", "a much longer line", "mid line", "",
  "메모장 메모", "abcdefghij", "`tab", "abcdefghij", "last"
) -join "`n"
Seed-Tab 1 $doc

function Away { [void][W]::SetCursorPos(1300, 950); Start-Sleep -Milliseconds 300 }
function Saved { Send-Keys "^s" 500; Tab 1 }
# Column 0 of line $n (Down keeps column 0 from the top).
function Go-Line($n) { Send-Keys "^{HOME}" 250; if ($n -gt 1) { Send-Keys "{DOWN $($n - 1)}" 300 } }
function Undo-One { Send-Keys "^z" 300; Send-Keys "{ESC}" 300 }
$LF = "`n"

# Some graphics drivers turn the screen with Ctrl+Alt+arrows: then the keys never reach the app.
$free = [HK]::RegisterHotKey([IntPtr]::Zero, 1, 3, 0x28)
if ($free) { [void][HK]::UnregisterHotKey([IntPtr]::Zero, 1) }
if (-not $free) { "NOT TRIED: Ctrl+Alt+Down is taken by another program on this PC"; exit 0 }

Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }

# AC-1, AC-2: column 6 of line 1, two presses down: the end of the short line, then column 6.
Go-Line 1; Send-Keys "{RIGHT 6}" 300
Send-Keys "^%{DOWN}" 300; Send-Keys "^%{DOWN}" 300; Away
Full-Shot "c1-three-cursors.png"
Send-Keys "X" 300
$t = Saved
Check "047 AC-1,2 down: column 6, end of the short line, column 6 again" ($t.StartsWith("abcdefXgh${LF}abX${LF}abcdefXgh${LF}abcdefgh$LF"))
Undo-One

# AC-1 up: column 3 of line 4, three presses up.
Go-Line 4; Send-Keys "{RIGHT 3}" 300
Send-Keys "^%{UP}" 300; Send-Keys "^%{UP}" 300; Send-Keys "^%{UP}" 300; Send-Keys "Y" 300
$t = Saved
Check "047 AC-1 up: four cursors, typed in all four" ($t.StartsWith("abcYdefgh${LF}abY${LF}abcYdefgh${LF}abcYdefgh$LF"))
Undo-One

# AC-3: from the end of a line, every new cursor goes to the end of its line.
Go-Line 6; Send-Keys "{END}" 300
Send-Keys "^%{DOWN}" 300; Send-Keys "^%{DOWN}" 300; Send-Keys "!" 300
$t = Saved
Check "047 AC-3 line ends follow the line ends" ($t.Contains("${LF}short!${LF}a much longer line!${LF}mid line!$LF"))
Undo-One

# AC-4: 한글 takes two cells (as in VS Code). After 메모 is cell 4.
Go-Line 10; Send-Keys "{RIGHT 2}" 300; Send-Keys "^%{DOWN}" 300; Away
Full-Shot "c2-hangul-down.png"
Send-Keys "Z" 300
$t = Saved
Check "047 AC-4 down from 한글: after 메모 is cell 4" ($t.Contains("${LF}메모Z장 메모${LF}abcdZefghij${LF}"))
Undo-One
# Cell 4 up onto 한글: after two syllables.
Go-Line 11; Send-Keys "{RIGHT 4}" 300; Send-Keys "^%{UP}" 300; Away
Full-Shot "c3-hangul-up.png"
Send-Keys "Z" 300
$t = Saved
Check "047 AC-4 up onto 한글: cell 4 is after 메모" ($t.Contains("${LF}메모Z장 메모${LF}abcdZefghij${LF}"))
Undo-One
# Cell 3 falls in the middle of 모: the place before it (as in VS Code).
Go-Line 11; Send-Keys "{RIGHT 3}" 300; Send-Keys "^%{UP}" 300; Send-Keys "Z" 300
$t = Saved
Check "047 AC-4 the middle of a 한글 syllable: before it" ($t.Contains("${LF}메Z모장 메모${LF}abcZdefghij${LF}"))
Undo-One
# After a tab and one letter is cell 5 (tab size 4).
Go-Line 12; Send-Keys "{RIGHT 2}" 300; Send-Keys "^%{DOWN}" 300; Send-Keys "T" 300
$t = Saved
Check "047 AC-4 a tab counts as its width" ($t.Contains("${LF}abcdeTfghij${LF}last"))
Undo-One

# AC-5: Esc goes back to the first cursor; nothing is added past the top or the bottom.
Go-Line 1; Send-Keys "{RIGHT 1}" 300; Send-Keys "^%{DOWN}" 300; Send-Keys "^%{DOWN}" 300
Send-Keys "{ESC}" 300; Send-Keys "E" 300
$t = Saved
Check "047 AC-5 Esc: one cursor, the first one" ($t.StartsWith("aEbcdefgh${LF}ab${LF}abcdefgh$LF"))
Send-Keys "^z" 300
Send-Keys "^{HOME}" 250; Send-Keys "^%{UP}" 300; Send-Keys "Q" 300
$t = Saved
Check "047 AC-5 at the top: no cursor added" ($t.StartsWith("Qabcdefgh$LF") -and ($t.Split("Q").Count -eq 2))
Send-Keys "^z" 300
Send-Keys "^{END}" 250; Send-Keys "^%{DOWN}" 300; Send-Keys "W" 300
$t = Saved
Check "047 AC-5 at the bottom: no cursor added" ($t.EndsWith("lastW") -and ($t.Split("W").Count -eq 2))
Send-Keys "^z" 300

Close-App; Hide-Backdrop
