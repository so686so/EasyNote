# Scenario (SPEC-049): the picker of recently linked files before the file dialog. The recent
# list is read back from session.json (written about a second after a change).
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")
$work = Join-Path $ShotDir "recent-files"
Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force $work | Out-Null
$plain = New-Object Text.UTF8Encoding($false)
$A = Join-Path $work "alpha.md"; $B = Join-Path $work "bravo.md"; $C = Join-Path $work "charlie.txt"
$D = Join-Path $work "delta.md"; $G = Join-Path $work "gone.md"
[IO.File]::WriteAllText($A, "# alpha`nline two`nline three`n", $plain)
[IO.File]::WriteAllText($B, "# bravo`n" + (("0123456789" * 6) + "`n") * 12, $plain)
[IO.File]::WriteAllText($C, "charlie", $plain)
[IO.File]::WriteAllText($D, "delta", $plain)
# The file dialog gets its path written straight into the file name box (as in file-link.ps1).
Add-Type @"
using System; using System.Runtime.InteropServices; using System.Text;
public static class Dlg {
  [StructLayout(LayoutKind.Sequential)] public struct INFO { public int size, flags; public IntPtr active, focus, capture, menuOwner, moveSize, caret; public int l, t, r, b; }
  [DllImport("user32.dll")] static extern bool GetGUIThreadInfo(uint thread, ref INFO info);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr SendMessage(IntPtr h, uint msg, IntPtr w, string l);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  public static string Fill(string text) {
    uint pid; uint thread = GetWindowThreadProcessId(GetForegroundWindow(), out pid);
    INFO info = new INFO(); info.size = Marshal.SizeOf(typeof(INFO));
    if (!GetGUIThreadInfo(thread, ref info) || info.focus == IntPtr.Zero) return "";
    StringBuilder name = new StringBuilder(64); GetClassName(info.focus, name, 64);
    if (name.ToString() == "Edit") SendMessage(info.focus, 0x000C, IntPtr.Zero, text);
    return name.ToString();
  }
}
"@

function Client { $h = $script:p.MainWindowHandle; $c = New-Object W+RECT; [void][W]::GetClientRect($h, [ref]$c); $s = [W]::GetDpiForWindow($h) / 96.0; @{ W = $c.R / $s; H = $c.B / $s } }
function Point-At($x, $y) {
  $h = $script:p.MainWindowHandle
  $o = New-Object W+POINT; [void][W]::ClientToScreen($h, [ref]$o)
  $scale = [W]::GetDpiForWindow($h) / 96.0
  [void][W]::SetCursorPos([int]($o.X + $x * $scale), [int]($o.Y + $y * $scale)); Start-Sleep -Milliseconds 300
}
function Click-At($x, $y) {
  $h = $script:p.MainWindowHandle
  $o = New-Object W+POINT; [void][W]::ClientToScreen($h, [ref]$o)
  $scale = [W]::GetDpiForWindow($h) / 96.0
  [void][W]::SetCursorPos([int]($o.X + $x * $scale), [int]($o.Y + $y * $scale)); Start-Sleep -Milliseconds 200
  [W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 50; [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 500
}
function Away { [void][W]::SetCursorPos(1300, 980); Start-Sleep -Milliseconds 300 }
function Expect($label, $actual, $expected) {
  $ok = $actual -ceq $expected
  Check $label $ok
  if (-not $ok) { "  got: $actual"; "  expected: $expected" }
}
function Click-Link { $c = Client; Click-At ($c.W - 61) ($c.H - 22 - 29) }
function Click-X($position) { $c = Client; $w = ($c.W - 62) / 5; Click-At ($w * $position - 21) 16 }
function Dialog-Path($path) {
  Start-Sleep -Milliseconds 1500
  if (In-Front) { "  no dialog appeared for $path"; return $false }
  $box = [Dlg]::Fill($path); Start-Sleep -Milliseconds 400
  if ($box -ne "Edit") { "  the file name box did not have the keyboard ($box) for $path" }
  [Windows.Forms.SendKeys]::SendWait("{END} {BS}"); Start-Sleep -Milliseconds 300
  [Windows.Forms.SendKeys]::SendWait("{ENTER}"); Start-Sleep -Milliseconds 1500
  if (-not (In-Front)) { [Windows.Forms.SendKeys]::SendWait("{ESC}"); Start-Sleep -Milliseconds 500; return $false }
  $true
}
function Session { Start-Sleep -Milliseconds 1600; [IO.File]::ReadAllText((Join-Path $dir "session.json")) | ConvertFrom-Json }
function Link-Path($n) { $l = ((Session).tabs | Where-Object { $_.id -eq $n }).link; if ($l) { $l.path } else { "" } }
function Recent { ((Session).recentLinks | ForEach-Object { Split-Path $_ -Leaf }) -join "," }
function Saved($n) { Send-Keys "^s" 700; Tab $n }

# The session starts with four recent files; the second one is not on the disk.
New-Item -ItemType Directory -Force $dir | Out-Null
[IO.File]::WriteAllText((Join-Path $dir "session.json"), (@{ recentLinks = @($A, $G, $B, $C) } | ConvertTo-Json -Compress), $plain)

Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }

# AC-1, AC-7: the picker with the files that are there, newest first; the missing one is forgotten.
Send-Keys "^o" 900; Away; Full-Shot "r1-picker.png"
Check "049 AC-1 Ctrl+O opens no file dialog when there are recent files" (In-Front)
Expect "049 AC-7 the missing file is forgotten" (Recent) "alpha.md,bravo.md,charlie.txt"
# AC-2: the arrow goes to the next box and the preview follows (look at the pictures). After
# the files comes "다른 파일 선택하기", then the first file again.
Send-Keys "{DOWN}" 600; Away; Full-Shot "r2-second.png"
Send-Keys "{DOWN}" 400; Send-Keys "{DOWN}" 600; Away; Full-Shot "r2b-other-file-box.png"
Send-Keys "{DOWN}" 600; Away; Full-Shot "r2c-wraps-to-first.png"
Send-Keys "{UP}" 400; Send-Keys "{UP}" 400
# AC-9: the pointer on a box picks it, with the mode colour (look at the picture).
$size = Client; Point-At ($size.W / 2 - 250 + 8 + 88) ($size.H / 2 - 69); Full-Shot "r2d-hover-second.png"
# The pointer picked the second file; one step down is the third again.
Away; Send-Keys "{DOWN}" 300
# A, from Ctrl+O: the file picked goes to the two choices, then it is linked.
Send-Keys "{ENTER}" 800; Away; Full-Shot "r3-choices.png"
Send-Keys "{ENTER}" 900
Expect "049 AC-3 Ctrl+O: tab 1 is linked to the file picked" (Link-Path 1) $C
Expect "pre 3.4 the file linked is on top of the list" (Recent) "charlie.txt,alpha.md,bravo.md"

# AC-5: a file linked to a tab is not offered. AC-4: Esc links nothing and says so (toast).
Send-Keys "^2" 600; Send-Keys "^o" 900; Away; Full-Shot "r4-without-linked.png"
Send-Keys "{ESC}" 500; Full-Shot "r4b-cancel-toast.png"
Check "049 AC-4 Esc: the window is in front, no dialog" (In-Front)
Expect "049 AC-4 Esc: tab 2 is not linked" (Link-Path 2) ""

# AC-3: the link button, "내용만 가져오기": the text goes in at the cursor; one undo takes it out.
Send-Keys "memo " 300
Click-Link; Send-Keys "{ENTER}" 900; Away; Full-Shot "r5-button-take.png"
Send-Keys "{ENTER}" 900
Expect "049 AC-3 take: the text of the first file is at the cursor" (Saved 2) "memo # alpha`nline two`nline three`n"
Expect "049 AC-3 take: tab 2 is not linked" (Link-Path 2) ""
Expect "pre 3.4 a file whose text was taken does not move up" (Recent) "charlie.txt,alpha.md,bravo.md"
Send-Keys "^z" 400
Expect "049 AC-3 one undo takes it out" (Saved 2) "memo "

# AC-3: the link button, "링크해서 열기".
Send-Keys "^3" 600; Click-Link; Send-Keys "{RIGHT}" 300; Send-Keys "{ENTER}" 900
Send-Keys "{DOWN}" 400; Send-Keys "{ENTER}" 900
Expect "049 AC-3 button: tab 3 is linked to the second file" (Link-Path 3) $B

# AC-4: a press outside links nothing (toast); the file dialog cancelled says so too;
# "다른 파일 선택하기" (Tab, then Enter) opens the dialog.
Send-Keys "^4" 600; Send-Keys "^o" 900; Click-At 40 80; Away; Full-Shot "r4c-outside-toast.png"
Check "049 AC-4 outside: no dialog" (In-Front)
Send-Keys "^o" 900; Send-Keys "{TAB}" 200; Send-Keys "{ENTER}" 1500
Check "049 AC-4 other file: the file dialog opened" (-not (In-Front))
if (-not (In-Front)) { [Windows.Forms.SendKeys]::SendWait("{ESC}"); Start-Sleep -Milliseconds 800 }
Away; Full-Shot "r4d-dialog-cancel-toast.png"
Expect "049 AC-4 outside and dialog cancel: tab 4 is not linked" (Link-Path 4) ""
Send-Keys "^o" 900; Send-Keys "{TAB}" 200; Send-Keys "{ENTER}" 0
[void](Dialog-Path $D); Send-Keys "{ENTER}" 900
Expect "049 AC-4 other file: tab 4 is linked to the file from the dialog" (Link-Path 4) $D
Expect "pre 3.4 the file from the dialog is on top" (Recent) "delta.md,bravo.md,charlie.txt,alpha.md"

# AC-5: an unlinked file is offered again, on top of the files not linked.
Click-X 1; Away
Send-Keys "^1" 600; Send-Keys "^o" 900; Away; Full-Shot "r6-after-unlink.png"
Send-Keys "{ENTER}" 800; Send-Keys "{ENTER}" 900
Expect "049 AC-5 the unlinked file was the first choice" (Link-Path 1) $C

# Locked tab: no picker (look at the picture).
Send-Keys "^5" 600; Send-Keys "%l" 500; Send-Keys "^o" 900; Away; Full-Shot "r7-locked.png"
Send-Keys "%l" 500

# AC-6: the list is kept through a restart.
$before = Recent
Start-Sleep -Milliseconds 600; Close-App
$ms = Start-App; "start again: $ms ms"; Park 1000 720
Expect "049 AC-6 the list is the same after a restart" (Recent) $before

# AC-7: none left to offer: the file dialog opens at once.
Click-X 1; Away
Remove-Item $C; Remove-Item $A
Send-Keys "^5" 600; Send-Keys "^o" 0; Start-Sleep -Milliseconds 1500
Check "049 AC-7 no files left: the file dialog opens at once" (-not (In-Front))
if (-not (In-Front)) { [Windows.Forms.SendKeys]::SendWait("{ESC}"); Start-Sleep -Milliseconds 800 }
Expect "049 AC-7 the missing files are forgotten" (Recent) "delta.md,bravo.md"

Close-App
Hide-Backdrop
