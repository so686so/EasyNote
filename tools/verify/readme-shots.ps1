# Not a check: takes the screenshots and the short animations (GIF) of README.md.
# Start through run.ps1 like a scenario. The files land in the output folder; the ones that
# turned out well are copied to docs/images by hand.
# Frames are taken after each step (the mouse pointer is drawn in, CopyFromScreen leaves it
# out) and put together by the small GIF writer below (no ffmpeg on this PC, no dependency).
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")
Add-Type @'
using System; using System.Text; using System.Runtime.InteropServices;
public static class P {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc cb, IntPtr l);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out RECT r, int size);
  public static IntPtr Other(uint pid, IntPtr main) {
    IntPtr found = IntPtr.Zero;
    EnumWindows((h, l) => {
      uint p; GetWindowThreadProcessId(h, out p);
      if (p != pid || h == main) return true;
      var s = new StringBuilder(200); GetWindowText(h, s, 200);
      if (s.ToString().StartsWith("LucidNote ")) { found = h; return false; }
      return true;
    }, IntPtr.Zero);
    return found;
  }
  public static RECT Frame(IntPtr h) { RECT r; DwmGetWindowAttribute(h, 9, out r, 16); return r; }
}
'@
Add-Type -ReferencedAssemblies System.Drawing @'
using System; using System.Collections.Generic; using System.Drawing; using System.Drawing.Imaging; using System.IO; using System.Runtime.InteropServices; using System.Text;
// A plain GIF89a writer: one palette for all frames (the 256 most used colours), only the
// changed rectangle of each frame, endless loop.
public static class Gif {
  static int[] Load(string f, out int w, out int h) {
    using (var src = new Bitmap(f)) {
      w = src.Width; h = src.Height;
      var d = src.LockBits(new Rectangle(0, 0, w, h), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
      var px = new int[w * h];
      Marshal.Copy(d.Scan0, px, 0, px.Length);
      src.UnlockBits(d);
      return px;
    }
  }
  static int Bin(int c) { return ((c >> 9) & 0x7C00) | ((c >> 6) & 0x3E0) | ((c >> 3) & 0x1F); }
  static void W16(Stream o, int v) { o.WriteByte((byte)(v & 255)); o.WriteByte((byte)((v >> 8) & 255)); }
  static byte[] Lzw(byte[] idx) {
    var bytes = new List<byte>(idx.Length / 2 + 16);
    int acc = 0, nbits = 0, codeSize = 9, next = 258;
    var dict = new Dictionary<int, int>();
    Action<int> emit = code => {
      acc |= code << nbits; nbits += codeSize;
      while (nbits >= 8) { bytes.Add((byte)(acc & 255)); acc >>= 8; nbits -= 8; }
    };
    emit(256);
    int cur = idx[0];
    for (int i = 1; i < idx.Length; i++) {
      int k = idx[i]; int key = (cur << 8) | k; int found;
      if (dict.TryGetValue(key, out found)) { cur = found; continue; }
      emit(cur);
      int code = next++; dict[key] = code;
      if (code >= (1 << codeSize)) codeSize++;
      if (code == 4095) { emit(256); dict.Clear(); codeSize = 9; next = 258; }
      cur = k;
    }
    emit(cur); emit(256); emit(257);
    if (nbits > 0) bytes.Add((byte)(acc & 255));
    return bytes.ToArray();
  }
  public static void Write(string path, string[] files, int[] delays) {
    int w = 0, h = 0; var frames = new List<int[]>();
    foreach (var f in files) {
      int fw, fh; var px = Load(f, out fw, out fh);
      if (frames.Count == 0) { w = fw; h = fh; } else if (fw != w || fh != h) throw new Exception("frame size differs: " + f);
      frames.Add(px);
    }
    var count = new int[32768]; var sr = new long[32768]; var sg = new long[32768]; var sb = new long[32768];
    foreach (var px in frames) foreach (var c in px) { int b = Bin(c); count[b]++; sr[b] += (c >> 16) & 255; sg[b] += (c >> 8) & 255; sb[b] += c & 255; }
    var bins = new List<int>(); for (int i = 0; i < 32768; i++) if (count[i] > 0) bins.Add(i);
    bins.Sort((a, b) => count[b].CompareTo(count[a]));
    int n = Math.Min(256, bins.Count);
    var pal = new byte[768];
    for (int i = 0; i < n; i++) { int b = bins[i]; pal[i * 3] = (byte)(sr[b] / count[b]); pal[i * 3 + 1] = (byte)(sg[b] / count[b]); pal[i * 3 + 2] = (byte)(sb[b] / count[b]); }
    var map = new byte[32768];
    for (int k = 0; k < bins.Count; k++) {
      int b = bins[k];
      if (k < n) { map[b] = (byte)k; continue; }
      int r = (int)(sr[b] / count[b]), g = (int)(sg[b] / count[b]), bl = (int)(sb[b] / count[b]);
      int best = 0, bestD = int.MaxValue;
      for (int i = 0; i < n; i++) { int dr = r - pal[i * 3], dg = g - pal[i * 3 + 1], db = bl - pal[i * 3 + 2]; int d = dr * dr + dg * dg + db * db; if (d < bestD) { bestD = d; best = i; } }
      map[b] = (byte)best;
    }
    using (var o = new FileStream(path, FileMode.Create)) {
      var head = Encoding.ASCII.GetBytes("GIF89a"); o.Write(head, 0, head.Length);
      W16(o, w); W16(o, h); o.WriteByte(0xF7); o.WriteByte(0); o.WriteByte(0);
      o.Write(pal, 0, 768);
      o.Write(new byte[] { 0x21, 0xFF, 0x0B }, 0, 3);
      var app = Encoding.ASCII.GetBytes("NETSCAPE2.0"); o.Write(app, 0, app.Length);
      o.Write(new byte[] { 3, 1, 0, 0, 0 }, 0, 5);
      int[] prev = null;
      for (int i = 0; i < frames.Count; i++) {
        var px = frames[i]; int x0 = 0, y0 = 0, x1 = w - 1, y1 = h - 1;
        if (prev != null) {
          x0 = w; y0 = h; x1 = -1; y1 = -1;
          for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) if (px[y * w + x] != prev[y * w + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
          if (x1 < 0) { x0 = 0; y0 = 0; x1 = 0; y1 = 0; }
        }
        int d = delays[i];
        o.Write(new byte[] { 0x21, 0xF9, 4, 0x04, (byte)(d & 255), (byte)((d >> 8) & 255), 0, 0 }, 0, 8);
        int bw = x1 - x0 + 1, bh = y1 - y0 + 1;
        o.WriteByte(0x2C); W16(o, x0); W16(o, y0); W16(o, bw); W16(o, bh); o.WriteByte(0);
        o.WriteByte(8);
        var idx = new byte[bw * bh];
        for (int y = 0; y < bh; y++) for (int x = 0; x < bw; x++) idx[y * bw + x] = map[Bin(px[(y0 + y) * w + x0 + x])];
        var data = Lzw(idx);
        for (int p = 0; p < data.Length; p += 255) { int len = Math.Min(255, data.Length - p); o.WriteByte((byte)len); o.Write(data, p, len); }
        o.WriteByte(0);
        prev = px;
      }
      o.WriteByte(0x3B);
    }
  }
}
'@

$frameDir = Join-Path $ShotDir "frames"
New-Item -ItemType Directory -Force $frameDir | Out-Null
$script:sets = [ordered]@{}
$script:reg = $null
function Main { $script:p.MainWindowHandle }
function Scale { [W]::GetDpiForWindow((Main)) / 96.0 }
function Origin { $o = New-Object W+POINT; [void][W]::ClientToScreen((Main), [ref]$o); $o }
function Client { $c = New-Object W+RECT; [void][W]::GetClientRect((Main), [ref]$c); $s = Scale; @{ W = $c.R / $s; H = $c.B / $s } }
function Away { [void][W]::SetCursorPos(1880, 1000); Start-Sleep -Milliseconds 300 }
# A point of the main window, in CSS px from the top left of its content.
function Point-At($x, $y, $wait = 120) { $o = Origin; $s = Scale; [void][W]::SetCursorPos([int]($o.X + $x * $s), [int]($o.Y + $y * $s)); Start-Sleep -Milliseconds $wait }
function Click { [W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 60; [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero) }
# The part of the screen the next frames are taken from (CSS px of the main window).
function Region($x, $y, $w, $h) { $o = Origin; $s = Scale; $script:reg = @{ X = [int]($o.X + $x * $s); Y = [int]($o.Y + $y * $s); W = [int]($w * $s); H = [int]($h * $s) } }
function Frame($set, $delay = 40, [switch]$Mouse) {
  $r = $script:reg
  $bmp = New-Object Drawing.Bitmap $r.W, $r.H
  $g = [Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen($r.X, $r.Y, 0, 0, $bmp.Size)
  if ($Mouse) {
    $c = [Windows.Forms.Cursor]::Position; $u = Scale; $x = $c.X - $r.X; $y = $c.Y - $r.Y
    $shape = @(@(0, 0), @(0, 16), @(4, 12), @(7, 18), @(9, 17), @(6, 11), @(11, 11)) | ForEach-Object { New-Object Drawing.PointF ($x + $_[0] * $u), ($y + $_[1] * $u) }
    $g.SmoothingMode = 'AntiAlias'
    $g.FillPolygon([Drawing.Brushes]::White, [Drawing.PointF[]]$shape)
    $g.DrawPolygon((New-Object Drawing.Pen ([Drawing.Color]::Black), 1.2), [Drawing.PointF[]]$shape)
  }
  $g.Dispose()
  if (-not $script:sets.Contains($set)) { $script:sets[$set] = @{ files = (New-Object Collections.ArrayList); delays = (New-Object Collections.ArrayList) } }
  $f = Join-Path $frameDir ("{0}-{1:000}.png" -f $set, $script:sets[$set].files.Count)
  $bmp.Save($f); $bmp.Dispose()
  [void]$script:sets[$set].files.Add($f); [void]$script:sets[$set].delays.Add([int]$delay)
}
# Types a text key by key, with a frame after every few keys.
function Type-Text($set, $text, $every = 2, $delay = 12) {
  $i = 0
  foreach ($ch in $text.ToCharArray()) {
    $k = [string]$ch; if ('+^%~(){}[]'.Contains($k)) { $k = "{$k}" }
    Send-Keys $k 70; $i++
    if ($i % $every -eq 0 -or $i -eq $text.Length) { Start-Sleep -Milliseconds 90; Frame $set $delay }
  }
}
function Key($set, $keys, $delay = 60, $wait = 300) { Send-Keys $keys $wait; Frame $set $delay }
# A screenshot of the window as the user sees it (without the invisible resize borders).
function Shot($name) {
  $m = [P]::Frame((Main))
  $bmp = New-Object Drawing.Bitmap ($m.R - $m.L), ($m.B - $m.T)
  $g = [Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen($m.L, $m.T, 0, 0, $bmp.Size); $g.Dispose()
  $bmp.Save((Join-Path $ShotDir $name)); $bmp.Dispose()
}
function Mode-Now { Send-Keys "^s" 600; Mode }
function Set-Mode($want) { for ($i = 0; $i -lt 3 -and (Mode-Now) -ne $want; $i++) { Click-Mode; Away }; "mode: $(Mode-Now) (wanted $want)" }
function Preview { [P]::Other([uint32]$script:p.Id, (Main)) }
function Preview-Shown { $h = Preview; ($h -ne [IntPtr]::Zero) -and [P]::IsWindowVisible($h) }
function Wait-Preview([bool]$shown, $ms = 6000) {
  $sw = [Diagnostics.Stopwatch]::StartNew()
  while ($sw.ElapsedMilliseconds -lt $ms) { if ((Preview-Shown) -eq $shown) { break }; Start-Sleep -Milliseconds 20 }
  Start-Sleep -Milliseconds 500
}

Seed-Tab 1 @'
# LucidNote 메모

가볍고 **핵심 기능만** 쓰기 편한 *마크다운* 메모장.

## 오늘 할 일

- [x] 회의록 정리
- [ ] `README` 고치기
- [ ] 배포 빌드 확인

| 항목      | 예산  | 실측    |
| --------- | ----- | ------- |
| 설치 파일 | 10 MB | 1.35 MB |
| 시작      | 1.5초 | 0.8초   |

> 강조색 #007acc, 경고색 #cca700
'@
Seed-Tab 2 @'
1. 장보기
2. 회의록 정리
3. 메일 답장

price = 100
total = price + price * 2
print(price)
'@
Seed-Tab 3 ""
Seed-Tab 4 @'
# 주간 회의

## 결정한 것

- 배포는 **금요일**
- 설치 파일은 `1.35 MB`

## 할 일

- [x] 회의록 정리
- [ ] 릴리스 노트 쓰기

| 담당 | 일          |
| ---- | ----------- |
| 민수 | 빌드        |
| 지현 | 릴리스 노트 |
'@
Seed-Tab 5 ""

Show-Backdrop
$script:backdrop.SetBounds(0, 0, 1900, 1040); [Windows.Forms.Application]::DoEvents()
$ms = Start-App; "start: $ms ms"; Park 860 600
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }

# README_SHOTS=wrap,table takes only those parts again (all of them when it is not set).
function Want($name) { (-not $env:README_SHOTS) -or (($env:README_SHOTS -split ",") -contains $name) }

# 1. The main screenshot and the syntax modes.
if (Want "stills") {
Away; Start-Sleep -Milliseconds 800; Shot "screenshot-main.png"
Park 520 470; Away
Set-Mode "markdown"; Start-Sleep -Milliseconds 4500; Shot "syntax-markdown.png"
Set-Mode "off"; Start-Sleep -Milliseconds 4500; Shot "syntax-none.png"
Set-Mode "markdown"
}

# 2. The always-on-top pin (right end of the tab bar).
Park 640 440; $c = Client; $W = $c.W
if (Want "pin") {
Region ($W - 280) 0 280 72
Point-At ($W - 150) 52; Frame "pin" 50 -Mouse
Point-At ($W - 70) 34; Frame "pin" 8 -Mouse
Point-At ($W - 15) 15; Frame "pin" 40 -Mouse
Click; Start-Sleep -Milliseconds 350; Frame "pin" 150 -Mouse
Click; Start-Sleep -Milliseconds 350; Frame "pin" 120 -Mouse
Away
}

# 3. Editing: moving a line, Ctrl+D, wrapping a selection.
Send-Keys "^2" 600
Region 0 31 600 176
if (Want "move-line") {
Send-Keys "^{HOME}" 200; Key "move-line" "{DOWN}{DOWN}" 90
Key "move-line" "%{UP}" 60; Key "move-line" "%{UP}" 110
Key "move-line" "%{DOWN}" 60; Key "move-line" "%{DOWN}" 110
}
if (Want "ctrl-d") {
Send-Keys "^{HOME}" 200; Key "ctrl-d" "{DOWN 4}" 70
1..4 | ForEach-Object { Key "ctrl-d" "^d" 50 }
Type-Text "ctrl-d" "cost" 1 28
Frame "ctrl-d" 180
Send-Keys "{ESC}" 200
}
if (Want "wrap") {
Send-Keys "^{HOME}" 200; Send-Keys "{END}" 200; Key "wrap" "+{LEFT 3}" 70
Key "wrap" "{(}" 110
# (Down right after the wrap did not leave the line: go there from the top.)
Send-Keys "^{HOME}" 300; Send-Keys "{DOWN}" 300; Send-Keys "{END}" 300; Key "wrap" "+{LEFT 6}" 70
Key "wrap" "*" 60; Key "wrap" "*" 200
Send-Keys "^s" 500; "wrap text:"; Tab 2
}

# 4. A table: start, fill, a new column.
if (Want "table") {
Send-Keys "^3" 600
Region 0 31 600 160
Frame "table" 50
Type-Text "table" "| Name | Note |" 2 12
Key "table" "{ENTER}" 80 400
Type-Text "table" "LucidNote" 3 12; Key "table" "{TAB}" 60 400
Type-Text "table" "light and fast" 3 12; Key "table" "{TAB}" 90 400
Type-Text "table" "Notepad" 3 12; Key "table" "{TAB}" 50 400
Type-Text "table" "built in" 3 12; Frame "table" 70
Send-Keys "^{HOME}" 200; Send-Keys "{END}" 200; Key "table" "{LEFT}" 60
Key "table" "|" 70 400
Type-Text "table" " Size" 2 14
Key "table" "{TAB}" 100 400
# Tab from the header lands in the first cell of the first row: two more to the new column.
Send-Keys "{TAB}" 300; Key "table" "{TAB}" 40 300
Type-Text "table" "1.35 MB" 2 12; Key "table" "{TAB}" 250 400
Send-Keys "^s" 500; "table text:"; Tab 3
}

# 5. The preview window, opened and closed with its button.
if (Want "preview") {
Send-Keys "^4" 600
$u = Scale
[void][W2]::MoveWindow((Main), [int](640 * $u), 20, [int](560 * $u), [int](460 * $u), $true); Start-Sleep -Milliseconds 800
$c = Client; $bx = $c.W - 61; $by = $c.H - 83
Point-At $bx $by 300; Click; Wait-Preview $true
"preview shown: $(Preview-Shown)"
$m = [P]::Frame((Main)); $v = [P]::Frame((Preview))
"main $($m.L),$($m.T) $($m.R - $m.L)x$($m.B - $m.T)  preview $($v.L),$($v.T) $($v.R - $v.L)x$($v.B - $v.T)"
$script:reg = @{ X = [math]::Min($m.L, $v.L); Y = $m.T; W = [math]::Max($m.R, $v.R) - [math]::Min($m.L, $v.L); H = $m.B - $m.T }
[W]::Front((Main)); Start-Sleep -Milliseconds 300
Point-At $bx $by 200; Click; Wait-Preview $false
Away; Start-Sleep -Milliseconds 600
[W]::Front((Main)); Start-Sleep -Milliseconds 300
Point-At ($bx - 110) ($by - 60); Frame "preview" 60 -Mouse
Point-At ($bx - 40) ($by - 22); Frame "preview" 8 -Mouse
Point-At $bx $by; Frame "preview" 40 -Mouse
Click; Start-Sleep -Milliseconds 120; Frame "preview" 10 -Mouse
Start-Sleep -Milliseconds 150; Frame "preview" 10 -Mouse
Wait-Preview $true; Start-Sleep -Milliseconds 400; Frame "preview" 250 -Mouse
[W]::Front((Main)); Start-Sleep -Milliseconds 300
Click; Start-Sleep -Milliseconds 120; Frame "preview" 10 -Mouse
Wait-Preview $false; Start-Sleep -Milliseconds 300; Frame "preview" 150 -Mouse
Away
}

Close-App; Hide-Backdrop

foreach ($set in $script:sets.Keys) {
  $out = Join-Path $ShotDir "$set.gif"
  [Gif]::Write($out, [string[]]$script:sets[$set].files.ToArray(), [int[]]$script:sets[$set].delays.ToArray())
  $img = [Drawing.Image]::FromFile($out)
  $n = $img.GetFrameCount((New-Object Drawing.Imaging.FrameDimension $img.FrameDimensionsList[0]))
  "{0}.gif: {1}x{2}, {3} frames read back ({4} taken), {5:N0} KB" -f $set, $img.Width, $img.Height, $n, $script:sets[$set].files.Count, ((Get-Item $out).Length / 1KB)
  $img.Dispose()
}
