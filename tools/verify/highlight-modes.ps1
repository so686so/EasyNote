# Example scenario (SPEC-004): cycles the highlight modes, checks that the mode is saved,
# and takes the screenshots used in README.md.
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")
Seed-Tab 1 ([IO.File]::ReadAllText((Join-Path $PSScriptRoot "sample.md")))
Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }
[void][W]::SetCursorPos(1200, 900); Start-Sleep -Milliseconds 400
Full-Shot "screenshot-main.png"
Send-Keys "^f" 400; Send-Keys "EasyNote" 500; [void][W]::SetCursorPos(1200, 900); Start-Sleep -Milliseconds 300
Full-Shot "screenshot-find.png"; Send-Keys "{ESC}" 300
Click-Mode; Click-Mode
Close-App
Check "004 AC-6 mode saved asoff: $(Mode)" ((Mode) -eq "off")
$ms = Start-App; "start: $ms ms"; Park 1000 720
Click-Mode
Close-App; Hide-Backdrop
Check "004 AC-6 mode saved asmarkdown: $(Mode)" ((Mode) -eq "markdown")