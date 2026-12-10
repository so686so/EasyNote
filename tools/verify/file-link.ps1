# Scenario (SPEC-038): tabs linked to files. Files live in a folder under the output folder;
# links are read back from session.json (written about a second after a change).
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")
$LF = [string][char]10; $CRLF = [string][char]13 + $LF
$work = Join-Path $ShotDir "link-files"
Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force $work | Out-Null
$A = Join-Path $work "a.md"; $B = Join-Path $work "b.txt"; $C = Join-Path $work "c.txt"; $D = Join-Path $work "d.md"
$E = Join-Path $work "e.md"; $F = Join-Path $work "f.md"
$K = Join-Path $work "k.txt"; $U = Join-Path $work "u.txt"
# "한글 CRLF 메모" in CP949, and a character CP949 does not have (Thai) in UTF-8.
$KBYTES = [byte[]](0xC7, 0xD1, 0xB1, 0xDB, 0x0D, 0x0A, 0xB8, 0xDE, 0xB8, 0xF0)
[IO.File]::WriteAllBytes($K, $KBYTES)
[IO.File]::WriteAllBytes($U, [byte[]](0xE0, 0xB8, 0x81))
$PIC = Join-Path $work "pic.bin"; $BIG = Join-Path $work "big.txt"
[IO.File]::WriteAllBytes($A, [byte[]](0xEF, 0xBB, 0xBF) + [Text.Encoding]::UTF8.GetBytes("alpha one" + $CRLF + "alpha two" + $CRLF))
[IO.File]::WriteAllText($B, "bravo", (New-Object Text.UTF8Encoding($false)))
[IO.File]::WriteAllText($C, "charlie", (New-Object Text.UTF8Encoding($false)))
[IO.File]::WriteAllBytes($PIC, [byte[]](0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0xFF))
[IO.File]::WriteAllText($BIG, ("0123456789" * 600000), (New-Object Text.UTF8Encoding($false)))
# The file dialogs get their path written straight into the file name box, which has the
# keyboard when a dialog opens (typing would depend on the IME, the clipboard on what else
# is copied meanwhile).
Add-Type @"
using System; using System.Runtime.InteropServices; using System.Text;
public static class Dlg {
  [StructLayout(LayoutKind.Sequential)] public struct INFO { public int size, flags; public IntPtr active, focus, capture, menuOwner, moveSize, caret; public int l, t, r, b; }
  [DllImport("user32.dll")] static extern bool GetGUIThreadInfo(uint thread, ref INFO info);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr SendMessage(IntPtr h, uint msg, IntPtr w, string l);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  // Puts the text into the box that has the keyboard, if it is a text box; returns its class.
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
  [void][W]::SetCursorPos([int]($o.X + $x * $scale), [int]($o.Y + $y * $scale)); Start-Sleep -Milliseconds 200
}
function Click-At($x, $y) { Point-At $x $y; [W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 50; [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 500 }
function Away { [void][W]::SetCursorPos(1300, 980); Start-Sleep -Milliseconds 300 }
function Expect($label, $actual, $expected) {
  $ok = $actual -ceq $expected
  Check $label $ok
  if (-not $ok) { "  got: $actual"; "  expected: $expected" }
}
# The link button: bottom left of the 2x2 block (SPEC-043). The X of a tab: at the right end of the tab.
function Click-Link { $c = Client; Click-At ($c.W - 61) ($c.H - 22 - 29) }
function Click-X($position) { $c = Client; $w = ($c.W - 31) / 5; Click-At ($w * $position - 21) 16 }
# Answers the file dialog that is open (it has the keyboard, not the main window). SPEC-049:
# once files were linked, the picker of recent files comes first; "다른 파일 선택하기" (Tab
# from the list, then Enter) opens the dialog from it.
function Dialog-Path($path) {
  Start-Sleep -Milliseconds 1500
  if (In-Front) {
    [Windows.Forms.SendKeys]::SendWait("{TAB}"); Start-Sleep -Milliseconds 200
    [Windows.Forms.SendKeys]::SendWait("{ENTER}"); Start-Sleep -Milliseconds 1500
  }
  if (In-Front) { "  no dialog appeared for $path"; return $false }
  $box = [Dlg]::Fill($path); Start-Sleep -Milliseconds 400
  if ($box -ne "Edit") { "  the file name box did not have the keyboard ($box) for $path" }
  # A key press after it: the dialog takes a name only as changed when it was typed into
  # (without it a save dialog keeps the name it proposed).
  [Windows.Forms.SendKeys]::SendWait("{END} {BS}"); Start-Sleep -Milliseconds 300
  [Windows.Forms.SendKeys]::SendWait("{ENTER}"); Start-Sleep -Milliseconds 1500
  if (-not (In-Front)) {
    "  a dialog is still open after $path - closing it"
    [Windows.Forms.SendKeys]::SendWait("{ESC}"); Start-Sleep -Milliseconds 500
    if (-not (In-Front)) { [Windows.Forms.SendKeys]::SendWait("{ESC}"); Start-Sleep -Milliseconds 500 }
    return $false
  }
  $true
}
function Session { Start-Sleep -Milliseconds 1600; [IO.File]::ReadAllText((Join-Path $dir "session.json")) | ConvertFrom-Json }
function Link-Path($n) { $l = ((Session).tabs | Where-Object { $_.id -eq $n }).link; if ($l) { $l.path } else { "" } }
function Text-Of($path) { [IO.File]::ReadAllText($path) }
function Saved($n) { Send-Keys "^s" 700; Tab $n }

Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }
Away; Full-Shot "f0-buttons.png"

# AC-1: Ctrl+O, pick a file, "link and open".
Send-Keys "^o" 0; [void](Dialog-Path $A)
Away; Full-Shot "f1-open-choices.png"
Send-Keys "{ENTER}" 800
Away; Full-Shot "f2-linked.png"
Expect "038 AC-1 tab 1 is linked to a.md" (Link-Path 1) $A
Expect "038 AC-1 the session folder keeps a copy of the file" (Tab 1) ("alpha one" + $LF + "alpha two" + $LF)

# AC-4: no auto save; Ctrl+S writes the file. AC-5: BOM and CRLF stay.
Send-Keys "X" 300; Start-Sleep -Milliseconds 2500
Away; Full-Shot "f3-unsaved.png"
Check "038 AC-4 typing does not change the file" ((Text-Of $A).StartsWith("alpha one"))
Expect "038 AC-4 typing does not change the copy in the session folder" (Tab 1) ("alpha one" + $LF + "alpha two" + $LF)
Send-Keys "^s" 900
Away; Full-Shot "f4-saved.png"
$bytes = [IO.File]::ReadAllBytes($A)
Check "038 AC-4 Ctrl+S writes the file" ((Text-Of $A).StartsWith("Xalpha one"))
Check "038 AC-5 the byte order mark is still there" ($bytes[0] -eq 0xEF -and $bytes[1] -eq 0xBB -and $bytes[2] -eq 0xBF)
Expect "038 AC-5 the line breaks are still CRLF" (Text-Of $A) ("Xalpha one" + $CRLF + "alpha two" + $CRLF)
Start-Sleep -Milliseconds 1200
Expect "038 AC-4 the copy follows a save" (Tab 1) ("Xalpha one" + $LF + "alpha two" + $LF)

# AC-3: "take the text only" puts it at the cursor, without a link; one undo removes it.
Send-Keys "^2" 600; Send-Keys "memo " 300
Send-Keys "^o" 0; [void](Dialog-Path $B)
Send-Keys "{RIGHT}" 300; Away; Full-Shot "f5-take-choice.png"
Send-Keys "{ENTER}" 800
Expect "038 AC-3 the text of the file is at the cursor" (Saved 2) "memo bravo"
Expect "038 AC-3 the tab is not linked" (Link-Path 2) ""
Send-Keys "^z" 400
Expect "038 AC-3 one undo takes it out" (Saved 2) "memo "

# AC-2: a tab with a memo asks first.
Send-Keys "^o" 0; [void](Dialog-Path $B)
Send-Keys "{ENTER}" 800; Away; Full-Shot "f6-memo-question.png"
Send-Keys "{RIGHT}" 300; Send-Keys "{ENTER}" 800
Expect "038 AC-2 'cancel': the memo is still there" (Saved 2) "memo "
Expect "038 AC-2 'cancel': not linked" (Link-Path 2) ""
Send-Keys "^o" 0; [void](Dialog-Path $B)
Send-Keys "{ENTER}" 800; Send-Keys "{ENTER}" 800
Expect "038 AC-2 'erase and link': linked to b.txt" (Link-Path 2) $B
Expect "038 AC-2 the session folder holds the file, not the memo" (Tab 2) "bravo"

# AC-22: right after a link over a memo, Ctrl+Z offers the memo back.
Send-Keys "^z" 700; Away; Full-Shot "f6b-back-to-memo.png"
Send-Keys "{RIGHT}" 300; Send-Keys "{ENTER}" 700
Expect "038 AC-22 'keep the link': still linked" (Link-Path 2) $B
Send-Keys "^z" 700; Send-Keys "{ENTER}" 900
Away; Full-Shot "f6c-memo-again.png"
Expect "038 AC-22 'back to the memo': not linked" (Link-Path 2) ""
Expect "038 AC-22 the memo is back" (Saved 2) "memo "
Expect "038 AC-22 the file is untouched" (Text-Of $B) "bravo"
Send-Keys "^o" 0; [void](Dialog-Path $B)
Send-Keys "{ENTER}" 800; Send-Keys "{ENTER}" 800
Expect "038 AC-22 linked again for the rest" (Link-Path 2) $B

# AC-12: a file that is linked already is not linked twice.
Send-Keys "^3" 600; Send-Keys "^o" 0; [void](Dialog-Path $B)
Send-Keys "{ENTER}" 800; Away; Full-Shot "f7-already-linked.png"
$s = Session
Check "038 AC-12 went to the tab that has the file" ($s.activeTab -eq 2)
Check "038 AC-12 tab 3 is not linked" (-not (($s.tabs | Where-Object { $_.id -eq 3 }).link))

# AC-6: the link button of a memo tab: four choices, two of them faint on an empty tab.
Send-Keys "^3" 600; Click-Link; Away; Full-Shot "f8a-empty-choices.png"
Send-Keys "{RIGHT}{RIGHT}" 300; Send-Keys "{ENTER}" 800
Check "038 AC-6 a faint choice opens no dialog" (In-Front)
Send-Keys "{ESC}" 500
Click-Link; Send-Keys "{RIGHT}" 300; Send-Keys "{ENTER}" 0; [void](Dialog-Path $C)
Away; Full-Shot "f8-button-linked.png"
Expect "038 AC-6 the button linked tab 3 to c.txt" (Link-Path 3) $C

# AC-7: the X of a saved tab unlinks at once.
Click-X 3; Away; Full-Shot "f9-unlinked.png"
Expect "038 AC-7 X: tab 3 is unlinked" (Link-Path 3) ""
Expect "038 AC-7 the file is untouched" (Text-Of $C) "charlie"
Send-Keys "T" 300
Expect "038 AC-7 the tab is an empty memo tab again" (Saved 3) "T"
Send-Keys "^z" 300
# 3.9: Ctrl+Z once more, with nothing left to undo in the emptied tab, links the file again.
Send-Keys "^z" 1200; Away; Full-Shot "f9b-relinked.png"
Expect "038 AC-24 Ctrl+Z after an unlink links the same file again" (Link-Path 3) $C
Expect "038 AC-24 the tab shows the file again" (Tab 3) "charlie"
Click-X 3; Away
Expect "pre 3.9 unlinked once more (the state the rest of the scenario starts from)" (Link-Path 3) ""

# AC-8: the X of a tab with unsaved changes asks.
Send-Keys "^1" 600; Send-Keys "Y" 400; Click-X 1; Away; Full-Shot "f10-unlink-question.png"
Send-Keys "{ESC}" 600
Expect "038 AC-8 Esc: still linked" (Link-Path 1) $A
Check "038 AC-8 Esc: the file is unchanged" ((Text-Of $A).StartsWith("Xalpha"))
Click-X 1; Send-Keys "{RIGHT}" 300; Send-Keys "{ENTER}" 900
Expect "038 AC-8 'discard': unlinked" (Link-Path 1) ""
Check "038 AC-8 'discard': the file is unchanged" ((Text-Of $A).StartsWith("Xalpha"))
Send-Keys "^o" 0; [void](Dialog-Path $A); Send-Keys "{ENTER}" 800
Send-Keys "Z" 400; Click-X 1; Send-Keys "{ENTER}" 1200
Expect "038 AC-8 'save and unlink': unlinked" (Link-Path 1) ""
Check "038 AC-8 'save and unlink': the file has the change" ((Text-Of $A).StartsWith("ZXalpha"))

# AC-9: link to another file (save as).
Send-Keys "^o" 0; [void](Dialog-Path $A); Send-Keys "{ENTER}" 800
Send-Keys "Q" 400; Click-Link; Away; Full-Shot "f11-button-choices.png"
Send-Keys "{ENTER}" 0; [void](Dialog-Path $D)
Away; Full-Shot "f12-other-file.png"
Expect "038 AC-9 the tab is linked to d.md now" (Link-Path 1) $D
Expect "038 AC-9 the new file has the text, with the line breaks of the old one" (Text-Of $D) ("QZXalpha one" + $CRLF + "alpha two" + $CRLF)
Check "038 AC-9 the old file is untouched" ((Text-Of $A).StartsWith("ZXalpha"))

# AC-13: the file was changed outside before a save.
[IO.File]::WriteAllText($D, "outside" + $CRLF, (New-Object Text.UTF8Encoding($false)))
Send-Keys "^{HOME}" 200; Send-Keys "W" 400; Send-Keys "^s" 900; Away; Full-Shot "f13-changed-outside.png"
Send-Keys "{ESC}" 600
Expect "038 AC-13 Esc: the file keeps what was written outside" (Text-Of $D) ("outside" + $CRLF)
Send-Keys "^s" 900; Send-Keys "{ENTER}" 1000
Check "038 AC-13 'overwrite': the file has the text of the tab" ((Text-Of $D).StartsWith("WQZXalpha"))
# 3.7: back in front, a tab without changes follows its file.
[IO.File]::WriteAllText($D, "fresh", (New-Object Text.UTF8Encoding($false)))
[W]::Front($script:backdrop.Handle); Start-Sleep -Milliseconds 600
[W]::Front($script:p.MainWindowHandle); Start-Sleep -Milliseconds 1500
Away; Full-Shot "f14-reloaded.png"
Send-Keys "^{HOME}" 200; Send-Keys "K" 300; Send-Keys "^s" 900
Expect "038 AC-13 3.7 the tab read the file again when the window came back" (Text-Of $D) "Kfresh"

# AC-19: export the memo and empty the tab.
Send-Keys "^3" 600; Send-Keys "export me" 400
Click-Link; Send-Keys "{RIGHT}{RIGHT}" 300; Away; Full-Shot "f21-memo-choices.png"
Send-Keys "{ENTER}" 0; [void](Dialog-Path $E)
Away; Full-Shot "f22-exported.png"
Expect "038 AC-19 the file has the memo" (Text-Of $E) "export me"
Expect "038 AC-19 the tab is not linked" (Link-Path 3) ""
Expect "038 AC-19 the tab is empty" (Saved 3) ""
Send-Keys "^z" 400
Expect "038 AC-19 undo brings the memo back" (Saved 3) "export me"

# AC-20: save the memo to a file and link the tab to it.
Click-Link; Send-Keys "{RIGHT}{RIGHT}{RIGHT}" 300; Send-Keys "{ENTER}" 0; [void](Dialog-Path $F)
Away; Full-Shot "f23-saved-and-linked.png"
Expect "038 AC-20 the tab is linked to f.md" (Link-Path 3) $F
Expect "038 AC-20 the file has the memo" (Text-Of $F) "export me"

# AC-21: the linked file is deleted while the app runs.
Remove-Item $F
[W]::Front($script:backdrop.Handle); Start-Sleep -Milliseconds 600
[W]::Front($script:p.MainWindowHandle); Start-Sleep -Milliseconds 1500
Away; Full-Shot "f24-file-deleted.png"
Expect "038 AC-21 back in front: the tab is a memo tab" (Link-Path 3) ""
Expect "038 AC-21 the memo has the text" (Saved 3) "export me"
Check "038 AC-21 the file is not made again" (-not (Test-Path $F))
Click-Link; Send-Keys "{RIGHT}{RIGHT}{RIGHT}" 300; Send-Keys "{ENTER}" 0; [void](Dialog-Path $F)
Expect "038 AC-21 linked again" (Link-Path 3) $F
Send-Keys "^{HOME}" 200; Send-Keys "Z" 400; Remove-Item $F; Send-Keys "^s" 1000
Expect "038 AC-21 Ctrl+S: the tab is a memo tab" (Link-Path 3) ""
Expect "038 AC-21 Ctrl+S: the memo has what was typed" (Saved 3) "Zexport me"
Check "038 AC-21 Ctrl+S: the file is not made again" (-not (Test-Path $F))

# AC-23: a CP949 file is read, and saved as CP949 until it cannot hold the text.
Send-Keys "^5" 600; Send-Keys "^o" 0; [void](Dialog-Path $K); Send-Keys "{ENTER}" 800
Away; Full-Shot "f25-cp949.png"
Expect "038 AC-23 tab 5 is linked to k.txt" (Link-Path 5) $K
Expect "038 AC-23 the Korean text was read" (Tab 5) ([Text.Encoding]::GetEncoding(949).GetString($KBYTES).Replace($CRLF, $LF))
Send-Keys "^{END}" 200; Send-Keys "x" 300; Send-Keys "^s" 900
$now = [IO.File]::ReadAllBytes($K)
Check "038 AC-23 saved as CP949 again" (($now -join ",") -eq ((($KBYTES + [byte]0x78)) -join ","))
Send-Keys "^o" 0; [void](Dialog-Path $U); Send-Keys "{RIGHT}" 300; Send-Keys "{ENTER}" 800
Send-Keys "^s" 900; Away; Full-Shot "f26-not-cp949.png"
Send-Keys "{RIGHT}" 300; Send-Keys "{ENTER}" 800
Check "038 AC-23 'do not save': the file is still CP949" (([IO.File]::ReadAllBytes($K) -join ",") -eq ($now -join ","))
Send-Keys "^s" 900; Send-Keys "{ENTER}" 1000
$strict = New-Object Text.UTF8Encoding($false, $true)
$text = try { $strict.GetString([IO.File]::ReadAllBytes($K)) } catch { "<not utf-8>" }
Expect "038 AC-23 'save as UTF-8': the file is UTF-8 with all of the text" $text ([Text.Encoding]::GetEncoding(949).GetString($KBYTES) + "x" + [string][char]0x0E01)

# AC-14: files that are not text, and files that are too large.
Send-Keys "^4" 600; Send-Keys "^o" 0; [void](Dialog-Path $PIC)
Away; Full-Shot "f15-not-text.png"
Send-Keys "^o" 0; [void](Dialog-Path $BIG)
Away; Full-Shot "f16-too-large.png"
Expect "038 AC-14 nothing was linked" (Link-Path 4) ""
# A tab that never held anything has no file in the session folder.
Check "038 AC-14 nothing was put into the tab" ((Saved 4) -in "", "<missing>")

# AC-15: a locked tab.
Send-Keys "%l" 500; Send-Keys "^o" 0; Start-Sleep -Milliseconds 1200
Check "038 AC-15 Ctrl+O on a locked tab opens no dialog" (In-Front)
Click-Link; Start-Sleep -Milliseconds 1000
Check "038 AC-15 the link button on a locked tab opens no dialog" (In-Front)
Away; Full-Shot "f17-locked.png"
Send-Keys "%l" 500

# AC-10: links are remembered.
Send-Keys "^1" 600; Start-Sleep -Milliseconds 1500; Close-App
$ms = Start-App; "start again: $ms ms"; Park 1000 720
Away; Full-Shot "f18-restarted.png"
Expect "038 AC-10 tab 1 is linked to d.md after a restart" (Link-Path 1) $D
Expect "038 AC-10 tab 2 is linked to b.txt after a restart" (Link-Path 2) $B
Send-Keys "^{HOME}" 200; Send-Keys "R" 300; Send-Keys "^s" 900
Expect "038 AC-10 the tab shows the file and saves to it" (Text-Of $D) "RKfresh"
Start-Sleep -Milliseconds 1200; Close-App
Remove-Item $B
$ms = Start-App; "start with a linked file gone: $ms ms"; Park 1000 720
Away; Full-Shot "f19-file-gone.png"
Expect "038 AC-10 the tab whose file is gone is not linked" (Link-Path 2) ""
Expect "038 AC-10 it is a memo with the text the file had" (Tab 2) "bravo"
Expect "038 AC-10 the other link is kept" (Link-Path 1) $D

# AC-11: closing with unsaved changes asks.
Send-Keys "U" 400
[void]$script:p.CloseMainWindow(); Start-Sleep -Milliseconds 1200
Away; Full-Shot "f20-close-question.png"
Check "038 AC-11 the window is still open" (-not $script:p.HasExited)
Send-Keys "{ESC}" 800
[void]$script:p.CloseMainWindow(); Start-Sleep -Milliseconds 1000
$script:p.Refresh()
Check "038 AC-11 Esc: the window stays open" (-not $script:p.HasExited)
Send-Keys "{ESC}" 500
[void]$script:p.CloseMainWindow(); Start-Sleep -Milliseconds 1000
Send-Keys "{RIGHT}" 300; Send-Keys "{ENTER}" 300
Check "038 AC-11 'discard and close': the window closes" ($script:p.WaitForExit(6000))
Expect "038 AC-11 the file does not have the discarded change" (Text-Of $D) "RKfresh"

$ms = Start-App; "start: $ms ms"; Park 1000 720
Send-Keys "^{HOME}" 200; Send-Keys "V" 400
[void]$script:p.CloseMainWindow(); Start-Sleep -Milliseconds 1000
Send-Keys "{ENTER}" 300
Check "038 AC-11 'save and close': the window closes" ($script:p.WaitForExit(6000))
Expect "038 AC-11 the file has the change" (Text-Of $D) "VRKfresh"

if (-not $script:p.HasExited) { Close-App }
Hide-Backdrop