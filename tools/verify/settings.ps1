# Scenario (SPEC-025): the settings window behind Esc, > setting and > 설정.
# Whether it was open is read from the text (letters typed while it is up do not reach the
# tab); the values from session.json; the font and the background as pixels of the window.
# Start through run.ps1. Takes the mouse and the keyboard for about four minutes.
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")
$utf8 = New-Object Text.UTF8Encoding($false)

function Away { [void][W]::SetCursorPos(1300, 950); Start-Sleep -Milliseconds 300 }
function Saved($n) { Send-Keys "^s" 500; Tab $n }
function Expect($label, $actual, $expected) {
  $ok = $actual -ceq $expected
  Check $label $ok
  if (-not $ok) { "--- got ---"; $actual; "--- expected ---"; $expected }
}
function Main { $script:p.MainWindowHandle }
function Scale { [W]::GetDpiForWindow((Main)) / 96.0 }
function Origin { $o = New-Object W+POINT; [void][W]::ClientToScreen((Main), [ref]$o); $o }
function Client { $r = New-Object W+RECT; [void][W]::GetClientRect((Main), [ref]$r); $s = Scale; @{ W = $r.R / $s; H = $r.B / $s } }
function Click-At($x, $y) {
  $o = Origin; $s = Scale
  [void][W]::SetCursorPos([int]($o.X + $x * $s), [int]($o.Y + $y * $s)); Start-Sleep -Milliseconds 300
  [W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 60; [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 500
}
function Run-Command($name) { Send-Keys "^+p" 600; Send-Keys $name 500; Send-Keys "{ENTER}" 900 }
function Session { Start-Sleep -Milliseconds 1600; [IO.File]::ReadAllText((Join-Path $dir "session.json")) | ConvertFrom-Json }
function Tab-State($n) { (Session).tabs | Where-Object { $_.id -eq $n } }
function Grab($area, $name) {
  $o = Origin; $s = Scale
  $bmp = New-Object Drawing.Bitmap ([int]($area.W * $s)), ([int]($area.H * $s))
  $g = [Drawing.Graphics]::FromImage($bmp)
  $g.CopyFromScreen([int]($o.X + $area.X * $s), [int]($o.Y + $area.Y * $s), 0, 0, $bmp.Size); $g.Dispose()
  if ($name) { $bmp.Save((Join-Path $ShotDir $name)) }
  $rect = New-Object Drawing.Rectangle 0, 0, $bmp.Width, $bmp.Height
  $data = $bmp.LockBits($rect, [Drawing.Imaging.ImageLockMode]::ReadOnly, [Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $bytes = New-Object byte[] ($data.Stride * $data.Height)
  [Runtime.InteropServices.Marshal]::Copy($data.Scan0, $bytes, 0, $bytes.Length)
  $bmp.UnlockBits($data); $bmp.Dispose()
  , $bytes
}
function Same($a, $b) { [Linq.Enumerable]::SequenceEqual([byte[]]$a, [byte[]]$b) }
# A session with tabs 1 and 2 locked (AC-8) and the text of tab 1.
function Seed($text) {
  if (Test-Path $dir) { Remove-Item $dir -Recurse -Force }
  New-Item -ItemType Directory -Force $dir | Out-Null
  $tabs = @()
  foreach ($n in 1..5) {
    [IO.File]::WriteAllText((Join-Path $dir "tab-$n.md"), $(if ($n -eq 1) { $text } else { "" }), $utf8)
    $tabs += @{ id = $n; cursor = 0; scrollLine = 0; name = $null; protected = $false; marks = @(); pins = @(); folds = @(); link = $null }
  }
  $session = @{ version = 1; activeTab = 3; order = @(1, 2, 3, 4, 5); settings = @{}; tabs = $tabs }
  $session.tabs[0].protected = $true; $session.tabs[1].protected = $true
  [IO.File]::WriteAllText((Join-Path $dir "session.json"), ($session | ConvertTo-Json -Depth 6), $utf8)
}

$clip = [Windows.Forms.Clipboard]::GetText()
# Tab 3 is the one written in (tabs 1 and 2 start locked).
Seed "EasyNote`n"
[IO.File]::WriteAllText((Join-Path $dir "tab-3.md"), "EasyNote`n", $utf8)

Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }

# Where the settings window is (3.2: at most 760 x 500, 90% of a small text area, in the middle).
$size = Client
$hostTop = 31; $hostH = $size.H - 31 - 22
$pw = [Math]::Min(760, 0.9 * ($size.W - 24)); $ph = [Math]::Min(500, 0.9 * ($hostH - 24))
$pl = ($size.W - $pw) / 2; $pt = $hostTop + ($hostH - $ph) / 2
$closeX = $pl + $pw - 24; $headY = $pt + 22
$pane = @{ X = $pl + 180; Y = $pt + 50; W = $pw - 200; H = $ph - 100 }
$text = @{ X = 60; Y = $hostTop + 4; W = 300; H = 40 }
$blank = @{ X = 500; Y = $hostTop + 300; W = 200; H = 60 }
$lockX = $size.W - 29; $lockY = $size.H - 51
# 취소 and 확인 at the right of the bottom row (64 px wide, 8 px apart, 12 px from the edge).
$footY = $pt + $ph - 22; $okX = $pl + $pw - 44; $cancelX = $pl + $pw - 116
"client {0:N0}x{1:N0}, settings window at {2:N0},{3:N0} {4:N0}x{5:N0}" -f $size.W, $size.H, $pl, $pt, $pw, $ph

Send-Keys "^{END}" 300

# AC-1: Esc opens and Esc closes; a letter typed while it is up does not reach the text.
Away
Send-Keys "{ESC}" 900; Full-Shot "s1-open.png"
Send-Keys "z" 300; Send-Keys "{ESC}" 500; Send-Keys "a" 300
Expect "025 AC-1 Esc opens, Esc closes, the text has the focus again" (Saved 3) "EasyNote`na"
Run-Command "setting"; Send-Keys "z" 300; Click-At $closeX $headY; Send-Keys "b" 300
Expect "025 AC-1 > setting opens, the close button closes" (Saved 3) "EasyNote`nab"
[Windows.Forms.Clipboard]::SetText("설정")
Send-Keys "^+p" 600; Send-Keys "^v" 500; Send-Keys "{ENTER}" 900; Send-Keys "z" 300
Click-At 16 ($hostTop + 200); Send-Keys "c" 300
Expect "025 AC-1 > 설정 opens, a press outside closes" (Saved 3) "EasyNote`nabc"
Send-Keys "{ESC}" 900; Send-Keys "z" 300; Send-Keys "^{ENTER}" 500; Send-Keys "1" 200
Send-Keys "{ESC}" 900; Send-Keys "z" 300; Click-At $okX $footY; Send-Keys "2" 300
Send-Keys "{ESC}" 900; Send-Keys "z" 300; Click-At $cancelX $footY; Send-Keys "3" 300
Expect "025 AC-1 Ctrl+Enter, the 확인 button and the 취소 button close it" (Saved 3) "EasyNote`nabc123"
Send-Keys "{BS 3}" 300

# AC-2: whatever is up takes the Esc first; the settings window does not open on it.
Send-Keys "{ENTER}" 200; Send-Keys "Ea" 600; Send-Keys "{ESC}" 500; Send-Keys "d" 300
Expect "025 AC-2 a suggested word is turned down, no settings window" (Saved 3) "EasyNote`nabc`nEad"
Send-Keys "^f" 600; Send-Keys "{ESC}" 500; Send-Keys "e" 300
Expect "025 AC-2 the find box closes, no settings window" (Saved 3) "EasyNote`nabc`nEade"
Send-Keys "^l" 800; Send-Keys "{ESC}" 500; Send-Keys "f" 300
Expect "025 AC-2 the choice popup closes, no settings window" (Saved 3) "EasyNote`nabc`nEadef"
Send-Keys "^+f" 900; Click-At 700 ($hostTop + 300); Send-Keys "^{END}" 300
Send-Keys "{ESC}" 700; Send-Keys "g" 300
Expect "025 AC-2 the search sidebar closes on an Esc in the text, no settings window" (Saved 3) "EasyNote`nabc`nEadefg"
Send-Keys "^%{UP}" 300; Send-Keys "{ESC}" 500; Send-Keys "h" 300
Expect "025 AC-2 a second cursor is dropped first, no settings window" (Saved 3) "EasyNote`nabc`nEadefgh"
Send-Keys "{ESC}" 900; Send-Keys "z" 300; Send-Keys "{ESC}" 500; Send-Keys "i" 300
Expect "025 AC-2 with nothing up the next Esc opens it" (Saved 3) "EasyNote`nabc`nEadefghi"

# AC-3: ↓ changes the category; it opens again at the last one.
Send-Keys "{ESC}" 900; Away
$view = Grab $pane "c-view.png"
Send-Keys "{DOWN}" 500
$inputPane = Grab $pane "c-input.png"; Full-Shot "s2-input.png"
Check "025 AC-3 ↓ shows the items of 입력" (-not (Same $view $inputPane))
Send-Keys "{ESC}" 500; Send-Keys "{ESC}" 900; Away
Check "025 AC-3 opens again at 입력" (Same $inputPane (Grab $pane))

# AC-7: Tab to the 영어 switch, Space turns it off; Tab to the 한글 switch, Space turns it on; Ctrl+Enter.
Send-Keys "{TAB}" 300; Send-Keys " " 300; Send-Keys "{TAB}" 300; Send-Keys " " 500
Check "025 AC-7 nothing saved before 확인" ((Session).settings.wordSuggest.english -ne $false)
Send-Keys "^{ENTER}" 600; Full-Shot "s2b-saved-toast.png"
$s = Session
Check "025 AC-7 영어 off, 한글 on in the session after Ctrl+Enter" ($s.settings.wordSuggest.english -eq $false -and $s.settings.wordSuggest.hangul -eq $true)
Send-Keys "{ENTER}" 200; Send-Keys "Ea" 600; Send-Keys "{ESC}" 600; Send-Keys "j" 300
# Without the English suggestion the Esc is not taken by one, so it opens the window and the j
# does not arrive; close it again before saving (Ctrl+S is not heard while it is up).
Send-Keys "{ESC}" 500
Check "025 AC-7 no English suggestion any more (the Esc opened the window)" ((Saved 3) -ceq "EasyNote`nabc`nEadefghi`nEa")
Send-Keys "{ESC}" 900; Send-Keys "{TAB}" 300; Send-Keys " " 300; Send-Keys "{TAB}" 300; Send-Keys " " 300; Send-Keys "^{ENTER}" 600
$s = Session
Check "025 AC-7 영어 on, 한글 off again" ($s.settings.wordSuggest.english -eq $true -and $s.settings.wordSuggest.hangul -eq $false)

# AC-4: the font. ↑ to 보기, Tab to the list (it is read the first time: wait), ↓ picks the first
# installed font; Home goes back to 기본.
$t0 = Grab $text "c-font-default.png"
Send-Keys "{ESC}" 900; Send-Keys "{UP}" 1500
Send-Keys "{TAB}" 300; Send-Keys "{DOWN}" 800; Full-Shot "s3-font-first.png"; Send-Keys "^{ENTER}" 600
$first = (Session).settings.fontFamily
Check "025 AC-4 a font is chosen and saved ($first)" ($null -ne $first)
# Typing a name in the closed list goes to that font: Segoe UI is not fixed width.
Send-Keys "{ESC}" 900; Send-Keys "{TAB}" 300; Send-Keys "Segoe UI" 1200; Away
Full-Shot "s4-font-proportional.png"
Send-Keys "^{ENTER}" 600
Check "025 AC-4 Segoe UI is chosen" ((Session).settings.fontFamily -eq "Segoe UI")
Check "025 AC-4 the text is drawn in another font" (-not (Same $t0 (Grab $text "c-font-segoe.png")))
Send-Keys "{ESC}" 900; Send-Keys "{TAB}" 300; Send-Keys "{HOME}" 800; Send-Keys "^{ENTER}" 600
Check "025 AC-4 기본 again: no font saved" ($null -eq (Session).settings.fontFamily)
Check "025 AC-4 기본 again: the text as at first" (Same $t0 (Grab $text))

# AC-5: the size. Tab: list, −, +, 기본값. + makes 15; Ctrl+- outside makes 14 again.
Send-Keys "{ESC}" 900; Send-Keys "{TAB}" 200; Send-Keys "{TAB}" 200; Send-Keys "{TAB}" 200; Send-Keys "{ENTER}" 600; Send-Keys "^{ENTER}" 600
Check "025 AC-5 + in the window: 15px" ((Session).settings.fontSize -eq 15)
Send-Keys "^-" 600
Check "025 AC-5 Ctrl+- outside: 14px" ((Session).settings.fontSize -eq 14)
Send-Keys "{ESC}" 900; Full-Shot "s5-size-14.png"; Send-Keys "{ESC}" 500

# AC-6: the see-through background, over the black backdrop window: off makes the text area
# lighter (its own colour, not mixed with black).
$b0 = Grab $blank
Send-Keys "{ESC}" 900; for ($i = 0; $i -lt 5; $i++) { Send-Keys "{TAB}" 200 }; Send-Keys " " 500; Send-Keys "^{ENTER}" 600
Check "025 AC-6 glass off in the session" ((Session).settings.glass -eq $false)
Check "025 AC-6 the background changed" (-not (Same $b0 (Grab $blank "c-glass-off.png")))
Send-Keys "{ESC}" 900; for ($i = 0; $i -lt 5; $i++) { Send-Keys "{TAB}" 200 }; Send-Keys " " 500; Send-Keys "^{ENTER}" 600
Check "025 AC-6 glass on again: 90% as before" (Same $b0 (Grab $blank))

# AC-8: tab lock off. Tabs 1 and 2 were locked; they open up with one switch and 확인.
Send-Keys "{ESC}" 900; Send-Keys "{DOWN}" 400; Send-Keys "{DOWN}" 400
Send-Keys "{TAB}" 300; Send-Keys " " 400
Check "025 AC-8 nothing unlocked before 확인" ((Tab-State 1).protected -eq $true)
Send-Keys "^{ENTER}" 500; Full-Shot "s6-lock-off.png"
$s = Session
Check "025 AC-8 tab lock off in the session" ($s.settings.tabLock -eq $false)
Check "025 AC-8 tabs 1 and 2 are unlocked" ((@($s.tabs | Where-Object { $_.protected }).Count) -eq 0)
Send-Keys "%l" 600; Send-Keys "k" 300
Click-At $lockX $lockY; Away; Full-Shot "s7-lock-pressed.png"; Send-Keys "l" 300
Run-Command "lock tab"; Send-Keys "{ESC}" 500; Send-Keys "m" 300
Expect "025 AC-8 Alt+L, the button, > lock tab do not lock" (Saved 3) "EasyNote`nabc`nEadefghi`nEaklm"
Check "025 AC-8 tab 3 not locked" ((Tab-State 3).protected -eq $false)
Send-Keys "{ESC}" 900; Send-Keys "{TAB}" 300; Send-Keys " " 400; Send-Keys "^{ENTER}" 600
Send-Keys "%l" 600; Send-Keys "n" 300
Check "025 AC-8 on again: Alt+L locks" ((Tab-State 3).protected -eq $true)

# AC-11: everything changed, then Esc: the text, the session and the lock are as before.
# Tab 3 is locked now. $edge is text area right of the window (the window covers $blank).
$edge = @{ X = $pl + $pw + 10; Y = $hostTop + 200; W = 50; H = 80 }
$t1 = Grab $text; $e1 = Grab $edge; $s1 = Session
# Starts and ends at 보기.
# The window dims the text area while it is open: $script:open is the edge right after opening,
# before anything is changed.
function Change-All {
  Send-Keys "{ESC}" 900; Away; $script:open = Grab $edge; if (-not $script:open0) { $script:open0 = $script:open }
  Send-Keys "{TAB}" 300; Send-Keys "Segoe UI" 1200                        # font
  Send-Keys "{TAB}" 200; Send-Keys "{TAB}" 200; Send-Keys "{ENTER}" 400   # + : 15px
  Send-Keys "{TAB}" 200; Send-Keys "{TAB}" 200; Send-Keys " " 500         # glass off
  Send-Keys "{TAB}" 200; Send-Keys "{TAB}" 200; Send-Keys "{TAB}" 200     # 취소, 확인, back to 보기
  Send-Keys "{DOWN}" 300; Send-Keys "{TAB}" 300; Send-Keys " " 300        # 입력: 영어 off
  Send-Keys "+{TAB}" 300; Send-Keys "{DOWN}" 300; Send-Keys "{TAB}" 300; Send-Keys " " 300   # 탭: lock off
  Send-Keys "+{TAB}" 300; Send-Keys "{UP}" 300; Send-Keys "{UP}" 500      # back to 보기
}
# Start at 보기: the window was left at 탭.
Send-Keys "{ESC}" 900; Send-Keys "{UP}" 300; Send-Keys "{UP}" 300; Send-Keys "{ESC}" 500
Change-All; Away; Full-Shot "s9-preview.png"
Check "025 AC-11 the font shows before 확인" (-not (Same $t1 (Grab $text)))
Check "025 AC-11 the background shows before 확인" (-not (Same $script:open (Grab $edge)))
$s = Session
Check "025 AC-11 the session keeps the old values while previewing" ($null -eq $s.settings.fontFamily -and $s.settings.fontSize -eq 14 -and $s.settings.glass -eq $true -and $s.settings.tabLock -eq $true)
Send-Keys "{ESC}" 700; Away
Check "025 AC-11 Esc: the text as before" (Same $t1 (Grab $text "c-cancel-text.png"))
Check "025 AC-11 Esc: the background as before" (Same $e1 (Grab $edge))
$s = Session
Check "025 AC-11 Esc: the session as before" ($null -eq $s.settings.fontFamily -and $s.settings.fontSize -eq 14 -and $s.settings.glass -eq $true -and $s.settings.tabLock -eq $true -and $s.settings.wordSuggest.english -eq $true)
Check "025 AC-11 Esc: tab 3 still locked" (($s.tabs | Where-Object { $_.id -eq 3 }).protected -eq $true)
Change-All; Click-At $cancelX $footY; Away
Check "025 AC-11 the 취소 button: the text as before" (Same $t1 (Grab $text))
Check "025 AC-11 the 취소 button: tab 3 still locked" ((Tab-State 3).protected -eq $true)
Change-All; Click-At 16 ($hostTop + 200); Away
Check "025 AC-11 a press outside: the text as before" (Same $t1 (Grab $text))
Check "025 AC-11 a press outside: tab 3 still locked" ((Tab-State 3).protected -eq $true)
Send-Keys "{ESC}" 900; Away; Full-Shot "s10-reopened.png"
Check "025 AC-11 opened again: the old values (the background as before)" (Same $script:open0 (Grab $edge))
Send-Keys "{ESC}" 500
Send-Keys "%l" 600

# AC-9: 도움말 열기 closes the window and opens the help.
# 보기 → 입력 → 탭 → 색상 → 도움말 열기 (SPEC-037 3.4: the list has one 색상).
# SPEC-066 3.1: closing that help brings the settings window back, where it was left (색상).
# z goes to the help and the first o to the settings window that came back; neither arrives.
$win = @{ X = $pl; Y = $pt; W = $pw; H = $ph }
Send-Keys "{ESC}" 900; for ($i = 0; $i -lt 4; $i++) { Send-Keys "{DOWN}" 400 }; Send-Keys "{ENTER}" 900; Full-Shot "s8-help.png"
Send-Keys "z" 300; Send-Keys "{F1}" 900; Away
$back = Grab $win "s8-back.png"
Send-Keys "o" 300; Send-Keys "{ESC}" 600; Send-Keys "{ESC}" 900; Away
Check "066 AC-1 the help closed: the settings window is back, the same as opened at 색상" (Same $back (Grab $win "s8-opened.png"))
Send-Keys "{ESC}" 600; Send-Keys "o" 300
Expect "025 AC-9 the help came up instead (z and the o in the window that came back did not arrive)" (Saved 3) "EasyNote`nabc`nEadefghi`nEaklmo"
# SPEC-066 AC-2: a help opened by F1 closes to the text.
Send-Keys "{F1}" 900; Send-Keys "{F1}" 700; Send-Keys "p" 300
Expect "066 AC-2 a help opened by F1 closes to the text" (Saved 3) "EasyNote`nabc`nEadefghi`nEaklmop"
# From the help of the settings window (색상 → ↓ 도움말 열기), F4 goes on to 정보; closing that
# does not bring the settings window.
Send-Keys "{ESC}" 900; Send-Keys "{DOWN}" 400; Send-Keys "{ENTER}" 900; Send-Keys "{F4}" 900; Full-Shot "s8-about.png"
Send-Keys "{ESC}" 700; Send-Keys "q" 300
Expect "066 AC-2 F4 from that help: 정보, and no settings window after it" (Saved 3) "EasyNote`nabc`nEadefghi`nEaklmopq"

# AC-4, AC-10: closed and opened again, the values stay (Segoe UI chosen once more first).
# AC-9 left the window at 색상 (↓ goes through the categories; 도움말 열기 is no category): ↑ ×3 back to 보기 first.
Send-Keys "{ESC}" 900; for ($i = 0; $i -lt 3; $i++) { Send-Keys "{UP}" 300 }; Start-Sleep -Milliseconds 200; Send-Keys "{TAB}" 300; Send-Keys "Segoe UI" 1200; Send-Keys "^{ENTER}" 600
Check "025 AC-4 Segoe UI saved before the restart" ((Session).settings.fontFamily -eq "Segoe UI")
$seg = Grab $text
Check "025 AC-4 the text is not in the default font before the restart" (-not (Same $t0 $seg))
Close-App; Start-Sleep -Milliseconds 800
$ms = Start-App; "restart: $ms ms"; Park 1000 720
Check "025 AC-4 after a restart the font is Segoe UI" (Same $seg (Grab $text "c-font-restart.png"))
Check "025 AC-4 after a restart the saved font is kept" ((Session).settings.fontFamily -eq "Segoe UI")

Close-App; Hide-Backdrop
if ($clip) { [Windows.Forms.Clipboard]::SetText($clip) } else { [Windows.Forms.Clipboard]::Clear() }
