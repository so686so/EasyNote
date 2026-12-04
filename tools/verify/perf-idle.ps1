# Measurement only: the time to the window and the memory when idle, three starts with empty
# tabs. No keys, no mouse; the window only comes to the front.
param([string]$Exe, [string]$ShotDir)
. (Join-Path $PSScriptRoot "lib.ps1")
function App-Memory {
  $procs = Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId
  $ids = New-Object Collections.Generic.List[uint32]; $ids.Add([uint32]$script:p.Id)
  for ($i = 0; $i -lt $ids.Count; $i++) { foreach ($row in $procs) { if ($row.ParentProcessId -eq $ids[$i] -and -not $ids.Contains($row.ProcessId)) { $ids.Add($row.ProcessId) } } }
  $sum = 0
  foreach ($row in (Get-CimInstance Win32_PerfRawData_PerfProc_Process | Where-Object { $ids.Contains([uint32]$_.IDProcess) })) { $sum += $row.WorkingSetPrivate }
  "{0:N0} MB" -f ($sum / 1MB)
}
for ($run = 1; $run -le 3; $run++) {
  $ms = Start-App; Start-Sleep -Seconds 6
  "run ${run}: start $ms ms, idle memory $(App-Memory)"
  Close-App; Start-Sleep -Seconds 1
}