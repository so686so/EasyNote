# Scenario (remaining checks, 2026-12-09): the palette and the commands behind ">".
#   SPEC-005 AC-10 (wrap around), AC-11 (Ctrl+/ closes, Esc with the find box open), AC-15 (Esc ends
#   the Tab stops of a link), AC-16 (Tab in a link that was already there indents)
#   SPEC-006 AC-2 (one Ctrl+Z takes a result away), SPEC-008 AC-20 (one Ctrl+Z takes a | column away)
#   SPEC-040 AC-9 (> save as, > unlink file on a linked tab), AC-10 (> preview, > always on top)
# Results are read back from the saved tab text (Ctrl+S) and from session.json.
# Start through run.ps1. Takes the mouse and the keyboard for about three minutes.
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")
$LF = [string][char]10
$plain = New-Object Text.UTF8Encoding($false)
function Lines { $args -join $LF }
function Away { [void][W]::SetCursorPos(1300, 950); Start-Sleep -Milliseconds 300 }
function Saved($n) { Send-Keys "^s" 500; Tab $n }
function Expect($label, $actual, $expected) {
  $ok = $actual -ceq $expected
  Check $label $ok
  if (-not $ok) { "  got: $actual"; "  expected: $expected" }
}
function Palette { Send-Keys "^/" 600 }
function Session { Start-Sleep -Milliseconds 1600; [IO.File]::ReadAllText((Join-Path $dir "session.json")) | ConvertFrom-Json }
function Link-Path($n) { $l = ((Session).tabs | Where-Object { $_.id -eq $n }).link; if ($l) { $l.path } else { "" } }
function System-Palette { Send-Keys "^+p" 600 }
function Run-Command($name) { System-Palette; Send-Keys $name 500; Send-Keys "{ENTER}" 700 }

# The pixels of a strip at the top right of the text area, where the find box shows (CSS px).
function Find-Strip {
  $h = $script:p.MainWindowHandle
  $c = New-Object W+RECT; [void][W]::GetClientRect($h, [ref]$c)
  $o = New-Object W+POINT; [void][W]::ClientToScreen($h, [ref]$o); $s = [W]::GetDpiForWindow($h) / 96.0
  $w = [int](360 * $s); $hh = [int](26 * $s)
  $bmp = New-Object Drawing.Bitmap $w, $hh
  $g = [Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen([int]($o.X + $c.R - $w - 10 * $s), [int]($o.Y + 36 * $s), 0, 0, $bmp.Size); $g.Dispose()
  $sum = 0; for ($x = 0; $x -lt $w; $x += 3) { for ($y = 0; $y -lt $hh; $y += 3) { $px = $bmp.GetPixel($x, $y); $sum += $px.R + $px.G + $px.B } }
  $bmp.Dispose(); $sum
}

# The file dialog of file-link.ps1: the path goes straight into the file name box.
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
function Dialog-Path($path) {
  Start-Sleep -Milliseconds 1500
  if (In-Front) {
    [Windows.Forms.SendKeys]::SendWait("{TAB}"); Start-Sleep -Milliseconds 200
    [Windows.Forms.SendKeys]::SendWait("{ENTER}"); Start-Sleep -Milliseconds 1500
  }
  if (In-Front) { "  no dialog appeared for $path"; return $false }
  $box = [Dlg]::Fill($path); Start-Sleep -Milliseconds 400
  if ($box -ne "Edit") { "  the file name box did not have the keyboard ($box) for $path" }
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
$work = Join-Path $ShotDir "palette-files"
Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force $work | Out-Null
$A = Join-Path $work "a.md"; $D = Join-Path $work "d.md"
[IO.File]::WriteAllText($A, "alpha", $plain)

Seed-Tab 1 ""
Seed-Tab 2 "[a](b)"
Seed-Tab 3 (Lines "| a | b |" "| --- | --- |" "| c | d |")
Seed-Tab 4 ""

Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }
Away

"--- SPEC-005 AC-10: Up on the first item goes to the last (지금), Down on the last to the first (표) ---"
Palette; Send-Keys "{UP}" 300; Away; Full-Shot "r1-up-wraps.png"; Send-Keys "{ENTER}" 600
$t = Saved 1
Check "005 AC-10 Up from the first item: the last (date and time) ($t)" ($t -match '^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$')
Send-Keys "^a" 200; Send-Keys "{DEL}" 300
Palette; Send-Keys "{DOWN}{DOWN}{DOWN}{DOWN}" 400; Send-Keys "{ENTER}" 600
$t = Saved 1
Check "005 AC-10 Down four times: back on the first item (table)" ($t.StartsWith("|"))
Send-Keys "^a" 200; Send-Keys "{DEL}" 300

"--- SPEC-005 AC-11: Ctrl+/ closes and keeps the selection; Esc with the find box open ---"
Send-Keys "abc def" 300; Send-Keys "^+{LEFT}" 300
Palette; Send-Keys "^/" 600; Send-Keys "X" 300
Expect "005 AC-11 Ctrl+/ closed it, the selection was kept (X replaced def)" (Saved 1) "abc X"
$closed = Find-Strip
Send-Keys "^f" 600; Send-Keys "abc" 400; Away
# Back into the text with the find box still open (Alt+Enter would select; a click is plain).
$h = $script:p.MainWindowHandle; $o = New-Object W+POINT; [void][W]::ClientToScreen($h, [ref]$o); $s = [W]::GetDpiForWindow($h) / 96.0
[void][W]::SetCursorPos([int]($o.X + 400 * $s), [int]($o.Y + 45 * $s)); Start-Sleep -Milliseconds 200
[W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 60; [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 400
Send-Keys "{END}" 200; Away
# Measured with the focus back in the text (a focused find field has a blue border).
$open = Find-Strip
Palette; Full-Shot "r2-palette-over-find.png"; Send-Keys "{ESC}" 600; Away
$after = Find-Strip
Full-Shot "r3-after-esc.png"
"  strip: closed $closed, open $open, after Esc $after"
Check "005 AC-11 the find box changed the strip (the check can tell)" ([math]::Abs($open - $closed) -gt 2000)
Check "005 AC-11 one Esc closed only the palette: the find box is still open" ([math]::Abs($after - $open) -lt [math]::Abs($after - $closed))
Send-Keys "Y" 300
Expect "005 AC-11 the cursor is where it was" (Saved 1) "abc XY"
Send-Keys "{ESC}" 500

"--- SPEC-005 AC-15: Esc ends the Tab stops of a link put in by the palette ---"
Send-Keys "^2" 600; Send-Keys "^{END}" 200; Send-Keys "{ENTER}" 200
Palette; Send-Keys "{DOWN}" 300; Send-Keys "{ENTER}" 600
Send-Keys "t" 200; Send-Keys "{TAB}" 300; Send-Keys "u" 200; Away; Full-Shot "r4-link-hint.png"
Send-Keys "{ESC}" 500; Away; Full-Shot "r5-hint-gone.png"
Send-Keys "{TAB}" 300; Send-Keys "!" 300
Expect "005 AC-15 after Esc, Tab indents in place (no jump out of the link)" (Saved 2) (Lines "[a](b)" "[t](u    !)")
"--- SPEC-005 AC-16: Tab in a link that was already there indents ---"
Send-Keys "^{HOME}" 200; Send-Keys "{RIGHT}{RIGHT}{RIGHT}{RIGHT}{RIGHT}" 300; Send-Keys "{TAB}" 300; Send-Keys "?" 300
Expect "005 AC-16 Tab in [a](b) indents" (Saved 2) (Lines "[a](b    ?)" "[t](u    !)")

"--- SPEC-006 AC-2: one Ctrl+Z takes the result away ---"
Send-Keys "^4" 600; Send-Keys "x " 300
Palette; Send-Keys "{(}2{+}3{)}*4" 500; Send-Keys "{ENTER}" 600
Expect "006 AC-2 the result went in" (Saved 4) "x 20"
Send-Keys "^z" 500
Expect "006 AC-2 one Ctrl+Z takes it away" (Saved 4) "x "

"--- SPEC-008 AC-20: one Ctrl+Z takes the | and its column away ---"
Send-Keys "^3" 600; Send-Keys "^{HOME}" 300; Send-Keys "{END}" 300; Send-Keys "{LEFT}" 200; Send-Keys "|" 500
$t = Saved 3
Check "008 AC-20 | in the header added a column" ((($t -split $LF)[1] -split '\|').Count -eq 5)
Send-Keys "^z" 500
Expect "008 AC-20 one Ctrl+Z: back to the table as it was" (Saved 3) (Lines "| a | b |" "| --- | --- |" "| c | d |")

"--- SPEC-040 AC-10: > preview and > always on top show their state and switch ---"
System-Palette; Send-Keys "preview" 500; Away; Full-Shot "r6-preview-off.png"; Send-Keys "{ENTER}" 1500
Check "040 AC-10 > preview opens the preview" ((Session).settings.preview.open -eq $true)
[W]::Front($script:p.MainWindowHandle); Start-Sleep -Milliseconds 500
System-Palette; Send-Keys "preview" 500; Away; Full-Shot "r7-preview-on.png"; Send-Keys "{ENTER}" 1200
Check "040 AC-10 > preview again closes it" ((Session).settings.preview.open -eq $false)
System-Palette; Send-Keys "always" 500; Away; Full-Shot "r8-ontop-off.png"; Send-Keys "{ENTER}" 800
Check "040 AC-10 > always on top turns it on" ((Session).settings.alwaysOnTop -eq $true)
System-Palette; Send-Keys "always" 500; Away; Full-Shot "r9-ontop-on.png"; Send-Keys "{ENTER}" 800
Check "040 AC-10 > always on top again turns it off" ((Session).settings.alwaysOnTop -eq $false)

"--- SPEC-040 AC-9: > save as and > unlink file on a linked tab ---"
Send-Keys "^5" 600
Send-Keys "^o" 0; [void](Dialog-Path $A); Away; Full-Shot "r10-open-choices.png"; Send-Keys "{ENTER}" 900
Expect "040 AC-9 tab 5 is linked to a.md first" (Link-Path 5) $A
Run-Command "save as"; [void](Dialog-Path $D); Away; Full-Shot "r11-saved-as.png"
Expect "040 AC-9 > save as: linked to d.md" (Link-Path 5) $D
Check "040 AC-9 > save as: d.md has the text" ((Test-Path $D) -and ([IO.File]::ReadAllText($D) -ceq "alpha"))
Run-Command "unlink file"; Away; Full-Shot "r12-unlinked.png"
Expect "040 AC-9 > unlink file: not linked any more" (Link-Path 5) ""
Expect "040 AC-9 the file is untouched" ([IO.File]::ReadAllText($D)) "alpha"

Close-App; Hide-Backdrop
