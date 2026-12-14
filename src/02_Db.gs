/**
 * ============================================================================
 * DB — camada de acesso à planilha (repositório)
 * ----------------------------------------------------------------------------
 * - Colunas localizadas pelo NOME do cabeçalho (a ordem na planilha pode mudar).
 * - Escritas protegidas por LockService (evita conflito entre usuários).
 * - Tabelas pequenas ficam em cache; toda escrita invalida o cache.
 * - Proteção contra "injeção de fórmula" em campos de texto.
 * ============================================================================
 */

const Db = {
  _ss: null,
  _abas: {},

  planilha() {
    if (this._ss) return this._ss;
    const id = Props.get('DB_ID');
    if (!id) throw new AppErro('O sistema ainda não foi instalado. Execute a função instalar() no editor do Apps Script.', 'CONFIG');
    this._ss = SpreadsheetApp.openById(id);
    return this._ss;
  },

  def(t) {
    const d = TABELAS[t];
    if (!d) throw new Error('Tabela desconhecida: ' + t);
    return d;
  },

  chave(t) { return this.def(t).chave || 'ID'; },

  aba(t) {
    if (this._abas[t]) return this._abas[t];
    const d = this.def(t);
    let sh = this.planilha().getSheetByName(d.aba);
    if (!sh) sh = this.criarAba(t);
    this._abas[t] = sh;
    return sh;
  },

  /** Cria a aba com cabeçalho, formatação e colunas de data/hora em texto puro. */
  criarAba(t) {
    const d = this.def(t);
    const ss = this.planilha();
    const sh = ss.insertSheet(d.aba);
    const nomes = d.colunas.map(c => c[0]);
    sh.getRange(1, 1, 1, nomes.length).setValues([nomes])
      .setFontWeight('bold').setBackground('#381F00').setFontColor('#F3F0E8');
    sh.setFrozenRows(1);
    d.colunas.forEach((c, i) => {
      if (c[1] === 'data' || c[1] === 'hora') {
        sh.getRange(2, i + 1, sh.getMaxRows() - 1, 1).setNumberFormat('@');
      }
    });
    return sh;
  },

  /** Garante que todas as colunas da definição existam (acrescenta as que faltarem). */
  garantirColunas(t) {
    const sh = this.aba(t);
    const d = this.def(t);
    const atuais = this.cabecalho(t);
    const faltando = d.colunas.map(c => c[0]).filter(n => atuais.indexOf(n) === -1);
    if (faltando.length) {
      sh.getRange(1, atuais.length + 1, 1, faltando.length).setValues([faltando])
        .setFontWeight('bold').setBackground('#381F00').setFontColor('#F3F0E8');
      delete this._cab[t];
    }
  },

  _cab: {},
  cabecalho(t) {
    if (this._cab[t]) return this._cab[t];
    const sh = this.aba(t);
    const ult = Math.max(sh.getLastColumn(), 1);
    const h = sh.getRange(1, 1, 1, ult).getValues()[0].map(v => String(v).trim());
    this._cab[t] = h;
    return h;
  },

  tipos(t) {
    const m = {};
    this.def(t).colunas.forEach(c => { m[c[0]] = c[1]; });
    return m;
  },

  /** Converte o valor bruto da célula para o tipo da coluna. */
  lerValor_(v, tipo, exibicao) {
    if (tipo === 'bool') return v === true || String(v).toUpperCase() === 'TRUE' || String(v).toUpperCase() === 'SIM';
    if (tipo === 'num') return v === '' || v === null ? '' : Number(v);
    if (tipo === 'data') {
      if (ehData_(v)) return Datas.formatar(v, 'yyyy-MM-dd');
      const s = String(v || '').trim();
      const br = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
      if (br) return br[3] + '-' + br[2].padStart(2, '0') + '-' + br[1].padStart(2, '0');
      return s.slice(0, 10);
    }
    if (tipo === 'hora') {
      const s = String(exibicao !== undefined ? exibicao : v || '').trim();
      const m = s.match(/(\d{1,2}):(\d{2})/);
      return m ? m[1].padStart(2, '0') + ':' + m[2] : '';
    }
    if (tipo === 'dataHora') return ehData_(v) ? v.toISOString() : String(v || '');
    return v === null || v === undefined ? '' : String(v);
  },

  /** Prepara o valor para gravação. */
  gravarValor_(v, tipo) {
    if (tipo === 'bool') return V.bool(v);
    if (tipo === 'num') return v === '' || v === null || v === undefined ? '' : Number(v);
    let s = v === null || v === undefined ? '' : String(v);
    // Impede que um texto começando com = + - @ vire fórmula na planilha.
    if (tipo === 'texto' && /^[=+\-@]/.test(s)) s = "'" + s;
    return s;
  },

  /** Lê a tabela inteira como lista de objetos { COLUNA: valor, _linha: n }. */
  lerTudo(t) {
    const d = this.def(t);
    const ck = 'tbl:' + t;
    if (d.cache) {
      const c = Cache_.get(ck);
      if (c) return c;
    }
    const sh = this.aba(t);
    const ultLinha = sh.getLastRow();
    const cab = this.cabecalho(t);
    if (ultLinha < 2) return [];
    const rng = sh.getRange(2, 1, ultLinha - 1, cab.length);
    const vals = rng.getValues();
    const tipos = this.tipos(t);
    const temHora = cab.some(n => tipos[n] === 'hora');
    const exib = temHora ? rng.getDisplayValues() : null;
    const chave = this.chave(t);
    const idxChave = cab.indexOf(chave);
    const lista = [];
    for (let i = 0; i < vals.length; i++) {
      if (idxChave !== -1 && (vals[i][idxChave] === '' || vals[i][idxChave] === null)) continue;
      const o = { _linha: i + 2 };
      for (let c = 0; c < cab.length; c++) {
        const nome = cab[c];
        if (!nome) continue;
        o[nome] = this.lerValor_(vals[i][c], tipos[nome] || 'texto', exib ? exib[i][c] : undefined);
      }
      lista.push(o);
    }
    if (d.cache) Cache_.put(ck, lista);
    return lista;
  },

  buscar(t, id) {
    const k = this.chave(t);
    return this.lerTudo(t).find(r => String(r[k]) === String(id)) || null;
  },

  invalidar(t) { Cache_.del('tbl:' + t); },

  /** Executa fn com trava global (máx. 20 s de espera). */
  _nivelTrava: 0,
  comTrava(fn) {
    if (this._nivelTrava > 0) return fn(); // já estamos dentro da trava (reentrante)
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(20000)) throw new AppErro('O sistema está ocupado. Tente novamente em alguns segundos.', 'OCUPADO');
    this._nivelTrava++;
    try {
      return fn();
    } finally {
      this._nivelTrava--;
      SpreadsheetApp.flush();
      lock.releaseLock();
    }
  },

  montarLinha_(t, obj) {
    const cab = this.cabecalho(t);
    const tipos = this.tipos(t);
    return cab.map(n => this.gravarValor_(obj[n], tipos[n] || 'texto'));
  },

  formatosLinha_(t) {
    const cab = this.cabecalho(t);
    const tipos = this.tipos(t);
    return cab.map(n => (tipos[n] === 'data' || tipos[n] === 'hora') ? '@' : 'General');
  },

  inserir(t, obj) {
    return this.inserirVarios(t, [obj])[0];
  },

  inserirVarios(t, lista) {
    if (!lista.length) return [];
    return this.comTrava(() => {
      const sh = this.aba(t);
      const k = this.chave(t);
      lista.forEach(o => { if (k === 'ID' && !o.ID) o.ID = novoId_(); });
      const linhas = lista.map(o => this.montarLinha_(t, o));
      const ini = sh.getLastRow() + 1;
      const rng = sh.getRange(ini, 1, linhas.length, linhas[0].length);
      const fmt = this.formatosLinha_(t);
      rng.setNumberFormats(linhas.map(() => fmt));
      rng.setValues(linhas);
      this.invalidar(t);
      return lista;
    });
  },

  /** Localiza a linha atual pelo valor da chave (lendo só a coluna da chave). */
  linhaDe_(t, id) {
    const sh = this.aba(t);
    const cab = this.cabecalho(t);
    const col = cab.indexOf(this.chave(t)) + 1;
    const ult = sh.getLastRow();
    if (ult < 2 || col < 1) return -1;
    const ids = sh.getRange(2, col, ult - 1, 1).getValues();
    for (let i = 0; i < ids.length; i++) if (String(ids[i][0]) === String(id)) return i + 2;
    return -1;
  },

  atualizar(t, id, mudancas) {
    return this.comTrava(() => {
      const linha = this.linhaDe_(t, id);
      if (linha === -1) throw new AppErro('Registro não encontrado. Ele pode ter sido excluído por outra pessoa.', 'NAO_ENCONTRADO');
      const sh = this.aba(t);
      const cab = this.cabecalho(t);
      const rng = sh.getRange(linha, 1, 1, cab.length);
      const atual = rng.getValues()[0];
      const exib = rng.getDisplayValues()[0];
      const tipos = this.tipos(t);
      const obj = {};
      cab.forEach((n, i) => { obj[n] = this.lerValor_(atual[i], tipos[n] || 'texto', exib[i]); });
      Object.keys(mudancas).forEach(n => { if (cab.indexOf(n) !== -1) obj[n] = mudancas[n]; });
      rng.setNumberFormats([this.formatosLinha_(t)]);
      rng.setValues([this.montarLinha_(t, obj)]);
      this.invalidar(t);
      return obj;
    });
  },

  excluir(t, id) {
    return this.comTrava(() => {
      const linha = this.linhaDe_(t, id);
      if (linha === -1) return false;
      this.aba(t).deleteRow(linha);
      this.invalidar(t);
      return true;
    });
  }
};
