/**
 * ============================================================================
 * MIGRAÇÃO — copia os dados do app antigo (AppAgendaParoquial) para o novo
 * ----------------------------------------------------------------------------
 * A planilha antiga é apenas LIDA; nada nela é alterado.
 * Pode ser executada mais de uma vez: registros já copiados são ignorados.
 *
 * Como usar: no editor, execute migrarDadosAntigos.
 * (Para usar outra planilha de origem, altere ORIGEM_MIGRACAO abaixo.)
 * ============================================================================
 */

const ORIGEM_MIGRACAO = '1bF2x24HA57NmnHHvIDD0wRsgbKZ9Ts5Q7D4P7acamFE';

function migrarDadosAntigos() {
  exigirEditor_();
  const origem = SpreadsheetApp.openById(ORIGEM_MIGRACAO);
  const rel = ['Origem: ' + origem.getName()];
  rel.push(Migracao.config_(origem));
  rel.push(Migracao.listas_(origem));
  rel.push(Migracao.agenda_(origem));
  rel.push(Migracao.usuarios_(origem));
  rel.forEach(l => console.log(l));
  return rel.join('\n');
}

const Migracao = {
  norm_(s) {
    return String(s || '').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Z0-9]/g, '');
  },

  /** Lê uma aba antiga como objetos indexados pelo nome NORMALIZADO do cabeçalho. */
  ler_(ss, aba) {
    const sh = ss.getSheetByName(aba);
    if (!sh || sh.getLastRow() < 2) return { cab: [], linhas: [] };
    const rng = sh.getDataRange();
    const vals = rng.getValues();
    const exib = rng.getDisplayValues();
    const cab = vals[0].map(h => this.norm_(h));
    const linhas = [];
    for (let i = 1; i < vals.length; i++) linhas.push({ v: vals[i], e: exib[i] });
    return { cab: cab, linhas: linhas };
  },

  idx_(cab, termos) {
    for (let t = 0; t < termos.length; t++) {
      const n = this.norm_(termos[t]);
      const exato = cab.indexOf(n);
      if (exato !== -1) return exato;
    }
    for (let t = 0; t < termos.length; t++) {
      const n = this.norm_(termos[t]);
      for (let c = 0; c < cab.length; c++) if (cab[c].indexOf(n) !== -1) return c;
    }
    return -1;
  },

  data_(v, e) {
    if (ehData_(v)) return Utilities.formatDate(v, TZ, 'yyyy-MM-dd');
    const s = String(e || v || '').trim().split('T')[0];
    let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (m) return m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
    m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (m) return m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0');
    return '';
  },

  iso_(v) {
    if (ehData_(v)) return v.toISOString();
    const s = String(v || '').trim();
    return s || Datas.agoraIso();
  },

  hora_(v, e) {
    const s = String(e || '').trim();
    let m = s.match(/(\d{1,2}):(\d{2})/);
    if (m) return m[1].padStart(2, '0') + ':' + m[2];
    if (ehData_(v)) return Utilities.formatDate(v, TZ, 'HH:mm');
    m = String(v || '').match(/(\d{1,2}):(\d{2})/);
    return m ? m[1].padStart(2, '0') + ':' + m[2] : '';
  },

  config_(ss) {
    const d = this.ler_(ss, 'CONFIG_GERAL');
    if (!d.linhas.length) return 'CONFIG_GERAL: nada para copiar.';
    const mapa = { NOMEPAROQUIA: 'NOME_PAROQUIA', TELEFONE: 'TELEFONE', EMAIL: 'EMAIL', CIDADEUF: 'CIDADE_UF', PAROCO: 'PAROCO' };
    let n = 0;
    d.linhas.forEach(l => {
      const chave = mapa[this.norm_(l.v[0])];
      const valor = String(l.v[1] || '').trim();
      if (!chave || !valor) return;
      if (Db.buscar('CONFIG', chave)) Db.atualizar('CONFIG', chave, { VALOR: valor });
      else Db.inserir('CONFIG', { CHAVE: chave, VALOR: valor, DESCRICAO: '' });
      n++;
    });
    return 'Configurações copiadas: ' + n;
  },

  listas_(ss) {
    const d = this.ler_(ss, 'TABELAS_AUXILIARES');
    if (!d.linhas.length) return 'TABELAS_AUXILIARES: nada para copiar.';
    const existentes = t => Db.lerTudo(t).map(r => String(r.NOME).toLowerCase());
    const locais = existentes('LOCAIS'), cels = existentes('CELEBRANTES'), cats = existentes('CATEGORIAS');
    const novosL = [], novosC = [], novosK = [];
    d.linhas.forEach((l, i) => {
      const com = String(l.v[0] || '').trim(), cel = String(l.v[1] || '').trim(), cat = String(l.v[2] || '').trim();
      const foto = String(l.v[4] || '').trim();
      if (com && locais.indexOf(com.toLowerCase()) === -1) { locais.push(com.toLowerCase()); novosL.push({ NOME: com, FOTO_URL: /^https:\/\//.test(foto) ? foto : '', ORDEM: i + 1, ATIVO: true }); }
      if (cel && cels.indexOf(cel.toLowerCase()) === -1) { cels.push(cel.toLowerCase()); novosC.push({ NOME: cel, ORDEM: i + 1, ATIVO: true }); }
      if (cat && cats.indexOf(cat.toLowerCase()) === -1 && this.norm_(cat) !== 'EVENTOGERAL') {
        cats.push(cat.toLowerCase());
        novosK.push({ NOME: cat, MODELO: this.modelo_(cat), COR: '#C4A45F', ORDEM: 50 + i, ATIVO: true });
      }
    });
    Db.inserirVarios('LOCAIS', novosL);
    Db.inserirVarios('CELEBRANTES', novosC);
    Db.inserirVarios('CATEGORIAS', novosK);
    return `Locais: +${novosL.length} | Celebrantes: +${novosC.length} | Categorias: +${novosK.length}`;
  },

  modelo_(texto) {
    const s = this.norm_(texto);
    if (s.indexOf('FERIA') !== -1) return 'FERIAS';
    if (s.indexOf('CELEBRA') !== -1 || s.indexOf('MISSA') !== -1 || s.indexOf('BATI') !== -1 || s.indexOf('CASAMENTO') !== -1) return 'CELEBRACAO';
    return 'EVENTO';
  },

  agenda_(ss) {
    const d = this.ler_(ss, 'AGENDA');
    if (!d.linhas.length) return 'AGENDA: nada para copiar.';
    const c = d.cab;
    const I = {
      id: this.idx_(c, ['ID']), tipoGeral: this.idx_(c, ['TIPO_GERAL']),
      sub: this.idx_(c, ['SUBTIPO', 'TIPO_EVENTO', 'TIPOEVENTO', 'EVENTO']),
      data: this.idx_(c, ['DATA_INICIO', 'DATA']), hora: this.idx_(c, ['HORA_INICIO', 'HORA']),
      dataFim: this.idx_(c, ['DATA_FIM']), horaFim: this.idx_(c, ['HORA_FIM']),
      local: this.idx_(c, ['LOCAL', 'COMUNIDADE', 'CAPELA']), cel: this.idx_(c, ['CELEBRANTE']),
      pal: this.idx_(c, ['PALESTRANTE']), banner: this.idx_(c, ['BANNER_URL', 'BANNER']),
      desc: this.idx_(c, ['DESCRICAO_INTENCOES', 'INTENCOES_OBSERVACOES', 'INTENCOES', 'INFORMACOES', 'OBSERVACOES', 'DESCRICAO']),
      status: this.idx_(c, ['STATUS']), criadoPor: this.idx_(c, ['CRIADO_POR']), criadoEm: this.idx_(c, ['DATA_CRIACAO', 'CRIADO_EM'])
    };
    const val = (l, i) => (i === -1 ? '' : String(l.v[i] === null || l.v[i] === undefined ? '' : l.v[i]).trim());
    const jaExiste = {};
    Db.lerTudo('AGENDA').forEach(r => { jaExiste[r.ID] = true; });
    const categorias = {};
    Db.lerTudo('CATEGORIAS').forEach(k => { categorias[this.norm_(k.NOME)] = k; });

    const novos = [];
    let ignorados = 0, invalidos = 0;
    d.linhas.forEach(l => {
      const idAntigo = val(l, I.id).replace(/[^A-Za-z0-9_-]/g, '');
      if (!idAntigo) return;
      if (jaExiste[idAntigo]) { ignorados++; return; }
      const dataIni = this.data_(I.data === -1 ? '' : l.v[I.data], I.data === -1 ? '' : l.e[I.data]);
      if (!dataIni) { invalidos++; return; }

      const sub = val(l, I.sub);
      let tipo = val(l, I.tipoGeral) || sub || 'Evento';
      let modelo = this.modelo_(tipo);
      if (!val(l, I.tipoGeral)) modelo = this.modelo_(sub);
      let categoria = this.norm_(tipo) === 'EVENTOGERAL' ? 'Evento' : tipo;
      const k = categorias[this.norm_(categoria)];
      if (k) { categoria = k.NOME; modelo = k.MODELO || modelo; }
      else {
        const nova = { NOME: categoria, MODELO: modelo, COR: '#C4A45F', ORDEM: 90, ATIVO: true };
        Db.inserir('CATEGORIAS', nova);
        categorias[this.norm_(categoria)] = nova;
      }

      let responsavel = val(l, I.cel), palestrante = val(l, I.pal);
      if (modelo === 'EVENTO' && !palestrante && responsavel) { palestrante = responsavel; responsavel = ''; }

      const status = val(l, I.status).toUpperCase();
      novos.push({
        ID: idAntigo,
        CATEGORIA: categoria,
        MODELO: modelo,
        TITULO: modelo === 'FERIAS' ? 'Férias' : (sub || categoria),
        DATA_INICIO: dataIni,
        HORA_INICIO: modelo === 'FERIAS' ? '' : this.hora_(I.hora === -1 ? '' : l.v[I.hora], I.hora === -1 ? '' : l.e[I.hora]),
        DATA_FIM: modelo === 'CELEBRACAO' ? '' : this.data_(I.dataFim === -1 ? '' : l.v[I.dataFim], I.dataFim === -1 ? '' : l.e[I.dataFim]),
        HORA_FIM: modelo === 'EVENTO' ? this.hora_(I.horaFim === -1 ? '' : l.v[I.horaFim], I.horaFim === -1 ? '' : l.e[I.horaFim]) : '',
        LOCAL: modelo === 'FERIAS' ? '' : val(l, I.local),
        RESPONSAVEL: responsavel,
        PALESTRANTE: palestrante,
        BANNER_URL: /^https:\/\//.test(val(l, I.banner)) ? val(l, I.banner) : '',
        DESCRICAO: val(l, I.desc),
        STATUS: ['CONFIRMADO', 'A_CONFIRMAR', 'CANCELADO'].indexOf(status) !== -1 ? status : 'CONFIRMADO',
        CRIADO_POR: val(l, I.criadoPor) || 'Migração',
        CRIADO_EM: this.iso_(I.criadoEm === -1 ? '' : l.v[I.criadoEm]),
        ATUALIZADO_POR: 'Migração',
        ATUALIZADO_EM: Datas.agoraIso()
      });
      jaExiste[idAntigo] = true;
    });
    for (let i = 0; i < novos.length; i += 300) Db.inserirVarios('AGENDA', novos.slice(i, i + 300));
    return `Agenda: +${novos.length} eventos | já existiam: ${ignorados} | sem data (ignorados): ${invalidos}`;
  },

  usuarios_(ss) {
    const d = this.ler_(ss, 'USUARIOS');
    if (!d.linhas.length) return 'USUARIOS: nada para copiar.';
    const c = d.cab;
    const I = {
      nome: this.idx_(c, ['NOME']), email: this.idx_(c, ['EMAIL']), hash: this.idx_(c, ['SENHA_HASH']),
      perfil: this.idx_(c, ['PERFIL']), status: this.idx_(c, ['STATUS']), criado: this.idx_(c, ['DATA_CADASTRO'])
    };
    const mapaPerfil = { ADMINISTRADOR: 'ADMINISTRADOR', COLABORADOR: 'COLABORADOR', USUARIO: 'CONSULTA' };
    const existentes = Db.lerTudo('USUARIOS').map(u => String(u.EMAIL).toLowerCase());
    const novos = [];
    d.linhas.forEach(l => {
      const email = String(l.v[I.email] || '').trim().toLowerCase();
      const hash = String(l.v[I.hash] || '').trim().toLowerCase();
      if (!email || existentes.indexOf(email) !== -1 || !/^[0-9a-f]{64}$/.test(hash)) return;
      existentes.push(email);
      const status = String(l.v[I.status] || '').toUpperCase();
      novos.push({
        NOME: String(l.v[I.nome] || email).trim(),
        EMAIL: email,
        SENHA_HASH: 'sha256$' + hash, // convertido para PBKDF2 no primeiro login
        PERFIL: mapaPerfil[String(l.v[I.perfil] || '').toUpperCase()] || 'CONSULTA',
        STATUS: ['ATIVO', 'PENDENTE', 'BLOQUEADO'].indexOf(status) !== -1 ? status : 'PENDENTE',
        TOKEN_VERSAO: 0,
        TROCAR_SENHA: true, // por segurança, todos definem uma senha nova no 1º acesso
        CRIADO_EM: this.iso_(I.criado === -1 ? '' : l.v[I.criado]),
        ATUALIZADO_EM: Datas.agoraIso()
      });
    });
    Db.inserirVarios('USUARIOS', novos);
    return `Usuários: +${novos.length} (as senhas antigas continuam valendo; cada um define uma nova no 1º acesso)`;
  }
};
