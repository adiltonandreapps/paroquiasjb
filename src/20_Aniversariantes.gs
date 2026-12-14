/**
 * ============================================================================
 * MÓDULO ANIVERSARIANTES DIZIMISTAS
 * ----------------------------------------------------------------------------
 * - Cadastro com foto (guardada em pasta PRIVADA do Drive) e miniatura leve.
 * - Consentimento separado para Instagram e WhatsApp (LGPD).
 * - Homenagem automática diária: cartão (story) + WhatsApp — ver 21_Automacao.gs
 * ============================================================================
 */

const Aniversariantes = {

  dto_(r, comMini) {
    return {
      id: r.ID, nome: r.NOME, nomeCartao: r.NOME_CARTAO, dia: r.DIA, mes: r.MES, ano: r.ANO,
      whatsapp: r.WHATSAPP, comunidade: r.COMUNIDADE, temFoto: !!r.FOTO_ID,
      mini: comMini === false ? '' : r.FOTO_MINI,
      consenteInstagram: !!r.CONSENTE_INSTAGRAM, consenteWhatsapp: !!r.CONSENTE_WHATSAPP,
      ativo: r.ATIVO !== false, observacoes: r.OBSERVACOES
    };
  },

  todos_() { return Db.lerTudo('DIZIMISTAS'); },

  normal_(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  },

  /** Lista paginada com busca. */
  listar(d) {
    const pagina = Math.max(1, Number(d.pagina) || 1);
    const por = Math.min(100, Math.max(10, Number(d.porPagina) || 30));
    const termo = this.normal_(d.busca).trim();
    const somenteAtivos = d.situacao !== 'TODOS' && d.situacao !== 'INATIVOS';
    let lista = this.todos_().filter(r => {
      if (d.situacao === 'INATIVOS' && r.ATIVO !== false) return false;
      if (somenteAtivos && r.ATIVO === false) return false;
      if (d.mes && Number(r.MES) !== Number(d.mes)) return false;
      if (d.comunidade && r.COMUNIDADE !== d.comunidade) return false;
      if (!termo) return true;
      return this.normal_(r.NOME + ' ' + r.NOME_CARTAO + ' ' + r.COMUNIDADE + ' ' + r.WHATSAPP).indexOf(termo) !== -1;
    });
    lista.sort((a, b) => this.normal_(a.NOME).localeCompare(this.normal_(b.NOME)));
    const total = lista.length;
    lista = lista.slice((pagina - 1) * por, pagina * por);
    return { itens: lista.map(r => this.dto_(r)), total: total, pagina: pagina, paginas: Math.max(1, Math.ceil(total / por)) };
  },

  /** Quem faz aniversário na data (29/02 é lembrado em 28/02 nos anos não bissextos). */
  daData_(iso) {
    const p = iso.split('-').map(Number);
    const bissexto = Datas.ehBissexto(p[0]);
    return this.todos_().filter(r => {
      if (r.ATIVO === false) return false;
      const dia = Number(r.DIA), mes = Number(r.MES);
      if (mes === p[1] && dia === p[2]) return true;
      return !bissexto && p[1] === 2 && p[2] === 28 && mes === 2 && dia === 29;
    });
  },

  doDia(d) {
    const iso = d.data ? V.data(d.data, 'Data') : Datas.hojeIso();
    const envios = this.enviosDoDia_(iso);
    return this.daData_(iso).map(r => {
      const o = this.dto_(r);
      o.envios = envios.filter(e => e.DIZIMISTA_ID === r.ID).map(e => ({ canal: e.CANAL, status: e.STATUS, detalhe: e.DETALHE }));
      return o;
    });
  },

  resumoHoje() {
    const lista = this.daData_(Datas.hojeIso());
    return { total: lista.length, pessoas: lista.slice(0, 6).map(r => ({ id: r.ID, nome: r.NOME_CARTAO || r.NOME, mini: r.FOTO_MINI })) };
  },

  doMes(d) {
    const mes = V.inteiro(d.mes || Number(Datas.hojeIso().slice(5, 7)), 'Mês', 1, 12, true);
    return this.todos_()
      .filter(r => r.ATIVO !== false && Number(r.MES) === mes)
      .sort((a, b) => Number(a.DIA) - Number(b.DIA) || this.normal_(a.NOME).localeCompare(this.normal_(b.NOME)))
      .map(r => this.dto_(r));
  },

  obter(d) {
    const r = Db.buscar('DIZIMISTAS', V.id(d.id));
    if (!r) throw new AppErro('Cadastro não encontrado.');
    const o = this.dto_(r);
    if (r.FOTO_ID && d.comFoto) {
      try {
        const b = DriveApp.getFileById(r.FOTO_ID).getBlob();
        o.foto = 'data:' + b.getContentType() + ';base64,' + Utilities.base64Encode(b.getBytes());
      } catch (e) { o.foto = ''; }
    }
    return o;
  },

  /** Converte "data:image/png;base64,..." em Blob validando tipo e tamanho. */
  blobDeDataUrl_(dataUrl, maxBytes, nome) {
    const m = String(dataUrl || '').match(/^data:(image\/(?:png|jpeg));base64,([A-Za-z0-9+/=]+)$/);
    if (!m) throw new AppErro('Imagem inválida. Envie uma foto em JPG ou PNG.');
    const bytes = Utilities.base64Decode(m[2]);
    if (bytes.length > maxBytes) throw new AppErro('Imagem grande demais.');
    return Utilities.newBlob(bytes, m[1], nome + (m[1] === 'image/png' ? '.png' : '.jpg'));
  },

  salvar(d, ctx) {
    const reg = {
      NOME: V.texto(d.nome, 'Nome completo', { obrig: true, min: 3, max: 100 }),
      NOME_CARTAO: V.texto(d.nomeCartao, 'Nome no cartão', { max: 40 }),
      DIA: V.inteiro(d.dia, 'Dia do aniversário', 1, 31, true),
      MES: V.inteiro(d.mes, 'Mês do aniversário', 1, 12, true),
      ANO: V.inteiro(d.ano, 'Ano de nascimento', 1900, Number(Datas.hojeIso().slice(0, 4)), false),
      WHATSAPP: V.telefone(d.whatsapp),
      COMUNIDADE: V.texto(d.comunidade, 'Comunidade', { max: 100 }),
      CONSENTE_INSTAGRAM: V.bool(d.consenteInstagram),
      CONSENTE_WHATSAPP: V.bool(d.consenteWhatsapp),
      ATIVO: d.ativo === undefined ? true : V.bool(d.ativo),
      OBSERVACOES: V.texto(d.observacoes, 'Observações', { max: 500, multilinha: true })
    };
    const diasMes = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    if (reg.DIA > diasMes[reg.MES - 1]) throw new AppErro('Dia inválido para o mês escolhido.');
    if (reg.CONSENTE_WHATSAPP && !reg.WHATSAPP) throw new AppErro('Informe o WhatsApp para enviar a homenagem.');
    if (!reg.NOME_CARTAO) reg.NOME_CARTAO = this.nomeCurto_(reg.NOME);

    const agora = Datas.agoraIso();
    const existente = d.id ? Db.buscar('DIZIMISTAS', V.id(d.id)) : null;
    if (d.id && !existente) throw new AppErro('Cadastro não encontrado.');

    // Duplicidade simples: mesmo nome + mesmo dia/mês
    const dup = this.todos_().find(r => r.ID !== (existente && existente.ID) &&
      this.normal_(r.NOME) === this.normal_(reg.NOME) && Number(r.DIA) === reg.DIA && Number(r.MES) === reg.MES);
    if (dup) throw new AppErro('Já existe um cadastro com esse nome e data de aniversário.');

    const id = existente ? existente.ID : novoId_();

    if (d.foto) {
      const blob = this.blobDeDataUrl_(d.foto, 3 * 1024 * 1024, 'dizimista-' + id);
      const arq = Pastas.fotos().createFile(blob);
      if (existente && existente.FOTO_ID) this.lixeira_(existente.FOTO_ID);
      reg.FOTO_ID = arq.getId();
      reg.FOTO_MINI = this.miniValida_(d.fotoMini);
    } else if (d.removerFoto && existente && existente.FOTO_ID) {
      this.lixeira_(existente.FOTO_ID);
      reg.FOTO_ID = ''; reg.FOTO_MINI = '';
    }

    reg.ATUALIZADO_POR = ctx.usuario.nome;
    reg.ATUALIZADO_EM = agora;
    if (existente) {
      Db.atualizar('DIZIMISTAS', id, reg);
      Log.registrar(ctx.usuario, 'ANIV_EDITAR', reg.NOME);
      return { mensagem: 'Cadastro atualizado!', id: id };
    }
    reg.ID = id; reg.CRIADO_POR = ctx.usuario.nome; reg.CRIADO_EM = agora;
    Db.inserir('DIZIMISTAS', reg);
    Log.registrar(ctx.usuario, 'ANIV_CRIAR', reg.NOME);
    return { mensagem: 'Dizimista cadastrado!', id: id };
  },

  miniValida_(s) {
    const v = String(s || '');
    if (!v) return '';
    if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v) || v.length > 30000) return '';
    return v;
  },

  lixeira_(fileId) {
    try { DriveApp.getFileById(fileId).setTrashed(true); } catch (e) { /* arquivo já removido */ }
  },

  nomeCurto_(nome) {
    const p = String(nome || '').trim().split(/\s+/);
    if (p.length <= 2) return p.join(' ');
    const conectivos = ['da', 'de', 'do', 'das', 'dos', 'e'];
    const ultimo = p[p.length - 1];
    return conectivos.indexOf(ultimo.toLowerCase()) === -1 ? p[0] + ' ' + ultimo : p[0];
  },

  excluir(d, ctx) {
    const r = Db.buscar('DIZIMISTAS', V.id(d.id));
    if (!r) throw new AppErro('Cadastro não encontrado.');
    if (r.FOTO_ID) this.lixeira_(r.FOTO_ID);
    Db.excluir('DIZIMISTAS', r.ID);
    Log.registrar(ctx.usuario, 'ANIV_EXCLUIR', r.NOME);
    return { mensagem: 'Cadastro excluído.' };
  },

  /** Gera o cartão (story) e devolve como imagem para pré-visualização. */
  previaCartao(d) {
    const r = Db.buscar('DIZIMISTAS', V.id(d.id));
    if (!r) throw new AppErro('Cadastro não encontrado.');
    const c = Cartao.gerar(r);
    return { imagem: 'data:image/jpeg;base64,' + Utilities.base64Encode(c.blob.getBytes()) };
  },

  enviarAgora(d, ctx) {
    const r = Db.buscar('DIZIMISTAS', V.id(d.id));
    if (!r) throw new AppErro('Cadastro não encontrado.');
    const canais = (d.canais || []).filter(c => c === 'INSTAGRAM' || c === 'WHATSAPP');
    if (!canais.length) throw new AppErro('Escolha ao menos um canal.');
    const res = Automacao.homenagear(r, canais, { origem: 'MANUAL:' + ctx.usuario.nome, forcar: !!d.forcar });
    Log.registrar(ctx.usuario, 'ANIV_ENVIAR', r.NOME + ' → ' + canais.join(', '));
    return res;
  },

  enviosDoDia_(iso) {
    return Db.lerTudo('ENVIOS').filter(e => e.DATA === iso);
  },

  historico(d) {
    const lim = Math.min(300, Number(d.limite) || 100);
    return Db.lerTudo('ENVIOS')
      .sort((a, b) => String(b.CRIADO_EM).localeCompare(String(a.CRIADO_EM)))
      .slice(0, lim)
      .map(e => ({ data: e.DATA, nome: e.NOME, canal: e.CANAL, status: e.STATUS, detalhe: e.DETALHE, origem: e.ORIGEM, criadoEm: e.CRIADO_EM }));
  },

  executarRotina(d, ctx) {
    Log.registrar(ctx.usuario, 'ANIV_ROTINA_MANUAL', '');
    return Automacao.executar({ origem: 'MANUAL:' + ctx.usuario.nome, ignorarDesligada: true });
  }
};

/** Pastas do Drive usadas pelo app (criadas na instalação). */
const Pastas = {
  _get(chave, nome) {
    const id = Props.get(chave);
    if (id) {
      try { return DriveApp.getFolderById(id); } catch (e) { /* recria abaixo */ }
    }
    const raiz = this.raiz();
    const it = raiz.getFoldersByName(nome);
    const f = it.hasNext() ? it.next() : raiz.createFolder(nome);
    Props.set(chave, f.getId());
    return f;
  },
  raiz() {
    const id = Props.get('PASTA_RAIZ_ID');
    if (id) {
      try { return DriveApp.getFolderById(id); } catch (e) { /* recria abaixo */ }
    }
    const it = DriveApp.getFoldersByName(APP_INFO.PASTA_RAIZ);
    const f = it.hasNext() ? it.next() : DriveApp.createFolder(APP_INFO.PASTA_RAIZ);
    Props.set('PASTA_RAIZ_ID', f.getId());
    return f;
  },
  fotos() { return this._get('PASTA_FOTOS_ID', 'Fotos dos Dizimistas (privado)'); },
  cartoes() { return this._get('PASTA_CARTOES_ID', 'Cartões gerados'); },
  temp() { return this._get('PASTA_TEMP_ID', 'Temporários'); },
  banners() { return this._get('PASTA_BANNERS_ID', 'Banners da agenda (públicos)'); }
};
