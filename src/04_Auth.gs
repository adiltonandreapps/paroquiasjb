/**
 * ============================================================================
 * AUTENTICAÇÃO — login, sessão, solicitação de acesso e conta do usuário
 * ============================================================================
 */

const Auth = {

  MSG_LOGIN_INVALIDO: 'E-mail ou senha incorretos.',

  perfisMapa_() {
    const m = {};
    Db.lerTudo('PERFIS').forEach(p => {
      m[p.PERFIL] = String(p.PERMISSOES || '').split(',').map(s => s.trim()).filter(Boolean);
    });
    return m;
  },

  /** Objeto de usuário que circula no servidor (sem hash de senha). */
  montarUsuario_(u) {
    const perms = this.perfisMapa_()[u.PERFIL] || [];
    return {
      id: u.ID,
      nome: u.NOME,
      email: u.EMAIL,
      perfil: u.PERFIL,
      trocarSenha: !!u.TROCAR_SENHA,
      permissoes: Seg.expandir(perms),
      _perms: perms
    };
  },

  publico_(usr) {
    return { id: usr.id, nome: usr.nome, email: usr.email, perfil: usr.perfil, trocarSenha: usr.trocarSenha, permissoes: usr.permissoes };
  },

  porEmail_(email) {
    const e = String(email || '').trim().toLowerCase();
    return Db.lerTudo('USUARIOS').find(u => String(u.EMAIL).toLowerCase() === e) || null;
  },

  login(d) {
    const email = V.email(d.email, true);
    const senha = String(d.senha || '');
    if (!senha) throw new AppErro('Informe a senha.');
    Seg.verificarBloqueio(email);

    const u = this.porEmail_(email);
    // Executa o hash mesmo sem usuário para não revelar (pelo tempo) quais e-mails existem.
    const conf = Seg.conferirSenha(senha, u ? u.SENHA_HASH : 'pbkdf2$' + SEG.PBKDF2_ITER + '$x$y');
    if (!u || !conf.ok) {
      Seg.registrarFalha(email);
      throw new AppErro(this.MSG_LOGIN_INVALIDO, 'LOGIN');
    }
    if (u.STATUS === 'PENDENTE') throw new AppErro('Seu cadastro ainda aguarda aprovação de um administrador.', 'LOGIN');
    if (u.STATUS !== 'ATIVO') throw new AppErro('Seu acesso está bloqueado. Fale com a secretaria paroquial.', 'LOGIN');

    Seg.limparFalhas(email);
    const mud = { ULTIMO_ACESSO: Datas.agoraIso() };
    if (conf.precisaAtualizar) mud.SENHA_HASH = Seg.gerarHash(senha);
    Db.atualizar('USUARIOS', u.ID, mud);

    const usr = this.montarUsuario_(u);
    Log.registrar(usr, 'LOGIN', '');
    return { token: Seg.gerarToken(u, !!d.lembrar), usuario: this.publico_(usr) };
  },

  /** Valida o token e devolve o usuário atual (ou lança erro de sessão). */
  sessao(token) {
    const t = Seg.lerToken(token);
    if (!t) throw new AppErro('Sua sessão expirou. Entre novamente.', 'SESSAO');
    const u = Db.buscar('USUARIOS', t.u);
    if (!u || u.STATUS !== 'ATIVO' || (Number(u.TOKEN_VERSAO) || 0) !== Number(t.v)) {
      throw new AppErro('Sua sessão expirou. Entre novamente.', 'SESSAO');
    }
    const usr = this.montarUsuario_(u);
    usr._lembrar = !!t.l;
    usr._token = t;
    return usr;
  },

  solicitarAcesso(d) {
    if (!V.bool(Config.valor('PERMITIR_SOLICITACAO', 'TRUE'))) {
      throw new AppErro('Os pedidos de acesso estão desativados. Fale com a secretaria.');
    }
    const nome = V.texto(d.nome, 'Nome', { obrig: true, min: 3, max: 80 });
    const email = V.email(d.email, true);
    const senha = Seg.validarForcaSenha(d.senha);
    // Limita pedidos repetidos do mesmo e-mail
    Seg.verificarBloqueio('pedido:' + email);
    Seg.registrarFalha('pedido:' + email);
    if (this.porEmail_(email)) {
      // Mesma resposta para não revelar se o e-mail já existe.
      return { mensagem: 'Pedido recebido! Aguarde a aprovação do administrador.' };
    }
    Db.inserir('USUARIOS', {
      NOME: nome, EMAIL: email, SENHA_HASH: Seg.gerarHash(senha), PERFIL: 'CONSULTA',
      STATUS: 'PENDENTE', TOKEN_VERSAO: 0, TROCAR_SENHA: false, CRIADO_EM: Datas.agoraIso(), ATUALIZADO_EM: Datas.agoraIso()
    });
    Log.registrar(null, 'PEDIDO_ACESSO', email);
    return { mensagem: 'Pedido recebido! Aguarde a aprovação do administrador.' };
  },

  trocarSenha(d, ctx) {
    const u = Db.buscar('USUARIOS', ctx.usuario.id);
    if (!Seg.conferirSenha(String(d.atual || ''), u.SENHA_HASH).ok) throw new AppErro('A senha atual está incorreta.');
    const nova = Seg.validarForcaSenha(d.nova);
    if (nova === d.atual) throw new AppErro('A nova senha deve ser diferente da atual.');
    const versao = (Number(u.TOKEN_VERSAO) || 0) + 1; // desconecta os outros aparelhos
    const atualizado = Db.atualizar('USUARIOS', u.ID, {
      SENHA_HASH: Seg.gerarHash(nova), TOKEN_VERSAO: versao, TROCAR_SENHA: false, ATUALIZADO_EM: Datas.agoraIso()
    });
    Log.registrar(ctx.usuario, 'TROCAR_SENHA', '');
    const usr = this.montarUsuario_(atualizado);
    return { token: Seg.gerarToken(atualizado, ctx.usuario._lembrar), usuario: this.publico_(usr) };
  },

  sairDeTodos(d, ctx) {
    const u = Db.buscar('USUARIOS', ctx.usuario.id);
    Db.atualizar('USUARIOS', u.ID, { TOKEN_VERSAO: (Number(u.TOKEN_VERSAO) || 0) + 1 });
    Log.registrar(ctx.usuario, 'SAIR_TODOS', '');
    return { ok: true };
  }
};
