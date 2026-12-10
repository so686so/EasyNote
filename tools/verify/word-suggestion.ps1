# Scenario (SPEC-017): the faint word suggestion, Tab to take it, Esc to turn it down.
# Results are read back from the saved tab text (Ctrl+S); what is only visible (the faint
# text) is captured. The last part types 한글 through the input method (한/영 key).
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")
Add-Type @'
using System; using System.Runtime.InteropServices;
public static class K {
  [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  public static void Press(byte vk, byte scan) { keybd_event(vk, scan, 0, UIntPtr.Zero); System.Threading.Thread.Sleep(40); keybd_event(vk, scan, 2, UIntPtr.Zero); }
}
'@

$LF = [string][char]10
function Lines { $args -join $LF }
function Away { [void][W]::SetCursorPos(1300, 950); Start-Sleep -Milliseconds 300 }
function Saved($n) { Send-Keys "^s" 500; Tab $n }
function Expect($label, $actual, $expected) {
  $ok = $actual -ceq $expected
  Check $label $ok
  if (-not $ok) { "--- got ---"; $actual; "--- expected ---"; $expected }
}
# A click in the text, in CSS pixels from the left and top of the client area.
function Click-Text($x, $y) {
  $h = $script:p.MainWindowHandle
  $o = New-Object W+POINT; [void][W]::ClientToScreen($h, [ref]$o)
  $scale = [W]::GetDpiForWindow($h) / 96.0
  [void][W]::SetCursorPos([int]($o.X + $x * $scale), [int]($o.Y + $y * $scale)); Start-Sleep -Milliseconds 200
  [W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 60; [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 400
}
# The 한/영 key.
# A tap on the Ctrl key alone.
# (With its scan code, as a real keyboard sends it: while 한글 is composed the page sees the
# key as "Process" and only the scan code tells that it is Ctrl.)
function Seed-Session($json) {
  New-Item -ItemType Directory -Force $dir | Out-Null
  [IO.File]::WriteAllText((Join-Path $dir "session.json"), $json, (New-Object Text.UTF8Encoding($false)))
}
function Tap-Ctrl { [K]::Press(0x11, 0x1D); Start-Sleep -Milliseconds 400 }
function Toggle-Hangul { [K]::Press(0x15, 0); Start-Sleep -Milliseconds 400 }

# SPEC-017 3.6: 한글 suggestions are off by default; this run switches them on.
Seed-Session '{"settings":{"wordSuggest":{"english":true,"hangul":true}}}'
Seed-Tab 1 (Lines "EasyNote" "")
Seed-Tab 2 (Lines "EasyNote" "")
Seed-Tab 3 (Lines "| EasyNote | b |" "|---|---|" "| ")
Seed-Tab 4 (Lines "EasyNote" "")
Seed-Tab 5 (Lines "프로그램 프로젝트" "")

Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }

# AC-1: nothing after one character, the rest of the word after two.
Send-Keys "^{END}" 300; Send-Keys "E" 400; Away
Full-Shot "w1-one-character-nothing.png"
Send-Keys "a" 400
Full-Shot "w2-suggestion.png"
# AC-7: the faint text is not in the saved text.
Expect "017 AC-7 the suggestion is not saved" (Saved 1) (Lines "EasyNote" "Ea")
# AC-2: Tab takes it; one undo.
Send-Keys "{TAB}" 400
Expect "017 AC-2 Tab takes the suggestion" (Saved 1) (Lines "EasyNote" "EasyNote")
Send-Keys "^z" 400
Expect "017 AC-2 one undo" (Saved 1) (Lines "EasyNote" "Ea")
# AC-4: typing on follows. AC-3: Esc turns it down for this word (Tab then indents); a new word gets one
# again (the nearest word is now the "Easy" just typed, AC-6).
Send-Keys "s" 400
Full-Shot "w3-follows-typing.png"
Send-Keys "{ESC}" 300; Send-Keys "y" 300
Full-Shot "w4-turned-down.png"
Send-Keys "{TAB}" 300; Send-Keys "x Ea" 400; Send-Keys "{TAB}" 400
Expect "017 AC-3,4,6 Esc turns down, Tab indents, a new word is suggested again" (Saved 1) (Lines "EasyNote" "Easy    x Easy")

# AC-5: moving the cursor removes it (Tab then indents); Enter does not take it.
Send-Keys "^{TAB}" 600; Send-Keys "^{END}" 300; Send-Keys "Ea" 400; Send-Keys "{LEFT}" 300; Send-Keys "{TAB}" 300
Send-Keys "{END}" 300; Send-Keys "{ENTER}" 300; Send-Keys "Ea" 400; Send-Keys "{ENTER}" 300; Send-Keys "z" 300
Expect "017 AC-5 cursor movement removes it, Enter ignores it" (Saved 2) (Lines "EasyNote" "E    a" "Ea" "z")

# AC-10: in a table Tab first takes the suggestion, then moves to the next cell (the "v" typed
# into the empty cell widens it until the next Tab lines the table up).
Send-Keys "^{TAB}" 600; Send-Keys "^{END}" 300; Send-Keys "Ea" 400; Send-Keys "{TAB}" 400; Send-Keys "{TAB}" 400; Send-Keys "v" 300
Expect "017 AC-10 table: Tab takes the suggestion, the next Tab moves on" (Saved 3) (Lines "| EasyNote | b   |" "| -------- | --- |" "| EasyNote | v    |")

# AC-12: with the find box open, Esc first turns the suggestion down, then closes the box.
Send-Keys "^{TAB}" 600; Send-Keys "^f" 500; Click-Text 500 400; Send-Keys "^{END}" 300; Send-Keys "Ea" 400; Away
Full-Shot "w5-find-open-suggestion.png"
Send-Keys "{ESC}" 400
Full-Shot "w6-esc-once-suggestion-gone.png"
Send-Keys "{ESC}" 400
Full-Shot "w7-esc-twice-find-closed.png"

# AC-15: lower case finds "EasyNote"; the typed letters stay as they are.
# AC-16: three candidates: the note above the faint text, a tap on Ctrl goes round them.
Send-Keys "{ENTER}" 300; Send-Keys "Eagle Earnest" 300; Send-Keys "{ENTER}" 300; Send-Keys "ea" 500; Away
Full-Shot "w12-three-candidates.png"
Tap-Ctrl
Full-Shot "w13-second-candidate.png"
Tap-Ctrl; Tap-Ctrl; Tap-Ctrl; Tap-Ctrl
# Now on the third (syNote). AC-17: Ctrl+S is a shortcut, not a tap: the candidate stays.
Send-Keys "^s" 500
Full-Shot "w14-third-candidate-after-ctrl-s.png"
# AC-19: Ctrl+Tab does not switch tabs while candidates are shown: it takes the one shown.
Send-Keys "^{TAB}" 500
Expect "017 AC-15,16,17,19 Ctrl goes round the candidates, Ctrl+S does not, typed case kept" (Saved 4) (Lines "EasyNote" "Ea" "Eagle Earnest" "easyNote")
# AC-17: Esc removes the faint text and the note.
Send-Keys " ea" 500; Send-Keys "{ESC}" 400
Full-Shot "w15-esc-removes-note.png"

# AC-8, AC-9: 한글 through the input method. "vmfh" are the keys of 프로.
Send-Keys "^{TAB}" 600; Send-Keys "^{END}" 300
Toggle-Hangul
Send-Keys "vmfh" 500
Full-Shot "w8-hangul-composing-suggestion.png"
Send-Keys "{TAB}" 500
Expect "017 AC-8 한글: Tab while composing takes the suggestion" (Saved 5) (Lines "프로그램 프로젝트" "프로젝트")
# The next consonant must join the syllable being composed although the faint text is shown.
Send-Keys "{ENTER}" 300; Send-Keys "vmfh" 500; Send-Keys "w" 400
Full-Shot "w9-hangul-next-consonant.png"
Send-Keys "pr" 500
Full-Shot "w10-hangul-suggestion-again.png"
Send-Keys "{TAB}" 500
Expect "017 AC-9 한글: composing goes on under the suggestion" (Saved 5) (Lines "프로그램 프로젝트" "프로젝트" "프로젝트")
# AC-18: a tap on Ctrl while composing shows the other word (Tab takes it); on the next line
# composing goes on after the tap ("r" joins as 록).
Send-Keys "{ENTER}" 300; Send-Keys "vmfh" 500
Full-Shot "w16-hangul-two-candidates.png"
Tap-Ctrl
Full-Shot "w17-hangul-second-candidate.png"
Send-Keys "{TAB}" 500; Send-Keys "{ENTER}" 300; Send-Keys "vmfh" 500; Tap-Ctrl; Send-Keys "r" 400; Send-Keys "m" 500; Send-Keys "{TAB}" 500
Expect "017 AC-18 한글: Ctrl while composing shows the next word, composing goes on" (Saved 5) (Lines "프로그램 프로젝트" "프로젝트" "프로젝트" "프로그램" "프로그램")
Toggle-Hangul

# AC-5: a tab that is left with a suggestion shown comes back without it (Tab then indents).
# (One candidate only: with several, Ctrl+Tab would take the suggestion, AC-19.)
Send-Keys "^{TAB}" 600; Send-Keys "^{END}" 300; Send-Keys " EasyN" 400
Send-Keys "^{TAB}" 600; Send-Keys "^+{TAB}" 600; Away
Full-Shot "w11-back-on-the-tab.png"
Send-Keys "{TAB}" 300; Send-Keys "q" 300
Expect "017 AC-5 switching tabs removes the suggestion" (Saved 1) (Lines "EasyNote" "Easy    x Easy EasyN    q")

Close-App; Hide-Backdrop
# AC-21: the setting is written back as it was read.
$saved = [IO.File]::ReadAllText((Join-Path $dir "session.json"))
Check "017 AC-21 the setting is kept in session.json" (($saved -replace '\s', '').Contains('"wordSuggest":{"english":true,"hangul":true}'))
