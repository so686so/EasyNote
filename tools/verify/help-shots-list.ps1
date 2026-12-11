# The pictures of docs/HELP-SHOTS.md chapter 2, one Shot block per "####" entry, in the same
# order. Dot-sourced by help-shots.ps1 (the helpers are there). Coordinates are CSS px of the
# client area (HELP-SHOTS.md 1.2); Line-Y k is the middle of text line k.

# Files the pictures show: a place without the user's name in it (the pictures are published).
$pub = "C:\Users\Public\Documents\EasyNote 예시"
function Reset-Files {
  if (Test-Path $pub) { Remove-Item $pub -Recurse -Force }
  New-Item -ItemType Directory -Force (Join-Path $pub "자료") | Out-Null
  [IO.File]::WriteAllText((Join-Path $pub "회의록.md"), (Lines "# 회의록" "- 안건 1" "- 안건 2"), $plain)
}
$minutes = Join-Path $pub "회의록.md"
# Answers an open file dialog with a path (it has the keyboard, not the main window).
function Dialog-Path($path) {
  Start-Sleep -Milliseconds 1500
  $box = [Dlg]::Fill($path); Start-Sleep -Milliseconds 400
  if ($box -ne "Edit") { "  the file name box did not have the keyboard ($box)" }
  [Windows.Forms.SendKeys]::SendWait("{END} {BS}"); Start-Sleep -Milliseconds 300
  [Windows.Forms.SendKeys]::SendWait("{ENTER}"); Start-Sleep -Milliseconds 1500
}
# SPEC-049: two more files, and a session whose recent links are the three files (newest
# first: the minutes, the to-do list, the ideas), so that Ctrl+O opens the picker of recent files.
$todo = Join-Path $pub "할 일.md"; $idea = Join-Path $pub "아이디어.md"
function Recent-Files {
  [IO.File]::WriteAllText($todo, (Lines "# 할 일" "- 견적서 보내기" "- 12/10 발표 준비"), $plain)
  [IO.File]::WriteAllText($idea, (Lines "# 아이디어" "- 탭 색으로 모드 구분" "- 최근 파일 미리보기"), $plain)
  @{ recentLinks = @($minutes, $todo, $idea) } | ConvertTo-Json -Compress
}
# Links the tab in view to the minutes file (Ctrl+O, the dialog, "링크해서 열기").
function Link-Minutes { Send-Keys "^o" 300; Dialog-Path $minutes; Send-Keys "{ENTER}" 900 }

# Long text A (HELP-SHOTS.md 2.3).
$longA = (1..60 | ForEach-Object {
  if ($_ -eq 1) { "# 프로젝트 메모" }
  elseif ($_ -eq 20) { "## 회의 기록" }
  elseif ($_ -eq 40) { "## 다음 할 일" }
  elseif ($_ -in 5, 12, 17) { "회의 준비 작업 $_" }
  elseif ($_ -lt 20) { "작업 $_" }
  elseif ($_ -in 25, 33) { "회의 결과 $_" }
  elseif ($_ -lt 40) { "기록 $_" }
  elseif ($_ -in 44, 58) { "회의 일정 $_" }
  else { "할 일 $_" }
}) -join $LF
$longLine = "이 줄은 아주 길어서 창의 폭을 넘어 오른쪽으로 계속 이어지는 문장입니다 끝까지 보려면 줄바꿈을 켭니다"

# ===== 2.1 텍스트 편집 =====

Shot "2.1" "line.newLine" {
  Fresh @{ 1 = (Lines "- 장보기" "- 운동" "- 독서") }; Cursor 2 4
  Begin "line.newLine" 0 31 360 113 8
  Hold 600; Key "^{ENTER}" "Ctrl+Enter" 500; Typ "- 물 2L"; Key "^+{ENTER}" "Ctrl+Shift+Enter" 500; Typ "- 산책"
  End-Shot
}
Shot "2.1" "line.move" {
  Fresh @{ 1 = (Lines "1. 기획" "2. 디자인" "3. 개발" "4. 검수" "5. 배포") }; Cursor 2 1
  Begin "line.move" 0 31 360 113 30
  Hold 600; Key "%{UP}" "Alt+↑" 400; Key "%{DOWN}" "Alt+↓" 400; Key "%{DOWN}" "Alt+↓" 600
  Cursor 2 1; Send-Keys "+{DOWN 2}+{END}" 200
  Hold 400; Key "%{DOWN}" "Alt+↓" 400; Key "%{UP}" "Alt+↑" 600
  End-Shot
}
Shot "2.1" "line.copy" {
  Fresh @{ 1 = (Lines "회의 안건" "예산 확인" "일정 조율") }; Cursor 1 1
  Begin "line.copy" 0 31 360 134 8
  Hold 600; Key "%+{DOWN}" "Alt+Shift+↓" 600
  Cursor 3 1; Send-Keys "+{DOWN}+{END}" 200
  Hold 400; Key "%+{UP}" "Alt+Shift+↑" 600
  End-Shot
}
Shot "2.1" "line.copyWhole" {
  Fresh @{ 1 = (Lines "오늘 할 일" "- 장보기" "- 운동") }; Cursor 1 3
  Begin "line.copyWhole" 0 31 360 113 8
  Hold 600; Key "^c" "Ctrl+C" 500; Key "{DOWN}" "↓" 300; Key "{DOWN}" "↓" 300; Key "^v" "Ctrl+V" 600
  End-Shot
}
Shot "2.1" "line.cutWhole" {
  Fresh @{ 1 = (Lines "- 장보기" "- 지난 일" "- 운동") }; Cursor 2 2
  Begin "line.cutWhole" 0 31 360 113 8
  Hold 600; Key "^x" "Ctrl+X" 500; Key "{DOWN}" "↓" 300; Key "^v" "Ctrl+V" 600
  End-Shot
}
Shot "2.1" "line.gutterSelect" {
  Fresh @{ 1 = (Lines "첫째 줄" "둘째 줄" "셋째 줄" "넷째 줄" "다섯째 줄") }; Cursor 1 1
  Begin "line.gutterSelect" 0 31 300 134 10 -Mouse
  Hold 400; Move-To 20 (Line-Y 2); Click-F; Wait 300
  Down; Start-Sleep -Milliseconds 100; Glide 20 (Line-Y 5) 4; Up; Wait 200
  End-Shot
}
Shot "2.1" "cursor.nextMatch" {
  Fresh @{ 1 = (Lines "초안 작성" "초안 검토" "최종 초안 확정" "초안 보관") }; Cursor 1 1; Select-Right 2
  Begin "cursor.nextMatch" 0 31 360 113 12
  Hold 600; Key "^d" "Ctrl+D" 400; Key "^d" "Ctrl+D" 400; Key "^d" "Ctrl+D" 400; Typ "기획안"
  End-Shot
}
Shot "2.1" "cursor.altClick" {
  Fresh @{ 1 = (Lines "- 사과" "- 배" "- 감") }; Cursor 1 5
  Begin "cursor.altClick" 0 31 360 92 10 -Mouse
  Hold 400; Hold-Key 0x12 0x38 "Alt"
  Move-To 330 (Line-Y 2); Click-F; Move-To 330 (Line-Y 3); Click-F
  Let-Go 0x12 0x38; Typ " 3개"
  End-Shot
}
Shot "2.1" "cursor.addVertical" {
  Fresh @{ 1 = (Lines "이름: 김하나" "name: Hana" "메모: 확인 필요") }; Cursor 1 4
  Begin "cursor.addVertical" 0 31 360 92 14
  Hold 600; Key "^%{DOWN}" "Ctrl+Alt+↓" 400; Key "^%{DOWN}" "Ctrl+Alt+↓" 400; Typ "★"; Key "{ESC}" "Esc" 400
  Send-Keys "^{HOME}{END}" 200
  Hold 400; Key "^%{DOWN}" "Ctrl+Alt+↓" 400; Key "^%{DOWN}" "Ctrl+Alt+↓" 400; Typ " ✔"
  End-Shot
}
Shot "2.1" "cursor.single" {
  Fresh @{ 1 = (Lines "- 하나" "- 둘둘" "- 셋셋") }; Cursor 1 3; Send-Keys "^%{DOWN}" 200; Send-Keys "^%{DOWN}" 200
  Begin "cursor.single" 0 31 360 92 6
  Hold 800; Key "{ESC}" "Esc" 600
  End-Shot
}
Shot "2.1" "input.suggest" {
  Fresh @{ 1 = (Lines "EasyNote Easy Earth" "" "") }; Cursor 3 1
  Begin "input.suggest" 0 31 360 92 15 -corner "bl"
  Hold 400; Typ "Ea"; Tap 0x11 0x1D "Ctrl" 500; Tap 0x11 0x1D "Ctrl" 500; Key "{TAB}" "Tab" 600
  Key "{ENTER}" "Enter" 300; Typ "Ea"; Key "{ESC}" "Esc" 600
  End-Shot
}
Shot "2.1" "input.surround" {
  Fresh @{ 1 = "마감은 금요일 오후 세 시" }; Cursor 1 5; Select-Right 3
  Begin "input.surround" 0 31 360 50 8
  Hold 400; Key "{(}" "(" 600
  Cursor 1 14; Select-Right 3
  Hold 400; Key "*" "*" 400; Key "*" "*" 600
  End-Shot
}
Shot "2.1" "paste.table" {
  Fresh @{ 1 = "" }; Clip ("이름`t수량`t가격`n사과`t3`t1200`n배`t2`t3000")
  Begin "paste.table" 0 31 360 113 10
  Hold 600; Key "^v" "Ctrl+V" 800; Key "^z" "Ctrl+Z" 800
  End-Shot
}
Shot "2.1" "paste.link" {
  Fresh @{ 1 = "저장소 주소는 여기" }; Cursor 1 1; Select-Right 3; Clip "https://example.com"
  Begin "paste.link" 0 31 360 50 8
  Hold 600; Key "^v" "Ctrl+V" 800; Key "^z" "Ctrl+Z" 800
  End-Shot
}
Shot "2.1" "text.repair" {
  # PowerShell reads „ as a quote mark, so the broken text is made here (UTF-8 bytes read as Windows-1252).
  $broken = [Text.Encoding]::GetEncoding(1252).GetString([Text.Encoding]::UTF8.GetBytes("안녕하세요"))
  # SPEC-058: the button is not there until the broken text is pasted.
  Fresh @{ 1 = (Lines "회의 제목: " "참석: 3명") } 440 240; Cursor 1 1; Send-Keys "{END}" 120; Clip $broken
  Begin "text.repair" 0 31 440 209 15
  Hold 600; Key "^v" "Ctrl+V" 900; Key "%r" "Alt+R" 900; Key "{ENTER}" "Enter" 500; Wait 400; Hold 800; Key "^z" "Ctrl+Z" 500; Wait 400; Hold 800
  End-Shot
}
Shot "2.1" "text.trailingSpace" {
  Fresh @{ 1 = (Lines "첫째 줄   " "둘째 줄 " "") }; Cursor 3 1
  Begin "text.trailingSpace" 0 31 360 71 6
  Hold 900; Key "^s" "Ctrl+S" 900
  End-Shot
}

# ===== 2.2 마크다운 작성 =====

function Format-Shot($id, $text, $col, $len, $keys, $label) {
  Fresh @{ 1 = $text }; Cursor 1 $col; Select-Right $len
  Begin $id 0 31 360 50 5
  Hold 600; Key $keys $label 700; Key $keys $label 700
  End-Shot
}
Shot "2.2" "md.bold" { Format-Shot "md.bold" "가장 중요한 일정" 4 2 "^b" "Ctrl+B" }
Shot "2.2" "md.italic" { Format-Shot "md.italic" "가장 중요한 일정" 4 2 "^i" "Ctrl+I" }
Shot "2.2" "md.code" { Format-Shot "md.code" "빌드는 npm run build 로 한다" 5 13 "^``" "Ctrl+``" }
Shot "2.2" "md.checkbox" {
  Fresh @{ 1 = (Lines "보고서 제출" "메일 회신") }; Cursor 1 1
  Begin "md.checkbox" 0 31 360 71 6
  Hold 600; Key "%c" "Alt+C" 600; Key "%c" "Alt+C" 600
  Cursor 1 1; Send-Keys "+{DOWN}+{END}" 200
  Hold 400; Key "%c" "Alt+C" 700
  End-Shot
}
Shot "2.2" "md.listContinue" {
  Fresh @{ 1 = "- 첫째" }; Send-Keys "^{END}" 150
  Begin "md.listContinue" 0 31 360 155 14
  Hold 600; Key "{ENTER}" "Enter" 400; Typ "둘째"; Key "{ENTER}" "Enter" 400
  Key "{TAB}" "Tab" 600; Typ "하위"; Key "+{TAB}" "Shift+Tab" 600
  Key "{ENTER}" "Enter" 400; Key "{ENTER}" "Enter" 600
  Typ "1. 하나"; Key "{ENTER}" "Enter" 400; Typ "둘"; Key "+{ENTER}" "Shift+Enter" 600
  End-Shot
}
Shot "2.2" "table.align" {
  Fresh @{ 1 = "" } 400 260
  Begin "table.align" 0 31 400 229 40
  Hold 400; Typ "|이름|설명|"; Key "{ENTER}" "Enter" 600
  Send-Keys "^a{DEL}" 300
  Hold 300; Typ "||||"; Key "{ENTER}" "Enter" 600
  Send-Keys "^a{DEL}" 300
  Hold 300; Key "^/" "Ctrl+/" 400; Typ "table 3 5"; Key "{ENTER}" "Enter" 600
  Send-Keys "^a{DEL}" 300
  Put "|이름|설명|"; Send-Keys "{ENTER}" 400
  Hold 300; Typ "사과"; Key "{TAB}" "Tab" 400; Typ "빨갛고 단 과일"; Key "+{TAB}" "Shift+Tab" 400; Key "{TAB}" "Tab" 400
  Key "{TAB}" "Tab" 600
  Send-Keys "^{HOME}{END}" 300
  Hold 300; Typ "| 값"; Key "{TAB}" "Tab" 600
  End-Shot
}
Shot "2.2" "table.enter" {
  Fresh @{ 1 = (Lines "| 이름 | 수량 |" "| ---- | ---- |" "| 사과 | 3    |") }; Cursor 3 3
  Begin "table.enter" 0 31 360 155 10
  Hold 600; Key "{ENTER}" "Enter" 600; Key "{ENTER}" "Enter" 700; Typ "표 끝"
  End-Shot
}
function Palette-Shot($id, $kb, [scriptblock]$steps) {
  Fresh @{ 1 = "" } 480 300
  Begin $id 0 31 480 269 $kb
  Hold 400; Key "^/" "Ctrl+/" 500
  & $steps
  End-Shot
}
Shot "2.2" "palette.table" { Palette-Shot "palette.table" 18 { Typ "table 4 3"; Key "{ENTER}" "Enter" 800 } }
Shot "2.2" "palette.link" { Palette-Shot "palette.link" 15 { Typ "link"; Key "{ENTER}" "Enter" 600; Typ "저장소"; Key "{TAB}" "Tab" 400; Typ "https://example.com" } }
Shot "2.2" "palette.image" { Palette-Shot "palette.image" 15 { Typ "image"; Key "{ENTER}" "Enter" 600; Typ "로고"; Key "{TAB}" "Tab" 400; Typ "images/logo.png" } }
Shot "2.2" "palette.now" { Palette-Shot "palette.now" 12 { Typ "now"; Hold 700; Key "{ENTER}" "Enter" 800 } }
Shot "2.2" "palette.calc" { Palette-Shot "palette.calc" 14 { Typ "(2+3)*4"; Key "{DOWN}" "↓" 500; Key "{ENTER}" "Enter" 800 } }
Shot "2.2" "palette.jamo" { Palette-Shot "palette.jamo" 12 { Typ "ㅅ뮤ㅣㄷ"; Hold 800 } }

$previewText = Lines "# 오늘" "- [ ] 보고서" "- [x] 메일" "**중요**: 3시 회의" ""
function Preview { [P]::Other([uint32]$script:p.Id, (Main)) }
function Wait-Preview([bool]$shown) {
  $sw = [Diagnostics.Stopwatch]::StartNew()
  while ($sw.ElapsedMilliseconds -lt 6000) { $h = Preview; if ((($h -ne [IntPtr]::Zero) -and [P]::IsWindowVisible($h)) -eq $shown) { break }; Start-Sleep -Milliseconds 100 }
  Start-Sleep -Milliseconds 400
}
Shot "2.2" "view.preview" {
  Fresh @{ 1 = $previewText } 480 320; Cursor 5 1
  Send-Keys "^'" 300; Wait-Preview $true
  $m = [P]::Frame((Main)); $v = [P]::Frame((Preview))
  $script:pv = $v
  [W]::Front((Main)); Send-Keys "^'" 300; Wait-Preview $false
  $x0 = [math]::Min($m.L, $v.L); $x1 = [math]::Max($m.R, $v.R); $y1 = [math]::Max($m.B, $v.B)
  Begin "view.preview" $x0 $m.T ($x1 - $x0) ($y1 - $m.T) 40 -Mouse -Screen
  Hold 400; $c = Client; Move-To ($c.W - 61) ($c.H - 83); Click-F; Wait-Preview $true; Hold 700
  [W]::Front((Main)); Start-Sleep -Milliseconds 300
  Typ "## 내일"
  # The box of "보고서" in the preview: the second block, under the heading.
  # Brought to the front first: the first click on an inactive preview only activates it.
  $u = Scale; $v = [P]::Frame((Preview)); [W]::Front((Preview)); Start-Sleep -Milliseconds 300
  [void][W]::SetCursorPos([int]($v.L + 37 * $u), [int]($v.T + 118 * $u)); Start-Sleep -Milliseconds 150; Frame 80
  Click-F 600
  [W]::Front((Main)); Start-Sleep -Milliseconds 300
  Key "^'" "Ctrl+'" 300; Wait-Preview $false; Hold 400
  End-Shot
}
Shot "2.2" "view.previewMove" {
  Fresh @{ 1 = $previewText } 480 320; Cursor 5 1
  Send-Keys "^'" 300; Wait-Preview $true
  $v = [P]::Frame((Preview)); $pw = $v.R - $v.L
  # Room on both sides: the preview moves to the other side.
  $r = New-Object W+RECT; [void][W]::GetWindowRect((Main), [ref]$r)
  [void][W2]::MoveWindow((Main), 40 + $pw, 20, $r.R - $r.L, $r.B - $r.T, $true); Start-Sleep -Milliseconds 900
  $m = [P]::Frame((Main)); $v = [P]::Frame((Preview))
  Begin "view.previewMove" ($m.L - $pw - 4) $m.T ($m.R - $m.L + 2 * $pw + 8) ([math]::Max($m.B, $v.B) - $m.T) 40 -Mouse -Screen
  Hold 600
  $u = Scale
  [void][W]::SetCursorPos([int]($v.R - 42 * $u), [int]($v.T + 16 * $u)); Start-Sleep -Milliseconds 150; Frame 80
  Click-F; Wait 700; Hold 700
  $v = [P]::Frame((Preview))
  [void][W]::SetCursorPos([int]($v.R - 67 * $u), [int]($v.T + 16 * $u)); Start-Sleep -Milliseconds 150; Frame 80
  Click-F; Wait 700; Hold 700
  $v = [P]::Frame((Preview))
  [void][W]::SetCursorPos([int]($v.R - 67 * $u), [int]($v.T + 16 * $u)); Start-Sleep -Milliseconds 150; Frame 80
  Click-F; Wait 700
  End-Shot
}
Shot "2.2" "view.syntaxMode" {
  Fresh @{ 1 = (Lines "# 제목" "**굵게**와 ``코드``" "[링크](https://example.com)" "> 인용" "") }; Cursor 5 1
  Begin "view.syntaxMode" 0 31 640 409 30 -Mouse
  Hold 600; $c = Client; Move-To ($c.W - 29) ($c.H - 83); Click-F 600; Click-F 600; Click-F 600
  Key "%'" "Alt+'" 600
  End-Shot
}
Shot "2.2" "view.colorCode" {
  Fresh @{ 1 = "강조색: " }; Send-Keys "^{END}" 150
  Begin "view.colorCode" 0 31 360 50 6
  Hold 400; Typ "#00ff00"; Typ ", #ff8c1a"
  End-Shot
}
Shot "2.2" "view.codeLanguages" {
  $fence = '```'
  Fresh @{ 1 = (Lines $fence 'def hello(name):' '    return "안녕 " + name  # 인사' $fence $fence '{"name": "EasyNote", "tabs": 5, "dark": true}' $fence "") }; Cursor 1 4
  Begin "view.codeLanguages" 0 31 480 176 15
  Hold 500; Typ "python"; Hold 600; Cursor 5 4; Typ "json"
  End-Shot
}
Shot "2.2" "view.customSyntax" {
  Fresh @{ 1 = (Lines "=====" "회의 메모" "-----" "@ 김 대리: 일정 확인" "-> 다음 주 발표 (자료 준비)" "[o] 초안 쓰기" "[x] 장소 예약 #4ec9b0" "1. 예산 42만 원") }; Cursor 8 1
  Begin "view.customSyntax" 0 31 480 176 15
  Hold 500; Key "%'" "Alt+'" 900
  End-Shot
}

# ===== 2.3 찾기와 이동 =====

Shot "2.3" "find.find" {
  Fresh @{ 1 = $longA } 480 340; Cursor 1 1
  Begin "find.find" 0 31 480 309 15
  Hold 400; Key "^f" "Ctrl+F" 500; Typ "회의"; Key "{ENTER}" "Enter" 500; Key "{ENTER}" "Enter" 500; Key "{ESC}" "Esc" 600
  End-Shot
}
Shot "2.3" "find.next" {
  Fresh @{ 1 = $longA } 480 340; Send-Keys "^f" 400; Put "회의"; Send-Keys "{ESC}" 300; Cursor 1 1
  Begin "find.next" 0 31 480 309 12
  Hold 400; Key "{F3}" "F3" 500; Key "{F3}" "F3" 500; Key "+{F3}" "Shift+F3" 600
  End-Shot
}
Shot "2.3" "find.emphasis" {
  # Line 1 is left empty: the find panel covers the top line of a narrow window.
  Fresh @{ 1 = (Lines "" "**마감**은 금요일" "*초안*은 수요일" "* 목록 기호" "**회의**는 월요일") } 480 220; Cursor 1 1
  Begin "find.emphasis" 0 31 480 189 14 -Mouse
  Hold 400; Key "^f" "Ctrl+F" 400; $c = Client; Move-To ($c.W - 123) 47; Click-F
  Key "{ENTER}" "Enter" 500; Key "{ENTER}" "Enter" 500; Typ "회"
  End-Shot
}
Shot "2.3" "find.allTabs" {
  Fresh @{ 1 = (Lines "회의 준비" "자료 정리"); 2 = (Lines "월요일 회의" "점심"); 3 = "회의록 작성" }; Cursor 1 1
  Begin "find.allTabs" 0 0 480 240 25 -Mouse
  Hold 400; Key "^+f" "Ctrl+Shift+F" 500; Typ "회의"; Move-To 100 226; Click-F; Wait 400; Hold 800
  End-Shot
}
Shot "2.3" "move.gotoLine" {
  Fresh @{ 1 = $longA } 480 260; Cursor 1 1
  Begin "move.gotoLine" 0 31 480 229 12
  Hold 400; Key "^g" "Ctrl+G" 500; Typ "40"; Key "{ENTER}" "Enter" 900
  End-Shot
}
Shot "2.3" "move.history" {
  Fresh @{ 1 = $longA; 2 = "다른 탭의 메모" } 480 260; Cursor 1 1
  Begin "move.history" 0 0 480 260 15
  Hold 400; Key "^g" "Ctrl+G" 300; Typ "40"; Key "{ENTER}" "Enter" 500; Key "^2" "Ctrl+2" 500
  Key "%{LEFT}" "Alt+←" 600; Key "%{LEFT}" "Alt+←" 600; Key "%{RIGHT}" "Alt+→" 600
  End-Shot
}
Shot "2.3" "move.pathClick" {
  Reset-Files
  # SPEC-021 3.1: a file path counts only inside quote marks or brackets (or a table cell).
  $q = [char]34
  Fresh @{ 1 = (Lines ($q + (Join-Path $pub "자료") + $q) ($q + (Join-Path $pub "없는폴더\a.txt.bak") + $q) "https://example.com" "") } 480 260; Cursor 4 1
  Begin "move.pathClick" 0 31 480 229 12 -Mouse
  # The radial bar (SPEC-044) opens when Ctrl goes down within 3 s of a mouse move (it stays
  # away over a recognized path, but the colour comes from the disk a moment later). So the
  # mouse rests 3.2 s (not in the picture) before each press, and each press is under 1 s.
  Hold 400; Move-To 200 (Line-Y 2) 300; Wait 3200
  Hold-Key 0x11 0x1D "Ctrl"; Wait 250; Hold 800
  Let-Go 0x11 0x1D; Move-To 200 (Line-Y 1) 300; Wait 3200
  Hold-Key 0x11 0x1D "Ctrl"; Wait 250; Hold 600; Click-F 300
  Let-Go 0x11 0x1D; Wait 300; Hold 1200
  Key "{ESC}" "Esc" 600
  End-Shot
}
Shot "2.3" "mark.mark" {
  Fresh @{ 1 = $longA }; Cursor 3 1
  Begin "mark.mark" 0 31 640 176 15 -Mouse
  Hold 400; Key "^h" "Ctrl+H" 600; Move-To 24 (Line-Y 6); Double-F 600
  Cursor 4 1; Send-Keys "+{DOWN}+{END}" 200
  Hold 400; Key "^h" "Ctrl+H" 600
  Cursor 3 1
  Hold 400; Key "^h" "Ctrl+H" 600
  End-Shot
}
Shot "2.3" "mark.pin" {
  # The whole editor is in the picture (about 9 lines); the cursor goes past line 20 first so
  # that line 20 ends at the top.
  Fresh @{ 1 = $longA } 480 260; Cursor 28 1; Cursor 20 1
  Begin "mark.pin" 0 31 480 229 18 -Mouse
  Hold 400; Key "^m" "Ctrl+M" 600; Move-To 200 150; Wheel-Down 3
  Move-To 150 42 300; Click-F; Wait 400; Hold 800
  End-Shot
}
Shot "2.3" "mark.pinJump" {
  Fresh @{ 1 = $longA } 480 260
  Cursor 1 1; Send-Keys "^m" 200; Cursor 20 1; Send-Keys "^m" 200; Cursor 40 1; Send-Keys "^m" 200; Cursor 1 1
  Begin "mark.pinJump" 0 31 480 229 14
  Hold 400; Key "^{PGDN}" "Ctrl+PgDn" 700; Key "^{PGDN}" "Ctrl+PgDn" 700; Key "^{PGUP}" "Ctrl+PgUp" 700
  End-Shot
}
Shot "2.3" "mark.clear" {
  Fresh @{ 1 = $longA }
  Cursor 2 1; Send-Keys "^h" 200; Cursor 4 1; Send-Keys "^h" 200; Cursor 6 1; Send-Keys "^h" 200; Cursor 1 1
  Begin "mark.clear" 0 31 640 300 20
  Hold 600; Key "^+p" "Ctrl+Shift+P" 500; Typ "clear highlights"; Key "{ENTER}" "Enter" 800
  End-Shot
}
$sections = Lines "첫째 구역" "내용 1" "내용 2" "---" "둘째 구역" "내용 3" "===" "셋째 구역"
Shot "2.3" "fold.section" {
  Fresh @{ 1 = $sections }; Cursor 2 1
  Begin "fold.section" 0 31 360 176 12 -Mouse
  Hold 400; Key "^+[" "Ctrl+Shift+[" 600; Key "^+]" "Ctrl+Shift+]" 600
  Move-To 42 (Line-Y 5) 300; Click-F 600; Click-F 600
  End-Shot
}
Shot "2.3" "fold.all" {
  Fresh @{ 1 = $sections }; Cursor 1 1
  Begin "fold.all" 0 31 640 300 20
  Hold 400; Key "^+p" "Ctrl+Shift+P" 400; Typ "fold all"; Key "{ENTER}" "Enter" 700
  Key "^+p" "Ctrl+Shift+P" 400; Typ "unfold all"; Key "{ENTER}" "Enter" 700
  End-Shot
}

# ===== 2.4 탭과 메모 보존 =====

# The five tabs share the bar left of its two buttons (split and always on top, 31 px each).
function Tab-X($n) { (640 - 62) / 5 * ($n - 0.5) }
Shot "2.4" "tab.switch" {
  Fresh @{ 1 = "장보기 목록"; 2 = "회의 메모"; 3 = "읽을 책" }; Cursor 1 3
  Begin "tab.switch" 0 0 360 92 12 -Mouse
  Hold 400; Key "^{TAB}" "Ctrl+Tab" 500; Key "^3" "Ctrl+3" 500
  Move-To 180 16 200; [W]::mouse_event(0x0800, 0, 0, 120, [UIntPtr]::Zero); Start-Sleep -Milliseconds 300; Hold 500
  Key "^1" "Ctrl+1" 600
  End-Shot
}
Shot "2.4" "tab.reorder" {
  Fresh @{ 1 = "하나"; 2 = "둘"; 3 = "셋" }
  Begin "tab.reorder" 0 0 360 40 10 -Mouse
  Hold 400; Move-To (Tab-X 1) 16 200; Down; Start-Sleep -Milliseconds 150; Glide (Tab-X 3) 16 6; Up; Wait 300
  End-Shot
}
Shot "2.4" "tab.rename" {
  Fresh @{ 1 = "회의 메모" }
  Begin "tab.rename" 0 0 360 40 8
  Hold 400; Key "{F2}" "F2" 500; Typ "월요일"; Key "{ENTER}" "Enter" 700
  End-Shot
}
Shot "2.4" "save.now" {
  Fresh @{ 1 = ((1..15 | ForEach-Object { "메모 $_" }) -join $LF) }; Send-Keys "^{END}" 150
  Begin "save.now" 0 300 360 140 8
  Hold 400; Key "{ENTER}" "Enter" 300; Typ "추가한 줄"; Key "^s" "Ctrl+S" 900
  End-Shot
}
Shot "2.4" "view.lineCount" {
  # SPEC-055: one line more turns a memo of 9,999 lines yellow, one line less turns it back.
  Fresh @{ 1 = ((1..9999 | ForEach-Object { "메모 $_" }) -join $LF) }; Send-Keys "^{END}" 300
  Begin "view.lineCount" 0 360 640 80 10
  Hold 600; Key "{ENTER}" "Enter" 900; Key "{BACKSPACE}" "Backspace" 900
  End-Shot
}
Shot "2.4" "tab.lock" {
  # The whole window: the warning toast (bottom left) and the lock button (bottom right) show.
  Fresh @{ 1 = "중요한 메모" } 480 220; Send-Keys "^{END}" 150
  Begin "tab.lock" 0 0 480 220 15
  Hold 400; Key "%l" "Alt+L" 600; Typ "가"; Wait 300; Hold 1200; Key "%l" "Alt+L" 800
  End-Shot
}

# 2.4.4 화면 분할 (SPEC-012). The whole window, 640 x 300: both halves must show.
$splitMemo = (@("회의 메모") + (1..8 | ForEach-Object { "메모 $_" })) -join $LF
$splitTodo = (@("할 일") + (1..8 | ForEach-Object { "할 일 $_" })) -join $LF
$splitBooks = (@("읽을 책") + (1..8 | ForEach-Object { "책 $_" })) -join $LF
function Split-Session($left, $right, $focus) { '{"version":1,"split":{"left":' + $left + ',"right":' + $right + ',"ratio":0.5,"focus":"' + $focus + '"}}' }
Shot "2.4" "split.toggle" {
  Fresh @{ 1 = ((1..30 | ForEach-Object { "메모 $_" }) -join $LF) } 640 300; Cursor 1 1
  Begin "split.toggle" 0 0 640 300 30 -Mouse
  Hold 500; Key "^\" "Ctrl+\" 900
  Typ "나란히 "; Hold 900
  Key "^{END}" "Ctrl+End" 900
  # The split button: left of the always-on-top pin.
  Move-To 593 15 200; Click-F 900
  End-Shot
}
Shot "2.4" "split.drag" {
  Fresh @{ 1 = $splitMemo; 2 = $splitTodo; 3 = $splitBooks } 640 300
  Begin "split.drag" 0 0 640 300 40 -Mouse
  Hold 500; Move-To (Tab-X 2) 16 200; Down; Start-Sleep -Milliseconds 150; Glide 480 170 4; Hold 800; Up; Wait 400; Hold 1000
  Move-To (Tab-X 3) 16 200; Down; Start-Sleep -Milliseconds 150; Glide 160 170 4; Hold 600; Up; Wait 400; Hold 1000
  End-Shot
}
Shot "2.4" "split.focus" {
  # Tab 1 a memo (blue) on the left, tab 2 linked to a file (green) on the right. The session
  # starts split with the keyboard on the right, so that the link goes to tab 2.
  Reset-Files
  Fresh @{ 1 = $splitMemo; 2 = "" } 640 300 (Split-Session 1 2 "right"); Link-Minutes
  Send-Keys "^%{LEFT}" 400; Send-Keys "^{END}" 200
  Begin "split.focus" 0 0 640 300 30
  Hold 600; Key "^%{RIGHT}" "Ctrl+Alt+→" 1000; Send-Keys "^{END}" 150; Typ " 오른쪽"; Hold 700
  Key "^%{LEFT}" "Ctrl+Alt+←" 1000; Typ " 왼쪽"; Hold 900
  End-Shot
}
Shot "2.4" "split.resize" {
  Fresh @{ 1 = $splitMemo; 2 = $splitTodo } 640 300 (Split-Session 1 2 "left")
  Begin "split.resize" 0 0 640 300 30 -Mouse
  # The line between the halves is in the middle of the window.
  Hold 500; Move-To 320 170 300; Down; Start-Sleep -Milliseconds 150; Glide 250 170 4; Up; Wait 300; Hold 800
  # A half is never narrower than 240: the line stops there, so the drag ends a little past it.
  Move-To 250 170 200; Double-F 900
  End-Shot
}

# ===== 2.5 파일 링크 =====

Shot "2.5" "link.open" {
  Reset-Files; $session = Recent-Files
  Fresh @{ 1 = "" } 640 330 $session
  Begin "link.open" 0 0 640 330 55
  Hold 400; Key "^o" "Ctrl+O" 900
  Key "{DOWN}" "↓" 700; Key "{DOWN}" "↓" 700; Key "{UP}" "↑" 500
  Key "{ENTER}" "Enter" 800; Key "{ENTER}" "Enter" 900
  End-Shot
}
Shot "2.5" "link.button" {
  Reset-Files; $session = Recent-Files
  Fresh @{ 1 = (Lines "메모 첫 줄" "") } 640 440 $session
  Cursor 2 1
  Begin "link.button" 0 0 640 440 95 -Mouse
  $c = Client; Glide ($c.W - 61) ($c.H - 51); Click-F 700
  Key "{ENTER}" "Enter" 800; Key "{DOWN}" "↓" 600; Key "{ENTER}" "Enter" 900
  Key "^z" "Ctrl+Z" 500
  Key "^l" "Ctrl+L" 800; Key "{RIGHT}" "→" 300; Key "{ENTER}" "Enter" 800
  Key "{ESC}" "Esc" 900
  End-Shot
}
Shot "2.5" "link.drop" {
  Reset-Files
  Fresh @{ 1 = "" }
  Begin "link.drop" 0 0 640 440 40 -Mouse
  Hold 400
  $list = Join-Path $files "drag-list.txt"; $ready = Join-Path $files "drag-ready.txt"
  [IO.File]::WriteAllLines($list, [string[]]@($minutes), $plain); Remove-Item $ready -ErrorAction SilentlyContinue
  $r = New-Object W+RECT; [void][W]::GetWindowRect((Main), [ref]$r); $at = @{ X = $r.R + 30; Y = $r.T + 60 }
  $source = Start-Process powershell -PassThru -WindowStyle Hidden -ArgumentList @("-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "`"$(Join-Path $PSScriptRoot 'drag-source.ps1')`"", "-X", $at.X, "-Y", $at.Y, "-List", "`"$list`"", "-Ready", "`"$ready`"")
  $sw = [Diagnostics.Stopwatch]::StartNew(); while (-not (Test-Path $ready) -and $sw.ElapsedMilliseconds -lt 8000) { Start-Sleep -Milliseconds 50 }
  Start-Sleep -Milliseconds 300
  [void][W]::SetCursorPos($at.X + 60, $at.Y + 40); [W]::mouse_event(0x0001, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 200
  Down; Start-Sleep -Milliseconds 200
  $to = Screen-Of 320 220; $from = @{ X = $at.X + 60; Y = $at.Y + 40 }
  for ($i = 1; $i -le 16; $i++) {
    [void][W]::SetCursorPos([int]($from.X + ($to.X - $from.X) * $i / 16), [int]($from.Y + ($to.Y - $from.Y) * $i / 16)); [W]::mouse_event(0x0001, 0, 0, 0, [UIntPtr]::Zero)
    Start-Sleep -Milliseconds 30
    if ($i -ge 10 -and $i % 2 -eq 0) { Frame 100 }
  }
  Start-Sleep -Milliseconds 500; Frame 700
  Up; Start-Sleep -Milliseconds 400
  Stop-Process -Id $source.Id -Force -ErrorAction SilentlyContinue
  Away; Wait 600; Hold 900
  Key "{ESC}" "Esc" 600
  End-Shot
}
Shot "2.5" "link.choice" {
  Reset-Files
  # The window is only 330 high, so that the whole choice box (centred) is in the picture.
  Fresh @{ 1 = ""; 2 = (Lines "메모 첫 줄" "") } 640 330
  Begin "link.choice" 0 0 640 330 30
  Send-Keys "^o" 300; Dialog-Path $minutes
  Hold 800; Key "{ENTER}" "Enter" 800
  Key "^2" "Ctrl+2" 500; Send-Keys "^{END}" 150
  Send-Keys "^o" 300; Dialog-Path $minutes
  Hold 600; Key "{RIGHT}" "→" 300; Key "{ENTER}" "Enter" 800
  End-Shot
}
Shot "2.5" "link.save" {
  Reset-Files
  Fresh @{ 1 = "" }; Link-Minutes; Send-Keys "^{END}" 200
  Begin "link.save" 0 0 360 120 10
  Hold 600; Typ " (완료)"; Key "^s" "Ctrl+S" 900
  End-Shot
}
Shot "2.5" "link.saveAs" {
  Reset-Files
  Fresh @{ 1 = "" }; Link-Minutes
  Begin "link.saveAs" 0 0 640 300 20
  Hold 400; Key "^+p" "Ctrl+Shift+P" 400; Typ "save as"; Send-Keys "{ENTER}" 300
  Dialog-Path (Join-Path $pub "회의록-사본.md")
  Wait 500; Hold 900
  End-Shot
}
Shot "2.5" "link.unlink" {
  Reset-Files
  Fresh @{ 1 = "" }; Link-Minutes
  Begin "link.unlink" 0 0 640 300 20
  Hold 400; Key "^+p" "Ctrl+Shift+P" 400; Typ "unlink file"; Key "{ENTER}" "Enter" 800; Key "^z" "Ctrl+Z" 900
  End-Shot
}
Shot "2.5" "link.mark" {
  Reset-Files
  Fresh @{ 1 = "메모 탭"; 2 = "" }; Send-Keys "^2" 400; Link-Minutes; Send-Keys "^1" 500
  Begin "link.mark" 0 0 640 440 30
  Hold 700; Key "^2" "Ctrl+2" 900; Key "^1" "Ctrl+1" 900; Key "^2" "Ctrl+2" 900
  End-Shot
}

# ===== 2.6 창과 화면 =====

Shot "2.6" "window.onTop" {
  Fresh @{ 1 = "메모" }
  Begin "window.onTop" 280 0 360 72 6 -Mouse
  Move-To 490 52; Move-To 570 34; Move-To 625 15 300; Click-F 1200; Click-F 600
  Away; Key "^p" "Ctrl+P" 900; Key "^p" "Ctrl+P" 900
  End-Shot
}
Shot "2.6" "window.globalKey" {
  Fresh @{ 1 = "메모" }
  $front = New-Object Windows.Forms.Form
  $front.FormBorderStyle = 'None'; $front.BackColor = [Drawing.Color]::FromArgb(43, 43, 48); $front.ShowInTaskbar = $false
  $front.StartPosition = 'Manual'; $front.SetBounds(0, 0, 1200, 750)
  $front.Show(); [Windows.Forms.Application]::DoEvents(); [W]::Front($front.Handle); Start-Sleep -Milliseconds 500
  Begin "window.globalKey" 0 0 1200 750 35 -Screen -half $true
  Hold 700
  foreach ($n in 1, 2) {
    [K]::keybd_event(0x5B, 0x5B, 1, [UIntPtr]::Zero); [K]::keybd_event(0x10, 0x2A, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 40
    [K]::keybd_event(0x4E, 0x31, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 40; [K]::keybd_event(0x4E, 0x31, 2, [UIntPtr]::Zero)
    [K]::keybd_event(0x10, 0x2A, 2, [UIntPtr]::Zero); [K]::keybd_event(0x5B, 0x5B, 3, [UIntPtr]::Zero)
    Start-Sleep -Milliseconds 700; $script:cap = "Win+Shift+N"; $script:capLeft = 600; [Windows.Forms.Application]::DoEvents(); Frame 900
  }
  End-Shot
  $front.Close()
}
Shot "2.6" "view.fontSize" {
  Fresh @{ 1 = (Lines "글자 크기 보기" "가나다 ABC 123") }; Cursor 1 1
  Begin "view.fontSize" 0 31 360 409 20
  Hold 600; Key "^=" "Ctrl++" 500; Key "^=" "Ctrl++" 700; Key "^-" "Ctrl+-" 500; Key "^0" "Ctrl+0" 800
  End-Shot
}
Shot "2.6" "view.wrap" {
  # The window is as wide as the picture, so that the wrapped line breaks inside it.
  Fresh @{ 1 = (Lines $longLine "짧은 줄") } 360 200; Cursor 1 1
  Begin "view.wrap" 0 31 360 113 8
  Hold 700; Key "%z" "Alt+Z" 900; Key "%z" "Alt+Z" 700
  End-Shot
}

# ===== 2.7 기능 찾기와 안내 =====

Shot "2.7" "palette.open" {
  Fresh @{ 1 = "메모" } 600 400
  Begin "palette.open" 110 31 380 260 15
  Hold 400; Key "^/" "Ctrl+/" 700; Typ "ta"; Key "{ESC}" "Esc" 600
  End-Shot
}
Shot "2.7" "palette.system" {
  Fresh @{ 1 = $longLine } 480 300
  Begin "palette.system" 0 31 480 269 20
  Hold 400; Key "^+p" "Ctrl+Shift+P" 800; Typ "word wrap"; Key "{ENTER}" "Enter" 800
  End-Shot
}
Shot "2.7" "palette.about" {
  Fresh @{ 1 = "메모" } 600 400
  Begin "palette.about" 0 0 600 400 30
  # The about box shows the repository address and the notes folder (the user's name is in
  # both): the two values are covered while it is open.
  # SPEC-063: F4, the patch notes from the window and back to it.
  Hold 400; Mask 178 176 244 74
  Key "{F4}" "F4" 1000; Unmask
  Key "{ENTER}" "Enter" 1000; Key "{TAB}" "Tab" 400; Key "{ENTER}" "Enter" 700; Key "{ENTER}" "Enter" 700
  Mask 178 176 244 74
  Key "{ESC}" "Esc" 900; Key "{F4}" "F4" 500; Unmask
  End-Shot
}
Shot "2.7" "palette.update" {
  # A stand-in for latest.json (SPEC-061 section 7): the version after the build's.
  $conf = [IO.File]::ReadAllText((Join-Path $PSScriptRoot "..\..\src-tauri\tauri.conf.json"))
  [void]($conf -match '"version"\s*:\s*"(\d+)\.(\d+)\.(\d+)"')
  $stand = Join-Path $ShotDir "update-shot.json"; $before = $env:EASYNOTE_UPDATE_FILE
  [IO.File]::WriteAllText($stand, "{`"version`":`"$($Matches[1]).$($Matches[2]).$([int]$Matches[3] + 1)`",`"notes`":`"### 쓰기\n- 표 안에서 Tab이 더 빨라졌습니다\n- 긴 문서를 더 빨리 엽니다`"}", $plain)
  $env:EASYNOTE_UPDATE_FILE = $stand
  Fresh @{ 1 = "메모" }
  $env:EASYNOTE_UPDATE_FILE = $before
  # The app looks five seconds after its window is up (Fresh took a good second of that):
  # the picture starts while the toast is still there.
  Wait 4000
  Begin "palette.update" 0 0 640 440 80 -Mouse
  Hold 1200; $c = Client; Move-To ($c.W - 170) ($c.H - 11) 300; Click-F 1500
  Key "+{TAB}" "Shift+Tab" 500; Key "{ENTER}" "Enter" 1200
  Move-To 320 200 100
  Key "^+p" "Ctrl+Shift+P" 400; Typ "check update"; Key "{ENTER}" "Enter" 1200; Key "{ESC}" "Esc" 600
  End-Shot
}
Shot "2.7" "help.open" {
  Fresh @{ 1 = "메모" }
  Begin "help.open" 0 0 640 440 35
  Hold 400; Key "{F1}" "F1" 900; Key "{DOWN}" "↓" 400; Key "{TAB}" "Tab" 400; Key "{ENTER}" "Enter" 900; Key "{F1}" "F1" 600
  End-Shot
}
# SPEC-025: the settings window. The first open reads the list of fonts; the 1 s hold covers it.
Shot "2.7" "settings.open" {
  Fresh @{ 1 = "메모" }
  Begin "settings.open" 0 0 640 440 100
  Hold 400; Key "{ESC}" "Esc" 1000; Key "{DOWN}" "↓" 600; Key "{TAB}" "Tab" 300; Key "{TAB}" "Tab" 300
  Key " " "Space" 800; Key "+{TAB}" "Shift+Tab" 300; Key "+{TAB}" "Shift+Tab" 300; Key "{DOWN}" "↓" 800
  # SPEC-037 3.4: 색상 shows a box for each of its pages; a box opens it, Backspace comes back.
  Key "{DOWN}" "↓" 900; Key "{TAB}" "Tab" 400; Key "{RIGHT}" "→" 400; Key "{ENTER}" "Enter" 900; Key "{BACKSPACE}" "Backspace" 800
  Key "^{ENTER}" "Ctrl+Enter" 700
  End-Shot
}
$tenLines = (1..10 | ForEach-Object { "메모 $_" }) -join $LF
Shot "2.7" "radial.ctrl" {
  Fresh @{ 1 = $tenLines }
  Begin "radial.ctrl" 140 81 360 280 20 -Mouse
  Move-To 320 221 300
  Hold-Key 0x11 0x1D "Ctrl"; Wait 300; Hold 700
  Glide 250 221 3
  Let-Go 0x11 0x1D; Wait 500; Hold 900
  End-Shot
}
Shot "2.7" "radial.alt" {
  Fresh @{ 1 = $tenLines }
  Begin "radial.alt" 140 81 360 280 20 -Mouse
  Move-To 320 221 300
  Hold-Key 0x12 0x38 "Alt"; Wait 300; Hold 700
  Glide 320 291 3
  Let-Go 0x12 0x38; Wait 500; Hold 900
  End-Shot
}
Shot "2.7" "guide.keyHints" {
  Fresh @{ 1 = "메모" }
  Begin "guide.keyHints" 0 0 640 440 35 -corner "tl" -Mouse
  Hold 400
  Hold-Key 0x11 0x1D "Ctrl"; Wait 400; Hold 1000; Let-Go 0x11 0x1D; Hold 400
  Hold-Key 0x12 0x38 "Alt"; Wait 400; Hold 1000; Let-Go 0x12 0x38; Hold 400
  [K]::Down(0x11, 0x1D); Hold-Key 0x12 0x38 "Ctrl+Alt"; Wait 400; Hold 1000; Let-Go 0x12 0x38; [K]::Up(0x11, 0x1D)
  # SPEC-054: resting on the 명령창 chip (top right of the text) explains it; a press runs it.
  Hold 400; Hold-Key 0x11 0x1D "Ctrl"; Wait 500; Move-To 606 43 200; Wait 600; Hold 1200
  Click-F 800; Let-Go 0x11 0x1D; Key "{ESC}" "Esc" 400
  End-Shot
}
Shot "2.7" "guide.buttonHelp" {
  Fresh @{ 1 = "메모" }
  Begin "guide.buttonHelp" 0 0 640 440 30 -Mouse
  Hold 400; $c = Client; Move-To ($c.W - 61) ($c.H - 51) 200; Wait 1100; Hold 1200
  Move-To 320 200 200; Wait 300; Hold 600
  End-Shot
}

if (Test-Path $pub) { Remove-Item $pub -Recurse -Force -ErrorAction SilentlyContinue }
