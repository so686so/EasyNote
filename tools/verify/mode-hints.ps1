# Scenario (SPEC-042, SPEC-043): the mode colour (memo blue, link green), the moved shortcuts
# and buttons, and the shortcut hints shown while Ctrl, Alt or Ctrl+Alt is held.
# Colours and hints are read from the pixels of the window; text from the saved tabs (Ctrl+S).
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")
Add-Type @'
using System; using System.Runtime.InteropServices;
public static class K {
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  public static void Down(byte vk, byte scan) { keybd_event(vk, scan, 0, UIntPtr.Zero); }
  public static void Up(byte vk, byte scan) { keybd_event(vk, scan, 2, UIntPtr.Zero); }
}
'@
$LF = [string][char]10
$latin = [Text.Encoding]::GetEncoding(1252)
$work = Join-Path $ShotDir "mode-files"
Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force $work | Out-Null
$F = Join-Path $work "linked.md"; $GONE = Join-Path $work "gone.md"
$fileText = "# File heading" + $LF + "file line" + $LF
[IO.File]::WriteAllText($F, $fileText, (New-Object Text.UTF8Encoding($false)))
Seed-Tab 1 ("# Memo heading" + $LF + "two" + $LF + "three" + $LF + "four" + $LF + "five" + $LF + "six" + $LF)
Seed-Tab 2 $fileText
Seed-Tab 3 ($latin.GetString([Text.Encoding]::UTF8.GetBytes("한글 메모")))
Seed-Tab 4 "was linked"
$tabs = @(
  '{"id":1}',
  ('{"id":2,"link":{"path":' + (ConvertTo-Json $F) + ',"eol":"lf","bom":false,"encoding":"utf8"}}'),
  '{"id":3}',
  ('{"id":4,"link":{"path":' + (ConvertTo-Json $GONE) + ',"eol":"lf","bom":false,"encoding":"utf8"}}'),
  '{"id":5}'
) -join ","
[IO.File]::WriteAllText((Join-Path $dir "session.json"), ('{"version":1,"activeTab":1,"tabs":[' + $tabs + ']}'), (New-Object Text.UTF8Encoding($false)))

function Scale { [W]::GetDpiForWindow($script:p.MainWindowHandle) / 96.0 }
function Client { $h = $script:p.MainWindowHandle; $c = New-Object W+RECT; [void][W]::GetClientRect($h, [ref]$c); $s = Scale; @{ W = $c.R / $s; H = $c.B / $s } }
function Point-At($x, $y) {
  $o = New-Object W+POINT; [void][W]::ClientToScreen($script:p.MainWindowHandle, [ref]$o); $s = Scale
  [void][W]::SetCursorPos([int]($o.X + $x * $s), [int]($o.Y + $y * $s)); Start-Sleep -Milliseconds 200
}
function Click-At($x, $y) { Point-At $x $y; [W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 50; [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 400 }
function Away { [void][W]::SetCursorPos(1300, 980); Start-Sleep -Milliseconds 300 }
function Saved($n) { Send-Keys "^s" 700; Tab $n }
function Session { [IO.File]::ReadAllText((Join-Path $dir "session.json")) | ConvertFrom-Json }
# The client area as a bitmap (device pixels).
function Grab {
  $h = $script:p.MainWindowHandle
  $c = New-Object W+RECT; [void][W]::GetClientRect($h, [ref]$c)
  $o = New-Object W+POINT; [void][W]::ClientToScreen($h, [ref]$o)
  $bmp = New-Object Drawing.Bitmap $c.R, $c.B
  $g = [Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen($o.X, $o.Y, 0, 0, $bmp.Size); $g.Dispose()
  $bmp
}
# A rectangle in CSS px as device pixels, clipped to the bitmap.
function Box($bmp, $x, $y, $w, $h) {
  $s = Scale
  $l = [Math]::Max(0, [int]($x * $s)); $t = [Math]::Max(0, [int]($y * $s))
  @{ L = $l; T = $t; R = [Math]::Min($bmp.Width, [int](($x + $w) * $s)); B = [Math]::Min($bmp.Height, [int](($y + $h) * $s)) }
}
# The colours are told by their hue, not by their exact value: a monitor with colour management
# shows (and the capture reads) #007acc as 72,121,197.
function Tone($c) {
  if ($c.GetSaturation() -lt 0.22 -or $c.GetBrightness() -lt 0.2 -or $c.GetBrightness() -gt 0.85) { return "" }
  $hue = $c.GetHue()
  if ($hue -ge 195 -and $hue -le 245) { "blue" } elseif ($hue -ge 95 -and $hue -le 160) { "green" } elseif ($hue -ge 15 -and $hue -le 45) { "orange" } else { "" }
}
# How many pixels of the rectangle have each tone.
function Tones($bmp, $x, $y, $w, $h) {
  $b = Box $bmp $x $y $w $h; $n = @{ blue = 0; green = 0; orange = 0 }
  for ($py = $b.T; $py -lt $b.B; $py++) { for ($px = $b.L; $px -lt $b.R; $px++) {
    $tone = Tone ($bmp.GetPixel($px, $py)); if ($tone) { $n[$tone]++ }
  } }
  $n
}
# How many pixels of the rectangle differ between two captures.
function Pixel-Diff($a, $z, $x, $y, $w, $h) {
  $b = Box $a $x $y $w $h; $n = 0
  for ($py = $b.T; $py -lt $b.B; $py++) { for ($px = $b.L; $px -lt $b.R; $px++) {
    $c = $a.GetPixel($px, $py); $d = $z.GetPixel($px, $py)
    if (([Math]::Abs($c.R - $d.R) + [Math]::Abs($c.G - $d.G) + [Math]::Abs($c.B - $d.B)) -gt 24) { $n++ }
  } }
  $n
}
# Which of the colours a place shows (a few stray pixels do not count).
function Look($bmp, $x, $y, $w, $h) {
  $n = Tones $bmp $x $y $w $h
  $found = @("blue", "green", "orange") | Where-Object { $n[$_] -ge 4 }
  if ($found) { $found -join "+" } else { "none" }
}
function Expect($label, $actual, $expected) {
  $ok = $actual -ceq $expected
  Check $label $ok
  if (-not $ok) { "  got: $actual"; "  expected: $expected" }
}

Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }
Away
$c = Client; $W = $c.W; $H = $c.H; $TW = ($W - 31) / 5
# Places (CSS px in the client area).
function Bar($b) { Look $b 300 ($H - 14) 30 8 }
function TabLine($b, $n) { Look $b ($TW * ($n - 1) + 20) 0 80 3 }
function Chain($b, $n) { Look $b ($TW * ($n - 1) + 8) 6 20 20 }
function Pin($b) { Look $b ($W - 31) 0 31 31 }
function Button($b, $col, $row) { Look $b ($W - 44 - 32 * $col) ($H - 66 - 32 * $row) 30 30 }   # col 0: right, row 0: bottom
function ToastEdge($b) { Look $b 16 ($H - 95) 8 55 }
function Popup($b) { Look $b ($W / 2 - 240) (31 + ($H - 53) / 2 - 80) 480 150 }
function Heading($b) { (Look $b 40 34 300 22) -eq "blue" }

"--- SPEC-042: memo mode (tab 1) ---"
$g = Grab; Full-Shot "mode-memo.png"
Expect "042 AC-5 the warning toast of a lost link is orange" (ToastEdge $g) "orange"
Expect "042 AC-1 status bar is blue" (Bar $g) "blue"
Expect "042 AC-1 line over the active tab is blue" (TabLine $g 1) "blue"
Expect "042 AC-3 chain of the other (linked, saved) tab is blue" (Chain $g 2) "blue"
Expect "042 AC-1 highlight mode button is blue (043 AC-3: top right of the block)" (Button $g 0 1) "blue"
Expect "042 AC-1 link button is plain on a memo tab (043 AC-3: bottom left)" (Button $g 1 0) "none"
Check "042 AC-6 heading colour in the text" (Heading $g)
Send-Keys "%l" 600; Away; $g = Grab
Expect "042 AC-1 lock button is blue when on / 043 AC-1 Alt+L locks" (Button $g 0 0) "blue"
Start-Sleep -Milliseconds 1500
Check "043 AC-1 Alt+L: the tab is saved as locked" ((Session).tabs[0].protected -eq $true)
Send-Keys "%l" 600
Send-Keys "^p" 700; $g = Grab
Expect "042 AC-1 always-on-top pin is blue / 043 AC-2 Ctrl+P turns it on" (Pin $g) "blue"
Start-Sleep -Milliseconds 5000
Send-Keys "^s" 350; $g = Grab; Send-Keys "^2" 400; $g2 = Grab
Expect "042 AC-1 toast edge is blue" (ToastEdge $g) "blue"
Expect "042 AC-4 the toast still shown turns green with the tab" (ToastEdge $g2) "green"
Send-Keys "^1" 600; Start-Sleep -Milliseconds 2200
Send-Keys "^l" 800; $g = Grab; Full-Shot "mode-memo-popup.png"
Expect "042 AC-1 border of the choice in the popup is blue / 043 AC-1 Ctrl+L opens the choices" (Popup $g) "blue"
Send-Keys "{ESC}" 500
Send-Keys "^{END}" 200; Send-Keys "x" 300
Check "043 AC-1 Ctrl+L did not lock the tab (typing works)" ((Saved 1).EndsWith("x"))
Send-Keys "{BS}" 300

"--- SPEC-042: link mode (tab 2) ---"
Send-Keys "^2" 700; Start-Sleep -Milliseconds 2000; Away; $g = Grab; Full-Shot "mode-link.png"
Expect "042 AC-2 status bar is green" (Bar $g) "green"
Expect "042 AC-2 line over the active tab is green" (TabLine $g 2) "green"
Expect "042 AC-2 chain is green" (Chain $g 2) "green"
Expect "042 AC-2 highlight mode button is green" (Button $g 0 1) "green"
Expect "042 AC-2 link button (saved) is green" (Button $g 1 0) "green"
Expect "042 AC-2 always-on-top pin is green" (Pin $g) "green"
Check "042 AC-6 heading colour in the text is the same" (Heading $g)
Send-Keys "%l" 600; $g = Grab
Expect "042 AC-2 lock button is green when on" (Button $g 0 0) "green"
Send-Keys "%l" 600
Send-Keys "^l" 800; $g = Grab; Full-Shot "mode-link-popup.png"
Expect "042 AC-2 border of the choice in the popup is green" (Popup $g) "green"
Send-Keys "{ESC}" 500
Send-Keys "^{END}" 200; Send-Keys "y" 500; $g = Grab
Expect "042 AC-5 link button is orange with unsaved changes" (Button $g 1 0) "orange"
Expect "042 AC-5 chain is orange with unsaved changes" (Chain $g 2) "orange"
Send-Keys "^1" 700; $g = Grab
Expect "042 AC-3 chain of the other tab stays orange while a memo tab is shown" (Chain $g 2) "orange"
Expect "042 AC-4 back on the memo tab the status bar is blue" (Bar $g) "blue"
Expect "042 AC-4 and the pin is blue" (Pin $g) "blue"
Send-Keys "^2" 700; Send-Keys "{BS}" 400; Send-Keys "^s" 700; $g = Grab
Expect "042 AC-2 toast edge is green on a linked tab" (ToastEdge $g) "green"
Send-Keys "^p" 600; Send-Keys "^1" 700; Start-Sleep -Milliseconds 2200

"--- SPEC-043: keys and buttons ---"
Send-Keys "%'" 500
Start-Sleep -Milliseconds 1500
$mode = (Session).settings.highlightMode
Check "043 AC-2 Alt+' changes the highlight mode ($mode)" ($mode -ne "markdown")
Click-Mode; Click-Mode; Start-Sleep -Milliseconds 1500
Check "043 AC-3 the highlight mode button is top right: two presses bring markdown back ($((Session).settings.highlightMode))" ((Session).settings.highlightMode -eq "markdown")
Click-At ($W - 61) ($H - 51); Away; $g = Grab
Expect "043 AC-3 the link button is bottom left: a press opens the choices" (Popup $g) "blue"
Send-Keys "{ESC}" 500
Send-Keys "^3" 700; Send-Keys "%r" 900; Full-Shot "hints-repair.png"; Send-Keys "{ENTER}" 600
Expect "043 AC-2 Alt+R opens the repair, Enter applies it" (Saved 3) "한글 메모"
Send-Keys "^1" 700; Start-Sleep -Milliseconds 2200

"--- SPEC-043: hints ---"
# Cursor at the start of line 5. Places: in the tabs (left end, and the right end of the one
# shown), right of the cursor, top right of the text, the middle of each button.
Send-Keys "^{HOME}" 200; Send-Keys "{DOWN}{DOWN}{DOWN}{DOWN}" 400; Away
function Places($a, $z) {
  @{
    tabs = Pixel-Diff $a $z ($TW + 2) 6 24 20
    tabkey = Pixel-Diff $a $z ($TW - 90) 6 88 20
    cursor = Pixel-Diff $a $z 70 117 260 24
    top = Pixel-Diff $a $z ($W - 260) 35 250 26
    preview = Pixel-Diff $a $z ($W - 67) ($H - 89) 12 12
    link = Pixel-Diff $a $z ($W - 68) ($H - 58) 14 14
    mode = Pixel-Diff $a $z ($W - 36) ($H - 90) 14 14
    lock = Pixel-Diff $a $z ($W - 36) ($H - 58) 14 14
    pin = Pixel-Diff $a $z ($W - 23) 8 14 14
  }
}
function Shown($p, $names) { (@($names) | Where-Object { $p[$_] -gt 0 }).Count -eq @($names).Count }
function Hidden($p, $names) { (@($names) | Where-Object { $p[$_] -gt 0 }).Count -eq 0 }
function List($p) { ($p.Keys | Sort-Object | ForEach-Object { "$_=$($p[$_])" }) -join " " }
$all = "tabs", "tabkey", "cursor", "top", "preview", "link", "mode", "lock", "pin"
$base = Grab

[K]::Down(0x11, 0x1D); Start-Sleep -Milliseconds 180; $early = Grab
Start-Sleep -Milliseconds 700; $held = Grab; Full-Shot "hints-ctrl.png"
[K]::Up(0x11, 0x1D); Start-Sleep -Milliseconds 500
$d = Places $base $early
Check "043 AC-7 nothing in the first 0.2 s of holding Ctrl ($(List $d))" (Hidden $d $all)
$d = Places $base $held
Check "043 AC-4 Ctrl: in the tabs, right of the cursor, top right, preview, link and pin buttons ($(List $d))" ((Shown $d ("tabs", "cursor", "top", "preview", "link", "pin")) -and (Hidden $d ("tabkey", "mode", "lock")))
$d = Places $base (Grab)
Check "043 AC-4 Ctrl let go: all gone ($(List $d))" (Hidden $d $all)
# (Ctrl+Shift is never held here: let go alone it is the Windows key for the next input
# method, and every scenario after this one would type into another one.)

[K]::Down(0x12, 0x38); Start-Sleep -Milliseconds 800; $held = Grab; Full-Shot "hints-alt.png"
[K]::Up(0x12, 0x38); Start-Sleep -Milliseconds 500
$d = Places $base $held
Check "043 AC-5 Alt: top right, lock and highlight mode buttons ($(List $d))" ((Shown $d ("top", "lock", "mode")) -and (Hidden $d ("tabs", "tabkey", "cursor", "preview", "link", "pin")))
$d = Places $base (Grab)
Check "043 AC-5 Alt let go: all gone ($(List $d))" (Hidden $d $all)
Send-Keys "q" 300
Check "043 AC-8 after Alt alone the text still has the keyboard" ((Saved 1).Contains("${LF}qfive"))
Send-Keys "{BS}" 300; Start-Sleep -Milliseconds 2200

# A quick Ctrl+C, and a mouse press while the hints are shown.
[K]::Down(0x11, 0x1D); Start-Sleep -Milliseconds 60; [K]::Down(0x43, 0x2E); Start-Sleep -Milliseconds 40; [K]::Up(0x43, 0x2E)
Start-Sleep -Milliseconds 700; $held = Grab
[K]::Up(0x11, 0x1D); Start-Sleep -Milliseconds 300
$d = Places $base $held
Check "043 AC-7 Ctrl+C with Ctrl kept down: no hints ($(List $d))" (Hidden $d $all)
[K]::Down(0x11, 0x1D); Start-Sleep -Milliseconds 800
$d = Places $base (Grab)
Check "043 AC-8 hints are shown again after Ctrl was let go ($(List $d))" (Shown $d ("tabs", "cursor"))
Click-At 400 500; Away
$d = Places $base (Grab)
[K]::Up(0x11, 0x1D); Start-Sleep -Milliseconds 300
Check "043 AC-8 a mouse press hides them while Ctrl is still down ($(List $d))" (Hidden $d ("tabs", "tabkey", "top", "preview", "link", "pin"))
Send-Keys "{ESC}" 300; Send-Keys "^{HOME}" 200; Send-Keys "{DOWN}{DOWN}{DOWN}{DOWN}" 400; Away

# Not while the find box is open.
Send-Keys "^f" 600; $open = Grab
[K]::Down(0x11, 0x1D); Start-Sleep -Milliseconds 800; $held = Grab; [K]::Up(0x11, 0x1D); Start-Sleep -Milliseconds 300
$d = Places $open $held
Check "043 3.3 no hints while the find box is open ($(List $d))" (Hidden $d ("tabs", "tabkey", "preview", "link", "pin"))
Send-Keys "{ESC}" 500

# Ctrl+Alt: the arrows right of the cursor. Then a marked and pinned line (other words).
$base = Grab
[K]::Down(0x11, 0x1D); [K]::Down(0x12, 0x38); Start-Sleep -Milliseconds 800; $held = Grab; Full-Shot "hints-ctrl-alt.png"
[K]::Up(0x12, 0x38); [K]::Up(0x11, 0x1D); Start-Sleep -Milliseconds 400
$d = Places $base $held
Check "043 AC-6 Ctrl+Alt: the arrows right of the cursor, nothing else ($(List $d))" ((Shown $d ("cursor")) -and (Hidden $d ("tabs", "tabkey", "top", "preview", "link", "mode", "lock", "pin")))
Send-Keys "^h" 400; Send-Keys "^m" 400; Away
[K]::Down(0x11, 0x1D); Start-Sleep -Milliseconds 800; Full-Shot "hints-ctrl-marked.png"; [K]::Up(0x11, 0x1D); Start-Sleep -Milliseconds 300
[K]::Down(0x11, 0x1D); [K]::Down(0x12, 0x38); Start-Sleep -Milliseconds 800; Full-Shot "hints-ctrl-alt-pinned.png"
[K]::Up(0x12, 0x38); [K]::Up(0x11, 0x1D); Start-Sleep -Milliseconds 400
# Locked tab, cursor at the end of the first line: dimmed chips, and the chips out of each
# other's way. Then a narrow window: the tab chips still fit.
Send-Keys "%l" 500; Send-Keys "^{HOME}" 300; Send-Keys "{END}" 300; Away
[K]::Down(0x11, 0x1D); Start-Sleep -Milliseconds 800; Full-Shot "hints-ctrl-locked-line1.png"; [K]::Up(0x11, 0x1D); Start-Sleep -Milliseconds 300
Send-Keys "%l" 500
Park 480 420; Away
[K]::Down(0x11, 0x1D); Start-Sleep -Milliseconds 800; Full-Shot "hints-ctrl-narrow.png"; [K]::Up(0x11, 0x1D); Start-Sleep -Milliseconds 300
Park 1000 720
function App-Memory {
  $procs = Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId
  $ids = New-Object Collections.Generic.List[uint32]; $ids.Add([uint32]$script:p.Id)
  for ($i = 0; $i -lt $ids.Count; $i++) { foreach ($row in $procs) { if ($row.ParentProcessId -eq $ids[$i] -and -not $ids.Contains($row.ProcessId)) { $ids.Add($row.ProcessId) } } }
  $sum = 0
  foreach ($row in (Get-CimInstance Win32_PerfRawData_PerfProc_Process | Where-Object { $ids.Contains([uint32]$_.IDProcess) })) { $sum += $row.WorkingSetPrivate }
  "{0:N0} MB" -f ($sum / 1MB)
}
"memory after the whole scenario: $(App-Memory)"
Close-App; Hide-Backdrop
Check "the linked file was not changed" ([IO.File]::ReadAllText($F) -ceq $fileText)
$ms = Start-App; "start again: $ms ms"; Start-Sleep -Seconds 6; "memory, idle after a start: $(App-Memory)"; Close-App
