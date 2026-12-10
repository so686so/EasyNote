# Scenario (SPEC-032): the sidebar that searches all tabs (Ctrl+Shift+F).
# Results are read back from the saved tab texts and session.json (Ctrl+S), and from screenshots.
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")
Add-Type @'
using System; using System.Runtime.InteropServices;
public static class K {
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  public static void Press(byte vk, byte scan) { keybd_event(vk, scan, 0, UIntPtr.Zero); System.Threading.Thread.Sleep(40); keybd_event(vk, scan, 2, UIntPtr.Zero); }
}
'@
$LF = [string][char]10
function Lines { $args -join $LF }

Seed-Tab 1 (Lines "alpha one" "find apple here" "  Apple and apple again" "한글 사과 줄" "last")
Seed-Tab 2 ((Lines "second tab") + $LF + ((1..60 | ForEach-Object { "filler $_" }) -join $LF) + $LF + "deep apple line")
Seed-Tab 3 (("x" * 60) + " apple tail")
# About 1 MB; "apple" on every hundredth line.
$big = (1..16000 | ForEach-Object { if ($_ % 100 -eq 0) { "line $_ with an apple in the middle of this long line of text here" } else { "line $_ plain words here and there to fill the line up to its end" } }) -join $LF
Seed-Tab 4 $big
"big document: $([math]::Round($big.Length / 1MB, 2)) MB"

# A point of the client area in CSS px from its top left corner.
function Point-At($x, $y) {
  $h = $script:p.MainWindowHandle
  $o = New-Object W+POINT; [void][W]::ClientToScreen($h, [ref]$o)
  $scale = [W]::GetDpiForWindow($h) / 96.0
  [void][W]::SetCursorPos([int]($o.X + $x * $scale), [int]($o.Y + $y * $scale)); Start-Sleep -Milliseconds 200
}
function Click-At($x, $y) { Point-At $x $y; [W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 60; [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 500 }
function Away { [void][W]::SetCursorPos(1300, 950); Start-Sleep -Milliseconds 300 }
function Saved($n) { Send-Keys "^s" 600; Tab $n }
function Active-Tab { Send-Keys "^s" 600; $j = [IO.File]::ReadAllText((Join-Path $dir "session.json")); if ($j -match '"activeTab"\s*:\s*(\d)') { [int]$Matches[1] } else { -1 } }
function Open-Search { Send-Keys "^+f" 600 }
# The list starts 104 px under the top of the window's content; heads and rows are 22 px high.
function Row-Y($index) { 104 + 22 * $index + 11 }
function App-Memory {
  $all = Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId
  $ids = New-Object Collections.Generic.List[uint32]; $ids.Add([uint32]$script:p.Id)
  for ($i = 0; $i -lt $ids.Count; $i++) { foreach ($c in $all) { if ($c.ParentProcessId -eq $ids[$i] -and -not $ids.Contains($c.ProcessId)) { $ids.Add($c.ProcessId) } } }
  $sum = 0
  foreach ($row in (Get-CimInstance Win32_PerfRawData_PerfProc_Process | Where-Object { $ids.Contains([uint32]$_.IDProcess) })) { $sum += $row.WorkingSetPrivate }
  "{0:N0} MB in {1} processes" -f ($sum / 1MB), $ids.Count
}

Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }
Start-Sleep -Milliseconds 1500
"memory, sidebar never opened: $(App-Memory)"
Full-Shot "s0-closed.png"

# AC-1, AC-2: the sidebar opens with the focus in its input; typing does not reach the text.
Open-Search; Send-Keys "apple" 900; Away
Full-Shot "s1-apple.png"
"memory, sidebar open after the first search: $(App-Memory)"
$t = Saved 1
Check "032 AC-1 typing went to the search input, not into the text" ($t -ceq (Lines "alpha one" "find apple here" "  Apple and apple again" "한글 사과 줄" "last"))

# AC-4: Enter in the input goes to the first result; the focus is in the text.
Send-Keys "{ENTER}" 500; Send-Keys "Q" 300
$t = Saved 1
Check "032 AC-4 Enter in the input: first result selected, focus in the text" ($t.Contains("find Q here"))
Full-Shot "s2-after-enter.png"
Send-Keys "^z" 400

# AC-3, AC-4: arrow keys to a result of another tab.
Open-Search; Send-Keys "{DOWN}" 200; Send-Keys "{DOWN}" 200; Send-Keys "{DOWN}" 200; Away
Full-Shot "s3-row-focused.png"
Send-Keys "{ENTER}" 700
$active = Active-Tab
Check "032 AC-3 result of tab 2 chosen with the keyboard: tab 2 is shown ($active)" ($active -eq 2)
Send-Keys "Q" 300
$t = Saved 2
Check "032 AC-3 the text found is selected there" ($t.Contains("deep Q line"))
Away; Full-Shot "s4-tab2.png"
Send-Keys "^z" 400
# AC-10: back to where the jump started.
Send-Keys "%{LEFT}" 600
$active = Active-Tab
Check "032 AC-10 Alt+Left goes back to tab 1 ($active)" ($active -eq 1)

# AC-3: a result pressed with the mouse (second row of tab 1: line 3).
Click-At 150 (Row-Y 2); Send-Keys "Q" 300
$t = Saved 1
Check "032 AC-3 row pressed: first match of line 3 selected, focus in the text" ($t.Contains("  Q and apple again") -and $t.Contains("find apple here"))
Send-Keys "^z" 400

# AC-3 from the mouse to another tab, AC-2 up (Up from the first row returns to the input).
Open-Search; Send-Keys "{DOWN}" 200; Send-Keys "{UP}" 200; Send-Keys "{END} here" 900; Away
Full-Shot "s5-apple-here.png"
Send-Keys "{ENTER}" 500; Send-Keys "Q" 300
$t = Saved 1
Check "032 AC-4 Up from the first row is the input again (query 'apple here')" ($t.Contains("find Q" + $LF))
Send-Keys "^z" 400

# AC-5: upper and lower case.
Open-Search; Send-Keys "Apple" 900
Click-At 264 68; Start-Sleep -Milliseconds 500; Away
Full-Shot "s6-case.png"
Send-Keys "{ENTER}" 500; Send-Keys "Q" 300
$t = Saved 1
Check "032 AC-5 Aa on: only 'Apple' is found" ($t.Contains("  Q and apple again") -and $t.Contains("find apple here"))
Send-Keys "^z" 400
Click-At 264 68

# AC-6: the list follows the text. (The focus is in the input after the press on Aa.)
Send-Keys "^a" 200; Send-Keys "apple" 900
Click-At 600 78; Send-Keys "^{END}" 200; Send-Keys " apple" 1000; Away
Full-Shot "s7-edited.png"
Open-Search; Send-Keys "{DOWN}" 200; Send-Keys "{DOWN}" 200; Send-Keys "{DOWN}" 200; Send-Keys "{ENTER}" 500; Send-Keys "Q" 300
$t = Saved 1
Check "032 AC-6 a line typed with the sidebar open is the third row of tab 1 now" ($t.Contains("last Q"))
Send-Keys "^z" 300; Send-Keys "^z" 300

# AC-7: closing. Ctrl+Shift+F with the focus in the input, Esc, and the button.
Open-Search; Open-Search; Send-Keys "W" 300; Away
$t = Saved 1
Check "032 AC-7 Ctrl+Shift+F in the input closes it; the focus is in the text" ($t.Contains("W"))
Full-Shot "s8-closed-again.png"
Send-Keys "^z" 300
Open-Search; Away; Full-Shot "s9-reopened.png"
Send-Keys "{ESC}" 500; Send-Keys "W" 300
$t = Saved 1
Check "032 AC-7 Esc closes it; the focus is in the text" ($t.Contains("W"))
Send-Keys "^z" 300
Open-Search; Click-At 266 44; Send-Keys "W" 300
$t = Saved 1
Check "032 AC-7 the close button closes it; the focus is in the text" ($t.Contains("W"))
Send-Keys "^z" 300

# AC-1: a selection inside one line becomes the text to look for.
Send-Keys "^{HOME}" 200; Send-Keys "+{END}" 300; Open-Search; Start-Sleep -Milliseconds 400; Away
Full-Shot "s10-selection.png"

# AC-8: nothing found; more than 500 lines.
Send-Keys "zzzz" 900; Away; Full-Shot "s11-none.png"
Send-Keys "^a" 200; Send-Keys "line" 1500; Away; Full-Shot "s12-many.png"
Point-At 150 400; 1..150 | ForEach-Object { [W]::mouse_event(0x0800, 0, 0, -120, [UIntPtr]::Zero); Start-Sleep -Milliseconds 15 }; Start-Sleep -Milliseconds 500; Away; Full-Shot "s12b-many-end.png"

# AC-9: a match far into a long line.
Send-Keys "^a" 200; Send-Keys "tail" 900; Away; Full-Shot "s13-long-line.png"

# AC-11: a locked tab is searched and shown; an unfinished syllable is searched.
Send-Keys "{ESC}" 400; Send-Keys "^2" 600; Send-Keys "%l" 500; Send-Keys "^1" 600
Open-Search; Send-Keys "deep" 900; Send-Keys "{ENTER}" 700
$active = Active-Tab
Check "032 AC-11 result in a locked tab: tab 2 is shown ($active)" ($active -eq 2)
Send-Keys "Q" 300
$t = Saved 2
Check "032 AC-11 the locked tab is not changed" ($t.Contains("deep apple line"))
Send-Keys "%l" 500; Send-Keys "^1" 600
Open-Search; [K]::Press(0x15, 0); Start-Sleep -Milliseconds 400
Send-Keys "tkrhk" 1000; Away; Full-Shot "s14-hangul-composing.png"
[K]::Press(0x15, 0); Start-Sleep -Milliseconds 400
Send-Keys "{ESC}" 400

# AC-12: typing a query with the 1 MB tab in the session.
Open-Search
$sw = [Diagnostics.Stopwatch]::StartNew(); Send-Keys "an apple in" 0; "AC-12 typing 11 keys into the search: $($sw.ElapsedMilliseconds) ms"
Start-Sleep -Milliseconds 1000; Away; Full-Shot "s15-big.png"
"memory, sidebar open with results: $(App-Memory)"
Send-Keys "{ESC}" 400
Start-Sleep -Milliseconds 3000
"memory, sidebar closed again: $(App-Memory)"

Close-App; Hide-Backdrop
