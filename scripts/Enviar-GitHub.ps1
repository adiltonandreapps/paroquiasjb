# ============================================================================
# Enviar-GitHub.ps1 — primeiro envio do projeto para
# https://github.com/adiltonandreapps/paroquiasjb
#
# Uso: extraia o .zip em C:\ParoquiaSJB, abra o PowerShell e rode:
#   cd C:\ParoquiaSJB
#   powershell -ExecutionPolicy Bypass -File .\scripts\Enviar-GitHub.ps1
# ============================================================================
$ErrorActionPreference = "Stop"
Set-Location (Split-Path $PSScriptRoot -Parent)
$url = "https://github.com/adiltonandreapps/paroquiasjb.git"

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  Write-Host "Git não encontrado. Instale em https://git-scm.com/download/win e rode de novo." -ForegroundColor Red; exit 1
}
if (-not (Test-Path ".git")) {
  git init -b main
  git add -A
  git commit -m "App Paróquia SJB v1.0.0"
}
$remotos = git remote
if ($remotos -notcontains "origin") { git remote add origin $url }

Write-Host "Enviando para $url ..." -ForegroundColor Yellow
git push -u origin main
if ($LASTEXITCODE -ne 0) {
  Write-Host ""
  Write-Host "O GitHub recusou o envio. Se o repositório já tinha arquivos (ex.: README criado pelo site)" -ForegroundColor DarkYellow
  Write-Host "e você quer SUBSTITUIR pelo app novo, rode:" -ForegroundColor DarkYellow
  Write-Host "   git push -u origin main --force" -ForegroundColor Cyan
  exit 1
}
Write-Host "Pronto! Veja em https://github.com/adiltonandreapps/paroquiasjb" -ForegroundColor Green
