/**
 * ============================================================================
 * MÓDULO AGENDA — celebrações, eventos e férias do clero
 * ============================================================================
 */

const Agenda = {
  MODELOS: ['CELEBRACAO', 'EVENTO', 'FERIAS'],
  /** Texto usado quando título, local ou celebrante ficam em branco. */
  A_DEFINIR: 'A definir',

  dto_(r) {
    return {
      id: r.ID, categoria: r.CATEGORIA, modelo: r.MODELO || 'EVENTO', titulo: r.TITULO,
      data: r.DATA_INICIO, hora: r.HORA_INICIO, dataFim: r.DATA_FIM, horaFim: r.HORA_FIM,
      local: r.LOCAL, responsavel: r.RESPONSAVEL, palestrante: r.PALESTRANTE,
      banner: this.urlImagem_(r.BANNER_URL, 800), bannerOriginal: r.BANNER_URL,
      descricao: r.DESCRICAO, status: r.STATUS || 'CONFIRMADO',
      criadoPor: r.CRIADO_POR, atualizadoPor: r.ATUALIZADO_POR, atualizadoEm: r.ATUALIZADO_EM
    };
  },

  /** Converte links do Google Drive em miniaturas que carregam direto. */
  urlImagem_(url, largura) {
    const s = String(url || '').trim();
    if (!s) return '';
    if (s.indexOf('data:image/') === 0) return s;
    if (s.indexOf('drive.google.com') !== -1) {
      const m = s.match(/[-\w]{25,}/);
      if (m) return 'https://drive.google.com/thumbnail?id=' + m[0] + '&sz=w' + (largura || 400);
    }
    return s;
  },

  ordenar_(a, b) {
    return (a.data + (a.hora || '99:99')).localeCompare(b.data + (b.hora || '99:99'));
  },

  /** Lista os eventos que tocam o ano pedido (padrão: ano atual). */
  listar(d) {
    const ano = String(V.inteiro(d.ano || Number(Datas.hojeIso().slice(0, 4)), 'Ano', 2000, 2100, true));
    return Db.lerTudo('AGENDA')
      .filter(r => {
        const ini = String(r.DATA_INICIO || '');
        const fim = String(r.DATA_FIM || ini);
        return ini && ini.slice(0, 4) <= ano && fim.slice(0, 4) >= ano;
      })
      .map(r => this.dto_(r))
      .sort(this.ordenar_);
  },

  /** Próximos eventos a partir de hoje (para a tela inicial). */
  proximos(n) {
    const hoje = Datas.hojeIso();
    return Db.lerTudo('AGENDA')
      .filter(r => (r.DATA_FIM || r.DATA_INICIO) >= hoje)
      .map(r => this.dto_(r))
      .sort(this.ordenar_)
      .slice(0, n || 5);
  },

  listas() {
    const ativos = t => Db.lerTudo(t).filter(r => r.ATIVO !== false)
      .sort((a, b) => (Number(a.ORDEM) || 999) - (Number(b.ORDEM) || 999) || String(a.NOME).localeCompare(String(b.NOME)));
    return {
      locais: ativos('LOCAIS').map(r => ({ id: r.ID, nome: r.NOME, foto: this.urlImagem_(r.FOTO_URL, 200), fotoOriginal: r.FOTO_URL })),
      celebrantes: ativos('CELEBRANTES').map(r => ({ id: r.ID, nome: r.NOME })),
      categorias: ativos('CATEGORIAS').map(r => ({ id: r.ID, nome: r.NOME, modelo: r.MODELO || 'EVENTO', cor: r.COR || '#C4A45F' }))
    };
  },

  validar_(d) {
    const categoria = V.texto(d.categoria, 'Categoria', { obrig: true, max: 40 });
    const cat = Db.lerTudo('CATEGORIAS').find(c => c.NOME === categoria);
    const modelo = cat ? (cat.MODELO || 'EVENTO') : V.opcao(d.modelo, 'Modelo', this.MODELOS, 'EVENTO');
    const e = {
      CATEGORIA: categoria,
      MODELO: modelo,
      DATA_INICIO: V.data(d.data, 'Data', true),
      HORA_INICIO: modelo === 'FERIAS' ? '' : V.hora(d.hora, 'Horário'),
      DATA_FIM: V.data(d.dataFim, 'Data final'),
      HORA_FIM: modelo === 'EVENTO' ? V.hora(d.horaFim, 'Horário final') : '',
      LOCAL: modelo === 'FERIAS' ? '' : (V.texto(d.local, 'Local', { max: 100 }) || this.A_DEFINIR),
      RESPONSAVEL: modelo === 'FERIAS'
        ? V.texto(d.responsavel, 'Religioso', { obrig: true, max: 100 })
        : (V.texto(d.responsavel, 'Celebrante', { max: 100 }) || this.A_DEFINIR),
      PALESTRANTE: modelo === 'EVENTO' ? V.texto(d.palestrante, 'Palestrante', { max: 100 }) : '',
      BANNER_URL: modelo === 'EVENTO' ? V.url(d.banner, 'Banner') : '',
      DESCRICAO: V.texto(d.descricao, 'Informações', { max: 2000, multilinha: true }),
      STATUS: V.opcao(d.status, 'Situação', ['CONFIRMADO', 'A_CONFIRMAR', 'CANCELADO'], 'CONFIRMADO')
    };
    e.TITULO = modelo === 'FERIAS' ? 'Férias' : (V.texto(d.titulo, 'Título', { max: 120 }) || this.A_DEFINIR);
    if (modelo === 'FERIAS' && !e.DATA_FIM) throw new AppErro('Informe a data final das férias.');
    if (modelo === 'CELEBRACAO') e.DATA_FIM = '';
    if (e.DATA_FIM && e.DATA_FIM < e.DATA_INICIO) throw new AppErro('A data final não pode ser antes da data inicial.');
    if (e.DATA_FIM === e.DATA_INICIO && e.HORA_FIM && e.HORA_INICIO && e.HORA_FIM < e.HORA_INICIO) {
      throw new AppErro('O horário final não pode ser antes do inicial.');
    }
    return e;
  },

  salvar(d, ctx) {
    const e = this.validar_(d);
    const agora = Datas.agoraIso();
    const quem = ctx.usuario.nome;

    // Acrescenta à lista de locais/celebrantes quando o usuário pedir
    if (d.salvarLocal && e.LOCAL && e.LOCAL !== this.A_DEFINIR) this.garantirItem_('LOCAIS', e.LOCAL);
    if (d.salvarResponsavel && e.RESPONSAVEL && e.RESPONSAVEL !== this.A_DEFINIR) this.garantirItem_('CELEBRANTES', e.RESPONSAVEL);

    if (d.id) {
      const id = V.id(d.id);
      e.ATUALIZADO_POR = quem; e.ATUALIZADO_EM = agora;
      Db.atualizar('AGENDA', id, e);
      Log.registrar(ctx.usuario, 'AGENDA_EDITAR', e.TITULO + ' ' + e.DATA_INICIO);
      return { mensagem: 'Evento atualizado!', id: id };
    }

    // Repetição (ex.: missa toda semana)
    const datas = [e.DATA_INICIO];
    const rep = V.opcao(d.repetir, 'Repetição', ['', 'SEMANAL', 'QUINZENAL', 'MENSAL'], '');
    if (rep && e.MODELO !== 'FERIAS') {
      const ate = V.data(d.repetirAte, 'Repetir até', true);
      if (ate <= e.DATA_INICIO) throw new AppErro('"Repetir até" deve ser depois da data do evento.');
      const dur = e.DATA_FIM ? this.dias_(e.DATA_INICIO, e.DATA_FIM) : 0;
      for (let i = 1; datas.length < 60 && i < 200; i++) {
        let dt;
        if (rep === 'MENSAL') {
          dt = this.somarMes_(e.DATA_INICIO, i);
          if (!dt) continue; // mês sem esse dia (ex.: 31)
        } else {
          dt = Datas.somarDias(e.DATA_INICIO, i * (rep === 'SEMANAL' ? 7 : 14));
        }
        if (dt > ate) break;
        datas.push(dt);
      }
      e._dur = dur;
    }
    const registros = datas.map(dt => {
      const r = Object.assign({}, e, {
        DATA_INICIO: dt, CRIADO_POR: quem, CRIADO_EM: agora, ATUALIZADO_POR: quem, ATUALIZADO_EM: agora
      });
      if (e._dur) r.DATA_FIM = Datas.somarDias(dt, e._dur);
      delete r._dur;
      return r;
    });
    Db.inserirVarios('AGENDA', registros);
    Log.registrar(ctx.usuario, 'AGENDA_CRIAR', e.TITULO + ' ' + e.DATA_INICIO + (datas.length > 1 ? ' (+' + (datas.length - 1) + ' repetições)' : ''));
    return { mensagem: datas.length > 1 ? datas.length + ' eventos criados!' : 'Evento cadastrado!' };
  },

  /**
   * Recebe a imagem do banner (já reduzida no navegador), guarda na pasta
   * "Banners da agenda" do Drive, compartilhada como leitura para quem tiver
   * o link, e devolve o endereço.
   */
  enviarBanner(d, ctx) {
    const m = String(d.imagem || '').match(/^data:(image\/(?:jpeg|png));base64,([A-Za-z0-9+/=]+)$/);
    if (!m) throw new AppErro('Imagem inválida.');
    const bytes = Utilities.base64Decode(m[2]);
    if (bytes.length > 3 * 1024 * 1024) throw new AppErro('Imagem grande demais (máx. 3 MB).');
    const nome = 'banner-' + Datas.hojeIso() + '-' + novoId_().slice(0, 6) + (m[1] === 'image/png' ? '.png' : '.jpg');
    const arq = Pastas.banners().createFile(Utilities.newBlob(bytes, m[1], nome));
    try {
      arq.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (e) {
      throw new AppErro('O Google Drive desta conta não permite compartilhar com "qualquer pessoa com o link". Peça ao administrador do Google Workspace para liberar.');
    }
    Log.registrar(ctx.usuario, 'AGENDA_BANNER', nome);
    return { url: 'https://drive.google.com/file/d/' + arq.getId() + '/view', previa: this.urlImagem_('https://drive.google.com/file/d/' + arq.getId() + '/view', 800) };
  },

  dias_(a, b) {
    const pa = a.split('-').map(Number), pb = b.split('-').map(Number);
    return Math.round((Date.UTC(pb[0], pb[1] - 1, pb[2]) - Date.UTC(pa[0], pa[1] - 1, pa[2])) / 864e5);
  },

  somarMes_(iso, n) {
    const p = iso.split('-').map(Number);
    const d = new Date(Date.UTC(p[0], p[1] - 1 + n, p[2]));
    if (d.getUTCDate() !== p[2]) return null; // ex.: dia 31 em mês de 30 dias — pula
    return d.toISOString().slice(0, 10);
  },

  excluir(d, ctx) {
    const id = V.id(d.id);
    const r = Db.buscar('AGENDA', id);
    if (!Db.excluir('AGENDA', id)) throw new AppErro('Evento não encontrado.');
    Log.registrar(ctx.usuario, 'AGENDA_EXCLUIR', r ? (r.TITULO + ' ' + r.DATA_INICIO) : id);
    return { mensagem: 'Evento excluído.' };
  },

  // ----------------------------------------------- locais / celebrantes / categorias

  TIPOS_ITEM: { local: 'LOCAIS', celebrante: 'CELEBRANTES', categoria: 'CATEGORIAS' },

  garantirItem_(t, nome) {
    const existe = Db.lerTudo(t).some(r => String(r.NOME).toLowerCase() === String(nome).toLowerCase());
    if (!existe) Db.inserir(t, { NOME: nome, ATIVO: true, ORDEM: 999 });
  },

  salvarItem(d, ctx) {
    const t = this.TIPOS_ITEM[d.tipo];
    if (!t) throw new AppErro('Tipo inválido.');
    const item = {
      NOME: V.texto(d.nome, 'Nome', { obrig: true, max: 100 }),
      ORDEM: V.inteiro(d.ordem === undefined || d.ordem === '' ? 999 : d.ordem, 'Ordem', 0, 9999, true),
      ATIVO: d.ativo === undefined ? true : V.bool(d.ativo)
    };
    if (t === 'LOCAIS') item.FOTO_URL = V.imagem(d.foto, 'Foto');
    if (t === 'CATEGORIAS') {
      item.MODELO = V.opcao(d.modelo, 'Modelo', this.MODELOS, 'EVENTO');
      item.COR = /^#[0-9a-fA-F]{6}$/.test(d.cor || '') ? d.cor : '#C4A45F';
    }
    const dup = Db.lerTudo(t).find(r => String(r.NOME).toLowerCase() === item.NOME.toLowerCase() && r.ID !== d.id);
    if (dup) throw new AppErro('Já existe um item com esse nome.');
    if (d.id) Db.atualizar(t, V.id(d.id), item);
    else Db.inserir(t, item);
    Log.registrar(ctx.usuario, 'AGENDA_LISTA', d.tipo + ': ' + item.NOME);
    return this.listas();
  },

  excluirItem(d, ctx) {
    const t = this.TIPOS_ITEM[d.tipo];
    if (!t) throw new AppErro('Tipo inválido.');
    Db.excluir(t, V.id(d.id));
    Log.registrar(ctx.usuario, 'AGENDA_LISTA_EXCLUIR', d.tipo + ': ' + d.id);
    return this.listas();
  }
};
