# Scenario (SPEC-008): Tab, Shift+Tab and Enter in markdown tables.
# Tables are seeded into the tabs, the keys are sent, and the result is read back from the
# saved tab text (Ctrl+S). (Ctrl+S also trims line ends: table lines end with a pipe.)
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")

$LF = [string][char]10
function Lines { $args -join $LF }
function Away { [void][W]::SetCursorPos(1300, 950); Start-Sleep -Milliseconds 300 }
function Saved($n) { Send-Keys "^s" 500; Tab $n }
function Expect($label, $actual, $expected) {
  $ok = $actual -ceq $expected
  Check $label $ok
  if (-not $ok) { "--- got ---"; $actual; "--- expected ---"; $expected }
}

$t1 = Lines "| 이름 | 설명 |" "|---|---|" "| EasyNote | 가벼운 메모장 |"
$t2 = Lines "|a|b|" "|-|-|" "|1|2|"
$t3 = Lines "|왼쪽|가운데|오른쪽|" "|:--|:-:|--:|" "|a|b|c|" "|한글 값|bbbbb|1,000원|"
Seed-Tab 1 $t1
Seed-Tab 2 $t2
Seed-Tab 3 $t3
Seed-Tab 4 ""
Seed-Tab 5 (Lines "plain" "- a")

Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }

# AC-1, AC-5: Tab after "이름" lines the table up and selects "설명".
Send-Keys "^{HOME}" 300; Send-Keys "{RIGHT}{RIGHT}{RIGHT}{RIGHT}" 300; Send-Keys "{TAB}" 500; Away
Full-Shot "t1-aligned-next-cell-selected.png"
# Typing replaces the selected cell. AC-2: Tab steps over the delimiter row.
Send-Keys "X" 300; Send-Keys "{TAB}" 400; Away
Full-Shot "t2-next-row-first-cell.png"
# AC-3: Tab in the last cell adds a row. AC-9, AC-10: Enter adds a row, Enter on it leaves.
Send-Keys "{TAB}" 300; Send-Keys "{TAB}" 400; Send-Keys "a" 200; Send-Keys "{TAB}" 300; Send-Keys "b" 200
Send-Keys "{ENTER}" 400; Away
Full-Shot "t3-row-added-by-enter.png"
Send-Keys "{ENTER}" 400; Send-Keys "end" 300
Expect "008 AC-1,2,3,9,10 Tab, new rows, leaving the table" (Saved 1) (Lines "| 이름     | X             |" "| -------- | ------------- |" "| EasyNote | 가벼운 메모장 |" "| a        | b             |" "end")

# AC-8: one undo. AC-4: Shift+Tab.
Send-Keys "^{TAB}" 600; Send-Keys "^{HOME}" 300; Send-Keys "{RIGHT}{RIGHT}" 300
Send-Keys "{TAB}" 400; Send-Keys "^z" 500
Expect "008 AC-8 one undo brings the unaligned table back" (Saved 2) $t2
Send-Keys "{TAB}" 400; Send-Keys "+{TAB}" 400; Send-Keys "Z" 300; Send-Keys "{TAB}{TAB}{TAB}" 400; Send-Keys "+{TAB}" 400; Send-Keys "Y" 300
Expect "008 AC-4 Shift+Tab goes back, also to the row above" (Saved 2) (Lines "| Z   | b   |" "| --- | --- |" "| Y   | 2   |")

# AC-13: a locked tab. AC-6: alignment marks.
Send-Keys "^{TAB}" 600; Send-Keys "%l" 500; Send-Keys "^{HOME}" 300; Send-Keys "{RIGHT}{RIGHT}" 300
Send-Keys "{TAB}" 400; Send-Keys "{ENTER}" 400; Send-Keys "%l" 500
Expect "008 AC-13 locked tab unchanged" (Saved 3) $t3
Send-Keys "{TAB}" 500; Away
Full-Shot "t4-alignment-marks.png"
Expect "008 AC-6 colons kept, text on that side" (Saved 3) (Lines "| 왼쪽    | 가운데 |  오른쪽 |" "| :------ | :----: | ------: |" "| a       |   b    |       c |" "| 한글 값 | bbbbb  | 1,000원 |")

# AC-11: starting a table by Enter, then filling it with Tab.
Send-Keys "^{TAB}" 600
Send-Keys "| h1 | h2 |" 400; Send-Keys "{ENTER}" 400; Send-Keys "v1" 200; Send-Keys "{TAB}" 300; Send-Keys "v2" 200; Send-Keys "{TAB}" 400; Away
Full-Shot "t5-table-started.png"
Expect "008 AC-11 Enter starts a table" (Saved 4) (Lines "| h1  | h2  |" "| --- | --- |" "| v1  | v2  |" "|     |     |")

# AC-12: outside tables Tab indents and Enter continues a list.
Send-Keys "^{TAB}" 600; Send-Keys "^{HOME}" 300; Send-Keys "{TAB}" 300; Send-Keys "^{END}" 300; Send-Keys "{ENTER}" 300; Send-Keys "x" 300
Expect "008 AC-12 Tab indents, Enter continues the list" (Saved 5) (Lines "    plain" "- a" "- x")

# AC-15: 1,000 rows, 한글 in every row; the last row is made longer and Tab is pressed there.
$big = (@("| 번호 | 이름 | 값 |", "|---|---|---|") + (1..1000 | ForEach-Object { "| $_ | 항목 $_ | value $_ |" })) -join $LF
$clipboardBefore = [Windows.Forms.Clipboard]::GetText()
[Windows.Forms.Clipboard]::SetText($big); Start-Sleep -Milliseconds 300
Send-Keys "^a" 300; Send-Keys "^v" 1500; Send-Keys "^{END}" 500
$watch = [Diagnostics.Stopwatch]::StartNew()
Send-Keys "{TAB}" 0
$tabMs = $watch.ElapsedMilliseconds
Start-Sleep -Milliseconds 600; Away
Full-Shot "t6-big-table.png"
$t = Saved 5
$rows = $t -split $LF
"AC-15 Tab sent and handled in $tabMs ms (SendWait returns when the app took the key)"
Check "008 AC-15 1,000 rows aligned and a row added" (($rows.Count -eq 1003) -and ($rows[2] -ceq "| 1    | 항목 1    | value 1    |") -and ($rows[1001] -ceq "| 1000 | 항목 1000 | value 1000 |") -and ($rows[1002] -ceq "|      |           |            |"))

Close-App; Hide-Backdrop
if ($clipboardBefore) { [Windows.Forms.Clipboard]::SetText($clipboardBefore) } else { [Windows.Forms.Clipboard]::Clear() }
