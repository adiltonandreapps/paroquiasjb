/**
 * ============================================================================
 * USUÁRIOS E PERFIS DE ACESSO
 * ============================================================================
 */

const Usuarios = {
  STATUS: ['ATIVO', 'PENDENTE', 'BLOQUEADO'],

  dto_(u) {
    return {
      id: u.ID, nome: u.NOME, email: u.EMAIL, perfil: u.PERFIL, status: u.STATUS,
      ultimoAcesso: u.ULTIMO_ACESSO, criadoEm: u.CRIADO_EM, trocarSenha: !!u.TROCAR_SENHA
    };
  },

  listar() {
    return Db.lerTudo('USUARIOS').map(u => this.dto_(u))
      .sort((a, b) => (a.status === 'PENDENTE' ? -1 : 0) - (b.status === 'PENDENTE' ? -1 : 0) || String(a.nome).localeCompare(String(b.nome)));
  },

  perfisValidos_() { return Db.lerTudo('PERFIS').map(p => p.PERFIL); },

  ehAdmin_(perfil) {
    const p = Db.buscar('PERFIS', perfil);
    return !!p && String(p.PERMISSOES).split(',').map(s => s.trim()).some(x => x === '*' || x === 'usuarios.gerenciar' || x === 'usuarios.*');
  },

  /** Impede que o sistema fique sem nenhum administrador ativo. */
  garantirAdmin_(idAlterado, novoPerfil, novoStatus) {
    const ativosAdmin = Db.lerTudo('USUARIOS').filter(u => {
      const perfil = u.ID === idAlterado ? novoPerfil : u.PERFIL;
      const status = u.ID === idAlterado ? novoStatus : u.STATUS;
      return status === 'ATIVO' && this.ehAdmin_(perfil);
    });
    if (!ativosAdmin.length) throw new AppErro('É preciso manter pelo menos um administrador ativo.');
  },

  salvar(d, ctx) {
    const nome = V.texto(d.nome, 'Nome', { obrig: true, min: 3, max: 80 });
    const email = V.email(d.email, true);
    const perfil = V.opcao(d.perfil, 'Perfil', this.perfisValidos_());
    const status = V.opcao(d.status, 'Situação', this.STATUS, 'ATIVO');
    const dup = Db.lerTudo('USUARIOS').find(u => String(u.EMAIL).toLowerCase() === email && u.ID !== d.id);
    if (dup) throw new AppErro('Já existe um usuário com esse e-mail.');
    const agora = Datas.agoraIso();
    let senhaTemp = null;

    if (d.id) {
      const id = V.id(d.id);
      const u = Db.buscar('USUARIOS', id);
      if (!u) throw new AppErro('Usuário não encontrado.');
      this.garantirAdmin_(id, perfil, status);
      const mud = { NOME: nome, EMAIL: email, PERFIL: perfil, STATUS: status, ATUALIZADO_EM: agora };
      if (status !== 'ATIVO' || perfil !== u.PERFIL || email !== u.EMAIL) mud.TOKEN_VERSAO = (Number(u.TOKEN_VERSAO) || 0) + 1;
      if (d.novaSenha) {
        mud.SENHA_HASH = Seg.gerarHash(Seg.validarForcaSenha(d.novaSenha));
        mud.TROCAR_SENHA = true;
        mud.TOKEN_VERSAO = (Number(u.TOKEN_VERSAO) || 0) + 1;
      }
      Db.atualizar('USUARIOS', id, mud);
      Log.registrar(ctx.usuario, 'USUARIO_EDITAR', email + ' (' + perfil + ', ' + status + ')');
      return { mensagem: 'Usuário atualizado!' };
    }

    let senha = d.novaSenha ? Seg.validarForcaSenha(d.novaSenha) : null;
    if (!senha) { senha = Seg.senhaTemporaria(); senhaTemp = senha; }
    Db.inserir('USUARIOS', {
      NOME: nome, EMAIL: email, SENHA_HASH: Seg.gerarHash(senha), PERFIL: perfil, STATUS: status,
      TOKEN_VERSAO: 0, TROCAR_SENHA: true, CRIADO_EM: agora, ATUALIZADO_EM: agora
    });
    Log.registrar(ctx.usuario, 'USUARIO_CRIAR', email + ' (' + perfil + ')');
    return { mensagem: 'Usuário criado!', senhaTemporaria: senhaTemp };
  },

  alterarStatus(d, ctx) {
    const id = V.id(d.id);
    const u = Db.buscar('USUARIOS', id);
    if (!u) throw new AppErro('Usuário não encontrado.');
    const status = V.opcao(d.status, 'Situação', this.STATUS);
    const perfil = d.perfil ? V.opcao(d.perfil, 'Perfil', this.perfisValidos_()) : u.PERFIL;
    this.garantirAdmin_(id, perfil, status);
    Db.atualizar('USUARIOS', id, {
      STATUS: status, PERFIL: perfil, TOKEN_VERSAO: (Number(u.TOKEN_VERSAO) || 0) + 1, ATUALIZADO_EM: Datas.agoraIso()
    });
    Log.registrar(ctx.usuario, 'USUARIO_STATUS', u.EMAIL + ' → ' + status + ' / ' + perfil);
    return { mensagem: status === 'ATIVO' ? 'Acesso liberado!' : 'Acesso ' + status.toLowerCase() + '.' };
  },

  resetarSenha(d, ctx) {
    const id = V.id(d.id);
    const u = Db.buscar('USUARIOS', id);
    if (!u) throw new AppErro('Usuário não encontrado.');
    const senha = Seg.senhaTemporaria();
    Db.atualizar('USUARIOS', id, {
      SENHA_HASH: Seg.gerarHash(senha), TROCAR_SENHA: true, TOKEN_VERSAO: (Number(u.TOKEN_VERSAO) || 0) + 1, ATUALIZADO_EM: Datas.agoraIso()
    });
    Log.registrar(ctx.usuario, 'USUARIO_RESET_SENHA', u.EMAIL);
    return { senhaTemporaria: senha, mensagem: 'Senha temporária gerada.' };
  },

  excluir(d, ctx) {
    const id = V.id(d.id);
    if (id === ctx.usuario.id) throw new AppErro('Você não pode excluir a sua própria conta.');
    const u = Db.buscar('USUARIOS', id);
    if (!u) throw new AppErro('Usuário não encontrado.');
    this.garantirAdmin_(id, u.PERFIL, 'EXCLUIDO');
    Db.excluir('USUARIOS', id);
    Log.registrar(ctx.usuario, 'USUARIO_EXCLUIR', u.EMAIL);
    return { mensagem: 'Usuário excluído.' };
  },

  // ----------------------------------------------------------------- perfis

  listarPerfis() {
    const uso = {};
    Db.lerTudo('USUARIOS').forEach(u => { uso[u.PERFIL] = (uso[u.PERFIL] || 0) + 1; });
    return {
      perfis: Db.lerTudo('PERFIS').map(p => ({
        perfil: p.PERFIL, descricao: p.DESCRICAO,
        permissoes: String(p.PERMISSOES || '').split(',').map(s => s.trim()).filter(Boolean),
        usuarios: uso[p.PERFIL] || 0
      })),
      catalogo: Object.keys(PERMISSOES).map(k => ({ chave: k, modulo: PERMISSOES[k].modulo, nome: PERMISSOES[k].nome }))
    };
  },

  salvarPerfil(d, ctx) {
    const perfil = V.texto(d.perfil, 'Nome do perfil', { obrig: true, max: 30 }).toUpperCase().replace(/[^A-Z0-9_]/g, '_');
    const descricao = V.texto(d.descricao, 'Descrição', { max: 120 });
    let perms = Array.isArray(d.permissoes) ? d.permissoes : [];
    const validas = Object.keys(PERMISSOES);
    perms = perms.filter(p => p === '*' || validas.indexOf(p) !== -1 || /^[a-z]+\.\*$/.test(p));
    if (perfil === 'ADMINISTRADOR') perms = ['*']; // administrador sempre tem tudo
    const existe = Db.buscar('PERFIS', perfil);
    if (existe && !d.editando) throw new AppErro('Já existe um perfil com esse nome.');
    if (existe) Db.atualizar('PERFIS', perfil, { DESCRICAO: descricao, PERMISSOES: perms.join(',') });
    else Db.inserir('PERFIS', { PERFIL: perfil, DESCRICAO: descricao, PERMISSOES: perms.join(',') });
    // Garante admin: se tirou "usuarios.gerenciar" do único perfil administrativo
    const algumAdmin = Db.lerTudo('USUARIOS').some(u => u.STATUS === 'ATIVO' && this.ehAdmin_(u.PERFIL));
    if (!algumAdmin) {
      Db.atualizar('PERFIS', perfil, { PERMISSOES: String(existe ? existe.PERMISSOES : '') });
      throw new AppErro('Essa mudança deixaria o sistema sem administrador. Alteração desfeita.');
    }
    Log.registrar(ctx.usuario, 'PERFIL_SALVAR', perfil + ': ' + perms.join(','));
    return this.listarPerfis();
  },

  excluirPerfil(d, ctx) {
    const perfil = String(d.perfil || '');
    if (perfil === 'ADMINISTRADOR') throw new AppErro('O perfil ADMINISTRADOR não pode ser excluído.');
    if (Db.lerTudo('USUARIOS').some(u => u.PERFIL === perfil)) throw new AppErro('Há usuários com esse perfil. Troque o perfil deles antes de excluir.');
    Db.excluir('PERFIS', perfil);
    Log.registrar(ctx.usuario, 'PERFIL_EXCLUIR', perfil);
    return this.listarPerfis();
  }
};
