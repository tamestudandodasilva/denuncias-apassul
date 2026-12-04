'use strict';

const { app, BrowserWindow, ipcMain, dialog, shell, Menu, net } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { Armazenamento, normalizarLogin } = require('./armazenamento.js');
const { importarPlanilha, lerDenunciantes } = require('./importador.js');
const { exportarExcel } = require('./exportador.js');
const Atualizador = require('./atualizador.js');
const Modelo = require('./app/modelo.js');

app.commandLine.appendSwitch('lang', 'pt-BR');

const NOME_APP = 'Protocolo Denúncias';
// Versão do código em uso (pode ser uma atualização baixada; app.getVersion() mostraria a do .zip)
const VERSAO = require('./package.json').version;
const PASTA_ATUALIZACOES = require('./atualizador.js').pastaAtualizacoes(app);
// A pasta dos dados mantém o nome das versões anteriores para não perder nada ao atualizar
const PASTA_DADOS = path.join(app.getPath('documents'), 'Denúncias APASSUL');
const banco = new Armazenamento(PASTA_DADOS);
let janela;
let sessao = null; // { id, login, nome, perfil, trocarSenha }

function criarJanela() {
  janela = new BrowserWindow({
    width: 1400,
    height: 880,
    minWidth: 1000,
    minHeight: 640,
    title: NOME_APP,
    backgroundColor: '#f4f6f5',
    icon: path.join(__dirname, 'app', 'icone.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  });
  Menu.setApplicationMenu(null);
  janela.loadFile(path.join(__dirname, 'app', 'index.html'));
  // Links externos (mapa, redes sociais) abrem no navegador padrão
  janela.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  janela.webContents.on('will-navigate', (e) => e.preventDefault());
  // A janela abriu: se esta é uma versão baixada pela atualização, ela deu certo
  janela.webContents.once('did-finish-load', () => {
    Atualizador.confirmarInicio(__dirname, PASTA_ATUALIZACOES);
    setTimeout(() => Atualizador.limparTemporarios(), 5000);
  });
}

app.whenReady().then(criarJanela);
app.on('window-all-closed', () => app.quit());

// ---------- utilidades ----------

function exigirAberto({ mesmoTrocandoSenha = false } = {}) {
  if (!banco.aberto() || !sessao) throw new Error('A sessão foi encerrada. Entre novamente.');
  if (sessao.trocarSenha && !mesmoTrocandoSenha) throw Object.assign(new Error('Troque a sua senha antes de continuar.'), { codigo: 'TROCAR_SENHA' });
}

function exigirAdmin() {
  exigirAberto();
  if (sessao.perfil !== 'admin') throw Object.assign(new Error('Somente o administrador pode fazer isto.'), { codigo: 'PERMISSAO' });
}

const quem = () => (sessao ? sessao.nome : 'Sistema');

function resposta(fn) {
  return async (_e, ...args) => {
    try {
      return { ok: true, valor: await fn(...args) };
    } catch (err) {
      return { ok: false, erro: err.message, codigo: err.codigo || '' };
    }
  };
}

const ROTULOS = {
  status: 'Situação', protocolo: 'Protocolo', dataRecebimento: 'Data de recebimento',
  formaRecebimento: 'Forma de recebimento', vinculos: 'Vínculos', culturas: 'Culturas',
  parceiros: 'Parceiros fiscalizadores', orgaos: 'Órgãos fiscalizadores', operacao: 'Operação', denunciado: 'Dados do denunciado',
  cultivar: 'Espécie/cultivar', codigoDenunciante: 'Código do denunciante', observacoes: 'Observações', ano: 'Ano',
};

function descreverMudancas(antes, depois) {
  const mudou = [];
  for (const k of Object.keys(ROTULOS)) {
    if (JSON.stringify(antes[k]) !== JSON.stringify(depois[k])) {
      if (k === 'status') mudou.push(`Situação: ${antes.status} → ${depois.status}`);
      else mudou.push(ROTULOS[k]);
    }
  }
  return mudou;
}

// ---------- canais ----------

ipcMain.handle('estado', resposta(() => ({
  existe: banco.existe(),
  formato: banco.formatoArquivo(),
  aberto: banco.aberto() && !!sessao,
  usuario: sessao,
  pasta: PASTA_DADOS,
  versao: VERSAO,
  nomeApp: NOME_APP,
})));

// ---------- usuários e acesso ----------

function validarLogin(login) {
  const l = normalizarLogin(login);
  if (!/^[a-z0-9._-]{3,30}$/.test(l)) throw new Error('O usuário deve ter de 3 a 30 letras ou números, sem espaços (pode usar ponto, hífen e sublinhado).');
  return l;
}
function validarSenha(senha) {
  if (!senha || String(senha).length < 6) throw new Error('A senha precisa ter pelo menos 6 caracteres.');
  return String(senha);
}
function validarNome(nome) {
  const n = String(nome || '').trim().replace(/\s+/g, ' ');
  if (n.length < 2) throw new Error('Informe o nome da pessoa.');
  return n;
}
const novoIdUsuario = () => 'u' + crypto.randomBytes(6).toString('hex');
const publico = (u) => ({ id: u.id, login: u.login, nome: u.nome, perfil: u.perfil, trocarSenha: !!u.trocarSenha });

// Ajustes de dados que cada versão nova precisa (rodam uma vez por banco)
// ---------- Blocos de órgãos/parceiros que a 1.4.15 pôs na ficha (com .acoes) ----------
const LISTAS_BLOCO = [
  { lista: 'orgaos', chave: 'orgao', novo: (n) => Modelo.novoOrgao(n), um: 'órgãos fiscalizadores' },
  { lista: 'parceiros', chave: 'parceiro', novo: (n) => Modelo.novoParceiro(n), um: 'parceiros fiscalizadores' },
];
// Bloco que ninguém preencheu à mão (a situação é preenchida pela ação)
const blocoIntocado = (x, chave) => Object.entries(x).every(([k, v]) => k === chave || k === 'situacao' || k === 'acoes' || !v);

function migrarDados(b) {
  b.migracoes = b.migracoes || {};
  let mudou = false;
  if (!b.migracoes.cpfSeparado) {
    const agora = new Date().toISOString();
    for (const d of b.denuncias || []) {
      if (d.denunciado.cpf === undefined) { d.denunciado.cpf = ''; }
      if (Modelo.moverDocumentos(d.denunciado)) {
        Modelo.anotar(d, 'CPF passou para o campo próprio (estava junto com o CNPJ)', 'Sistema', agora);
      }
    }
    b.migracoes.cpfSeparado = true;
    mudou = true;
  }
  if (!b.migracoes.orgaos) {
    const agora = new Date().toISOString();
    for (const d of b.denuncias || []) {
      if (!d.orgao) continue;
      const antes = Modelo.arrumarOrgaos(d.orgao);
      if (antes !== null) {
        Modelo.anotar(d, `Órgãos padronizados: “${antes}” → “${d.orgao.orgaos || '(nenhum)'}”${d.orgao.operacao ? ` · operação: ${d.orgao.operacao}` : ''}`, 'Sistema', agora);
      }
    }
    b.migracoes.orgaos = true;
    mudou = true;
  }
  if (!b.migracoes.parceirosLista) {
    const agora = new Date().toISOString();
    for (const d of b.denuncias || []) {
      if (Array.isArray(d.parceiros)) continue;
      const antes = d.parceiros || {};
      d.parceiros = Modelo.converterParceiros(antes);
      if (d.parceiros.length) {
        Modelo.anotar(d, `Parceiros separados em blocos: ${d.parceiros.map((x) => x.parceiro || '(sem nome)').join(', ')} (antes: “${antes.status || ''}”)`, 'Sistema', agora);
      }
    }
    b.migracoes.parceirosLista = true;
    mudou = true;
  }
  if (!b.migracoes.orgaosBlocos) {
    const agora = new Date().toISOString();
    for (const d of b.denuncias || []) {
      if (Array.isArray(d.orgaos) || !d.orgao) continue;
      Object.assign(d, Modelo.converterOrgaos(d.orgao));
      delete d.orgao;
      if (d.orgaos.length) {
        Modelo.anotar(d, `Órgãos separados em blocos: ${d.orgaos.map((x) => x.orgao || '(sem nome)').join(', ')}`, 'Sistema', agora);
      }
    }
    b.migracoes.orgaosBlocos = true;
    mudou = true;
  }
  // 1.4.15 punha os órgãos/parceiros das ações na ficha; a 1.4.16 desfez (ver abaixo)
  if (!b.migracoes.blocosDasAcoes) { b.migracoes.blocosDasAcoes = true; mudou = true; }
  // 1.4.16: as seções de órgãos/parceiros saíram da ficha. Apaga os blocos que a 1.4.15
  // criou e ninguém preencheu, e devolve as situações que a ação tinha mudado.
  if (!b.migracoes.blocosDasAcoesRetirados) {
    const agora = new Date().toISOString();
    for (const d of b.denuncias || []) {
      const notas = [];
      for (const t of LISTAS_BLOCO) {
        if (!Array.isArray(d[t.lista])) continue;
        for (const x of d[t.lista].slice()) {
          if (!Array.isArray(x.acoes)) continue;
          if (blocoIntocado(x, t.chave)) { d[t.lista].splice(d[t.lista].indexOf(x), 1); notas.push(`${x[t.chave]} retirado dos ${t.um} (tinha sido posto pela ação)`); } else delete x.acoes;
        }
      }
      // "MAPA: situação (vazia) → FISCALIZADA (pela Ação 002/26)": volta, do mais novo para o mais velho
      for (const h of (d.historico || []).slice().reverse()) {
        const m = String(h.texto || '').match(/^(.+?): situação (.+?) → (.+?) \(pela Ação [^)]*\)$/);
        if (!m) continue;
        const x = [...(Array.isArray(d.orgaos) ? d.orgaos : []), ...(Array.isArray(d.parceiros) ? d.parceiros : [])].find((y) => (y.orgao || y.parceiro) === m[1]);
        if (!x || x.situacao !== m[3]) continue;
        x.situacao = m[2] === '(vazia)' ? '' : m[2];
        notas.push(`${m[1]}: situação volta a ${m[2]} (tinha sido mudada pela ação)`);
      }
      if (notas.length) {
        for (const n of notas) Modelo.anotar(d, n, 'Sistema', agora);
        d.atualizadoEm = agora;
      }
    }
    b.migracoes.blocosDasAcoesRetirados = true;
    mudou = true;
  }
  if (!b.migracoes.andamentoRetirado) {
    const agora = new Date().toISOString();
    for (const d of b.denuncias || []) {
      const movido = Modelo.retirarAndamento(d);
      if (movido) {
        Modelo.anotar(d, `Bloco “Andamento” retirado da ficha; passado para Observações gerais: ${movido}`, 'Sistema', agora);
      }
    }
    b.migracoes.andamentoRetirado = true;
    mudou = true;
  }
  // a versão 1.4.7 (fontes públicas) foi retirada: apaga o que ela guardou
  if (b.configFontes) { delete b.configFontes; mudou = true; }
  for (const d of b.denuncias || []) {
    if (d.fontesPublicas) { delete d.fontesPublicas; mudou = true; }
  }
  if (!b.cadastros) {
    b.cadastros = Modelo.cadastrosPadrao();
    mudou = true;
  }
  if (!Array.isArray(b.acoes)) {
    b.acoes = [];
    mudou = true;
  }
  if (Modelo.completarCadastros(b.cadastros, b.denuncias, b.acoes)) mudou = true;
  if (tirarDenunciasSumidas(b, 'Sistema')) mudou = true;
  Modelo.definirCadastros(b.cadastros);
  return mudou;
}

// Ação que aponta para denúncia que não existe mais (excluída, ou trocada por importação):
// tira das denúncias atendidas, dos casos e das etapas. Devolve quantas ações mudaram.
function tirarDenunciasSumidas(b, usuario, anotarNaAcao = true) {
  const ids = new Set((b.denuncias || []).map((d) => d.id));
  let n = 0;
  for (const a of b.acoes || []) {
    const sumidas = (a.denuncias || []).filter((id) => !ids.has(id));
    const etapasSujas = (a.etapas || []).some((e) => (e.denuncias || []).some((id) => !ids.has(id)));
    if (!sumidas.length && !etapasSujas) continue;
    a.denuncias = (a.denuncias || []).filter((id) => ids.has(id));
    for (const id of Object.keys(a.casos || {})) if (!ids.has(id)) delete a.casos[id];
    for (const e of a.etapas || []) e.denuncias = (e.denuncias || []).filter((id) => ids.has(id));
    if (sumidas.length && anotarNaAcao) Modelo.anotar(a, `${sumidas.length} denúncia(s) que não existem mais saíram da ação`, usuario);
    n++;
  }
  return n;
}

// Banco vazio já com todas as migrações marcadas: elas rodam sobre listas vazias
function bancoNovo() {
  const b = { versao: 2, criadoEm: new Date().toISOString(), denuncias: [], acoes: [], usuarios: [], cadastros: Modelo.cadastrosPadrao() };
  migrarDados(b);
  return b;
}

function iniciarSessao(u) {
  sessao = publico(u);
  falhas.n = 0;
  return sessao;
}

ipcMain.handle('criarBanco', resposta(({ nome, login, senha }) => {
  const l = validarLogin(login);
  const n = validarNome(nome);
  validarSenha(senha);
  const b = bancoNovo();
  const admin = { id: novoIdUsuario(), login: l, nome: n, perfil: 'admin', ativo: true, criadoEm: new Date().toISOString() };
  b.usuarios.push(admin);
  const codigo = banco.criar(l, senha, b);
  return { usuario: iniciarSessao(admin), codigo };
}));

// Primeiro acesso na versão 1.2 com um banco das versões 1.0/1.1 (senha única)
ipcMain.handle('converterBanco', resposta(({ senhaAntiga, nome, login, senha }) => {
  const l = validarLogin(login);
  const n = validarNome(nome);
  validarSenha(senha);
  let admin;
  const codigo = banco.converterV1(senhaAntiga, l, senha, (b) => {
    b.versao = 2;
    admin = { id: novoIdUsuario(), login: l, nome: n, perfil: 'admin', ativo: true, criadoEm: new Date().toISOString() };
    b.usuarios = [admin];
    migrarDados(b);
    return b;
  });
  return { usuario: iniciarSessao(admin), codigo };
}));

const falhas = { n: 0, ate: 0 };
function esperarSeErrouMuito() {
  if (Date.now() < falhas.ate) throw new Error(`Muitas tentativas erradas. Aguarde ${Math.ceil((falhas.ate - Date.now()) / 1000)} segundos.`);
}
function contarFalha(err) {
  if (err.codigo === 'SENHA') {
    falhas.n++;
    if (falhas.n >= 5) { falhas.ate = Date.now() + 30000; falhas.n = 0; }
  }
  throw err;
}

ipcMain.handle('entrar', resposta((login, senha) => {
  esperarSeErrouMuito();
  try {
    banco.entrar(login, senha);
  } catch (err) { contarFalha(err); }
  const u = (banco.banco.usuarios || []).find((x) => x.login === normalizarLogin(login));
  if (!u || !u.ativo) { banco.fechar(); throw Object.assign(new Error('Usuário ou senha incorretos.'), { codigo: 'SENHA' }); }
  const b0 = banco.banco;
  if (!(b0.migracoes || {}).blocosDasAcoesRetirados && (b0.acoes || []).length) banco.backup('antes-retirar-orgaos-das-acoes');
  if (!(b0.cadastros && Array.isArray(b0.cadastros.culturas))) banco.backup('antes-culturas-na-lista');
  if (migrarDados(banco.banco)) banco.gravar();
  return iniciarSessao(u);
}));

// Administrador que esqueceu a senha: código de recuperação + nova senha
ipcMain.handle('recuperarAcesso', resposta(({ codigo, login, senha }) => {
  esperarSeErrouMuito();
  validarSenha(senha);
  try {
    banco.entrarComCodigo(codigo);
  } catch (err) { contarFalha(err); }
  const u = (banco.banco.usuarios || []).find((x) => x.login === normalizarLogin(login) && x.perfil === 'admin' && x.ativo);
  if (!u) {
    banco.fechar();
    throw new Error('Este usuário não é um administrador ativo. Confira o nome de usuário.');
  }
  banco.backup('antes-recuperar-acesso');
  banco.definirSenha(u.login, senha);
  u.trocarSenha = false;
  migrarDados(banco.banco);
  banco.gravar();
  return iniciarSessao(u);
}));

ipcMain.handle('bloquear', resposta(() => {
  banco.fechar();
  sessao = null;
  return true;
}));

ipcMain.handle('trocarSenha', resposta((atual, nova) => {
  exigirAberto({ mesmoTrocandoSenha: true });
  validarSenha(nova);
  if (!banco.confereSenha(sessao.login, atual)) throw new Error('A senha atual está incorreta.');
  if (atual === nova) throw new Error('A nova senha precisa ser diferente da atual.');
  const u = banco.banco.usuarios.find((x) => x.id === sessao.id);
  banco.definirSenha(sessao.login, nova);
  u.trocarSenha = false;
  sessao.trocarSenha = false;
  banco.gravar();
  return publico(u);
}));

ipcMain.handle('listarUsuarios', resposta(() => {
  exigirAdmin();
  return banco.banco.usuarios.map((u) => ({ ...publico(u), ativo: u.ativo, criadoEm: u.criadoEm }));
}));

ipcMain.handle('criarUsuario', resposta(({ nome, login, perfil, senha }) => {
  exigirAdmin();
  const l = validarLogin(login);
  const n = validarNome(nome);
  validarSenha(senha);
  if (!['admin', 'editor'].includes(perfil)) throw new Error('Perfil inválido.');
  if (banco.banco.usuarios.some((u) => u.login === l)) throw new Error(`O usuário “${l}” já existe.`);
  const u = { id: novoIdUsuario(), login: l, nome: n, perfil, ativo: true, trocarSenha: true, criadoEm: new Date().toISOString(), criadoPor: sessao.nome };
  banco.banco.usuarios.push(u);
  banco.definirSenha(l, senha);
  banco.gravar();
  return publico(u);
}));

function adminsAtivos(excetoId) {
  return banco.banco.usuarios.filter((u) => u.perfil === 'admin' && u.ativo && u.id !== excetoId).length;
}

ipcMain.handle('alterarUsuario', resposta((id, { nome, perfil, ativo }) => {
  exigirAdmin();
  const u = banco.banco.usuarios.find((x) => x.id === id);
  if (!u) throw new Error('Usuário não encontrado.');
  if (nome !== undefined) u.nome = validarNome(nome);
  if (perfil !== undefined && perfil !== u.perfil) {
    if (!['admin', 'editor'].includes(perfil)) throw new Error('Perfil inválido.');
    if (u.perfil === 'admin' && !adminsAtivos(u.id)) throw new Error('É preciso ter pelo menos um administrador.');
    u.perfil = perfil;
  }
  if (ativo === false && u.ativo) {
    if (u.id === sessao.id) throw new Error('Você não pode desativar o seu próprio usuário.');
    if (u.perfil === 'admin' && !adminsAtivos(u.id)) throw new Error('É preciso ter pelo menos um administrador.');
    u.ativo = false;
    banco.removerAcesso(u.login);
  }
  if (u.id === sessao.id) Object.assign(sessao, publico(u));
  banco.gravar();
  return publico(u);
}));

// Redefine a senha de alguém (e reativa, se estava desativado). A pessoa troca no próximo acesso.
ipcMain.handle('redefinirSenha', resposta((id, senha) => {
  exigirAdmin();
  validarSenha(senha);
  const u = banco.banco.usuarios.find((x) => x.id === id);
  if (!u) throw new Error('Usuário não encontrado.');
  banco.definirSenha(u.login, senha);
  u.ativo = true;
  u.trocarSenha = u.id !== sessao.id;
  banco.gravar();
  return publico(u);
}));

ipcMain.handle('novoCodigoRecuperacao', resposta(() => {
  exigirAdmin();
  const codigo = banco.novoCodigoRecuperacao();
  banco.gravar();
  return codigo;
}));

ipcMain.handle('listar', resposta(() => {
  exigirAberto();
  return banco.banco.denuncias;
}));

ipcMain.handle('salvar', resposta((d) => {
  exigirAberto();
  const lista = banco.banco.denuncias;
  const agora = new Date().toISOString();
  const reg = JSON.parse(JSON.stringify(d));
  reg.atualizadoEm = agora;
  delete reg.conferir;
  delete reg._busca;

  if (!reg.id) {
    reg.numero = Modelo.proximoNumero(lista);
    reg.id = 'd' + reg.numero + '-' + Date.now().toString(36);
    if (!reg.ano) reg.ano = new Date().getFullYear();
    if (!reg.protocolo) reg.protocolo = Modelo.proximoProtocolo(lista, reg.ano);
    else if (lista.some((x) => Modelo.chaveProtocolo(x.protocolo) === Modelo.chaveProtocolo(reg.protocolo))) throw new Error(`O protocolo ${reg.protocolo} já existe.`);
    reg.criadoEm = agora;
    delete reg.anexos; delete reg.anexosRemovidos; // anexos só entram por 'anexar'
    reg.historico = [];
    Modelo.anotar(reg, `Denúncia registrada (situação: ${reg.status})`, quem(), agora);
    lista.push(reg);
  } else {
    const i = lista.findIndex((x) => x.id === reg.id);
    if (i < 0) throw new Error('Denúncia não encontrada.');
    const antes = lista[i];
    if (Modelo.chaveProtocolo(reg.protocolo) !== Modelo.chaveProtocolo(antes.protocolo) && lista.some((x) => x.id !== reg.id && Modelo.chaveProtocolo(x.protocolo) === Modelo.chaveProtocolo(reg.protocolo))) {
      throw new Error(`O protocolo ${reg.protocolo} já existe.`);
    }
    // o que não se edita na ficha fica como está no banco
    reg.numero = antes.numero;
    reg.criadoEm = antes.criadoEm;
    const mudancas = descreverMudancas(antes, reg);
    // anexos são gravados na hora, por fora da ficha: ficam como estão no banco
    if (antes.anexos) reg.anexos = antes.anexos; else delete reg.anexos;
    if (antes.anexosRemovidos) reg.anexosRemovidos = antes.anexosRemovidos; else delete reg.anexosRemovidos;
    reg.historico = [...(antes.historico || [])];
    if (mudancas.length) Modelo.anotar(reg, 'Alterado: ' + mudancas.join('; '), quem(), agora);
    lista[i] = reg;
  }
  banco.gravar();
  return reg;
}));

// ---------- cadastro de órgãos e parceiros ----------
const TIPOS_CADASTRO = { orgaos: 'órgão', parceiros: 'parceiro', culturas: 'cultura' };

function cadastrosAbertos() {
  const b = banco.banco;
  if (!b.cadastros) { b.cadastros = Modelo.cadastrosPadrao(); Modelo.completarCadastros(b.cadastros, b.denuncias); }
  return b.cadastros;
}

function conferirTipo(tipo) {
  if (!TIPOS_CADASTRO[tipo]) throw new Error('Tipo de cadastro desconhecido.');
}

ipcMain.handle('listarCadastros', resposta(() => {
  exigirAberto();
  return cadastrosAbertos();
}));

ipcMain.handle('salvarCadastro', resposta((tipo, item) => {
  exigirAdmin();
  conferirTipo(tipo);
  const cad = cadastrosAbertos();
  const lista = cad[tipo];
  const um = TIPOS_CADASTRO[tipo];
  const nome = String(item.nome || '').replace(/\s+/g, ' ').trim();
  if (!nome) throw new Error(tipo === 'culturas' ? 'Informe o nome da cultura.' : `Informe o nome do ${um}.`);
  if (nome.length > 40) throw new Error('Use um nome curto (até 40 letras). O nome completo vai no campo próprio.');
  if (/[|:]/.test(nome)) throw new Error('O nome não pode ter os sinais | ou :');
  const repetido = lista.find((x) => x.id !== item.id && Modelo.chaveNome(x.nome) === Modelo.chaveNome(nome));
  if (repetido) throw new Error(tipo === 'culturas' ? `Já existe a cultura “${repetido.nome}”.` : `Já existe o ${um} “${repetido.nome}”.`);
  const limpo = {};
  for (const k of Modelo.CAMPOS_CADASTRO) limpo[k] = String(item[k] || '').trim().slice(0, 2000);
  limpo.nome = nome;
  const agora = new Date().toISOString();
  let reg;
  if (item.id) {
    reg = lista.find((x) => x.id === item.id);
    if (!reg) throw new Error(`${um} não encontrado.`);
    if (reg.nome !== nome && tipo === 'culturas') {
      // cultura: a denúncia guarda o id (nada muda nela); a ação guarda o nome
      banco.backup('antes-renomear');
      for (const a of acoesAbertas()) {
        if (!(a.culturas || []).includes(reg.nome)) continue;
        a.culturas = a.culturas.map((x) => (x === reg.nome ? nome : x));
        registrarNaAcao(a, `Cultura renomeada no cadastro: “${reg.nome}” → “${nome}”`);
      }
    } else if (reg.nome !== nome) {
      // renomear: troca o nome em todas as denúncias que o usam
      banco.backup('antes-renomear');
      const chave = Modelo.CHAVE_BLOCO[tipo];
      for (const d of banco.banco.denuncias) {
        const blocos = (d[tipo] || []).filter((x) => x[chave] === reg.nome);
        if (!blocos.length) continue;
        blocos.forEach((x) => { x[chave] = nome; });
        Modelo.anotar(d, `${um === 'órgão' ? 'Órgão' : 'Parceiro'} renomeado no cadastro: “${reg.nome}” → “${nome}”`, quem(), agora);
      }
      for (const a of acoesAbertas()) {
        const l = a[tipo] || [];
        if (!l.includes(reg.nome)) continue;
        a[tipo] = l.map((x) => (x === reg.nome ? nome : x));
        registrarNaAcao(a, `${um === 'órgão' ? 'Órgão' : 'Parceiro'} renomeado no cadastro: “${reg.nome}” → “${nome}”`);
      }
    }
    Object.assign(reg, limpo);
    if (typeof item.ativo === 'boolean') reg.ativo = item.ativo;
  } else {
    reg = { ...Modelo.novoCadastro(), ...limpo, id: tipo[0] + '-' + crypto.randomBytes(5).toString('hex'), ativo: true, criadoEm: agora, criadoPor: quem() };
    lista.push(reg);
  }
  reg.alteradoEm = agora;
  reg.alteradoPor = quem();
  Modelo.definirCadastros(cad);
  banco.gravar();
  return cad;
}));

ipcMain.handle('excluirCadastro', resposta((tipo, id) => {
  exigirAdmin();
  conferirTipo(tipo);
  const cad = cadastrosAbertos();
  const i = cad[tipo].findIndex((x) => x.id === id);
  if (i < 0) throw new Error('Não encontrado.');
  const nome = cad[tipo][i].nome;
  const chave = Modelo.CHAVE_BLOCO[tipo];
  const idCad = cad[tipo][i].id;
  const usos = tipo === 'culturas'
    ? banco.banco.denuncias.filter((d) => d.culturas && d.culturas[idCad] === true).length
    : banco.banco.denuncias.filter((d) => (d[tipo] || []).some((x) => x[chave] === nome)).length;
  const usosAcoes = acoesAbertas().filter((a) => (a[tipo] || []).includes(nome)).length;
  if (usosAcoes && !usos) throw new Error(`“${nome}” aparece em ${usosAcoes} ação(ões) e não pode ser excluído. Use “Desativar”.`);
  if (usos) throw new Error(`“${nome}” aparece em ${usos} denúncia(s) e não pode ser excluído. Use “Desativar”: ele some da lista para novas denúncias e continua nas antigas.`);
  cad[tipo].splice(i, 1);
  Modelo.definirCadastros(cad);
  banco.gravar();
  return cad;
}));

ipcMain.handle('excluir', resposta((id) => {
  exigirAdmin();
  const lista = banco.banco.denuncias;
  const i = lista.findIndex((x) => x.id === id);
  if (i < 0) throw new Error('Denúncia não encontrada.');
  banco.backup('antes-excluir');
  banco.banco.excluidas = banco.banco.excluidas || [];
  banco.banco.excluidas.push({ ...lista[i], excluidaEm: new Date().toISOString(), excluidaPor: quem() });
  const excluida = lista.splice(i, 1)[0];
  for (const a of acoesAbertas()) {
    if ((a.denuncias || []).includes(id)) registrarNaAcao(a, `Denúncia ${excluida.protocolo} excluída: saiu desta ação`);
  }
  tirarDenunciasSumidas(banco.banco, quem(), false);
  banco.gravar();
  return true;
}));

// ---------- Ações de combate à pirataria ----------
const LIMITE_ANEXO = 50 * 1024 * 1024; // 50 MB por arquivo
const PASTA_ABERTOS = path.join(app.getPath('temp'), 'Protocolo Denuncias - anexos abertos');
const limparAbertos = () => { try { fs.rmSync(PASTA_ABERTOS, { recursive: true, force: true }); } catch { /* em uso */ } };
app.whenReady().then(limparAbertos);
app.on('will-quit', limparAbertos);

const ROTULOS_ACAO = {
  titulo: 'Nome', tipo: 'Tipo', orgaos: 'Órgãos', parceiros: 'Parceiros', data: 'Data', dataFim: 'Data de término',
  municipios: 'Municípios', localidade: 'Localidade', denuncias: 'Denúncias atendidas', resultado: 'Resultado', observacoes: 'Observações',
  culturas: 'Culturas', prazo: 'Prazo', casos: 'Situação dos casos', etapas: 'Linha do tempo',
};
const texto = (v, max = 4000) => String(v ?? '').trim().slice(0, max);
const dataOk = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : '');

function acoesAbertas() {
  const b = banco.banco;
  if (!Array.isArray(b.acoes)) b.acoes = [];
  return b.acoes;
}

function acharAcao(id) {
  const a = acoesAbertas().find((x) => x.id === id);
  if (!a) throw new Error('Ação não encontrada.');
  return a;
}

// Só aceita os campos conhecidos, com os tipos certos
function limparAcao(a) {
  const ids = new Set(banco.banco.denuncias.map((d) => d.id));
  const nomes = (l, validos) => [...new Set((Array.isArray(l) ? l : []).map((x) => texto(x, 60)).filter((x) => x && validos.includes(x)))];
  const r = a.resultado || {};
  const dens = [...new Set((Array.isArray(a.denuncias) ? a.denuncias : []).filter((id) => ids.has(id)))];
  const naAcao = new Set(dens);
  const casos = {};
  for (const id of dens) {
    const c = (a.casos && typeof a.casos === 'object' && a.casos[id]) || {};
    casos[id] = { situacao: Modelo.SITUACAO_CASO.some((s) => s.id === c.situacao) ? c.situacao : 'AGUARDANDO', nota: texto(c.nota, 500) };
  }
  const quemValido = [...Modelo.ORGAOS, ...Modelo.PARCEIROS];
  const etapas = (Array.isArray(a.etapas) ? a.etapas : []).slice(0, 500).map((e) => ({
    id: /^e[a-z0-9]{4,30}$/.test(String(e && e.id)) ? e.id : 'e' + crypto.randomBytes(6).toString('hex'),
    data: dataOk(e && e.data),
    descricao: texto(e && e.descricao, 1000),
    quem: quemValido.includes(e && e.quem) ? e.quem : '',
    denuncias: [...new Set((Array.isArray(e && e.denuncias) ? e.denuncias : []).filter((id) => naAcao.has(id)))],
  })).filter((e) => e.descricao).sort((x, y) => (x.data || '9999').localeCompare(y.data || '9999'));
  return {
    culturas: nomes(a.culturas, Modelo.CULTURAS_ACAO),
    prazo: dataOk(a.prazo),
    casos,
    etapas,
    titulo: texto(a.titulo, 160),
    tipo: Modelo.TIPOS_ACAO.some((t) => t.id === a.tipo) ? a.tipo : 'orgao',
    orgaos: nomes(a.orgaos, Modelo.ORGAOS),
    parceiros: nomes(a.parceiros, Modelo.PARCEIROS),
    data: dataOk(a.data),
    dataFim: dataOk(a.dataFim),
    situacao: Modelo.SITUACAO_ACAO.some((s) => s.id === a.situacao) ? a.situacao : 'PLANEJADA',
    municipios: (Array.isArray(a.municipios) ? a.municipios : []).filter((m) => m && m.ibge).slice(0, 50)
      .map((m) => ({ ibge: Number(m.ibge) || texto(m.ibge, 10), nome: texto(m.nome, 80), uf: texto(m.uf, 2) })),
    localidade: texto(a.localidade, 300),
    denuncias: dens,
    resultado: {
      volume: texto(r.volume, 30),
      unidade: Modelo.UNIDADES_VOLUME.includes(r.unidade) ? r.unidade : 'kg',
      autuacoes: texto(r.autuacoes, 10).replace(/\D/g, ''),
      apreensao: texto(r.apreensao, 300),
      descricao: texto(r.descricao),
    },
    observacoes: texto(a.observacoes),
  };
}

const registrarNaAcao = (a, txt) => Modelo.anotar(a, txt, quem());

ipcMain.handle('listarAcoes', resposta(() => {
  exigirAberto();
  return acoesAbertas();
}));

const dataBRm = (iso) => (iso ? iso.split('-').reverse().join('/') : 'sem data');

// O que mudou na ação vai para o histórico de cada denúncia envolvida.
// mudarSituacao: { idDenuncia: 'FISCALIZADA', ... } — só o que a pessoa confirmou na tela.
function refletirNasDenuncias(antes, reg, mudarSituacao, agora) {
  const rot = `Ação ${reg.codigo}`;
  const alteradas = new Map();
  const anotar = (id, txt) => {
    const d = banco.banco.denuncias.find((x) => x.id === id);
    if (!d) return null;
    Modelo.anotar(d, txt, quem(), agora);
    d.atualizadoEm = agora;
    alteradas.set(d.id, d);
    return d;
  };
  const antesDens = new Set(antes ? antes.denuncias || [] : []);
  const agoraDens = new Set(reg.denuncias);
  for (const id of reg.denuncias) if (!antesDens.has(id)) anotar(id, `Incluída na ${rot} (${reg.titulo})`);
  for (const id of antesDens) if (!agoraDens.has(id)) anotar(id, `Retirada da ${rot} (${reg.titulo})`);
  for (const id of reg.denuncias) {
    const era = antes && antes.casos && antes.casos[id] ? antes.casos[id].situacao : 'AGUARDANDO';
    const e = reg.casos[id].situacao;
    if (era !== e && (antesDens.has(id) || e !== 'AGUARDANDO')) anotar(id, `${rot}: situação do caso ${era} → ${e}`);
  }
  const etapasAntes = new Map((antes ? antes.etapas || [] : []).map((e) => [e.id, e]));
  for (const e of reg.etapas) {
    const velha = etapasAntes.get(e.id);
    const ja = new Set(velha ? velha.denuncias : []);
    for (const id of e.denuncias) {
      if (ja.has(id)) continue;
      anotar(id, `${rot} · etapa de ${dataBRm(e.data)}: ${e.descricao}${e.quem ? ` (${e.quem})` : ''}`);
    }
  }
  for (const [id, status] of Object.entries(mudarSituacao || {})) {
    if (!agoraDens.has(id) || !Modelo.STATUS.some((s) => s.id === status)) continue;
    const d = banco.banco.denuncias.find((x) => x.id === id);
    if (!d || d.status === status) continue;
    const era = d.status;
    d.status = status;
    delete d.conferir;
    anotar(id, `Situação: ${era} → ${status} (pela ${rot})`);
  }
  return [...alteradas.values()];
}

ipcMain.handle('salvarAcao', resposta((a, mudarSituacao) => {
  exigirAberto();
  const lista = acoesAbertas();
  const agora = new Date().toISOString();
  const limpo = limparAcao(a || {});
  if (!limpo.titulo) throw new Error('Dê um nome para a ação (ex.: Operação Semente Segura IV).');
  let reg;
  let antes = null;
  if (!a.id) {
    const ano = parseInt(String(limpo.data || agora).slice(0, 4), 10) || new Date().getFullYear();
    reg = { ...Modelo.novaAcao(), ...limpo, ano, numero: lista.reduce((m, x) => Math.max(m, x.numero || 0), 0) + 1 };
    reg.codigo = Modelo.proximoCodigoAcao(lista, ano);
    reg.id = 'a' + reg.numero + '-' + Date.now().toString(36);
    reg.criadoEm = agora;
    reg.criadoPor = quem();
    reg.historico = [];
    registrarNaAcao(reg, `Ação registrada (${limpo.situacao.toLowerCase()})`);
    lista.push(reg);
  } else {
    reg = acharAcao(a.id);
    antes = JSON.parse(JSON.stringify(reg));
    const mudou = Object.keys(ROTULOS_ACAO).filter((k) => JSON.stringify(reg[k]) !== JSON.stringify(limpo[k])).map((k) => ROTULOS_ACAO[k]);
    if (reg.situacao !== limpo.situacao) mudou.unshift(`Situação: ${reg.situacao} → ${limpo.situacao}`);
    Object.assign(reg, limpo); // anexos e histórico ficam como estão no banco
    if (mudou.length) registrarNaAcao(reg, 'Alterado: ' + mudou.join('; '));
  }
  reg.atualizadoEm = agora;
  const alteradas = refletirNasDenuncias(antes, reg, mudarSituacao, agora);
  banco.gravar();
  return { acao: reg, denuncias: alteradas };
}));

ipcMain.handle('excluirAcao', resposta((id) => {
  exigirAdmin();
  const lista = acoesAbertas();
  const i = lista.findIndex((x) => x.id === id);
  if (i < 0) throw new Error('Ação não encontrada.');
  banco.backup('antes-excluir-acao');
  banco.banco.acoesExcluidas = banco.banco.acoesExcluidas || [];
  banco.banco.acoesExcluidas.push({ ...lista[i], excluidaEm: new Date().toISOString(), excluidaPor: quem() });
  lista.splice(i, 1); // os arquivos dos anexos continuam na pasta (dá para recuperar pela lixeira interna)
  banco.gravar();
  return true;
}));

// ---------- Anexos (das ações e das denúncias) ----------
// tipo 'acao' ou 'denuncia'; o registro dono guarda a lista em .anexos
function donoDoAnexo(tipo, id) {
  if (tipo === 'acao') return acharAcao(id);
  if (tipo === 'denuncia') {
    const d = banco.banco.denuncias.find((x) => x.id === id);
    if (!d) throw new Error('Denúncia não encontrada. Salve a denúncia antes de anexar.');
    return d;
  }
  throw new Error('Tipo de anexo desconhecido.');
}

function registrarNoDono(dono, txt) {
  Modelo.anotar(dono, txt, quem());
  dono.atualizadoEm = new Date().toISOString();
}

function acharAnexo(tipo, id, anexoId) {
  const anexo = (donoDoAnexo(tipo, id).anexos || []).find((x) => x.id === anexoId);
  if (!anexo) throw new Error('Anexo não encontrado.');
  return anexo;
}

const nomeSeguro = (n) => String(n || '').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim().slice(0, 200) || 'anexo';
const extensao = (n) => (path.extname(String(n)).slice(1).toLowerCase().slice(0, 10).replace(/[^a-z0-9]/g, ''));

// Etapa da linha do tempo a que o anexo pertence (id gerado na tela: letras e números)
const idEtapa = (e) => (typeof e === 'string' && /^[a-z0-9]{2,40}$/i.test(e) ? e : undefined);

// Grava os arquivos e põe na lista do dono; devolve o dono atualizado
function guardarAnexos(tipo, id, arquivos, etapa) {
  const grandes = [];
  const novos = [];
  for (const { nome, ler, tamanho } of arquivos) {
    if (tamanho > LIMITE_ANEXO) { grandes.push(nome); continue; }
    const anexo = {
      id: 'x' + crypto.randomBytes(8).toString('hex'),
      nome: nomeSeguro(nome),
      tamanho,
      tipo: extensao(nome),
      quando: new Date().toISOString(),
      por: quem(),
    };
    if (idEtapa(etapa)) anexo.etapa = idEtapa(etapa);
    banco.gravarAnexo(anexo.id, ler());
    novos.push(anexo);
  }
  const dono = donoDoAnexo(tipo, id); // pode ter mudado enquanto a janela de escolha estava aberta
  if (novos.length) {
    dono.anexos = [...(dono.anexos || []), ...novos];
    registrarNoDono(dono, `Anexado: ${novos.map((x) => x.nome).join(', ')}`);
    banco.gravar();
  }
  return { dono, grandes, novos: novos.map((x) => x.id) };
}

// só "Todos os arquivos": com mais opções o Windows abria filtrando por fotos
const escolherParaAnexar = () => dialog.showOpenDialog(janela, {
  title: 'Escolha os arquivos para anexar',
  properties: ['openFile', 'multiSelections'],
  filters: [{ name: 'Todos os arquivos', extensions: ['*'] }],
});

ipcMain.handle('anexar', resposta(async (tipo, id) => {
  exigirAberto();
  donoDoAnexo(tipo, id);
  const r = await escolherParaAnexar();
  if (r.canceled || !r.filePaths.length) return { dono: donoDoAnexo(tipo, id), grandes: [], novos: [] };
  return guardarAnexos(tipo, id, r.filePaths.map((arq) => ({
    nome: path.basename(arq), tamanho: fs.statSync(arq).size, ler: () => fs.readFileSync(arq),
  })));
}));

// Arquivos arrastados para a tela ou prints colados (Ctrl+V)
// Janela "Registrar etapa": escolhe os arquivos, mas só grava depois de registrar a etapa
ipcMain.handle('escolherArquivos', resposta(async () => {
  exigirAberto();
  const r = await escolherParaAnexar();
  if (r.canceled) return { arquivos: [], grandes: [] };
  const arquivos = [];
  const grandes = [];
  for (const arq of r.filePaths.slice(0, 100)) {
    if (fs.statSync(arq).size > LIMITE_ANEXO) grandes.push(path.basename(arq));
    else arquivos.push({ nome: path.basename(arq), bytes: fs.readFileSync(arq) });
  }
  return { arquivos, grandes };
}));

ipcMain.handle('anexarDados', resposta((tipo, id, arquivos, etapa) => {
  exigirAberto();
  donoDoAnexo(tipo, id);
  const lista = (Array.isArray(arquivos) ? arquivos : []).slice(0, 100).filter((a) => a && a.bytes);
  return guardarAnexos(tipo, id, lista.map((a) => {
    const buf = Buffer.from(a.bytes);
    return { nome: String(a.nome || 'anexo'), tamanho: buf.length, ler: () => buf };
  }), etapa);
}));

// ---------- Links como anexo ----------
// Busca na página o título e a imagem de prévia (as mesmas que o WhatsApp mostra).
const NAVEGADOR = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36';
async function lerAte(resp, limite) {
  const leitor = resp.body.getReader();
  const partes = [];
  let total = 0;
  while (total < limite) {
    const { done, value } = await leitor.read();
    if (done) break;
    partes.push(Buffer.from(value)); total += value.length;
  }
  leitor.cancel().catch(() => {});
  return Buffer.concat(partes);
}
const desfazerEntidades = (t) => String(t || '')
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
  .replace(/&([a-zA-Z])(acute|grave|circ|tilde|cedil|uml);/g, (_, l, m) => (l + { acute: '\u0301', grave: '\u0300', circ: '\u0302', tilde: '\u0303', cedil: '\u0327', uml: '\u0308' }[m]).normalize('NFC'))
  .replace(/&ordm;/g, 'º').replace(/&ordf;/g, 'ª').replace(/&ndash;/g, '–').replace(/&mdash;/g, '—').replace(/&hellip;/g, '…').replace(/&[lr]dquo;/g, '"').replace(/&[lr]squo;/g, "'")
  .replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
  .replace(/\s+/g, ' ').trim();
function metaDaPagina(html) {
  const metas = {};
  for (const m of html.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = m[0];
    const chave = (tag.match(/\b(?:property|name|itemprop)\s*=\s*["']([^"']+)["']/i) || [])[1];
    const valor = (tag.match(/\bcontent\s*=\s*"([^"]*)"/i) || tag.match(/\bcontent\s*=\s*'([^']*)'/i) || [])[1];
    if (chave && valor != null && !(chave.toLowerCase() in metas)) metas[chave.toLowerCase()] = desfazerEntidades(valor);
  }
  const titulo = metas['og:title'] || metas['twitter:title'] || desfazerEntidades((html.match(/<title[^>]*>([\s\S]{0,500}?)<\/title>/i) || [])[1]);
  const descricao = metas['og:description'] || metas['twitter:description'] || metas.description || '';
  const imagem = metas['og:image:secure_url'] || metas['og:image'] || metas['og:image:url'] || metas['twitter:image'] || metas['twitter:image:src']
    || (html.match(/<link\b[^>]*rel=["']image_src["'][^>]*href=["']([^"']+)["']/i) || [])[1] || '';
  return { titulo: titulo.slice(0, 300), descricao: descricao.slice(0, 600), imagem };
}
async function previaDoLink(url) {
  const r = { titulo: '', descricao: '', imagem: null };
  const resp = await net.fetch(url, { headers: { 'User-Agent': NAVEGADOR, 'Accept-Language': 'pt-BR,pt;q=0.9' }, signal: AbortSignal.timeout(12000) });
  const tipoResp = resp.headers.get('content-type') || '';
  if (/^image\//i.test(tipoResp)) { // o link já é uma imagem
    const buf = await lerAte(resp, 8 * 1024 * 1024);
    r.imagem = buf;
    return r;
  }
  if (!resp.ok || !/html|xml/i.test(tipoResp)) return r;
  const bruto = await lerAte(resp, 1.5 * 1024 * 1024);
  let cs = (tipoResp.match(/charset=([\w-]+)/i) || [])[1] || (bruto.toString('latin1', 0, 4000).match(/<meta[^>]+charset=["']?([\w-]+)/i) || [])[1] || 'utf-8';
  let html;
  try { html = new TextDecoder(cs.toLowerCase()).decode(bruto); } catch { html = bruto.toString('utf8'); }
  const m = metaDaPagina(html);
  r.titulo = m.titulo; r.descricao = m.descricao;
  if (m.imagem) {
    try {
      const urlImg = new URL(m.imagem, resp.url || url).href;
      if (/^https?:/i.test(urlImg)) {
        const ri = await net.fetch(urlImg, { headers: { 'User-Agent': NAVEGADOR }, signal: AbortSignal.timeout(12000) });
        if (ri.ok && /^image\//i.test(ri.headers.get('content-type') || '')) r.imagem = await lerAte(ri, 8 * 1024 * 1024);
      }
    } catch { /* sem imagem de prévia */ }
  }
  return r;
}

ipcMain.handle('anexarLink', resposta(async (tipo, id, dados) => {
  exigirAberto();
  donoDoAnexo(tipo, id);
  let url = String((dados && dados.url) || '').trim();
  if (!/^[a-z]+:\/\//i.test(url)) url = 'https://' + url;
  let u;
  try { u = new URL(url); } catch { throw new Error('Link inválido.'); }
  if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) throw new Error('Link inválido.');
  const descricao = texto(dados && dados.descricao, 200);
  let previa = { titulo: '', descricao: '', imagem: null };
  try { previa = await previaDoLink(u.href); } catch { /* sem internet ou site fora do ar: fica só o link */ }
  const site = u.hostname.replace(/^www\./, '');
  const anexo = {
    id: 'x' + crypto.randomBytes(8).toString('hex'),
    tipo: 'link',
    url: u.href.slice(0, 2000),
    nome: (descricao || previa.titulo || site).slice(0, 200),
    descricao,
    titulo: previa.titulo,
    resumo: previa.descricao,
    site,
    tamanho: 0,
    imagem: !!(previa.imagem && previa.imagem.length),
    quando: new Date().toISOString(),
    por: quem(),
  };
  if (idEtapa(dados && dados.etapa)) anexo.etapa = idEtapa(dados.etapa);
  if (anexo.imagem) banco.gravarAnexo(anexo.id, previa.imagem);
  const dono = donoDoAnexo(tipo, id);
  dono.anexos = [...(dono.anexos || []), anexo];
  registrarNoDono(dono, `Link anexado: ${anexo.url}${descricao ? ` (${descricao})` : ''}`);
  banco.gravar();
  return { dono, grandes: [], novos: [anexo.id] };
}));

ipcMain.handle('abrirAnexo', resposta(async (tipo, id, anexoId) => {
  exigirAberto();
  const anexo = acharAnexo(tipo, id, anexoId);
  if (anexo.tipo === 'link') {
    if (!/^https?:\/\//i.test(anexo.url || '')) throw new Error('Link inválido.');
    await shell.openExternal(anexo.url);
    return true;
  }
  const pasta = path.join(PASTA_ABERTOS, anexo.id);
  fs.mkdirSync(pasta, { recursive: true });
  const destino = path.join(pasta, nomeSeguro(anexo.nome));
  fs.writeFileSync(destino, banco.lerAnexo(anexo.id));
  const erro = await shell.openPath(destino);
  if (erro) throw new Error('O Windows não conseguiu abrir este arquivo: ' + erro);
  return true;
}));

// Conteúdo do arquivo, para a miniatura e para ver dentro do programa
ipcMain.handle('lerAnexo', resposta((tipo, id, anexoId) => {
  exigirAberto();
  return banco.lerAnexo(acharAnexo(tipo, id, anexoId).id);
}));

// Primeiras linhas de documentos do Word/LibreOffice, planilhas e conversas exportadas do WhatsApp (.zip)
const XML_TEXTO = {
  docx: [/^word\/document\.xml$/], odt: [/^content\.xml$/], ods: [/^content\.xml$/],
  pptx: [/^ppt\/slides\/slide\d+\.xml$/], xlsx: [/^xl\/sharedStrings\.xml$/],
};
ipcMain.handle('textoDoAnexo', resposta(async (tipo, id, anexoId) => {
  exigirAberto();
  const anexo = acharAnexo(tipo, id, anexoId);
  const JSZip = require('jszip');
  const zip = await JSZip.loadAsync(banco.lerAnexo(anexo.id));
  const nomes = Object.keys(zip.files).filter((n) => !zip.files[n].dir);
  if (anexo.tipo === 'zip') {
    const conversa = nomes.find((n) => /(^|\/)_?chat\.txt$/i.test(n)) || nomes.find((n) => /conversa.*\.txt$/i.test(n)) || nomes.find((n) => /\.txt$/i.test(n));
    const texto = conversa ? (await zip.file(conversa).async('string')).slice(0, 3000) : '';
    return { texto, conversa: !!conversa, arquivos: nomes.length, nomes: nomes.slice(0, 300), fotos: nomes.filter((n) => /\.(jpe?g|png|webp|gif)$/i.test(n)).length };
  }
  const padroes = XML_TEXTO[anexo.tipo];
  if (!padroes) return { texto: '' };
  const partes = nomes.filter((n) => padroes.some((p) => p.test(n))).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).slice(0, 3);
  let texto = '';
  for (const p of partes) {
    const xml = (await zip.file(p).async('string')).slice(0, 400000);
    texto += xml.replace(/<\/(w:p|text:p|text:h|a:p|si)>/g, '\n').replace(/<[^>]+>/g, '')
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&') + '\n';
    if (texto.length > 3000) break;
  }
  return { texto: texto.replace(/\n{3,}/g, '\n\n').trim().slice(0, 3000) };
}));

// Prévias que a tela não consegue fazer sozinha:
//  - foto do iPhone (HEIC): decodificada aqui e reduzida
//  - planilha do Excel (xlsx): primeiras linhas da primeira aba
//  - ZIP com fotos: as primeiras fotos de dentro
function reduzirRgba(img, maximo) {
  const f = Math.max(1, Math.ceil(Math.max(img.width, img.height) / maximo));
  if (f === 1) return { largura: img.width, altura: img.height, rgba: Buffer.from(img.data.buffer, img.data.byteOffset, img.data.byteLength) };
  const w = Math.floor(img.width / f), h = Math.floor(img.height / f);
  const out = Buffer.alloc(w * h * 4);
  const src = img.data;
  const area = f * f;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0;
      for (let dy = 0; dy < f; dy++) {
        let p = ((y * f + dy) * img.width + x * f) * 4;
        for (let dx = 0; dx < f; dx++, p += 4) { r += src[p]; g += src[p + 1]; b += src[p + 2]; }
      }
      const o = (y * w + x) * 4;
      out[o] = r / area; out[o + 1] = g / area; out[o + 2] = b / area; out[o + 3] = 255;
    }
  }
  return { largura: w, altura: h, rgba: out };
}

const valorCelula = (v) => {
  if (v == null) return '';
  if (v instanceof Date) return v.toLocaleDateString('pt-BR', { timeZone: 'UTC' });
  if (typeof v === 'object') {
    if (v.richText) return v.richText.map((t) => t.text).join('');
    if ('result' in v) return valorCelula(v.result);
    if (v.text) return String(v.text);
    if (v.error) return String(v.error);
    return '';
  }
  return String(v);
};

ipcMain.handle('previaAnexo', resposta(async (tipo, id, anexoId) => {
  exigirAberto();
  const anexo = acharAnexo(tipo, id, anexoId);
  const buf = banco.lerAnexo(anexo.id);
  if (['heic', 'heif'].includes(anexo.tipo)) {
    const img = await require('heic-decode')({ buffer: buf });
    return { tipo: 'imagem', ...reduzirRgba(img, 2000) };
  }
  if (anexo.tipo === 'xlsx') {
    const ExcelJS = require('exceljs');
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf);
    const abas = [];
    wb.eachSheet((ws) => {
      if (abas.length >= 5) return;
      const linhas = [];
      const nCol = Math.min(ws.columnCount || 0, 20);
      ws.eachRow({ includeEmpty: false }, (row) => {
        if (linhas.length >= 300) return;
        const l = [];
        for (let c = 1; c <= nCol; c++) l.push(valorCelula(row.getCell(c).value).slice(0, 200));
        linhas.push(l);
      });
      abas.push({ nome: ws.name, linhas, total: ws.actualRowCount || linhas.length });
    });
    return { tipo: 'planilha', abas };
  }
  if (anexo.tipo === 'zip') {
    const JSZip = require('jszip');
    const zip = await JSZip.loadAsync(buf);
    const fotos = Object.keys(zip.files).filter((n) => !zip.files[n].dir && /\.(jpe?g|png|webp|gif)$/i.test(n) && !/(^|\/)__MACOSX\//.test(n)).slice(0, 4);
    const imagens = [];
    for (const n of fotos) {
      const b = await zip.file(n).async('nodebuffer');
      if (b.length <= 15 * 1024 * 1024) imagens.push(b);
    }
    return { tipo: 'fotos', imagens };
  }
  return { tipo: 'nenhuma' };
}));

// Miniaturas: feitas uma vez pela tela e guardadas cifradas junto com o anexo
const idMiniatura = (anexoId) => anexoId + '-m';
ipcMain.handle('miniaturas', resposta((tipo, id) => {
  exigirAberto();
  const r = {};
  for (const x of donoDoAnexo(tipo, id).anexos || []) {
    try {
      if (fs.existsSync(banco.arquivoAnexo(idMiniatura(x.id)))) r[x.id] = JSON.parse(banco.lerAnexo(idMiniatura(x.id)).toString('utf8'));
    } catch { /* sem miniatura: a tela faz de novo */ }
  }
  return r;
}));

ipcMain.handle('salvarMiniatura', resposta((tipo, id, anexoId, mini) => {
  exigirAberto();
  acharAnexo(tipo, id, anexoId);
  const img = String((mini && mini.img) || '');
  if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(img) || img.length > 400 * 1024) throw new Error('Miniatura inválida.');
  const info = texto(mini.info, 60);
  banco.gravarAnexo(idMiniatura(anexoId), Buffer.from(JSON.stringify({ img, info }), 'utf8'));
  return true;
}));

ipcMain.handle('removerAnexo', resposta((tipo, id, anexoId) => {
  exigirAberto();
  const dono = donoDoAnexo(tipo, id);
  const i = (dono.anexos || []).findIndex((x) => x.id === anexoId);
  if (i < 0) throw new Error('Anexo não encontrado.');
  const [tirado] = dono.anexos.splice(i, 1);
  dono.anexosRemovidos = [...(dono.anexosRemovidos || []), { ...tirado, removidoEm: new Date().toISOString(), removidoPor: quem() }];
  registrarNoDono(dono, `Anexo removido: ${tirado.nome}`);
  banco.gravar();
  return dono;
}));

// ---------- Relatório em PDF ----------
// A tela monta o HTML (só texto e imagens embutidas); aqui ele vira PDF numa janela
// escondida, sem JavaScript, e é salvo onde a pessoa escolher.
// Arquivos dentro do PDF: cada miniatura vira um link para "https://anexo.invalid/<id>"
// no HTML; depois de impresso, esse link é trocado por um comando que abre o arquivo
// guardado no PDF (funciona no Adobe Acrobat Reader e no Foxit; fica também no
// painel de anexos do leitor).
const MIME_PDF = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', heic: 'image/heic',
  mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', '3gp': 'video/3gpp', avi: 'video/x-msvideo', mkv: 'video/x-matroska',
  mp3: 'audio/mpeg', ogg: 'audio/ogg', opus: 'audio/ogg', m4a: 'audio/mp4', wav: 'audio/wav', aac: 'audio/aac',
  pdf: 'application/pdf', txt: 'text/plain', csv: 'text/csv', zip: 'application/zip',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  odt: 'application/vnd.oasis.opendocument.text', ods: 'application/vnd.oasis.opendocument.spreadsheet',
};
async function embutirAnexos(pdf, incluir) {
  if (!incluir || !Array.isArray(incluir.anexos) || !incluir.anexos.length) return pdf;
  const { PDFDocument, PDFName, PDFDict, PDFHexString } = require('pdf-lib');
  const doc = await PDFDocument.load(pdf);
  const nomes = new Map();
  const usados = new Set();
  for (const anexoId of incluir.anexos.slice(0, 500)) {
    const x = acharAnexo(incluir.tipo, incluir.id, anexoId);
    if (x.tipo === 'link') continue;
    let nome = nomeSeguro(x.nome);
    for (let i = 2; usados.has(nome.toLowerCase()); i++) nome = nomeSeguro(x.nome).replace(/(\.[^.]*)?$/, ` (${i})$1`);
    usados.add(nome.toLowerCase());
    await doc.attach(banco.lerAnexo(x.id), nome, { mimeType: MIME_PDF[x.tipo] || 'application/octet-stream', description: x.nome, creationDate: new Date(x.quando), modificationDate: new Date(x.quando) });
    nomes.set(x.id, nome);
  }
  for (const pagina of doc.getPages()) {
    const annots = pagina.node.Annots();
    if (!annots) continue;
    for (let i = 0; i < annots.size(); i++) {
      const annot = annots.lookup(i, PDFDict);
      const acao = annot.lookup(PDFName.of('A'));
      const uri = acao instanceof PDFDict ? acao.lookup(PDFName.of('URI')) : null;
      const m = uri && typeof uri.decodeText === 'function' && uri.decodeText().match(/^https:\/\/anexo\.invalid\/(x[0-9a-f]{16})$/);
      if (!m) continue;
      const nome = nomes.get(m[1]);
      if (nome) {
        annot.set(PDFName.of('A'), doc.context.obj({ Type: 'Action', S: 'JavaScript', JS: PDFHexString.fromText(`this.exportDataObject({ cName: ${JSON.stringify(nome)}, nLaunch: 2 });`) }));
      } else annot.delete(PDFName.of('A'));
    }
  }
  return Buffer.from(await doc.save());
}

ipcMain.handle('gerarPdf', resposta(async (html, nomeSugerido, incluir) => {
  exigirAberto();
  if (typeof html !== 'string' || html.length > 60 * 1024 * 1024) throw new Error('Relatório inválido.');
  const r = await dialog.showSaveDialog(janela, {
    title: 'Salvar relatório em PDF',
    defaultPath: path.join(app.getPath('documents'), nomeSeguro(String(nomeSugerido || 'Relatório')).replace(/\.pdf$/i, '') + '.pdf'),
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
  });
  if (r.canceled || !r.filePath) return null;
  fs.mkdirSync(PASTA_ABERTOS, { recursive: true });
  const tmp = path.join(PASTA_ABERTOS, 'relatorio-' + crypto.randomBytes(6).toString('hex') + '.html');
  fs.writeFileSync(tmp, html, 'utf8');
  const w = new BrowserWindow({ show: false, width: 900, height: 1200, webPreferences: { javascript: false, sandbox: true, contextIsolation: true } });
  try {
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    w.webContents.on('will-navigate', (e) => e.preventDefault());
    await w.loadFile(tmp);
    const pdf = await w.webContents.printToPDF({
      pageSize: 'A4',
      printBackground: true,
      margins: { top: 0.5, bottom: 0.6, left: 0.5, right: 0.5 },
      displayHeaderFooter: true,
      headerTemplate: '<span></span>',
      footerTemplate: '<div style="width:100%;font-size:8px;color:#8a968f;padding:0 12mm;display:flex;justify-content:space-between;font-family:Segoe UI,Arial,sans-serif"><span>APASSUL · Protocolo Denúncias</span><span>Página <span class="pageNumber"></span> de <span class="totalPages"></span></span></div>',
    });
    fs.writeFileSync(r.filePath, await embutirAnexos(pdf, incluir));
  } finally {
    w.destroy();
    try { fs.unlinkSync(tmp); } catch { /* já apagado */ }
  }
  shell.openPath(r.filePath);
  return r.filePath;
}));

// ---------- Padronização ----------
const CAMPOS_PADRONIZAVEIS = ['denunciado.municipios', 'denunciado.municipio', 'denunciado.localidade',
  'denunciado.nome', 'denunciado.empresa', 'denunciado.cnpj', 'denunciado.cpf', 'denunciado.contato'];

// lote: [{ id, campos: { 'denunciado.nome': 'Novo', ... }, texto }]
ipcMain.handle('aplicarLote', resposta((lote) => {
  exigirAberto();
  if (!Array.isArray(lote) || !lote.length) return [];
  const lista = banco.banco.denuncias;
  banco.backup('antes-padronizar');
  const agora = new Date().toISOString();
  const alteradas = [];
  for (const item of lote) {
    const d = lista.find((x) => x.id === item.id);
    if (!d) continue;
    for (const [caminho, valor] of Object.entries(item.campos || {})) {
      if (!CAMPOS_PADRONIZAVEIS.includes(caminho)) throw new Error('Campo não permitido: ' + caminho);
      const [grupo, campo] = caminho.split('.');
      d[grupo][campo] = valor;
    }
    d.atualizadoEm = agora;
    Modelo.anotar(d, item.texto || 'Dados padronizados', quem() + ' (padronização)', agora);
    alteradas.push(d);
  }
  banco.gravar();
  return alteradas;
}));

ipcMain.handle('lerPadronizacao', resposta(() => {
  exigirAberto();
  return banco.banco.padronizacao || { ignorados: [] };
}));

ipcMain.handle('ignorarPadronizacao', resposta((chave, ignorar = true) => {
  exigirAberto();
  const p = banco.banco.padronizacao = banco.banco.padronizacao || { ignorados: [] };
  p.ignorados = p.ignorados.filter((c) => c !== chave);
  if (ignorar) p.ignorados.push(chave);
  banco.gravar();
  return p;
}));

async function escolherUmaPlanilha(titulo) {
  const r = await dialog.showOpenDialog(janela, { title: titulo, filters: [{ name: 'Planilhas Excel', extensions: ['xlsx', 'xlsm'] }], properties: ['openFile'] });
  return r.canceled ? null : r.filePaths[0];
}
ipcMain.handle('escolherPlanilha', resposta(() => { exigirAdmin(); return escolherUmaPlanilha('Escolha a planilha de denúncias'); }));

// ---------- Denunciantes (lista protegida: só administrador, com a senha de novo) ----------
// banco.denunciantes = [{ id, codigo, empresa, nomes: [], observacao, ... }]
const DENUNCIANTES_ABERTO_MS = 15 * 60 * 1000;
const listaDenunciantes = () => { if (!Array.isArray(banco.banco.denunciantes)) banco.banco.denunciantes = []; return banco.banco.denunciantes; };
function exigirDenunciantes() {
  exigirAdmin();
  if (!(sessao.denunciantesAte > Date.now())) throw Object.assign(new Error('A lista de denunciantes foi fechada. Confirme a sua senha para abrir de novo.'), { codigo: 'PROTEGIDO' });
  sessao.denunciantesAte = Date.now() + DENUNCIANTES_ABERTO_MS;
}
const ordenarDenunciantes = () => listaDenunciantes().sort((a, b) => a.codigo - b.codigo);

ipcMain.handle('abrirDenunciantes', resposta((senha) => {
  exigirAdmin();
  esperarSeErrouMuito();
  try {
    if (!banco.confereSenha(sessao.login, String(senha || ''))) throw Object.assign(new Error('Senha incorreta.'), { codigo: 'SENHA' });
  } catch (err) { contarFalha(err); }
  sessao.denunciantesAte = Date.now() + DENUNCIANTES_ABERTO_MS;
  return ordenarDenunciantes();
}));
ipcMain.handle('listarDenunciantes', resposta(() => { exigirDenunciantes(); return ordenarDenunciantes(); }));
ipcMain.handle('fecharDenunciantes', resposta(() => { if (sessao) sessao.denunciantesAte = 0; return true; }));
// só os números (para escolher na ficha); não diz de quem é
ipcMain.handle('codigosDenunciantes', resposta(() => { exigirAberto(); return listaDenunciantes().map((x) => x.codigo).sort((a, b) => a - b); }));

ipcMain.handle('salvarDenunciante', resposta((item) => {
  exigirDenunciantes();
  const lista = listaDenunciantes();
  const codigo = parseInt(item && item.codigo, 10);
  if (!Number.isFinite(codigo) || codigo < 1 || codigo > 999999) throw new Error('Informe o código (número).');
  if (lista.some((x) => x.codigo === codigo && x.id !== item.id)) throw new Error(`O código ${codigo} já existe.`);
  const empresa = String(item.empresa || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  const nomes = (Array.isArray(item.nomes) ? item.nomes : []).map((x) => String(x || '').replace(/\s+/g, ' ').trim().slice(0, 120)).filter(Boolean).slice(0, 20);
  if (!empresa && !nomes.length) throw new Error('Informe a empresa ou o denunciante.');
  const agora = new Date().toISOString();
  let reg = item.id && lista.find((x) => x.id === item.id);
  if (item.id && !reg) throw new Error('Não encontrado.');
  if (!reg) { reg = { id: 'dn-' + crypto.randomBytes(5).toString('hex'), criadoEm: agora, criadoPor: quem() }; lista.push(reg); }
  Object.assign(reg, { codigo, empresa, nomes, observacao: String(item.observacao || '').trim().slice(0, 2000), alteradoEm: agora, alteradoPor: quem() });
  banco.gravar();
  return ordenarDenunciantes();
}));

ipcMain.handle('excluirDenunciante', resposta((id) => {
  exigirDenunciantes();
  const lista = listaDenunciantes();
  const i = lista.findIndex((x) => x.id === id);
  if (i < 0) throw new Error('Não encontrado.');
  banco.backup('antes-excluir-denunciante');
  lista.splice(i, 1);
  banco.gravar();
  return ordenarDenunciantes();
}));

// modo: 'previa' | 'juntar' (atualiza pelo código e acrescenta os novos) | 'substituir'
ipcMain.handle('importarDenunciantes', resposta(async (arquivo, senha, modo) => {
  exigirDenunciantes();
  const { denunciantes, resumo } = await lerDenunciantes(fs.readFileSync(arquivo), senha);
  const lista = listaDenunciantes();
  resumo.novos = denunciantes.filter((x) => !lista.some((y) => y.codigo === x.codigo)).length;
  resumo.existentes = denunciantes.length - resumo.novos;
  if (modo === 'previa') return { resumo };
  if (lista.length) banco.backup('antes-importar-denunciantes');
  const agora = new Date().toISOString();
  const novo = (x) => ({ id: 'dn-' + crypto.randomBytes(5).toString('hex'), ...x, observacao: '', criadoEm: agora, criadoPor: quem(), alteradoEm: agora, alteradoPor: quem() });
  if (modo === 'substituir') banco.banco.denunciantes = denunciantes.map(novo);
  else {
    for (const x of denunciantes) {
      const reg = lista.find((y) => y.codigo === x.codigo);
      if (!reg) { lista.push(novo(x)); continue; }
      reg.empresa = x.empresa || reg.empresa;
      reg.nomes = [...new Set([...(reg.nomes || []), ...x.nomes])];
      reg.alteradoEm = agora; reg.alteradoPor = quem();
    }
  }
  banco.gravar();
  return { resumo, lista: ordenarDenunciantes() };
}));

ipcMain.handle('escolherPlanilhaDenunciantes', resposta(() => { exigirDenunciantes(); return escolherUmaPlanilha('Escolha a planilha de códigos dos denunciantes'); }));

// modo: 'previa' (só lê e resume) | 'substituir' | 'acrescentar'
ipcMain.handle('importarPlanilha', resposta(async (arquivo, senha, modo) => {
  exigirAdmin();
  const { denuncias, resumo } = await importarPlanilha(fs.readFileSync(arquivo), senha);
  if (modo === 'previa') return { resumo };
  banco.backup('antes-importar');
  if (modo === 'substituir') {
    const porProtocolo = new Map(banco.banco.denuncias.map((d) => [Modelo.chaveProtocolo(d.protocolo), d]));
    for (const d of denuncias) {
      const velha = porProtocolo.get(Modelo.chaveProtocolo(d.protocolo));
      if (!velha) continue;
      d.id = velha.id;
      if (velha.anexos) d.anexos = velha.anexos;
      if (velha.anexosRemovidos) d.anexosRemovidos = velha.anexosRemovidos;
    }
    banco.banco.denuncias = denuncias;
    tirarDenunciasSumidas(banco.banco, quem());
  } else {
    const existentes = new Set(banco.banco.denuncias.map((d) => Modelo.chaveProtocolo(d.protocolo)));
    let numero = Modelo.proximoNumero(banco.banco.denuncias);
    let n = 0;
    for (const d of denuncias) {
      if (existentes.has(Modelo.chaveProtocolo(d.protocolo))) continue;
      d.numero = numero++;
      d.id = 'd' + d.numero + '-' + Date.now().toString(36);
      banco.banco.denuncias.push(d);
      n++;
    }
    resumo.acrescentadas = n;
  }
  Modelo.completarCadastros(cadastrosAbertos(), banco.banco.denuncias);
  Modelo.definirCadastros(banco.banco.cadastros);
  banco.gravar();
  return { resumo };
}));

ipcMain.handle('exportarExcel', resposta(async (ids) => {
  exigirAberto();
  const hoje = new Date().toISOString().slice(0, 10);
  const r = await dialog.showSaveDialog(janela, {
    title: 'Salvar planilha',
    defaultPath: path.join(app.getPath('documents'), `Protocolo Denúncias ${hoje}.xlsx`),
    filters: [{ name: 'Planilha Excel', extensions: ['xlsx'] }],
  });
  if (r.canceled) return null;
  let lista = banco.banco.denuncias;
  if (Array.isArray(ids)) {
    const s = new Set(ids);
    lista = lista.filter((d) => s.has(d.id));
  }
  await exportarExcel(lista, r.filePath);
  shell.showItemInFolder(r.filePath);
  return r.filePath;
}));

ipcMain.handle('fazerBackup', resposta(() => {
  exigirAberto();
  return banco.backup('manual');
}));

ipcMain.handle('listarBackups', resposta(() => {
  exigirAdmin();
  return banco.listarBackups();
}));

// Restaura denúncias, lixeira e padronizações de uma cópia. Os usuários e senhas atuais continuam.
ipcMain.handle('restaurarBackup', resposta((arquivo, credenciais) => {
  exigirAdmin();
  const copia = banco.lerBackup(arquivo, credenciais || {});
  if (!copia || !Array.isArray(copia.denuncias)) throw new Error('A cópia não tem denúncias.');
  const copiaTemAcoes = Array.isArray(copia.acoes);
  migrarDados(copia);
  banco.backup('antes-restaurar');
  const b = banco.banco;
  b.denuncias = copia.denuncias;
  b.excluidas = copia.excluidas || [];
  b.padronizacao = copia.padronizacao || { ignorados: [] };
  if (copiaTemAcoes) { b.acoes = copia.acoes; b.acoesExcluidas = copia.acoesExcluidas || []; } // cópias antigas (antes da 1.4) não têm ações: as atuais ficam
  b.restauradoEm = { quando: new Date().toISOString(), arquivo: path.basename(arquivo), por: quem() };
  // a lista atual continua; nomes da cópia entram nela (culturas da cópia, pelo id)
  const cadAtual = cadastrosAbertos();
  if (!Array.isArray(cadAtual.culturas)) cadAtual.culturas = [];
  for (const c of (copia.cadastros && copia.cadastros.culturas) || []) if (!cadAtual.culturas.some((x) => x.id === c.id)) cadAtual.culturas.push(c);
  Modelo.completarCadastros(cadAtual, b.denuncias, b.acoes);
  Modelo.definirCadastros(b.cadastros);
  tirarDenunciasSumidas(b, quem());
  banco.gravar();
  return { total: b.denuncias.length };
}));

ipcMain.handle('abrirPasta', resposta(() => shell.openPath(PASTA_DADOS)));

// ---------- atualização automática do programa ----------
const podeAutoAtualizar = () => app.isPackaged;

ipcMain.handle('verificarAtualizacao', resposta(async () => {
  const info = await Atualizador.verificar(VERSAO, net.fetch.bind(net));
  return { ...info, atual: VERSAO, automatica: podeAutoAtualizar() && !!info.pacote };
}));

let atualizando = false;
ipcMain.handle('atualizarAgora', resposta(async () => {
  exigirAberto();
  if (!podeAutoAtualizar()) throw new Error('A atualização automática só funciona no programa instalado.');
  if (atualizando) throw new Error('A atualização já está em andamento.');
  atualizando = true;
  try {
    const info = await Atualizador.verificar(VERSAO, net.fetch.bind(net));
    if (!info.nova) throw new Error('Você já está na versão mais nova.');
    await Atualizador.baixarVersao(info, PASTA_ATUALIZACOES, (recebido, total) => {
      if (janela && !janela.isDestroyed()) janela.webContents.send('progressoAtualizacao', { recebido, total });
    }, net.fetch.bind(net));
    // os dados já estão gravados a cada alteração; reabre o programa, que carrega a versão nova
    banco.fechar();
    sessao = null;
    app.relaunch();
    setTimeout(() => app.quit(), 600);
    return { versao: info.versao };
  } finally {
    atualizando = false;
  }
}));

ipcMain.handle('abrirLink', resposta((url) => {
  if (!/^https?:\/\//i.test(url)) throw new Error('Link inválido.');
  return shell.openExternal(url);
}));
