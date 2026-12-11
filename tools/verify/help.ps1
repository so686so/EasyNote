# Scenario (SPEC-013): the help window behind F1, > help and > 도움말.
# Whether it was open is read from the text (letters typed while it is up do not reach the
# tab); the tree, the cards and the place it opens at again are compared as pixels of the
# window, and captured for a look.
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")

function Away { [void][W]::SetCursorPos(1300, 950); Start-Sleep -Milliseconds 300 }
function Saved($n) { Send-Keys "^s" 500; Tab $n }
function Expect($label, $actual, $expected) {
  $ok = $actual -ceq $expected
  Check $label $ok
  if (-not $ok) { "--- got ---"; $actual; "--- expected ---"; $expected }
}
function Main { $script:p.MainWindowHandle }
function Scale { [W]::GetDpiForWindow((Main)) / 96.0 }
function Origin { $o = New-Object W+POINT; [void][W]::ClientToScreen((Main), [ref]$o); $o }
function Client { $r = New-Object W+RECT; [void][W]::GetClientRect((Main), [ref]$r); $s = Scale; @{ W = $r.R / $s; H = $r.B / $s } }
function Click-At($x, $y) {
  $o = Origin; $s = Scale
  [void][W]::SetCursorPos([int]($o.X + $x * $s), [int]($o.Y + $y * $s)); Start-Sleep -Milliseconds 300
  [W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 60; [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 500
}
function Run-Command($name) { Send-Keys "^+p" 600; Send-Keys $name 500; Send-Keys "{ENTER}" 900 }
# The pixels of a part of the window (CSS pixels of the client area), as bytes.
# With a name the picture is also saved, to look at when a comparison fails.
function Grab($area, $name) {
  $o = Origin; $s = Scale
  $bmp = New-Object Drawing.Bitmap ([int]($area.W * $s)), ([int]($area.H * $s))
  $g = [Drawing.Graphics]::FromImage($bmp)
  $g.CopyFromScreen([int]($o.X + $area.X * $s), [int]($o.Y + $area.Y * $s), 0, 0, $bmp.Size); $g.Dispose()
  if ($name) { $bmp.Save((Join-Path $ShotDir $name)) }
  $rect = New-Object Drawing.Rectangle 0, 0, $bmp.Width, $bmp.Height
  $data = $bmp.LockBits($rect, [Drawing.Imaging.ImageLockMode]::ReadOnly, [Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $bytes = New-Object byte[] ($data.Stride * $data.Height)
  [Runtime.InteropServices.Marshal]::Copy($data.Scan0, $bytes, 0, $bytes.Length)
  $bmp.UnlockBits($data); $bmp.Dispose()
  , $bytes
}
function Same($a, $b) { [Linq.Enumerable]::SequenceEqual([byte[]]$a, [byte[]]$b) }

# What the user had on the clipboard comes back at the end.
$clip = [Windows.Forms.Clipboard]::GetText()

Seed-Tab 1 ""
Seed-Tab 2 ""
Seed-Tab 3 ""
Seed-Tab 4 ""
Seed-Tab 5 ""

Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }

# Where the window of the help is (3.2: 90% of the text area, at most 900 x 640, in the middle).
$size = Client
$hostTop = 31; $hostH = $size.H - 31 - 22
$pw = [Math]::Min(900, 0.9 * ($size.W - 24)); $ph = [Math]::Min(640, $hostH - 24)
$pl = ($size.W - $pw) / 2; $pt = $hostTop + ($hostH - $ph) / 2
$closeX = $pl + $pw - 24; $headY = $pt + 22
# The tree stops above the toasts of Ctrl+S (bottom left); the list leaves out its scroll bar.
$tree = @{ X = $pl + 4; Y = $pt + 52; W = 240; H = $ph - 130 }
$main = @{ X = $pl + 258; Y = $pt + 52; W = $pw - 282; H = $ph - 60 }
$mainTop = @{ X = $main.X; Y = $main.Y; W = $main.W; H = 110 }
$panel = @{ X = $pl + 4; Y = $pt + 4; W = $pw - 8; H = $ph - 8 }
"client {0:N0}x{1:N0}, help window at {2:N0},{3:N0} {4:N0}x{5:N0}" -f $size.W, $size.H, $pl, $pt, $pw, $ph

# AC-1: F1 opens and Esc closes; a letter typed while it is up does not reach the text.
Away
Send-Keys "{F1}" 800; Full-Shot "h1-open.png"
Send-Keys "z" 300; Send-Keys "{ESC}" 500; Send-Keys "a" 300
Expect "013 AC-1 F1 opens, Esc closes, the text has the focus again" (Saved 1) "a"
# AC-1: F1 again closes it.
Send-Keys "{F1}" 800; Send-Keys "z" 300; Send-Keys "{F1}" 500; Send-Keys "b" 300
Expect "013 AC-1 F1 closes" (Saved 1) "ab"
# AC-1: > help opens it; the close button closes it.
Run-Command "help"; Send-Keys "z" 300; Click-At $closeX $headY; Send-Keys "c" 300
Expect "013 AC-1 > help opens, the close button closes" (Saved 1) "abc"
# AC-1: > 도움말 opens it (pasted into the palette); a press outside the window closes it.
[Windows.Forms.Clipboard]::SetText("도움말")
Send-Keys "^+p" 600; Send-Keys "^v" 500; Send-Keys "{ENTER}" 900; Send-Keys "z" 300
Click-At 16 ($hostTop + 200); Send-Keys "d" 300
Expect "013 AC-1 > 도움말 opens, a press outside closes" (Saved 1) "abcd"

# AC-2: 단축키별 changes the tree; 기능별 brings it back. Tab puts the focus on the tree again,
# so that both pictures have it at the same place.
Send-Keys "{F1}" 800; Away
$t0 = Grab $tree "c-tree-first.png"
Click-At ($closeX - 58) $headY; Send-Keys "{TAB}" 300; Away
$t1 = Grab $tree; Full-Shot "h2-by-keys.png"
Check "013 AC-2 단축키별 changes the tree" (-not (Same $t0 $t1))
Click-At ($closeX - 124) $headY; Send-Keys "{TAB}" 300; Away
Full-Shot "h3-by-function.png"
Check "013 AC-2 기능별 brings the first tree back" (Same $t0 (Grab $tree "c-tree-back.png"))

# AC-3 and AC-6 (keys): ↓ and Enter in the tree choose the first group; only its cards are shown.
$m0 = Grab $main
Send-Keys "{DOWN}" 300; Send-Keys "{ENTER}" 500
Full-Shot "h4-group.png"
Check "013 AC-3 a group of level 2 shows its own cards" (-not (Same $m0 (Grab $main)))
# ← goes up to level 1; ← again folds it, → unfolds it.
Send-Keys "{LEFT}" 300; $ta = Grab $tree
Send-Keys "{LEFT}" 400
Check "013 AC-6 ← folds level 1" (-not (Same $ta (Grab $tree)))
Send-Keys "{RIGHT}" 400
Check "013 AC-6 → unfolds it again" (Same $ta (Grab $tree))

# AC-4: Tab goes to the cards; Enter on the third card opens it in place: nothing above it
# moves. Enter again closes it.
Send-Keys "{TAB}" 300; Send-Keys "{DOWN}" 300; Send-Keys "{DOWN}" 400
$top0 = Grab $mainTop "c-top-closed.png"; $all0 = Grab $main
Send-Keys "{ENTER}" 800
Full-Shot "h5-card-open.png"
Check "013 AC-4 Enter opens the card" (-not (Same $all0 (Grab $main)))
Check "013 AC-4 the cards above it did not move" (Same $top0 (Grab $mainTop "c-top-opened.png"))
Send-Keys "{ENTER}" 500
Check "013 AC-4 Enter again closes it" (Same $all0 (Grab $main))
# AC-4: a press on the same card (the third: cards are about 64 px apart below the crumb)
# opens it as well, in place. A press leaves no focus ring, so the closed picture for the
# presses is taken after one press to open and one to close.
$cardX = $main.X + 120; $cardY = $main.Y + 178
Click-At $cardX $cardY; Away
Full-Shot "h6-card-pressed.png"
Check "013 AC-4 a press: the cards above did not move" (Same $top0 (Grab $mainTop))
Click-At $cardX $cardY; Away
$c0 = Grab $main
Click-At $cardX $cardY; Away
Check "013 AC-4 a press opens the card" (-not (Same $c0 (Grab $main)))
Click-At $cardX $cardY; Away
Check "013 AC-4 a second press closes it" (Same $c0 (Grab $main))

# AC-6: it opens again where it was left: by keys, the list scrolled, the focus in the tree.
Click-At ($closeX - 58) $headY; Send-Keys "{TAB}" 300; Send-Keys "{TAB}" 300
for ($i = 0; $i -lt 14; $i++) { Send-Keys "{DOWN}" 120 }
Send-Keys "{TAB}" 400; Away
$p0 = Grab $panel; Full-Shot "h7-before-close.png"
Send-Keys "{ESC}" 500; Send-Keys "{F1}" 900; Away
Full-Shot "h8-opened-again.png"
Check "013 AC-6 opens again by keys, at the same group and scroll" (Same $p0 (Grab $panel))
Send-Keys "{ESC}" 500; Send-Keys "e" 300
Expect "013 AC-1 the text after the last close" (Saved 1) "abcde"

# SPEC-066 AC-5: a picture of a card whose detail has bold headings and an empty line between
# the groups (마크다운 작성, the sixth card: 테이블 칸 이동과 정렬). Looked at, not judged here.
# A fresh start: the help opens at its first category.
Close-App; Start-Sleep -Milliseconds 800
$ms = Start-App; "restart: $ms ms"; Park 1000 720
# The tree: four groups of the first category, then 마크다운 작성; Enter chooses it.
Send-Keys "{F1}" 900; for ($i = 0; $i -lt 5; $i++) { Send-Keys "{DOWN}" 200 }; Send-Keys "{ENTER}" 600; Send-Keys "{TAB}" 400
for ($i = 0; $i -lt 5; $i++) { Send-Keys "{DOWN}" 200 }
Send-Keys "{ENTER}" 1200; Away
Full-Shot "h9-bold-detail.png"
Send-Keys "{ESC}" 500

Close-App; Hide-Backdrop
if ($clip) { [Windows.Forms.Clipboard]::SetText($clip) } else { [Windows.Forms.Clipboard]::Clear() }
