# Scenario (SPEC-017 3.6, AC-20): with the default settings English words are suggested and
# 한글 words are not (Tab then indents). 한글 is typed through the input method (한/영 key).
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
function Toggle-Hangul { [K]::Press(0x15, 0); Start-Sleep -Milliseconds 400 }

Seed-Tab 1 (Lines "EasyNote 프로젝트" "")

Show-Backdrop
$ms = Start-App; "start: $ms ms"; Park 1000 720
if (-not (In-Front)) { "window could not be brought to the front - aborting"; Close-App; Hide-Backdrop; exit 1 }

Send-Keys "^{END}" 300; Send-Keys "Ea" 400; Send-Keys "{TAB}" 400; Send-Keys "{ENTER}" 300
Toggle-Hangul
Send-Keys "vmfh" 500
Full-Shot "d1-hangul-no-suggestion.png"
Send-Keys "{TAB}" 500; Send-Keys "r" 400
Toggle-Hangul
Send-Keys "^s" 500
$ok = (Tab 1) -ceq (Lines "EasyNote 프로젝트" "EasyNote" "프로    ㄱ")
Check "017 AC-20 default: English is suggested, 한글 is not (Tab indents)" $ok
if (-not $ok) { Tab 1 }

Close-App; Hide-Backdrop
$saved = [IO.File]::ReadAllText((Join-Path $dir "session.json"))
Check "017 AC-20 the default is saved" (($saved -replace '\s', '').Contains('"wordSuggest":{"english":true,"hangul":false}'))
