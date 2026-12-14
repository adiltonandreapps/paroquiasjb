# ============================================================================
# Publicar.ps1 — envia o código ao Apps Script, atualiza o link do app e
# envia ao GitHub.
#
# Uso (na pasta do projeto):
#   .\scripts\Publicar.ps1 "descrição da mudança"
#
# Pré-requisitos: Node.js, clasp (npm i -g @google/clasp), clasp login,
# arquivo .clasp.json (veja docs/INSTALACAO.md).
# Opcional: scripts\deployment-id.txt com o ID da implantação do App da Web,
# para o link /exec ser atualizado automaticamente.
# ============================================================================
param([string]$Mensagem = "Atualização do app")

$ErrorActionPreference = "Stop"
$raiz = Split-Path $PSScriptRoot -Parent
Set-Location $raiz

function Passo($t) { Write-Host "`n==> $t" -ForegroundColor Yellow }

if (-not (Test-Path ".clasp.json")) {
  Write-Host "Arquivo .clasp.json não encontrado. Copie .clasp.json.example para .clasp.json e coloque o ID do script." -ForegroundColor Red
  exit 1
}

Passo "Enviando código ao Apps Script (clasp push)"
clasp push -f
if ($LASTEXITCODE -ne 0) { Write-Host "Falha no clasp push." -ForegroundColor Red; exit 1 }

$arqDep = Join-Path $PSScriptRoot "deployment-id.txt"
if (Test-Path $arqDep) {
  $dep = (Get-Content $arqDep -Raw).Trim()
  Passo "Atualizando a implantação do App da Web ($dep)"
  clasp update-deployment $dep --description "$Mensagem" 2>$null
  if ($LASTEXITCODE -ne 0) { clasp deploy -i $dep -d "$Mensagem" }
  if ($LASTEXITCODE -ne 0) {
    Write-Host "Não consegui atualizar a implantação. Faça pelo editor: Implantar > Gerenciar implantações > Editar > Nova versão." -ForegroundColor DarkYellow
  }
} else {
  Write-Host "Dica: salve o ID da implantação em scripts\deployment-id.txt para atualizar o link /exec automaticamente." -ForegroundColor DarkYellow
}

if (Test-Path ".git") {
  Passo "Enviando ao GitHub"
  git add -A
  git diff --cached --quiet
  if ($LASTEXITCODE -ne 0) { git commit -m "$Mensagem" }
  git push
}

Write-Host "`nPronto!" -ForegroundColor Green
