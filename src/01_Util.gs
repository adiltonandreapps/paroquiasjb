/**
 * ============================================================================
 * UTILITÁRIOS — erros, propriedades, cache, validação, datas e log
 * ============================================================================
 */

/** Erro "esperado": a mensagem é mostrada ao usuário. */
class AppErro extends Error {
  constructor(mensagem, codigo) {
    super(mensagem);
    this.name = 'AppErro';
    this.codigo = codigo || 'VALIDACAO';
  }
}

/** Propriedades do script (segredos e IDs internos — nunca vão para a planilha). */
const Props = {
  _p: null,
  _s() { return this._p || (this._p = PropertiesService.getScriptProperties()); },
  get(chave, padrao) {
    const v = this._s().getProperty(chave);
    return v === null || v === undefined ? (padrao === undefined ? null : padrao) : v;
  },
  set(chave, valor) { this._s().setProperty(chave, String(valor)); },
  setVarios(obj) {
    const limpo = {};
    Object.keys(obj).forEach(k => { limpo[k] = String(obj[k]); });
    this._s().setProperties(limpo, false);
  },
  del(chave) { this._s().deleteProperty(chave); }
};

/**
 * Cache em partes (o CacheService aceita no máximo 100 KB por chave).
 */
const Cache_ = {
  PARTE: 45000,
  _c() { return CacheService.getScriptCache(); },
  get(chave) {
    try {
      const c = this._c();
      const n = Number(c.get(chave + ':n'));
      if (!n) return null;
      const chaves = [];
      for (let i = 0; i < n; i++) chaves.push(chave + ':' + i);
      const partes = c.getAll(chaves);
      let s = '';
      for (let i = 0; i < chaves.length; i++) {
        if (partes[chaves[i]] == null) return null;
        s += partes[chaves[i]];
      }
      return JSON.parse(s);
    } catch (e) {
      return null;
    }
  },
  put(chave, obj, segundos) {
    try {
      const s = JSON.stringify(obj);
      const n = Math.max(1, Math.ceil(s.length / this.PARTE));
      if (n > 60) return; // grande demais para cache: lê direto da planilha
      const m = {};
      for (let i = 0; i < n; i++) m[chave + ':' + i] = s.substr(i * this.PARTE, this.PARTE);
      m[chave + ':n'] = String(n);
      this._c().putAll(m, segundos || 21600);
    } catch (e) {
      console.warn('Cache.put falhou: ' + e.message);
    }
  },
  del(chave) { try { this._c().remove(chave + ':n'); } catch (e) { /* sem efeito */ } }
};

/** Validação e limpeza de entradas vindas do navegador. */
const V = {
  texto(v, rotulo, opc) {
    opc = opc || {};
    let s = v === null || v === undefined ? '' : String(v);
    s = s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
    if (!opc.multilinha) s = s.replace(/\s+/g, ' ');
    const max = opc.max || 200;
    if (s.length > max) throw new AppErro(`${rotulo}: máximo de ${max} caracteres.`);
    if (opc.obrig && !s) throw new AppErro(`${rotulo} é obrigatório.`);
    if (opc.min && s && s.length < opc.min) throw new AppErro(`${rotulo}: mínimo de ${opc.min} caracteres.`);
    return s;
  },
  email(v, obrig) {
    const s = V.texto(v, 'E-mail', { max: 120, obrig: obrig }).toLowerCase();
    if (s && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s)) throw new AppErro('E-mail inválido.');
    return s;
  },
  data(v, rotulo, obrig) {
    const s = V.texto(v, rotulo, { max: 10, obrig: obrig });
    if (!s) return '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new AppErro(`${rotulo}: data inválida.`);
    const p = s.split('-').map(Number);
    const d = new Date(p[0], p[1] - 1, p[2]);
    if (d.getFullYear() !== p[0] || d.getMonth() !== p[1] - 1 || d.getDate() !== p[2]) throw new AppErro(`${rotulo}: data inválida.`);
    return s;
  },
  hora(v, rotulo, obrig) {
    const s = V.texto(v, rotulo, { max: 5, obrig: obrig });
    if (!s) return '';
    const m = s.match(/^(\d{1,2}):(\d{2})$/);
    if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) throw new AppErro(`${rotulo}: horário inválido.`);
    return String(m[1]).padStart(2, '0') + ':' + m[2];
  },
  url(v, rotulo) {
    const s = V.texto(v, rotulo, { max: 500 });
    if (s && !/^https:\/\/[^\s"'<>]+$/i.test(s)) throw new AppErro(`${rotulo}: informe um link começando com https://`);
    return s;
  },
  /** Link https ou imagem pequena enviada pelo app (data:image/...;base64). */
  imagem(v, rotulo, maxChars) {
    const s = String(v || '').trim();
    if (!s) return '';
    if (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s)) {
      if (s.length > (maxChars || 45000)) throw new AppErro(`${rotulo}: imagem grande demais.`);
      return s;
    }
    return V.url(s, rotulo);
  },
  opcao(v, rotulo, lista, padrao) {
    const s = String(v === undefined || v === null || v === '' ? (padrao || '') : v).trim();
    if (lista.indexOf(s) === -1) throw new AppErro(`${rotulo}: opção inválida.`);
    return s;
  },
  bool(v) { return v === true || v === 'true' || v === 'TRUE' || v === 1 || v === '1' || v === 'SIM'; },
  inteiro(v, rotulo, min, max, obrig) {
    if (v === '' || v === null || v === undefined) {
      if (obrig) throw new AppErro(`${rotulo} é obrigatório.`);
      return '';
    }
    const n = Number(v);
    if (!Number.isInteger(n) || n < min || n > max) throw new AppErro(`${rotulo}: valor inválido.`);
    return n;
  },
  telefone(v) {
    let d = String(v || '').replace(/\D/g, '');
    if (!d) return '';
    if (d.length === 10 || d.length === 11) d = '55' + d;
    if (d.length < 12 || d.length > 13) throw new AppErro('WhatsApp inválido. Use DDD + número, ex.: (69) 99999-9999.');
    return d;
  },
  id(v) {
    const s = String(v || '').trim();
    if (!/^[A-Za-z0-9_-]{1,60}$/.test(s)) throw new AppErro('Identificador inválido.');
    return s;
  }
};

/** Datas sempre no fuso da paróquia. */
const Datas = {
  hojeIso() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); },
  agoraIso() { return new Date().toISOString(); },
  formatar(d, padrao) { return Utilities.formatDate(d, TZ, padrao); },
  MESES: ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'],
  extenso(iso) {
    const p = String(iso).split('-').map(Number);
    return p[2] + ' de ' + Datas.MESES[p[1] - 1];
  },
  ehBissexto(a) { return (a % 4 === 0 && a % 100 !== 0) || a % 400 === 0; },
  somarDias(iso, n) {
    const p = iso.split('-').map(Number);
    const d = new Date(Date.UTC(p[0], p[1] - 1, p[2] + n));
    return d.toISOString().slice(0, 10);
  }
};

/** Registro de atividades (auditoria). */
const Log = {
  registrar(usuario, acao, detalhe) {
    try {
      Db.inserir('LOG', {
        DATA: Datas.agoraIso(),
        USUARIO: usuario ? (usuario.nome + ' <' + usuario.email + '>') : 'sistema',
        ACAO: acao,
        DETALHE: String(detalhe || '').slice(0, 500)
      });
    } catch (e) {
      console.warn('Falha ao registrar log: ' + e.message);
    }
  }
};

/** Verdadeiro para objetos Date (inclusive vindos de outro contexto). */
function ehData_(v) { return Object.prototype.toString.call(v) === '[object Date]' && !isNaN(v.getTime()); }

function novoId_() { return Utilities.getUuid().replace(/-/g, '').slice(0, 20); }

/** Serializa JSON com segurança para embutir dentro de <script>. */
function jsonSeguro_(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}
