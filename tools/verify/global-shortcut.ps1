# Scenario (SPEC-028): Win+Shift+N from another window brings EasyNote with the keyboard, and
# puts it away (minimized) when it has the keyboard. The other window is the black backdrop.
# The last part holds the key first, then starts the app again: a warning toast, once.
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")
Add-Type @'
using System; using System.Runtime.InteropServices;
public static class K {
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindow(string cls, string title);
  [DllImport("user32.dll")] public static extern bool RegisterHotKey(IntPtr h, int id, uint mods, uint vk);
  [DllImport("user32.dll")] public static extern bool UnregisterHotKey(IntPtr h, int id);
  delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc cb, IntPtr l);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, System.Text.StringBuilder s, int n);
  // The other top-level window of the app whose title starts with "EasyNote " (the preview).
  public static IntPtr Other(uint pid, IntPtr main) {
    IntPtr found = IntPtr.Zero;
    EnumWindows((h, l) => {
      uint p; GetWindowThreadProcessId(h, out p);
      if (p != pid || h == main) return true;
      var s = new System.Text.StringBuilder(200); GetWindowText(h, s, 200);
      if (s.ToString().StartsWith("EasyNote ")) { found = h; return false; }
      return true;
    }, IntPtr.Zero);
    return found;
  }
}
'@
$LF = [string][char]10
Seed-Tab 1 ("# global shortcut" + $LF + "first line")

# Win+Shift+N, as a person presses it (Win is an extended key). $repeats: extra N downs while
# held, as the key repeat of a held key sends them.
function Hotkey($repeats = 0) {
  [K]::keybd_event(0x5B, 0x5B, 1, [UIntPtr]::Zero); [K]::keybd_event(0x10, 0x2A, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 40
  [K]::keybd_event(0x4E, 0x31, 0, [UIntPtr]::Zero)
  for ($i = 0; $i -lt $repeats; $i++) { Start-Sleep -Milliseconds 60; [K]::keybd_event(0x4E, 0x31, 0, [UIntPtr]::Zero) }
  Start-Sleep -Milliseconds 40
  [K]::keybd_event(0x4E, 0x31, 2, [UIntPtr]::Zero); [K]::keybd_event(0x10, 0x2A, 2, [UIntPtr]::Zero); [K]::keybd_event(0x5B, 0x5B, 3, [UIntPtr]::Zero)
  Start-Sleep -Milliseconds 700
}
function Main { $script:p.MainWindowHandle }
function Minimized { [K]::IsIconic((Main)) }
function Preview-Shown { $h = [K]::Other([uint32]$script:p.Id, (Main)); ($h -ne [IntPtr]::Zero) -and [W]::IsWindowVisible($h) -and -not [K]::IsIconic($h) }
# The first opening makes the window and is slow (as in preview.ps1): wait for it.
function Wait-Preview([bool]$shown, $ms) {
  $sw = [Diagnostics.Stopwatch]::StartNew()
  while ($sw.ElapsedMilliseconds -lt $ms) { if ((Preview-Shown) -eq $shown) { break }; Start-Sleep -Milliseconds 20 }
  $t = $sw.ElapsedMilliseconds; Start-Sleep -Milliseconds 300; "  preview shown=$shown after $t ms"
}
function Backdrop-Front { [W]::Front($script:backdrop.Handle); Start-Sleep -Milliseconds 400; [W]::GetForegroundWindow() -eq $script:backdrop.Handle }
# Types into whatever has the keyboard (no bringing to the front first, unlike Send-Keys).
function Type-Now($text) { [Windows.Forms.SendKeys]::SendWait($text); Start-Sleep -Milliseconds 300 }
function Saved { Send-Keys "^s" 500; Tab 1 }
function Scale { [W]::GetDpiForWindow((Main)) / 96.0 }
function Client { $c = New-Object W+RECT; [void][W]::GetClientRect((Main), [ref]$c); $s = Scale; @{ W = $c.R / $s; H = $c.B / $s } }
function Grab {
  $c = New-Object W+RECT; [void][W]::GetClientRect((Main), [ref]$c)
  $o = New-Object W+POINT; [void][W]::ClientToScreen((Main), [ref]$o)
  $bmp = New-Object Drawing.Bitmap $c.R, $c.B
  $g = [Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen($o.X, $o.Y, 0, 0, $bmp.Size); $g.Dispose()
  $bmp
}
# Orange pixels in the left edge of the bottom left toast (as in mode-hints.ps1).
function Toast-Orange {
  $bmp = Grab; $s = Scale; $H = (Client).H; $n = 0
  for ($y = [int](($H - 95) * $s); $y -lt [int](($H - 40) * $s); $y++) { for ($x = [int](16 * $s); $x -lt [int](24 * $s); $x++) {
    $c = $bmp.GetPixel($x, $y); $hue = $c.GetHue()
    if ($c.GetSaturation() -ge 0.22 -and $c.GetBrightness() -ge 0.2 -and $c.GetBrightness() -le 0.85 -and $hue -ge 15 -and $hue -le 45) { $n++ }
  } }
  $bmp.Dispose(); $n -ge 4
}

Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }
Send-Keys "^{END}" 300
Check "028 AC-4 no warning toast when the key is free" (-not (Toast-Orange))

# AC-2: behind another window: brought to the front with the keyboard, not minimized.
Check "pre the other window has the keyboard" (Backdrop-Front)
Hotkey; Full-Shot "g1-brought.png"
Check "028 AC-2 behind another window: in front again" (In-Front)
Check "028 AC-2 not minimized" (-not (Minimized))
Type-Now "A"
Check "028 AC-2 typed text went to the cursor" ((Saved).EndsWith("first lineA"))

# AC-3: in front with the keyboard: minimized, the window used before has the keyboard.
Check "pre the other window has the keyboard again" (Backdrop-Front)
Hotkey
Check "pre brought again" (In-Front)
Hotkey
Check "028 AC-3 in front with the keyboard: minimized" (Minimized)
Check "028 AC-3 the window used before has the keyboard" ([W]::GetForegroundWindow() -eq $script:backdrop.Handle)

# AC-1: minimized: back, in front, typing goes to the cursor.
Hotkey; Full-Shot "g2-restored.png"
Check "028 AC-1 minimized: back and not minimized" (-not (Minimized))
Check "028 AC-1 in front" (In-Front)
Type-Now "B"
Check "028 AC-1 typed text went to the cursor" ((Saved).EndsWith("first lineAB"))

# AC-3: the preview goes away and comes back with the window.
Send-Keys "^'" 100
Wait-Preview $true 6000
Check "pre the preview is open" (Preview-Shown)
[W]::Front((Main)); Start-Sleep -Milliseconds 400
Hotkey
Check "028 AC-3 minimized with the preview open" (Minimized)
Check "028 AC-3 the preview went away with it" (-not (Preview-Shown))
Hotkey
Wait-Preview $true 3000
Full-Shot "g4-preview-back.png"
Check "028 AC-3 the preview came back with it" (Preview-Shown)
Send-Keys "^'" 800

# AC-5: held down (N sent again and again): changed once only.
[W]::Front((Main)); Start-Sleep -Milliseconds 400
Hotkey 6
Check "028 AC-5 held down from the front: minimized once (not back again)" (Minimized)
Hotkey 6
Check "028 AC-5 held down again: back once (not minimized again)" (-not (Minimized))
Close-App

# AC-4: another program holds the key: a warning toast once, the app works as usual.
$held = [K]::RegisterHotKey([IntPtr]::Zero, 77, 0x400C, 0x4E)
Check "pre the scenario holds Win+Shift+N" $held
$ms = Start-App; "start: $ms ms"; Park 1000 720
Start-Sleep -Milliseconds 500; Full-Shot "g3-taken.png"
Check "028 AC-4 the key is taken: an orange toast" (Toast-Orange)
Send-Keys "^{END}" 200; Send-Keys "C" 300
Check "028 AC-4 the app works as usual" ((Saved).EndsWith("first lineABC"))
if ($held) { [void][K]::UnregisterHotKey([IntPtr]::Zero, 77) }
Close-App; Hide-Backdrop
