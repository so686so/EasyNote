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

# --- The main picture: a strip over the window with the name of the app and the keys in use ---
# "EasyNote" in Pretendard Black as a picture. GDI+ cannot draw that font (an .otf with
# PostScript outlines), WPF can: drawn once there, pasted on every frame.
function Brand-Text($px) {
  Add-Type -AssemblyName PresentationCore, WindowsBase
  $fam = New-Object Windows.Media.FontFamily "Pretendard"
  $face = New-Object Windows.Media.Typeface $fam, ([Windows.FontStyles]::Normal), ([Windows.FontWeights]::Black), ([Windows.FontStretches]::Normal)
  $glyphs = $null; [void]$face.TryGetGlyphTypeface([ref]$glyphs)
  if (-not $glyphs -or "$($glyphs.FontUri)" -notmatch "(?i)pretendard") { throw "Pretendard Black is not installed" }
  $ft = New-Object Windows.Media.FormattedText "EasyNote", ([Globalization.CultureInfo]::InvariantCulture), ([Windows.FlowDirection]::LeftToRight), $face, $px, ([Windows.Media.Brushes]::White)
  $w = [int][math]::Ceiling($ft.WidthIncludingTrailingWhitespace) + 2; $h = [int][math]::Ceiling($ft.Height) + 2
  $v = New-Object Windows.Media.DrawingVisual; $dc = $v.RenderOpen(); $dc.DrawText($ft, (New-Object Windows.Point 1, 1)); $dc.Close()
  $bmp = New-Object Windows.Media.Imaging.RenderTargetBitmap $w, $h, 96, 96, ([Windows.Media.PixelFormats]::Pbgra32)
  $bmp.Render($v)
  $enc = New-Object Windows.Media.Imaging.PngBitmapEncoder; $enc.Frames.Add([Windows.Media.Imaging.BitmapFrame]::Create($bmp))
  $ms = New-Object IO.MemoryStream; $enc.Save($ms); $ms.Position = 0
  New-Object Drawing.Bitmap $ms
}
# The strip (called by Frame while $script:band is set): the icon and the name on the left,
# the keys held or just pressed on the right, in large boxes.
function Draw-Band($g, $r, $u, $bandPx, $label) {
  if (-not $script:brandText) {
    $script:brandText = Brand-Text (36 * $u)
    $script:brandIcon = [Drawing.Image]::FromFile((Join-Path $PSScriptRoot "..\..\src-tauri\icons\icon.png"))
  }
  # Over the window it lets a little of it through.
  $over = $null -ne $script:bandTop
  $top = if ($over) { [int]$script:bandTop } else { $r.H }
  $g.FillRectangle((New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb($(if ($over) { 205 } else { 255 }), 16, 16, 16))), 0, $top, $r.W, $bandPx)
  $edge = New-Object Drawing.Pen ([Drawing.Color]::FromArgb(70, 70, 70))
  $g.DrawLine($edge, 0, $top, $r.W, $top); if ($over) { $g.DrawLine($edge, 0, $top + $bandPx, $r.W, $top + $bandPx) }
  $g.InterpolationMode = 'HighQualityBicubic'
  $is = [int](44 * $u); $ix = [int](16 * $u)
  $g.DrawImage($script:brandIcon, $ix, $top + [int](($bandPx - $is) / 2), $is, $is)
  $t = $script:brandText
  $g.DrawImage($t, $ix + $is + [int](12 * $u), $top + [int](($bandPx - $t.Height) / 2), $t.Width, $t.Height)
  if (-not $label) { return }
  $parts = [regex]::Split($label, '\+(?!$)')
  $font = New-Object Drawing.Font "Malgun Gothic", ([single](24 * $u)), ([Drawing.FontStyle]::Bold), ([Drawing.GraphicsUnit]::Pixel)
  $pad = 22 * $u; $gap = 8 * $u; $bh = 44 * $u
  $widths = @($parts | ForEach-Object { $g.MeasureString($_, $font).Width + $pad })
  $total = ($widths | Measure-Object -Sum).Sum + $gap * ($parts.Count - 1)
  $cx = $r.W - 16 * $u - $total; $y = $top + ($bandPx - $bh) / 2
  for ($i = 0; $i -lt $parts.Count; $i++) {
    $mod = $parts[$i] -match '^(Ctrl|Shift|Alt|Win)'
    $color = if ($mod) { [Drawing.Color]::FromArgb(55, 148, 255) } else { [Drawing.Color]::White }
    $g.FillRectangle((New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb(51, 51, 51))), [single]$cx, [single]$y, [single]$widths[$i], [single]$bh)
    $g.DrawRectangle((New-Object Drawing.Pen ([Drawing.Color]::FromArgb(130, 130, 130)), ([single](1.5 * $u))), [single]$cx, [single]$y, [single]$widths[$i], [single]$bh)
    $sz = $g.MeasureString($parts[$i], $font)
    $g.DrawString($parts[$i], $font, (New-Object Drawing.SolidBrush $color), [single]($cx + ($widths[$i] - $sz.Width) / 2), [single]($y + ($bh - $sz.Height) / 2))
    $cx += $widths[$i] + $gap
  }
}
# A slow move: many small steps, a frame each.
function Drift($x, $y, $steps = 18) { Glide $x $y $steps }
# A click shown large: the mark grows and fades over three frames, then the picture rests.
function Click-Big($ms = 900) {
  Down; Start-Sleep -Milliseconds 60; Up; Start-Sleep -Milliseconds 200
  foreach ($p in @(@(12, 1.0), @(19, 0.75), @(26, 0.4))) { $script:pulse = $p; Frame 110 }
  Frame $ms
}

# The main picture, a moving one (2026-12-11, the user's plot): tab 1 alone; tab 2 dragged from
# the tab bar onto the right half; the mode button pressed through the modes, resting on Custom
# Syntax; a click on the empty part of the left half, and the ring of Ctrl there takes the split
# away (the half with the keyboard stays, SPEC-012 3.4).
Shot "readme" "main" {
  $one = Lines "# 필요한 기능만 집중해서. 사용은 간편하게" "" "- [x] 항상 맨 위로 고정 기능" "- [x] VS Code의 편집 기능을 그대로" "- [x] 모든 기능을 예시와 함께 설명하는 도움말 페이지" ""
  $two = Lines "| 가벼운   | 용량과 | 실행 시작 시간 |" "| -------- | ------ | -------------- |" "| EasyNote | 2.8Mb  | 1초 미만       |" "" "> Text [ Syntax ]" "@ Text < Syntax >" "! Text < Syntax >" ""
  # 920 wide: half of it holds the longest line of tab 1 without a wrap.
  Cover; Fresh @{ 1 = $one; 2 = $two } 920 560
  # Tab 2: the cursor off the table (its hint would lie over the table once the tab is shown).
  Send-Keys "^2" 400; Send-Keys "^{END}" 300; Send-Keys "^1" 400
  # The highlighted line (Ctrl+H), then the cursor to the empty last line.
  Cursor 4 1; Send-Keys "^h" 250; Send-Keys "^{END}" 300
  $c = Client; $tab2 = ($c.W - 62) / 5 * 1.5
  Put-Mouse 500 330
  $m = [P]::Frame((Main))
  Begin "screenshot-main" $m.L $m.T ($m.R - $m.L) ($m.B - $m.T) 4000 -Mouse -Screen
  # The strip: 64 px high, its bottom 112 px above the bottom of the window, so that it lies above
  # the toast (bottom left) and the buttons (bottom right). The ring of Ctrl is used above it.
  $script:band = 64; $script:bandTop = (Origin).Y - $m.T + ($c.H - 112 - 64) * (Scale)
  Hold 1600
  # Tab 2 onto the right half.
  Drift $tab2 16 16; Hold 500
  Down; Start-Sleep -Milliseconds 200; $script:pressed = $true; Hold 500
  Drift 690 300 22; Hold 1300
  Up; $script:pressed = $false; Wait 450; Hold 1800
  # The modes: Markdown at first, then Custom, None, Markdown, and Custom again.
  Drift ($c.W - 29) ($c.H - 83) 16; Hold 600
  Click-Big 1700; Click-Big 1700; Click-Big 1700; Click-Big 2200
  # The left half takes the keyboard; the ring of Ctrl, its slice on the right: the split goes.
  Drift 190 255 18; Hold 400; Click-Big 900
  # Ctrl without its key tag: the strip stays plain (2026-12-11, the user's choice).
  [K]::Down(0x11, 0x1D); Wait 500; Hold 1500
  Glide 236 255 10; Wait 500; Hold 1500
  [K]::Up(0x11, 0x1D); Wait 650; Hold 2500
  End-Shot 1200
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
