# Homenagens automáticas — Instagram e WhatsApp

Todo dia, no horário escolhido, o app:

1. busca os dizimistas que fazem aniversário;
2. gera um **cartão vertical (1080×1920, formato de story)** com foto, nome e mensagem, a partir de um modelo no Google Slides;
3. publica o **story no Instagram da paróquia** (só de quem autorizou);
4. envia o cartão no **WhatsApp do aniversariante** (só de quem autorizou);
5. registra tudo na aba **Envios** e, se configurado, manda um resumo por e-mail.

Quatro horas depois roda uma **repescagem** que tenta de novo o que deu erro. Nada é enviado duas vezes no mesmo dia.

> **Comece no modo teste.** Com o modo teste ligado (o padrão), o app gera os cartões e registra "simulado", sem publicar nada. Desligue o modo teste só quando os botões **Testar conexão** funcionarem.

As duas integrações usam a plataforma **oficial da Meta** (dona do Instagram e do WhatsApp). Não usamos serviços "não oficiais" de WhatsApp, que podem levar ao banimento do número.

---

## Parte 1 — Preparar a conta da Meta (uma vez)

### 1.1 Instagram profissional + Página do Facebook
- O Instagram da paróquia precisa ser **conta profissional do tipo Empresa** (Instagram → Configurações → Tipo de conta). A Meta só permite publicar stories pela API em contas **Empresa** (Business), não em contas de Criador.
- Ele precisa estar **vinculado a uma Página do Facebook** da paróquia.

### 1.2 Portfólio empresarial (Business Manager)
1. Acesse https://business.facebook.com e crie (ou use) o portfólio da paróquia.
2. Em **Configurações → Contas**, adicione a **Página do Facebook** e a **conta do Instagram**.

### 1.3 Aplicativo da Meta
1. Acesse https://developers.facebook.com → **Meus apps → Criar app**.
2. Tipo/caso de uso: **Empresa** (Business), vinculado ao portfólio da paróquia.
3. Adicione os produtos **Instagram** (API com login do Facebook) e **WhatsApp**.

### 1.4 Token permanente (Usuário do sistema)
O token de um "usuário do sistema" **não expira**, então a automação não para de funcionar.
1. business.facebook.com → **Configurações → Usuários → Usuários do sistema → Adicionar** (função **Administrador**).
2. **Atribuir ativos**: a Página, a conta do Instagram, a conta do WhatsApp e o app, todos com controle total.
3. **Gerar token** → escolha o app → validade **Nunca** → marque as permissões:
   - `instagram_basic`, `instagram_content_publish`
   - `pages_show_list`, `pages_read_engagement`, `business_management`
   - `whatsapp_business_messaging`, `whatsapp_business_management`
4. Copie o token e cole no app em **Mais → Instagram, WhatsApp e automação → Token de acesso**.

> O token é guardado só no servidor (Propriedades do Script). Nunca o envie por WhatsApp ou e-mail.

---

## Parte 2 — Instagram

1. Descubra o **ID da conta do Instagram**. No **Explorador da Graph API** (developers.facebook.com/tools/explorer), com o token, consulte:
   ```
   me/accounts?fields=name,instagram_business_account
   ```
   O número em `instagram_business_account.id` (algo como `17841400000000000`) é o ID.
2. No app: cole em **ID da conta do Instagram**, ligue **Publicar stories** e clique em **Testar conexão**. Deve aparecer "Conectado ao Instagram @...".

**Como funciona a imagem:** a Meta precisa baixar a imagem por um link público. O app deixa o cartão público no Drive só durante a publicação (alguns segundos) e depois o torna privado de novo.
Se aparecer erro de imagem, troque em **Avançado** o endereço para `https://drive.google.com/uc?export=download&id={id}`.

**Limite:** a Meta permite até 100 publicações por dia via API por conta, bem acima do necessário.

---

## Parte 3 — WhatsApp (Cloud API)

### 3.1 Número
- Use um número que **não esteja** em uso no aplicativo WhatsApp comum. Pode ser um chip novo da paróquia, ou migrar o número do WhatsApp Business, o que tira ele do aplicativo.
- No app da Meta: **WhatsApp → Configuração da API → Adicionar número de telefone**, verifique por SMS e anote o **ID do número de telefone** (Phone number ID).
- Cadastre uma forma de pagamento na conta do WhatsApp (veja custos abaixo).

### 3.2 Modelo de mensagem (template)
Mensagens que a paróquia inicia precisam de um **modelo aprovado pela Meta**.
Em **WhatsApp Manager → Modelos de mensagem → Criar modelo**:

- **Categoria:** Marketing (a Meta classifica felicitações de aniversário como marketing)
- **Nome:** `aniversario_dizimista`
- **Idioma:** Português (BR)
- **Cabeçalho:** Mídia → **Imagem** (envie um cartão de exemplo, gerado em "Cartão" no app)
- **Corpo** (exemplo):
  ```
  Olá, {{1}}! 🎉
  A Paróquia São João Batista celebra com você o dom da vida.
  Que Deus abençoe o seu novo ano com saúde, paz e muitas alegrias.
  Obrigado por sua fidelidade ao dízimo! 🙏
  ```
  (exemplo para `{{1}}`: `Maria`)
- **Rodapé:** `Pastoral do Dízimo`

Aguarde a aprovação (normalmente minutos ou poucas horas).

### 3.3 No app
1. Cole o **ID do número**, confira o **nome do modelo** (`aniversario_dizimista`) e o idioma (`pt_BR`).
2. Se o corpo do modelo **não** tiver `{{1}}`, desligue "O modelo tem a variável {{1}}".
3. Ligue **Enviar no WhatsApp do dizimista**, informe seu número em "Número para teste" e clique em **Testar conexão (e enviar teste)**. Você deve receber o cartão de exemplo.

### 3.4 Custos (cobrados pela Meta)
- A Meta cobra **por mensagem entregue**, conforme a categoria e o país.
- Para o Brasil, uma mensagem de **marketing** custa por volta de **US$ 0,06 a 0,07** (cerca de R$ 0,35 a 0,40).
- Exemplo: 300 dizimistas com WhatsApp autorizado dá 300 mensagens por ano, cerca de **R$ 110–120 por ano**.
- Confira a tabela oficial atual: https://developers.facebook.com/docs/whatsapp/pricing
- A publicação no Instagram é **gratuita**.

---

## Parte 4 — Ligar a automação

Em **Mais → Instagram, WhatsApp e automação**:
1. Escolha o **horário** (ex.: 8h) e, se quiser, o **e-mail do resumo diário**.
2. Ligue **Enviar homenagens automaticamente** e salve. O app agenda a rotina diária e a repescagem.
3. Teste com **modo teste ligado** por alguns dias e acompanhe em **Aniversariantes → Envios**.
4. Quando estiver tudo certo, **desligue o modo teste**.

## Personalizar o cartão
Em **Editar design no Google Slides**, mude cores, fontes, fundo e imagens à vontade. Mantenha os marcadores:

| Marcador | Vira |
|---|---|
| `{{NOME}}` | nome no cartão (ex.: "Dona Maria") |
| `{{NOME_COMPLETO}}` | nome completo |
| `{{DATA}}` | data do dia (ex.: "14 de dezembro") |
| `{{MENSAGEM}}` / `{{RODAPE}}` | textos configurados no app |
| `{{PAROQUIA}}` / `{{COMUNIDADE}}` | nome da paróquia / comunidade da pessoa |
| forma com o texto `{{FOTO}}` | foto do dizimista (redonda) |

"Restaurar padrão" cria um modelo novo sem apagar o seu.

## LGPD
- O cadastro tem **duas autorizações separadas** (Instagram e WhatsApp). Sem autorização, nada é enviado por aquele canal.
- Guarde a autorização por escrito (ficha de dizimista) ou registre em "Observações" como e quando ela foi dada.
- O ano de nascimento é opcional e não aparece no cartão.
- As fotos ficam em pasta privada do Drive e são apagadas quando o cadastro é excluído.
