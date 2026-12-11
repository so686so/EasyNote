# Scenario (SPEC-012, the checks left over from split-view.ps1): a session with a wrong split
# value, the split button while another tab owns the split, the preview following the half
# with the keyboard, save / find / palette / lock on the right half, highlights and folds of
# one tab on both halves, a file dropped on either half, a locked tab and an unlinked tab on
# both halves, and the memory after the split was used.
# Read back from session.json and the saved tabs; what one half shows, from its pixels.
# Start through run.ps1. Takes the mouse and the keyboard for about three minutes.
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")
Add-Type @'
using System; using System.Text; using System.Runtime.InteropServices;
public static class P {
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc cb, IntPtr l);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  // The other top-level window of the app whose title starts with "EasyNote" (the preview).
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
}
'@
$utf8 = New-Object Text.UTF8Encoding($false)
$LF = [string][char]10
$work = Join-Path $ShotDir "split-files"
Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force $work | Out-Null
$A = Join-Path $work "a.md"; $B = Join-Path $work "b.txt"
[IO.File]::WriteAllText($A, "alpha", $utf8)
[IO.File]::WriteAllText($B, "bravo", $utf8)

$four = ("head", "---", "a1", "a2", "a3", "---", "tail") -join $LF
Seed-Tab 1 "one"
Seed-Tab 2 "two"
Seed-Tab 3 "three"
Seed-Tab 4 $four
# An opaque text background; no word suggestions in the way of the typing.
$settings = '"settings":{"glass":false,"wordSuggest":{"english":false,"hangul":false}}'
[IO.File]::WriteAllText((Join-Path $dir "session.json"), ('{"version":1,' + $settings + '}'), $utf8)

function Main { $script:p.MainWindowHandle }
function Scale { [W]::GetDpiForWindow((Main)) / 96.0 }
function Screen-Of($x, $y) {
  $o = New-Object W+POINT; [void][W]::ClientToScreen((Main), [ref]$o); $s = Scale
  @{ X = [int]($o.X + $x * $s); Y = [int]($o.Y + $y * $s) }
}
function Move-To($x, $y) { $q = Screen-Of $x $y; [void][W]::SetCursorPos($q.X, $q.Y); Start-Sleep -Milliseconds 40 }
function Down { [W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 100 }
function Up { [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 500 }
function Click-At($x, $y) { Move-To $x $y; Start-Sleep -Milliseconds 150; Down; Up }
function Away { [void][W]::SetCursorPos(1300, 900); Start-Sleep -Milliseconds 300 }
function Drag-From($x1, $y1, $x2, $y2) {
  Move-To $x1 $y1; Start-Sleep -Milliseconds 150; Down
  for ($i = 1; $i -le 16; $i++) { Move-To ($x1 + ($x2 - $x1) * $i / 16) ($y1 + ($y2 - $y1) * $i / 16) }
  Start-Sleep -Milliseconds 350; Up
}
$W = 1000; $H = 600
function Client { $c = New-Object W+RECT; [void][W]::GetClientRect((Main), [ref]$c); $s = Scale; @{ W = $c.R / $s; H = $c.B / $s } }
function Tab-X($position) { $w = ((Client).W - 62) / 5.0; $w * ($position + 0.5) }
function Session { Send-Keys "^s" 300; Start-Sleep -Milliseconds 1700; [IO.File]::ReadAllText((Join-Path $dir "session.json")) | ConvertFrom-Json }
function Split-Of($s) { if ($null -eq $s.split) { "none" } else { "{0}|{1}|{2}" -f $s.split.left, $s.split.right, $s.split.focus } }
function Tab-State($s, $n) { $s.tabs | Where-Object { $_.id -eq $n } }
function Link-Path($n) { $l = (Tab-State (Session) $n).link; if ($l) { $l.path } else { "" } }
function Saved($n) { Send-Keys "^s" 900; Tab $n }
function Expect($label, $actual, $expected) {
  $ok = "$actual" -ceq "$expected"
  Check $label $ok
  if (-not $ok) { "  got: $actual"; "  expected: $expected" }
}
function Run-Command($name) { Send-Keys "^+p" 600; Send-Keys $name 500; Send-Keys "{ENTER}" 900 }
# Ctrl+\ until no split is left (with another tab shown the first one moves the split to it).
function End-Split { for ($i = 0; $i -lt 2 -and (Split-Of (Session)) -ne "none"; $i++) { Send-Keys "^\" 700 } }
# A piece of the screen as a bitmap: of the client area (CSS px), or of any window.
function Grab-Area($x, $y, $w, $h) {
  $q = Screen-Of $x $y; $s = Scale
  $bmp = New-Object Drawing.Bitmap ([int]($w * $s)), ([int]($h * $s))
  $g = [Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen($q.X, $q.Y, 0, 0, $bmp.Size); $g.Dispose()
  $bmp
}
function Grab-Window($h) {
  $r = New-Object W+RECT; [void][W]::GetWindowRect($h, [ref]$r)
  $bmp = New-Object Drawing.Bitmap ($r.R - $r.L), ($r.B - $r.T)
  $g = [Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen($r.L, $r.T, 0, 0, $bmp.Size); $g.Dispose()
  $bmp
}
# How many pixels differ (every second one looked at). Not named Diff: that is an alias of
# Compare-Object, and an alias goes before a function (2026-12-11: every count came back empty).
function Count-Diff($a, $z) {
  if ($a.Width -ne $z.Width -or $a.Height -ne $z.Height) { return 999999 }
  $n = 0
  for ($y = 0; $y -lt $a.Height; $y += 2) { for ($x = 0; $x -lt $a.Width; $x += 2) {
    $c = $a.GetPixel($x, $y); $d = $z.GetPixel($x, $y)
    if (([Math]::Abs($c.R - $d.R) + [Math]::Abs($c.G - $d.G) + [Math]::Abs($c.B - $d.B)) -gt 24) { $n++ }
  } }
  $n
}
function App-Memory {
  $procs = Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId
  $ids = New-Object Collections.Generic.List[uint32]; $ids.Add([uint32]$script:p.Id)
  for ($i = 0; $i -lt $ids.Count; $i++) { foreach ($row in $procs) { if ($row.ParentProcessId -eq $ids[$i] -and -not $ids.Contains($row.ProcessId)) { $ids.Add($row.ProcessId) } } }
  $sum = 0
  foreach ($row in (Get-CimInstance Win32_PerfRawData_PerfProc_Process | Where-Object { $ids.Contains([uint32]$_.IDProcess) })) { $sum += $row.WorkingSetPrivate }
  [int]($sum / 1MB)
}
function Preview { [P]::Other([uint32]$script:p.Id, (Main)) }
# Files dragged from a helper window right of the app (file-drop.ps1) to a place in it (CSS px).
function Drag-Files([string[]]$files, $x, $y) {
  $list = Join-Path $work "drag-list.txt"; $ready = Join-Path $work "drag-ready.txt"
  [IO.File]::WriteAllLines($list, $files, $utf8)
  Remove-Item $ready -ErrorAction SilentlyContinue
  $r = New-Object W+RECT; [void][W]::GetWindowRect((Main), [ref]$r)
  $at = @{ X = $r.R + 30; Y = $r.T + 60 }
  $source = Start-Process powershell -PassThru -WindowStyle Hidden -ArgumentList @(
    "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "`"$(Join-Path $PSScriptRoot 'drag-source.ps1')`"",
    "-X", $at.X, "-Y", $at.Y, "-List", "`"$list`"", "-Ready", "`"$ready`"")
  $sw = [Diagnostics.Stopwatch]::StartNew()
  while (-not (Test-Path $ready) -and $sw.ElapsedMilliseconds -lt 8000) { Start-Sleep -Milliseconds 50 }
  if (-not (Test-Path $ready)) { "  the drag source did not come up"; Stop-Process -Id $source.Id -Force -ErrorAction SilentlyContinue; return }
  Start-Sleep -Milliseconds 300
  $from = @{ X = $at.X + 60; Y = $at.Y + 40 }; $to = Screen-Of $x $y
  $move = { param($px, $py) [void][W]::SetCursorPos($px, $py); [W]::mouse_event(0x0001, 0, 0, 0, [UIntPtr]::Zero) }
  & $move $from.X $from.Y; Start-Sleep -Milliseconds 200
  [W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 200
  for ($i = 1; $i -le 16; $i++) { & $move ([int]($from.X + ($to.X - $from.X) * $i / 16)) ([int]($from.Y + ($to.Y - $from.Y) * $i / 16)); Start-Sleep -Milliseconds 30 }
  & $move ($to.X + 2) ($to.Y + 2); Start-Sleep -Milliseconds 600
  [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero)
  Start-Sleep -Milliseconds 400
  Stop-Process -Id $source.Id -Force -ErrorAction SilentlyContinue
  Away; Start-Sleep -Milliseconds 900
}

try {
"--- AC-25: a session without a split value, and one with a wrong one ---"
$ms = Start-App; "start: $ms ms"
Park $W $H
$s = Session
Expect "012 AC-25 a session without a split value comes up as one pane" (Split-Of $s) "none"
Expect "012 AC-25 and its text is as it was" ((Tab 1), (Tab 2), (Tab 3) -join "|") "one|two|three"
Close-App
[IO.File]::WriteAllText((Join-Path $dir "session.json"), ('{"version":1,"split":{"left":9,"right":"x","focus":"up","ratio":7},' + $settings + '}'), $utf8)
$ms = Start-App; "start with a wrong split value: $ms ms"
Park $W $H
$c = Client; $cw = $c.W; $ch = $c.H
Click-At 300 300
$s = Session
Expect "012 AC-25 a wrong split value comes up as one pane" (Split-Of $s) "none"
Expect "012 AC-25 and the text is as it was" ((Tab 1), (Tab 2), (Tab 3), (Tab 4) -join "|") ("one|two|three|" + $four)
Check "012 AC-23 the start is within 1.5 s ($ms ms)" ($ms -le 1500)

"--- AC-11: the split button while another tab owns the split ---"
Send-Keys "^\" 700
Expect "pre tab 1 is split with itself" (Split-Of (Session)) "1|1|right"
Send-Keys "^2" 700
Click-At ($cw - 46) 15
Expect "012 AC-11 the split button on tab 2, shown alone: tab 2 on both halves" (Split-Of (Session)) "2|2|right"
Send-Keys "^1" 700
$s = Session
Expect "012 AC-11 tab 1 is then shown alone" $s.activeTab 1
Check "012 AC-11 and the one split is that of tab 2 ($(Split-Of $s))" ((Split-Of $s) -like "2|2|*")
Send-Keys "^2" 700
End-Split

"--- AC-15: save, palette, find and the lock button on the right half ---"
Send-Keys "^1" 700
Drag-From (Tab-X 2) 15 ($cw * 0.75) 300
Expect "pre tab 1 left, tab 3 right, the keyboard right" (Split-Of (Session)) "1|3|right"
Send-Keys "^{END}" 200; Send-Keys " s" 300
Expect "012 AC-15 Ctrl+S on the right half saves what was typed into tab 3" (Saved 3) "three s"
Send-Keys "^/" 600; Send-Keys "{(}2{+}3{)}*4" 500; Send-Keys "{ENTER}" 700
Expect "012 AC-15 the palette puts its result into tab 3" (Saved 3) "three s20"
# The find window looks in tab 3: its match is selected, and the next letter takes its place.
Send-Keys "^f" 700; Send-Keys "three" 500; Send-Keys "{ENTER}" 500; Send-Keys "{ESC}" 500; Send-Keys "T" 300
Expect "012 AC-15 Ctrl+F finds in tab 3 (the word found is typed over)" (Saved 3) "T s20"
Expect "012 AC-15 tab 1 on the left is untouched by all of it" (Tab 1) "one"
Click-At ($cw - 29) ($ch - 51); Away
$s = Session
Expect "012 AC-15 the lock button locks the tab of the right half" ("{0}|{1}" -f [bool](Tab-State $s 3).protected, [bool](Tab-State $s 1).protected) "True|False"
Click-At ($cw - 29) ($ch - 51); Away
Expect "pre the lock button opens it again" ([bool](Tab-State (Session) 3).protected) "False"

"--- AC-17: two tabs: each half shows the highlights of its own tab ---"
# The keyboard is on the right (tab 3). The first line of the left half (tab 1) must stay as it is.
Send-Keys "^{HOME}" 300; Away
$left0 = Grab-Area 50 33 ($cw / 2 - 80) 24
Send-Keys "^h" 600
$s = Session
Expect "012 AC-17 a highlight on the right half is one of tab 3, not of tab 1" ("{0}|{1}" -f @((Tab-State $s 3).marks).Count, @((Tab-State $s 1).marks).Count) "1|0"
$d = Count-Diff $left0 (Grab-Area 50 33 ($cw / 2 - 80) 24)
Check "012 AC-17 the left half does not show it ($d px changed)" ($d -lt 20)
Send-Keys "^h" 500

"--- AC-14: the preview follows the half that has the keyboard ---"
# Room at the left of the window for the preview.
$u = Scale; [void][W2]::MoveWindow((Main), 620, 20, [int]($W * $u), [int]($H * $u), $true); Start-Sleep -Milliseconds 700
Send-Keys "^'" 500
$sw = [Diagnostics.Stopwatch]::StartNew()
while ($sw.ElapsedMilliseconds -lt 6000 -and -not ((Preview) -ne [IntPtr]::Zero -and [P]::IsWindowVisible((Preview)))) { Start-Sleep -Milliseconds 50 }
Start-Sleep -Milliseconds 1500
$pv = Preview
Check "pre the preview window is up" ($pv -ne [IntPtr]::Zero)
if ($pv -ne [IntPtr]::Zero) {
  $right1 = Grab-Window $pv; $right1.Save((Join-Path $ShotDir "sm-preview-right.png"))
  Send-Keys "^%{LEFT}" 1200
  $left1 = Grab-Window $pv; $left1.Save((Join-Path $ShotDir "sm-preview-left.png"))
  Send-Keys "^%{RIGHT}" 1200
  $right2 = Grab-Window $pv
  $d1 = Count-Diff $right1 $left1; $d2 = Count-Diff $right1 $right2
  Check "012 AC-14 the keyboard to the left half: the preview shows another text ($d1 px)" ($d1 -gt 30)
  Check "012 AC-14 back to the right half: the preview is as before ($d2 px)" ($d2 -lt 30)
}
Send-Keys "^'" 1500
Park $W $H
End-Split

"--- AC-17: one tab on both halves: a highlight and a fold made on the right show on the left ---"
Send-Keys "^4" 700; Send-Keys "^\" 800
Expect "pre tab 4 on both halves, the keyboard right" (Split-Of (Session)) "4|4|right"
Send-Keys "^{HOME}" 300; Send-Keys "{DOWN}" 200; Send-Keys "{DOWN}" 300; Away
$l0 = Grab-Area 50 33 ($cw / 2 - 80) 160
Send-Keys "^h" 700; Away
$l1 = Grab-Area 50 33 ($cw / 2 - 80) 160
Check "012 AC-17 a highlight made on the right half shows on the left ($(Count-Diff $l0 $l1) px)" ((Count-Diff $l0 $l1) -gt 60)
Send-Keys "^+[" 800; Away
$l2 = Grab-Area 50 33 ($cw / 2 - 80) 160; Full-Shot "sm-same-tab-fold.png"
Check "012 AC-17 a fold made on the right half shows on the left ($(Count-Diff $l1 $l2) px)" ((Count-Diff $l1 $l2) -gt 60)
$s = Session
Check "pre the tab holds one highlight and one fold" (@((Tab-State $s 4).marks).Count -eq 1 -and @((Tab-State $s 4).folds).Count -ge 1)
Send-Keys "^+]" 600; Send-Keys "^h" 500

"--- AC-24: a locked tab on both halves cannot be changed on either ---"
Send-Keys "%l" 700
Send-Keys "x" 300; Send-Keys "^%{LEFT}" 600; Send-Keys "y" 300
$s = Session
Expect "012 AC-24 the tab is locked" ([bool](Tab-State $s 4).protected) "True"
Expect "012 AC-24 nothing typed on either half went in" (Tab 4) $four
Send-Keys "%l" 700
End-Split

"--- AC-18: a file dropped on a half goes to the tab of that half ---"
Send-Keys "^1" 700
Drag-From (Tab-X 4) 15 ($cw * 0.75) 300
Expect "pre tab 1 left, the empty tab 5 right" (Split-Of (Session)) "1|5|right"
# Let go above the middle: the question opens in the middle.
Drag-Files @($A) ($cw * 0.75) 140
Send-Keys "{ENTER}" 1000; Away; Full-Shot "sm-dropped-right.png"
Expect "012 AC-18 dropped on the right half: tab 5 is linked to the file" (Link-Path 5) $A
Expect "012 AC-18 and tab 1 is not" (Link-Path 1) ""
Drag-Files @($B) ($cw * 0.25) 140
Send-Keys "{RIGHT}" 300; Send-Keys "{ENTER}" 1000
$one = Saved 1
Check "012 AC-18 dropped on the left half, text only: it is in tab 1 ($one)" ($one -like "*bravo*")
Expect "012 AC-18 and tab 5 keeps its file" (Tab 5) "alpha"

"--- AC-24: unlinking a tab empties every half that shows it ---"
Send-Keys "^5" 700; End-Split
Send-Keys "^\" 800
Expect "pre the linked tab 5 on both halves" (Split-Of (Session)) "5|5|right"
Away
$half = $cw / 2
$la = Grab-Area 50 33 ($half - 80) 24; $ra = Grab-Area ($half + 50) 33 ($half - 80) 24
Run-Command "unlink file"; Away; Full-Shot "sm-unlinked.png"
$lb = Grab-Area 50 33 ($half - 80) 24; $rb = Grab-Area ($half + 50) 33 ($half - 80) 24
Expect "012 AC-24 the tab is not linked any more" (Link-Path 5) ""
$t5 = Tab 5
Check "012 AC-24 and it is empty" ($t5 -ceq "" -or $t5 -ceq "<missing>")
Check "012 AC-24 the left half lost the text ($(Count-Diff $la $lb) px)" ((Count-Diff $la $lb) -gt 15)
Check "012 AC-24 the right half lost the text ($(Count-Diff $ra $rb) px)" ((Count-Diff $ra $rb) -gt 15)
End-Split

"--- AC-23: the memory after the split was used ---"
Start-Sleep -Seconds 6
$mb = App-Memory
Check "012 AC-23 the memory at rest after the split was used and ended: $mb MB (150 MB at most)" ($mb -gt 0 -and $mb -le 150)
} finally {
  Close-App
}
