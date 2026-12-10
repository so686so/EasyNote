# Scenario (SPEC-040 AC-9, AC-10): > preview and > always on top show their state and switch;
# > save as and > unlink file on a linked tab.
# Results are read back from the saved tab text (Ctrl+S) and from session.json.
# Start through run.ps1. Takes the mouse and the keyboard for about a minute.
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
Expect "pre tab 5 is linked to a.md first" (Link-Path 5) $A
Run-Command "save as"; [void](Dialog-Path $D); Away; Full-Shot "r11-saved-as.png"
Expect "040 AC-9 > save as: linked to d.md" (Link-Path 5) $D
Check "040 AC-9 > save as: d.md has the text" ((Test-Path $D) -and ([IO.File]::ReadAllText($D) -ceq "alpha"))
Run-Command "unlink file"; Away; Full-Shot "r12-unlinked.png"
Expect "040 AC-9 > unlink file: not linked any more" (Link-Path 5) ""
Expect "040 AC-9 the file is untouched" ([IO.File]::ReadAllText($D)) "alpha"

Close-App; Hide-Backdrop
