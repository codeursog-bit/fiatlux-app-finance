# Enregistre une tâche planifiée Windows exécutant backup-db.ps1 chaque nuit à 02h00
# Exécuter PowerShell en tant qu'Administrateur :
#   powershell -ExecutionPolicy Bypass -File .\scripts\register-backup-task.ps1

$ErrorActionPreference = "Stop"

$ScriptPath = Join-Path $PSScriptRoot "backup-db.ps1"
$TaskName = "MotoParc-Backup-Quotidien"

$Action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-NoProfile -NonInteractive -ExecutionPolicy Bypass -File `"$ScriptPath`""
$Trigger = New-ScheduledTaskTrigger -Daily -At 02:00AM
$Settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable

Register-ScheduledTask `
  -TaskName $TaskName `
  -Action $Action `
  -Trigger $Trigger `
  -Settings $Settings `
  -Description "Sauvegarde quotidienne de la base PostgreSQL MotoParc (conservation 14 jours)" `
  -Force | Out-Null

Write-Host "Tâche planifiée '$TaskName' créée (tous les jours à 02h00)." -ForegroundColor Green
