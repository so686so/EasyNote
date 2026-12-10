# Scenario (SPEC-061, SPEC-062): the notice of a new version, the skipped version, the look by
# hand, and the "what is new" popup after an update. No network: the app reads a stand-in
# file in place of latest.json (EASYNOTE_UPDATE_FILE). Installing is not part of this (there
# is nothing to download behind the file); that is checked with a real release.
# What the app knows is read from session.json; whether a box is up from the letters typed
# while it is up (they do not reach the tab); the button from the pixels of the status bar.
# Start through run.ps1. About four minutes (the app waits five seconds before each look).
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")

function Away { [void][W]::SetCursorPos(1300, 950); Start-Sleep -Milliseconds 300 }
function Saved($n) { Send-Keys "^s" 500; Tab $n }
function Session { Start-Sleep -Milliseconds 1800; [IO.File]::ReadAllText((Join-Path $dir "session.json")) | ConvertFrom-Json }
function Run-Command($name) { Send-Keys "^+p" 600; Send-Keys $name 500; Send-Keys "{ENTER}" 900 }
$plain = New-Object Text.UTF8Encoding($false)
function Write-Session($json) { New-Item -ItemType Directory -Force $dir | Out-Null; [IO.File]::WriteAllText((Join-Path $dir "session.json"), $json, $plain) }
function Reset-Notes { if (Test-Path $dir) { Remove-Item $dir -Recurse -Force }; 1..5 | ForEach-Object { Seed-Tab $_ "" } }

# The version of the build, and the versions the stand-in file offers.
$conf = [IO.File]::ReadAllText((Join-Path $PSScriptRoot "..\..\src-tauri\tauri.conf.json"))
if ($conf -notmatch '"version"\s*:\s*"(\d+)\.(\d+)\.(\d+)"') { "no version in tauri.conf.json"; exit 1 }
$now = "$($Matches[1]).$($Matches[2]).$($Matches[3])"
$next = "$($Matches[1]).$($Matches[2]).$([int]$Matches[3] + 1)"
$after = "$($Matches[1]).$($Matches[2]).$([int]$Matches[3] + 2)"
$file = Join-Path $ShotDir "update-stand-in.json"
$env:EASYNOTE_UPDATE_FILE = $file
function Offer($version) {
  if ($version) { [IO.File]::WriteAllText($file, "{`"version`":`"$version`",`"notes`":`"### 쓰기\n- 시험용 첫 줄\n- 시험용 둘째 줄`"}", $plain) }
  elseif (Test-Path $file) { Remove-Item $file }
}
"build $now, stand-in versions $next and $after"

# The right 420 px of the status bar, as light pixels by column (the button is bold white text).
function Bar-Columns {
  $h = $script:p.MainWindowHandle
  $c = New-Object W+RECT; [void][W]::GetClientRect($h, [ref]$c)
  $o = New-Object W+POINT; [void][W]::ClientToScreen($h, [ref]$o)
  $s = [W]::GetDpiForWindow($h) / 96.0
  $w = [int](420 * $s); $t = [int](22 * $s)
  $bmp = New-Object Drawing.Bitmap $w, $t
  $g = [Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen($o.X + $c.R - $w, $o.Y + $c.B - $t, 0, 0, $bmp.Size); $g.Dispose()
  $cols = New-Object int[] $w
  for ($x = 0; $x -lt $w; $x++) { for ($y = 2; $y -lt $t - 2; $y += 2) { $p = $bmp.GetPixel($x, $y); if ($p.R -gt 200 -and $p.G -gt 200 -and $p.B -gt 200) { $cols[$x]++ } } }
  $bmp.Dispose()
  @{ Cols = $cols; W = $w; Scale = $s; Left = $c.R / $s - 420 }
}
function Light($bar) { ($bar.Cols | Measure-Object -Sum).Sum }
# Where the bar has light pixels that `base` does not: the middle of the new button (CSS px).
function New-Button-X($bar, $base) {
  $xs = @(0..($bar.W - 1) | Where-Object { $bar.Cols[$_] -gt 0 -and $base.Cols[$_] -eq 0 })
  if ($xs.Count -lt 10) { return $null }
  $bar.Left + (($xs | Measure-Object -Minimum).Minimum + ($xs | Measure-Object -Maximum).Maximum) / 2 / $bar.Scale
}
function Click-Bar($x) {
  $h = $script:p.MainWindowHandle
  $c = New-Object W+RECT; [void][W]::GetClientRect($h, [ref]$c)
  $o = New-Object W+POINT; [void][W]::ClientToScreen($h, [ref]$o)
  $s = [W]::GetDpiForWindow($h) / 96.0
  [void][W]::SetCursorPos([int]($o.X + $x * $s), [int]($o.Y + $c.B - 11 * $s)); Start-Sleep -Milliseconds 300
  [W]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 60; [W]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 900
}
function Start-Again([switch]$News) {
  if ($script:p -and -not $script:p.HasExited) { Close-App }
  if ($News) { [void](Start-App -News) } else { [void](Start-App) }
  Park 1000 720; Away
}
# The look comes five seconds after the window; the session is written about a second later.
function After-Look { Start-Sleep -Milliseconds 7000 }

Show-Backdrop

# --- no new version: the bar as it is (the same cursor text in every run below) ---
Reset-Notes; Offer $null
Start-Again
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }
After-Look
$base = Bar-Columns
$s = Session
Check "062 AC-4 a new installation shows no popup: letters reach the text at once" ($(Send-Keys "a" 300; Saved 1) -eq "a")
Check "062 AC-4 a new installation takes the version of the build as seen ($($s.update.lastSeen))" ($s.update.lastSeen -eq $now)
Check "061 AC-9 nothing is said when latest.json cannot be read (no button, $(Light $base) light px)" ($null -eq $s.update.found)
Check "061 AC-9 a look that failed is not the last look" (-not $s.update.checkedAt)
Run-Command "check update"; Full-Shot "u0-could-not-check.png"
Check "061 AC-9 a look by hand that fails opens no box (a warning toast instead)" ($(Send-Keys "b" 300; Saved 1) -eq "ab")

# --- a new version is out: button and toast, some seconds after the start (061 AC-1) ---
Reset-Notes; Offer $next
Start-Again
Send-Keys "c" 300
After-Look; Full-Shot "u1-button-and-toast.png"
$offer = Bar-Columns; $s = Session
Check "061 AC-1 the look found $next" ($s.update.found.version -eq $next)
Check "061 AC-1 its toast was shown once (noticed $($s.update.noticed))" ($s.update.noticed -eq $next)
Check "061 AC-1 the status bar has the button ($(Light $base) -> $(Light $offer) light px)" ((Light $offer) -gt (Light $base) + 40)
Check "061 AC-1 the text kept the focus: what was typed meanwhile is there" ($(Send-Keys "d" 300; Saved 1) -eq "cd")
$bx = New-Button-X $offer $base
Check "pre found the button in the bar (x $bx)" ($null -ne $bx)

# AC-3, AC-13: the button opens the box; Esc closes it and is not a refusal.
if ($bx) { Click-Bar $bx }; Away; Full-Shot "u2-box.png"
Send-Keys "zz" 300; Send-Keys "{ESC}" 600; Send-Keys "e" 300
Check "061 AC-3 the box was up (letters typed meanwhile did not reach the text)" ((Saved 1) -eq "cde")
Check "061 AC-13 Esc is no refusal: nothing skipped" (-not (Session).update.skipped)
Check "061 AC-13 the button is still there ($(Light (Bar-Columns)) light px)" ((Light (Bar-Columns)) -gt (Light $base) + 40)

# AC-2: within a day the start does not look again (the stand-in now offers a higher version).
Offer $after
Start-Again; After-Look
$s = Session
Check "061 AC-2 no second look within a day (still $($s.update.found.version))" ($s.update.found.version -eq $next)
Check "061 AC-2 the button of the known version is back ($(Light (Bar-Columns)) light px)" ((Light (Bar-Columns)) -gt (Light $base) + 40)
Offer $next

# AC-5: "이 버전 알람 건너뛰기" (Shift+Tab from the main button, Enter).
if ($bx) { Click-Bar $bx }; Send-Keys "+{TAB}" 300; Send-Keys "{ENTER}" 900; Away; Full-Shot "u3-skipped.png"
$s = Session
Check "061 AC-5 the version is skipped ($($s.update.skipped))" ($s.update.skipped -eq $next)
Start-Sleep -Milliseconds 2600
$gone = Bar-Columns
Check "061 AC-5 the button is gone ($(Light $gone) light px, $(Light $base) without)" ([Math]::Abs((Light $gone) - (Light $base)) -lt 20)

# AC-7: a look by hand shows the skipped version as well.
Run-Command "check update"; Away; Full-Shot "u4-skipped-by-hand.png"
Send-Keys "zz" 300; Send-Keys "{ESC}" 600; Send-Keys "f" 300
Check "061 AC-7 > check update opens the box of the skipped version" ((Saved 1) -eq "cdef")

# AC-5: the skipped version stays quiet at later starts, also when a new look is due.
Close-App
$j = [IO.File]::ReadAllText((Join-Path $dir "session.json")) -replace '"checkedAt"\s*:\s*\d+', '"checkedAt":1'
Write-Session $j
Start-Again; After-Look
$s = Session
Check "061 AC-5 a new look was made (checkedAt $($s.update.checkedAt))" ($s.update.checkedAt -gt 1)
Check "061 AC-5 the skipped version is not offered again ($(Light (Bar-Columns)) light px)" ([Math]::Abs((Light (Bar-Columns)) - (Light $base)) -lt 20)

# AC-6: a higher version is offered again.
Close-App; Offer $after
$j = [IO.File]::ReadAllText((Join-Path $dir "session.json")) -replace '"checkedAt"\s*:\s*\d+', '"checkedAt":1'
Write-Session $j
Start-Again; After-Look; Full-Shot "u5-higher-version.png"
$s = Session
Check "061 AC-6 $after is found and noticed (noticed $($s.update.noticed), skipped $($s.update.skipped))" ($s.update.found.version -eq $after -and $s.update.noticed -eq $after)
Check "061 AC-6 the button is back ($(Light (Bar-Columns)) light px)" ((Light (Bar-Columns)) -gt (Light $base) + 40)

# SPEC-063 AC-9, AC-10: the settings window, 업데이트 (the last category: ↑ from 보기 goes
# round to it). Tab is on the refresh button inside the box of the versions.
$lookBefore = (Session).update.checkedAt
Send-Keys "{ESC}" 900; Send-Keys "{UP}" 600; Away; Full-Shot "u7-settings-update.png"
Send-Keys "{TAB}" 300; Send-Keys "{ENTER}" 1500; Full-Shot "u8-settings-refreshed.png"
$lookAfter = (Session).update.checkedAt
Check "063 AC-10 the refresh button of the settings looked again ($lookBefore -> $lookAfter)" ($lookAfter -gt $lookBefore)
# AC-11: 지금 업데이트하기 closes the settings and starts the update. Behind the stand-in file
# there is nothing to download: the update box says so (letters do not reach the text), Esc closes it.
Send-Keys "{TAB}" 300; Send-Keys "{ENTER}" 2000; Away; Full-Shot "u9-update-from-settings.png"
Send-Keys "zz" 300; Send-Keys "{ESC}" 700; Send-Keys "n" 300
Check "063 AC-11 the update started from the settings (its box was up, the settings closed)" ((Saved 1) -eq "cdefn")

# AC-8: the build is the newest: a look by hand says so and opens no box.
Offer $now
Run-Command "check update"; Full-Shot "u6-newest.png"
Send-Keys "g" 300
Check "061 AC-8 the newest version: no box" ((Saved 1) -eq "cdefng")
Start-Sleep -Milliseconds 2600
Check "061 AC-8 the button goes when nothing newer is out ($(Light (Bar-Columns)) light px)" ([Math]::Abs((Light (Bar-Columns)) - (Light $base)) -lt 20)

# AC-14: with the setting off the start does not look.
Close-App; Reset-Notes; Offer $next
Write-Session "{`"update`":{`"lastSeen`":`"$now`"},`"settings`":{`"updateCheck`":false}}"
Start-Again; After-Look
Send-Keys "h" 300; [void](Saved 1)
$s = Session
Check "061 AC-14 switched off: no look at the start" ($null -eq $s.update.found -and -not $s.update.checkedAt)
Check "061 AC-14 the setting is kept" ($s.settings.updateCheck -eq $false)
Run-Command "check update"; Send-Keys "zz" 300; Send-Keys "{ESC}" 600; Send-Keys "i" 300
Check "061 AC-14 a look by hand still works" ((Saved 1) -eq "hi")

# --- SPEC-062: the popup after an update ---
# AC-1, AC-6: a session that saw an older version: the popup is up at the start; Enter closes it.
Close-App; Reset-Notes; Offer $null
Write-Session "{`"update`":{`"lastSeen`":`"0.0.1`"}}"
Start-Again -News
Full-Shot "n1-popup.png"
Send-Keys "zz" 300; Send-Keys "{ENTER}" 600; Send-Keys "j" 300
Check "062 AC-1,6 the popup was up at the start; Enter closed it" ((Saved 1) -eq "j")
Check "062 AC-2 the version of the build is seen now ($((Session).update.lastSeen))" ((Session).update.lastSeen -eq $now)
# AC-2: not again at the next start.
Start-Again -News
Send-Keys "k" 300
Check "062 AC-2 no popup at the next start" ((Saved 1) -eq "jk")
# AC-5: "전체 변경 기록" changes it to the change log, and that counts as seen too.
# (The session written by hand has no cursor: Ctrl+End before the letter.)
Close-App; Write-Session "{`"update`":{`"lastSeen`":`"0.0.1`"}}"
Start-Again -News
Send-Keys "+{TAB}" 300; Send-Keys "{ENTER}" 700; Full-Shot "n2-log-from-popup.png"
Send-Keys "{ESC}" 500; Send-Keys "^{END}" 200; Send-Keys "l" 300
Check "062 AC-5 the change log closes with Esc, the text has the focus" ((Saved 1) -eq "jkl")
Check "062 AC-5 seen after the change log" ((Session).update.lastSeen -eq $now)
# 3.3: an older installer run again: no popup, the version of the build is taken.
Close-App; Write-Session "{`"update`":{`"lastSeen`":`"99.0.0`"}}"
Start-Again -News
Send-Keys "^{END}" 200; Send-Keys "m" 300
Check "pre 062 3.3 a higher version seen before: no popup" ((Saved 1) -eq "jklm")
Check "pre 062 3.3 the version of the build is taken ($((Session).update.lastSeen))" ((Session).update.lastSeen -eq $now)

Close-App; Hide-Backdrop
