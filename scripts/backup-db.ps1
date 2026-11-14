# Sauvegarde quotidienne PostgreSQL pour PC Windows (conserve les 14 dernières sauvegardes)
$ErrorActionPreference = "Stop"

$RootDir = Split-Path -Parent $PSScriptRoot
$BackupDir = Join-Path $RootDir "backups"
$RetentionCount = 14
$Timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$SqlPath = Join-Path $BackupDir "motoparc_$Timestamp.sql"
$ZipPath = Join-Path $BackupDir "motoparc_$Timestamp.zip"

New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null

# Charge .env si présent
$EnvFile = Join-Path $RootDir ".env"
if (Test-Path $EnvFile) {
  Get-Content $EnvFile | ForEach-Object {
    if ($_ -match '^\s*([^#=]+?)\s*=\s*"?(.*?)"?\s*$') {
      [Environment]::SetEnvironmentVariable($matches[1], $matches[2], "Process")
    }
  }
}

$DbUser = if ($env:POSTGRES_USER) { $env:POSTGRES_USER } else { "motoparc" }
$DbName = if ($env:POSTGRES_DB) { $env:POSTGRES_DB } else { "motoparc" }

$DockerRunning = $false
try {
  $Container = docker ps --filter "name=motoparc-postgres" --format "{{.Names}}" 2>$null
  if ($Container -match "motoparc-postgres") {
    $DockerRunning = $true
  }
} catch {
  $DockerRunning = $false
}

if ($DockerRunning) {
  Write-Host "[MotoParc] Export depuis le conteneur PostgreSQL Docker..."
  docker exec motoparc-postgres pg_dump -U $DbUser -d $DbName --no-owner --no-acl | Out-File -FilePath $SqlPath -Encoding utf8
} elseif ($env:DATABASE_URL -and (Get-Command pg_dump -ErrorAction SilentlyContinue)) {
  Write-Host "[MotoParc] Export via pg_dump local..."
  pg_dump $env:DATABASE_URL --no-owner --no-acl -f $SqlPath
} else {
  throw "Impossible de trouver un serveur PostgreSQL Docker actif ou pg_dump local."
}

if (-not (Test-Path $SqlPath) -or (Get-Item $SqlPath).Length -eq 0) {
  throw "Le fichier SQL exporté est vide."
}

Compress-Archive -Path $SqlPath -DestinationPath $ZipPath -Force
Remove-Item $SqlPath -Force

Write-Host "[MotoParc] Sauvegarde créée : $ZipPath"

# Conservation des 14 dernières archives
$Archives = Get-ChildItem -Path $BackupDir -Filter "motoparc_*.zip" | Sort-Object LastWriteTime -Descending
if ($Archives.Count -gt $RetentionCount) {
  $Archives | Select-Object -Skip $RetentionCount | Remove-Item -Force
  Write-Host "[MotoParc] Anciennes sauvegardes purgées (14 conservées)."
}
