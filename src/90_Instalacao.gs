/**
 * ============================================================================
 * INSTALAÇÃO — execute UMA VEZ pelo editor do Apps Script: instalar()
 * ----------------------------------------------------------------------------
 * Cria no seu Google Drive:
 *   📁 App Paróquia SJB
 *      ├─ Banco de Dados - App Paróquia SJB (planilha)
 *      ├─ Modelo - Cartão de Aniversário Dizimista (Google Slides)
 *      ├─ 📁 Fotos dos Dizimistas (privado)
 *      ├─ 📁 Cartões gerados
 *      └─ 📁 Temporários
 * E cria o primeiro administrador com o SEU e-mail e uma senha temporária,
 * mostrada no "Registro de execução".
 *
 * Pode ser executada de novo sem perigo: só completa o que estiver faltando.
 * ============================================================================
 */

function instalar() {
  exigirEditor_();
  const rel = [];

  // 1. Pasta raiz e planilha
  const raiz = Pastas.raiz();
  let ss = null;
  const dbId = Props.get('DB_ID');
  if (dbId) {
    try { ss = SpreadsheetApp.openById(dbId); rel.push('Planilha existente: ' + ss.getUrl()); } catch (e) { ss = null; }
  }
  if (!ss) {
    ss = SpreadsheetApp.create(APP_INFO.NOME_PLANILHA);
    DriveApp.getFileById(ss.getId()).moveTo(raiz);
    ss.setSpreadsheetTimeZone(TZ);
    Props.set('DB_ID', ss.getId());
    rel.push('Planilha criada: ' + ss.getUrl());
  }
  Db._ss = ss;

  // 2. Abas
  Object.keys(TABELAS).forEach(t => { Db.aba(t); Db.garantirColunas(t); });
  ['Sheet1', 'Página1', 'Planilha1'].forEach(n => {
    const sh = ss.getSheetByName(n);
    if (sh && ss.getSheets().length > 1) ss.deleteSheet(sh);
  });

  // 3. Dados iniciais
  if (!Db.lerTudo('PERFIS').length) {
    Db.inserirVarios('PERFIS', PERFIS_PADRAO.map(p => ({ PERFIL: p[0], DESCRICAO: p[1], PERMISSOES: p[2] })));
    rel.push('Perfis padrão criados.');
  }
  if (!Db.lerTudo('CATEGORIAS').length) {
    Db.inserirVarios('CATEGORIAS', CATEGORIAS_PADRAO.map((c, i) => ({ NOME: c[0], MODELO: c[1], COR: c[2], ORDEM: i + 1, ATIVO: true })));
    rel.push('Categorias da agenda criadas.');
  }
  const cfgAtual = {};
  Db.lerTudo('CONFIG').forEach(c => { cfgAtual[c.CHAVE] = true; });
  const faltaCfg = CONFIG_PADRAO.filter(c => !cfgAtual[c[0]]);
  if (faltaCfg.length) Db.inserirVarios('CONFIG', faltaCfg.map(c => ({ CHAVE: c[0], VALOR: c[1], DESCRICAO: c[2] })));

  // 4. Segredo dos tokens
  Seg.segredo_();

  // 5. Primeiro administrador
  if (!Db.lerTudo('USUARIOS').length) {
    const email = Session.getEffectiveUser().getEmail();
    const senha = Seg.senhaTemporaria();
    Db.inserir('USUARIOS', {
      NOME: 'Administrador', EMAIL: email.toLowerCase(), SENHA_HASH: Seg.gerarHash(senha), PERFIL: 'ADMINISTRADOR',
      STATUS: 'ATIVO', TOKEN_VERSAO: 0, TROCAR_SENHA: true, CRIADO_EM: Datas.agoraIso(), ATUALIZADO_EM: Datas.agoraIso()
    });
    rel.push('==============================================');
    rel.push('ADMINISTRADOR CRIADO');
    rel.push('  E-mail: ' + email);
    rel.push('  Senha temporária: ' + senha);
    rel.push('  (o app vai pedir para trocar no primeiro acesso)');
    rel.push('==============================================');
  }

  // 6. Pastas e modelo do cartão
  Pastas.fotos(); Pastas.cartoes(); Pastas.temp();
  try {
    const m = Cartao.infoModelo({}, {});
    rel.push('Modelo do cartão: ' + m.url);
  } catch (e) {
    rel.push('AVISO: não foi possível criar o modelo do cartão agora (' + e.message + '). Ele será criado no primeiro uso.');
  }

  rel.push('Pasta do app: ' + raiz.getUrl());
  rel.push('Próximo passo: Implantar > Nova implantação > App da Web (veja docs/INSTALACAO.md).');
  rel.forEach(l => console.log(l));
  return rel.join('\n');
}

/** Mostra um diagnóstico rápido no registro de execução. */
function diagnostico() {
  exigirEditor_();
  const r = {
    versao: APP_INFO.VERSAO,
    planilha: Props.get('DB_ID') ? 'https://docs.google.com/spreadsheets/d/' + Props.get('DB_ID') : 'NÃO INSTALADO',
    usuarios: Db.lerTudo('USUARIOS').length,
    eventos: Db.lerTudo('AGENDA').length,
    dizimistas: Db.lerTudo('DIZIMISTAS').length,
    gatilhos: ScriptApp.getProjectTriggers().map(t => t.getHandlerFunction()),
    integracoes: Integracoes.obter()
  };
  console.log(JSON.stringify(r, null, 2));
  return r;
}

/**
 * Gera uma nova senha temporária para um e-mail (use se perder o acesso de administrador).
 * Ex.: no editor, altere o e-mail abaixo e execute redefinirSenhaAdmin.
 */
function redefinirSenhaAdmin() {
  exigirEditor_();
  const email = Session.getEffectiveUser().getEmail().toLowerCase();
  const u = Db.lerTudo('USUARIOS').find(x => String(x.EMAIL).toLowerCase() === email);
  const senha = Seg.senhaTemporaria();
  if (u) {
    Db.atualizar('USUARIOS', u.ID, {
      SENHA_HASH: Seg.gerarHash(senha), STATUS: 'ATIVO', PERFIL: 'ADMINISTRADOR', TROCAR_SENHA: true,
      TOKEN_VERSAO: (Number(u.TOKEN_VERSAO) || 0) + 1
    });
  } else {
    Db.inserir('USUARIOS', {
      NOME: 'Administrador', EMAIL: email, SENHA_HASH: Seg.gerarHash(senha), PERFIL: 'ADMINISTRADOR',
      STATUS: 'ATIVO', TOKEN_VERSAO: 0, TROCAR_SENHA: true, CRIADO_EM: Datas.agoraIso(), ATUALIZADO_EM: Datas.agoraIso()
    });
  }
  Seg.limparFalhas(email);
  console.log('Acesso de administrador: ' + email + ' / senha temporária: ' + senha);
}

/**
 * Só permite rodar pelo editor (ou por quem é o dono do script).
 * Funções globais do Apps Script podem ser chamadas pelo navegador, por isso
 * todas as rotinas administrativas passam por esta verificação.
 */
function exigirEditor_() {
  const ativo = Session.getActiveUser().getEmail();
  const dono = Session.getEffectiveUser().getEmail();
  if (!ativo || ativo !== dono) throw new Error('Execute esta função pelo editor do Apps Script.');
}
