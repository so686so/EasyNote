# Not a check: takes the pictures of README.md (docs/images). Start through run.ps1 like a scenario:
#   run.ps1 tools\verify\readme-shots.ps1 [output folder]
#   with $env:README_SHOTS = "main,help" for some of them; all when unset.
# The helpers (frames, key tags, the pointer, the GIF writer) are those of the help pictures
# (help-shots.ps1); the pictures themselves are in readme-shots-list.ps1.
# The files land in the output folder and are copied to docs/images by hand after a look.
param([string]$Exe, [string]$ShotDir)
$env:HELP_SHOTS = if ($env:README_SHOTS) { $env:README_SHOTS } else { "" }
. (Join-Path $PSScriptRoot "help-shots.ps1") -Exe $Exe -ShotDir $ShotDir -List "readme-shots-list.ps1"
