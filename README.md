# App Paróquia São João Batista

Aplicativo web (celular primeiro) da **Paróquia São João Batista — Presidente Médici/RO**.
Ele foi feito em módulos: a tela inicial mostra só os botões que cada pessoa tem permissão para usar, e cada módulo novo entra sem mexer nos que já existem.

| Login | Início | Agenda | Aniversariantes |
|---|---|---|---|
| ![](docs/img/login.png) | ![](docs/img/inicio.png) | ![](docs/img/agenda.png) | ![](docs/img/aniversariantes.png) |

## Módulos

| Módulo | O que faz |
|---|---|
| **Agenda** | Celebrações, eventos de vários dias e férias do clero. Busca, filtro por categoria, visão por mês, repetição (semanal, quinzenal, mensal), compartilhamento no WhatsApp e impressão/PDF em folha timbrada. |
| **Aniversariantes dizimistas** | Cadastro com foto (recorte no próprio celular), autorização LGPD separada para Instagram e WhatsApp, aniversariantes do dia e do mês, e **homenagem automática diária**: cartão vertical (story 9:16) publicado no Instagram da paróquia e enviado no WhatsApp do dizimista. |
| **Usuários e perfis** | Pedidos de acesso, aprovação, bloqueio, senha temporária e perfis com permissões configuráveis (ADMINISTRADOR, SECRETARIA, PASTORAL_DIZIMO, COLABORADOR, CONSULTA ou novos). |
| **Configurações** | Dados da paróquia, locais, celebrantes, categorias, integrações com a Meta e o registro de atividades. |

Avisos e Pastorais já aparecem como "em breve" na tela inicial.

## Segurança

- Senhas com **PBKDF2-HMAC-SHA256**, com sal por usuário. Senhas antigas (SHA-256) são convertidas no primeiro login.
- Sessão com **token assinado (HMAC)**. Perfil e permissões são relidos da planilha a cada ação, então um bloqueio vale na hora.
- Trocar a senha ou usar "sair de todos os aparelhos" invalida os outros tokens.
- Bloqueio temporário depois de 5 tentativas de login erradas. A mensagem de erro é a mesma para e-mail inexistente ou senha errada.
- Toda a interface é montada com escape automático de HTML (proteção contra XSS).
- Validação de todos os dados no servidor e proteção contra injeção de fórmulas na planilha.
- Um único ponto de entrada (`api`) com checagem de permissão por ação.
- Rotinas administrativas só rodam pelo editor.
- O sistema nunca fica sem administrador ativo.
- O token da Meta fica nas Propriedades do Script: nunca vai para a planilha nem volta ao navegador.
- As fotos dos dizimistas ficam em pasta privada do Drive. A imagem do story fica pública só durante a publicação.
- Registro de atividades (quem fez o quê e quando).

## Desempenho e escala

- Cache das tabelas no servidor (CacheService), invalidado a cada gravação.
- Cache da agenda no aparelho: a tela abre na hora e atualiza em seguida.
- Lista de dizimistas paginada, com miniaturas leves (~5 KB) e foto completa só ao abrir o cadastro.
- Gravações com trava (LockService), sem conflito entre usuários.
- A rotina diária continua sozinha se passar do limite de tempo do Apps Script e nunca envia duas vezes no mesmo dia.

## Estrutura

```
src/
  appsscript.json        manifesto (escopos, serviço avançado Slides, web app)
  00_Config.gs           tabelas, permissões, perfis e dados padrão
  01_Util.gs             erros, cache, validação, datas, log
  02_Db.gs               acesso à planilha (repositório)
  03_Seguranca.gs        senhas, tokens, tentativas, permissões
  04_Auth.gs             login, sessão, pedido de acesso, troca de senha
  05_Api.gs              doGet + roteador único da API
  06_Configuracoes.gs    configurações e integrações (Meta)
  10_Agenda.gs           módulo Agenda
  20_Aniversariantes.gs  módulo Aniversariantes + pastas do Drive
  21_Automacao.gs        rotina diária, cartão (Slides), Instagram, WhatsApp
  30_Usuarios.gs         usuários e perfis
  90_Instalacao.gs       instalar(), diagnostico(), redefinirSenhaAdmin()
  91_Migracao.gs         migrarDadosAntigos() — importa o app antigo
  Index.html, Css.html   página e design system
  Js_Core.html           núcleo do front-end (API, HTML seguro, navegação, login)
  Js_Inicio.html         início, menu "Mais", minha conta
  Js_Agenda.html         tela da agenda
  Js_Aniversariantes.html tela dos aniversariantes
  Js_Admin.html          usuários, perfis, configurações, integrações, atividades
  Manual.html            manual ilustrado (?pagina=manual), com créditos
  ManualImg1-3.html      telas do app usadas no manual
docs/
  INSTALACAO.md          instalação, publicação e migração dos dados
  INTEGRACOES.md         Instagram e WhatsApp (Meta) passo a passo
  MANUAL.md              manual de uso para as equipes
scripts/
  Publicar.ps1           envia o código ao Apps Script (clasp) e ao GitHub
```

## Como adicionar um módulo novo

1. **Servidor:** declare as tabelas em `TABELAS` e as permissões em `PERMISSOES` (`00_Config.gs`). Crie `40_MeuModulo.gs` e registre as ações em `rotas_()` (`05_Api.gs`).
2. **Interface:** crie `Js_MeuModulo.html` com `App.modulo({ id, titulo, icone, perm, render })` e inclua o arquivo no `Index.html`.
3. **Tela inicial:** acrescente o módulo em `TILES` (`Js_Inicio.html`).
4. Rode `instalar()` de novo: ele só cria as abas que faltam.

## Manual de uso

O manual ilustrado fica dentro do próprio app: **Mais → Manual de uso**, ou o link do app com `?pagina=manual` no final, que não exige login. Ele foi montado em `src/Manual.html`, com as telas em `src/ManualImg1-3.html`.

## Instalação

Veja **[docs/INSTALACAO.md](docs/INSTALACAO.md)**.

---
© 2026 **Adilton Andre** — todos os direitos reservados. Veja [LICENSE](LICENSE).
