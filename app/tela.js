/* global Modelo, L */
'use strict';

// =====================================================================
//  Utilidades
// =====================================================================
const $ = (sel, raiz = document) => raiz.querySelector(sel);
const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];
const M = Modelo;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const hojeISO = () => new Date().toISOString().slice(0, 10);

function dataBR(iso) {
  if (!iso) return '';
  const [a, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${a}`;
}
function diasEntre(iso, ate = hojeISO()) {
  if (!iso) return null;
  return Math.round((new Date(ate) - new Date(iso.slice(0, 10))) / 86400000);
}
// Primeira data encontrada num texto livre ("MAPA: 23/08/2022 DICRAB: 08/08/2025", "2025-08-08")
function primeiraData(txt) {
  if (!txt) return '';
  const s = String(txt);
  let m = s.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (m) {
    const ano = m[3].length === 2 ? '20' + m[3] : m[3];
    return `${ano}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }
  return '';
}
const statusInfo = (id) => M.STATUS.find((s) => s.id === id) || M.STATUS[M.STATUS.length - 1];
function chip(id, extra = '') {
  const s = statusInfo(id);
  return `<span class="chip ${extra}" style="background:${s.cor};color:${s.texto}"><span class="bolinha"></span>${esc(s.id)}</span>`;
}
const nomeDe = (d) => {
  const n = (d.denunciado.nome || '').trim();
  return n && n !== '*' ? n : (d.denunciado.empresa || '(sem identificação)');
};
const culturasDe = (d) => {
  const l = M.CULTURAS.filter((c) => d.culturas[c.id]).map((c) => c.nome);
  if (d.culturas.outras) l.push(d.culturas.outras);
  return l;
};
// Municípios de uma denúncia: pelo código IBGE quando padronizado; senão pelo texto antigo
function municipiosDe(d) {
  const lista = d.denunciado.municipios || [];
  if (lista.length) return lista.map((m) => ({ chave: 'ibge:' + m.ibge, nome: Padronizar.rotuloMunicipio(m) }));
  const t = (d.denunciado.municipio || '').trim();
  if (!t) return [];
  return [{ chave: 'txt:' + norm(t).replace(/\s*[\/-]\s*(rs|sc|pr|ms)\s*$/i, '').replace(/\s+/g, ' '), nome: t.replace(/\s*[\/-]\s*RS\s*$/i, '').trim() + ' (sem padrão)' }];
}
const municipioPadronizado = (d) => !!(d.denunciado.municipios && d.denunciado.municipios.length);
function dataEnvio(d) {
  return primeiraData(d.orgao.datasEnvio) || primeiraData(d.parceiros.datasEnvio);
}

const ICONE = {
  busca: '<svg class="icone" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  ok: '<svg class="icone ok" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M5 12l5 5L20 7"/></svg>',
  falta: '<svg class="icone nao" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16h.01"/></svg>',
  alerta: '<svg class="icone" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3 2 21h20L12 3z"/><path d="M12 10v5M12 18h.01"/></svg>',
  mapa: '<svg class="icone" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12z"/><circle cx="12" cy="9" r="2.5"/></svg>',
  link: '<svg class="icone" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/></svg>',
  excel: '<svg class="icone" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M9 13l4 5M13 13l-4 5"/></svg>',
  mais: '<svg class="icone" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"/></svg>',
  voltar: '<svg class="icone" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 18l-6-6 6-6"/></svg>',
  salvar: '<svg class="icone" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 3h11l5 5v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M7 3v6h8M7 21v-7h10v7"/></svg>',
};

// =====================================================================
//  Estado
// =====================================================================
let denuncias = [];
let telaAtual = '';
let ficha = null; // { d, original, sujo }
let ligacoesIdx = null;
const filtros = { busca: '', status: new Set(), ano: '', cultura: '', forma: '', orgao: '', municipio: '', especial: '', ids: null, rotuloIds: '' };
let ordem = { campo: 'numero', desc: true };
let mapaLeaflet = null;

async function chamar(nome, ...args) {
  const r = await window.api[nome](...args);
  if (!r.ok) {
    const e = new Error(r.erro);
    e.codigo = r.codigo;
    throw e;
  }
  return r.valor;
}

async function carregar() {
  denuncias = await chamar('listar');
  padronizacao = await chamar('lerPadronizacao');
  ligacoesIdx = null;
  $('#nav-total').textContent = denuncias.length;
  atualizarContadorPadronizar();
}

// =====================================================================
//  Avisos e diálogos
// =====================================================================
function avisar(msg, erro = false) {
  const t = document.createElement('div');
  t.className = 'aviso-toast' + (erro ? ' erro' : '');
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), erro ? 5000 : 2600);
}

function dialogo({ titulo, html, botoes = [{ rotulo: 'OK', valor: true, classe: 'primario' }], entrada }) {
  return new Promise((resolve) => {
    const camada = $('#camada-dialogo');
    camada.innerHTML = `<div class="fundo-dialogo"><div class="dialogo" role="dialog" aria-modal="true">
      <h3>${esc(titulo)}</h3>
      <div class="corpo">${html || ''}${entrada ? `<div class="campo" style="margin-top:12px"><input id="dialogo-entrada" class="entrada" type="${entrada.tipo || 'text'}" placeholder="${esc(entrada.dica || '')}"></div>` : ''}</div>
      <div class="rodape">${botoes.map((b, i) => `<button class="btn ${b.classe || ''}" data-i="${i}">${esc(b.rotulo)}</button>`).join('')}</div>
    </div></div>`;
    const fechar = (valor) => {
      const texto = entrada ? $('#dialogo-entrada').value : '';
      camada.innerHTML = '';
      document.removeEventListener('keydown', tecla, true);
      resolve({ valor, texto });
    };
    const tecla = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); fechar(null); }
      if (e.key === 'Enter' && entrada) { e.preventDefault(); e.stopPropagation(); fechar(botoes[botoes.length - 1].valor); }
    };
    document.addEventListener('keydown', tecla, true);
    $$('.dialogo [data-i]', camada).forEach((b) => b.addEventListener('click', () => fechar(botoes[+b.dataset.i].valor)));
    if (entrada) $('#dialogo-entrada').focus();
    else $('.dialogo .btn.primario, .dialogo .btn', camada)?.focus();
  });
}

async function confirmar(titulo, html, rotuloOk = 'Confirmar', perigo = false) {
  const r = await dialogo({ titulo, html, botoes: [{ rotulo: 'Cancelar', valor: false }, { rotulo: rotuloOk, valor: true, classe: perigo ? 'perigo' : 'primario' }] });
  return r.valor === true;
}

// Dica flutuante para gráficos (data-dica)
const dicaEl = document.createElement('div');
dicaEl.className = 'dica-flutuante';
dicaEl.hidden = true;
document.body.appendChild(dicaEl);
document.addEventListener('mousemove', (e) => {
  const alvo = e.target.closest?.('[data-dica]');
  if (!alvo) { dicaEl.hidden = true; return; }
  dicaEl.textContent = alvo.dataset.dica;
  dicaEl.hidden = false;
  dicaEl.style.left = Math.min(e.clientX + 14, window.innerWidth - dicaEl.offsetWidth - 8) + 'px';
  dicaEl.style.top = (e.clientY + 16) + 'px';
});

// =====================================================================
//  Senha / bloqueio
// =====================================================================
let modoSenha = 'abrir';

async function iniciar() {
  const est = await chamar('estado');
  $('#info-versao').textContent = 'Versão ' + est.versao;
  if (est.aberto) return entrarNoApp();
  modoSenha = est.existe ? 'abrir' : 'criar';
  mostrarBloqueio();
}

function mostrarBloqueio() {
  $('#app').hidden = true;
  $('#bloqueio').hidden = false;
  $('#senha-erro').textContent = '';
  $('#senha1').value = '';
  $('#senha2').value = '';
  if (modoSenha === 'criar') {
    $('#bloqueio-titulo').textContent = 'Bem-vindo(a)';
    $('#bloqueio-texto').innerHTML = 'Crie a senha que vai proteger as denúncias. Os dados ficam <b>criptografados</b> neste computador.<br><b>Guarde bem a senha:</b> sem ela não há como recuperar os dados.';
    $('#campo-senha2').hidden = false;
    $('#btn-entrar').textContent = 'Criar senha e começar';
  } else {
    $('#bloqueio-titulo').textContent = 'Denúncias APASSUL';
    $('#bloqueio-texto').textContent = 'Digite a senha para abrir.';
    $('#campo-senha2').hidden = true;
    $('#btn-entrar').textContent = 'Entrar';
  }
  setTimeout(() => $('#senha1').focus(), 50);
}

$('#form-senha').addEventListener('submit', async (e) => {
  e.preventDefault();
  const s1 = $('#senha1').value;
  const erro = $('#senha-erro');
  const btn = $('#btn-entrar');
  btn.disabled = true;
  erro.textContent = '';
  try {
    if (modoSenha === 'criar') {
      if (s1.length < 6) throw new Error('Use pelo menos 6 caracteres.');
      if (s1 !== $('#senha2').value) throw new Error('As senhas não conferem.');
      await chamar('criarBanco', s1);
    } else {
      await chamar('abrirBanco', s1);
    }
    await entrarNoApp(modoSenha === 'criar');
  } catch (err) {
    erro.textContent = err.message;
    $('#senha1').select();
  } finally {
    btn.disabled = false;
  }
});

async function entrarNoApp(primeiraVez = false) {
  await carregar();
  $('#bloqueio').hidden = true;
  $('#app').hidden = false;
  if (primeiraVez || denuncias.length === 0) {
    ir('config');
    avisar('Comece importando a planilha antiga de denúncias.');
  } else {
    ir('painel');
  }
}

async function bloquear() {
  if (ficha?.sujo && !(await confirmar('Bloquear agora?', 'Há alterações não salvas nesta denúncia. Elas serão perdidas.', 'Bloquear', true))) return;
  ficha = null;
  denuncias = [];
  await chamar('bloquear');
  modoSenha = 'abrir';
  mostrarBloqueio();
}
$('#btn-bloquear').addEventListener('click', bloquear);

// Bloqueio automático após 15 minutos sem uso
let ultimoUso = Date.now();
['mousemove', 'keydown', 'mousedown', 'wheel'].forEach((ev) => document.addEventListener(ev, () => { ultimoUso = Date.now(); }, { passive: true }));
setInterval(() => {
  if (!$('#app').hidden && !ficha?.sujo && Date.now() - ultimoUso > 15 * 60 * 1000) bloquear();
}, 30000);

// =====================================================================
//  Navegação
// =====================================================================
async function ir(tela, param) {
  if (ficha?.sujo && !(tela === 'ficha' && param === ficha.d.id)) {
    const ok = await confirmar('Sair sem salvar?', 'Há alterações não salvas nesta denúncia.', 'Sair sem salvar', true);
    if (!ok) return;
  }
  if (mapaLeaflet) { mapaLeaflet.remove(); mapaLeaflet = null; }
  ficha = null;
  telaAtual = tela;
  $$('#nav button').forEach((b) => b.classList.toggle('ativo', b.dataset.tela === tela || (tela === 'ficha' && b.dataset.tela === 'lista')));
  const p = $('#principal');
  p.scrollTop = 0;
  if (tela === 'painel') telaPainel(p);
  else if (tela === 'lista') telaLista(p);
  else if (tela === 'nova') telaFicha(p, null);
  else if (tela === 'ficha') telaFicha(p, denuncias.find((d) => d.id === param));
  else if (tela === 'mapa') telaMapa(p);
  else if (tela === 'config') telaConfig(p);
  else if (tela === 'padronizar') telaPadronizar(p, param);
}
$$('#nav button').forEach((b) => b.addEventListener('click', () => ir(b.dataset.tela)));

document.addEventListener('keydown', (e) => {
  if ($('#app').hidden || $('#camada-dialogo').innerHTML) return;
  const ctrl = e.ctrlKey || e.metaKey;
  if (ctrl && e.key.toLowerCase() === 's' && ficha) { e.preventDefault(); salvarFicha(); }
  else if (ctrl && e.key.toLowerCase() === 'n') { e.preventDefault(); ir('nova'); }
  else if (ctrl && e.key.toLowerCase() === 'f') { e.preventDefault(); if (telaAtual !== 'lista') ir('lista').then(() => $('#busca')?.focus()); else $('#busca')?.focus(); }
  else if (ctrl && e.key.toLowerCase() === 'l') { e.preventDefault(); bloquear(); }
});

window.addEventListener('beforeunload', (e) => { if (ficha?.sujo) { e.preventDefault(); e.returnValue = ''; } });

function cabecalho(titulo, sub, acoes = '') {
  return `<header class="cabecalho"><div><h2>${titulo}</h2>${sub ? `<div class="sub">${sub}</div>` : ''}</div><div class="acoes">${acoes}</div></header>`;
}

// =====================================================================
//  Ligações entre denúncias (mesmo CNPJ, CPF, telefone, nome, empresa)
// =====================================================================
function chavesDe(d) {
  const den = d.denunciado;
  const ch = new Set();
  const cnpjs = String(den.cnpj + ' ' + den.nome + ' ' + den.empresa).match(/\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}/g) || [];
  cnpjs.forEach((c) => ch.add('CNPJ ' + M.soDigitos(c)));
  const cpfs = String(den.nome + ' ' + den.cnpj).match(/\d{3}\.\d{3}\.\d{3}-\d{2}/g) || [];
  cpfs.forEach((c) => ch.add('CPF ' + M.soDigitos(c)));
  const tels = String(den.contato).match(/(?:\(?\d{2}\)?\s*)?9?\s?\d{4}[\s.-]?\d{4}/g) || [];
  tels.forEach((t) => { const dg = M.soDigitos(t); if (dg.length >= 8) ch.add('Telefone ' + dg.slice(-8)); });
  const nome = norm((den.nome || '').split(/\s[-–(]\s?|\(|,|\n/)[0]).replace(/[^a-z\s]/g, '').replace(/\s+/g, ' ').trim();
  if (nome.split(' ').length >= 2) ch.add('Nome ' + nome);
  const emp = norm(den.empresa).replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
  if (emp.length >= 5) ch.add('Empresa ' + emp);
  return [...ch];
}

function indiceLigacoes() {
  if (ligacoesIdx) return ligacoesIdx;
  const porChave = new Map();
  for (const d of denuncias) for (const k of chavesDe(d)) {
    if (!porChave.has(k)) porChave.set(k, []);
    porChave.get(k).push(d.id);
  }
  // Agrupa (union-find) para achar denunciados recorrentes
  const pai = new Map(denuncias.map((d) => [d.id, d.id]));
  const raiz = (x) => { while (pai.get(x) !== x) { pai.set(x, pai.get(pai.get(x))); x = pai.get(x); } return x; };
  for (const ids of porChave.values()) for (let i = 1; i < ids.length; i++) pai.set(raiz(ids[i]), raiz(ids[0]));
  const grupos = new Map();
  for (const d of denuncias) {
    const r = raiz(d.id);
    if (!grupos.has(r)) grupos.set(r, []);
    grupos.get(r).push(d);
  }
  ligacoesIdx = { porChave, grupos: [...grupos.values()].filter((g) => g.length > 1).sort((a, b) => b.length - a.length) };
  return ligacoesIdx;
}

function ligacoesDe(d) {
  const { porChave } = indiceLigacoes();
  const achadas = new Map();
  for (const k of chavesDe(d)) {
    for (const id of porChave.get(k) || []) {
      if (id === d.id) continue;
      if (!achadas.has(id)) achadas.set(id, new Set());
      achadas.get(id).add(k.split(' ')[0]);
    }
  }
  // Proximidade geográfica (até 500 m)
  const c = M.lerCoordenadas(d.denunciado.coordenadas);
  if (c) {
    for (const o of denuncias) {
      if (o.id === d.id) continue;
      const c2 = M.lerCoordenadas(o.denunciado.coordenadas);
      if (!c2) continue;
      const km = Math.hypot((c.lat - c2.lat) * 111, (c.lng - c2.lng) * 111 * Math.cos(c.lat * Math.PI / 180));
      if (km <= 0.5) {
        if (!achadas.has(o.id)) achadas.set(o.id, new Set());
        achadas.get(o.id).add('Local próximo');
      }
    }
  }
  // Vínculos digitados (ex.: "032/20 | 040/20")
  for (const p of protocolosCitados(d.vinculos)) {
    const o = denuncias.find((x) => M.chaveProtocolo(x.protocolo) === p && x.id !== d.id);
    if (o) {
      if (!achadas.has(o.id)) achadas.set(o.id, new Set());
      achadas.get(o.id).add('Vínculo');
    }
  }
  return [...achadas.entries()].map(([id, por]) => ({ d: denuncias.find((x) => x.id === id), por: [...por] })).filter((x) => x.d)
    .sort((a, b) => (b.d.numero || 0) - (a.d.numero || 0));
}

function protocolosCitados(txt) {
  return (String(txt || '').match(/\d{1,3}\s*[\/.]\s*(?:\d{4}|\d{2})\b/g) || []).map((p) => {
    const [n, a] = p.split(/\s*[\/.]\s*/);
    return M.chaveProtocolo(n + '/' + a);
  });
}

// =====================================================================
//  Filtros
// =====================================================================
function textoBusca(d) {
  if (!d._busca) {
    d._busca = norm([
      d.protocolo, d.ano, d.formaRecebimento, d.vinculos, culturasDe(d).join(' '), d.status, d.etapa, d.investigacaoPrivada,
      d.proximaAcao, Object.values(d.parceiros).join(' '), Object.values(d.orgao).join(' '), Object.values(d.denunciado).join(' '),
      d.cultivar, d.codigoDenunciante, d.observacoes,
    ].join(' '));
  }
  return d._busca;
}

function filtrar() {
  const termos = norm(filtros.busca).split(/\s+/).filter(Boolean);
  const hoje = hojeISO();
  return denuncias.filter((d) => {
    if (filtros.ids && !filtros.ids.has(d.id)) return false;
    if (filtros.status.size && !filtros.status.has(d.status)) return false;
    if (filtros.ano && String(d.ano) !== filtros.ano) return false;
    if (filtros.cultura) {
      if (filtros.cultura === 'outras') { if (!d.culturas.outras) return false; }
      else if (!d.culturas[filtros.cultura]) return false;
    }
    if (filtros.forma && d.formaRecebimento !== filtros.forma) return false;
    if (filtros.orgao && !norm(d.orgao.orgaos).includes(norm(filtros.orgao))) return false;
    if (filtros.municipio && !municipiosDe(d).some((m) => m.chave === filtros.municipio)) return false;
    if (filtros.especial === 'conferir' && !(d.conferir || d.status === 'A CLASSIFICAR')) return false;
    if (filtros.especial === 'abertas' && !M.STATUS_ABERTOS.includes(d.status)) return false;
    if (filtros.especial === 'acoes' && !(d.dataProximaAcao && d.dataProximaAcao <= hoje && M.STATUS_ABERTOS.includes(d.status))) return false;
    if (filtros.especial === 'semretorno' && !semRetorno(d)) return false;
    if (filtros.especial === 'incompletas' && M.checklist(d).every((c) => c.ok)) return false;
    if (termos.length) {
      const t = textoBusca(d);
      if (!termos.every((x) => t.includes(x))) return false;
    }
    return true;
  });
}

function semRetorno(d, dias = 90) {
  if (d.status !== 'ENVIADA') return false;
  const ref = dataEnvio(d) || d.dataRecebimento;
  const n = diasEntre(ref);
  return n !== null && n > dias;
}

function limparFiltros() {
  filtros.busca = ''; filtros.status = new Set(); filtros.ano = ''; filtros.cultura = ''; filtros.forma = '';
  filtros.orgao = ''; filtros.municipio = ''; filtros.especial = ''; filtros.ids = null; filtros.rotuloIds = '';
}

function abrirListaCom(f) {
  limparFiltros();
  Object.assign(filtros, f);
  ir('lista');
}

// =====================================================================
//  PAINEL
// =====================================================================
function contar(lista, fn) {
  const m = new Map();
  for (const d of lista) for (const k of [].concat(fn(d))) if (k !== '' && k !== null && k !== undefined) m.set(k, (m.get(k) || 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

function barras(pares, { onde, rotulo = (k) => esc(k), dica = (k, v) => `${k}: ${v} denúncia(s)` } = {}) {
  if (!pares.length) return '<div class="vazio">Sem dados</div>';
  const max = Math.max(...pares.map((p) => p[1]));
  return `<div class="barras">${pares.map(([k, v]) => `
    <div class="barra-linha" data-filtro='${esc(JSON.stringify({ [onde]: k }))}' data-dica="${esc(dica(k, v))}">
      <div class="nome">${rotulo(k)}</div>
      <div class="trilho"><div class="preenchido" style="width:${(v / max) * 100}%"></div></div>
      <div class="num">${v}</div>
    </div>`).join('')}</div>`;
}

function telaPainel(p) {
  const total = denuncias.length;
  const abertas = denuncias.filter((d) => M.STATUS_ABERTOS.includes(d.status)).length;
  const enviadas = denuncias.filter((d) => d.status === 'ENVIADA').length;
  const fiscalizadas = denuncias.filter((d) => d.status === 'FISCALIZADA').length;
  const conferir = denuncias.filter((d) => d.conferir || d.status === 'A CLASSIFICAR').length;
  const anoAtual = new Date().getFullYear();
  const doAno = denuncias.filter((d) => d.ano === anoAtual).length;

  const porAno = contar(denuncias, (d) => d.ano).sort((a, b) => a[0] - b[0]);
  const maxAno = Math.max(1, ...porAno.map((x) => x[1]));
  const porStatus = M.STATUS.map((s) => [s.id, denuncias.filter((d) => d.status === s.id).length]).filter((x) => x[1] > 0);
  const porCultura = [...M.CULTURAS.map((c) => [c.id, denuncias.filter((d) => d.culturas[c.id]).length]), ['outras', denuncias.filter((d) => d.culturas.outras).length]]
    .filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]);
  const nomeCultura = (id) => (id === 'outras' ? 'Outras' : M.CULTURAS.find((c) => c.id === id).nome);
  const porForma = contar(denuncias, (d) => d.formaRecebimento);
  const porOrgao = M.ORGAOS.map((o) => [o, denuncias.filter((d) => norm(d.orgao.orgaos).includes(norm(o))).length]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]);
  const nomesMun = new Map();
  const porMun = contar(denuncias, (d) => municipiosDe(d).map((m) => {
    if (!nomesMun.has(m.chave)) nomesMun.set(m.chave, m.nome);
    return m.chave;
  })).slice(0, 10);

  const hoje = hojeISO();
  const acoes = denuncias.filter((d) => d.dataProximaAcao && M.STATUS_ABERTOS.includes(d.status))
    .sort((a, b) => a.dataProximaAcao.localeCompare(b.dataProximaAcao)).slice(0, 8);
  const semRet = denuncias.filter((d) => semRetorno(d)).sort((a, b) => (dataEnvio(a) || a.dataRecebimento || '').localeCompare(dataEnvio(b) || b.dataRecebimento || ''));
  const grupos = indiceLigacoes().grupos.slice(0, 12);

  p.innerHTML = cabecalho('Painel', `${total} denúncias registradas · ${doAno} em ${anoAtual}`,
    `<button class="btn" id="p-exportar">${ICONE.excel}Exportar Excel</button><button class="btn primario" id="p-nova">${ICONE.mais}Nova denúncia</button>`) + `
  <div class="conteudo">
    <div class="indicadores">
      <div class="cartao indicador" data-ir='{"especial":""}'><div class="rotulo">Total</div><div class="valor">${total}</div><div class="nota">desde ${porAno[0]?.[0] || '—'}</div></div>
      <div class="cartao indicador" data-ir='{"especial":"abertas"}'><div class="rotulo">Em aberto</div><div class="valor">${abertas}</div><div class="nota">ainda exigem alguma ação</div></div>
      <div class="cartao indicador" data-ir='{"status":["ENVIADA"]}'><div class="rotulo">Aguardando retorno</div><div class="valor">${enviadas}</div><div class="nota">${semRet.length} há mais de 90 dias</div></div>
      <div class="cartao indicador" data-ir='{"status":["FISCALIZADA"]}'><div class="rotulo">Fiscalizadas</div><div class="valor">${fiscalizadas}</div><div class="nota">${total ? Math.round((fiscalizadas / total) * 100) : 0}% do total</div></div>
      <div class="cartao indicador" data-ir='{"especial":"conferir"}' style="${conferir ? 'border-color:#f6d3a8' : ''}"><div class="rotulo">A classificar / conferir</div><div class="valor" style="${conferir ? 'color:var(--alerta)' : ''}">${conferir}</div><div class="nota">vieram da planilha sem cor clara</div></div>
    </div>

    <div class="painel-grade">
      <section class="cartao c7"><h3>Denúncias recebidas por ano</h3><div class="corpo">
        <div class="colunas">${porAno.map(([a, v]) => `<div class="coluna" data-filtro='{"ano":"${a}"}' data-dica="${a}: ${v} denúncia(s)"><div class="num">${v}</div><div class="preenchido" style="height:${(v / maxAno) * 100}%"></div></div>`).join('')}</div>
        <div class="colunas-rotulos">${porAno.map(([a]) => `<span>${a}</span>`).join('')}</div>
      </div></section>
      <section class="cartao c5"><h3>Por situação</h3><div class="corpo">
        ${barras(porStatus, { onde: 'status', rotulo: (k) => chip(k) })}
      </div></section>

      <section class="cartao c4"><h3>Por cultura</h3><div class="corpo">${barras(porCultura, { onde: 'cultura', rotulo: (k) => esc(nomeCultura(k)), dica: (k, v) => `${nomeCultura(k)}: ${v}` })}</div></section>
      <section class="cartao c4"><h3>Como a denúncia chegou</h3><div class="corpo">${barras(porForma, { onde: 'forma' })}</div></section>
      <section class="cartao c4"><h3>Órgãos acionados</h3><div class="corpo">${barras(porOrgao, { onde: 'orgao' })}</div></section>

      <section class="cartao c4"><h3>Municípios com mais denúncias <small>top 10</small></h3><div class="corpo">${barras(porMun, { onde: 'municipio', rotulo: (k) => esc(nomesMun.get(k) || k), dica: (k, v) => `${nomesMun.get(k) || k}: ${v}` })}</div></section>
      <section class="cartao c4"><h3>Próximas ações agendadas</h3><div class="corpo">
        ${acoes.length ? `<ul class="lista-simples">${acoes.map((d) => `<li data-abrir="${d.id}"><span class="prot">${esc(d.protocolo)}</span><span class="desc" title="${esc(d.proximaAcao)}">${esc(d.proximaAcao || nomeDe(d))}</span>
          <span class="marcador ${d.dataProximaAcao < hoje ? 'perigo' : d.dataProximaAcao === hoje ? 'aviso' : ''}">${d.dataProximaAcao < hoje ? 'atrasada · ' : ''}${dataBR(d.dataProximaAcao)}</span></li>`).join('')}</ul>`
        : '<div class="vazio">Nenhuma ação com data marcada.<br>Use o campo “Data da próxima ação” na ficha para receber lembretes aqui.</div>'}
      </div></section>
      <section class="cartao c4"><h3>Enviadas sem retorno há +90 dias <small>${semRet.length}</small></h3><div class="corpo">
        ${semRet.length ? `<ul class="lista-simples">${semRet.slice(0, 8).map((d) => `<li data-abrir="${d.id}"><span class="prot">${esc(d.protocolo)}</span><span class="desc">${esc(nomeDe(d))}</span><span class="lado">${diasEntre(dataEnvio(d) || d.dataRecebimento)} dias</span></li>`).join('')}</ul>
          ${semRet.length > 8 ? `<button class="btn pequeno" data-ir='{"especial":"semretorno"}' style="margin-top:8px">Ver todas</button>` : ''}`
        : '<div class="vazio">Nenhuma pendência de retorno.</div>'}
      </div></section>

      <section class="cartao c12"><h3>Denunciados recorrentes <small>mesmo CNPJ, CPF, telefone, nome ou empresa em mais de uma denúncia</small></h3><div class="corpo">
        ${grupos.length ? `<ul class="lista-simples">${grupos.map((g) => {
          const ids = g.map((d) => d.id);
          const nomes = [...new Set(g.map(nomeDe))].slice(0, 3).join(' · ');
          return `<li data-grupo='${esc(JSON.stringify(ids))}' data-rotulo="${esc(nomes)}"><span class="prot">${g.length}×</span><span class="desc">${esc(nomes)}</span><span class="lado">${g.map((d) => esc(d.protocolo)).slice(0, 8).join(', ')}${g.length > 8 ? '…' : ''}</span></li>`;
        }).join('')}</ul>` : '<div class="vazio">Nenhum denunciado repetido encontrado.</div>'}
      </div></section>
    </div>
  </div>`;

  $('#p-nova').onclick = () => ir('nova');
  $('#p-exportar').onclick = () => exportar(null);
  $$('[data-ir]', p).forEach((el) => el.addEventListener('click', () => {
    const f = JSON.parse(el.dataset.ir);
    if (f.status) f.status = new Set(f.status);
    abrirListaCom(f);
  }));
  $$('[data-filtro]', p).forEach((el) => el.addEventListener('click', () => {
    const f = JSON.parse(el.dataset.filtro);
    if (f.status) f.status = new Set([f.status]);
    if (f.ano) f.ano = String(f.ano);
    abrirListaCom(f);
  }));
  $$('[data-abrir]', p).forEach((el) => el.addEventListener('click', () => ir('ficha', el.dataset.abrir)));
  $$('[data-grupo]', p).forEach((el) => el.addEventListener('click', () => abrirListaCom({ ids: new Set(JSON.parse(el.dataset.grupo)), rotuloIds: el.dataset.rotulo })));
}

// =====================================================================
//  LISTA
// =====================================================================
const COLUNAS_LISTA = [
  { campo: 'numero', rotulo: 'Protocolo', valor: (d) => d.numero },
  { campo: 'data', rotulo: 'Recebida', valor: (d) => d.dataRecebimento || '' },
  { campo: 'status', rotulo: 'Situação', valor: (d) => M.STATUS.findIndex((s) => s.id === d.status) },
  { campo: 'nome', rotulo: 'Denunciado', valor: (d) => norm(nomeDe(d)) },
  { campo: 'municipio', rotulo: 'Município', valor: (d) => norm(municipiosDe(d).map((m) => m.nome).join(' ')) },
  { campo: 'culturas', rotulo: 'Culturas', valor: (d) => culturasDe(d).join(',') },
  { campo: 'orgao', rotulo: 'Encaminhada a', valor: (d) => norm(d.orgao.orgaos) },
  { campo: 'acao', rotulo: 'Próxima ação', valor: (d) => d.dataProximaAcao || (d.proximaAcao ? '9' : '') },
];

function telaLista(p) {
  const anos = [...new Set(denuncias.map((d) => d.ano).filter(Boolean))].sort((a, b) => b - a);
  const formas = [...new Set([...M.FORMAS, ...denuncias.map((d) => d.formaRecebimento).filter(Boolean)])];
  const nomesMun = new Map();
  denuncias.forEach((d) => municipiosDe(d).forEach((m) => { if (!nomesMun.has(m.chave)) nomesMun.set(m.chave, m.nome); }));
  const muns = [...nomesMun.entries()].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'));
  const opt = (v, r, sel) => `<option value="${esc(v)}" ${String(sel) === String(v) ? 'selected' : ''}>${esc(r)}</option>`;

  p.innerHTML = cabecalho('Denúncias', '', `<button class="btn" id="l-exportar">${ICONE.excel}Exportar estas</button><button class="btn primario" id="l-nova">${ICONE.mais}Nova denúncia</button>`) + `
  <div class="conteudo">
    <div class="filtros">
      <div class="busca">${ICONE.busca}<input id="busca" class="entrada" placeholder="Buscar por nome, CNPJ, telefone, município, protocolo, cultivar, observação…  (Ctrl+F)" value="${esc(filtros.busca)}"></div>
      <select class="entrada" id="f-ano"><option value="">Todos os anos</option>${anos.map((a) => opt(a, a, filtros.ano)).join('')}</select>
      <select class="entrada" id="f-cultura"><option value="">Todas as culturas</option>${M.CULTURAS.map((c) => opt(c.id, c.nome, filtros.cultura)).join('')}${opt('outras', 'Outras', filtros.cultura)}</select>
      <select class="entrada" id="f-forma"><option value="">Qualquer forma</option>${formas.map((f) => opt(f, f, filtros.forma)).join('')}</select>
      <select class="entrada" id="f-orgao"><option value="">Qualquer órgão</option>${M.ORGAOS.map((o) => opt(o, o, filtros.orgao)).join('')}</select>
      <select class="entrada" id="f-municipio"><option value="">Todos os municípios</option>${muns.map(([k, n]) => opt(k, n, filtros.municipio)).join('')}</select>
      <select class="entrada" id="f-especial">
        <option value="">Sem filtro especial</option>
        ${opt('abertas', 'Em aberto', filtros.especial)}${opt('acoes', 'Ação vencida', filtros.especial)}${opt('semretorno', 'Sem retorno +90 dias', filtros.especial)}
        ${opt('incompletas', 'Faltam informações', filtros.especial)}${opt('conferir', 'A classificar / conferir', filtros.especial)}
      </select>
      <button class="btn" id="f-limpar">Limpar</button>
    </div>
    <div class="pilulas" id="pilulas"></div>
    ${filtros.ids ? `<div class="aviso-conferir" style="margin-bottom:12px;background:var(--marca-clara);color:var(--marca-escura);border-color:#bcdccd">Mostrando apenas as denúncias ligadas a: <b>${esc(filtros.rotuloIds)}</b> <button class="btn pequeno" id="f-tirar-ids" style="margin-left:auto">Mostrar todas</button></div>` : ''}
    <div class="cartao">
      <div class="tabela-caixa"><table class="tabela"><thead><tr>${COLUNAS_LISTA.map((c) => `<th data-campo="${c.campo}">${c.rotulo}${ordem.campo === c.campo ? (ordem.desc ? ' ▾' : ' ▴') : ''}</th>`).join('')}</tr></thead><tbody id="corpo-tabela"></tbody></table></div>
      <div class="rodape-tabela" id="rodape-tabela"></div>
    </div>
  </div>`;

  const atualizar = () => desenharTabela();
  let espera;
  $('#busca').addEventListener('input', (e) => { filtros.busca = e.target.value; clearTimeout(espera); espera = setTimeout(atualizar, 120); });
  [['#f-ano', 'ano'], ['#f-cultura', 'cultura'], ['#f-forma', 'forma'], ['#f-orgao', 'orgao'], ['#f-municipio', 'municipio'], ['#f-especial', 'especial']]
    .forEach(([sel, k]) => $(sel).addEventListener('change', (e) => { filtros[k] = e.target.value; atualizar(); }));
  $('#f-limpar').onclick = () => { limparFiltros(); telaLista(p); };
  if ($('#f-tirar-ids')) $('#f-tirar-ids').onclick = () => { filtros.ids = null; filtros.rotuloIds = ''; telaLista(p); };
  $('#l-nova').onclick = () => ir('nova');
  $('#l-exportar').onclick = () => exportar(filtrar().map((d) => d.id));
  $$('th[data-campo]', p).forEach((th) => th.addEventListener('click', () => {
    if (ordem.campo === th.dataset.campo) ordem.desc = !ordem.desc;
    else ordem = { campo: th.dataset.campo, desc: false };
    $$('th[data-campo]', p).forEach((t) => { const c = COLUNAS_LISTA.find((x) => x.campo === t.dataset.campo); t.textContent = c.rotulo + (ordem.campo === c.campo ? (ordem.desc ? ' ▾' : ' ▴') : ''); });
    atualizar();
  }));
  $('#corpo-tabela').addEventListener('click', (e) => {
    const tr = e.target.closest('tr[data-id]');
    if (tr) ir('ficha', tr.dataset.id);
  });
  atualizar();
}

function desenharTabela() {
  const lista = filtrar();
  // pílulas de situação com contagem (considerando os demais filtros)
  const semStatus = (() => { const s = filtros.status; filtros.status = new Set(); const l = filtrar(); filtros.status = s; return l; })();
  $('#pilulas').innerHTML = M.STATUS.map((s) => {
    const n = semStatus.filter((d) => d.status === s.id).length;
    if (!n && !filtros.status.has(s.id)) return '';
    const st = statusInfo(s.id);
    return `<span class="chip pilula ${filtros.status.has(s.id) || !filtros.status.size ? 'ativa' : ''}" data-status="${esc(s.id)}" title="${esc(s.desc)}" style="background:${st.cor};color:${st.texto};${filtros.status.size && !filtros.status.has(s.id) ? '' : ''}">${esc(s.id)} · ${n}</span>`;
  }).join('');
  $$('#pilulas .pilula').forEach((el) => el.addEventListener('click', (e) => {
    const s = el.dataset.status;
    if (e.ctrlKey || e.metaKey) { filtros.status.has(s) ? filtros.status.delete(s) : filtros.status.add(s); }
    else filtros.status = filtros.status.size === 1 && filtros.status.has(s) ? new Set() : new Set([s]);
    desenharTabela();
  }));
  $('#pilulas').classList.toggle('filtrando', filtros.status.size > 0);

  const col = COLUNAS_LISTA.find((c) => c.campo === ordem.campo);
  lista.sort((a, b) => {
    const va = col.valor(a), vb = col.valor(b);
    const r = va < vb ? -1 : va > vb ? 1 : (a.numero || 0) - (b.numero || 0);
    return ordem.desc ? -r : r;
  });

  const hoje = hojeISO();
  $('#corpo-tabela').innerHTML = lista.map((d) => {
    const cult = culturasDe(d);
    const acaoVencida = d.dataProximaAcao && d.dataProximaAcao <= hoje && M.STATUS_ABERTOS.includes(d.status);
    return `<tr data-id="${d.id}">
      <td><div class="prot">${esc(d.protocolo)}</div><div class="fraco">nº ${d.numero ?? ''}</div></td>
      <td style="white-space:nowrap">${dataBR(d.dataRecebimento) || '<span class="fraco">—</span>'}<div class="fraco">${esc(d.formaRecebimento)}</div></td>
      <td>${chip(d.status)}${d.conferir && d.status !== 'A CLASSIFICAR' ? `<div style="margin-top:4px"><span class="marcador aviso">conferir</span></div>` : ''}</td>
      <td class="quebra"><b>${esc(nomeDe(d))}</b>${d.denunciado.empresa && d.denunciado.empresa !== nomeDe(d) ? `<div class="fraco quebra">${esc(d.denunciado.empresa)}</div>` : ''}</td>
      <td>${esc(d.denunciado.municipio)}${d.denunciado.localidade ? `<div class="fraco">${esc(d.denunciado.localidade)}</div>` : ''}${d.denunciado.municipio && !municipioPadronizado(d) ? '<div><span class="marcador aviso" title="Não está na lista oficial. Use a tela Padronizar.">sem padrão</span></div>' : ''}</td>
      <td>${cult.map((c) => `<span class="marcador">${esc(c)}</span>`).join(' ')}</td>
      <td class="quebra">${esc(d.orgao.orgaos === 'x' ? '' : d.orgao.orgaos)}${d.parceiros.status ? `<div class="fraco quebra">${esc(d.parceiros.status)}</div>` : ''}</td>
      <td class="quebra">${d.dataProximaAcao ? `<span class="marcador ${acaoVencida ? 'perigo' : ''}">${dataBR(d.dataProximaAcao)}</span> ` : ''}<span class="fraco">${esc(d.proximaAcao)}</span></td>
    </tr>`;
  }).join('') || `<tr><td colspan="${COLUNAS_LISTA.length}"><div class="vazio">Nenhuma denúncia encontrada com esses filtros.</div></td></tr>`;
  $('#rodape-tabela').textContent = `${lista.length} de ${denuncias.length} denúncias · clique no cabeçalho para ordenar · Ctrl+clique nas situações para combinar várias`;
}

// =====================================================================
//  FICHA (nova / editar)
// =====================================================================
function pegar(obj, caminho) { return caminho.split('.').reduce((o, k) => (o ? o[k] : undefined), obj); }
function pôr(obj, caminho, v) {
  const ks = caminho.split('.');
  const ult = ks.pop();
  ks.reduce((o, k) => o[k], obj)[ult] = v;
}

function campo(rotulo, caminho, { tipo = 'text', lista, classe = '', dica = '', linhas, opcoes, attrs = '' } = {}) {
  const v = pegar(ficha.d, caminho) ?? '';
  let ctl;
  if (tipo === 'textarea') ctl = `<textarea data-c="${caminho}" rows="${linhas || 3}" ${attrs}>${esc(v)}</textarea>`;
  else if (tipo === 'select') ctl = `<select data-c="${caminho}" ${attrs}>${opcoes.map((o) => `<option value="${esc(o)}" ${o === v ? 'selected' : ''}>${esc(o || '—')}</option>`).join('')}${v && !opcoes.includes(v) ? `<option selected>${esc(v)}</option>` : ''}</select>`;
  else ctl = `<input data-c="${caminho}" type="${tipo}" value="${esc(v)}" ${lista ? `list="${lista}"` : ''} ${attrs}>`;
  return `<label class="campo ${classe}"><span>${rotulo}</span>${ctl}${dica ? `<span class="dica">${dica}</span>` : ''}</label>`;
}

function datalist(id, valores) {
  const u = [...new Set(valores.filter(Boolean).map((x) => String(x).trim()))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  return `<datalist id="${id}">${u.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>`;
}

function telaFicha(p, existente) {
  const nova = !existente;
  const d = nova ? M.novaDenuncia() : JSON.parse(JSON.stringify(existente));
  if (nova) {
    d.dataRecebimento = hojeISO();
    d.protocolo = M.proximoProtocolo(denuncias, d.ano);
  }
  ficha = { d, original: existente, sujo: false, nova };
  const st = statusInfo(d.status);

  const orgaosChips = M.ORGAOS.map((o) => `<label><input type="checkbox" data-orgao="${esc(o)}" ${norm(d.orgao.orgaos).includes(norm(o)) ? 'checked' : ''}>${esc(o)}</label>`).join('');

  p.innerHTML = cabecalho(nova ? 'Nova denúncia' : `Denúncia ${esc(d.protocolo)}`,
    nova ? 'O protocolo e o número geral são gerados automaticamente.' : `Nº geral ${d.numero} · registrada em ${dataBR(d.dataRecebimento) || '—'} · última alteração ${new Date(d.atualizadoEm).toLocaleString('pt-BR')}`,
    `<button class="btn" id="f-voltar">${ICONE.voltar}Voltar</button>`) + `
  <div class="conteudo">
  <div class="ficha">
    <div class="ficha-col" id="form-ficha">
      ${d.conferir || d.status === 'A CLASSIFICAR' ? `<div class="aviso-conferir">${ICONE.alerta}<div>Esta denúncia veio da planilha ${d.status === 'A CLASSIFICAR' ? 'sem cor de situação' : 'com uma cor parecida, mas diferente da legenda'}. Confira a situação abaixo e salve para tirar este aviso.</div></div>` : ''}
      <section class="cartao ficha-topo">
        <div><div class="campo"><span>Protocolo</span></div><div class="prot-grande">${esc(d.protocolo)}</div></div>
        <label class="campo"><span>Situação</span>
          <select data-c="status" class="situacao-sel" id="sel-status" style="background:${st.cor};color:${st.texto}">${M.STATUS.map((s) => `<option value="${esc(s.id)}" ${s.id === d.status ? 'selected' : ''}>${esc(s.id)}</option>`).join('')}</select>
        </label>
        <div class="dica" id="desc-status" style="color:var(--texto-2);font-size:13px;flex:1;min-width:200px">${esc(st.desc)}</div>
      </section>

      <section class="cartao"><h3>1 · Recebimento</h3><div class="corpo grade g4">
        ${campo('Ano', 'ano', { tipo: 'number', attrs: 'min="2000" max="2100"' })}
        ${campo('Protocolo interno', 'protocolo', { dica: 'Formato 001/26' })}
        ${campo('Data de recebimento', 'dataRecebimento', { tipo: 'date' })}
        ${campo('Forma de recebimento', 'formaRecebimento', { lista: 'dl-formas' })}
        ${campo('Código do denunciante', 'codigoDenunciante', { dica: 'Identificação interna (ex.: 6 - V)' })}
        ${campo('Vínculo com denúncias anteriores', 'vinculos', { classe: 'ocupa2', dica: 'Protocolos separados por | (ex.: 032/20 | 040/20)' })}
        <div class="campo" id="vinculos-links" style="justify-content:flex-end"></div>
        <div class="campo ocupa-tudo"><span>Culturas envolvidas</span><div class="alternavel">
          ${M.CULTURAS.map((c) => `<label><input type="checkbox" data-c="culturas.${c.id}" ${d.culturas[c.id] ? 'checked' : ''}>${c.nome}</label>`).join('')}
        </div></div>
        ${campo('Outras culturas', 'culturas.outras', { lista: 'dl-outras', dica: 'Ex.: Tabaco, Feijão' })}
        ${campo('Espécie / cultivar / preço por kg', 'cultivar', { classe: 'ocupa2' })}
      </div></section>

      <section class="cartao"><h3>2 · Denunciado</h3><div class="corpo grade g3">
        ${campo('Nome do infrator', 'denunciado.nome')}
        ${campo('Empresa', 'denunciado.empresa', { lista: 'dl-empresas' })}
        ${campo('CNPJ / CPF', 'denunciado.cnpj', { attrs: 'id="in-cnpj"' })}
        ${campo('Contato (telefone)', 'denunciado.contato')}
        <label class="campo"><span>Coordenadas</span><div class="entrada-com-botao"><input data-c="denunciado.coordenadas" value="${esc(d.denunciado.coordenadas)}" placeholder="28°02'20.5&quot;S 54°19'15.1&quot;W"><button class="btn" type="button" id="btn-mapa" title="Abrir no Google Maps">${ICONE.mapa}</button></div><span class="dica" id="coord-dica"></span></label>
        <div class="campo ocupa2"><span>Município(s) — lista oficial do IBGE</span>
          <div class="mun-caixa" id="mun-caixa"><span id="mun-chips"></span><input id="mun-busca" list="dl-ibge" placeholder="Digite o nome e escolha na lista…" autocomplete="off"></div>
          <span class="dica" id="mun-dica"></span></div>
        ${campo('Localidade / distrito', 'denunciado.localidade', { dica: 'Distrito, linha, comunidade ou interior' })}
        ${campo('Endereço / referência', 'denunciado.endereco', { tipo: 'textarea', classe: 'ocupa2', linhas: 2 })}
        <label class="campo"><span>Rede social / links</span><textarea data-c="denunciado.redeSocial" rows="2">${esc(d.denunciado.redeSocial)}</textarea><span class="dica" id="links-rede"></span></label>
      </div></section>

      <section class="cartao"><h3>3 · Andamento</h3><div class="corpo grade g3">
        ${campo('Próxima ação', 'proximaAcao', { classe: 'ocupa2', lista: 'dl-acoes', dica: 'O que precisa ser feito a seguir' })}
        ${campo('Data da próxima ação', 'dataProximaAcao', { tipo: 'date', dica: 'Aparece no painel como lembrete' })}
        ${campo('Investigação privada APASSUL', 'investigacaoPrivada', { classe: 'ocupa2', dica: 'Ex.: 2025 | soja' })}
        ${campo('Etapa (opcional)', 'etapa', { tipo: 'select', opcoes: ['', ...M.ETAPAS] })}
      </div></section>

      <section class="cartao"><h3>4 · Parceiros fiscalizadores <small>Abrasem, CLB, GDM, Bayer…</small></h3><div class="corpo grade g3">
        ${campo('Parceiro / status', 'parceiros.status', { lista: 'dl-parceiros' })}
        ${campo('Protocolo do parceiro', 'parceiros.protocolo')}
        ${campo('Datas de envio', 'parceiros.datasEnvio', { dica: 'Livre: ex. GDM: 12/02/2025 | DICRAB: 08/08/2025' })}
        ${campo('Resumo', 'parceiros.resumo')}
        ${campo('Volume apreendido', 'parceiros.volume')}
        ${campo('Status atual', 'parceiros.situacao', { lista: 'dl-par-situacao' })}
      </div></section>

      <section class="cartao"><h3>5 · Órgãos fiscalizadores</h3><div class="corpo grade g3">
        <div class="campo ocupa-tudo"><span>Órgãos acionados</span><div class="alternavel" id="chips-orgaos">${orgaosChips}</div></div>
        ${campo('Órgãos (texto)', 'orgao.orgaos', { dica: 'Preenchido pelos botões acima; pode editar' })}
        ${campo('Protocolo MAPA', 'orgao.protocoloMapa', { dica: 'Ex.: 21210.002230/2022-21' })}
        ${campo('Datas de envio', 'orgao.datasEnvio', { dica: 'Use dd/mm/aaaa' })}
        ${campo('Situação no órgão', 'orgao.situacao', { tipo: 'select', opcoes: ['', ...M.SITUACAO_ORGAO] })}
        ${campo('Data de retorno', 'orgao.dataRetorno', { tipo: 'date' })}
        ${campo('Resumo do retorno', 'orgao.resumo', { lista: 'dl-resumos' })}
        ${campo('Retorno recebido', 'orgao.retorno', { tipo: 'textarea', classe: 'ocupa2', linhas: 3 })}
        ${campo('Volume apreendido', 'orgao.volume')}
        ${campo('Observação', 'orgao.observacao', { tipo: 'textarea', classe: 'ocupa-tudo', linhas: 2 })}
      </div></section>

      <section class="cartao"><h3>6 · Observações gerais</h3><div class="corpo">
        ${campo('', 'observacoes', { tipo: 'textarea', linhas: 5 })}
      </div></section>

      <div class="barra-salvar">
        <button class="btn primario" id="btn-salvar">${ICONE.salvar}Salvar (Ctrl+S)</button>
        <button class="btn" id="btn-cancelar">Cancelar</button>
        <span class="estado" id="estado-salvo">${nova ? 'Nova denúncia — ainda não salva' : 'Sem alterações'}</span>
        ${nova ? '' : '<button class="btn perigo" id="btn-excluir" style="margin-left:auto">Excluir</button>'}
      </div>
    </div>

    <aside class="lateral-ficha">
      <section class="cartao"><h3>Pronta para envio?</h3><div class="corpo" id="painel-checklist"></div></section>
      <section class="cartao"><h3>Possíveis ligações <small id="n-ligacoes"></small></h3><div class="corpo" id="painel-ligacoes"></div></section>
      ${nova ? '' : `<section class="cartao"><h3>Histórico</h3><div class="corpo"><ul class="historico">${(d.historico || []).slice().reverse().map((h) => `<li><time>${new Date(h.quando).toLocaleString('pt-BR')} · ${esc(h.usuario || '')}</time>${esc(h.texto)}</li>`).join('')}</ul></div></section>`}
    </aside>
  </div>
  ${datalist('dl-formas', [...M.FORMAS, ...denuncias.map((x) => x.formaRecebimento)])}
  ${datalist('dl-outras', denuncias.map((x) => x.culturas.outras).filter((x) => x && x !== 'Outras'))}
  ${datalist('dl-empresas', denuncias.map((x) => x.denunciado.empresa))}
  <datalist id="dl-ibge">${DATALIST_IBGE}</datalist>
  ${datalist('dl-acoes', ['Investigar', 'Contatar potencial vendedor em fevereiro', 'Contatar potencial vendedor em julho', 'Cobrar MAPA', 'Encaminhar SEAPI', 'Revisitar', 'Definir melhor endereçamento', 'Verificar com o denunciante'])}
  ${datalist('dl-parceiros', [...M.PARCEIROS, ...denuncias.map((x) => x.parceiros.status).filter((x) => x && x.length < 40)])}
  ${datalist('dl-par-situacao', denuncias.map((x) => x.parceiros.situacao).filter((x) => x && x.length < 40))}
  ${datalist('dl-resumos', [...M.RESUMOS_RETORNO, ...denuncias.map((x) => x.orgao.resumo)])}
  </div>`;

  const form = $('#form-ficha');
  const marcarSujo = () => {
    ficha.sujo = true;
    const e = $('#estado-salvo');
    e.textContent = 'Alterações não salvas';
    e.classList.add('sujo');
  };
  form.addEventListener('input', (e) => {
    const el = e.target;
    if (el.dataset.orgao !== undefined) return;
    if (!el.dataset.c) return;
    let v = el.type === 'checkbox' ? el.checked : el.value;
    if (el.dataset.c === 'ano') v = parseInt(v, 10) || null;
    pôr(ficha.d, el.dataset.c, v);
    marcarSujo();
    if (el.dataset.c === 'status') {
      const s = statusInfo(v);
      el.style.background = s.cor; el.style.color = s.texto;
      $('#desc-status').textContent = s.desc;
    }
    if (el.dataset.c === 'orgao.orgaos') $$('[data-orgao]').forEach((c) => { c.checked = norm(v).includes(norm(c.dataset.orgao)); });
    atualizarLaterais();
  });
  form.addEventListener('change', (e) => {
    const el = e.target;
    if (el.dataset.orgao === undefined) return;
    const atuais = ficha.d.orgao.orgaos && ficha.d.orgao.orgaos !== 'x'
      ? ficha.d.orgao.orgaos.split(/\s*\|\s*/).filter(Boolean) : [];
    let nova = atuais.filter((t) => norm(t) !== norm(el.dataset.orgao));
    if (el.checked && !atuais.some((t) => norm(t).includes(norm(el.dataset.orgao)))) nova.push(el.dataset.orgao);
    if (!el.checked) nova = nova.map((t) => t.replace(new RegExp(el.dataset.orgao.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), '').trim()).filter(Boolean);
    ficha.d.orgao.orgaos = nova.join(' | ');
    $('[data-c="orgao.orgaos"]').value = ficha.d.orgao.orgaos;
    marcarSujo();
  });
  $('#in-cnpj').addEventListener('blur', (e) => {
    const dg = M.soDigitos(e.target.value);
    let f = '';
    if (dg.length === 14) f = dg.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');
    else if (dg.length === 11) f = dg.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
    if (f && f !== e.target.value) { e.target.value = f; ficha.d.denunciado.cnpj = f; marcarSujo(); atualizarLaterais(); }
  });
  $('#btn-mapa').onclick = () => {
    const c = M.lerCoordenadas(ficha.d.denunciado.coordenadas);
    const alvo = c ? `${c.lat.toFixed(6)},${c.lng.toFixed(6)}` : [ficha.d.denunciado.endereco, ficha.d.denunciado.localidade, ficha.d.denunciado.municipio].filter(Boolean).join(', ');
    if (!alvo) return avisar('Preencha coordenadas, endereço ou município.', true);
    chamar('abrirLink', 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(alvo)).catch((e) => avisar(e.message, true));
  };
  $('#btn-salvar').onclick = salvarFicha;
  $('#btn-cancelar').onclick = async () => {
    if (ficha.sujo && !(await confirmar('Descartar alterações?', 'As alterações feitas nesta ficha serão perdidas.', 'Descartar', true))) return;
    ficha.sujo = false;
    if (nova) ir('lista'); else ir('ficha', d.id);
  };
  $('#f-voltar').onclick = () => ir(telaAnteriorAFicha || 'lista');
  if (!nova) $('#btn-excluir').onclick = async () => {
    if (!(await confirmar(`Excluir a denúncia ${d.protocolo}?`, 'Ela sai da lista. Uma cópia de segurança é feita antes, e o registro fica guardado na lixeira interna do banco.', 'Excluir', true))) return;
    try {
      await chamar('excluir', d.id);
      ficha.sujo = false;
      await carregar();
      avisar('Denúncia excluída.');
      ir('lista');
    } catch (err) { avisar(err.message, true); }
  };
  // ---- município pela lista oficial ----
  const desenharMunicipios = () => {
    const lista = ficha.d.denunciado.municipios || [];
    $('#mun-chips').innerHTML = lista.map((m, i) => `<span class="chip-mun">${esc(Padronizar.rotuloMunicipio(m))}<button type="button" data-tirar="${i}" title="Remover">×</button></span>`).join('');
    $$('#mun-chips [data-tirar]').forEach((b) => b.addEventListener('click', () => {
      ficha.d.denunciado.municipios.splice(+b.dataset.tirar, 1);
      ficha.d.denunciado.municipio = Padronizar.textoMunicipios(ficha.d.denunciado.municipios);
      marcarSujo(); desenharMunicipios(); atualizarLaterais();
    }));
    const dica = $('#mun-dica');
    const antigo = (ficha.original?.denunciado.municipio || '').trim();
    if (!lista.length && antigo) {
      const a = Padronizar.analisarMunicipio(antigo);
      dica.innerHTML = `Na planilha estava: <b>“${esc(antigo)}”</b>. ${a && a.municipios.length ? `<a href="#" id="mun-usar">Usar ${esc(Padronizar.textoMunicipios(a.municipios))}${a.localidade ? ` (localidade: ${esc(a.localidade)})` : ''}</a>` : 'Escolha o município na lista.'}`;
      if ($('#mun-usar')) $('#mun-usar').onclick = (e) => {
        e.preventDefault();
        ficha.d.denunciado.municipios = a.municipios.map(({ ibge, nome, uf }) => ({ ibge, nome, uf }));
        ficha.d.denunciado.municipio = Padronizar.textoMunicipios(a.municipios);
        if (a.localidade && !ficha.d.denunciado.localidade) { ficha.d.denunciado.localidade = a.localidade; $('[data-c="denunciado.localidade"]').value = a.localidade; }
        marcarSujo(); desenharMunicipios(); atualizarLaterais();
      };
    } else {
      dica.textContent = lista.length ? '' : 'Digite e escolha na lista. Pode adicionar mais de um.';
    }
  };
  const adicionarMunicipio = () => {
    const inp = $('#mun-busca');
    const v = inp.value.trim();
    if (!v) return;
    let m = IBGE_POR_ROTULO.get(v);
    if (!m) {
      const r = Padronizar.buscarMunicipio(v.replace(/\s+-\s+[A-Z]{2}$/, ''), '');
      if (!r) { avisar(`“${v}” não está na lista oficial de municípios.`, true); return; }
      m = r.m;
      if (r.tipo !== 'exato') avisar(`Entendi como ${Padronizar.rotuloMunicipio(m)}.`);
    }
    ficha.d.denunciado.municipios = ficha.d.denunciado.municipios || [];
    if (!ficha.d.denunciado.municipios.some((x) => x.ibge === m.ibge)) ficha.d.denunciado.municipios.push({ ibge: m.ibge, nome: m.nome, uf: m.uf });
    ficha.d.denunciado.municipio = Padronizar.textoMunicipios(ficha.d.denunciado.municipios);
    inp.value = '';
    marcarSujo(); desenharMunicipios(); atualizarLaterais();
  };
  $('#mun-busca').addEventListener('change', adicionarMunicipio);
  $('#mun-busca').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); adicionarMunicipio(); } });
  $('#mun-caixa').addEventListener('click', (e) => { if (e.target.id === 'mun-caixa') $('#mun-busca').focus(); });
  desenharMunicipios();

  atualizarLaterais();
  if (nova) $('[data-c="formaRecebimento"]').focus();
}
let telaAnteriorAFicha = 'lista';

let esperaLaterais;
function atualizarLaterais() {
  clearTimeout(esperaLaterais);
  esperaLaterais = setTimeout(() => {
    if (!ficha) return;
    const d = ficha.d;
    const ck = M.checklist(d);
    const ok = ck.filter((c) => c.ok).length;
    $('#painel-checklist').innerHTML = `<div class="progresso"><div style="width:${(ok / ck.length) * 100}%"></div></div>
      <ul class="checklist">${ck.map((c) => `<li>${c.ok ? ICONE.ok : ICONE.falta}${esc(c.item)}</li>`).join('')}</ul>
      <div class="dica" style="margin-top:10px;color:var(--texto-3);font-size:12px">${ok === ck.length ? 'Tudo preenchido: a denúncia pode ser marcada como VÁLIDA e enviada.' : `Faltam ${ck.length - ok} item(ns). Sem eles a denúncia costuma ficar como NÃO ENVIADA ou INVESTIGAR.`}</div>`;

    const lig = ligacoesDe(d);
    $('#n-ligacoes').textContent = lig.length ? lig.length : '';
    $('#painel-ligacoes').innerHTML = lig.length
      ? lig.slice(0, 15).map((x) => `<div class="ligacao" data-abrir="${x.d.id}"><div class="l1"><b>${esc(x.d.protocolo)}</b>${chip(x.d.status, '')}<span class="por">${esc(x.por.join(', '))}</span></div><div class="l2">${esc(nomeDe(x.d))}${x.d.denunciado.municipio ? ' · ' + esc(x.d.denunciado.municipio) : ''}</div></div>`).join('')
      : '<div class="vazio" style="padding:6px">Nenhuma outra denúncia com o mesmo CNPJ, telefone, nome, empresa ou local.</div>';
    $$('#painel-ligacoes [data-abrir]').forEach((el) => el.addEventListener('click', () => { telaAnteriorAFicha = 'lista'; ir('ficha', el.dataset.abrir); }));

    const c = M.lerCoordenadas(d.denunciado.coordenadas);
    $('#coord-dica').textContent = d.denunciado.coordenadas ? (c ? `Lido como ${c.lat.toFixed(5)}, ${c.lng.toFixed(5)}` : 'Não consegui ler estas coordenadas') : '';

    const urls = String(d.denunciado.redeSocial || '').match(/https?:\/\/[^\s|]+/g) || [];
    $('#links-rede').innerHTML = urls.map((u, i) => `<a href="#" data-url="${esc(u)}">${ICONE.link.replace('class="icone"', 'class="icone" style="width:13px;height:13px;vertical-align:-2px"')} link ${i + 1}</a>`).join(' &nbsp; ');
    $$('#links-rede [data-url]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); chamar('abrirLink', a.dataset.url).catch((er) => avisar(er.message, true)); }));

    const vincs = protocolosCitados(d.vinculos).map((p) => denuncias.find((x) => M.chaveProtocolo(x.protocolo) === p)).filter(Boolean);
    $('#vinculos-links').innerHTML = vincs.map((x) => `<button class="btn pequeno" type="button" data-abrir="${x.id}">Abrir ${esc(x.protocolo)}</button>`).join(' ');
    $$('#vinculos-links [data-abrir]').forEach((b) => b.addEventListener('click', () => ir('ficha', b.dataset.abrir)));
  }, 150);
}

async function salvarFicha() {
  if (!ficha) return;
  const d = ficha.d;
  if (!d.protocolo || !/^\d{1,4}\s*[\/.]\s*(\d{2}|\d{4})$/.test(d.protocolo.trim())) {
    if (!(await confirmar('Protocolo fora do padrão', `O protocolo “${esc(d.protocolo)}” não está no formato 001/26 (ou 001/2026). Salvar assim mesmo?`, 'Salvar assim'))) return;
  }
  const btn = $('#btn-salvar');
  btn.disabled = true;
  try {
    const salvo = await chamar('salvar', d);
    const i = denuncias.findIndex((x) => x.id === salvo.id);
    if (i >= 0) denuncias[i] = salvo; else denuncias.push(salvo);
    ligacoesIdx = null;
    $('#nav-total').textContent = denuncias.length;
    atualizarContadorPadronizar();
    ficha.sujo = false;
    avisar(ficha.nova ? `Denúncia ${salvo.protocolo} registrada.` : 'Alterações salvas.');
    ir('ficha', salvo.id);
  } catch (err) {
    avisar(err.message, true);
  } finally {
    if (btn.isConnected) btn.disabled = false;
  }
}

// lembrar de onde a ficha foi aberta
document.addEventListener('click', () => { if (telaAtual && telaAtual !== 'ficha' && telaAtual !== 'nova') telaAnteriorAFicha = telaAtual; }, true);

// =====================================================================
//  MAPA
// =====================================================================
function telaMapa(p) {
  const lista = filtrar();
  const comCoord = lista.map((d) => {
    const c = M.lerCoordenadas(d.denunciado.coordenadas);
    if (c) return { d, c };
    const m = (d.denunciado.municipios || [])[0] && Padronizar.porCodigo.get(d.denunciado.municipios[0].ibge);
    // sem coordenada: mostra na sede do município (com um pequeno deslocamento para não sobrepor)
    if (m) { const k = (d.numero || 0) * 2.399; return { d, c: { lat: m.lat + Math.sin(k) * 0.012, lng: m.lng + Math.cos(k) * 0.012 }, sede: true }; }
    return null;
  }).filter(Boolean);
  const nSede = comCoord.filter((x) => x.sede).length;
  const temFiltro = lista.length !== denuncias.length;
  p.innerHTML = cabecalho('Mapa das denúncias', `${comCoord.length - nSede} pelas coordenadas + ${nSede} na sede do município (círculo vazado)${temFiltro ? ` (de ${lista.length} filtradas na lista)` : ` de ${denuncias.length}`} · o mapa de fundo precisa de internet`,
    temFiltro ? '<button class="btn" id="m-limpar">Mostrar todas</button>' : '') + `
  <div class="conteudo">
    <div class="legenda-mapa">${M.STATUS.filter((s) => comCoord.some((x) => x.d.status === s.id)).map((s) => chip(s.id)).join('')}</div>
    <div id="mapa"></div>
  </div>`;
  if ($('#m-limpar')) $('#m-limpar').onclick = () => { limparFiltros(); telaMapa(p); };
  if (typeof L === 'undefined') { $('#mapa').innerHTML = '<div class="vazio">Mapa indisponível.</div>'; return; }
  mapaLeaflet = L.map('mapa', { preferCanvas: true }).setView([-29.2, -53.5], 7);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 18, attribution: '&copy; colaboradores do OpenStreetMap',
  }).addTo(mapaLeaflet);
  const pontos = [];
  for (const { d, c, sede } of comCoord) {
    const s = statusInfo(d.status);
    const m = L.circleMarker([c.lat, c.lng], sede
      ? { radius: 6, color: s.cor, weight: 3, fillColor: '#ffffff', fillOpacity: 0.9 }
      : { radius: 7, color: '#ffffff', weight: 2, fillColor: s.cor, fillOpacity: 1 }).addTo(mapaLeaflet);
    const div = document.createElement('div');
    div.innerHTML = `<b>${esc(d.protocolo)}</b> · ${esc(s.id)}<br>${esc(nomeDe(d))}<br><span style="color:#666">${esc(d.denunciado.municipio)}</span><br><a href="#">Abrir ficha</a>`;
    div.querySelector('a').addEventListener('click', (e) => { e.preventDefault(); telaAnteriorAFicha = 'mapa'; ir('ficha', d.id); });
    m.bindPopup(div);
    m.bindTooltip(`${d.protocolo} · ${nomeDe(d)}${sede ? ' (sem coordenada: sede do município)' : ''}`);
    pontos.push([c.lat, c.lng]);
  }
  if (pontos.length) mapaLeaflet.fitBounds(pontos, { padding: [30, 30], maxZoom: 12 });
}

// =====================================================================
//  CONFIGURAÇÕES / DADOS
// =====================================================================
async function telaConfig(p) {
  const est = await chamar('estado');
  p.innerHTML = cabecalho('Dados e backup', `Os dados ficam criptografados em: ${esc(est.pasta)}`) + `
  <div class="conteudo">
    <div class="painel-grade">
      <section class="cartao c6"><h3>${ICONE.excel} Importar a planilha antiga</h3><div class="corpo">
        <p style="margin-top:0;color:var(--texto-2);line-height:1.5">Lê o arquivo <b>00_Protocolo_Denúncias.xlsx</b> (com ou sem senha). A <b>cor</b> de cada protocolo vira a <b>situação</b>, conforme a aba “Legenda cores”. Protocolos sem cor entram como <b>A CLASSIFICAR</b> para vocês revisarem.</p>
        <button class="btn primario" id="c-importar">Escolher planilha…</button>
      </div></section>
      <section class="cartao c6"><h3>${ICONE.excel} Exportar para Excel</h3><div class="corpo">
        <p style="margin-top:0;color:var(--texto-2);line-height:1.5">Gera uma planilha com todas as denúncias, com a situação escrita e pintada. Útil para enviar relatórios ou guardar uma cópia fora do sistema. <b>Atenção:</b> o arquivo exportado não tem senha.</p>
        <button class="btn" id="c-exportar">Exportar tudo…</button>
      </div></section>
      <section class="cartao c6"><h3>Cópias de segurança</h3><div class="corpo">
        <p style="margin-top:0;color:var(--texto-2);line-height:1.5">O sistema faz uma cópia automática por dia (guarda as últimas 60) e também antes de importar, excluir ou trocar a senha. As cópias usam a mesma senha. Recomendado: copiar a pasta de vez em quando para um pendrive ou nuvem.</p>
        <div style="display:flex;gap:8px"><button class="btn" id="c-backup">Fazer cópia agora</button><button class="btn" id="c-pasta">Abrir pasta dos dados</button></div>
      </div></section>
      <section class="cartao c6"><h3>Trocar senha</h3><div class="corpo grade g3">
        <label class="campo"><span>Senha atual</span><input type="password" id="s-atual"></label>
        <label class="campo"><span>Nova senha</span><input type="password" id="s-nova"></label>
        <label class="campo"><span>Repita a nova</span><input type="password" id="s-nova2"></label>
        <div><button class="btn" id="c-senha">Trocar senha</button></div>
      </div></section>
      <section class="cartao c12"><h3>Significado das situações</h3><div class="corpo">
        <table class="legenda-tabela">${M.STATUS.map((s) => `<tr><td>${chip(s.id)}</td><td>${esc(s.desc)}</td><td class="fraco" style="color:var(--texto-3)">${denuncias.filter((d) => d.status === s.id).length} denúncia(s)</td></tr>`).join('')}</table>
      </div></section>
    </div>
  </div>`;
  $('#c-importar').onclick = importar;
  $('#c-exportar').onclick = () => exportar(null);
  $('#c-backup').onclick = async () => { try { await chamar('fazerBackup'); avisar('Cópia de segurança criada.'); } catch (e) { avisar(e.message, true); } };
  $('#c-pasta').onclick = () => chamar('abrirPasta');
  $('#c-senha').onclick = async () => {
    const a = $('#s-atual').value, n = $('#s-nova').value, n2 = $('#s-nova2').value;
    if (n !== n2) return avisar('As novas senhas não conferem.', true);
    try { await chamar('trocarSenha', a, n); avisar('Senha alterada.'); $$('#s-atual,#s-nova,#s-nova2').forEach((i) => { i.value = ''; }); } catch (e) { avisar(e.message, true); }
  };
}

async function importar() {
  try {
    const arquivo = await chamar('escolherPlanilha');
    if (!arquivo) return;
    let senha = '';
    let previa;
    for (;;) {
      try {
        previa = await chamar('importarPlanilha', arquivo, senha, 'previa');
        break;
      } catch (err) {
        if (err.codigo !== 'SENHA') throw err;
        const r = await dialogo({
          titulo: 'Planilha protegida', html: senha ? '<span style="color:var(--perigo)">Senha incorreta.</span> Tente de novo.' : 'Esta planilha tem senha. Digite a senha do Excel para ler os dados.',
          entrada: { tipo: 'password', dica: 'Senha da planilha' },
          botoes: [{ rotulo: 'Cancelar', valor: null }, { rotulo: 'Abrir', valor: true, classe: 'primario' }],
        });
        if (!r.valor) return;
        senha = r.texto;
      }
    }
    const rs = previa.resumo;
    const linhas = M.STATUS.filter((s) => rs.porStatus[s.id]).map((s) => `<tr><td style="padding:3px 8px 3px 0">${chip(s.id)}</td><td style="text-align:right">${rs.porStatus[s.id]}</td></tr>`).join('');
    const botoes = [{ rotulo: 'Cancelar', valor: null }];
    if (denuncias.length) botoes.push({ rotulo: 'Acrescentar só as novas', valor: 'acrescentar' });
    botoes.push({ rotulo: denuncias.length ? 'Substituir tudo' : 'Importar', valor: 'substituir', classe: denuncias.length ? 'perigo' : 'primario' });
    const r = await dialogo({
      titulo: `Encontradas ${rs.total} denúncias`,
      html: `<table>${linhas}</table>
        ${rs.aConferir ? `<p>${rs.aConferir} ficarão marcadas para conferência (sem cor ou cor fora da legenda).</p>` : ''}
        ${rs.colunasNaoEncontradas.length ? `<p style="color:var(--alerta)">Colunas não encontradas: ${esc(rs.colunasNaoEncontradas.join(', '))}</p>` : ''}
        ${denuncias.length ? `<p><b>Já existem ${denuncias.length} denúncias no sistema.</b> “Substituir tudo” apaga as atuais (com cópia de segurança antes). “Acrescentar” só inclui protocolos que ainda não existem.</p>` : ''}`,
      botoes,
    });
    if (!r.valor) return;
    const res = await chamar('importarPlanilha', arquivo, senha, r.valor);
    await carregar();
    avisar(r.valor === 'acrescentar' ? `${res.resumo.acrescentadas} denúncias acrescentadas.` : `${denuncias.length} denúncias importadas.`);
    ir('painel');
  } catch (err) {
    avisar(err.message, true);
  }
}

async function exportar(ids) {
  try {
    const arq = await chamar('exportarExcel', ids);
    if (arq) avisar('Planilha salva.');
  } catch (err) {
    avisar(err.message, true);
  }
}


// =====================================================================
//  PADRONIZAR (municípios pela lista do IBGE, empresas, infratores, CPF no nome)
// =====================================================================
/* global Padronizar */
let padronizacao = { ignorados: [] };
const IBGE_POR_ROTULO = new Map(Padronizar.LISTA.map(([ibge, nome, uf, lat, lng]) => [`${nome} - ${uf}`, { ibge, nome, uf, lat, lng }]));
const DATALIST_IBGE = [...IBGE_POR_ROTULO.keys()].map((k) => `<option value="${esc(k)}">`).join('');

function pendenciasPadronizar() {
  const ign = new Set(padronizacao.ignorados || []);
  // municípios: agrupa por texto antigo
  const porTexto = new Map();
  for (const d of denuncias) {
    const t = (d.denunciado.municipio || '').trim();
    if (!t || municipioPadronizado(d)) continue;
    if (!porTexto.has(t)) porTexto.set(t, []);
    porTexto.get(t).push(d);
  }
  const municipios = [...porTexto.entries()]
    .filter(([t]) => !ign.has('mun:' + t))
    .map(([t, ds]) => ({ texto: t, ds, analise: Padronizar.analisarMunicipio(t) }))
    .sort((a, b) => b.ds.length - a.ds.length || a.texto.localeCompare(b.texto, 'pt-BR'));
  // sem município, mas com coordenadas: sugere a sede mais próxima
  const porLocal = [];
  for (const d of denuncias) {
    if ((d.denunciado.municipio || '').trim() || municipioPadronizado(d) || ign.has('loc:' + d.id)) continue;
    const c = M.lerCoordenadas(d.denunciado.coordenadas);
    if (!c) continue;
    let melhor = null;
    for (const [ibge, nome, uf, lat, lng] of Padronizar.LISTA) {
      const km = Math.hypot((c.lat - lat) * 111, (c.lng - lng) * 111 * Math.cos(c.lat * Math.PI / 180));
      if (!melhor || km < melhor.km) melhor = { m: { ibge, nome, uf }, km };
    }
    if (melhor && melhor.km <= 40) porLocal.push({ d, ...melhor });
  }
  const itens = (campo) => denuncias.map((d) => ({ id: d.id, valor: d.denunciado[campo], cnpj: d.denunciado.cnpj }));
  const empresas = Padronizar.agruparNomes(itens('empresa'), 'empresa', padronizacao.ignorados);
  const infratores = Padronizar.agruparNomes(itens('nome'), 'infrator', padronizacao.ignorados);
  const documentos = denuncias.map((d) => ({ d, s: Padronizar.separarDoNome(d.denunciado.nome) }))
    .filter((x) => x.s && !ign.has('doc:' + x.d.id));
  return { municipios, porLocal, empresas, infratores, documentos };
}

function atualizarContadorPadronizar() {
  const el = $('#nav-padronizar');
  if (!el) return;
  const p = pendenciasPadronizar();
  const n = p.municipios.length + p.porLocal.length + p.empresas.length + p.infratores.length + p.documentos.length;
  el.textContent = n;
  el.hidden = n === 0;
}

async function aplicarLote(lote, mensagem) {
  if (!lote.length) return;
  try {
    const alteradas = await chamar('aplicarLote', lote);
    for (const a of alteradas) {
      const i = denuncias.findIndex((x) => x.id === a.id);
      if (i >= 0) denuncias[i] = a;
    }
    ligacoesIdx = null;
    atualizarContadorPadronizar();
    avisar(mensagem || `${alteradas.length} denúncia(s) atualizada(s).`);
  } catch (err) {
    avisar(err.message, true);
  }
}

async function ignorar(chave) {
  try {
    padronizacao = await chamar('ignorarPadronizacao', chave, true);
    atualizarContadorPadronizar();
  } catch (err) { avisar(err.message, true); }
}

const juntarLocalidade = (atual, nova) => [...new Set([atual, nova].map((x) => (x || '').trim()).filter(Boolean))].join(' / ');

function loteMunicipio(ds, municipios, localidade, origem) {
  const texto = Padronizar.textoMunicipios(municipios);
  return ds.map((d) => ({
    id: d.id,
    campos: {
      'denunciado.municipios': municipios.map(({ ibge, nome, uf }) => ({ ibge, nome, uf })),
      'denunciado.municipio': texto,
      'denunciado.localidade': juntarLocalidade(d.denunciado.localidade, localidade),
    },
    texto: `Município padronizado: “${origem || d.denunciado.municipio || '(vazio)'}” → “${texto}”${localidade ? ` (localidade: ${localidade})` : ''}`,
  }));
}

const ROTULO_TIPO_MUN = {
  exato: ['Igual à lista oficial', ''],
  provavel: ['Provável erro de digitação', 'aviso'],
  parcial: ['Parte não é município', 'aviso'],
  nao: ['Não encontrado na lista', 'perigo'],
};

function telaPadronizar(p, aba = 'municipios') {
  const pend = pendenciasPadronizar();
  const exatos = pend.municipios.filter((x) => x.analise && x.analise.tipo === 'exato');
  const revisar = pend.municipios.filter((x) => !x.analise || x.analise.tipo !== 'exato');
  const nMun = pend.municipios.length + pend.porLocal.length;
  const abas = [
    ['municipios', 'Municípios', nMun],
    ['empresas', 'Empresas', pend.empresas.length],
    ['infratores', 'Infratores', pend.infratores.length],
    ['documentos', 'CPF/CNPJ no nome', pend.documentos.length],
  ];
  p.innerHTML = cabecalho('Padronizar nomes', 'Nada muda sem a sua confirmação. Antes de cada aplicação é feita uma cópia de segurança, e a grafia antiga fica registrada no histórico de cada denúncia.') + `
  <div class="conteudo">
    <div class="abas">${abas.map(([id, r, n]) => `<button class="aba ${id === aba ? 'ativa' : ''}" data-aba="${id}">${r}<span class="contador-aba ${n ? '' : 'zero'}">${n}</span></button>`).join('')}</div>
    <div id="corpo-aba"></div>
  </div>`;
  $$('.aba', p).forEach((b) => b.addEventListener('click', () => telaPadronizar(p, b.dataset.aba)));
  const corpo = $('#corpo-aba');
  const recarregar = () => telaPadronizar(p, aba);

  if (aba === 'municipios') {
    const nExatos = exatos.reduce((s, x) => s + x.ds.length, 0);
    corpo.innerHTML = `
      ${!nMun ? '<div class="cartao"><div class="vazio">Todos os municípios estão padronizados pela lista oficial do IBGE. 🎉</div></div>' : ''}
      ${exatos.length ? `<section class="cartao bloco"><h3>Iguais à lista oficial <small>${nExatos} denúncia(s)</small></h3><div class="corpo">
        <p class="explica">Só muda acento, maiúscula ou o “/RS”. Ex.: ${exatos.slice(0, 3).map((x) => `“${esc(x.texto)}” → <b>${esc(Padronizar.textoMunicipios(x.analise.municipios))}</b>`).join(', ')}.</p>
        <button class="btn primario" id="pz-exatos">Padronizar estas ${nExatos}</button></div></section>` : ''}
      ${revisar.length ? `<section class="cartao bloco"><h3>Para revisar <small>${revisar.length} grafia(s)</small></h3><div class="corpo">
        <p class="explica">Confira a sugestão. Use × para tirar um município errado e o campo ao lado para incluir outro. O que não for município (distrito, linha, comunidade) vai para “Localidade”.</p>
        <table class="tabela tabela-pz"><thead><tr><th>Como estava</th><th>Sugestão (lista oficial)</th><th>Localidade</th><th></th></tr></thead><tbody>
        ${revisar.map((x, i) => {
          const [rot, cls] = ROTULO_TIPO_MUN[x.analise ? x.analise.tipo : 'nao'];
          return `<tr data-i="${i}">
            <td><div class="original">${esc(x.texto.length > 140 ? x.texto.slice(0, 140) + '…' : x.texto)}</div><div class="fraco">${x.ds.length} denúncia(s) · <span class="marcador ${cls}">${rot}</span></div></td>
            <td><div class="mun-caixa pequena"><span class="chips-sug"></span><input class="add-mun" list="dl-ibge" placeholder="incluir…" autocomplete="off"></div></td>
            <td><input class="entrada loc" value="${esc(x.analise ? x.analise.localidade : '')}" placeholder="—"></td>
            <td class="acoes-linha"><button class="btn pequeno primario aplicar">Aplicar</button><button class="btn pequeno ign" title="Deixar como está e não mostrar mais">Manter</button></td>
          </tr>`;
        }).join('')}</tbody></table></div></section>` : ''}
      ${pend.porLocal.length ? `<section class="cartao bloco"><h3>Sem município, mas com coordenadas <small>${pend.porLocal.length}</small></h3><div class="corpo">
        <p class="explica">Sugestão pela <b>sede de município mais próxima</b> das coordenadas. Confira: perto da divisa, a sede mais próxima pode ser de outro município.</p>
        <table class="tabela tabela-pz"><thead><tr><th>Denúncia</th><th>Coordenadas</th><th>Sugestão</th><th></th></tr></thead><tbody>
        ${pend.porLocal.map((x, i) => `<tr data-l="${i}"><td><b>${esc(x.d.protocolo)}</b><div class="fraco">${esc(nomeDe(x.d))}</div></td><td class="fraco">${esc(x.d.denunciado.coordenadas.slice(0, 60))}</td>
          <td><b>${esc(Padronizar.rotuloMunicipio(x.m))}</b><div class="fraco">sede a ${x.km.toFixed(0)} km</div></td>
          <td class="acoes-linha"><button class="btn pequeno primario aplicar-l">Aplicar</button><button class="btn pequeno ign-l">Ignorar</button></td></tr>`).join('')}
        </tbody></table><button class="btn" id="pz-local-todos" style="margin-top:10px">Aplicar todas as ${pend.porLocal.length} sugestões</button></div></section>` : ''}
      <datalist id="dl-ibge">${DATALIST_IBGE}</datalist>`;

    if ($('#pz-exatos')) $('#pz-exatos').onclick = async () => {
      const lote = exatos.flatMap((x) => loteMunicipio(x.ds, x.analise.municipios, x.analise.localidade, x.texto));
      await aplicarLote(lote, `${lote.length} denúncia(s) com município padronizado.`);
      recarregar();
    };
    // linhas de revisão: cada uma com sua lista editável
    $$('tr[data-i]', corpo).forEach((tr) => {
      const x = revisar[+tr.dataset.i];
      const sel = (x.analise ? x.analise.municipios : []).map(({ ibge, nome, uf }) => ({ ibge, nome, uf }));
      const desenhar = () => {
        $('.chips-sug', tr).innerHTML = sel.map((m, j) => `<span class="chip-mun">${esc(Padronizar.rotuloMunicipio(m))}<button type="button" data-j="${j}">×</button></span>`).join('') || '<span class="fraco">nenhum</span>';
        $$('.chips-sug [data-j]', tr).forEach((b) => b.addEventListener('click', () => { sel.splice(+b.dataset.j, 1); desenhar(); }));
      };
      const add = $('.add-mun', tr);
      const incluir = () => {
        const m = IBGE_POR_ROTULO.get(add.value.trim()) || Padronizar.buscarMunicipio(add.value, '')?.m;
        if (!m) { if (add.value.trim()) avisar('Não está na lista oficial.', true); return; }
        if (!sel.some((s) => s.ibge === m.ibge)) sel.push({ ibge: m.ibge, nome: m.nome, uf: m.uf });
        add.value = '';
        desenhar();
      };
      add.addEventListener('change', incluir);
      add.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); incluir(); } });
      desenhar();
      $('.aplicar', tr).onclick = async () => {
        if (!sel.length) return avisar('Escolha pelo menos um município da lista, ou clique em “Manter”.', true);
        await aplicarLote(loteMunicipio(x.ds, sel, $('.loc', tr).value.trim(), x.texto), `“${x.texto.slice(0, 40)}” padronizado em ${x.ds.length} denúncia(s).`);
        recarregar();
      };
      $('.ign', tr).onclick = async () => { await ignorar('mun:' + x.texto); recarregar(); };
    });
    $$('tr[data-l]', corpo).forEach((tr) => {
      const x = pend.porLocal[+tr.dataset.l];
      $('.aplicar-l', tr).onclick = async () => { await aplicarLote(loteMunicipio([x.d], [x.m], '', ''), 'Município definido pela localização.'); recarregar(); };
      $('.ign-l', tr).onclick = async () => { await ignorar('loc:' + x.d.id); recarregar(); };
    });
    if ($('#pz-local-todos')) $('#pz-local-todos').onclick = async () => {
      if (!(await confirmar('Aplicar todas as sugestões pela localização?', `${pend.porLocal.length} denúncias vão receber o município da sede mais próxima das coordenadas.`, 'Aplicar todas'))) return;
      await aplicarLote(pend.porLocal.flatMap((x) => loteMunicipio([x.d], [x.m], '', '')), 'Municípios definidos pela localização.');
      recarregar();
    };
    return;
  }

  if (aba === 'empresas' || aba === 'infratores') {
    const tipo = aba === 'empresas' ? 'empresa' : 'infrator';
    const campoDen = tipo === 'empresa' ? 'empresa' : 'nome';
    const grupos = aba === 'empresas' ? pend.empresas : pend.infratores;
    const exatosG = grupos.filter((g) => g.tipo === 'exato');
    corpo.innerHTML = `
      ${!grupos.length ? `<div class="cartao"><div class="vazio">Nenhum ${tipo === 'empresa' ? 'nome de empresa' : 'nome de infrator'} com grafias diferentes para revisar.</div></div>` : ''}
      ${exatosG.length ? `<div class="aviso-conferir" style="margin-bottom:14px;background:var(--marca-clara);color:var(--marca-escura);border-color:#bcdccd">
        ${exatosG.length} grupo(s) só diferem em acento, maiúscula ou pontuação.
        <button class="btn pequeno primario" id="pz-g-exatos" style="margin-left:auto">Unificar estes ${exatosG.length} usando a sugestão</button></div>` : ''}
      <p class="explica">${tipo === 'infrator' ? 'Só a parte do nome é trocada. O que vem depois (ex.: “ - CPF …”, “(apelido)”) continua igual. ' : ''}Desmarque uma grafia se ela for de outra ${tipo === 'empresa' ? 'empresa' : 'pessoa'}. Nomes de pessoas nunca são unificados automaticamente.</p>
      <div class="grupos-pz">${grupos.map((g, i) => `
        <section class="cartao grupo-pz" data-g="${i}">
          <div class="grupo-topo"><span class="marcador ${g.tipo === 'exato' ? '' : 'aviso'}">${esc(g.motivo)}</span></div>
          <div class="corpo">
            ${g.variantes.map((v, j) => `<label class="variante">
              <input type="checkbox" class="inclui" data-j="${j}" checked>
              <input type="radio" name="esc-${i}" class="escolhe" data-j="${j}" ${v.valor === g.sugestao ? 'checked' : ''} title="Usar esta grafia">
              <span class="valor">${esc(v.valor)}</span>
              <a href="#" class="fraco ver" data-j="${j}">${v.n} denúncia(s)</a>
            </label>`).join('')}
            <div class="variante"><span style="width:34px"></span><input type="radio" name="esc-${i}" class="escolhe" data-j="outra"><input class="entrada outra" placeholder="ou digite outra grafia…"></div>
            <div class="acoes-grupo"><button class="btn pequeno primario unificar">Unificar</button><button class="btn pequeno naosao">Não são o mesmo</button></div>
          </div>
        </section>`).join('')}</div>`;
    const loteGrupo = (g, escolhida, incluidas) => {
      const lote = [];
      for (const v of g.variantes) {
        if (!incluidas.includes(v) || v.valor === escolhida) continue;
        for (const id of v.ids) {
          const d = denuncias.find((x) => x.id === id);
          if (!d) continue;
          const atual = d.denunciado[campoDen];
          const novo = Padronizar.trocarParteNome(atual, escolhida, tipo);
          if (novo === atual) continue;
          lote.push({ id, campos: { ['denunciado.' + campoDen]: novo }, texto: `${tipo === 'empresa' ? 'Empresa' : 'Nome do infrator'} padronizado: “${atual}” → “${novo}”` });
        }
      }
      return lote;
    };
    if ($('#pz-g-exatos')) $('#pz-g-exatos').onclick = async () => {
      const lote = exatosG.flatMap((g) => loteGrupo(g, g.sugestao, g.variantes));
      await aplicarLote(lote, `${lote.length} denúncia(s) atualizada(s).`);
      recarregar();
    };
    $$('.grupo-pz', corpo).forEach((el) => {
      const g = grupos[+el.dataset.g];
      const outra = $('.outra', el);
      outra.addEventListener('input', () => { $('.escolhe[data-j="outra"]', el).checked = true; });
      $$('.ver', el).forEach((a) => a.addEventListener('click', (e) => {
        e.preventDefault();
        const v = g.variantes[+a.dataset.j];
        abrirListaCom({ ids: new Set(v.ids), rotuloIds: v.valor });
      }));
      $('.unificar', el).onclick = async () => {
        const r = $('.escolhe:checked', el);
        const escolhida = r?.dataset.j === 'outra' ? outra.value.trim() : g.variantes[+r?.dataset.j]?.valor;
        if (!escolhida) return avisar('Escolha a grafia correta.', true);
        const incluidas = g.variantes.filter((_, j) => $(`.inclui[data-j="${j}"]`, el).checked);
        if (incluidas.length < 2 && !(r?.dataset.j === 'outra' && incluidas.length)) return avisar('Marque pelo menos duas grafias para unificar.', true);
        const lote = loteGrupo(g, escolhida, incluidas);
        if (!lote.length) return avisar('Nada a mudar.', true);
        await aplicarLote(lote, `Unificado como “${escolhida}” em ${lote.length} denúncia(s).`);
        recarregar();
      };
      $('.naosao', el).onclick = async () => { await ignorar(g.chave); recarregar(); };
    });
    return;
  }

  if (aba === 'documentos') {
    const docs = pend.documentos;
    corpo.innerHTML = !docs.length ? '<div class="cartao"><div class="vazio">Nenhum CPF, CNPJ ou telefone misturado no nome do infrator.</div></div>' : `
      <p class="explica">O número sai do nome e vai para o campo certo (CNPJ/CPF ou Contato). Se o campo já tiver outro número, os dois ficam, separados por “|”.</p>
      <section class="cartao"><table class="tabela tabela-pz"><thead><tr><th style="width:30px"><input type="checkbox" id="doc-todos" checked></th><th>Denúncia</th><th>Nome hoje</th><th>Como fica</th></tr></thead><tbody>
      ${docs.map((x, i) => `<tr><td><input type="checkbox" class="doc" data-i="${i}" checked></td><td><b>${esc(x.d.protocolo)}</b></td>
        <td class="fraco">${esc(x.d.denunciado.nome)}</td>
        <td><b>${esc(x.s.nome)}</b>${x.s.documentos.length ? `<div class="fraco">CNPJ/CPF: ${esc(x.s.documentos.join(' | '))}</div>` : ''}${x.s.telefones.length ? `<div class="fraco">Contato: ${esc(x.s.telefones.join(' | '))}</div>` : ''}</td></tr>`).join('')}
      </tbody></table>
      <div class="rodape-tabela"><button class="btn primario" id="doc-aplicar">Aplicar nos marcados</button><button class="btn" id="doc-ignorar">Manter os desmarcados como estão</button></div></section>`;
    if (!docs.length) return;
    $('#doc-todos').onchange = (e) => $$('.doc', corpo).forEach((c) => { c.checked = e.target.checked; });
    const juntar = (atual, novos) => {
      const partes = String(atual || '').split('|').map((s) => s.trim()).filter(Boolean);
      for (const n of novos) if (!partes.some((p) => M.soDigitos(p) === M.soDigitos(n))) partes.push(n);
      return partes.join(' | ');
    };
    $('#doc-aplicar').onclick = async () => {
      const lote = $$('.doc:checked', corpo).map((c) => {
        const { d, s } = docs[+c.dataset.i];
        const campos = { 'denunciado.nome': s.nome };
        if (s.documentos.length) campos['denunciado.cnpj'] = juntar(d.denunciado.cnpj, s.documentos);
        if (s.telefones.length) campos['denunciado.contato'] = juntar(d.denunciado.contato, s.telefones);
        return { id: d.id, campos, texto: `CPF/CNPJ/telefone retirado do nome: “${d.denunciado.nome}” → “${s.nome}”` };
      });
      if (!lote.length) return avisar('Nenhuma linha marcada.', true);
      await aplicarLote(lote);
      recarregar();
    };
    $('#doc-ignorar').onclick = async () => {
      for (const c of $$('.doc:not(:checked)', corpo)) await ignorar('doc:' + docs[+c.dataset.i].d.id);
      recarregar();
    };
  }
}

iniciar().catch((e) => avisar(e.message, true));
