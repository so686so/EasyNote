# A small window that starts a real file drag (the same data a file manager gives) when the
# mouse is pressed on it. Used by file-drop.ps1; the files to drag are the lines of -List.
param([int]$X, [int]$Y, [string]$List, [string]$Ready)
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type @"
using System; using System.Runtime.InteropServices;
public static class Aware { [DllImport("user32.dll")] public static extern bool SetProcessDPIAware(); }
"@
[void][Aware]::SetProcessDPIAware()
$files = New-Object Collections.Specialized.StringCollection
foreach ($line in [IO.File]::ReadAllLines($List)) { if ($line) { [void]$files.Add($line) } }
$data = New-Object Windows.Forms.DataObject
$data.SetFileDropList($files)
$form = New-Object Windows.Forms.Form
$form.FormBorderStyle = 'None'; $form.TopMost = $true; $form.ShowInTaskbar = $false
$form.BackColor = 'DarkOrange'; $form.StartPosition = 'Manual'
$form.SetBounds($X, $Y, 120, 80)
$form.Add_MouseDown({ [void]$form.DoDragDrop($data, 'Copy') })
$form.Add_Shown({ [IO.File]::WriteAllText($Ready, "ready") })
[Windows.Forms.Application]::Run($form)
