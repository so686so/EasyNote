# Scenario (SPEC-001): the preview window (Ctrl+'). Window placement is read from the OS,
# editor results from the saved files (Ctrl+S); drawing and scroll sync are captured.
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")
Add-Type @'
using System; using System.Text; using System.Runtime.InteropServices;
public static class K {
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  public static void Press(byte vk, byte scan) { keybd_event(vk, scan, 0, UIntPtr.Zero); System.Threading.Thread.Sleep(40); keybd_event(vk, scan, 2, UIntPtr.Zero); }
}
public static class P {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc cb, IntPtr l);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr h, uint cmd);
  [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr h, int index);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out RECT r, int size);
  // The other top-level window of the app whose title starts with "EasyNote".
  public static IntPtr Other(uint pid, IntPtr main) {
    IntPtr found = IntPtr.Zero;
    EnumWindows((h, l) => {
      uint p; GetWindowThreadProcessId(h, out p);
      if (p != pid || h == main) return true;
      var s = new StringBuilder(200); GetWindowText(h, s, 200);
      if (s.ToString().StartsWith("EasyNote ")) { found = h; return false; }
      return true;
    }, IntPtr.Zero);
    return found;
  }
  // The frame the user sees (without the invisible resize borders).
  public static RECT Frame(IntPtr h) { RECT r; DwmGetWindowAttribute(h, 9, out r, 16); return r; }
}
'@

$LF = [string][char]10
$FENCE = ([string][char]96) * 3
function Lines { $args -join $LF }
function Away { [void][W]::SetCursorPos(1880, 1000); Start-Sleep -Milliseconds 300 }
function Saved($n) { Send-Keys "^s" 600; Tab $n }
function Session { Send-Keys "^s" 600; [IO.File]::ReadAllText((Join-Path $dir "session.json")) }
function Expect($label, $actual, $expected) {
  $ok = $actual -ceq $expected
  Check $label $ok
  if (-not $ok) { "--- got ---"; $actual; "--- expected ---"; $expected }
}
# Ctrl + a key, pressed like a real keyboard does (with scan codes).
function Ctrl-Key([byte]$vk, [byte]$scan) { [K]::keybd_event(0x11, 0x1D, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 40; [K]::Press($vk, $scan); [K]::keybd_event(0x11, 0x1D, 2, [UIntPtr]::Zero); Start-Sleep -Milliseconds 300 }
function Toggle-Hangul { [K]::Press(0x15, 0); Start-Sleep -Milliseconds 400 }
function Main { $script:p.MainWindowHandle }
function Preview { [P]::Other([uint32]$script:p.Id, (Main)) }
function Preview-Shown { $h = Preview; ($h -ne [IntPtr]::Zero) -and [P]::IsWindowVisible($h) }
function Wait-Preview([bool]$shown, $ms = 6000) {
  $sw = [Diagnostics.Stopwatch]::StartNew()
  while ($sw.ElapsedMilliseconds -lt $ms) { if ((Preview-Shown) -eq $shown) { break }; Start-Sleep -Milliseconds 20 }
  $t = $sw.ElapsedMilliseconds; Start-Sleep -Milliseconds 500; $t
}
function Scale { [W]::GetDpiForWindow((Main)) / 96.0 }
function Place-Raw($x, $y, $w, $h) { [void][W2]::MoveWindow((Main), $x, $y, $w, $h, $true); Start-Sleep -Milliseconds 700 }
# In CSS px of the first monitor, so the same layout fits at 100 % and at 125 % scale (a
# 1920 px wide screen is only 1536 CSS px wide at 125 %).
$script:unit = 1.0
function Place($x, $y, $w, $h) { $u = $script:unit; Place-Raw ([int]($x * $u)) ([int]($y * $u)) ([int]($w * $u)) ([int]($h * $u)) }
function Rect-Text($r) { "{0},{1} {2}x{3}" -f $r.L, $r.T, ($r.R - $r.L), ($r.B - $r.T) }
# Which side the preview is on, and whether it sits flush against the main window.
function Side {
  $m = [P]::Frame((Main)); $v = [P]::Frame((Preview))
  $same = ($v.T -eq $m.T) -and ($v.B -eq $m.B)
  if ($v.R -eq $m.L -and $same) { "left" } elseif ($v.L -eq $m.R -and $same) { "right" } else { "other main=$(Rect-Text $m) preview=$(Rect-Text $v)" }
}
function Both-Shot($name) {
  $m = [P]::Frame((Main)); $v = [P]::Frame((Preview))
  $l = [math]::Min($m.L, $v.L); $t = [math]::Min($m.T, $v.T); $r = [math]::Max($m.R, $v.R); $b = [math]::Max($m.B, $v.B)
  $bmp = New-Object Drawing.Bitmap ($r - $l), ($b - $t)
  $g = [Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen($l, $t, 0, 0, $bmp.Size)
  $bmp.Save((Join-Path $ShotDir $name))
}
# A point of the preview window, in CSS px from its top left corner.
function Preview-Point($x, $y) {
  $v = [P]::Frame((Preview)); $s = Scale
  [void][W]::SetCursorPos([int]($v.L + $x * $s), [int]($v.T + $y * $s)); Start-Sleep -Milliseconds 300
}
function Click { [W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 60; [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 500 }
function Click-Button {
  $h = Main
  $c = New-Object W+RECT; [void][W]::GetClientRect($h, [ref]$c)
  $o = New-Object W+POINT; [void][W]::ClientToScreen($h, [ref]$o)
  $s = Scale
  # Top left of the block of four buttons (SPEC-038, SPEC-043).
  [void][W]::SetCursorPos([int]($o.X + $c.R - 61 * $s), [int]($o.Y + $c.B - 83 * $s)); Start-Sleep -Milliseconds 300
  Click
}
# Private working set of the app and the WebView2 processes under it, in MB.
function App-Memory {
  $all = Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId
  $ids = New-Object Collections.Generic.List[uint32]; $ids.Add([uint32]$script:p.Id)
  for ($i = 0; $i -lt $ids.Count; $i++) { foreach ($c in $all) { if ($c.ParentProcessId -eq $ids[$i] -and -not $ids.Contains($c.ProcessId)) { $ids.Add($c.ProcessId) } } }
  $sum = 0
  foreach ($row in (Get-CimInstance Win32_PerfRawData_PerfProc_Process | Where-Object { $ids.Contains([uint32]$_.IDProcess) })) { $sum += $row.WorkingSetPrivate }
  "{0:N0} MB in {1} processes" -f ($sum / 1MB), $ids.Count
}
# Closes the app and tells how long it took. A close that hangs is captured before it is ended.
function Timed-Close($tag) {
  $sw = [Diagnostics.Stopwatch]::StartNew()
  [void]$script:p.CloseMainWindow()
  if (-not $script:p.WaitForExit(3000)) {
    $bmp = New-Object Drawing.Bitmap 1920, 1080
    $g = [Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen(0, 0, 0, 0, $bmp.Size)
    $bmp.Save((Join-Path $ShotDir "hang-$tag.png"))
    "  close hangs ($tag): main visible=$([W]::IsWindowVisible((Main))) preview shown=$(Preview-Shown)"
    if (-not $script:p.WaitForExit(4000)) { Get-Process easynote -ErrorAction SilentlyContinue | Stop-Process -Force; "  ended by force" }
  }
  $ms = $sw.ElapsedMilliseconds
  Start-Sleep -Milliseconds 800
  $ms
}
function Scroll-Line($n) { $j = Session; if ($j -match ('"id"\s*:\s*' + $n + '\b[^}]*?"scrollLine"\s*:\s*(\d+)')) { [int]$Matches[1] } else { -1 } }

# Tab 1: every kind of markdown of SPEC-001 3.3.
Seed-Tab 1 (Lines "# 미리보기 제목" "" "**굵게**, *기울임*, ~~취소선~~, ``인라인 코드``, [링크](https://example.com), https://example.org" "줄바꿈 하나는 이어진다." "" "## 목록" "" "- 항목 하나" "  - 하위 항목" "1. 번호 하나" "2. 번호 둘" "" "- [ ] 할 일" "- [x] 한 일" "" "> 인용한 글" "" "| 이름 | 값 |" "| :--- | ---: |" "| 가 | 1 |" "| 나 | 22 |" "" "${FENCE}js" "const a = 1 < 2;" $FENCE "" "---" "" "<script>alert(1)</script> <b>태그</b>" "" "![내 그림](C:/photos/cat.png)" "" "표준 제목" "===" "" "둘째 제목" "---" "" "끝.")
# Tab 2: a long text for the scroll sync.
$long = New-Object Collections.Generic.List[string]
for ($i = 1; $i -le 120; $i++) { $long.Add("## 구역 $i"); $long.Add(""); $long.Add("구역 $i 의 본문이다. " * 6); $long.Add("") }
Seed-Tab 2 ($long -join $LF)
Seed-Tab 3 (Lines "- [ ] 첫째" "- [x] 둘째" "" "글")
# Tab 4: about 1 MB.
$big = New-Object Text.StringBuilder
$n = 0
while ($big.Length -lt 1000000) { $n++; [void]$big.Append("## 큰 문서 구역 $n$LF$LF" + ("큰 문서의 본문 줄이다. **굵게** 와 ``코드`` 가 있다. " * 4) + "$LF$LF- 항목 a$LF- 항목 b$LF$LF") }
Seed-Tab 4 $big.ToString()
Seed-Tab 5 (Lines "# 이미지" "" "![없는 그림](https://no-such-host.invalid/x.png)" "" "![구글 로고](https://www.google.com/images/branding/googlelogo/2x/googlelogo_color_272x92dp.png)" "" "![큰 그림](https://upload.wikimedia.org/wikipedia/commons/thumb/4/47/PNG_transparency_demonstration_1.png/1280px-PNG_transparency_demonstration_1.png)" "" "끝")

Show-Backdrop
$script:backdrop.SetBounds(0, 0, 1920, 1032)
$ms = Start-App; "start (preview closed): $ms ms"; $script:unit = Scale; Place 600 40 900 700
$area = [Windows.Forms.Screen]::PrimaryScreen.WorkingArea
# Width of the first monitor in CSS px.
$wide = [int]($area.Width / $script:unit)
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }
$scale = Scale; "scale: $scale"
Start-Sleep -Milliseconds 2500
"memory, preview closed: $(App-Memory)"

# AC-1: Ctrl+' opens the preview on the left, as tall as the main window; focus stays.
Check "001 AC-17 no preview window while closed" ((Preview) -eq [IntPtr]::Zero)
Away; Send-Keys "^'" 100
"open: $(Wait-Preview $true) ms"
Check "001 AC-1 preview window is shown" (Preview-Shown)
Expect "001 AC-1 flush on the left, same height" (Side) "left"
$v = [P]::Frame((Preview))
Expect "001 AC-1 480 px wide" ([int](($v.R - $v.L) / $scale)) 480
Check "001 AC-1 focus stays in the main window" (In-Front)
Check "001 AC-16 owned by the main window (no taskbar button of its own)" (([P]::GetWindow((Preview), 4) -eq (Main)) -and (([P]::GetWindowLong((Preview), -20) -band 0x40000) -eq 0))
Both-Shot "v1-open.png"
Send-Keys "^{END}" 500
Both-Shot "v2-end.png"
# AC-3: typing shows up; 한글 composition is not cut.
Send-Keys "{ENTER}{ENTER}typed" 300
Toggle-Hangul
Send-Keys "gksrmf" 700
Toggle-Hangul
Send-Keys " " 600
Check "001 AC-3 typing reaches the editor, 한글 composed whole" ((Saved 1).EndsWith("끝.$LF${LF}typed한글 "))
Both-Shot "v3-typed.png"
Check "001 AC-10 state saved as open" ((Session) -match '"preview"\s*:\s*\{\s*"open"\s*:\s*true\s*,[^}]*"side"\s*:\s*"left"\s*,\s*"width"\s*:\s*480')
Start-Sleep -Milliseconds 1500
"memory, preview open: $(App-Memory)"

# AC-8, AC-9: the preview follows the main window; right side and overlap when there is no room.
Place 700 120 800 600
Expect "001 AC-8 follows a move and a resize" (Side) "left"
Place 100 60 900 700
Expect "001 AC-9 no room on the left: right side" (Side) "right"
Both-Shot "v4-right.png"
Place 100 60 1700 700
$m = [P]::Frame((Main)); $v = [P]::Frame((Preview))
Check "001 AC-9 no room on either side: over the main window at the screen edge" (($v.L -eq 0) -and ($v.T -eq $m.T) -and ($v.B -eq $m.B))
Place 600 40 900 700
Expect "001 AC-9 back to the left when there is room again" (Side) "left"
[void][P]::ShowWindow((Main), 6); Start-Sleep -Milliseconds 900
Check "001 AC-8 minimized together" (-not (Preview-Shown))
[void][P]::ShowWindow((Main), 9); Start-Sleep -Milliseconds 900
[W]::Front((Main)); Start-Sleep -Milliseconds 500
Check "001 AC-8 restored together" ((Preview-Shown) -and ((Side) -eq "left"))
# (Ctrl+P since SPEC-043; it was Ctrl+Shift+T.)
Send-Keys "^p" 700
Check "001 AC-8 always on top together" (([P]::GetWindowLong((Preview), -20) -band 8) -ne 0)
# (Ctrl+P since SPEC-043; it was Ctrl+Shift+T.)
Send-Keys "^p" 700
Check "001 AC-8 always on top off together" (([P]::GetWindowLong((Preview), -20) -band 8) -eq 0)

# AC-7, AC-5: another tab; the editor scrolls and the preview follows, and the other way round.
Send-Keys "^2" 900
Both-Shot "v5-tab2-top.png"
Send-Keys "^{END}" 900
Both-Shot "v6-tab2-end.png"
Send-Keys "^g" 400; Send-Keys "241{ENTER}" 900
Both-Shot "v7-tab2-line241.png"
Send-Keys "^{HOME}" 900
$before = Scroll-Line 2
Preview-Point 240 350; Wheel 6; Start-Sleep -Milliseconds 700
$after = Scroll-Line 2
Check "001 AC-5 scrolling the preview scrolls the editor ($before -> $after)" (($before -eq 1) -and ($after -gt 5))
Both-Shot "v8-preview-scrolled.png"
Send-Keys "x" 400
Check "001 AC-5 the cursor did not move (typing lands at the start)" ((Saved 2).StartsWith("x## 구역 1$LF"))
Send-Keys "{BACKSPACE}" 300
# AC-6: text typed at the bottom of the editor is in sight in the preview.
Send-Keys "^{HOME}" 600; Send-Keys "{DOWN 22}" 500; Send-Keys "QQQ " 1200
Both-Shot "v8b-typed-below.png"
Send-Keys "{BACKSPACE 4}" 500

# AC-18: a checkbox pressed in the preview flips the line in the editor.
Send-Keys "^3" 900
Both-Shot "v9-tasks.png"
Preview-Point 39 59; Click
[W]::Front((Main)); Start-Sleep -Milliseconds 500
Expect "001 AC-18 checkbox pressed: [ ] to [x]" (Saved 3) (Lines "- [x] 첫째" "- [x] 둘째" "" "글")
Preview-Point 39 59; Click
[W]::Front((Main)); Start-Sleep -Milliseconds 500
Expect "001 AC-18 pressed again: back to [ ]" (Saved 3) (Lines "- [ ] 첫째" "- [x] 둘째" "" "글")
Send-Keys "%l" 500
Preview-Point 39 59; Click
[W]::Front((Main)); Start-Sleep -Milliseconds 500
Both-Shot "v10-locked.png"
Expect "001 AC-18 locked tab: unchanged" (Saved 3) (Lines "- [ ] 첫째" "- [x] 둘째" "" "글")
Send-Keys "%l" 500

# 3.2: dragging the outer edge changes the width, and it is remembered.
# AC-20: it can be dragged again, also after the main window went to another monitor.
function Width-Now { $v = [P]::Frame((Preview)); [int](($v.R - $v.L) / (Scale)) }
# Drags the outer edge outwards by so many px (inwards when negative).
function Drag-Edge([int]$by) {
  if ((Side) -eq "right") { Preview-Point ((Width-Now) - 3) 300; $by = -$by } else { Preview-Point 2 300 }
  $start = [Windows.Forms.Cursor]::Position
  [W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 150
  for ($i = 1; $i -le 10; $i++) { [void][W]::SetCursorPos([int]($start.X - $by * $i / 10 * (Scale)), $start.Y); Start-Sleep -Milliseconds 40 }
  Start-Sleep -Milliseconds 300
  [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 700
}
Drag-Edge 60
Expect "001 AC-20 3.2 edge dragged 60 px: 540 px wide" (Width-Now) 540
$second = [Windows.Forms.Screen]::AllScreens | Where-Object { -not $_.Primary } | Select-Object -First 1
if ($second) {
  # Twice: the scale is that of the other monitor only once the window is there.
  Place-Raw ($second.WorkingArea.X + 620) ($second.WorkingArea.Y + 40) 900 700
  Place-Raw ($second.WorkingArea.X + [int](620 * (Scale))) ($second.WorkingArea.Y + 40) ([int](900 * (Scale))) ([int](700 * (Scale)))
  Expect "001 AC-8 follows to the other monitor" (Side) "left"
  Drag-Edge 20
  Expect "001 AC-20 dragged again on the other monitor: 560 px" (Width-Now) 560
  Place 600 40 900 700
} else { Drag-Edge 20; "one monitor only: the move between monitors was not tried" }
Drag-Edge 20
Expect "001 AC-20 dragged a third time: 580 px" (Width-Now) 580
Expect "pre 3.2 still flush on the left" (Side) "left"
[W]::Front((Main)); Start-Sleep -Milliseconds 500
Check "001 AC-10 width saved" ((Session) -match '"preview"\s*:\s*\{\s*"open"\s*:\s*true\s*,[^}]*"side"\s*:\s*"left"\s*,\s*"width"\s*:\s*580')
Both-Shot "v11-wide.png"

# AC-21: the button of the strip moves the preview to the other side, and the side is kept.
function Click-Flip { Preview-Point ((Width-Now) - 41) 13; Start-Sleep -Milliseconds 300; Click; [W]::Front((Main)); Start-Sleep -Milliseconds 600 }
# Narrower first, so that both sides have room on a 1536 px wide screen as well.
Drag-Edge -200
Expect "pre 3.2 dragged inwards: 380 px" (Width-Now) 380
Place 400 40 560 700
Preview-Point ((Width-Now) - 41) 13; Start-Sleep -Milliseconds 500
Both-Shot "v11c-flip-hover.png"
Click-Flip
Expect "001 AC-21 button pressed: on the right side" (Side) "right"
Check "001 AC-21 side saved" ((Session) -match '"side"\s*:\s*"right"')
Both-Shot "v11d-right.png"
Drag-Edge 20
Expect "001 AC-21 the outer (right) edge changes the width: 400 px" (Width-Now) 400
Drag-Edge -20
Expect "001 AC-21 and back: 380 px" (Width-Now) 380
[W]::Front((Main)); Start-Sleep -Milliseconds 400
Check "001 AC-22 chosen with the button: saved as pinned" ((Session) -match '"pinned"\s*:\s*true')

# AC-22: a side chosen with the button is kept. Without room outside the preview lies over
# the main window, at the screen edge of that side.
function Over-Edge([string]$edge) {
  $m = [P]::Frame((Main)); $v = [P]::Frame((Preview))
  $same = ($v.T -eq $m.T) -and ($v.B -eq $m.B)
  if ($edge -eq "right") { $same -and ($v.R -eq $area.Right) -and ($v.L -lt $m.R) -and ($v.L -gt $m.L) }
  else { $same -and ($v.L -eq $area.Left) -and ($v.R -gt $m.L) -and ($v.R -lt $m.R) }
}
Place ($wide - 660) 40 560 700
Check "001 AC-22 no room on the chosen right side: over the main window at the right screen edge" (Over-Edge "right")
Both-Shot "v11e-over-right.png"
Drag-Edge 20
Expect "001 AC-22 over the main window the inner edge changes the width: 400 px" (Width-Now) 400
Check "001 AC-22 still at the right screen edge" (Over-Edge "right")
Drag-Edge -20
Expect "001 AC-22 and back: 380 px" (Width-Now) 380
Place 400 40 560 700
Expect "001 AC-22 back outside when there is room" (Side) "right"
Place ($wide - 660) 40 560 700
Click-Flip
Expect "001 AC-21 pressed again: on the left side" (Side) "left"
Check "001 AC-21 side saved again" ((Session) -match '"side"\s*:\s*"left"')
Place 100 40 560 700
Check "001 AC-22 no room on the chosen left side: over the main window at the left screen edge" (Over-Edge "left")
Both-Shot "v11f-over-left.png"
# AC-23: the button always moves the preview, also to a side without room.
Click-Flip
Expect "001 AC-23 pressed with room on the right: right side" (Side) "right"
Click-Flip
Check "001 AC-23 pressed without room on the left: moved to the left screen edge all the same" (Over-Edge "left")
Place ($wide - 660) 40 560 700
Expect "001 AC-22 room again on the left: outside" (Side) "left"
Click-Flip
Check "001 AC-23 pressed without room on the right: moved to the right screen edge" (Over-Edge "right")
Both-Shot "v11g-flip-over-right.png"
Click-Flip
Expect "001 AC-23 and back to the left" (Side) "left"
Place 600 40 900 700

# AC-24: the wide button stretches the preview over the main window; pressed again, or after
# closing, it has its own width again.
function Click-Wide { Preview-Point ((Width-Now) - 65) 13; Start-Sleep -Milliseconds 300; Click; Start-Sleep -Milliseconds 600 }
function Covers-Main { $m = [P]::Frame((Main)); $v = [P]::Frame((Preview)); ($v.R -eq $m.R) -and ($v.T -eq $m.T) -and ($v.B -eq $m.B) -and ($v.L -lt $m.L) }
$narrowLeft = ([P]::Frame((Preview))).L
Preview-Point ((Width-Now) - 65) 13; Start-Sleep -Milliseconds 500
Both-Shot "v11h-wide-hover.png"
Click-Wide
Check "001 AC-24 wide: its own width plus that of the main window ($(Width-Now) px)" (((Width-Now) -gt 1260) -and ((Width-Now) -le 1280))
Check "001 AC-24 wide: covers the main window, left edge where it was" ((Covers-Main) -and (([P]::Frame((Preview))).L -eq $narrowLeft))
Both-Shot "v11i-wide-on.png"
Place 620 60 900 700
Check "001 AC-24 wide: follows the main window" (Covers-Main)
Place 600 40 900 700
Click-Wide
Expect "001 AC-24 pressed again: 380 px" (Width-Now) 380
Expect "001 AC-24 pressed again: beside the main window" (Side) "left"
Click-Wide
Check "001 AC-24 wide once more" (Covers-Main)
Preview-Point ((Width-Now) - 17) 13; Start-Sleep -Milliseconds 300; Click
[void](Wait-Preview $false)
[W]::Front((Main)); Start-Sleep -Milliseconds 500
Check "001 AC-24 closed while wide: the remembered width is still 380" ((Session) -match '"width"\s*:\s*380')
Away; Click-Button
[void](Wait-Preview $true)
Expect "001 AC-24 opened again: its own width" (Width-Now) 380
Expect "001 AC-24 opened again: beside the main window" (Side) "left"

# AC-16: with the focus in the preview, Ctrl+C copies and Ctrl+' closes it.
Preview-Point 62 60; Click
Check "001 AC-16 focus is in the preview after a click" ([W]::GetForegroundWindow() -eq (Preview))
[W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 60
[W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 500
$kept = [Windows.Forms.Clipboard]::GetText()
[Windows.Forms.Clipboard]::Clear()
Ctrl-Key 0x43 0x2E; Start-Sleep -Milliseconds 400
$copied = [Windows.Forms.Clipboard]::GetText()
Both-Shot "v11b-selected.png"
if ($kept) { [Windows.Forms.Clipboard]::SetText($kept) }
Check "001 AC-16 Ctrl+C copies the selected word ($copied)" ($copied.Trim() -ceq "첫째")
Ctrl-Key 0xDE 0x28
[void](Wait-Preview $false)
Check "001 AC-16 Ctrl+' in the preview closes it" ((Preview) -eq [IntPtr]::Zero)
[W]::Front((Main)); Start-Sleep -Milliseconds 500
Check "001 AC-10 state saved as closed" ((Session) -match '"preview"\s*:\s*\{\s*"open"\s*:\s*false')

# AC-15: the button opens and closes it.
Away; Click-Button
[void](Wait-Preview $true)
Check "001 AC-15 button opens the preview" (Preview-Shown)
Check "001 AC-15 focus stays in the main window" (In-Front)
Full-Shot "v12-button-on.png"
Click-Button
[void](Wait-Preview $false)
Check "001 AC-15 button closes it" ((Preview) -eq [IntPtr]::Zero)
# AC-19: the close button of the strip.
Away; Click-Button
[void](Wait-Preview $true)
Preview-Point ((Width-Now) - 17) 13; Start-Sleep -Milliseconds 400
Both-Shot "v12b-close-hover.png"
Click
[void](Wait-Preview $false)
Check "001 AC-19 the close button of the strip closes it" ((Preview) -eq [IntPtr]::Zero)
[W]::Front((Main)); Start-Sleep -Milliseconds 500
Check "001 AC-19 state saved as closed" ((Session) -match '"preview"\s*:\s*\{\s*"open"\s*:\s*false')
Away; Full-Shot "v13-button-off.png"

# AC-14: a 1 MB text. It comes after the preview was clicked on purpose: a click turns on the
# accessibility queries of Windows, and a big preview page then held up all input for 20 s
# until its content was kept out of the accessibility tree (SPEC-001 3.7).
Send-Keys "^4" 1200
Send-Keys "^'" 50
"open with 1 MB: $(Wait-Preview $true 15000) ms"
Check "001 AC-14 1 MB text is shown" (Preview-Shown)
$sw = [Diagnostics.Stopwatch]::StartNew()
Send-Keys "abcdefghij" 50
"typing 10 letters with the preview open: $($sw.ElapsedMilliseconds) ms"
Start-Sleep -Milliseconds 5000
Both-Shot "v14-big.png"
Check "001 AC-14 typing reached the 1 MB text" ((Saved 4).StartsWith("abcdefghij## "))
Check "001 AC-14 trailing blanks cleaned on save: the editor answers at once" (-not (Tab 4).Contains(" $LF"))
# AC-11: web images are loaded and fit the width; one that cannot be loaded shows its text.
Send-Keys "^5" 700
Check "001 AC-14 the tab switch is not held up by the big preview" ((Session) -match '"activeTab"\s*:\s*5')
Start-Sleep -Milliseconds 3500
Both-Shot "v14b-images.png"
Send-Keys "^1" 900
# AC-12: a pressed link asks first; Esc says no and the page stays. (Saying yes opens the
# browser, so that is not part of this scenario.)
Send-Keys "^{HOME}" 900
Preview-Point 340 119; Click
Start-Sleep -Milliseconds 800
Both-Shot "v14c-link-asked.png"
[K]::Press(0x1B, 0x01); Start-Sleep -Milliseconds 600
Check "001 AC-12 the preview is still there after a link was pressed" (Preview-Shown)
Both-Shot "v14d-link-declined.png"
[W]::Front((Main)); Start-Sleep -Milliseconds 500

# AC-10: closed with the preview open, it comes back open at the remembered width.
$closed = Timed-Close "open"
"close with the preview open: $closed ms"
Check "001 AC-8 the app closes at once with the preview open" ($closed[-1] -lt 2000)
Check "001 AC-8 closing the main window ends the app" (-not (Get-Process easynote -ErrorAction SilentlyContinue))
$ms = Start-App; "start (preview open): $ms ms"
[void](Wait-Preview $true)
Check "001 AC-10 open again after a restart" (Preview-Shown)
$v = [P]::Frame((Preview))
Expect "001 AC-10 width remembered" ([int](($v.R - $v.L) / (Scale))) 380
Expect "001 AC-10 flush on the left" (Side) "left"
Check "001 AC-10 focus is in the main window" (In-Front)
Both-Shot "v15-restart.png"
Send-Keys "^'" 100
[void](Wait-Preview $false)
Close-App
$ms = Start-App; "start (preview closed again): $ms ms"
Start-Sleep -Milliseconds 1000
Check "001 AC-10 closed stays closed" ((Preview) -eq [IntPtr]::Zero)
Close-App
Hide-Backdrop
