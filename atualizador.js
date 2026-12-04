// Atualização automática do PROGRAMA (nunca mexe nos dados, que ficam em Documentos).
//
// Não substitui arquivos da pasta do programa (o Windows bloqueia arquivos em uso e antivírus
// desconfiam de scripts que trocam .exe). Em vez disso:
// 1. Pergunta ao GitHub qual é a versão mais nova publicada no repositório público de versões.
// 2. Baixa só o "app.asar" da versão nova (o código do programa) e confere a soma SHA-256.
// 3. Guarda em %APPDATA%\Protocolo Denúncias\atualizacoes\<versão>\app.asar e reabre o programa.
// 4. Ao abrir, inicio.js carrega a versão mais nova guardada. Se ela não chegar a abrir a janela,
//    na próxima vez é marcada como ruim e o programa volta para a anterior sozinho.
'use strict';

const path = require('path');
const os = require('os');
const crypto = require('crypto');
const fs = require('fs'); // no Electron, lê dentro de arquivos .asar
let ofs; // "original-fs": trata .asar como arquivo comum (gravar, renomear, apagar)
try { ofs = require('original-fs'); } catch { ofs = fs; }

const REPO_VERSOES = 'tamestudandodasilva/protocolo-denuncias-versoes';
const API = process.env.PROTOCOLO_API_VERSOES || `https://api.github.com/repos/${REPO_VERSOES}/releases/latest`;
const PAGINA = `https://github.com/${REPO_VERSOES}/releases/latest`;
const RE_VERSAO = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;
const RE_PACOTE = /^Protocolo-Denuncias-app-v[\d.]+\.asar$/;

// "1.10.0" > "1.9.3"
function maisNova(a, b) {
  const pa = String(a).replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b).replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
  return false;
}

const electronPedido = (pkg) => String((pkg.devDependencies || {}).electron || '').replace(/^[\^~=v]/, '');

const UA = { 'User-Agent': 'protocolo-denuncias' };

async function verificar(versaoAtual, buscar = fetch) {
  let r;
  try {
    r = await buscar(API, { headers: { Accept: 'application/vnd.github+json', ...UA } });
  } catch (err) {
    // a API não respondeu: tenta pela página antes de desistir
    return verificarPelaPagina(versaoAtual, buscar);
  }
  if (r.status === 404) return { nova: false, motivo: 'Ainda não há versões publicadas.' };
  // 403/429 = a API limitou as consultas (60 por hora por conexão); 5xx = instabilidade.
  // A página de versões não tem esse limite: segue por ela, sem a pessoa perceber.
  if (r.status === 403 || r.status === 429 || r.status >= 500) return verificarPelaPagina(versaoAtual, buscar);
  if (!r.ok) throw new Error(`Não consegui consultar as atualizações (HTTP ${r.status}).`);
  const rel = await r.json();
  const versao = String(rel.tag_name || '').replace(/^v/, '');
  if (!RE_VERSAO.test(versao)) return { nova: false, motivo: 'A versão publicada não tem número válido.' };
  const ativos = rel.assets || [];
  const asar = ativos.find((a) => RE_PACOTE.test(a.name));
  const soma = asar && ativos.find((a) => a.name === asar.name + '.sha256');
  return {
    nova: maisNova(versao, versaoAtual),
    versao,
    publicadaEm: rel.published_at,
    // sem o pacote (versões antigas), só dá para baixar o .zip pela página
    pacote: asar && soma ? { url: asar.browser_download_url, tamanho: asar.size, nome: asar.name, somaUrl: soma.browser_download_url } : null,
    pagina: PAGINA,
  };
}

// Plano B: o feed github.com/<repo>/releases.atom (sem o limite da API) lista as versões,
// a mais nova primeiro. Os nomes dos arquivos de cada versão são fixos, então dá para
// montar os links direto. (O net.fetch do Electron não informa o endereço final de um
// redirecionamento, por isso não dá para usar o /releases/latest.)
const FEED = `https://github.com/${REPO_VERSOES}/releases.atom`;
async function verificarPelaPagina(versaoAtual, buscar) {
  let r;
  try {
    r = await buscar(FEED, { headers: { Accept: 'application/atom+xml', ...UA } });
  } catch (err) {
    throw new Error('Não foi possível falar com o GitHub agora (sem internet?).');
  }
  if (!r.ok) throw new Error(`Não consegui consultar as atualizações (HTTP ${r.status}).`);
  const xml = await r.text();
  const entrada = xml.split('<entry>')[1] || '';
  const m = entrada.match(/\/releases\/tag\/v?([0-9][^"'<\s/]*)/);
  if (!m) return { nova: false, motivo: 'Ainda não há versões publicadas.', pagina: PAGINA };
  const versao = decodeURIComponent(m[1]);
  if (!RE_VERSAO.test(versao)) return { nova: false, motivo: 'A versão publicada não tem número válido.', pagina: PAGINA };
  const info = { nova: maisNova(versao, versaoAtual), versao, publicadaEm: null, pacote: null, pagina: PAGINA };
  if (!info.nova) return info;
  // confere se a versão tem o pacote de atualização automática (e pega o tamanho)
  const base = `https://github.com/${REPO_VERSOES}/releases/download/v${versao}/`;
  const nome = `Protocolo-Denuncias-app-v${versao}.asar`;
  try {
    const [ra, rs] = await Promise.all([
      buscar(base + nome, { method: 'HEAD', headers: UA }),
      buscar(base + nome + '.sha256', { method: 'HEAD', headers: UA }),
    ]);
    if (ra.ok && rs.ok) info.pacote = { url: base + nome, tamanho: Number(ra.headers.get('content-length')) || 0, nome, somaUrl: base + nome + '.sha256' };
  } catch { /* sem o pacote: oferece a página para baixar o .zip */ }
  return info;
}

async function baixar(url, destino, aoProgredir, buscar) {
  const r = await buscar(url, { headers: { 'User-Agent': 'protocolo-denuncias' } });
  if (!r.ok || !r.body) throw new Error(`Falha ao baixar (HTTP ${r.status}).`);
  const total = Number(r.headers.get('content-length')) || 0;
  const hash = crypto.createHash('sha256');
  const saida = ofs.createWriteStream(destino);
  let recebido = 0;
  let ultimo = 0;
  try {
    for await (const pedaco of r.body) {
      const b = Buffer.from(pedaco);
      hash.update(b);
      recebido += b.length;
      if (!saida.write(b)) await new Promise((ok) => saida.once('drain', ok));
      if (aoProgredir && Date.now() - ultimo > 250) { ultimo = Date.now(); aoProgredir(recebido, total); }
    }
  } finally {
    await new Promise((ok) => saida.end(ok));
  }
  if (aoProgredir) aoProgredir(recebido, total);
  return hash.digest('hex');
}

// Baixa e confere a versão nova. Depois disso basta reabrir o programa.
async function baixarVersao(info, pastaAtualizacoes, aoProgredir, buscar = fetch) {
  if (!info.pacote) throw new Error('Esta versão precisa ser baixada pela página (arquivo .zip).');
  if (!RE_VERSAO.test(info.versao)) throw new Error('Número de versão inválido.');
  const dir = path.join(pastaAtualizacoes, info.versao);
  ofs.rmSync(dir, { recursive: true, force: true });
  ofs.mkdirSync(dir, { recursive: true });
  try {
    const rs = await buscar(info.pacote.somaUrl, { headers: { 'User-Agent': 'protocolo-denuncias' } });
    if (!rs.ok) throw new Error('Não consegui baixar a soma de conferência.');
    const esperado = (await rs.text()).trim().split(/\s+/)[0].toLowerCase();
    const temp = path.join(dir, 'app.asar.baixando');
    const obtido = await baixar(info.pacote.url, temp, aoProgredir, buscar);
    if (!/^[0-9a-f]{64}$/.test(esperado) || esperado !== obtido) throw new Error('O arquivo baixado não confere (download corrompido). Nada foi alterado; tente de novo.');
    const arq = path.join(dir, 'app.asar');
    ofs.renameSync(temp, arq);
    const pkg = lerPacote(arq);
    if (!pkg || pkg.version !== info.versao) throw new Error('O pacote baixado não é a versão esperada.');
    const pedido = electronPedido(pkg);
    if (pedido && process.versions.electron && pedido !== process.versions.electron) {
      throw new Error('Esta versão precisa ser instalada pela página (baixe o .zip novo). A atualização automática não serve para ela.');
    }
    ofs.writeFileSync(path.join(dir, 'ok'), info.versao);
    return { versao: info.versao, arquivo: arq };
  } catch (err) {
    try { ofs.rmSync(dir, { recursive: true, force: true }); } catch { /* */ }
    throw err;
  }
}

function lerPacote(arqAsar) {
  try { return JSON.parse(fs.readFileSync(path.join(arqAsar, 'package.json'), 'utf8')); } catch { return null; }
}

// ---------- ao abrir o programa (usado por inicio.js) ----------

// Escolhe a versão a carregar: a mais nova entre as baixadas que seja mais nova que a do .zip,
// esteja completa ("ok"), não tenha falhado antes e sirva para este Electron.
// Devolve o caminho do app.asar ou null (= usar a que veio no .zip).
function escolherVersao(pastaAtualizacoes, versaoEmbutida) {
  let nomes;
  try { nomes = ofs.readdirSync(pastaAtualizacoes); } catch { return null; }
  const candidatas = [];
  for (const v of nomes) {
    const dir = path.join(pastaAtualizacoes, v);
    if (!RE_VERSAO.test(v) || !maisNova(v, versaoEmbutida)) {
      // o .zip instalado já é igual ou mais novo: a cópia baixada não serve mais
      try { ofs.rmSync(dir, { recursive: true, force: true }); } catch { /* em uso */ }
      continue;
    }
    if (!ofs.existsSync(path.join(dir, 'ok')) || ofs.existsSync(path.join(dir, 'ruim'))) continue;
    candidatas.push(v);
  }
  candidatas.sort((a, b) => (maisNova(a, b) ? -1 : 1));
  for (const v of candidatas) {
    const dir = path.join(pastaAtualizacoes, v);
    const arq = path.join(dir, 'app.asar');
    const pkg = lerPacote(arq);
    const pedido = pkg && electronPedido(pkg);
    if (!pkg || pkg.version !== v || (pedido && process.versions.electron && pedido !== process.versions.electron)) {
      marcarRuim(dir, 'pacote inválido para este programa');
      continue;
    }
    // abriu da última vez e não chegou a mostrar a janela: não tenta de novo
    if (ofs.existsSync(path.join(dir, 'tentando'))) {
      marcarRuim(dir, 'não abriu');
      continue;
    }
    try { ofs.writeFileSync(path.join(dir, 'tentando'), new Date().toISOString()); } catch { /* */ }
    return arq;
  }
  return null;
}

function marcarRuim(dir, motivo) {
  try { ofs.writeFileSync(path.join(dir, 'ruim'), `${new Date().toISOString()} ${motivo}`); } catch { /* */ }
}

// Chamado quando a janela abriu: a versão em uso deu certo.
// Também apaga versões baixadas mais antigas que ela.
function confirmarInicio(dirDoMain, pastaAtualizacoes) {
  const rel = path.relative(pastaAtualizacoes, dirDoMain);
  const partes = rel.split(path.sep);
  if (rel.startsWith('..') || partes.length !== 2 || partes[1] !== 'app.asar' || !RE_VERSAO.test(partes[0])) return null;
  const atual = partes[0];
  try { ofs.rmSync(path.join(pastaAtualizacoes, atual, 'tentando'), { force: true }); } catch { /* */ }
  try {
    for (const v of ofs.readdirSync(pastaAtualizacoes)) {
      if (RE_VERSAO.test(v) && maisNova(atual, v)) ofs.rmSync(path.join(pastaAtualizacoes, v), { recursive: true, force: true });
    }
  } catch { /* */ }
  return atual;
}

// Restos do método antigo (1.2.0 a 1.2.2), que baixava o .zip inteiro para a pasta temporária
function limparTemporarios() {
  try {
    const tmp = os.tmpdir();
    for (const n of ofs.readdirSync(tmp)) {
      if (!n.startsWith('protocolo-denuncias-')) continue;
      const p = path.join(tmp, n);
      try {
        if (Date.now() - ofs.statSync(p).mtimeMs > 60 * 60 * 1000) ofs.rmSync(p, { recursive: true, force: true });
      } catch { /* */ }
    }
  } catch { /* */ }
}

// %APPDATA%\Protocolo Denúncias\atualizacoes (fixo, independente da pasta interna do Chromium)
const pastaAtualizacoes = (app) => path.join(app.getPath('appData'), 'Protocolo Denúncias', 'atualizacoes');

module.exports = { pastaAtualizacoes, verificar, verificarPelaPagina, baixarVersao, escolherVersao, confirmarInicio, limparTemporarios, maisNova, lerPacote, REPO_VERSOES, PAGINA };
