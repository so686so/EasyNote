# Scenario (SPEC-027): pasting a spreadsheet table and pasting a URL over selected text.
# The clipboard is filled, Ctrl+V is sent, and the result is read back from the saved tab
# text (Ctrl+S). The clipboard text of the user is put back at the end.
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")

$LF = [string][char]10; $TAB = [string][char]9; $CRLF = "`r`n"
function Lines { $args -join $LF }
function Away { [void][W]::SetCursorPos(1300, 950); Start-Sleep -Milliseconds 300 }
function Saved($n) { Send-Keys "^s" 500; Tab $n }
function Clip($t) { [Windows.Forms.Clipboard]::SetText($t); Start-Sleep -Milliseconds 300 }
function Expect($label, $actual, $expected) {
  $ok = $actual -ceq $expected
  Check $label $ok
  if (-not $ok) { "--- got ---"; $actual; "--- expected ---"; $expected }
}

# What a spreadsheet puts on the clipboard: tabs between cells, CR LF after every row.
$tsv = "이름${TAB}수량${TAB}비고${CRLF}사과${TAB}3${TAB}빨강${CRLF}바나나${TAB}12${CRLF}"
$table = Lines "| 이름   | 수량 | 비고 |" "| ------ | ---- | ---- |" "| 사과   | 3    | 빨강 |" "| 바나나 | 12   |      |"
$url = "https://github.com/example/repo"

Seed-Tab 1 ""
Seed-Tab 2 (Lines "위 글" "아래 글")
Seed-Tab 3 "EasyNote 저장소 보기"
Seed-Tab 4 (Lines '```' "" '```')
Seed-Tab 5 "잠긴 글"
$clipboardBefore = [Windows.Forms.Clipboard]::GetText()

Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }

# AC-1: a table into an empty tab; the cursor is on the line below (typed text lands there).
Clip $tsv
Send-Keys "^v" 600; Away
Full-Shot "p1-table-pasted.png"
Send-Keys "x" 300
Expect "027 AC-1 table pasted, cursor below it" (Saved 1) (Lines $table "x")
# AC-2: undo steps: typed letter, conversion (plain paste shows), paste.
Send-Keys "^z" 400; Send-Keys "^z" 500; Away
Full-Shot "p2-after-one-undo-plain-paste.png"
Expect "027 AC-2 one undo gives the text as pasted" (Saved 1) (Lines "이름${TAB}수량${TAB}비고" "사과${TAB}3${TAB}빨강" "바나나${TAB}12" "")
Send-Keys "^z" 500
Expect "027 AC-2 a second undo gives the empty tab" (Saved 1) ""
Send-Keys "^y" 400; Send-Keys "^y" 500
Expect "027 AC-2 redo twice gives the table again" (Saved 1) (Lines $table "")

# AC-3: at the end of a line with text, text below: empty lines around, and Tab moves in it
# (the typed Q replaces the selected "12"; the row is lined up again by the next Tab).
Send-Keys "^{TAB}" 600; Send-Keys "^{HOME}" 300; Send-Keys "{END}" 300; Send-Keys "^v" 600
Send-Keys "{UP}" 300; Send-Keys "{HOME}{RIGHT}{RIGHT}" 300; Send-Keys "{TAB}" 400; Send-Keys "Q" 300
Expect "027 AC-3 empty lines around the table; Tab moves between its cells" (Saved 2) (Lines "위 글" "" "| 이름   | 수량 | 비고 |" "| ------ | ---- | ---- |" "| 사과   | 3    | 빨강 |" "| 바나나 | Q   |      |" "" "아래 글")

# AC-6, AC-7: a URL over selected text.
Send-Keys "^{TAB}" 600; Clip $url
Send-Keys "^{HOME}" 300; Send-Keys "+{RIGHT}+{RIGHT}+{RIGHT}+{RIGHT}+{RIGHT}+{RIGHT}+{RIGHT}+{RIGHT}+{RIGHT}+{RIGHT}+{RIGHT}+{RIGHT}" 400
Send-Keys "^v" 600; Away
Full-Shot "p3-link.png"
Send-Keys "!" 300
Expect "027 AC-6 link made, cursor behind it" (Saved 3) "[EasyNote 저장소]($url)! 보기"
Send-Keys "^z" 400; Send-Keys "^z" 500
Expect "027 AC-7 one undo gives the URL in place of the text" (Saved 3) "$url 보기"
Send-Keys "^z" 500
Expect "027 AC-7 a second undo gives the text back" (Saved 3) "EasyNote 저장소 보기"
# AC-8: without a selection the URL is pasted as it is.
Send-Keys "^{END}" 300; Send-Keys "^v" 500
Expect "027 AC-8 no selection: plain paste" (Saved 3) "EasyNote 저장소 보기$url"

# AC-10: inside a code block the table text stays as it is.
Send-Keys "^{TAB}" 600; Clip $tsv
Send-Keys "^{HOME}" 300; Send-Keys "{DOWN}" 300; Send-Keys "^v" 600
Expect "027 AC-10 code block: pasted as it is" (Saved 4) (Lines '```' "이름${TAB}수량${TAB}비고" "사과${TAB}3${TAB}빨강" "바나나${TAB}12" "" '```')

# AC-11: a locked tab. AC-12: 1,000 rows.
Send-Keys "^{TAB}" 600; Send-Keys "%l" 500; Send-Keys "^v" 600; Send-Keys "%l" 500
Expect "027 AC-11 locked tab unchanged" (Saved 5) "잠긴 글"
$big = (@("번호${TAB}이름${TAB}값") + (1..1000 | ForEach-Object { "$_${TAB}항목 $_${TAB}value $_" })) -join $CRLF
Clip $big
Send-Keys "^a" 300
$watch = [Diagnostics.Stopwatch]::StartNew()
Send-Keys "^v" 0
$pasteMs = $watch.ElapsedMilliseconds
Start-Sleep -Milliseconds 800; Away
Full-Shot "p4-big-table.png"
$rows = (Saved 5) -split $LF
"AC-12 paste sent and handled in $pasteMs ms"
Check "027 AC-12 1,000 rows became a table" (($rows.Count -eq 1003) -and ($rows[0] -ceq "| 번호 | 이름      | 값         |") -and ($rows[1001] -ceq "| 1000 | 항목 1000 | value 1000 |") -and ($rows[1002] -ceq ""))

Close-App; Hide-Backdrop
if ($clipboardBefore) { [Windows.Forms.Clipboard]::SetText($clipboardBefore) } else { [Windows.Forms.Clipboard]::Clear() }
