/**
 * ============================================================================
 * SEGURANÇA — senhas (PBKDF2), tokens assinados (HMAC), limite de tentativas
 * ============================================================================
 *
 * Senhas: PBKDF2-HMAC-SHA256 com sal aleatório por usuário.
 *   Formato gravado: pbkdf2$<iterações>$<sal>$<hash base64>
 *   Hashes antigos (SHA-256 sem sal, vindos da migração) usam: sha256$<hex>
 *   e são convertidos automaticamente para PBKDF2 no próximo login.
 *
 * Tokens de sessão: <payload base64url>.<assinatura HMAC-SHA256 base64url>
 *   O payload só tem o ID do usuário, a versão do token e a validade.
 *   O perfil/permissões são SEMPRE lidos da planilha a cada requisição,
 *   então bloquear um usuário ou mudar o perfil vale na hora.
 */

const Seg = {

  // ---------------------------------------------------------------- senhas

  pbkdf2_(senha, sal, iter) {
    const P = Utilities.newBlob(String(senha)).getBytes();
    const S = Utilities.newBlob(String(sal)).getBytes().concat([0, 0, 0, 1]);
    let u = Utilities.computeHmacSha256Signature(S, P);
    const t = u.slice();
    for (let i = 1; i < iter; i++) {
      u = Utilities.computeHmacSha256Signature(u, P);
      for (let j = 0; j < t.length; j++) t[j] = t[j] ^ u[j];
    }
    return Utilities.base64Encode(t);
  },

  gerarHash(senha) {
    const sal = Utilities.getUuid().replace(/-/g, '');
    const iter = SEG.PBKDF2_ITER;
    return ['pbkdf2', iter, sal, this.pbkdf2_(senha, sal, iter)].join('$');
  },

  sha256Hex_(s) {
    return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(s), Utilities.Charset.UTF_8)
      .map(b => ((b + 256) % 256).toString(16).padStart(2, '0')).join('');
  },

  /** @return {{ok:boolean, precisaAtualizar:boolean}} */
  conferirSenha(senha, hashGravado) {
    const h = String(hashGravado || '');
    const partes = h.split('$');
    if (partes[0] === 'pbkdf2' && partes.length === 4) {
      const calc = this.pbkdf2_(senha, partes[2], Number(partes[1]));
      return { ok: this.iguais_(calc, partes[3]), precisaAtualizar: Number(partes[1]) < SEG.PBKDF2_ITER };
    }
    if (partes[0] === 'sha256' && partes.length === 2) {
      return { ok: this.iguais_(this.sha256Hex_(senha), partes[1]), precisaAtualizar: true };
    }
    return { ok: false, precisaAtualizar: false };
  },

  /** Comparação em tempo constante. */
  iguais_(a, b) {
    a = String(a); b = String(b);
    let dif = a.length ^ b.length;
    const n = Math.max(a.length, b.length);
    for (let i = 0; i < n; i++) dif |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
    return dif === 0;
  },

  validarForcaSenha(senha) {
    const s = String(senha || '');
    if (s.length < SEG.SENHA_MIN) throw new AppErro(`A senha deve ter pelo menos ${SEG.SENHA_MIN} caracteres.`);
    if (s.length > 128) throw new AppErro('Senha longa demais.');
    if (!/[A-Za-z]/.test(s) || !/\d/.test(s)) throw new AppErro('A senha deve conter letras e números.');
    return s;
  },

  senhaTemporaria() {
    const base = Utilities.getUuid().replace(/-/g, '');
    return 'Sjb' + base.slice(0, 4).toUpperCase() + base.slice(4, 8) + '#' + (Math.floor(Math.random() * 90) + 10);
  },

  // ---------------------------------------------------------------- tokens

  segredo_() {
    let s = Props.get('TOKEN_SECRET');
    if (!s) {
      s = [Utilities.getUuid(), Utilities.getUuid(), Utilities.getUuid()].join('').replace(/-/g, '');
      Props.set('TOKEN_SECRET', s);
    }
    return s;
  },

  assinar_(texto) {
    return Utilities.base64EncodeWebSafe(Utilities.computeHmacSha256Signature(texto, this.segredo_())).replace(/=+$/, '');
  },

  gerarToken(usuario, lembrar) {
    const validade = Date.now() + (lembrar ? SEG.SESSAO_LEMBRAR_DIAS * 864e5 : SEG.SESSAO_HORAS * 36e5);
    const payload = JSON.stringify({ u: usuario.ID, v: Number(usuario.TOKEN_VERSAO) || 0, e: validade, l: lembrar ? 1 : 0 });
    const p = Utilities.base64EncodeWebSafe(payload, Utilities.Charset.UTF_8).replace(/=+$/, '');
    return p + '.' + this.assinar_(p);
  },

  /** @return {{u:string, v:number, e:number, l:number}|null} */
  lerToken(token) {
    if (!token || typeof token !== 'string' || token.length > 600) return null;
    const partes = token.split('.');
    if (partes.length !== 2) return null;
    if (!this.iguais_(this.assinar_(partes[0]), partes[1])) return null;
    try {
      let b = partes[0];
      while (b.length % 4) b += '=';
      const dados = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(b)).getDataAsString('UTF-8'));
      if (!dados || !dados.u || !dados.e || Date.now() > dados.e) return null;
      return dados;
    } catch (e) {
      return null;
    }
  },

  // ------------------------------------------------- limite de tentativas

  chaveTentativa_(email) { return 'login:' + this.sha256Hex_(String(email).toLowerCase()).slice(0, 24); },

  verificarBloqueio(email) {
    const n = Number(CacheService.getScriptCache().get(this.chaveTentativa_(email)) || 0);
    if (n >= SEG.LOGIN_MAX_TENTATIVAS) {
      throw new AppErro(`Muitas tentativas. Aguarde ${SEG.LOGIN_BLOQUEIO_MIN} minutos e tente novamente.`, 'BLOQUEADO');
    }
  },

  registrarFalha(email) {
    const c = CacheService.getScriptCache();
    const k = this.chaveTentativa_(email);
    const n = Number(c.get(k) || 0) + 1;
    c.put(k, String(n), SEG.LOGIN_BLOQUEIO_MIN * 60);
  },

  limparFalhas(email) { CacheService.getScriptCache().remove(this.chaveTentativa_(email)); },

  // ---------------------------------------------------------- permissões

  /** Verifica se a lista de permissões contém a permissão pedida (aceita * e modulo.*). */
  temPermissao(lista, perm) {
    if (!perm) return true;
    if (!lista || !lista.length) return false;
    if (lista.indexOf('*') !== -1 || lista.indexOf(perm) !== -1) return true;
    const modulo = perm.split('.')[0];
    return lista.indexOf(modulo + '.*') !== -1;
  },

  /** Expande "agenda.*" e "*" para a lista concreta (usado pelo front-end). */
  expandir(lista) {
    const todas = Object.keys(PERMISSOES);
    return todas.filter(p => this.temPermissao(lista, p));
  }
};
