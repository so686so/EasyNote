# The pictures of README.md, one Shot block per file of docs/images. Dot-sourced by
# help-shots.ps1 (through readme-shots.ps1); the helpers are there. Coordinates are CSS px of
# the client area.

# The window as the user sees it (without the invisible resize borders), as a PNG.
function Still($name, [switch]$Pointer) {
  $m = [P]::Frame((Main)); $u = Scale
  $bmp = New-Object Drawing.Bitmap ($m.R - $m.L), ($m.B - $m.T)
  $g = [Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen($m.L, $m.T, 0, 0, $bmp.Size)
  if ($Pointer) {
    $c = [Windows.Forms.Cursor]::Position; $px = $c.X - $m.L; $py = $c.Y - $m.T
    $g.SmoothingMode = 'AntiAlias'
    $shape = @(@(0, 0), @(0, 16), @(4, 12), @(7, 18), @(9, 17), @(6, 11), @(11, 11)) | ForEach-Object { New-Object Drawing.PointF ([single]($px + $_[0] * $u)), ([single]($py + $_[1] * $u)) }
    $g.FillPolygon([Drawing.Brushes]::White, [Drawing.PointF[]]$shape)
    $g.DrawPolygon((New-Object Drawing.Pen ([Drawing.Color]::Black), ([single](1.2 * $u))), [Drawing.PointF[]]$shape)
  }
  $g.Dispose()
  $out = Join-Path $ShotDir $name; $bmp.Save($out)
  $line = "{0}: {1}x{2}, {3:N0} KB" -f $name, $bmp.Width, $bmp.Height, ((Get-Item $out).Length / 1KB)
  $bmp.Dispose(); $line; [void]$script:report.Add($line)
}
# Frames taken as time goes by (for something that moves by itself).
function Roll($ms) {
  $sw = [Diagnostics.Stopwatch]::StartNew(); $last = 0
  while ($sw.ElapsedMilliseconds -lt $ms) { Start-Sleep -Milliseconds 50; $now = $sw.ElapsedMilliseconds; Frame ($now - $last); $last = $now }
}
# A key pressed quickly: a short frame, the key tag stays half a second.
function Fast($keys, $label, $ms = 180) { Send-Keys $keys 90; $script:cap = $label; $script:capLeft = 500; Frame $ms }
# Text typed key by key, each key with its tag.
function Typ-Keys($text) { foreach ($ch in $text.ToCharArray()) { Type-Char $ch; $script:cap = ([string]$ch).ToUpper(); $script:capLeft = 400; Start-Sleep -Milliseconds 60; Frame 150 } }
# The black backdrop in front of every other window; the app comes in front of it when it starts.
# (Started from an editor, the backdrop came up behind it and the editor showed through the text.)
function Cover { [W]::Front($script:backdrop.Handle); [Windows.Forms.Application]::DoEvents(); Start-Sleep -Milliseconds 300 }
function Put-Mouse($x, $y) { $s = Screen-Of $x $y; [void][W]::SetCursorPos($s.X, $s.Y); Start-Sleep -Milliseconds 300 }

# The main screenshot: the text says what the app is; the ring of Ctrl in the empty part.
Shot "readme" "main" {
  Cover; Fresh @{ 1 = (Lines "# 필요한 기능만 집중해서. 사용은 간편하게." "" "- [x] 항상 맨 위로 고정 기능" "- [x] VS Code의 편집 기능을 그대로" "- [x] 모든 기능을 예시와 함께 설명하는 도움말 페이지" "" "| 가벼운   | 용량과 | 실행 시작 시간 |" "| -------- | ------ | -------------- |" "| 프로그램 | 2.8 MB | 1초 미만       |" "") } 760 560
  Send-Keys "^{END}" 300
  Put-Mouse 330 400
  [K]::Down(0x11, 0x1D); Start-Sleep -Milliseconds 1000
  Still "screenshot-main.png" -Pointer
  [K]::Up(0x11, 0x1D); Start-Sleep -Milliseconds 300
}

# The pin at the right end of the tab bar: on, and off again.
Shot "readme" "pin" {
  Cover; Fresh @{ 1 = "메모" } 640 440
  $c = Client; Put-Mouse ($c.W - 150) 52
  Begin "pin" ($c.W - 280) 0 280 72 10 -Mouse
  Hold 500; Glide ($c.W - 15) 15 4; Hold 300
  Click-F 1500; Click-F 1200
  End-Shot 600
}

Shot "readme" "edit-move" {
  Cover; Fresh @{ 1 = (Lines "회의록 정리" "메일 답장" "★ 옮기는 줄" "운동" "책 읽기") } 640 440; Cursor 3 1
  Begin "edit-move" 0 31 300 180 40
  Hold 500
  1..2 | ForEach-Object { Fast "%{UP}" "Alt+↑" }
  1..4 | ForEach-Object { Fast "%{DOWN}" "Alt+↓" }
  1..2 | ForEach-Object { Fast "%{UP}" "Alt+↑" }
  End-Shot 900
}
Shot "readme" "edit-ctrld" {
  Cover; Fresh @{ 1 = (Lines "price = 100" "tax = price / 10" "total = price + tax" "print(price)") } 640 440; Cursor 1 1
  Begin "edit-ctrld" 0 31 300 180 40
  Hold 500
  1..4 | ForEach-Object { Fast "^d" "Ctrl+D" 220 }
  Hold 300; Typ-Keys "cost"
  End-Shot 1200
}
Shot "readme" "edit-cut" {
  Cover; Fresh @{ 1 = (Lines "첫째 줄" "둘째 줄" "셋째 줄" "넷째 줄" "다섯째 줄") } 640 440; Cursor 1 1
  Begin "edit-cut" 0 31 300 180 40
  Hold 500
  1..3 | ForEach-Object { Fast "^x" "Ctrl+X" 220 }
  Hold 800
  1..5 | ForEach-Object { Fast "^v" "Ctrl+V" 180 }
  End-Shot 1200
}

# The help: F1 on an empty tab, 기능 찾기와 안내 > 명령창, the card 명령창 with its moving picture.
# The tree: rows of 26 px from y 110; the chosen branch alone shows its kids.
Shot "readme" "help" {
  Cover; Fresh @{ 1 = "" } 760 560
  Put-Mouse 600 430
  Begin "help" 0 0 760 560 900 -Mouse
  Hold 600; Key "{F1}" "F1" 1000
  Glide 127 370 6; Click-F 700
  Glide 140 292 4; Click-F 700
  Glide 479 158 6; Click-F 500
  Glide 150 480 3
  Roll 6500
  End-Shot 600
}

# The ring of Ctrl: to the end of a long memo, and back to its top.
Shot "readme" "radial" {
  Cover; Fresh @{ 1 = ((@("# 회의 메모") + (1..60 | ForEach-Object { "메모 $_" })) -join $LF) } 560 400; Cursor 1 1
  Put-Mouse 200 150
  Begin "radial" 0 0 560 400 300 -Mouse
  Hold 500; Move-To 280 220 300
  Hold-Key 0x11 0x1D "Ctrl 꾹 누르기"; Wait 350; Hold 900
  Glide 280 265 4; Wait 600; Hold 1300
  Let-Go 0x11 0x1D; Wait 500; Hold 1100
  Move-To 300 200 300
  Hold-Key 0x11 0x1D "Ctrl 꾹 누르기"; Wait 350; Hold 700
  Glide 300 155 4; Wait 600; Hold 1000
  Let-Go 0x11 0x1D; Wait 500; Hold 1000
  End-Shot
}

# What can be done, without the help: the tags while Ctrl is held, what a tag does when the
# mouse rests on it, and what a button does. The pointer is drawn as a laser dot.
Shot "readme" "hints" {
  Cover; Fresh @{ 1 = (Lines "# 오늘 할 일" "" "- [x] 회의록 정리" "- [ ] 메일 답장" "- [ ] 운동") } 640 440; Cursor 2 1
  Put-Mouse 330 300
  Begin "hints" 0 0 640 440 400 -Mouse; $script:laser = $true
  # The ring of Ctrl opens when Ctrl goes down within 3 s of a mouse move, and when the mouse
  # moves off the tags while Ctrl is held. So the mouse goes to where the first tag will be and
  # rests there (not in the picture), and from tag to tag it jumps (the laser draws the way).
  Hold 400; Glide 117 66 8; Hold 300; Wait 3200
  Hold-Key 0x11 0x1D "Ctrl 꾹 누르기"; Wait 800; Hold 1900
  Move-To 191 66 150; Wait 800; Hold 1700
  Move-To 613 42 150; Wait 800; Hold 1700
  Click-F 900
  Let-Go 0x11 0x1D; Hold 400; Key "{ESC}" "Esc" 500
  $c = Client; Glide ($c.W - 61) ($c.H - 51) 10; Wait 1200; Hold 1800
  Glide 330 300 6; Hold 500
  End-Shot
}

Shot "readme" "update" {
  $conf = [IO.File]::ReadAllText((Join-Path $PSScriptRoot "..\..\src-tauri\tauri.conf.json"))
  [void]($conf -match '"version"\s*:\s*"(\d+)\.(\d+)\.(\d+)"')
  $stand = Join-Path $ShotDir "update-shot.json"; $before = $env:EASYNOTE_UPDATE_FILE
  [IO.File]::WriteAllText($stand, "{`"version`":`"$($Matches[1]).$($Matches[2]).$([int]$Matches[3] + 1)`",`"notes`":`"### 쓰기\n- 표 안에서 Tab이 더 빨라졌습니다\n- 긴 문서를 더 빨리 엽니다`"}", $plain)
  $env:EASYNOTE_UPDATE_FILE = $stand
  Cover; Fresh @{ 1 = (Lines "# 오늘 할 일" "" "- [x] 회의록 정리" "- [ ] 메일 답장" "- [ ] 운동") } 640 440
  $env:EASYNOTE_UPDATE_FILE = $before
  # The app looks five seconds after its window is up: the toast and the button of the status bar.
  Start-Sleep -Milliseconds 5200
  $c = Client; Put-Mouse ($c.W - 170) ($c.H - 11); Down; Start-Sleep -Milliseconds 50; Up; Start-Sleep -Milliseconds 1500
  Put-Mouse 320 120
  Still "update.png"
  Send-Keys "{ESC}" 500
}
