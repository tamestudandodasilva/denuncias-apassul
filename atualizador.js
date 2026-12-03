// Atualização automática do PROGRAMA (nunca mexe nos dados, que ficam em Documentos).
//
// 1. Pergunta ao GitHub qual é a versão mais nova publicada no repositório público de versões.
// 2. Baixa o .zip e confere a soma SHA-256 publicada junto.
// 3. Descompacta numa pasta temporária (tar.exe, que vem no Windows 10 e 11).
// 4. Um pequeno script do PowerShell espera o programa fechar, copia os arquivos novos por cima
//    da pasta do programa e abre a versão nova.
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn, execFile } = require('child_process');

const REPO_VERSOES = 'tamestudandodasilva/protocolo-denuncias-versoes';
const API = `https://api.github.com/repos/${REPO_VERSOES}/releases/latest`;

// "1.10.0" > "1.9.3"
function maisNova(a, b) {
  const pa = String(a).replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b).replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
  return false;
}

async function verificar(versaoAtual, buscar = fetch) {
  const r = await buscar(API, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'protocolo-denuncias' } });
  if (r.status === 404) return { nova: false, motivo: 'Ainda não há versões publicadas.' };
  if (!r.ok) throw new Error(`Não consegui consultar as atualizações (HTTP ${r.status}).`);
  const rel = await r.json();
  const versao = String(rel.tag_name || '').replace(/^v/, '');
  const zip = (rel.assets || []).find((a) => /^Protocolo-Denuncias-Windows-v.*\.zip$/.test(a.name));
  const soma = (rel.assets || []).find((a) => a.name === (zip && zip.name + '.sha256'));
  if (!versao || !zip || !soma) return { nova: false, motivo: 'A versão publicada está incompleta.' };
  return {
    nova: maisNova(versao, versaoAtual),
    versao,
    notas: String(rel.body || '').slice(0, 4000),
    publicadaEm: rel.published_at,
    zip: { url: zip.browser_download_url, tamanho: zip.size, nome: zip.name },
    somaUrl: soma.browser_download_url,
  };
}

async function baixar(url, destino, aoProgredir, buscar = fetch) {
  const r = await buscar(url, { headers: { 'User-Agent': 'protocolo-denuncias' } });
  if (!r.ok || !r.body) throw new Error(`Falha ao baixar (HTTP ${r.status}).`);
  const total = Number(r.headers.get('content-length')) || 0;
  const hash = crypto.createHash('sha256');
  const saida = fs.createWriteStream(destino);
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

function rodar(cmd, args) {
  return new Promise((ok, falha) => execFile(cmd, args, { windowsHide: true, maxBuffer: 1 << 20 }, (err, _o, e) => (err ? falha(new Error(String(e || err.message).trim())) : ok())));
}

// Pasta do programa: onde está o .exe. Precisa ser gravável (ex.: C:\Protocolo Denúncias).
function pastaDoPrograma() {
  return path.dirname(process.execPath);
}

function podeGravar(pasta) {
  try {
    const t = path.join(pasta, `.teste-atualizacao-${process.pid}`);
    fs.writeFileSync(t, '');
    fs.unlinkSync(t);
    return true;
  } catch {
    return false;
  }
}

// Baixa, confere e prepara. Devolve a pasta com a versão nova já descompactada.
async function preparar(info, aoProgredir, buscar = fetch) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'protocolo-denuncias-'));
  const arqZip = path.join(tmp, 'novo.zip');
  const rs = await buscar(info.somaUrl, { headers: { 'User-Agent': 'protocolo-denuncias' } });
  if (!rs.ok) throw new Error('Não consegui baixar a soma de conferência.');
  const esperado = (await rs.text()).trim().split(/\s+/)[0].toLowerCase();
  const obtido = await baixar(info.zip.url, arqZip, aoProgredir, buscar);
  if (!/^[0-9a-f]{64}$/.test(esperado) || esperado !== obtido) {
    fs.rmSync(tmp, { recursive: true, force: true });
    throw new Error('O arquivo baixado não confere (download corrompido). Nada foi alterado; tente de novo.');
  }
  try {
    return await descompactar(tmp, arqZip);
  } catch (err) {
    fs.rmSync(tmp, { recursive: true, force: true });
    throw err;
  }
}

async function descompactar(tmp, arqZip) {
  const destino = path.join(tmp, 'novo');
  fs.mkdirSync(destino);
  // tar.exe do Windows (bsdtar) lê .zip; se faltar, usa o PowerShell
  try {
    await rodar(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe'), ['-xf', arqZip, '-C', destino]);
  } catch {
    await rodar('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `Expand-Archive -LiteralPath '${arqZip.replace(/'/g, "''")}' -DestinationPath '${destino.replace(/'/g, "''")}' -Force`]);
  }
  fs.unlinkSync(arqZip);
  // dentro do zip há uma pasta "Protocolo Denúncias"
  const sub = fs.readdirSync(destino).map((n) => path.join(destino, n)).find((p) => fs.statSync(p).isDirectory() && fs.readdirSync(p).some((f) => f.toLowerCase().endsWith('.exe')));
  if (!sub) throw new Error('O pacote baixado não tem o programa.');
  return { tmp, pastaNova: sub };
}

// Grava e dispara o script que troca os arquivos depois que o programa fechar.
function instalarAoFechar({ tmp, pastaNova }) {
  const alvo = pastaDoPrograma();
  const exeNovo = fs.readdirSync(pastaNova).find((f) => /^Protocolo Den.*\.exe$/i.test(f)) || path.basename(process.execPath);
  const q = (s) => "'" + String(s).replace(/'/g, "''") + "'";
  const log = path.join(tmp, 'atualizacao.log');
  const script = `
$ErrorActionPreference = 'Continue'
$pidApp = ${process.pid}
try { Wait-Process -Id $pidApp -Timeout 60 -ErrorAction SilentlyContinue } catch {}
Start-Sleep -Milliseconds 800
$ok = $false
for ($i = 0; $i -lt 10 -and -not $ok; $i++) {
  robocopy ${q(pastaNova)} ${q(alvo)} /E /R:2 /W:1 /NFL /NDL /NJH /NJS /NP | Out-File -LiteralPath ${q(log)} -Append -Encoding utf8
  if ($LASTEXITCODE -lt 8) { $ok = $true } else { Start-Sleep -Seconds 2 }
}
$exeNovo = Join-Path ${q(alvo)} ${q(exeNovo)}
$exeVelho = ${q(process.execPath)}
if (-not $ok) { Add-Content -LiteralPath ${q(log)} 'FALHOU' }
if ($ok -and (Test-Path -LiteralPath $exeNovo)) { Start-Process -FilePath $exeNovo } else { Start-Process -FilePath $exeVelho }
if ($ok) { Start-Sleep -Seconds 3; Remove-Item -LiteralPath ${q(tmp)} -Recurse -Force -ErrorAction SilentlyContinue }
`;
  const arq = path.join(tmp, 'instalar.ps1');
  // BOM: o PowerShell 5 do Windows só lê acentos certo em UTF-8 com BOM
  fs.writeFileSync(arq, '\ufeff' + script.replace(/\n/g, '\r\n'), 'utf8');
  const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', arq], {
    detached: true, stdio: 'ignore', windowsHide: true,
  });
  p.unref();
}

module.exports = { verificar, preparar, instalarAoFechar, pastaDoPrograma, podeGravar, maisNova, REPO_VERSOES };
