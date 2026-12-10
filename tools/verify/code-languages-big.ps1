# Scenario (SPEC-034 AC-9): typing inside and outside code blocks in a 1 MB document with blocks
# of many languages, in Markdown Syntax and Custom Syntax (both keep the language colours).
# Rough timing: SendWait returns once the keys were handled. The typed text is read back with Ctrl+S.
# Start through run.ps1. Takes the mouse and the keyboard for about one minute.
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")
$utf8 = New-Object Text.UTF8Encoding($false)
$f = '```'

# One unit: prose around blocks in ten languages.
$unit = @(
  "## 메모 구역", "글 사이에 코드가 섞인 문단이다. 값 42와 **굵게**.", "",
  "${f}python", "def add(a, b):", "    return a + b  # 더하기", $f, "",
  "${f}javascript", "const total = items.reduce((s, x) => s + x.price, 0);", $f, "",
  "${f}rust", "fn main() { let v: Vec<i32> = (1..10).collect(); println!(""{:?}"", v); }", $f, "",
  "${f}json", "{ ""name"": ""easy"", ""size"": 3, ""tags"": [""a"", ""b""] }", $f, "",
  "${f}sql", "SELECT id, name FROM users WHERE age > 30 ORDER BY name;", $f, "",
  "${f}cpp", "int main() { std::vector<int> v{1, 2, 3}; return v.size(); }", $f, "",
  "${f}yaml", "server:", "  port: 8080", "  host: localhost", $f, "",
  "${f}bash", "for f in *.md; do echo ""`$f""; done", $f, "",
  "${f}html", "<div class=""box""><p>안녕</p></div>", $f, "",
  "${f}typescript", "export function id<T>(x: T): T { return x; }", $f, "",
  "- 목록 줄 하나", "> 인용 줄 하나", ""
) -join "`n"
$head = @("outside top", "${f}python", "x = 1", $f, "") -join "`n"
$tail = @("${f}javascript", "const a = 1;", $f, "outside end") -join "`n"
$parts = New-Object Collections.Generic.List[string]; $parts.Add($head); $len = 0
while ($len -lt 1048576) { $parts.Add($unit); $len += $utf8.GetByteCount($unit) + 1 }
$parts.Add($tail)
$big = $parts -join "`n"
Seed-Tab 1 $big
"document: $([math]::Round($utf8.GetByteCount($big) / 1MB, 2)) MB, $($big.Split("`n").Count) lines, $(($parts.Count - 2) * 10 + 2) blocks"
[IO.File]::WriteAllText((Join-Path $dir "session.json"), '{"version":1,"settings":{"glass":false}}', $utf8)

function Away { [void][W]::SetCursorPos(1300, 950); Start-Sleep -Milliseconds 300 }
function Click-Body {
  $h = $script:p.MainWindowHandle
  $o = New-Object W+POINT; [void][W]::ClientToScreen($h, [ref]$o); $s = [W]::GetDpiForWindow($h) / 96.0
  [void][W]::SetCursorPos([int]($o.X + 300 * $s), [int]($o.Y + 45 * $s)); Start-Sleep -Milliseconds 200
  [W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 60; [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 500
}
$keys = "abcdefghij klmnopqrst uvwxyz 0123456789"
function Type-Time { $sw = [Diagnostics.Stopwatch]::StartNew(); Send-Keys $keys 0; $sw.ElapsedMilliseconds }
# Top: line 1 (outside), line 3 (inside python). End: last line (outside), two up (inside javascript).
# Each typed text stays until the end of the label, then is undone (Ctrl+Z per place).
function Measure-Typing($label, [switch]$Keep) {
  Send-Keys "^{HOME}" 800; Send-Keys "{END}" 200
  "$label top outside: $(Type-Time) ms"
  Send-Keys "{DOWN}{DOWN}{END}" 400
  "$label top inside python: $(Type-Time) ms"
  Start-Sleep -Milliseconds 800; Away; Full-Shot "big-$label-top.png"
  Send-Keys "^{END}" 2500
  "$label end outside: $(Type-Time) ms"
  Send-Keys "{UP}{UP}{END}" 400
  "$label end inside javascript: $(Type-Time) ms"
  Start-Sleep -Milliseconds 800; Away; Full-Shot "big-$label-end.png"
  if (-not $Keep) { for ($i = 0; $i -lt 4; $i++) { Send-Keys "^z" 500 } }
}

Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }
Click-Body

"--- Markdown Syntax ---"
Measure-Typing "markdown"
"--- Custom Syntax ---"
Send-Keys "%'" 1500
Measure-Typing "custom" -Keep
Send-Keys "^s" 1500
$saved = [IO.File]::ReadAllText((Join-Path $dir "tab-1.md")).Replace("`r`n", "`n")
Check "034 AC-9 typed outside at the top" ($saved.StartsWith("outside top$keys`n"))
Check "034 AC-9 typed inside the python block at the top" ($saved.Contains("`nx = 1$keys`n"))
Check "034 AC-9 typed outside at the end" ($saved.TrimEnd().EndsWith("outside end$keys"))
Check "034 AC-9 typed inside the javascript block at the end" ($saved.Contains("`nconst a = 1;$keys`n"))
Check "pre the markdown pass was undone (each text once)" (([regex]::Matches($saved, [regex]::Escape($keys))).Count -eq 4)
$mode = if ([IO.File]::ReadAllText((Join-Path $dir "session.json")) -match '"highlightMode"\s*:\s*"(\w+)"') { $Matches[1] } else { "<none>" }
Check "pre last pass in Custom Syntax: $mode" ($mode -eq "custom")

Close-App; Hide-Backdrop
