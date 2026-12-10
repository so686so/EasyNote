# Scenario (SPEC-002): line breaks of pasted text. The clipboard is filled by the script,
# pasted with Ctrl+V, and the result is read back from the saved tab text (Ctrl+S).
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")

Seed-Tab 2 "x`nx`nx"
Seed-Tab 3 "locked text"
function C([int]$code) { [string][char]$code }
$CR = C 13; $LF = C 10
function Paste($text, $wait = 500) { [Windows.Forms.Clipboard]::SetText($text); Start-Sleep -Milliseconds 150; Send-Keys "^v" $wait }
function Replace-All($text) { Send-Keys "^a" 200; Paste $text }
function Saved($n) { Send-Keys "^s" 500; Tab $n }
function Shown($text) { $text.Replace($CR, "<CR>").Replace($LF, "<LF>") }
function Expect($label, $actual, $expected) { Check "$label -> $(Shown $actual)" ($actual -ceq $expected) }
$clipboardBefore = [Windows.Forms.Clipboard]::GetText()

Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }

# AC-1, AC-5: CRLF, CR and LF mixed.
Paste "a${CR}${LF}b${CR}c${LF}d"
Expect "002 AC-1,5 mixed breaks" (Saved 1) "a${LF}b${LF}c${LF}d"
# AC-2: CR CR LF is one break.
Replace-All "a${CR}${CR}${LF}b${CR}${CR}${LF}c"
Expect "002 AC-2 CR CR LF" (Saved 1) "a${LF}b${LF}c"
# AC-3: a blank line stays.
Replace-All "a${CR}${LF}${CR}${LF}b"
Expect "002 AC-3 blank line kept" (Saved 1) "a${LF}${LF}b"
# AC-4: the unusual separators.
Replace-All ("a" + (C 0x2028) + "b" + (C 0x2029) + "c" + (C 0x85) + "d" + (C 0x0B) + "e" + (C 0x0C) + "f")
Expect "002 AC-4,5 unusual separators" (Saved 1) "a${LF}b${LF}c${LF}d${LF}e${LF}f"
[void][W]::SetCursorPos(1300, 950); Start-Sleep -Milliseconds 300
Full-Shot "l1-separators.png"
# AC-6: one undo brings back what was there before the paste.
Send-Keys "^z" 400
Expect "002 AC-6 one undo" (Saved 1) "a${LF}${LF}b"

# AC-8: three selections (x, Ctrl+D twice), three CRLF lines: one line each.
Send-Keys "^{TAB}" 600; Send-Keys "^{HOME}" 200; Send-Keys "+{RIGHT}" 200; Send-Keys "^d" 250; Send-Keys "^d" 250
Paste "A${CR}${LF}B${CR}${LF}C"
Expect "002 AC-8 one line per cursor" (Saved 2) "A${LF}B${LF}C"

# AC-9: a locked tab refuses the paste.
Send-Keys "^{TAB}" 600; Send-Keys "%l" 500; Paste "nope${CR}${LF}nope"
[void][W]::SetCursorPos(1300, 950); Start-Sleep -Milliseconds 200
Full-Shot "l2-locked.png"
Send-Keys "%l" 500
Expect "002 AC-9 locked tab unchanged" (Saved 3) "locked text"

# AC-10: about 1 MB of CRLF text.
Send-Keys "^{TAB}" 600
$big = (1..16000 | ForEach-Object { "line $_ of the pasted text, long enough to make this one megabyte" }) -join "${CR}${LF}"
[Windows.Forms.Clipboard]::SetText($big); Start-Sleep -Milliseconds 300
$sw = [Diagnostics.Stopwatch]::StartNew(); Send-Keys "^v" 0; $sent = $sw.ElapsedMilliseconds
Start-Sleep -Milliseconds 700; Full-Shot "l3-big-after-0.7s.png"
$t = Saved 4
"AC-10 pasted $([math]::Round($big.Length / 1MB, 2)) MB, Ctrl+V handled in $sent ms"
Check "002 AC-10 big paste: 16000 lines, no CR" (($t.Split($LF).Count -eq 16000) -and (-not $t.Contains($CR)))

Close-App; Hide-Backdrop
if ($clipboardBefore) { [Windows.Forms.Clipboard]::SetText($clipboardBefore) } else { [Windows.Forms.Clipboard]::Clear() }
