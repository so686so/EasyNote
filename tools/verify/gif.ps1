# A plain GIF89a writer shared by readme-shots.ps1 and help-shots.ps1 (no ffmpeg on this PC,
# no dependency): [Gif]::Write(path, frame png files, delays in 1/100 s).
Add-Type -ReferencedAssemblies System.Drawing @'
using System; using System.Collections.Generic; using System.Drawing; using System.Drawing.Imaging; using System.IO; using System.Runtime.InteropServices; using System.Text;
// A plain GIF89a writer: one palette for all frames (the 256 most used colours), only the
// changed rectangle of each frame, endless loop. Inside that rectangle the pixels that did not
// change are written as the transparent index 255, which keeps the LZW runs long.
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
    int n = Math.Min(255, bins.Count); // 255 is kept for "unchanged"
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
        // Keep the frame below (disposal 1); later frames use index 255 as transparent.
        byte flags = (byte)(prev == null ? 0x04 : 0x05);
        o.Write(new byte[] { 0x21, 0xF9, 4, flags, (byte)(d & 255), (byte)((d >> 8) & 255), 255, 0 }, 0, 8);
        int bw = x1 - x0 + 1, bh = y1 - y0 + 1;
        o.WriteByte(0x2C); W16(o, x0); W16(o, y0); W16(o, bw); W16(o, bh); o.WriteByte(0);
        o.WriteByte(8);
        var idx = new byte[bw * bh];
        for (int y = 0; y < bh; y++) for (int x = 0; x < bw; x++) {
          int at = (y0 + y) * w + x0 + x;
          idx[y * bw + x] = (prev != null && px[at] == prev[at]) ? (byte)255 : map[Bin(px[at])];
        }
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
