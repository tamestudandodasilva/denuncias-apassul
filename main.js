'use strict';

const { app, BrowserWindow, ipcMain, dialog, shell, Menu, net } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { Armazenamento, normalizarLogin } = require('./armazenamento.js');
const { importarPlanilha } = require('./importador.js');
const { exportarExcel } = require('./exportador.js');
const Atualizador = require('./atualizador.js');
const Modelo = require('./app/modelo.js');
const Fontes = require('./app/fontes.js');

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
  status: 'Situação', etapa: 'Etapa', protocolo: 'Protocolo', dataRecebimento: 'Data de recebimento',
  formaRecebimento: 'Forma de recebimento', vinculos: 'Vínculos', culturas: 'Culturas',
  investigacaoPrivada: 'Investigação privada', proximaAcao: 'Próxima ação', dataProximaAcao: 'Data da próxima ação',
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
function migrarDados(b) {
  b.migracoes = b.migracoes || {};
  let mudou = false;
  if (!b.migracoes.cpfSeparado) {
    const agora = new Date().toISOString();
    for (const d of b.denuncias || []) {
      if (d.denunciado.cpf === undefined) { d.denunciado.cpf = ''; }
      if (Modelo.moverDocumentos(d.denunciado)) {
        d.historico = d.historico || [];
        d.historico.push({ quando: agora, usuario: 'Sistema', texto: 'CPF passou para o campo próprio (estava junto com o CNPJ)' });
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
        d.historico = d.historico || [];
        d.historico.push({ quando: agora, usuario: 'Sistema', texto: `Órgãos padronizados: “${antes}” → “${d.orgao.orgaos || '(nenhum)'}”${d.orgao.operacao ? ` · operação: ${d.orgao.operacao}` : ''}` });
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
        d.historico = d.historico || [];
        d.historico.push({ quando: agora, usuario: 'Sistema', texto: `Parceiros separados em blocos: ${d.parceiros.map((x) => x.parceiro || '(sem nome)').join(', ')} (antes: “${antes.status || ''}”)` });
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
        d.historico = d.historico || [];
        d.historico.push({ quando: agora, usuario: 'Sistema', texto: `Órgãos separados em blocos: ${d.orgaos.map((x) => x.orgao || '(sem nome)').join(', ')}` });
      }
    }
    b.migracoes.orgaosBlocos = true;
    mudou = true;
  }
  if (!b.migracoes.andamentoRetirado) {
    const agora = new Date().toISOString();
    for (const d of b.denuncias || []) {
      const movido = Modelo.retirarAndamento(d);
      if (movido) {
        d.historico = d.historico || [];
        d.historico.push({ quando: agora, usuario: 'Sistema', texto: `Bloco “Andamento” retirado da ficha; passado para Observações gerais: ${movido}` });
      }
    }
    b.migracoes.andamentoRetirado = true;
    mudou = true;
  }
  if (!b.cadastros) {
    b.cadastros = Modelo.cadastrosPadrao();
    mudou = true;
  }
  if (!Array.isArray(b.acoes)) {
    b.acoes = [];
    mudou = true;
  }
  if (Modelo.completarCadastros(b.cadastros, b.denuncias)) mudou = true;
  Modelo.definirCadastros(b.cadastros);
  return mudou;
}

function bancoNovo() {
  return { versao: 2, criadoEm: new Date().toISOString(), denuncias: [], acoes: [], usuarios: [], migracoes: { cpfSeparado: true, orgaos: true, parceirosLista: true, orgaosBlocos: true, andamentoRetirado: true }, cadastros: Modelo.cadastrosPadrao() };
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
    delete reg.fontesPublicas;
    reg.historico = [{ quando: agora, usuario: quem(), texto: `Denúncia registrada (situação: ${reg.status})` }];
    lista.push(reg);
  } else {
    const i = lista.findIndex((x) => x.id === reg.id);
    if (i < 0) throw new Error('Denúncia não encontrada.');
    const antes = lista[i];
    if (Modelo.chaveProtocolo(reg.protocolo) !== Modelo.chaveProtocolo(antes.protocolo) && lista.some((x) => x.id !== reg.id && Modelo.chaveProtocolo(x.protocolo) === Modelo.chaveProtocolo(reg.protocolo))) {
      throw new Error(`O protocolo ${reg.protocolo} já existe.`);
    }
    // o resultado das consultas em fontes públicas é gravado só pelo processo principal
    if (antes.fontesPublicas) reg.fontesPublicas = antes.fontesPublicas; else delete reg.fontesPublicas;
    const mudancas = descreverMudancas(antes, reg);
    reg.historico = [...(antes.historico || [])];
    if (mudancas.length) reg.historico.push({ quando: agora, usuario: quem(), texto: 'Alterado: ' + mudancas.join('; ') });
    lista[i] = reg;
  }
  banco.gravar();
  return reg;
}));

// ---------- fontes públicas ----------
// Só o termo consultado (CNPJ, nome, empresa) sai do computador; nada da denúncia é enviado.
const UA_FONTES = { 'User-Agent': 'protocolo-denuncias' };

// GET com tempo limite. Devolve { status, json } ou { erro } (sem internet, fora do ar)
async function buscarJson(url, cabecalhos = {}) {
  let r;
  try {
    r = await net.fetch(url, { headers: { Accept: 'application/json', ...UA_FONTES, ...cabecalhos }, signal: AbortSignal.timeout(25000) });
  } catch {
    return { erro: 'Sem resposta da consulta (sem internet ou serviço fora do ar). Tente de novo mais tarde.' };
  }
  if (r.status === 429) return { status: 429, erro: 'Muitas consultas seguidas. Espere um minuto e tente de novo.' };
  if (r.status === 401 || r.status === 403) return { status: r.status, erro: 'A consulta recusou o acesso (confira a chave).' };
  if (!r.ok) return { status: r.status, erro: `A consulta não respondeu agora (HTTP ${r.status}). Tente de novo mais tarde.` };
  try { return { status: r.status, json: await r.json() }; } catch { return { status: r.status, erro: Fontes.AVISO_FORMATO }; }
}

async function consultarCnpj(dg) {
  const e = { cnpj: dg, fonte: Fontes.FONTE_CNPJ, consultadoEm: new Date().toISOString() };
  const r = await buscarJson(Fontes.URL_CNPJ(dg));
  if (r.json) {
    try { return { ...e, dados: Fontes.resumirCnpj(r.json) }; } catch { /* tenta a reserva */ }
  }
  // primeira fonte falhou: tenta a segunda (OpenCNPJ)
  const r2 = await buscarJson(Fontes.URL_CNPJ_RESERVA(dg));
  if (r2.json) {
    try { return { ...e, fonte: Fontes.FONTE_CNPJ_RESERVA, dados: Fontes.resumirCnpjReserva(r2.json) }; } catch { /* formato inesperado */ }
  }
  if (r.status === 404 && (r2.status === 404 || !r2.json)) return { ...e, erro: 'CNPJ não encontrado na Receita Federal.' };
  return { ...e, erro: r.erro || Fontes.AVISO_FORMATO };
}

async function consultarDiarios(t) {
  const q = `"${t.termo}"`;
  let ultimo = null;
  for (const url of Fontes.URLS_DIARIOS) {
    const r = await buscarJson(url(q));
    if (r.json) {
      try { return { ...t, ...Fontes.lerDiarios(t.termo, r.json) }; } catch { ultimo = Fontes.AVISO_FORMATO; continue; }
    }
    ultimo = r.erro;
  }
  return { ...t, itens: [], erro: ultimo || Fontes.AVISO_FORMATO };
}

async function consultarSancoes(dg, chave) {
  const itens = [];
  for (const cadastro of ['ceis', 'cnep']) {
    const r = await buscarJson(Fontes.URL_SANCOES(cadastro, dg), { 'chave-api-dados': chave });
    if (!r.json) return { cnpj: dg, itens: [], erro: r.erro };
    try { itens.push(...Fontes.lerSancoes(cadastro, dg, r.json)); } catch { return { cnpj: dg, itens: [], erro: Fontes.AVISO_FORMATO }; }
  }
  return { cnpj: dg, itens };
}

const configFontes = () => {
  const b = banco.banco;
  if (!b.configFontes) b.configFontes = {};
  return b.configFontes;
};

ipcMain.handle('lerConfigFontes', resposta(() => {
  exigirAberto();
  return { temChaveTransparencia: !!configFontes().chaveTransparencia, linkChave: Fontes.URL_CHAVE_TRANSPARENCIA };
}));

ipcMain.handle('salvarConfigFontes', resposta(({ chaveTransparencia } = {}) => {
  exigirAdmin();
  const c = String(chaveTransparencia || '').trim();
  if (c && !/^[A-Za-z0-9_-]{16,80}$/.test(c)) throw new Error('Essa chave não parece válida. Copie exatamente como veio no e-mail do Portal da Transparência.');
  if (c) configFontes().chaveTransparencia = c; else delete configFontes().chaveTransparencia;
  banco.gravar();
  return { temChaveTransparencia: !!c };
}));

let consultandoFontes = false;
// todos = false: só o que ainda não foi consultado (busca automática ao salvar)
ipcMain.handle('buscarFontes', resposta(async (id, { todos = false } = {}) => {
  exigirAberto();
  if (consultandoFontes) throw new Error('Já há uma consulta em andamento. Aguarde.');
  const achar = () => banco.banco.denuncias.find((x) => x.id === id);
  const d = achar();
  if (!d) throw new Error('Denúncia não encontrada.');
  const { cnpjs } = Fontes.documentosDa(d);
  const fp0 = d.fontesPublicas || {};
  const antes = fp0.empresas || [];
  const pedir = todos ? cnpjs : cnpjs.filter((c) => !antes.some((e) => e.cnpj === c));
  const extras = todos || !fp0.diarios || pedir.length > 0;
  if (!pedir.length && !extras) return { denuncia: d, consultados: 0, encontrados: 0 };
  const chave = configFontes().chaveTransparencia;
  consultandoFontes = true;
  const novos = [];
  let diarios = null;
  let sancoes = null;
  try {
    for (const c of pedir.slice(0, 10)) novos.push(await consultarCnpj(c));
    if (extras) {
      // a razão social recém-consultada também entra na pesquisa dos diários
      const prov = { ...d, fontesPublicas: { ...fp0, empresas: [...novos, ...antes.filter((e) => !novos.some((n) => n.cnpj === e.cnpj))] } };
      const termos = Fontes.termosDiarios(prov);
      diarios = { consultadoEm: new Date().toISOString(), termos: [] };
      for (const t of termos) diarios.termos.push(await consultarDiarios(t));
      sancoes = { consultadoEm: new Date().toISOString(), porCnpj: [] };
      if (!chave) sancoes.semChave = true;
      else for (const c of cnpjs.slice(0, 10)) sancoes.porCnpj.push(await consultarSancoes(c, chave));
    }
  } finally { consultandoFontes = false; }
  if (!sessao || !banco.aberto()) throw new Error('A sessão foi encerrada. Entre novamente.');
  const atual = achar(); // pode ter sido salva enquanto consultava
  if (!atual) throw new Error('Denúncia não encontrada.');
  const fp = atual.fontesPublicas || {};
  const anteriores = fp.empresas || [];
  // um resultado por CNPJ; se a nova consulta falhou, mantém o resultado bom anterior
  const empresas = Fontes.documentosDa(atual).cnpjs.map((c) => {
    const n = novos.find((e) => e.cnpj === c);
    const v = anteriores.find((e) => e.cnpj === c);
    if (n && (n.dados || !v || !v.dados)) return n;
    return v || null;
  }).filter(Boolean);
  const agora = new Date().toISOString();
  atual.fontesPublicas = { ...fp, empresas, consultadoEm: agora, por: quem() };
  if (diarios) atual.fontesPublicas.diarios = diarios;
  if (sancoes) atual.fontesPublicas.sancoes = sancoes;
  const partes = [];
  if (novos.length) partes.push(`Receita Federal: ${novos.filter((e) => e.dados).length} de ${novos.length} CNPJ`);
  // contagens só do que respondeu; o que falhou aparece como "sem resposta", nunca como zero
  const contar = (lista, rot) => {
    const ok = lista.filter((x) => !x.erro);
    if (!lista.length) return null;
    if (!ok.length) return `${rot}: sem resposta`;
    return `${rot}: ${ok.reduce((s, x) => s + (x.itens || []).length, 0)}${ok.length < lista.length ? ` (${lista.length - ok.length} sem resposta)` : ''}`;
  };
  if (diarios) partes.push(contar(diarios.termos, 'menções em diários oficiais'));
  if (sancoes && !sancoes.semChave) partes.push(contar(sancoes.porCnpj, 'sanções'));
  if (sancoes && sancoes.semChave) partes.push('sanções: sem chave');
  atual.historico = [...(atual.historico || []), { quando: agora, usuario: quem(), texto: `Consulta em fontes públicas (${partes.filter(Boolean).join("; ")})` }];
  banco.gravar();
  const falhas = novos.filter((e) => !e.dados).length + (diarios ? diarios.termos.filter((t) => t.erro).length : 0) + (sancoes ? sancoes.porCnpj.filter((x) => x.erro).length : 0);
  return { denuncia: atual, consultados: novos.length + (diarios ? diarios.termos.length : 0), encontrados: novos.filter((e) => e.dados).length, falhas };
}));

// Relatório das fontes públicas em PDF (o arquivo gerado não tem senha)
ipcMain.handle('relatorioFontes', resposta(async (id) => {
  exigirAberto();
  const d = banco.banco.denuncias.find((x) => x.id === id);
  if (!d) throw new Error('Denúncia não encontrada.');
  const html = Fontes.htmlRelatorio(d, { emitidoPor: quem(), versao: VERSAO });
  const nome = `Fontes públicas - Denúncia ${String(d.protocolo || d.numero).replace(/[\\/:*?"<>|]+/g, '-')}.pdf`;
  const r = await dialog.showSaveDialog(janela, { title: 'Salvar relatório das fontes públicas', defaultPath: path.join(app.getPath('documents'), nome), filters: [{ name: 'PDF', extensions: ['pdf'] }] });
  if (r.canceled || !r.filePath) return null;
  const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false, contextIsolation: true } });
  try {
    await w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
    const pdf = await w.webContents.printToPDF({ pageSize: 'A4', printBackground: true });
    fs.writeFileSync(r.filePath, pdf);
  } finally { w.destroy(); }
  return r.filePath;
}));

// ---------- cadastro de órgãos e parceiros ----------
const TIPOS_CADASTRO = { orgaos: 'órgão', parceiros: 'parceiro' };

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
  if (!nome) throw new Error(`Informe o nome do ${um}.`);
  if (nome.length > 40) throw new Error('Use um nome curto (até 40 letras). O nome completo vai no campo próprio.');
  if (/[|:]/.test(nome)) throw new Error('O nome não pode ter os sinais | ou :');
  const repetido = lista.find((x) => x.id !== item.id && Modelo.chaveNome(x.nome) === Modelo.chaveNome(nome));
  if (repetido) throw new Error(`Já existe o ${um} “${repetido.nome}”.`);
  const limpo = {};
  for (const k of Modelo.CAMPOS_CADASTRO) limpo[k] = String(item[k] || '').trim().slice(0, 2000);
  limpo.nome = nome;
  const agora = new Date().toISOString();
  let reg;
  if (item.id) {
    reg = lista.find((x) => x.id === item.id);
    if (!reg) throw new Error(`${um} não encontrado.`);
    if (reg.nome !== nome) {
      // renomear: troca o nome em todas as denúncias que o usam
      banco.backup('antes-renomear');
      const chave = Modelo.CHAVE_BLOCO[tipo];
      for (const d of banco.banco.denuncias) {
        const blocos = (d[tipo] || []).filter((x) => x[chave] === reg.nome);
        if (!blocos.length) continue;
        blocos.forEach((x) => { x[chave] = nome; });
        d.historico = d.historico || [];
        d.historico.push({ quando: agora, usuario: quem(), texto: `${um === 'órgão' ? 'Órgão' : 'Parceiro'} renomeado no cadastro: “${reg.nome}” → “${nome}”` });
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
  const usos = banco.banco.denuncias.filter((d) => (d[tipo] || []).some((x) => x[chave] === nome)).length;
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
  lista.splice(i, 1);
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
  culturas: 'Culturas', culturasOutras: 'Outras culturas', prazo: 'Prazo', casos: 'Situação dos casos', etapas: 'Linha do tempo',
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
    culturasOutras: texto(a.culturasOutras, 120),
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

function registrarNaAcao(a, txt) {
  a.historico = a.historico || [];
  a.historico.push({ quando: new Date().toISOString(), usuario: quem(), texto: txt });
}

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
    d.historico = d.historico || [];
    d.historico.push({ quando: agora, usuario: quem(), texto: txt });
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

ipcMain.handle('anexarArquivos', resposta(async (id) => {
  exigirAberto();
  acharAcao(id);
  const r = await dialog.showOpenDialog(janela, {
    title: 'Escolha os arquivos ou fotos da ação',
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: 'Fotos, documentos e planilhas', extensions: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'heic', 'bmp', 'pdf', 'doc', 'docx', 'xls', 'xlsx', 'csv', 'txt', 'odt', 'ods', 'ppt', 'pptx', 'zip', 'mp4', 'mov', 'mp3', 'ogg', 'opus', 'm4a'] },
      { name: 'Todos os arquivos', extensions: ['*'] },
    ],
  });
  if (r.canceled || !r.filePaths.length) return { acao: acharAcao(id), grandes: [] };
  const grandes = [];
  const novos = [];
  for (const arq of r.filePaths) {
    const st = fs.statSync(arq);
    if (st.size > LIMITE_ANEXO) { grandes.push(path.basename(arq)); continue; }
    const anexo = {
      id: 'x' + crypto.randomBytes(8).toString('hex'),
      nome: path.basename(arq).slice(0, 200),
      tamanho: st.size,
      tipo: path.extname(arq).slice(1).toLowerCase().slice(0, 10),
      quando: new Date().toISOString(),
      por: quem(),
    };
    banco.gravarAnexo(anexo.id, fs.readFileSync(arq));
    novos.push(anexo);
  }
  const a = acharAcao(id); // pode ter mudado enquanto a janela de escolha estava aberta
  if (novos.length) {
    a.anexos = [...(a.anexos || []), ...novos];
    registrarNaAcao(a, `Anexado: ${novos.map((x) => x.nome).join(', ')}`);
    a.atualizadoEm = new Date().toISOString();
    banco.gravar();
  }
  return { acao: a, grandes };
}));

ipcMain.handle('abrirAnexo', resposta(async (id, anexoId) => {
  exigirAberto();
  const anexo = (acharAcao(id).anexos || []).find((x) => x.id === anexoId);
  if (!anexo) throw new Error('Anexo não encontrado.');
  const pasta = path.join(PASTA_ABERTOS, anexo.id);
  fs.mkdirSync(pasta, { recursive: true });
  const destino = path.join(pasta, anexo.nome.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_') || 'anexo');
  fs.writeFileSync(destino, banco.lerAnexo(anexo.id));
  const erro = await shell.openPath(destino);
  if (erro) throw new Error('O Windows não conseguiu abrir este arquivo: ' + erro);
  return true;
}));

ipcMain.handle('removerAnexo', resposta((id, anexoId) => {
  exigirAberto();
  const a = acharAcao(id);
  const i = (a.anexos || []).findIndex((x) => x.id === anexoId);
  if (i < 0) throw new Error('Anexo não encontrado.');
  const [tirado] = a.anexos.splice(i, 1);
  a.anexosRemovidos = [...(a.anexosRemovidos || []), { ...tirado, removidoEm: new Date().toISOString(), removidoPor: quem() }];
  registrarNaAcao(a, `Anexo removido: ${tirado.nome}`);
  a.atualizadoEm = new Date().toISOString();
  banco.gravar();
  return a;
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
    d.historico = d.historico || [];
    d.historico.push({ quando: agora, usuario: quem() + ' (padronização)', texto: item.texto || 'Dados padronizados' });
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

ipcMain.handle('escolherPlanilha', resposta(async () => {
  exigirAdmin();
  const r = await dialog.showOpenDialog(janela, {
    title: 'Escolha a planilha de denúncias',
    filters: [{ name: 'Planilhas Excel', extensions: ['xlsx', 'xlsm'] }],
    properties: ['openFile'],
  });
  return r.canceled ? null : r.filePaths[0];
}));

// modo: 'previa' (só lê e resume) | 'substituir' | 'acrescentar'
ipcMain.handle('importarPlanilha', resposta(async (arquivo, senha, modo) => {
  exigirAdmin();
  const { denuncias, resumo } = await importarPlanilha(fs.readFileSync(arquivo), senha);
  if (modo === 'previa') return { resumo };
  banco.backup('antes-importar');
  if (modo === 'substituir') {
    banco.banco.denuncias = denuncias;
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
  Modelo.completarCadastros(cadastrosAbertos(), b.denuncias); // a lista atual continua; nomes da cópia entram nela
  Modelo.definirCadastros(b.cadastros);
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
