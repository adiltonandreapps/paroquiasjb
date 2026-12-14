/**
 * ============================================================================
 * APP PARÓQUIA SÃO JOÃO BATISTA — Configuração central
 * ----------------------------------------------------------------------------
 * Aqui ficam as definições que o resto do sistema usa: tabelas (abas da
 * planilha), permissões, perfis padrão e constantes.
 *
 * Para criar um módulo novo:
 *   1. declare as tabelas dele em TABELAS;
 *   2. declare as permissões em PERMISSOES;
 *   3. registre as rotas em rotas_() (05_Api.gs);
 *   4. crie o arquivo Js_<Modulo>.html no front-end e registre com App.modulo().
 *
 * Desenvolvido por Adilton Andre.
 * ============================================================================
 */

const APP_INFO = {
  NOME: 'App Paróquia SJB',
  VERSAO: '1.0.0',
  AUTOR: 'Adilton Andre',
  PASTA_RAIZ: 'App Paróquia SJB',
  NOME_PLANILHA: 'Banco de Dados - App Paróquia SJB'
};

/** Fuso horário de Presidente Médici - RO. */
const TZ = 'America/Porto_Velho';

/** Segurança */
const SEG = {
  PBKDF2_ITER: 1000,              // iterações do hash de senha (gravado junto ao hash)
  SESSAO_HORAS: 12,               // duração do login normal
  SESSAO_LEMBRAR_DIAS: 30,        // duração com "Lembrar de mim"
  LOGIN_MAX_TENTATIVAS: 5,        // tentativas antes do bloqueio temporário
  LOGIN_BLOQUEIO_MIN: 15,         // minutos de bloqueio
  SENHA_MIN: 8
};

/**
 * Tabelas do banco (cada uma é uma aba da planilha).
 * Tipos de coluna: texto | data (yyyy-MM-dd) | hora (HH:mm) | num | bool | dataHora (ISO)
 * cache: guarda a tabela no CacheService para leituras rápidas.
 */
const TABELAS = {
  USUARIOS: {
    aba: 'USUARIOS', cache: true,
    colunas: [
      ['ID', 'texto'], ['NOME', 'texto'], ['EMAIL', 'texto'], ['SENHA_HASH', 'texto'],
      ['PERFIL', 'texto'], ['STATUS', 'texto'], ['TOKEN_VERSAO', 'num'], ['TROCAR_SENHA', 'bool'],
      ['ULTIMO_ACESSO', 'dataHora'], ['CRIADO_EM', 'dataHora'], ['ATUALIZADO_EM', 'dataHora']
    ]
  },
  PERFIS: {
    aba: 'PERFIS', cache: true, chave: 'PERFIL',
    colunas: [['PERFIL', 'texto'], ['DESCRICAO', 'texto'], ['PERMISSOES', 'texto']]
  },
  CONFIG: {
    aba: 'CONFIG', cache: true, chave: 'CHAVE',
    colunas: [['CHAVE', 'texto'], ['VALOR', 'texto'], ['DESCRICAO', 'texto']]
  },
  AGENDA: {
    aba: 'AGENDA', cache: true,
    colunas: [
      ['ID', 'texto'], ['CATEGORIA', 'texto'], ['MODELO', 'texto'], ['TITULO', 'texto'],
      ['DATA_INICIO', 'data'], ['HORA_INICIO', 'hora'], ['DATA_FIM', 'data'], ['HORA_FIM', 'hora'],
      ['LOCAL', 'texto'], ['RESPONSAVEL', 'texto'], ['PALESTRANTE', 'texto'], ['BANNER_URL', 'texto'],
      ['DESCRICAO', 'texto'], ['STATUS', 'texto'],
      ['CRIADO_POR', 'texto'], ['CRIADO_EM', 'dataHora'], ['ATUALIZADO_POR', 'texto'], ['ATUALIZADO_EM', 'dataHora']
    ]
  },
  LOCAIS: {
    aba: 'LOCAIS', cache: true,
    colunas: [['ID', 'texto'], ['NOME', 'texto'], ['FOTO_URL', 'texto'], ['ORDEM', 'num'], ['ATIVO', 'bool']]
  },
  CELEBRANTES: {
    aba: 'CELEBRANTES', cache: true,
    colunas: [['ID', 'texto'], ['NOME', 'texto'], ['ORDEM', 'num'], ['ATIVO', 'bool']]
  },
  CATEGORIAS: {
    aba: 'CATEGORIAS', cache: true,
    // MODELO define o formulário: CELEBRACAO | EVENTO | FERIAS
    colunas: [['ID', 'texto'], ['NOME', 'texto'], ['MODELO', 'texto'], ['COR', 'texto'], ['ORDEM', 'num'], ['ATIVO', 'bool']]
  },
  DIZIMISTAS: {
    aba: 'DIZIMISTAS', cache: false,
    colunas: [
      ['ID', 'texto'], ['NOME', 'texto'], ['NOME_CARTAO', 'texto'], ['DIA', 'num'], ['MES', 'num'], ['ANO', 'num'],
      ['WHATSAPP', 'texto'], ['COMUNIDADE', 'texto'], ['FOTO_ID', 'texto'], ['FOTO_MINI', 'texto'],
      ['CONSENTE_INSTAGRAM', 'bool'], ['CONSENTE_WHATSAPP', 'bool'], ['ATIVO', 'bool'], ['OBSERVACOES', 'texto'],
      ['CRIADO_POR', 'texto'], ['CRIADO_EM', 'dataHora'], ['ATUALIZADO_POR', 'texto'], ['ATUALIZADO_EM', 'dataHora']
    ]
  },
  ENVIOS: {
    aba: 'ENVIOS', cache: false,
    colunas: [
      ['ID', 'texto'], ['DATA', 'data'], ['DIZIMISTA_ID', 'texto'], ['NOME', 'texto'], ['CANAL', 'texto'],
      ['STATUS', 'texto'], ['DETALHE', 'texto'], ['ARQUIVO_ID', 'texto'], ['ORIGEM', 'texto'], ['CRIADO_EM', 'dataHora']
    ]
  },
  LOG: {
    aba: 'LOG', cache: false,
    colunas: [['ID', 'texto'], ['DATA', 'dataHora'], ['USUARIO', 'texto'], ['ACAO', 'texto'], ['DETALHE', 'texto']]
  }
};

/** Catálogo de permissões (aparece no painel de perfis). */
const PERMISSOES = {
  'agenda.ver':               { modulo: 'Agenda', nome: 'Ver a agenda' },
  'agenda.editar':            { modulo: 'Agenda', nome: 'Cadastrar e editar eventos' },
  'agenda.excluir':           { modulo: 'Agenda', nome: 'Excluir eventos' },
  'agenda.cadastros':         { modulo: 'Agenda', nome: 'Gerenciar locais, celebrantes e categorias' },
  'aniversariantes.ver':      { modulo: 'Aniversariantes', nome: 'Ver aniversariantes' },
  'aniversariantes.editar':   { modulo: 'Aniversariantes', nome: 'Cadastrar e editar dizimistas' },
  'aniversariantes.excluir':  { modulo: 'Aniversariantes', nome: 'Excluir dizimistas' },
  'aniversariantes.enviar':   { modulo: 'Aniversariantes', nome: 'Enviar homenagens manualmente e ver histórico' },
  'usuarios.gerenciar':       { modulo: 'Administração', nome: 'Gerenciar usuários e perfis' },
  'config.gerenciar':         { modulo: 'Administração', nome: 'Configurações da paróquia e integrações' },
  'log.ver':                  { modulo: 'Administração', nome: 'Ver registro de atividades' }
};

/** Perfis criados na instalação (podem ser alterados no painel). */
const PERFIS_PADRAO = [
  ['ADMINISTRADOR', 'Acesso total ao sistema', '*'],
  ['SECRETARIA', 'Secretaria paroquial', 'agenda.*,aniversariantes.*'],
  ['PASTORAL_DIZIMO', 'Pastoral do Dízimo', 'aniversariantes.*,agenda.ver'],
  ['COLABORADOR', 'Cadastra eventos na agenda', 'agenda.ver,agenda.editar'],
  ['CONSULTA', 'Apenas consulta a agenda', 'agenda.ver']
];

const CATEGORIAS_PADRAO = [
  ['Celebração', 'CELEBRACAO', '#C4A45F'],
  ['Evento', 'EVENTO', '#4F6D8F'],
  ['Formação', 'EVENTO', '#6B8E5A'],
  ['Reunião', 'EVENTO', '#8A6F9E'],
  ['Acampamento', 'EVENTO', '#B5673E'],
  ['Férias', 'FERIAS', '#D08C2E']
];

const CONFIG_PADRAO = [
  ['NOME_PAROQUIA', 'Paróquia São João Batista', 'Nome exibido no app e nos cartões'],
  ['CIDADE_UF', 'Presidente Médici - RO', 'Cidade / UF'],
  ['TELEFONE', '', 'Telefone da secretaria'],
  ['EMAIL', '', 'E-mail da secretaria'],
  ['PAROCO', '', 'Nome do pároco (assinatura dos relatórios)'],
  ['LOGO_URL', 'https://drive.google.com/thumbnail?id=1BDLjuvcOc8QzUYjwjQUHlg_2yHEEowOg&sz=w400', 'Logo (link público)'],
  ['INSTAGRAM', '', '@ da paróquia no Instagram'],
  ['PERMITIR_SOLICITACAO', 'TRUE', 'Permitir que pessoas peçam acesso na tela de login']
];
