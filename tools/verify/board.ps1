# SPEC-059: the progress board shown at the top right of the screen while run.ps1 drives the app.
# Started by run.ps1 (not by hand); reads the state file run.ps1 writes (key=value lines) every
# 250 ms. The window is always on top, lets the mouse through, never takes the focus and is left
# out of screen captures (so pixel checks and help pictures do not see it). It closes when the
# state says quit, some seconds after it says finished, or when run.ps1 is gone.
# The pause button (SPEC-059 3.5) is drawn on the same window, so the clicks of a scenario still go
# through it. A click of the real mouse on it is caught by a low-level mouse hook (a scenario's
# clicks are injected ones and are left alone): it writes <state>.pause, stops the scenario that
# is running (run.ps1 then puts the notes back and waits), and the next click deletes the file.
param([Parameter(Mandatory)][string]$State, [int]$Owner)
Add-Type -ReferencedAssemblies System.Windows.Forms, System.Drawing, System.Management -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Text;
using System.IO;
using System.Management;
using System.Runtime.InteropServices;
using System.Windows.Forms;

public class Board : Form {
  [DllImport("user32.dll")] static extern bool SetWindowDisplayAffinity(IntPtr hwnd, uint affinity);
  [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr value);
  delegate IntPtr HookProc(int code, IntPtr wParam, IntPtr lParam);
  [DllImport("user32.dll")] static extern IntPtr SetWindowsHookEx(int id, HookProc proc, IntPtr module, uint thread);
  [DllImport("user32.dll")] static extern bool UnhookWindowsHookEx(IntPtr hook);
  [DllImport("user32.dll")] static extern IntPtr CallNextHookEx(IntPtr hook, int code, IntPtr wParam, IntPtr lParam);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern IntPtr GetModuleHandle(string name);
  [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  [DllImport("user32.dll")] static extern void mouse_event(uint flags, uint dx, uint dy, uint data, UIntPtr extra);

  const int W = 320, GAP = 8, PAD = 12;
  static readonly Color KEY = Color.FromArgb(255, 0, 255);
  static readonly Color BOX = Color.FromArgb(30, 32, 36);
  static readonly Color OK = Color.FromArgb(38, 110, 48);
  static readonly Color BAD = Color.FromArgb(160, 36, 30);
  static readonly Color MUTED = Color.FromArgb(160, 166, 172);
  static readonly Color TEXT = Color.FromArgb(236, 236, 236);
  static readonly Color BUTTON = Color.FromArgb(58, 62, 70);
  static readonly Color PAUSED = Color.FromArgb(176, 98, 20);

  readonly string path;
  readonly int owner;
  Dictionary<string, string> s = new Dictionary<string, string>();
  DateTime finishedAt = DateTime.MaxValue;
  readonly float k;
  readonly Font small, body, bold, big;
  // the pause button
  readonly string pausePath;
  bool paused, swallowUp;
  Rectangle button;
  IntPtr hook = IntPtr.Zero;
  HookProc hookProc;

  public static void Run(string path, int owner) {
    try { SetProcessDpiAwarenessContext(new IntPtr(-4)); } catch { }
    Application.Run(new Board(path, owner));
  }

  Board(string path, int owner) {
    this.path = path;
    this.owner = owner;
    pausePath = path + ".pause";
    FormBorderStyle = FormBorderStyle.None;
    ShowInTaskbar = false;
    TopMost = true;
    StartPosition = FormStartPosition.Manual;
    BackColor = KEY;
    TransparencyKey = KEY;
    Opacity = 0.86;
    DoubleBuffered = true;
    using (var g = CreateGraphics()) k = g.DpiX / 96f;
    small = new Font("Malgun Gothic", 8.5f);
    body = new Font("Malgun Gothic", 9.5f);
    bold = new Font("Malgun Gothic", 10.5f, FontStyle.Bold);
    big = new Font("Malgun Gothic", 15f, FontStyle.Bold);
    var area = Screen.PrimaryScreen.WorkingArea;
    int w = Px(W), h = Px(580);
    Bounds = new Rectangle(area.Right - w - Px(12), area.Top + Px(12), w, h);
    var timer = new Timer { Interval = 250 };
    timer.Tick += (o, e) => Tick();
    timer.Start();
    Tick();
    hookProc = OnMouse;
    hook = SetWindowsHookEx(14, hookProc, GetModuleHandle(null), 0); // WH_MOUSE_LL
  }

  // Only a click of the real mouse on the button counts; it is not passed on to the window below.
  IntPtr OnMouse(int code, IntPtr wParam, IntPtr lParam) {
    if (code >= 0) {
      int msg = wParam.ToInt32();
      if (msg == 0x201 || msg == 0x202) {
        bool real = (Marshal.ReadInt32(lParam, 12) & 1) == 0; // not LLMHF_INJECTED
        if (msg == 0x201 && real && Get("finished") != "1") {
          var at = new Point(Marshal.ReadInt32(lParam) - Left, Marshal.ReadInt32(lParam, 4) - Top);
          if (button.Contains(at)) { swallowUp = true; BeginInvoke((Action)Toggle); return (IntPtr)1; }
        }
        if (msg == 0x202 && real && swallowUp) { swallowUp = false; return (IntPtr)1; }
      }
    }
    return CallNextHookEx(hook, code, wParam, lParam);
  }

  // The scenario run.ps1 is running now: its PowerShell children, but for this board.
  List<int> Scenarios() {
    var list = new List<int>();
    if (owner <= 0) return list;
    int me = Process.GetCurrentProcess().Id;
    try {
      using (var q = new ManagementObjectSearcher("SELECT ProcessId FROM Win32_Process WHERE ParentProcessId=" + owner + " AND Name='powershell.exe'"))
        foreach (ManagementObject o in q.Get()) { int id = Convert.ToInt32(o["ProcessId"]); if (id != me) list.Add(id); }
    } catch { }
    return list;
  }

  // Stops them with the app they started, and lets go of the keys and the button they may hold.
  void Stop(List<int> ids) {
    foreach (int id in ids) {
      try {
        var info = new ProcessStartInfo("taskkill", "/PID " + id + " /T /F") { CreateNoWindow = true, UseShellExecute = false };
        using (var p = Process.Start(info)) p.WaitForExit(5000);
      } catch { }
    }
    foreach (byte vk in new byte[] { 0x11, 0x12, 0x10, 0x5B }) keybd_event(vk, 0, 2, UIntPtr.Zero);
    mouse_event(4, 0, 0, 0, UIntPtr.Zero); // left button up
  }

  // "1" in the file: a scenario was cut, run.ps1 runs it again from its start. "0": none was running.
  void Pause() {
    var ids = Scenarios();
    try { File.WriteAllText(pausePath, ids.Count > 0 ? "1" : "0"); } catch { }
    if (ids.Count > 0) Stop(ids);
  }

  void Toggle() {
    if (Get("finished") == "1") return;
    paused = !paused;
    if (paused) Pause(); else { try { File.Delete(pausePath); } catch { } }
    Invalidate();
  }

  int Px(float v) { return (int)Math.Round(v * k); }

  protected override bool ShowWithoutActivation { get { return true; } }

  protected override CreateParams CreateParams {
    get {
      var cp = base.CreateParams;
      // tool window (no taskbar, no Alt+Tab), mouse goes through, layered, never activated, on top
      cp.ExStyle |= 0x80 | 0x20 | 0x80000 | 0x08000000 | 0x8;
      return cp;
    }
  }

  protected override void OnHandleCreated(EventArgs e) {
    base.OnHandleCreated(e);
    SetWindowDisplayAffinity(Handle, 0x11); // WDA_EXCLUDEFROMCAPTURE
  }

  void Tick() {
    // run.ps1 gone before it finished (stopped by hand): nothing more will come.
    if (owner > 0 && finishedAt == DateTime.MaxValue) {
      try { Process.GetProcessById(owner); } catch { Close(); return; }
    }
    try {
      string text;
      using (var f = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
      using (var r = new StreamReader(f, System.Text.Encoding.UTF8)) text = r.ReadToEnd();
      var next = new Dictionary<string, string>();
      foreach (var line in text.Split('\n')) {
        int i = line.IndexOf('=');
        if (i > 0) next[line.Substring(0, i)] = line.Substring(i + 1).TrimEnd('\r');
      }
      if (next.ContainsKey("index")) s = next;
    } catch (FileNotFoundException) { Close(); return; } catch (IOException) { }
    if (Get("quit") == "1") { Close(); return; }
    // The pause file deleted from outside (not by the button): going on, the button follows.
    if (paused && !File.Exists(pausePath)) paused = false;
    // Pressed between two scenarios and run.ps1 had already started the next one: stop that one too.
    if (paused && Get("paused") != "1" && Get("finished") != "1" && Scenarios().Count > 0) Pause();
    if (Get("finished") == "1" && finishedAt == DateTime.MaxValue) finishedAt = DateTime.Now;
    if (DateTime.Now - finishedAt > TimeSpan.FromSeconds(10)) { Close(); return; }
    Invalidate();
  }

  protected override void OnFormClosed(FormClosedEventArgs e) {
    try { File.Delete(path); } catch { }
    try { File.Delete(pausePath); } catch { }
    if (hook != IntPtr.Zero) UnhookWindowsHookEx(hook);
    base.OnFormClosed(e);
  }

  string Get(string key) { string v; return s.TryGetValue(key, out v) ? v : ""; }
  long Num(string key) { long v; return long.TryParse(Get(key), out v) ? v : 0; }

  static long Now() { return DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(); }
  static string Clock(long ms) {
    if (ms < 0) ms = 0;
    long sec = ms / 1000;
    return sec >= 3600 ? string.Format("{0}:{1:00}:{2:00}", sec / 3600, sec / 60 % 60, sec % 60)
                       : string.Format("{0}:{1:00}", sec / 60, sec % 60);
  }

  static GraphicsPath Round(Rectangle r, int radius) {
    var p = new GraphicsPath();
    int d = radius * 2;
    p.AddArc(r.X, r.Y, d, d, 180, 90);
    p.AddArc(r.Right - d, r.Y, d, d, 270, 90);
    p.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90);
    p.AddArc(r.X, r.Bottom - d, d, d, 90, 90);
    p.CloseFigure();
    return p;
  }

  void Box(Graphics g, Rectangle r, Color c) {
    // No smoothing: soft edges would mix with the see-through key colour.
    g.SmoothingMode = SmoothingMode.None;
    using (var p = Round(r, Px(9))) using (var b = new SolidBrush(c)) g.FillPath(b, p);
  }

  int TextH(Graphics g, string t, Font f, int width) {
    return (int)Math.Ceiling(g.MeasureString(t, f, width).Height);
  }

  void Write(Graphics g, string t, Font f, Color c, int x, int y, int width) {
    using (var b = new SolidBrush(c)) g.DrawString(t, f, b, new RectangleF(x, y, width, 2000));
  }

  void Keyboard(Graphics g, int x, int y, bool on) {
    using (var pen = new Pen(on ? TEXT : Color.FromArgb(90, 94, 100), Px(1.3f))) {
      g.DrawRectangle(pen, x + Px(1.5f), y + Px(4), Px(13), Px(8));
      for (int i = 0; i < 4; i++) g.DrawLine(pen, x + Px(4 + 2.5f * i), y + Px(6.5f), x + Px(4.6f + 2.5f * i), y + Px(6.5f));
      g.DrawLine(pen, x + Px(5), y + Px(9.5f), x + Px(11), y + Px(9.5f));
    }
  }

  void Mouse(Graphics g, int x, int y, bool on) {
    g.SmoothingMode = SmoothingMode.AntiAlias;
    using (var pen = new Pen(on ? TEXT : Color.FromArgb(90, 94, 100), Px(1.3f)))
    using (var p = Round(new Rectangle(x + Px(4.5f), y + Px(1.75f), Px(7), Px(12.5f)), Px(3.4f))) {
      g.DrawPath(pen, p);
      g.DrawLine(pen, x + Px(8), y + Px(4), x + Px(8), y + Px(6.5f));
    }
  }

  protected override void OnPaint(PaintEventArgs e) {
    var g = e.Graphics;
    g.TextRenderingHint = TextRenderingHint.AntiAliasGridFit;
    if (!s.ContainsKey("index")) return;
    int w = Px(W), pad = Px(PAD), inner = w - pad * 2, gap = Px(GAP), y = 0;
    long now = Now();
    bool finished = Get("finished") == "1";

    // 0. the pause button (SPEC-059 3.5): the only part that takes a click, and only of the real mouse
    if (finished) button = Rectangle.Empty;
    else {
      string name = paused ? "테스트 재개" : "일시 정지";
      string note = "";
      if (paused) {
        note = Get("paused") != "1" ? "멈추는 중입니다. 메모를 되돌리고 있습니다."
             : Get("blocked") == "1" ? "EasyNote를 닫으면 이어서 시작합니다."
             : "조작해도 됩니다. 다시 누르면 이어 갑니다.\n" + Get("resume");
      }
      int nameH = TextH(g, name, bold, inner);
      int h0 = Px(9) + nameH + Px(9) + (note != "" ? TextH(g, note, small, inner) + Px(8) : 0);
      button = new Rectangle(0, y, w, h0);
      Box(g, button, paused ? PAUSED : BUTTON);
      int gx = pad + Px(2), gy = y + Px(9) + (nameH - Px(12)) / 2;
      using (var b = new SolidBrush(Color.White)) {
        if (paused) g.FillPolygon(b, new[] { new Point(gx, gy), new Point(gx + Px(11), gy + Px(6)), new Point(gx, gy + Px(12)) });
        else { g.FillRectangle(b, gx, gy, Px(4), Px(12)); g.FillRectangle(b, gx + Px(7), gy, Px(4), Px(12)); }
      }
      Write(g, name, bold, Color.White, pad + Px(20), y + Px(9), inner - Px(20));
      if (!paused) using (var f = new StringFormat { Alignment = StringAlignment.Far })
        using (var b = new SolidBrush(MUTED)) g.DrawString("눌러서 조작권 가져오기", small, b, new RectangleF(pad, y + Px(11), inner, Px(30)), f);
      if (note != "") Write(g, note, small, Color.White, pad, y + Px(9) + nameH + Px(7), inner);
      y += h0 + gap;
    }

    // 1. [index / total] title, then the estimate and the time so far
    string head = finished ? "끝" : string.Format("[{0} / {1}]", Get("index"), Get("total"));
    string title = finished ? string.Format("시나리오 {0}개", Get("total")) : Get("title");
    int h1 = pad + TextH(g, head + "  " + title, bold, inner) + Px(4) + TextH(g, "0", small, inner) + TextH(g, "0", big, inner) + pad - Px(4);
    Box(g, new Rectangle(0, y, w, h1), BOX);
    int ty = y + pad;
    Write(g, head + "  " + title, bold, TEXT, pad, ty, inner);
    ty += TextH(g, head + "  " + title, bold, inner) + Px(4);
    long est = Num("estimate") * 1000;
    bool held = paused || Get("paused") == "1";
    long spent = finished ? 0 : now - Num("started");
    Write(g, "예상 소요", small, MUTED, pad, ty, inner);
    Write(g, "진행", small, MUTED, w - pad - Px(90), ty, Px(90));
    ty += TextH(g, "0", small, inner) - Px(2);
    Write(g, finished ? "-" : (est > 0 ? Clock(est) : "?"), big, TEXT, pad, ty, inner);
    using (var f = new StringFormat { Alignment = StringAlignment.Far })
    using (var b = new SolidBrush(est > 0 && spent > est * 3 / 2 ? Color.FromArgb(255, 170, 90) : TEXT))
      g.DrawString(finished ? "-" : held ? "정지" : Clock(spent), big, b, new RectangleF(pad, ty, inner, Px(40)), f);
    y += h1 + gap;

    // 2. what the scenario looks at and when it passes, with the inputs it takes
    if (!finished) {
      int textW = inner - Px(56);
      string summary = Get("summary"), criteria = Get("criteria"), last = Get("last");
      int h2 = pad + TextH(g, "무엇을 보는가", small, textW) + TextH(g, summary, body, textW) + Px(6)
             + TextH(g, "성공 기준", small, textW) + TextH(g, criteria, body, inner) + pad;
      // SPEC-064: how many checks it has and what they said the last time
      if (last != "") h2 += Px(6) + TextH(g, last, small, inner);
      Box(g, new Rectangle(0, y, w, h2), BOX);
      ty = y + pad;
      Write(g, "무엇을 보는가", small, MUTED, pad, ty, textW);
      ty += TextH(g, "무엇을 보는가", small, textW);
      Write(g, summary, body, TEXT, pad, ty, textW);
      ty += TextH(g, summary, body, textW) + Px(6);
      Write(g, "성공 기준", small, MUTED, pad, ty, textW);
      ty += TextH(g, "성공 기준", small, textW);
      Write(g, criteria, body, TEXT, pad, ty, inner);
      if (last != "") Write(g, last, small, MUTED, pad, ty + TextH(g, criteria, body, inner) + Px(6), inner);
      int ix = w - pad - Px(48);
      Box(g, new Rectangle(ix, y + Px(10), Px(22), Px(22)), Color.FromArgb(52, 55, 60));
      Box(g, new Rectangle(ix + Px(26), y + Px(10), Px(22), Px(22)), Color.FromArgb(52, 55, 60));
      g.SmoothingMode = SmoothingMode.None;
      Keyboard(g, ix + Px(3), y + Px(13), Get("keyboard") == "1");
      Mouse(g, ix + Px(29), y + Px(13), Get("mouse") == "1");
      y += h2 + gap;
    }

    // 3. the scenario before: green when every check passed, red when one failed
    string prev = Get("prevResult");
    if (prev != "") {
      string label = Get("prevTitle");
      string line = Get("prevText");
      int h3 = pad + TextH(g, "직전 시나리오", small, inner) + TextH(g, label, bold, inner) + TextH(g, line, body, inner) + pad;
      Box(g, new Rectangle(0, y, w, h3), prev == "ok" ? OK : prev == "bad" ? BAD : Color.FromArgb(70, 72, 78));
      ty = y + pad;
      Write(g, "직전 시나리오", small, Color.FromArgb(225, 235, 228), pad, ty, inner);
      ty += TextH(g, "직전 시나리오", small, inner);
      Write(g, label, bold, Color.White, pad, ty, inner);
      ty += TextH(g, label, bold, inner);
      Write(g, line, body, Color.White, pad, ty, inner);
      y += h3 + gap;
    }

    // 4. passes, failures and the time of the whole run
    int cw = (w - gap * 2) / 3;
    int h4 = pad + TextH(g, "0", small, cw) + TextH(g, "0", big, cw) + pad - Px(4);
    long total = (finished ? Num("ended") : now) - Num("suiteStarted");
    string[] keys = { "전체 성공", "전체 실패", "전체 시간" };
    string[] vals = { Get("pass"), Get("fail"), Clock(total) };
    Color[] colors = { Color.FromArgb(126, 224, 138), Num("fail") > 0 ? Color.FromArgb(255, 138, 128) : TEXT, TEXT };
    for (int i = 0; i < 3; i++) {
      int x = i * (cw + gap);
      Box(g, new Rectangle(x, y, i == 2 ? w - x : cw, h4), BOX);
      using (var f = new StringFormat { Alignment = StringAlignment.Center }) {
        using (var b = new SolidBrush(MUTED)) g.DrawString(keys[i], small, b, new RectangleF(x, y + pad - Px(2), cw, Px(30)), f);
        using (var b = new SolidBrush(colors[i]))
          g.DrawString(vals[i], big, b, new RectangleF(x, y + pad + TextH(g, "0", small, cw) - Px(4), cw, Px(40)), f);
      }
    }
  }
}
'@
[Board]::Run($State, $Owner)
