/**
 * ============================================================================
 * CONFIGURAÇÕES da paróquia (planilha CONFIG) e INTEGRAÇÕES (Meta: Instagram
 * e WhatsApp). Tokens e chaves ficam nas Propriedades do Script, nunca na
 * planilha e nunca voltam inteiros para o navegador.
 * ============================================================================
 */

const Config = {
  mapa_() {
    const m = {};
    try {
      Db.lerTudo('CONFIG').forEach(c => { m[c.CHAVE] = c.VALOR; });
    } catch (e) {
      CONFIG_PADRAO.forEach(c => { m[c[0]] = c[1]; });
    }
    return m;
  },

  valor(chave, padrao) {
    const v = this.mapa_()[chave];
    return v === undefined || v === '' ? padrao : v;
  },

  /** Dados que qualquer visitante pode ver (tela de login, cabeçalho). */
  publica() {
    const m = this.mapa_();
    const padrao = {};
    CONFIG_PADRAO.forEach(c => { padrao[c[0]] = c[1]; });
    const v = k => (m[k] !== undefined && m[k] !== '' ? m[k] : padrao[k] || '');
    return {
      nome: v('NOME_PAROQUIA'), cidade: v('CIDADE_UF'), telefone: v('TELEFONE'), email: v('EMAIL'),
      logo: Agenda.urlImagem_(v('LOGO_URL'), 400), instagram: v('INSTAGRAM'), paroco: v('PAROCO'),
      permitirSolicitacao: V.bool(v('PERMITIR_SOLICITACAO'))
    };
  },

  obterTudo() {
    return Db.lerTudo('CONFIG').map(c => ({ chave: c.CHAVE, valor: c.VALOR, descricao: c.DESCRICAO }));
  },

  salvar(d, ctx) {
    const permitidas = {
      NOME_PAROQUIA: { max: 80, obrig: true }, CIDADE_UF: { max: 60 }, TELEFONE: { max: 30 }, EMAIL: { max: 120 },
      PAROCO: { max: 80 }, LOGO_URL: { imagem: true }, INSTAGRAM: { max: 40 }, PERMITIR_SOLICITACAO: { bool: true }
    };
    const valores = d.valores || {};
    const atuais = {};
    Db.lerTudo('CONFIG').forEach(c => { atuais[c.CHAVE] = true; });
    Db.comTrava(() => {
      Object.keys(valores).forEach(k => {
        const regra = permitidas[k];
        if (!regra) return;
        let v;
        if (regra.bool) v = V.bool(valores[k]) ? 'TRUE' : 'FALSE';
        else if (regra.url) v = V.url(valores[k], k);
        else if (regra.imagem) v = V.imagem(valores[k], 'Logo');
        else if (k === 'EMAIL') v = V.email(valores[k], false);
        else v = V.texto(valores[k], k, regra);
        if (atuais[k]) Db.atualizar('CONFIG', k, { VALOR: v });
        else Db.inserir('CONFIG', { CHAVE: k, VALOR: v, DESCRICAO: '' });
      });
    });
    Log.registrar(ctx.usuario, 'CONFIG_SALVAR', Object.keys(valores).join(', '));
    return this.publica();
  }
};

/**
 * Integrações com a Meta (Instagram e WhatsApp Cloud API) e automação.
 * Todos os valores ficam em Propriedades do Script com prefixo INT_.
 */
const Integracoes = {
  CAMPOS: {
    META_TOKEN:        { padrao: '', segredo: true },
    GRAPH_VERSAO:      { padrao: 'v25.0' },
    IG_USER_ID:        { padrao: '' },
    IG_ATIVO:          { padrao: 'FALSE', bool: true },
    WA_PHONE_ID:       { padrao: '' },
    WA_ATIVO:          { padrao: 'FALSE', bool: true },
    WA_TEMPLATE:       { padrao: 'aniversario_dizimista' },
    WA_IDIOMA:         { padrao: 'pt_BR' },
    WA_PARAM_NOME:     { padrao: 'TRUE', bool: true },
    AUTOMACAO_ATIVA:   { padrao: 'FALSE', bool: true },
    MODO_TESTE:        { padrao: 'TRUE', bool: true },
    HORA_ENVIO:        { padrao: '8' },
    EMAIL_RELATORIO:   { padrao: '' },
    MENSAGEM_CARTAO:   { padrao: 'Que Deus abençoe a sua vida com saúde, paz e alegria. Obrigado por sua fidelidade ao dízimo!' },
    RODAPE_CARTAO:     { padrao: 'Pastoral do Dízimo' },
    URL_IMAGEM:        { padrao: 'https://lh3.googleusercontent.com/d/{id}' }
  },

  cfg() {
    const o = {};
    Object.keys(this.CAMPOS).forEach(k => {
      const c = this.CAMPOS[k];
      const v = Props.get('INT_' + k, c.padrao);
      o[k] = c.bool ? V.bool(v) : v;
    });
    return o;
  },

  obter() {
    const c = this.cfg();
    const tok = c.META_TOKEN;
    c.META_TOKEN = '';
    c.TOKEN_CONFIGURADO = !!tok;
    c.TOKEN_FINAL = tok ? '…' + tok.slice(-4) : '';
    c.GATILHOS = ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'rotinaDiariaAniversarios').length;
    c.MODELO_ID = Props.get('CARTAO_MODELO_ID', '');
    return c;
  },

  salvar(d, ctx) {
    const v = d.valores || {};
    const gravar = {};
    Object.keys(this.CAMPOS).forEach(k => {
      if (v[k] === undefined) return;
      const c = this.CAMPOS[k];
      if (c.segredo) {
        const s = String(v[k] || '').trim();
        if (s) {
          if (!/^[A-Za-z0-9_\-|.]{20,600}$/.test(s)) throw new AppErro('Token de acesso inválido.');
          gravar['INT_' + k] = s;
        }
        return;
      }
      if (c.bool) { gravar['INT_' + k] = V.bool(v[k]) ? 'TRUE' : 'FALSE'; return; }
      let s = V.texto(v[k], k, { max: k === 'MENSAGEM_CARTAO' ? 220 : 120, multilinha: k === 'MENSAGEM_CARTAO' });
      if (k === 'HORA_ENVIO') s = String(V.inteiro(s, 'Horário de envio', 5, 21, true));
      if (k === 'GRAPH_VERSAO' && s && !/^v\d{1,2}\.\d$/.test(s)) throw new AppErro('Versão da Graph API inválida (ex.: v25.0).');
      if ((k === 'IG_USER_ID' || k === 'WA_PHONE_ID') && s && !/^\d{5,25}$/.test(s)) throw new AppErro(k + ': use apenas números.');
      if (k === 'WA_TEMPLATE' && s && !/^[a-z0-9_]{1,512}$/.test(s)) throw new AppErro('Nome do modelo do WhatsApp: use letras minúsculas, números e _.');
      if (k === 'EMAIL_RELATORIO') s = V.email(s, false);
      if (k === 'URL_IMAGEM' && s && (s.indexOf('{id}') === -1 || !/^https:\/\//.test(s))) throw new AppErro('URL da imagem deve começar com https:// e conter {id}.');
      gravar['INT_' + k] = s;
    });
    Props.setVarios(gravar);
    // Se a hora mudou e há gatilho instalado, reinstala no novo horário.
    if (gravar.INT_HORA_ENVIO && ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'rotinaDiariaAniversarios')) {
      this.instalarGatilhos({ ativar: true }, ctx);
    }
    Log.registrar(ctx.usuario, 'INTEGRACOES_SALVAR', Object.keys(gravar).map(k => k.replace('INT_', '')).join(', '));
    return this.obter();
  },

  /** Instala (ou remove) os gatilhos diários: horário escolhido + repescagem 4h depois. */
  instalarGatilhos(d, ctx) {
    ScriptApp.getProjectTriggers().forEach(t => {
      const f = t.getHandlerFunction();
      if (f === 'rotinaDiariaAniversarios' || f === 'continuarRotinaAniversarios') ScriptApp.deleteTrigger(t);
    });
    if (d && d.ativar) {
      const hora = Number(this.cfg().HORA_ENVIO) || 8;
      ScriptApp.newTrigger('rotinaDiariaAniversarios').timeBased().everyDays(1).atHour(hora).inTimezone(TZ).create();
      ScriptApp.newTrigger('rotinaDiariaAniversarios').timeBased().everyDays(1).atHour(Math.min(hora + 4, 22)).inTimezone(TZ).create();
    }
    if (ctx && ctx.usuario) Log.registrar(ctx.usuario, 'GATILHOS', d && d.ativar ? 'ativados' : 'removidos');
    return this.obter();
  },

  // ------------------------------------------------------------ Graph API

  graph_(metodo, caminho, params, opcoes) {
    const c = this.cfg();
    if (!c.META_TOKEN) throw new AppErro('Token da Meta não configurado (Configurações > Integrações).');
    const url = 'https://graph.facebook.com/' + c.GRAPH_VERSAO + '/' + caminho;
    const req = {
      method: metodo,
      muteHttpExceptions: true,
      headers: { Authorization: 'Bearer ' + c.META_TOKEN }
    };
    if (opcoes && opcoes.multipart) req.payload = params;
    else if (metodo !== 'get') { req.contentType = 'application/json'; req.payload = JSON.stringify(params || {}); }
    const qs = metodo === 'get' && params ? '?' + Object.keys(params).map(k => k + '=' + encodeURIComponent(params[k])).join('&') : '';
    const resp = UrlFetchApp.fetch(url + qs, req);
    let corpo;
    try { corpo = JSON.parse(resp.getContentText()); } catch (e) { corpo = { bruto: resp.getContentText().slice(0, 300) }; }
    if (resp.getResponseCode() >= 300 || corpo.error) {
      const m = corpo.error ? (corpo.error.error_user_msg || corpo.error.message) : ('HTTP ' + resp.getResponseCode());
      throw new AppErro('Meta: ' + m, 'META');
    }
    return corpo;
  },

  testar(d) {
    const c = this.cfg();
    const r = {};
    if (d.canal === 'INSTAGRAM') {
      if (!c.IG_USER_ID) throw new AppErro('Informe o ID da conta do Instagram.');
      const ig = this.graph_('get', c.IG_USER_ID, { fields: 'username,name' });
      r.mensagem = 'Conectado ao Instagram @' + ig.username + '.';
    } else if (d.canal === 'WHATSAPP') {
      if (!c.WA_PHONE_ID) throw new AppErro('Informe o ID do número do WhatsApp.');
      const wa = this.graph_('get', c.WA_PHONE_ID, { fields: 'display_phone_number,verified_name' });
      r.mensagem = 'Conectado ao WhatsApp ' + wa.display_phone_number + ' (' + wa.verified_name + ').';
      if (d.numeroTeste) {
        const tel = V.telefone(d.numeroTeste);
        const blob = Cartao.gerar({ ID: 'teste', NOME: 'Maria de Exemplo', NOME_CARTAO: 'Maria', COMUNIDADE: 'Matriz' }).blob;
        WhatsApp.enviarHomenagem(tel, 'Maria', blob);
        r.mensagem += ' Mensagem de teste enviada para ' + tel + '.';
      }
    } else {
      throw new AppErro('Canal inválido.');
    }
    return r;
  }
};
