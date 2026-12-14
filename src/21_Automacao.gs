/**
 * ============================================================================
 * AUTOMAÇÃO DAS HOMENAGENS — cartão (Google Slides), Instagram e WhatsApp
 * ----------------------------------------------------------------------------
 * Fluxo diário (gatilho de tempo):
 *   1. busca os dizimistas que fazem aniversário hoje;
 *   2. gera o cartão vertical (story 9:16) a partir do modelo no Google Slides;
 *   3. publica o story no Instagram da paróquia (se a pessoa consentiu);
 *   4. envia o cartão no WhatsApp da pessoa (modelo aprovado pela Meta);
 *   5. registra tudo na aba ENVIOS (nunca envia duas vezes no mesmo dia).
 *
 * MODO TESTE (padrão ligado): gera os cartões e registra "SIMULADO",
 * sem publicar nada. Desligue em Configurações > Integrações quando tudo
 * estiver configurado.
 * ============================================================================
 */

/** Gatilho diário (criado em Configurações > Integrações). */
function rotinaDiariaAniversarios() {
  Automacao.executar({ origem: 'AUTOMATICO' });
}

/** Continuação automática quando há muitos aniversariantes (limite de 6 min). */
function continuarRotinaAniversarios() {
  ScriptApp.getProjectTriggers().forEach(t => {
    if (t.getHandlerFunction() === 'continuarRotinaAniversarios') ScriptApp.deleteTrigger(t);
  });
  Automacao.executar({ origem: 'AUTOMATICO' });
}

const Automacao = {
  LIMITE_MS: 4.5 * 60 * 1000,

  executar(opc) {
    opc = opc || {};
    const cfg = Integracoes.cfg();
    if (!cfg.AUTOMACAO_ATIVA && !opc.ignorarDesligada) return { mensagem: 'Automação desligada.' };

    const lock = LockService.getScriptLock();
    // Trava separada da escrita: evita duas rotinas ao mesmo tempo
    const chaveRodando = 'rotina:rodando';
    const cache = CacheService.getScriptCache();
    if (cache.get(chaveRodando)) return { mensagem: 'A rotina já está em execução. Aguarde alguns minutos.' };
    if (!lock.tryLock(5000)) return { mensagem: 'Sistema ocupado; tente novamente.' };
    cache.put(chaveRodando, '1', 360);
    lock.releaseLock();

    const inicio = Date.now();
    const hoje = Datas.hojeIso();
    const resumo = { total: 0, enviados: 0, simulados: 0, erros: 0, pendentes: 0, detalhes: [] };
    try {
      const lista = Aniversariantes.daData_(hoje);
      resumo.total = lista.length;
      for (let i = 0; i < lista.length; i++) {
        if (Date.now() - inicio > this.LIMITE_MS) {
          resumo.pendentes = lista.length - i;
          ScriptApp.newTrigger('continuarRotinaAniversarios').timeBased().after(60 * 1000).create();
          break;
        }
        const p = lista[i];
        const canais = [];
        if (cfg.IG_ATIVO && p.CONSENTE_INSTAGRAM) canais.push('INSTAGRAM');
        if (cfg.WA_ATIVO && p.CONSENTE_WHATSAPP && p.WHATSAPP) canais.push('WHATSAPP');
        if (!canais.length) continue;
        const r = this.homenagear(p, canais, { origem: opc.origem || 'AUTOMATICO' });
        r.resultados.forEach(x => {
          if (x.status === 'ENVIADO') resumo.enviados++;
          else if (x.status === 'SIMULADO') resumo.simulados++;
          else if (x.status === 'ERRO') resumo.erros++;
          resumo.detalhes.push(p.NOME + ' — ' + x.canal + ': ' + x.status + (x.detalhe ? ' (' + x.detalhe + ')' : ''));
        });
      }
    } finally {
      cache.remove(chaveRodando);
    }
    this.enviarRelatorio_(cfg, hoje, resumo);
    resumo.mensagem = `Rotina concluída: ${resumo.total} aniversariante(s), ${resumo.enviados} envio(s), ` +
      `${resumo.simulados} simulado(s), ${resumo.erros} erro(s)` + (resumo.pendentes ? `, ${resumo.pendentes} continuam em 1 minuto.` : '.');
    return resumo;
  },

  /**
   * Gera o cartão e envia pelos canais pedidos. Não repete envio já feito hoje
   * (a não ser com forcar = true).
   */
  homenagear(p, canais, opc) {
    opc = opc || {};
    const cfg = Integracoes.cfg();
    const hoje = Datas.hojeIso();
    const feitos = Db.lerTudo('ENVIOS').filter(e => e.DATA === hoje && e.DIZIMISTA_ID === p.ID &&
      (e.STATUS === 'ENVIADO' || (e.STATUS === 'SIMULADO' && cfg.MODO_TESTE)));
    const pendentes = canais.filter(c => opc.forcar || !feitos.some(e => e.CANAL === c));
    const resultados = canais.filter(c => pendentes.indexOf(c) === -1)
      .map(c => ({ canal: c, status: 'JA_ENVIADO', detalhe: 'já enviado hoje' }));
    if (!pendentes.length) return { resultados: resultados };

    let cartao;
    try {
      cartao = Cartao.gerar(p, { salvar: true });
    } catch (e) {
      pendentes.forEach(c => {
        this.registrar_(p, c, 'ERRO', 'Falha ao gerar cartão: ' + e.message, '', opc.origem);
        resultados.push({ canal: c, status: 'ERRO', detalhe: 'Falha ao gerar cartão: ' + e.message });
      });
      return { resultados: resultados };
    }

    pendentes.forEach(canal => {
      let status = 'ENVIADO', detalhe = '';
      try {
        if (cfg.MODO_TESTE) {
          status = 'SIMULADO';
          detalhe = 'Modo teste ligado: nada foi publicado.';
        } else if (canal === 'INSTAGRAM') {
          detalhe = 'Story publicado (id ' + Instagram.publicarStory(cartao.arquivo) + ')';
        } else if (canal === 'WHATSAPP') {
          detalhe = 'Mensagem enviada (id ' + WhatsApp.enviarHomenagem(p.WHATSAPP, p.NOME_CARTAO || Aniversariantes.nomeCurto_(p.NOME), cartao.blob) + ')';
        }
      } catch (e) {
        status = 'ERRO';
        detalhe = e.message;
      }
      this.registrar_(p, canal, status, detalhe, cartao.arquivo ? cartao.arquivo.getId() : '', opc.origem);
      resultados.push({ canal: canal, status: status, detalhe: detalhe });
    });
    return { resultados: resultados, imagem: opc.comImagem ? cartao.blob : undefined };
  },

  registrar_(p, canal, status, detalhe, arquivoId, origem) {
    Db.inserir('ENVIOS', {
      DATA: Datas.hojeIso(), DIZIMISTA_ID: p.ID, NOME: p.NOME, CANAL: canal, STATUS: status,
      DETALHE: String(detalhe || '').slice(0, 400), ARQUIVO_ID: arquivoId, ORIGEM: origem || '', CRIADO_EM: Datas.agoraIso()
    });
  },

  enviarRelatorio_(cfg, hoje, resumo) {
    if (!cfg.EMAIL_RELATORIO || !resumo.total) return;
    try {
      MailApp.sendEmail({
        to: cfg.EMAIL_RELATORIO,
        subject: `Aniversariantes ${hoje.split('-').reverse().join('/')} — ${resumo.total} homenagem(ns)`,
        body: 'Resumo da rotina de aniversariantes dizimistas:\n\n' + resumo.detalhes.join('\n') +
          '\n\nEnviados: ' + resumo.enviados + ' | Simulados: ' + resumo.simulados + ' | Erros: ' + resumo.erros +
          '\n\n— ' + APP_INFO.NOME
      });
    } catch (e) {
      console.warn('Falha ao enviar relatório: ' + e.message);
    }
  }
};

/**
 * ---------------------------------------------------------------------------
 * CARTÃO — gerado a partir de um modelo no Google Slides (9:16, 1080x1920)
 * Marcadores aceitos no modelo: {{NOME}} {{NOME_COMPLETO}} {{DATA}}
 * {{PAROQUIA}} {{MENSAGEM}} {{RODAPE}} {{COMUNIDADE}} e uma forma com {{FOTO}}.
 * A pastoral pode redesenhar o modelo livremente no Google Slides.
 * ---------------------------------------------------------------------------
 */
const Cartao = {

  modeloId_() {
    const id = Props.get('CARTAO_MODELO_ID');
    if (id) {
      try { DriveApp.getFileById(id).getName(); return id; } catch (e) { /* recria */ }
    }
    return this.criarModelo().id;
  },

  infoModelo(d, ctx) {
    if (d && d.recriar) {
      Props.del('CARTAO_MODELO_ID');
      Log.registrar(ctx.usuario, 'CARTAO_MODELO_RECRIAR', '');
    }
    const id = this.modeloId_();
    return { id: id, url: 'https://docs.google.com/presentation/d/' + id + '/edit' };
  },

  /** Cria o modelo padrão (marrom e dourado, cores da paróquia). */
  criarModelo() {
    const pres = Slides.Presentations.create({
      title: 'Modelo - Cartão de Aniversário Dizimista (Story 9x16)',
      pageSize: { width: { magnitude: 405, unit: 'PT' }, height: { magnitude: 720, unit: 'PT' } }
    });
    const id = pres.presentationId;
    try { DriveApp.getFileById(id).moveTo(Pastas.raiz()); } catch (e) { /* mantém na raiz do Drive */ }

    const p = SlidesApp.openById(id);
    const s = p.getSlides()[0];
    s.getPageElements().forEach(el => el.remove());
    s.getBackground().setSolidFill('#381F00');

    const W = 405;
    const box = (txt, y, h, tam, cor, opc) => {
      opc = opc || {};
      const sh = s.insertTextBox(txt, opc.x || 30, y, opc.w || W - 60, h);
      const tr = sh.getText();
      tr.getTextStyle().setFontFamily(opc.fonte || 'Montserrat').setFontSize(tam).setForegroundColor(cor)
        .setBold(!!opc.negrito).setItalic(!!opc.italico);
      tr.getParagraphStyle().setParagraphAlignment(SlidesApp.ParagraphAlignment.CENTER);
      sh.setContentAlignment(SlidesApp.ContentAlignment.MIDDLE);
      return sh;
    };

    // Moldura dourada
    const moldura = s.insertShape(SlidesApp.ShapeType.ROUND_RECTANGLE, 14, 14, W - 28, 720 - 28);
    moldura.getFill().setTransparent();
    moldura.getBorder().setWeight(1.5).getLineFill().setSolidFill('#C4A45F');

    // Faixa superior clara
    const faixa = s.insertShape(SlidesApp.ShapeType.RECTANGLE, 14, 14, W - 28, 150);
    faixa.getFill().setSolidFill('#4A2A06');
    faixa.getBorder().setTransparent();

    // Logo (se acessível)
    try {
      const ref = Config.valor('LOGO_URL', '');
      let blobLogo = null;
      const dm = String(ref).match(/^data:(image\/[a-z]+);base64,(.+)$/);
      if (dm) blobLogo = Utilities.newBlob(Utilities.base64Decode(dm[2]), dm[1], 'logo');
      else {
        const resp = UrlFetchApp.fetch(Agenda.urlImagem_(ref, 400), { muteHttpExceptions: true });
        if (resp.getResponseCode() === 200) blobLogo = resp.getBlob();
      }
      if (blobLogo) {
        const img = s.insertImage(blobLogo);
        img.setWidth(58).setHeight(58).setLeft((W - 58) / 2).setTop(30);
      }
    } catch (e) { /* sem logo */ }

    box('{{PAROQUIA}}', 92, 22, 10, '#C4A45F', { negrito: true });
    box('Feliz Aniversário!', 118, 46, 30, '#F3F0E8', { fonte: 'Playfair Display', negrito: true });

    // Anel dourado + espaço da foto
    const anel = s.insertShape(SlidesApp.ShapeType.ELLIPSE, (W - 236) / 2, 190, 236, 236);
    anel.getFill().setSolidFill('#C4A45F');
    anel.getBorder().setTransparent();
    const foto = s.insertShape(SlidesApp.ShapeType.ELLIPSE, (W - 224) / 2, 196, 224, 224);
    foto.getFill().setSolidFill('#F3F0E8');
    foto.getBorder().setTransparent();
    foto.getText().setText('{{FOTO}}');
    foto.getText().getTextStyle().setFontSize(8).setForegroundColor('#F3F0E8');

    box('{{NOME}}', 440, 48, 28, '#F3F0E8', { fonte: 'Playfair Display', negrito: true });
    box('{{DATA}}', 490, 22, 12, '#C4A45F', { negrito: true });
    box('{{MENSAGEM}}', 520, 110, 13, '#EAE1CD', { italico: true, x: 45, w: W - 90 });
    box('{{RODAPE}}', 650, 30, 10, '#C4A45F', { negrito: true });

    p.saveAndClose();
    Props.set('CARTAO_MODELO_ID', id);
    return { id: id };
  },

  /**
   * Gera o cartão de uma pessoa.
   * @return {{blob: Blob, arquivo: File|null}} blob JPEG (1600x2844 aprox.)
   */
  gerar(p, opc) {
    opc = opc || {};
    const cfg = Integracoes.cfg();
    const pub = Config.publica();
    const copia = DriveApp.getFileById(this.modeloId_()).makeCopy('tmp-cartao-' + p.ID + '-' + Date.now(), Pastas.temp());
    try {
      const pres = SlidesApp.openById(copia.getId());
      const slide = pres.getSlides()[0];
      const nome = p.NOME_CARTAO || Aniversariantes.nomeCurto_(p.NOME);

      // Ajusta o tamanho da fonte para nomes longos
      slide.getShapes().forEach(sh => {
        try {
          const t = sh.getText();
          if (t.asString().indexOf('{{NOME}}') !== -1 && nome.length > 18) {
            t.getTextStyle().setFontSize(nome.length > 26 ? 18 : 22);
          }
        } catch (e) { /* forma sem texto */ }
      });

      const trocas = {
        '{{NOME}}': nome,
        '{{NOME_COMPLETO}}': p.NOME || nome,
        '{{DATA}}': Datas.extenso(Datas.hojeIso()),
        '{{PAROQUIA}}': String(pub.nome || '').toUpperCase(),
        '{{MENSAGEM}}': cfg.MENSAGEM_CARTAO,
        '{{RODAPE}}': cfg.RODAPE_CARTAO,
        '{{COMUNIDADE}}': p.COMUNIDADE || ''
      };
      Object.keys(trocas).forEach(k => slide.replaceAllText(k, trocas[k] || ''));

      // Foto
      slide.getShapes().forEach(sh => {
        let txt = '';
        try { txt = sh.getText().asString(); } catch (e) { return; }
        if (txt.indexOf('{{FOTO}}') === -1) return;
        let blob = null;
        if (p.FOTO_ID) {
          try { blob = DriveApp.getFileById(p.FOTO_ID).getBlob(); } catch (e) { blob = null; }
        }
        if (blob) sh.replaceWithImage(blob, true);
        else sh.getText().setText(nome.charAt(0).toUpperCase());
      });

      const pageId = slide.getObjectId();
      pres.saveAndClose();

      const thumb = Slides.Presentations.Pages.getThumbnail(copia.getId(), pageId, {
        'thumbnailProperties.mimeType': 'PNG',
        'thumbnailProperties.thumbnailSize': 'LARGE'
      });
      const png = UrlFetchApp.fetch(thumb.contentUrl).getBlob();
      const jpg = png.getAs('image/jpeg').setName('aniversario-' + Datas.hojeIso() + '-' + p.ID + '.jpg');

      let arquivo = null;
      if (opc.salvar) arquivo = Pastas.cartoes().createFile(jpg);
      return { blob: jpg, arquivo: arquivo };
    } finally {
      try { copia.setTrashed(true); } catch (e) { /* ignora */ }
    }
  }
};

/**
 * ---------------------------------------------------------------------------
 * INSTAGRAM — publica story na conta Business da paróquia (Graph API).
 * A Meta precisa baixar a imagem por um link público; por isso o arquivo é
 * compartilhado só durante a publicação e volta a ser privado logo depois.
 * ---------------------------------------------------------------------------
 */
const Instagram = {
  publicarStory(arquivo) {
    const cfg = Integracoes.cfg();
    if (!cfg.IG_USER_ID) throw new AppErro('ID da conta do Instagram não configurado.');
    if (!arquivo) throw new AppErro('Cartão não encontrado.');
    arquivo.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    try {
      const url = cfg.URL_IMAGEM.replace('{id}', arquivo.getId());
      const cont = Integracoes.graph_('post', cfg.IG_USER_ID + '/media', { image_url: url, media_type: 'STORIES' });
      // Aguarda o processamento (até ~40 s)
      let status = '';
      for (let i = 0; i < 10; i++) {
        Utilities.sleep(4000);
        status = Integracoes.graph_('get', cont.id, { fields: 'status_code' }).status_code;
        if (status === 'FINISHED') break;
        if (status === 'ERROR' || status === 'EXPIRED') throw new AppErro('Instagram recusou a imagem (' + status + ').');
      }
      if (status !== 'FINISHED') throw new AppErro('Instagram demorou para processar a imagem. Será tentado novamente na repescagem.');
      const pub = Integracoes.graph_('post', cfg.IG_USER_ID + '/media_publish', { creation_id: cont.id });
      return pub.id;
    } finally {
      try { arquivo.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE); } catch (e) { /* ignora */ }
    }
  }
};

/**
 * ---------------------------------------------------------------------------
 * WHATSAPP — WhatsApp Cloud API (oficial da Meta).
 * Mensagens iniciadas pela paróquia exigem um MODELO aprovado (template)
 * com cabeçalho de IMAGEM e, opcionalmente, {{1}} = nome no corpo.
 * ---------------------------------------------------------------------------
 */
const WhatsApp = {
  enviarHomenagem(telefone, nome, blobJpeg) {
    const cfg = Integracoes.cfg();
    if (!cfg.WA_PHONE_ID) throw new AppErro('ID do número do WhatsApp não configurado.');
    const midia = Integracoes.graph_('post', cfg.WA_PHONE_ID + '/media', {
      messaging_product: 'whatsapp',
      type: 'image/jpeg',
      file: blobJpeg.setContentType('image/jpeg')
    }, { multipart: true });

    const componentes = [{ type: 'header', parameters: [{ type: 'image', image: { id: midia.id } }] }];
    if (cfg.WA_PARAM_NOME) componentes.push({ type: 'body', parameters: [{ type: 'text', text: String(nome).slice(0, 60) }] });

    const r = Integracoes.graph_('post', cfg.WA_PHONE_ID + '/messages', {
      messaging_product: 'whatsapp',
      to: String(telefone).replace(/\D/g, ''),
      type: 'template',
      template: { name: cfg.WA_TEMPLATE, language: { code: cfg.WA_IDIOMA }, components: componentes }
    });
    return r.messages && r.messages[0] ? r.messages[0].id : 'ok';
  }
};
