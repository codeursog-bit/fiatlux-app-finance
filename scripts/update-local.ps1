# Script de mise à jour du serveur local MotoParc sur Windows
$ErrorActionPreference = "Stop"

$RootDir = Split-Path -Parent $PSScriptRoot
Set-Location $RootDir

Write-Host "=== 1. Sauvegarde de sécurité avant mise à jour ===" -ForegroundColor Cyan
& (Join-Path $PSScriptRoot "backup-db.ps1")

if (Test-Path (Join-Path $RootDir ".git")) {
  Write-Host "=== 2. Récupération du code à jour ===" -ForegroundColor Cyan
  git pull --ff-only
}

if (Test-Path (Join-Path $RootDir "docker-compose.yml") -and (Get-Command docker -ErrorAction SilentlyContinue)) {
  $ComposeRunning = docker ps --filter "name=motoparc-app" --format "{{.Names}}" 2>$null
  if ($ComposeRunning -match "motoparc-app") {
    Write-Host "=== 3. Reconstruction et redémarrage Docker ===" -ForegroundColor Cyan
    docker compose up -d --build
    Write-Host "Serveur Docker MotoParc mis à jour et redémarré." -ForegroundColor Green
    exit 0
  }
}

Write-Host "=== 3. Installation, migrations et build Next.js ===" -ForegroundColor Cyan
npm ci
npx prisma generate
npx prisma migrate deploy
npm run build

if (Get-Command pm2 -ErrorAction SilentlyContinue) {
  Write-Host "=== 4. Redémarrage PM2 ===" -ForegroundColor Cyan
  pm2 restart motoparc --update-env
}

Write-Host "Mise à jour terminée avec succès." -ForegroundColor Green
