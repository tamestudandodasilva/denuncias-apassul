'use strict';

const { app, BrowserWindow, ipcMain, dialog, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');
const { Armazenamento } = require('./armazenamento.js');
const { importarPlanilha } = require('./importador.js');
const { exportarExcel } = require('./exportador.js');
const Modelo = require('./app/modelo.js');

app.commandLine.appendSwitch('lang', 'pt-BR');

const PASTA_DADOS = path.join(app.getPath('documents'), 'Denúncias APASSUL');
const banco = new Armazenamento(PASTA_DADOS);
let janela;

function criarJanela() {
  janela = new BrowserWindow({
    width: 1400,
    height: 880,
    minWidth: 1000,
    minHeight: 640,
    title: 'Denúncias APASSUL',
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
}

app.whenReady().then(criarJanela);
app.on('window-all-closed', () => app.quit());

// ---------- utilidades ----------

function exigirAberto() {
  if (!banco.aberto()) throw new Error('O banco está bloqueado. Digite a senha novamente.');
}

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
  parceiros: 'Parceiros fiscalizadores', orgao: 'Órgãos fiscalizadores', denunciado: 'Dados do denunciado',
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
  aberto: banco.aberto(),
  pasta: PASTA_DADOS,
  versao: app.getVersion(),
})));

ipcMain.handle('criarBanco', resposta((senha) => {
  if (!senha || String(senha).length < 6) throw new Error('A senha precisa ter pelo menos 6 caracteres.');
  banco.criar(senha);
  return true;
}));

ipcMain.handle('abrirBanco', resposta((senha) => {
  banco.abrir(senha);
  return true;
}));

ipcMain.handle('bloquear', resposta(() => {
  banco.fechar();
  return true;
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
    reg.historico = [{ quando: agora, usuario: 'Usuário', texto: `Denúncia registrada (situação: ${reg.status})` }];
    lista.push(reg);
  } else {
    const i = lista.findIndex((x) => x.id === reg.id);
    if (i < 0) throw new Error('Denúncia não encontrada.');
    const antes = lista[i];
    if (Modelo.chaveProtocolo(reg.protocolo) !== Modelo.chaveProtocolo(antes.protocolo) && lista.some((x) => x.id !== reg.id && Modelo.chaveProtocolo(x.protocolo) === Modelo.chaveProtocolo(reg.protocolo))) {
      throw new Error(`O protocolo ${reg.protocolo} já existe.`);
    }
    const mudancas = descreverMudancas(antes, reg);
    reg.historico = [...(antes.historico || [])];
    if (mudancas.length) reg.historico.push({ quando: agora, usuario: 'Usuário', texto: 'Alterado: ' + mudancas.join('; ') });
    lista[i] = reg;
  }
  banco.gravar();
  return reg;
}));

ipcMain.handle('excluir', resposta((id) => {
  exigirAberto();
  const lista = banco.banco.denuncias;
  const i = lista.findIndex((x) => x.id === id);
  if (i < 0) throw new Error('Denúncia não encontrada.');
  banco.backup('antes-excluir');
  banco.banco.excluidas = banco.banco.excluidas || [];
  banco.banco.excluidas.push({ ...lista[i], excluidaEm: new Date().toISOString() });
  lista.splice(i, 1);
  banco.gravar();
  return true;
}));

// ---------- Padronização ----------
const CAMPOS_PADRONIZAVEIS = ['denunciado.municipios', 'denunciado.municipio', 'denunciado.localidade',
  'denunciado.nome', 'denunciado.empresa', 'denunciado.cnpj', 'denunciado.contato'];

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
    d.historico.push({ quando: agora, usuario: 'Padronização', texto: item.texto || 'Dados padronizados' });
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
  const r = await dialog.showOpenDialog(janela, {
    title: 'Escolha a planilha de denúncias',
    filters: [{ name: 'Planilhas Excel', extensions: ['xlsx', 'xlsm'] }],
    properties: ['openFile'],
  });
  return r.canceled ? null : r.filePaths[0];
}));

// modo: 'previa' (só lê e resume) | 'substituir' | 'acrescentar'
ipcMain.handle('importarPlanilha', resposta(async (arquivo, senha, modo) => {
  exigirAberto();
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
  banco.gravar();
  return { resumo };
}));

ipcMain.handle('exportarExcel', resposta(async (ids) => {
  exigirAberto();
  const hoje = new Date().toISOString().slice(0, 10);
  const r = await dialog.showSaveDialog(janela, {
    title: 'Salvar planilha',
    defaultPath: path.join(app.getPath('documents'), `Denúncias APASSUL ${hoje}.xlsx`),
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

ipcMain.handle('trocarSenha', resposta((atual, nova) => {
  exigirAberto();
  if (!nova || String(nova).length < 6) throw new Error('A nova senha precisa ter pelo menos 6 caracteres.');
  banco.trocarSenha(atual, nova);
  return true;
}));

ipcMain.handle('fazerBackup', resposta(() => {
  exigirAberto();
  return banco.backup('manual');
}));

ipcMain.handle('abrirPasta', resposta(() => shell.openPath(PASTA_DADOS)));

ipcMain.handle('abrirLink', resposta((url) => {
  if (!/^https?:\/\//i.test(url)) throw new Error('Link inválido.');
  return shell.openExternal(url);
}));
