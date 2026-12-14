/**
 * ============================================================================
 * API — ponto único de entrada do front-end
 * ----------------------------------------------------------------------------
 * O navegador chama sempre: google.script.run.api(acao, token, dados)
 * Cada ação declara se é pública e qual permissão exige. Nenhuma função de
 * negócio é chamada diretamente pelo navegador.
 *
 * Resposta: { ok: true, dados } ou { ok: false, erro, codigo }
 * ============================================================================
 */

function doGet(e) {
  const pagina = e && e.parameter ? String(e.parameter.pagina || '') : '';
  if (pagina === 'manual') return paginaManual_();
  const t = HtmlService.createTemplateFromFile('Index');
  t.boot = jsonSeguro_({ config: Config.publica(), versao: APP_INFO.VERSAO, autor: APP_INFO.AUTOR, urlApp: urlApp_() });
  return t.evaluate()
    .setTitle(Config.valor('NOME_PAROQUIA', 'App Paróquia'))
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL); // exibido em app.paroquiasjb.org.br (ver Guarda.html)
}

/** Endereço público do app (/exec). */
function urlApp_() {
  try { return ScriptApp.getService().getUrl() || ''; } catch (e) { return ''; }
}

/** Manual de uso ilustrado: ?pagina=manual (aberto, não exige login). */
function paginaManual_() {
  const t = HtmlService.createTemplateFromFile('Manual');
  t.cfg = jsonSeguro_(Config.publica());
  t.versao = APP_INFO.VERSAO;
  t.urlApp = urlApp_();
  return t.evaluate()
    .setTitle('Manual do App — ' + Config.valor('NOME_PAROQUIA', 'Paróquia'))
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL); // exibido em app.paroquiasjb.org.br (ver Guarda.html)
}

function include(nome) {
  return HtmlService.createHtmlOutputFromFile(nome).getContent();
}

/** Tabela de rotas: acao -> { fn, perm, publica } */
function rotas_() {
  return {
    // --- público
    'app.iniciar':            { publica: true, fn: App_.iniciar },
    'auth.login':             { publica: true, fn: d => Auth.login(d) },
    'auth.solicitar':         { publica: true, fn: d => Auth.solicitarAcesso(d) },

    // --- conta
    'conta.trocarSenha':      { fn: (d, c) => Auth.trocarSenha(d, c) },
    'conta.sairTodos':        { fn: (d, c) => Auth.sairDeTodos(d, c) },
    'inicio.resumo':          { fn: (d, c) => App_.resumoInicio(d, c) },

    // --- agenda
    'agenda.listar':          { perm: 'agenda.ver', fn: d => Agenda.listar(d) },
    'agenda.listas':          { perm: 'agenda.ver', fn: () => Agenda.listas() },
    'agenda.salvar':          { perm: 'agenda.editar', fn: (d, c) => Agenda.salvar(d, c) },
    'agenda.excluir':         { perm: 'agenda.excluir', fn: (d, c) => Agenda.excluir(d, c) },
    'agenda.enviarBanner':    { perm: 'agenda.editar', fn: (d, c) => Agenda.enviarBanner(d, c) },
    'agenda.salvarItem':      { perm: 'agenda.cadastros', fn: (d, c) => Agenda.salvarItem(d, c) },
    'agenda.excluirItem':     { perm: 'agenda.cadastros', fn: (d, c) => Agenda.excluirItem(d, c) },

    // --- aniversariantes
    'aniv.listar':            { perm: 'aniversariantes.ver', fn: d => Aniversariantes.listar(d) },
    'aniv.dia':               { perm: 'aniversariantes.ver', fn: d => Aniversariantes.doDia(d) },
    'aniv.mes':               { perm: 'aniversariantes.ver', fn: d => Aniversariantes.doMes(d) },
    'aniv.obter':             { perm: 'aniversariantes.ver', fn: d => Aniversariantes.obter(d) },
    'aniv.salvar':            { perm: 'aniversariantes.editar', fn: (d, c) => Aniversariantes.salvar(d, c) },
    'aniv.excluir':           { perm: 'aniversariantes.excluir', fn: (d, c) => Aniversariantes.excluir(d, c) },
    'aniv.cartao':            { perm: 'aniversariantes.ver', fn: d => Aniversariantes.previaCartao(d) },
    'aniv.enviar':            { perm: 'aniversariantes.enviar', fn: (d, c) => Aniversariantes.enviarAgora(d, c) },
    'aniv.envios':            { perm: 'aniversariantes.enviar', fn: d => Aniversariantes.historico(d) },
    'aniv.rotina':            { perm: 'aniversariantes.enviar', fn: (d, c) => Aniversariantes.executarRotina(d, c) },

    // --- usuários e perfis
    'usuarios.listar':        { perm: 'usuarios.gerenciar', fn: () => Usuarios.listar() },
    'usuarios.salvar':        { perm: 'usuarios.gerenciar', fn: (d, c) => Usuarios.salvar(d, c) },
    'usuarios.status':        { perm: 'usuarios.gerenciar', fn: (d, c) => Usuarios.alterarStatus(d, c) },
    'usuarios.excluir':       { perm: 'usuarios.gerenciar', fn: (d, c) => Usuarios.excluir(d, c) },
    'usuarios.resetarSenha':  { perm: 'usuarios.gerenciar', fn: (d, c) => Usuarios.resetarSenha(d, c) },
    'perfis.listar':          { perm: 'usuarios.gerenciar', fn: () => Usuarios.listarPerfis() },
    'perfis.salvar':          { perm: 'usuarios.gerenciar', fn: (d, c) => Usuarios.salvarPerfil(d, c) },
    'perfis.excluir':         { perm: 'usuarios.gerenciar', fn: (d, c) => Usuarios.excluirPerfil(d, c) },

    // --- configurações e integrações
    'config.obter':           { perm: 'config.gerenciar', fn: () => Config.obterTudo() },
    'config.salvar':          { perm: 'config.gerenciar', fn: (d, c) => Config.salvar(d, c) },
    'integracoes.obter':      { perm: 'config.gerenciar', fn: () => Integracoes.obter() },
    'integracoes.salvar':     { perm: 'config.gerenciar', fn: (d, c) => Integracoes.salvar(d, c) },
    'integracoes.testar':     { perm: 'config.gerenciar', fn: d => Integracoes.testar(d) },
    'integracoes.gatilhos':   { perm: 'config.gerenciar', fn: (d, c) => Integracoes.instalarGatilhos(d, c) },
    'cartao.modelo':          { perm: 'config.gerenciar', fn: (d, c) => Cartao.infoModelo(d, c) },
    'log.listar':             { perm: 'log.ver', fn: d => App_.listarLog(d) }
  };
}

/** Função chamada pelo navegador. */
function api(acao, token, dados) {
  const inicio = Date.now();
  try {
    const rota = rotas_()[acao];
    if (!rota) throw new AppErro('Ação desconhecida.', 'ACAO');
    const ctx = { usuario: null };
    if (!rota.publica) {
      ctx.usuario = Auth.sessao(token);
      if (rota.perm && !Seg.temPermissao(ctx.usuario._perms, rota.perm)) {
        throw new AppErro('Você não tem permissão para esta ação.', 'PERMISSAO');
      }
    } else if (token) {
      try { ctx.usuario = Auth.sessao(token); } catch (e) { ctx.usuario = null; }
    }
    const resultado = rota.fn(dados && typeof dados === 'object' ? dados : {}, ctx);
    return { ok: true, dados: resultado === undefined ? null : resultado };
  } catch (e) {
    if (e instanceof AppErro) return { ok: false, erro: e.message, codigo: e.codigo };
    console.error('[api:' + acao + '] ' + (e && e.stack ? e.stack : e));
    return { ok: false, erro: 'Ocorreu um erro inesperado. Tente novamente.', codigo: 'INTERNO' };
  } finally {
    const ms = Date.now() - inicio;
    if (ms > 5000) console.warn('[api:' + acao + '] lenta: ' + ms + 'ms');
  }
}

/** Funções gerais do app (inicialização, tela inicial, log). */
const App_ = {
  iniciar(d, ctx) {
    return {
      config: Config.publica(),
      usuario: ctx.usuario ? Auth.publico_(ctx.usuario) : null
    };
  },

  resumoInicio(d, ctx) {
    const u = ctx.usuario;
    const r = { hoje: Datas.hojeIso() };
    if (Seg.temPermissao(u._perms, 'agenda.ver')) r.proximos = Agenda.proximos(4);
    if (Seg.temPermissao(u._perms, 'aniversariantes.ver')) r.aniversariantes = Aniversariantes.resumoHoje();
    if (Seg.temPermissao(u._perms, 'usuarios.gerenciar')) {
      r.pendentes = Db.lerTudo('USUARIOS').filter(x => x.STATUS === 'PENDENTE').length;
    }
    return r;
  },

  listarLog(d) {
    const sh = Db.aba('LOG');
    const ult = sh.getLastRow();
    if (ult < 2) return [];
    const n = Math.min(200, ult - 1);
    const cab = Db.cabecalho('LOG');
    const vals = sh.getRange(ult - n + 1, 1, n, cab.length).getValues();
    const iD = cab.indexOf('DATA'), iU = cab.indexOf('USUARIO'), iA = cab.indexOf('ACAO'), iT = cab.indexOf('DETALHE');
    return vals.reverse().map(v => ({
      data: ehData_(v[iD]) ? v[iD].toISOString() : String(v[iD]),
      usuario: String(v[iU]), acao: String(v[iA]), detalhe: String(v[iT])
    }));
  }
};
