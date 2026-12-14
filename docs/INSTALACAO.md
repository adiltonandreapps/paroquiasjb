# Instalação — App Paróquia SJB

O app é **novo e separado**: o projeto antigo (AppAgendaParoquial) e a planilha antiga continuam funcionando, intactos, até você decidir desligá-los.

Você vai precisar de uns 20 minutos e de um computador com Windows (PowerShell).

---

## 1. Preparar o computador (uma vez só)

1. Instale o **Node.js LTS**: https://nodejs.org
2. No PowerShell:
   ```powershell
   npm install -g @google/clasp
   clasp login
   ```
3. Ative a API do Apps Script na sua conta: https://script.google.com/home/usersettings → **Google Apps Script API: Ativado**.

## 2. Baixar o código

```powershell
git clone https://github.com/adiltonandreapps/paroquiasjb.git C:\ParoquiaSJB
cd C:\ParoquiaSJB
```

## 3. Criar o projeto no Apps Script

1. Abra https://script.google.com e clique em **Novo projeto**. Renomeie para **App Paróquia SJB**.
2. Vá em **Configurações do projeto** (ícone de engrenagem) e copie o **ID do script**.
3. Na pasta `C:\ParoquiaSJB`, copie `.clasp.json.example` para `.clasp.json` e cole o ID:
   ```json
   { "scriptId": "COLE_AQUI_O_ID_DO_SCRIPT", "rootDir": "src" }
   ```
4. Envie o código:
   ```powershell
   clasp push -f
   ```
   Recarregue o editor: os arquivos `00_Config.gs` … `Js_Admin.html` devem aparecer.

## 4. Instalar (criar planilha, pastas e administrador)

1. No editor, escolha a função **`instalar`** na barra de cima e clique em **Executar**.
2. Autorize as permissões (planilhas, Drive, Slides, e-mail e chamadas externas para a Meta). Na tela "O Google não verificou este app", clique em **Avançado → Acessar App Paróquia SJB**.
3. Abra o **Registro de execução**. Ali aparecem:
   - o link da nova planilha **Banco de Dados - App Paróquia SJB**;
   - o **seu e-mail** e a **senha temporária** do administrador;
   - o link do modelo do cartão no Google Slides.

Tudo fica numa pasta nova do seu Drive chamada **App Paróquia SJB**.

## 5. Publicar o app

1. No editor: **Implantar → Nova implantação**.
2. Tipo: **App da Web**.
   - Executar como: **Eu**
   - Quem pode acessar: **Qualquer pessoa**
3. **Implantar** e copie o link que termina em `/exec`. Esse é o endereço do app.
4. Abra o link no celular, entre com seu e-mail e a senha temporária. O app vai pedir uma senha nova.
5. Dica: no celular, use **"Adicionar à tela inicial"** no menu do navegador para ter um ícone de app.

> Para que o `Publicar.ps1` atualize o mesmo link automaticamente, copie o **ID da implantação** (Implantar → Gerenciar implantações) e salve no arquivo `scripts\deployment-id.txt`.

## 6. Migrar os dados do app antigo

A migração **só lê** a planilha antiga (ID `1bF2x24HA57NmnHHvIDD0wRsgbKZ9Ts5Q7D4P7acamFE`). Ela copia:

| Do app antigo | Para o novo |
|---|---|
| CONFIG_GERAL (nome, telefone, e-mail, cidade, pároco) | Dados da paróquia |
| TABELAS_AUXILIARES (comunidades, celebrantes, tipos, fotos) | Locais, Celebrantes, Categorias |
| AGENDA (todos os eventos, com o mesmo ID) | Agenda |
| USUARIOS | Usuários (com a mesma senha; cada um cria uma nova no 1º acesso) |

Como fazer:
1. No editor, escolha **`migrarDadosAntigos`** e clique em **Executar**.
2. Confira o resumo no Registro de execução (quantos eventos, locais e usuários foram copiados).
3. Pode executar de novo quando quiser, por exemplo no dia da troca definitiva: o que já foi copiado é ignorado e só entram os eventos novos.

Depois da migração, revise em **Mais → Locais, celebrantes e categorias** o tipo de formulário de cada categoria (Celebração, Evento ou Férias).

## 7. Homenagens no Instagram e WhatsApp

Siga **[INTEGRACOES.md](INTEGRACOES.md)**. Até você configurar, o app funciona normalmente e a automação fica desligada, em **modo teste**.

## 8. Atualizações do código

Sempre que o código mudar:
```powershell
cd C:\ParoquiaSJB
git pull
.\scripts\Publicar.ps1 "descrição da mudança"
```
O script envia ao Apps Script, atualiza a implantação (se `deployment-id.txt` existir) e envia ao GitHub.

---

## Funções úteis no editor

| Função | Para quê |
|---|---|
| `instalar` | Instala ou completa o que faltar (seguro rodar de novo). |
| `migrarDadosAntigos` | Copia os dados do app antigo. |
| `diagnostico` | Mostra números do sistema, gatilhos e status das integrações. |
| `redefinirSenhaAdmin` | Perdeu o acesso? Gera senha temporária de administrador para o **seu** e-mail. |

Essas funções só funcionam quando executadas pelo editor, pelo dono do script.

## Problemas comuns

- **"O sistema ainda não foi instalado"**: execute `instalar` no editor.
- **Mudei o código e o app não mudou**: o link `/exec` só muda com nova versão da implantação (passo 5 ou `Publicar.ps1`).
- **Cartão não gera**: confira em Serviços (+) se o **Google Slides API** aparece; ele vem no `appsscript.json`. Rode `instalar` de novo.
