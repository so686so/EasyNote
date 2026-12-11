# Not a check: takes the pictures of the help (SPEC-013 3.4) as docs/HELP-SHOTS.md defines them.
# Each picture below is one "####" entry of that document, under the same id; when the two
# differ, the document is right. Start through run.ps1 like a scenario:
#   run.ps1 tools\verify\help-shots.ps1 [output folder]
#   with $env:HELP_SHOTS = "2.1" (a category) or "line.move,line.copy" (pictures); all when unset.
# Every picture starts from a fresh app with its own text (the notes folder is the test one).
# The GIFs and sizes.json land in the output folder; they are copied to src/help/gifs by hand
# after a look (HELP-SHOTS.md 3).
# -List: the file with the Shot blocks (readme-shots.ps1 gives its own).
param([string]$Exe, [string]$ShotDir, [string]$List = "help-shots-list.ps1")
. (Join-Path $PSScriptRoot "lib.ps1")
. (Join-Path $PSScriptRoot "gif.ps1")
Add-Type @'
using System; using System.Text; using System.Runtime.InteropServices;
public static class K {
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  public static void Down(byte vk, byte scan) { keybd_event(vk, scan, 0, UIntPtr.Zero); }
  public static void Up(byte vk, byte scan) { keybd_event(vk, scan, 2, UIntPtr.Zero); }
  public static void Press(byte vk, byte scan) { Down(vk, scan); System.Threading.Thread.Sleep(40); Up(vk, scan); }
}
// Text typed as characters (not keys): goes past the input method, so 한글 lands as it is.
public static class U {
  [StructLayout(LayoutKind.Explicit, Size = 40)] struct INPUT {
    [FieldOffset(0)] public uint type; [FieldOffset(8)] public ushort vk; [FieldOffset(10)] public ushort scan;
    [FieldOffset(12)] public uint flags; [FieldOffset(16)] public uint time; [FieldOffset(24)] public IntPtr extra;
  }
  [DllImport("user32.dll")] static extern uint SendInput(uint n, INPUT[] inputs, int size);
  public static void Char(char c) {
    var i = new INPUT[2];
    i[0].type = 1; i[0].scan = c; i[0].flags = 4;
    i[1].type = 1; i[1].scan = c; i[1].flags = 6;
    SendInput(2, i, 40);
  }
}
public static class P {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc cb, IntPtr l);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out RECT r, int size);
  // The preview window: the other visible window of the app whose title starts with "EasyNote ".
  public static IntPtr Other(uint pid, IntPtr main) {
    IntPtr found = IntPtr.Zero;
    EnumWindows((h, l) => {
      uint p; GetWindowThreadProcessId(h, out p);
      if (p != pid || h == main || !IsWindowVisible(h)) return true;
      var s = new StringBuilder(200); GetWindowText(h, s, 200);
      if (s.ToString().StartsWith("EasyNote ")) { found = h; return false; }
      return true;
    }, IntPtr.Zero);
    return found;
  }
  public static RECT Frame(IntPtr h) { RECT r; DwmGetWindowAttribute(h, 9, out r, 16); return r; }
}
'@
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

$LF = [string][char]10
$plain = New-Object Text.UTF8Encoding($false)
$frameDir = Join-Path $ShotDir "frames"
$files = Join-Path $ShotDir "files"
New-Item -ItemType Directory -Force $frameDir, $files | Out-Null
$sizesFile = Join-Path $ShotDir "sizes.json"
$script:sizes = [ordered]@{}
if (Test-Path $sizesFile) { (Get-Content $sizesFile -Raw | ConvertFrom-Json).PSObject.Properties | ForEach-Object { $script:sizes[$_.Name] = @($_.Value) } }
$script:report = New-Object Collections.ArrayList

# --- What to take (HELP_SHOTS) ---
$want = if ($env:HELP_SHOTS) { $env:HELP_SHOTS -split "," | ForEach-Object { $_.Trim() } } else { @() }
# HELP_SHOTS_DONE: the pictures a run cut by the pause button of the board had taken (run.ps1 sets it).
$taken = if ($env:HELP_SHOTS_DONE) { $env:HELP_SHOTS_DONE -split "," } else { @() }
function Want($category, $id) { ($taken -notcontains $id) -and ((-not $want.Count) -or ($want -contains $category) -or ($want -contains $id)) }

# --- The app ---
function Main { $script:p.MainWindowHandle }
function Scale { [W]::GetDpiForWindow((Main)) / 96.0 }
function Origin { $o = New-Object W+POINT; [void][W]::ClientToScreen((Main), [ref]$o); $o }
function Away { [void][W]::SetCursorPos(1880, 1000); Start-Sleep -Milliseconds 200 }
function Lines { $args -join $LF }
# A fresh app: the given tabs (number = text), the window at 20,20 with a client area w x h.
function Fresh($tabs, $w = 640, $h = 440, $session = $null) {
  if ($script:p -and -not $script:p.HasExited) { Stop-Process -Id $script:p.Id -Force; $script:p.WaitForExit(5000) | Out-Null; Start-Sleep -Milliseconds 400 }
  Get-Process easynote -ErrorAction SilentlyContinue | Stop-Process -Force
  if (Test-Path $dir) { Remove-Item $dir -Recurse -Force }
  New-Item -ItemType Directory -Force $dir | Out-Null
  foreach ($n in $tabs.Keys) { Seed-Tab $n $tabs[$n] }
  if ($session) { [IO.File]::WriteAllText((Join-Path $dir "session.json"), $session, $plain) }
  [void](Start-App)
  Fit $w $h
  Away
  if (-not (In-Front)) { [W]::Front((Main)); Start-Sleep -Milliseconds 400 }
  Start-Sleep -Milliseconds 400
}
# Sizes the window so that its client area is w x h CSS px (Park sizes the outer window).
function Fit($w, $h) {
  $u = Scale
  $r = New-Object W+RECT; [void][W]::GetWindowRect((Main), [ref]$r)
  $c = New-Object W+RECT; [void][W]::GetClientRect((Main), [ref]$c)
  $dw = ($r.R - $r.L) - $c.R; $dh = ($r.B - $r.T) - $c.B
  [void][W2]::MoveWindow((Main), 20, 20, [int]($w * $u) + $dw, [int]($h * $u) + $dh, $true)
  Start-Sleep -Milliseconds 500
}
function Client { $c = New-Object W+RECT; [void][W]::GetClientRect((Main), [ref]$c); $s = Scale; @{ W = $c.R / $s; H = $c.B / $s } }
# Cursor to line:column (1-based, a column counts characters).
function Cursor($line, $col = 1) {
  Send-Keys "^{HOME}" 120
  if ($line -gt 1) { Send-Keys "{DOWN $($line - 1)}" 120 }
  Send-Keys "{HOME}" 80
  if ($col -gt 1) { Send-Keys "{RIGHT $($col - 1)}" 120 }
}
function Select-Right($n) { Send-Keys "+{RIGHT $n}" 200 }
function Clip($text) { [Windows.Forms.Clipboard]::SetText($text.Replace("`r`n", "`n")); Start-Sleep -Milliseconds 150 }
function Screen-Of($x, $y) { $o = Origin; $u = Scale; @{ X = [int]($o.X + $x * $u); Y = [int]($o.Y + $y * $u) } }
# Line k of the text: the middle of it, in CSS px from the top of the client area.
function Line-Y($k) { 45 + 21 * ($k - 1) }

# --- Pictures ---
# The part of the screen the frames are taken from: CSS px of the client area, or -Screen
# for physical screen pixels.
function Begin($id, $x, $y, $w, $h, $kb, [switch]$Mouse, [switch]$Screen, $corner = "br", $half = $false) {
  if ($Screen) { $script:reg = @{ X = $x; Y = $y; W = $w; H = $h } }
  else { $o = Origin; $u = Scale; $script:reg = @{ X = [int]($o.X + $x * $u); Y = [int]($o.Y + $y * $u); W = [int]($w * $u); H = [int]($h * $u) } }
  $script:shot = @{ id = $id; files = (New-Object Collections.ArrayList); delays = (New-Object Collections.ArrayList); kb = $kb; css = @($w, $h); half = $half }
  if ($Screen) { $u = Scale; $script:shot.css = @([int]($w / $u), [int]($h / $u)) }
  if ($half) { $script:shot.css = @([int]($script:shot.css[0] / 2), [int]($script:shot.css[1] / 2)) }
  $script:mouse = [bool]$Mouse; $script:corner = $corner
  $script:cap = $null; $script:capLeft = 0; $script:hold = $null; $script:clickMark = $null; $script:masks = @(); $script:laser = $false; $script:trail = New-Object Collections.ArrayList
  $script:band = 0; $script:bandTop = $null; $script:pulse = $null; $script:pressed = $false
  Get-ChildItem $frameDir -Filter "$id-*.png" -ErrorAction SilentlyContinue | Remove-Item
}
# The key label in boxes: modifiers in the mode colour (HELP-SHOTS.md 1.4).
function Draw-Keys($g, $label, $u) {
  $parts = [regex]::Split($label, '\+(?!$)')
  $font = New-Object Drawing.Font "Consolas", ([single](11 * $u)), ([Drawing.FontStyle]::Bold), ([Drawing.GraphicsUnit]::Pixel)
  $pad = 5 * $u; $gap = 3 * $u; $bh = 18 * $u; $m = 6 * $u
  $widths = $parts | ForEach-Object { $g.MeasureString($_, $font).Width + $pad }
  $total = ($widths | Measure-Object -Sum).Sum + $gap * ($parts.Count - 1) + 2 * $gap
  $r = $script:reg
  $x = if ($script:corner -like "*r") { $r.W - $m - $total } else { $m }
  $y = if ($script:corner -like "b*") { $r.H - $m - $bh - 2 * $gap } else { $m }
  $back = New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb(178, 0, 0, 0))
  $g.FillRectangle($back, [single]$x, [single]$y, [single]$total, [single]($bh + 2 * $gap))
  $cx = $x + $gap
  for ($i = 0; $i -lt $parts.Count; $i++) {
    $mod = $parts[$i] -in @("Ctrl", "Shift", "Alt", "Win")
    $color = if ($mod) { [Drawing.Color]::FromArgb(55, 148, 255) } else { [Drawing.Color]::White }
    $pen = New-Object Drawing.Pen ([Drawing.Color]::FromArgb(110, 110, 110)), ([single]$u)
    $g.FillRectangle((New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb(51, 51, 51))), [single]$cx, [single]($y + $gap), [single]$widths[$i], [single]$bh)
    $g.DrawRectangle($pen, [single]$cx, [single]($y + $gap), [single]$widths[$i], [single]$bh)
    $sz = $g.MeasureString($parts[$i], $font)
    $g.DrawString($parts[$i], $font, (New-Object Drawing.SolidBrush $color), [single]($cx + ($widths[$i] - $sz.Width) / 2), [single]($y + $gap + ($bh - $sz.Height) / 2))
    $cx += $widths[$i] + $gap
  }
}
function Frame($ms) {
  $r = $script:reg; $u = Scale
  # $script:band (README main picture): a strip of that many CSS px drawn by Draw-Band. Under the
  # picture, or over it when $script:bandTop (px from the top of the picture) is set.
  $bandPx = [int]($script:band * $u)
  $under = if ($null -eq $script:bandTop) { $bandPx } else { 0 }
  $bmp = New-Object Drawing.Bitmap $r.W, ($r.H + $under)
  $g = [Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen($r.X, $r.Y, 0, 0, (New-Object Drawing.Size $r.W, $r.H))
  $g.SmoothingMode = 'AntiAlias'; $g.TextRenderingHint = 'AntiAliasGridFit'
  # Covered places (Mask): filled with the colour just left of them, so that the user's own
  # paths or names never reach a picture (HELP-SHOTS.md 1.5).
  foreach ($m in $script:masks) {
    $mx = [int]($m[0] * $u); $my = [int]($m[1] * $u)
    $fill = $bmp.GetPixel([math]::Max(0, $mx - [int](6 * $u)), [math]::Min($r.H - 1, $my + [int]($m[3] * $u / 2)))
    $g.FillRectangle((New-Object Drawing.SolidBrush $fill), $mx, $my, [int]($m[2] * $u), [int]($m[3] * $u))
  }
  $c = [Windows.Forms.Cursor]::Position; $px = $c.X - $r.X; $py = $c.Y - $r.Y
  if ($script:clickMark) {
    $pen = New-Object Drawing.Pen ([Drawing.Color]::FromArgb(55, 148, 255)), ([single](2 * $u))
    $rad = 8 * $u
    $g.DrawEllipse($pen, [single]($px - $rad), [single]($py - $rad), [single](2 * $rad), [single](2 * $rad))
    if ($script:clickMark -eq "R") {
      $f = New-Object Drawing.Font "Segoe UI", ([single](9 * $u)), ([Drawing.FontStyle]::Bold), ([Drawing.GraphicsUnit]::Pixel)
      $g.DrawString("R", $f, (New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb(55, 148, 255))), [single]($px - $rad - 10 * $u), [single]($py - $rad - 6 * $u))
    }
    $script:clickMark = $null
  }
  # $script:pulse (a radius in CSS px, an opacity): a click shown large, a filled disc with a ring, for one frame.
  # $script:pressed: a ring that stays while the button is held (a drag).
  if ($script:pulse) {
    $rad = $script:pulse[0] * $u; $a = $script:pulse[1]
    $g.FillEllipse((New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb([int](90 * $a), 255, 214, 10))), [single]($px - $rad), [single]($py - $rad), [single](2 * $rad), [single](2 * $rad))
    $g.DrawEllipse((New-Object Drawing.Pen ([Drawing.Color]::FromArgb([int](255 * $a), 255, 214, 10)), ([single](3 * $u))), [single]($px - $rad), [single]($py - $rad), [single](2 * $rad), [single](2 * $rad))
    $script:pulse = $null
  }
  if ($script:pressed) {
    $rad = 13 * $u
    $g.FillEllipse((New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb(70, 255, 214, 10))), [single]($px - $rad), [single]($py - $rad), [single](2 * $rad), [single](2 * $rad))
    $g.DrawEllipse((New-Object Drawing.Pen ([Drawing.Color]::FromArgb(255, 255, 214, 10)), ([single](2.5 * $u))), [single]($px - $rad), [single]($py - $rad), [single](2 * $rad), [single](2 * $rad))
  }
  # $script:laser (README pictures): the pointer as a laser dot, with the way it came fading behind it.
  if ($script:laser) {
    [void]$script:trail.Add(@($px, $py)); while ($script:trail.Count -gt 7) { $script:trail.RemoveAt(0) }
    $n = $script:trail.Count
    for ($i = 1; $i -lt $n; $i++) {
      $a = $script:trail[$i - 1]; $b = $script:trail[$i]
      $pen = New-Object Drawing.Pen ([Drawing.Color]::FromArgb([int](200 * $i / $n), 255, 60, 60)), ([single]((1.5 + 3.5 * $i / $n) * $u))
      $pen.StartCap = 'Round'; $pen.EndCap = 'Round'
      $g.DrawLine($pen, [single]$a[0], [single]$a[1], [single]$b[0], [single]$b[1])
    }
    foreach ($ring in @(@(13, 50), @(9, 95), @(5, 255))) {
      $rad = $ring[0] * $u
      $g.FillEllipse((New-Object Drawing.SolidBrush ([Drawing.Color]::FromArgb($ring[1], 255, 50, 50))), [single]($px - $rad), [single]($py - $rad), [single](2 * $rad), [single](2 * $rad))
    }
  }
  if ($script:mouse) {
    $shape = @(@(0, 0), @(0, 16), @(4, 12), @(7, 18), @(9, 17), @(6, 11), @(11, 11)) | ForEach-Object { New-Object Drawing.PointF ([single]($px + $_[0] * $u)), ([single]($py + $_[1] * $u)) }
    $g.FillPolygon([Drawing.Brushes]::White, [Drawing.PointF[]]$shape)
    $g.DrawPolygon((New-Object Drawing.Pen ([Drawing.Color]::Black), ([single](1.2 * $u))), [Drawing.PointF[]]$shape)
  }
  $label = if ($script:hold) { $script:hold } elseif ($script:capLeft -gt 0) { $script:cap } else { $null }
  if ($bandPx) { Draw-Band $g $r $u $bandPx $label } elseif ($label) { Draw-Keys $g $label $u }
  if (-not $script:hold -and $script:capLeft -gt 0) { $script:capLeft -= $ms }
  $g.Dispose()
  $s = $script:shot
  $f = Join-Path $frameDir ("{0}-{1:000}.png" -f $s.id, $s.files.Count)
  if ($s.half) { $small = New-Object Drawing.Bitmap $bmp, ([int]($bmp.Width / 2)), ([int]($bmp.Height / 2)); $small.Save($f); $small.Dispose() } else { $bmp.Save($f) }
  $bmp.Dispose()
  [void]$s.files.Add($f); [void]$s.delays.Add([int][math]::Max(2, [math]::Round($ms / 10)))
}
# Covers a place of the picture (CSS px from the picture's top left) in the frames that follow;
# Unmask stops it.
function Mask($x, $y, $w, $h) { $script:masks += ,@($x, $y, $w, $h) }
function Unmask { $script:masks = @() }
# Frame-taking steps (HELP-SHOTS.md 1.3).
function Hold($ms = 600) { Frame $ms }
function Wait($ms) { Start-Sleep -Milliseconds $ms }
# A key (SendKeys syntax) and the label of its key tag.
function Key($keys, $label, $ms = 500) {
  Send-Keys $keys 300
  $script:cap = $label; $script:capLeft = 600
  Frame $ms
}
# A key sent with keybd_event (for keys SendKeys cannot hold, or a lone Ctrl).
function Tap($vk, $scan, $label, $ms = 500) {
  [K]::Press($vk, $scan); Start-Sleep -Milliseconds 300
  $script:cap = $label; $script:capLeft = 600
  Frame $ms
}
function Type-Char($ch) {
  if ([int][char]$ch -lt 128) {
    $k = [string]$ch; if ('+^%~(){}[]'.Contains($k)) { $k = "{$k}" }
    [Windows.Forms.SendKeys]::SendWait($k)
  } else { [U]::Char($ch) }
  Start-Sleep -Milliseconds 70
}
# Text typed character by character, a frame every two characters.
function Typ($text, $every = 2) {
  if (-not (In-Front)) { [W]::Front((Main)); Start-Sleep -Milliseconds 400 }
  $i = 0
  foreach ($ch in $text.ToCharArray()) {
    Type-Char $ch; $i++
    if ($i % $every -eq 0 -and $i -lt $text.Length) { Start-Sleep -Milliseconds 60; Frame 120 }
  }
  Start-Sleep -Milliseconds 150; Frame 400
}
# Text typed without frames (getting ready).
function Put($text) { foreach ($ch in $text.ToCharArray()) { Type-Char $ch } ; Start-Sleep -Milliseconds 200 }
function Move-To($x, $y, $ms = 80) { $s = Screen-Of $x $y; [void][W]::SetCursorPos($s.X, $s.Y); Start-Sleep -Milliseconds 120; Frame $ms }
# Moves in steps, a frame each.
function Glide($x, $y, $steps = 4) {
  $c = [Windows.Forms.Cursor]::Position; $t = Screen-Of $x $y
  for ($i = 1; $i -le $steps; $i++) { [void][W]::SetCursorPos([int]($c.X + ($t.X - $c.X) * $i / $steps), [int]($c.Y + ($t.Y - $c.Y) * $i / $steps)); Start-Sleep -Milliseconds 40; Frame 60 }
}
function Down { [W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero) }
function Up { [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero) }
function Click-F($ms = 400) { Down; Start-Sleep -Milliseconds 50; Up; Start-Sleep -Milliseconds 250; $script:clickMark = "L"; Frame $ms }
function Double-F($ms = 400) { Down; Up; Start-Sleep -Milliseconds 60; Down; Up; Start-Sleep -Milliseconds 300; $script:clickMark = "L"; Frame $ms }
function Click-At($x, $y) { $s = Screen-Of $x $y; [void][W]::SetCursorPos($s.X, $s.Y); Start-Sleep -Milliseconds 150; Down; Start-Sleep -Milliseconds 50; Up; Start-Sleep -Milliseconds 400 }
# Held down while the picture goes on (its tag stays).
function Hold-Key($vk, $scan, $label) { [K]::Down($vk, $scan); $script:hold = $label; Start-Sleep -Milliseconds 100 }
function Let-Go($vk, $scan) { [K]::Up($vk, $scan); $script:hold = $null; Start-Sleep -Milliseconds 150 }
function Wheel-Down($n) { for ($i = 0; $i -lt $n; $i++) { [W]::mouse_event(0x0800, 0, 0, -120, [UIntPtr]::Zero); Start-Sleep -Milliseconds 300; Frame 200 } }
function End-Shot($ms = 1500) {
  Frame $ms
  $s = $script:shot
  $out = Join-Path $ShotDir "$($s.id).gif"
  [Gif]::Write($out, [string[]]$s.files.ToArray(), [int[]]$s.delays.ToArray())
  $img = [Drawing.Image]::FromFile($out); $pw = $img.Width; $ph = $img.Height; $img.Dispose()
  $kb = (Get-Item $out).Length / 1KB
  $over = if ($kb -gt $s.kb) { " OVER (target $($s.kb) KB)" } else { "" }
  $line = "{0}: css {1}x{2}, file {3}x{4}, {5} frames, {6:N1} KB{7}" -f $s.id, $s.css[0], $s.css[1], $pw, $ph, $s.files.Count, $kb, $over
  $line; [void]$script:report.Add($line)
  $script:sizes[$s.id] = @($s.css[0], $s.css[1])
  ($script:sizes | ConvertTo-Json -Compress) | Set-Content -Encoding UTF8 $sizesFile
  $script:mouse = $false; $script:hold = $null
  Away
}
# Runs one picture; a failure is reported and the next one goes on.
function Shot($category, $id, [scriptblock]$body) {
  if (-not (Want $category $id)) { return }
  "--- $id"
  try { & $body } catch { $m = "${id}: FAILED $($_.Exception.Message) at line $($_.InvocationInfo.ScriptLineNumber)"; $m; [void]$script:report.Add($m) }
  foreach ($k in 0x11, 0x12, 0x10, 0x5B) { [K]::Up($k, 0) }
  Up
}

# A black backdrop over every screen: the text area is translucent, and the wide pictures
# (preview, the screen of Win+Shift+N) must not take in other windows.
$script:backdrop = New-Object Windows.Forms.Form
$script:backdrop.FormBorderStyle = 'None'; $script:backdrop.BackColor = 'Black'; $script:backdrop.ShowInTaskbar = $false
$v = [Windows.Forms.SystemInformation]::VirtualScreen
$script:backdrop.StartPosition = 'Manual'; $script:backdrop.SetBounds($v.X, $v.Y, $v.Width, $v.Height)
$script:backdrop.Show(); [Windows.Forms.Application]::DoEvents()
# Shown from the background it can land behind the window in use (seen 2026-12-10: the editor of the
# user showed through the text area). On top for a moment, then back: it stays above the others.
$script:backdrop.TopMost = $true; [Windows.Forms.Application]::DoEvents(); $script:backdrop.TopMost = $false; [Windows.Forms.Application]::DoEvents()
. (Join-Path $PSScriptRoot $List)

if ($script:p -and -not $script:p.HasExited) { Stop-Process -Id $script:p.Id -Force }
Hide-Backdrop
""
"=== report"
$script:report
