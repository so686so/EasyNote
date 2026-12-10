# Scenario (SPEC-034): colours inside fenced code blocks, by language.
# Each block is pasted as the whole text of tab 1; the colours are read as pixels of its code
# line (line 2). Start through run.ps1. Takes the mouse and the keyboard for about two minutes.
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")
$LF = "`n"

function Main { $script:p.MainWindowHandle }
function Scale { [W]::GetDpiForWindow((Main)) / 96.0 }
function Origin { $o = New-Object W+POINT; [void][W]::ClientToScreen((Main), [ref]$o); $o }
# The pixels of one text line (CSS px band of the line, right of the line numbers).
function Line-Pixels($n, $name) {
  $o = Origin; $s = Scale
  $x = 40; $y = 35 + 21 * ($n - 1); $w = 640; $h = 21
  $bmp = New-Object Drawing.Bitmap ([int]($w * $s)), ([int]($h * $s))
  $g = [Drawing.Graphics]::FromImage($bmp)
  $g.CopyFromScreen([int]($o.X + $x * $s), [int]($o.Y + $y * $s), 0, 0, $bmp.Size); $g.Dispose()
  if ($name) { $bmp.Save((Join-Path $ShotDir $name)) }
  $rect = New-Object Drawing.Rectangle 0, 0, $bmp.Width, $bmp.Height
  $data = $bmp.LockBits($rect, [Drawing.Imaging.ImageLockMode]::ReadOnly, [Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $bytes = New-Object byte[] ($data.Stride * $data.Height)
  [Runtime.InteropServices.Marshal]::Copy($data.Scan0, $bytes, 0, $bytes.Length)
  $bmp.UnlockBits($data); $bmp.Dispose()
  , $bytes
}
# SPEC-034 3.3 colours, and the one markdown code colour.
$colour = @{
  keyword = "569cd6"; control = "c586c0"; string = "ce9178"; number = "b5cea8"; comment = "6a9955"
  function = "dcdcaa"; type = "4ec9b0"; variable = "9cdcfe"
}
# How many pixels of the line are within a small distance of the colour. Thin blue strokes
# never reach their full colour (the brightest pixel of a blue keyword is about #729bd1).
function Count($bytes, $hex, $within = 40) {
  $r = [Convert]::ToInt32($hex.Substring(0, 2), 16); $g = [Convert]::ToInt32($hex.Substring(2, 2), 16); $b = [Convert]::ToInt32($hex.Substring(4, 2), 16)
  $n = 0
  for ($i = 0; $i -lt $bytes.Length; $i += 4) {
    if ([math]::Abs($bytes[$i + 2] - $r) + [math]::Abs($bytes[$i + 1] - $g) + [math]::Abs($bytes[$i] - $b) -le $within) { $n++ }
  }
  $n
}
# Teal strokes come out with more red still (#7ec6b1 for #4ec9b0). Only teal gets the wider
# distance: green #b5cea8 and yellow #dcdcaa are 59 apart.
function Has($bytes, $kind) { (Count $bytes $colour[$kind] $(if ($kind -eq "type") { 56 } else { 40 })) -ge 4 }
function Paste-Text($text) {
  [Windows.Forms.Clipboard]::SetText($text.Replace("`r`n", "`n"))
  Send-Keys "^a" 200; Send-Keys "^v" 1200
}
function Block($info, $code) { "``````$info$LF$code$LF``````$LF" }
# Pastes a block and checks that each listed colour shows on its code line.
function Expect-Colours($label, $info, $code, $kinds, $shot) {
  Paste-Text (Block $info $code)
  $px = Line-Pixels 2 $shot
  $missing = @($kinds | Where-Object { -not (Has $px $_) })
  Check "$label (${info}): $($kinds -join ', ')$(if ($missing) { " - missing $($missing -join ', ')" })" ($missing.Count -eq 0)
}
function Expect-None($label, $kinds) {
  $px = Line-Pixels 2
  $shown = @($kinds | Where-Object { Has $px $_ })
  Check "${label}: no $($kinds -join ', ')$(if ($shown) { " - shown $($shown -join ', ')" })" ($shown.Count -eq 0)
}

$clip = [Windows.Forms.Clipboard]::GetText()
Seed-Tab 1 "x$LF"
Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }
[void][W]::SetCursorPos(1300, 950)

"--- AC-1: each language ---"
$py = 'def f(): return "x"  # note'
Expect-Colours "034 AC-1 JSON" "json" '{"key": 1, "on": true}' @("variable", "number", "keyword") "json.png"
Expect-Colours "034 AC-1 XML" "xml" '<item id="1"><!-- note --></item>' @("keyword", "variable", "string", "comment")
Expect-Colours "034 AC-1 YAML" "yaml" 'key: "value" # note' @("string", "comment")
Expect-Colours "034 AC-1,7 CSV" "csv" 'name,"a,b",3,x' @("variable", "string", "number", "function") "csv.png"
Expect-Colours "034 AC-1 C" "c" 'int main() { return 0; } // note' @("control", "number", "comment")
Expect-Colours "034 AC-1 C++" "cpp" 'auto s = "x"; // note' @("string", "comment")
Expect-Colours "034 AC-1 Java" "java" 'class A { String s = "x"; } // note' @("keyword", "string", "comment")
Expect-Colours "034 AC-1 Python" "python" $py @("keyword", "control", "string", "comment") "python.png"
Expect-Colours "034 AC-1 Bash" "bash" 'if true; then echo "x"; fi # note' @("keyword", "comment")
Expect-Colours "034 AC-1 C#" "csharp" 'public class A { string s = "x"; } // note' @("keyword", "string", "comment")
Expect-Colours "034 AC-1 JavaScript" "javascript" 'const a = "x"; // note' @("keyword", "string", "comment")
Expect-Colours "034 AC-1 TypeScript" "typescript" 'let a: number = 1; // note' @("keyword", "type", "number", "comment") "typescript.png"
Expect-Colours "034 AC-1 CMake" "cmake" 'set(A "x") # note' @("comment")
Expect-Colours "034 AC-1 HTML" "html" '<div class="a"><!-- note --></div>' @("keyword", "variable", "string", "comment")
Expect-Colours "034 AC-1,7 Makefile" "makefile" 'all: main.o # note' @("function", "comment")
Expect-Colours "034 AC-1 PowerShell" "powershell" '$a = "x" # note' @("string", "comment")
Expect-Colours "034 AC-1 Rust" "rust" 'fn main() { let s = "x"; } // note' @("keyword", "string", "comment")
Expect-Colours "034 AC-1 SQL" "sql" "SELECT a FROM t WHERE b = 'x' -- note" @("keyword", "string", "comment")

"--- AC-2: aliases, case, words after the name ---"
Expect-Colours "034 AC-2 upper case" "PY" $py @("keyword", "comment")
Expect-Colours "034 AC-2 title after the name" 'Js title="a.js"' 'const a = "x"; // note' @("keyword", "comment")
Expect-Colours "034 AC-2 alias" "c#" 'public class A { } // note' @("keyword", "comment")
Expect-Colours "034 AC-2 alias" "ps1" '$a = "x" # note' @("string", "comment")

"--- AC-3: unknown or missing name ---"
Paste-Text (Block "foo" $py); Expect-None "034 AC-3 unknown name keeps one colour" @("keyword", "control", "comment")
Check "034 AC-3 unknown name: the code orange" (Has (Line-Pixels 2) "string")
Paste-Text (Block "" $py); Expect-None "034 AC-3 no name keeps one colour" @("keyword", "control", "comment")

"--- AC-4: renaming the language ---"
Paste-Text (Block "python" $py)
Send-Keys "^{HOME}" 200; Send-Keys "{END}" 200; Send-Keys "{BACKSPACE 6}" 300; Send-Keys "rust" 1200
$px = Line-Pixels 2 "renamed-rust.png"
Check "034 AC-4 python -> rust: # is no comment in Rust" (-not (Has $px "comment"))
Check "034 AC-4 python -> rust: return still a keyword" (Has $px "control")
Send-Keys "{BACKSPACE 4}" 1000
Expect-None "034 AC-4 name removed: one colour again" @("keyword", "control", "comment")

"--- AC-5: highlight modes ---"
Paste-Text (Block "python" $py)
# SPEC-037 3.1 2: the Custom Syntax mode keeps the language colours.
Click-Mode; $px = Line-Pixels 2
Check "034 AC-5 Custom Syntax: language colours kept" ((Has $px "keyword") -and (Has $px "comment"))
Click-Mode; Expect-None "034 AC-5 None Syntax" @("keyword", "control", "comment")
Click-Mode; $px = Line-Pixels 2
Check "034 AC-5 back to Markdown Syntax: colours again" ((Has $px "keyword") -and (Has $px "comment"))

"--- AC-10: copy gives the text unchanged ---"
$text = Block "python" $py
Paste-Text $text
[Windows.Forms.Clipboard]::SetText("-"); Send-Keys "^a" 200; Send-Keys "^c" 400
Check "034 AC-10 copied text is the original" ([Windows.Forms.Clipboard]::GetText().Replace("`r`n", "`n") -ceq $text)

Send-Keys "^a" 200; Send-Keys "{DELETE}" 300
Close-App; Hide-Backdrop
if ($clip) { [Windows.Forms.Clipboard]::SetText($clip) }
