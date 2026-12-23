# Run once in the Windows account which configured backup.ps1.
$ErrorActionPreference = 'Stop'
$root = 'D:\BlueSignal-Recovery'
$name = 'BlueSignal-Private-Backup'
if (Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue) { throw 'Task already installed' }
foreach ($file in 'backup.ps1','roots.pem','connection.dpapi') {
    if (!(Test-Path -LiteralPath "$root\$file" -PathType Leaf)) { throw "Missing $file" }
}
if ((Get-FileHash "$root\backup.ps1").Hash -ne (Get-FileHash "$PSScriptRoot\backup.ps1").Hash) {
    throw 'Review and copy the current backup script before scheduling'
}
$action = New-ScheduledTaskAction -Execute "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" -Argument '-NoProfile -NonInteractive -WindowStyle Hidden -File D:\BlueSignal-Recovery\backup.ps1' -WorkingDirectory $root
$trigger = New-ScheduledTaskTrigger -Daily -At '19:00'
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 30) -MultipleInstances IgnoreNew -RestartCount 2 -RestartInterval (New-TimeSpan -Minutes 20)
$principal = New-ScheduledTaskPrincipal -UserId ([Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings -Principal $principal
Start-ScheduledTask -TaskName $name
