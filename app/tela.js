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
  const cs = d.culturas || {};
  const l = M.CULTURAS.filter((c) => cs[c.id] === true).map((c) => c.nome);
  if (cs.outras) l.push(cs.outras); // só antes da migração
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
const parceirosDe = (d) => (Array.isArray(d.parceiros) ? d.parceiros : []);
const orgaosDe = (d) => (Array.isArray(d.orgaos) ? d.orgaos : []);
// órgãos/parceiros a que a denúncia foi encaminhada: os das ações em que ela está
// (os envios anteriores ficam guardados e aparecem só na aba "Envios anteriores" da ficha)
const acoesDe = (d) => (typeof acoes !== 'undefined' && d.id ? acoes.filter((a) => (a.denuncias || []).includes(d.id)) : []);
const nomesOrgaos = (d) => [...new Set(acoesDe(d).flatMap((a) => a.orgaos || []).filter(Boolean))];
const nomesParceiros = (d) => [...new Set(acoesDe(d).flatMap((a) => a.parceiros || []).filter(Boolean))];
function dataEnvio(d) {
  return [...orgaosDe(d), ...parceirosDe(d)].map((x) => primeiraData(x.datasEnvio)).find(Boolean) || '';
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

const ICONE_IND = {
  total: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="2.5" width="8" height="4" rx="1.2"/><path d="M16 4.5h2a2 2 0 0 1 2 2V20a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6.5a2 2 0 0 1 2-2h2"/><path d="M8.5 13.5l2.5 2.5 4.5-5"/></svg>',
  aberto: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  retorno: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4z"/></svg>',
  fiscal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21.5c-4.6-1.7-8-6-8-11V5l8-3 8 3v5.5c0 5-3.4 9.3-8 11z"/><path d="m8.5 12 2.5 2.5 4.5-5"/></svg>',
  conferir: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/></svg>',
};

// =====================================================================
//  Estado
// =====================================================================
let denuncias = [];
let telaAtual = '';
let ficha = null; // { d, original, sujo }
let acoes = []; // ações de combate (tela em acoes.js)
let fichaAcao = null; // { a, original, sujo, nova }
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

let cadastros = { orgaos: [], parceiros: [], culturas: [] };
const ativosDe = (tipo) => cadastros[tipo].filter((x) => x.ativo).map((x) => x.nome);

async function carregar() {
  denuncias = await chamar('listar');
  acoes = await chamar('listarAcoes');
  $('#nav-acoes').textContent = acoes.length;
  cadastros = await chamar('listarCadastros');
  M.definirCadastros(cadastros);
  padronizacao = await chamar('lerPadronizacao');
  try { codigosDen = await chamar('codigosDenunciantes'); } catch { codigosDen = []; }
  ligacoesIdx = null;
  $('#nav-total').textContent = denuncias.length;
  atualizarContadorPadronizar();
}

// =====================================================================
//  Avisos e diálogos
// =====================================================================
// Aviso no estilo do SSOUL: sobe de baixo, o ícone dá um pulo (o ✓ se desenha)
// e uma barrinha mostra quanto tempo falta. O tipo (ícone e cor) sai do texto.
const ICONE_AVISO = {
  ok: '<circle cx="12" cy="12" r="9"/><path class="tique" d="m8.5 12.3 2.4 2.4 4.6-5"/>',
  del: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',
  warn: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5h.01"/>',
};
function tipoAviso(msg, erro) {
  if (erro) return 'err';
  const m = msg.toLowerCase();
  if (/exclu|apagad|removid|desativad/.test(m)) return 'del';
  if (/atenção|não foi possível|salve ou cancele|inválid/.test(m)) return 'warn';
  return 'ok';
}
let avisoTempo = null;
function avisar(msg, erro = false) {
  $$('.aviso-toast').forEach((x) => x.remove()); // um aviso por vez
  clearTimeout(avisoTempo);
  const k = tipoAviso(msg, erro);
  const ms = erro ? 5000 : Math.min(5200, 2600 + msg.length * 25);
  const t = document.createElement('div');
  t.className = 'aviso-toast';
  t.dataset.k = k;
  t.style.setProperty('--td', ms + 'ms');
  t.setAttribute('role', erro ? 'alert' : 'status');
  t.innerHTML = `<span class="ti" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONE_AVISO[k === 'err' ? 'warn' : k]}</svg></span><span class="tmsg"></span><i class="tbar" aria-hidden="true"></i>`;
  t.querySelector('.tmsg').textContent = msg;
  document.body.appendChild(t);
  void t.offsetWidth; // garante a animação de entrada
  t.classList.add('on');
  const fechar = () => { t.classList.remove('on'); setTimeout(() => t.remove(), 350); };
  t.addEventListener('click', () => { clearTimeout(avisoTempo); fechar(); });
  avisoTempo = setTimeout(fechar, ms);
}

// Denúncia nova cadastrada: a tela atrás fica desfocada e um cartão no centro
// confirma "Denúncia Protocolada". Some sozinho; clique, Esc ou Enter fecham antes.
function celebrarProtocolo(protocolo) {
  $$('.protocolada').forEach((x) => x.remove());
  $$('.aviso-toast').forEach((x) => x.remove());
  const el = document.createElement('div');
  el.className = 'protocolada';
  el.setAttribute('role', 'status');
  el.innerHTML = `<div class="protocolada-cartao">
      <svg class="protocolada-selo" viewBox="0 0 64 64" aria-hidden="true">
        <circle class="anel" cx="32" cy="32" r="28"/><path class="tique" d="M20 33.5l8 8 16-17"/>
      </svg>
      <h2>Denúncia Protocolada</h2>
      ${protocolo ? `<p>Protocolo <b>${esc(protocolo)}</b></p>` : ''}
    </div>`;
  document.body.appendChild(el);
  void el.offsetWidth; // garante a animação de entrada
  el.classList.add('on');
  let tempo = null;
  const fechar = () => {
    clearTimeout(tempo);
    document.removeEventListener('keydown', tecla, true);
    el.classList.remove('on');
    el.classList.add('saindo');
    setTimeout(() => el.remove(), 400);
  };
  const tecla = (e) => {
    if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); fechar(); }
  };
  el.addEventListener('click', fechar);
  document.addEventListener('keydown', tecla, true);
  tempo = setTimeout(fechar, 2600);
}

// Fecha o diálogo na hora (a camada fica livre para outro), mas deixa uma cópia
// "fantasma" sumindo por cima por um instante, para a saída ser suave.
function sairDialogo(camada) {
  const fundo = camada.firstElementChild;
  if (fundo && !Vida.calmo()) {
    const fantasma = fundo.cloneNode(true);
    fantasma.classList.add('saindo');
    fantasma.setAttribute('aria-hidden', 'true');
    document.body.appendChild(fantasma);
    setTimeout(() => fantasma.remove(), 200);
  }
  camada.innerHTML = '';
}

// Diálogo genérico. Campos com atributo name dentro do html são devolvidos em "campos".
// validar(campos, valor) pode devolver uma mensagem de erro para manter o diálogo aberto.
// aoAbrir(camada, fechar): para diálogos com controles próprios.
function dialogo({ titulo, html, botoes = [{ rotulo: 'OK', valor: true, classe: 'primario' }], entrada, largura, validar, aoAbrir }) {
  return new Promise((resolve) => {
    const camada = $('#camada-dialogo');
    camada.innerHTML = `<div class="fundo-dialogo"><div class="dialogo" role="dialog" aria-modal="true" ${largura ? `style="width:min(${largura}px,94vw)"` : ''}>
      <h3>${esc(titulo)}</h3>
      <div class="corpo">${html || ''}${entrada ? `<div class="campo" style="margin-top:12px"><input id="dialogo-entrada" class="entrada" type="${entrada.tipo || 'text'}" placeholder="${esc(entrada.dica || '')}"></div>` : ''}
        <div class="erro-msg dialogo-erro" role="alert"></div></div>
      <div class="rodape">${botoes.map((b, i) => `<button class="btn ${b.classe || ''}" data-i="${i}">${esc(b.rotulo)}</button>`).join('')}</div>
    </div></div>`;
    const coletar = () => {
      const o = {};
      $$('[name]', camada).forEach((el) => {
        if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; } else if (el.type === 'checkbox') o[el.name] = el.checked;
        else o[el.name] = el.value;
      });
      return o;
    };
    let fechando = false;
    const fechar = async (valor) => {
      if (fechando) return;
      const campos = coletar();
      const texto = entrada ? $('#dialogo-entrada').value : '';
      if (valor && validar) {
        const erro = await validar(campos, valor);
        if (erro) { $('.dialogo-erro', camada).textContent = erro; return; }
      }
      fechando = true;
      sairDialogo(camada);
      document.removeEventListener('keydown', tecla, true);
      resolve({ valor, texto, campos });
    };
    const temCampos = entrada || $$('[name]', camada).length > 0;
    const tecla = (e) => {
      if (e.target.closest && e.target.closest('.lista-sel')) return; // teclas da lista de escolha aberta
      if (e.target.classList && e.target.classList.contains('lista-aberta')) return;
      if (e.target.closest && e.target.closest('[data-enter-proprio]')) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fechar(null); }
      if (e.key === 'Enter' && temCampos && /^(INPUT|SELECT)$/.test(e.target.tagName) && !['checkbox', 'radio'].includes(e.target.type)) {
        e.preventDefault(); e.stopPropagation(); fechar(botoes[botoes.length - 1].valor);
      }
    };
    document.addEventListener('keydown', tecla, true);
    $$('.dialogo [data-i]', camada).forEach((b) => b.addEventListener('click', () => fechar(botoes[+b.dataset.i].valor)));
    $('.fundo-dialogo', camada).addEventListener('mousedown', (e) => { if (e.target.classList.contains('fundo-dialogo') && !temCampos) fechar(null); });
    const foco = entrada ? $('#dialogo-entrada') : $$('.dialogo input:not([type=radio]):not([type=checkbox]), .dialogo select', camada)[0];
    if (foco) foco.focus();
    else $('.dialogo .btn.primario, .dialogo .btn.perigo, .dialogo .btn', camada)?.focus();
    if (aoAbrir) aoAbrir(camada, fechar);
  });
}

// Botão "ocupado": impede clique duplo e mostra que está trabalhando
async function ocupado(btn, fn) {
  if (!btn || btn.disabled) return undefined;
  btn.disabled = true;
  btn.classList.add('carregando');
  try {
    return await fn();
  } finally {
    if (btn.isConnected) { btn.disabled = false; btn.classList.remove('carregando'); }
  }
}

// Cobre a tela com uma mensagem enquanto algo demorado acontece (ex.: ler a planilha)
async function aguarde(msg, fn) {
  const el = document.createElement('div');
  el.className = 'aguarde';
  el.innerHTML = `<div class="aguarde-caixa"><span class="girando"></span>${esc(msg)}</div>`;
  document.body.appendChild(el);
  try {
    return await fn();
  } finally {
    el.remove();
  }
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

// Botão de ajuda (?): clicar abre um balão com a explicação; clicar fora, Esc ou rolar fecha
function ajuda(texto, id = '') {
  return `<button type="button" class="ajuda"${id ? ` id="${id}"` : ''} data-ajuda="${esc(texto)}" aria-label="Ajuda" tabindex="0">?</button>`;
}
const balaoAjuda = document.createElement('div');
balaoAjuda.className = 'balao-ajuda';
balaoAjuda.hidden = true;
balaoAjuda.setAttribute('role', 'tooltip');
document.body.appendChild(balaoAjuda);
let ajudaAberta = null;
function fecharAjuda() { balaoAjuda.hidden = true; ajudaAberta?.classList.remove('aberta'); ajudaAberta = null; }
document.addEventListener('click', (e) => {
  const b = e.target.closest?.('.ajuda');
  if (!b) { if (!e.target.closest?.('.balao-ajuda')) fecharAjuda(); return; }
  e.preventDefault(); e.stopPropagation();
  if (ajudaAberta === b) { fecharAjuda(); return; }
  fecharAjuda();
  ajudaAberta = b;
  b.classList.add('aberta');
  balaoAjuda.textContent = b.dataset.ajuda;
  balaoAjuda.hidden = false;
  const r = b.getBoundingClientRect();
  const w = balaoAjuda.offsetWidth, h = balaoAjuda.offsetHeight;
  const esq = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, window.innerWidth - w - 8));
  const cima = r.bottom + 8 + h > window.innerHeight - 8;
  balaoAjuda.style.left = esq + 'px';
  balaoAjuda.style.top = (cima ? r.top - h - 8 : r.bottom + 8) + 'px';
  balaoAjuda.classList.toggle('acima', cima);
}, true);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ajudaAberta) { e.stopPropagation(); fecharAjuda(); } }, true);
document.addEventListener('scroll', () => { if (ajudaAberta) fecharAjuda(); }, true);
window.addEventListener('resize', () => { if (ajudaAberta) fecharAjuda(); });

// =====================================================================
//  Acesso: entrar, primeiro administrador, atualização da v1.1, recuperação, troca de senha
// =====================================================================
let modoAcesso = 'entrar';
let usuario = null; // { id, login, nome, perfil, trocarSenha }
const ehAdmin = () => usuario?.perfil === 'admin';

const MODOS_ACESSO = {
  entrar: {
    titulo: 'Protocolo Denúncias', texto: 'Entre com o seu usuário e senha.', botao: 'Entrar',
    campos: [['login', 'Usuário', 'text'], ['senha', 'Senha', 'password']],
    links: [['recuperar', 'Esqueci a senha']],
  },
  criar: {
    titulo: 'Bem-vindo(a)', botao: 'Criar administrador e começar',
    texto: 'Crie o primeiro usuário. Ele será o <b>administrador</b>: cadastra as outras pessoas e é o único que exclui denúncias, importa a planilha e restaura cópias. Os dados ficam <b>criptografados</b> neste computador.',
    campos: [['nome', 'Seu nome', 'text'], ['login', 'Usuário (para entrar)', 'text', 'Ex.: maria ou maria.silva'], ['senha', 'Senha', 'password', 'Pelo menos 6 caracteres'], ['senha2', 'Repita a senha', 'password']],
  },
  converter: {
    titulo: 'Novidade: usuários', botao: 'Atualizar e entrar',
    texto: 'A partir desta versão cada pessoa entra com o <b>seu usuário e senha</b>, e o histórico mostra quem fez cada alteração. Digite a senha usada até agora e crie o usuário <b>administrador</b>.',
    campos: [['senhaAntiga', 'Senha usada até agora', 'password'], ['nome', 'Seu nome', 'text'], ['login', 'Usuário do administrador', 'text', 'Ex.: maria ou maria.silva'], ['senha', 'Nova senha do administrador', 'password', 'Pode ser a mesma de antes'], ['senha2', 'Repita a nova senha', 'password']],
  },
  recuperar: {
    titulo: 'Recuperar acesso', botao: 'Recuperar e entrar',
    texto: 'Só para o <b>administrador</b>: use o código de recuperação impresso na configuração. Os demais usuários pedem ao administrador para redefinir a senha.',
    campos: [['codigo', 'Código de recuperação', 'text', 'Formato XXXX-XXXX-XXXX-XXXX-XXXX'], ['login', 'Usuário do administrador', 'text'], ['senha', 'Nova senha', 'password'], ['senha2', 'Repita a nova senha', 'password']],
    links: [['entrar', 'Voltar para a entrada']],
  },
  trocar: {
    titulo: 'Escolha a sua senha', botao: 'Salvar senha e entrar',
    texto: 'Você entrou com uma senha provisória. Escolha agora a sua senha pessoal: só você deve saber.',
    campos: [['senhaAtual', 'Senha provisória', 'password'], ['senha', 'Nova senha', 'password', 'Pelo menos 6 caracteres'], ['senha2', 'Repita a nova senha', 'password']],
    links: [['sair', 'Sair']],
  },
};

async function iniciar() {
  const [est] = await Promise.all([chamar('estado'), Vida.abertura()]);
  $('#info-versao').textContent = 'Versão ' + est.versao;
  if (est.aberto && est.usuario) { usuario = est.usuario; if (!usuario.trocarSenha) return entrarNoApp(); modoAcesso = 'trocar'; }
  else modoAcesso = !est.existe ? 'criar' : est.formato === 1 ? 'converter' : 'entrar';
  mostrarBloqueio();
}

function mostrarBloqueio() {
  const m = MODOS_ACESSO[modoAcesso];
  $('#app').hidden = true;
  $('#bloqueio').hidden = false;
  $('#camada-dialogo').innerHTML = '';
  $('#bloqueio-titulo').textContent = m.titulo;
  $('#bloqueio-texto').innerHTML = m.texto;
  $('#senha-erro').textContent = '';
  $('#btn-entrar').textContent = m.botao;
  $('#campos-acesso').innerHTML = m.campos.map(([id, rotulo, tipo, dica]) => `
    <label class="campo"><span>${rotulo}</span>
      <input id="ac-${id}" name="${id}" type="${tipo}" ${id === 'login' ? 'autocapitalize="off" spellcheck="false"' : ''} ${id === 'codigo' ? 'spellcheck="false" style="text-transform:uppercase;letter-spacing:.06em"' : ''}>
      ${dica ? `<span class="dica">${dica}</span>` : ''}</label>`).join('');
  $('#links-acesso').innerHTML = (m.links || []).map(([alvo, rot]) => `<button type="button" class="link" data-modo="${alvo}">${rot}</button>`).join('');
  $$('#links-acesso [data-modo]').forEach((b) => b.addEventListener('click', async () => {
    if (b.dataset.modo === 'sair') { await chamar('bloquear'); usuario = null; modoAcesso = 'entrar'; }
    else modoAcesso = b.dataset.modo;
    mostrarBloqueio();
  }));
  const ultimo = localStorage.getItem('ultimoLogin') || '';
  if ($('#ac-login') && ultimo && modoAcesso === 'entrar') $('#ac-login').value = ultimo;
  const primeiro = $$('#campos-acesso input').find((i) => !i.value) || $('#campos-acesso input');
  setTimeout(() => primeiro?.focus(), 30);
  const caixa = $('#form-senha');
  caixa.classList.remove('entra');
  void caixa.offsetWidth;
  caixa.classList.add('entra');
}

// A caixa de entrada "balança" quando algo dá errado
function tremerEntrada() {
  const caixa = $('#form-senha');
  caixa.classList.remove('treme');
  void caixa.offsetWidth;
  caixa.classList.add('treme');
}

$('#form-senha').addEventListener('submit', async (e) => {
  e.preventDefault();
  const v = Object.fromEntries($$('#campos-acesso input').map((i) => [i.name, i.value]));
  const erro = $('#senha-erro');
  const btn = $('#btn-entrar');
  if (btn.disabled) return;
  erro.textContent = '';
  // conferências simples antes de chamar
  const vazio = $$('#campos-acesso input').find((i) => !i.value.trim());
  if (vazio) { erro.textContent = 'Preencha todos os campos.'; tremerEntrada(); vazio.focus(); return; }
  if (v.senha2 !== undefined) {
    if (v.senha.length < 6) { erro.textContent = 'A senha precisa ter pelo menos 6 caracteres.'; tremerEntrada(); $('#ac-senha').focus(); return; }
    if (v.senha !== v.senha2) { erro.textContent = 'As senhas não conferem.'; tremerEntrada(); $('#ac-senha2').select(); return; }
  }
  btn.disabled = true;
  btn.classList.add('carregando');
  try {
    let codigo = null;
    if (modoAcesso === 'entrar') usuario = await chamar('entrar', v.login, v.senha);
    else if (modoAcesso === 'criar') ({ usuario, codigo } = await chamar('criarBanco', { nome: v.nome, login: v.login, senha: v.senha }));
    else if (modoAcesso === 'converter') ({ usuario, codigo } = await chamar('converterBanco', { senhaAntiga: v.senhaAntiga, nome: v.nome, login: v.login, senha: v.senha }));
    else if (modoAcesso === 'recuperar') usuario = await chamar('recuperarAcesso', { codigo: v.codigo, login: v.login, senha: v.senha });
    else if (modoAcesso === 'trocar') usuario = await chamar('trocarSenha', v.senhaAtual, v.senha);
    localStorage.setItem('ultimoLogin', usuario.login);
    if (codigo) await mostrarCodigoRecuperacao(codigo, true);
    if (usuario.trocarSenha) { modoAcesso = 'trocar'; mostrarBloqueio(); return; }
    await entrarNoApp(modoAcesso === 'criar' || modoAcesso === 'converter');
  } catch (err) {
    erro.textContent = err.message;
    tremerEntrada();
    const alvo = err.codigo === 'SENHA' ? ($('#ac-senha') || $('#ac-codigo') || $('#ac-senhaAntiga')) : null;
    if (alvo) alvo.select();
  } finally {
    btn.disabled = false;
    btn.classList.remove('carregando');
  }
});

// Mostra o código de recuperação uma única vez, com opção de imprimir
function mostrarCodigoRecuperacao(codigo, primeiraVez = false) {
  return new Promise((resolve) => {
    const camada = $('#camada-dialogo');
    const quando = new Date().toLocaleString('pt-BR');
    camada.innerHTML = `<div class="fundo-dialogo"><div class="dialogo" role="dialog" aria-modal="true" style="width:min(560px,94vw)">
      <h3>Código de recuperação do administrador</h3>
      <div class="corpo">
        <p style="margin-top:0">${primeiraVez ? 'Tudo pronto. ' : ''}Se o administrador esquecer a senha, este código é a <b>única forma</b> de recuperar o acesso aos dados. Ele aparece <b>só agora</b>.</p>
        <div class="codigo-grande">${esc(codigo)}</div>
        <p>Imprima ou anote e guarde num lugar seguro, longe do computador (ex.: cofre ou arquivo da diretoria).${primeiraVez ? '' : ' O código anterior deixa de valer.'}</p>
        <label class="marcar"><input type="checkbox" id="cod-ok"> Imprimi ou anotei o código</label>
      </div>
      <div class="rodape"><button class="btn" id="cod-imprimir">Imprimir</button><button class="btn primario" id="cod-continuar" disabled>Continuar</button></div>
    </div></div>`;
    $('#impressao').innerHTML = `<div class="folha-codigo"><h1>Protocolo Denúncias — código de recuperação</h1>
      <p>Gerado em ${esc(quando)}${usuario ? ` por ${esc(usuario.nome)} (usuário: ${esc(usuario.login)})` : ''}.</p>
      <div class="codigo-grande">${esc(codigo)}</div>
      <p>Use na tela de entrada, em “Esqueci a senha”, para o administrador escolher uma nova senha.<br>Guarde em local seguro. Quem tiver este código consegue abrir os dados.</p></div>`;
    $('#cod-ok').addEventListener('change', (e) => { $('#cod-continuar').disabled = !e.target.checked; });
    $('#cod-imprimir').addEventListener('click', () => { window.print(); $('#cod-ok').checked = true; $('#cod-continuar').disabled = false; });
    $('#cod-continuar').addEventListener('click', () => {
      camada.innerHTML = '';
      $('#impressao').innerHTML = '';
      resolve();
    });
    $('#cod-imprimir').focus();
  });
}

async function entrarNoApp(primeiraVez = false) {
  await carregar();
  setTimeout(() => procurarAtualizacao(false), 1500);
  $('#bloqueio').hidden = true;
  $('#app').hidden = false;
  $('#app').classList.remove('app-entra');
  void $('#app').offsetWidth;
  $('#app').classList.add('app-entra');
  $('#quem-nome').textContent = usuario.nome;
  $('#quem-perfil').textContent = (ehAdmin() ? 'Administrador' : 'Editor') + ' · ' + usuario.login;
  $('#quem-avatar').textContent = usuario.nome.split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();
  $('#nav-usuarios').hidden = !ehAdmin();
  document.body.classList.toggle('perfil-editor', !ehAdmin());
  if ((primeiraVez || denuncias.length === 0) && ehAdmin() && denuncias.length === 0) {
    ir('config');
    avisar('Comece importando a planilha antiga de denúncias.');
  } else {
    ir('painel');
  }
}

async function bloquear() {
  if (ficha?.sujo && !(await confirmar('Sair agora?', 'Há alterações não salvas nesta denúncia. Elas serão perdidas.', 'Sair sem salvar', true))) return;
  ficha = null;
  denuncias = [];
  if (mapaLeaflet) { mapaLeaflet.remove(); mapaLeaflet = null; }
  $('#principal').innerHTML = '';
  await chamar('bloquear');
  $$('.aviso-toast').forEach((x) => x.remove());
  usuario = null;
  modoAcesso = 'entrar';
  mostrarBloqueio();
}
$('#btn-bloquear').addEventListener('click', bloquear);

// =====================================================================
//  Atualização automática do programa
// =====================================================================
let atualizacao = null;

async function procurarAtualizacao(avisarSeNada) {
  try {
    atualizacao = await chamar('verificarAtualizacao');
  } catch (err) {
    if (avisarSeNada) avisar('Não foi possível procurar atualizações agora (sem internet?).', true);
    return null;
  }
  const b = $('#btn-atualizacao');
  b.hidden = !atualizacao.nova;
  if (atualizacao.nova) $('#txt-atualizacao').textContent = `${atualizacao.versao} disponível · clique para atualizar`;
  else if (avisarSeNada) avisar(`Você já está na versão mais nova (${atualizacao.atual}).`);
  return atualizacao;
}
setInterval(() => { if (!$('#app').hidden) procurarAtualizacao(false); }, 6 * 60 * 60 * 1000);

async function oferecerAtualizacao() {
  const a = atualizacao;
  if (!a || !a.nova) return;
  if (!a.automatica) {
    const r = await confirmar(`Versão ${a.versao} disponível`, 'Esta versão precisa ser baixada pela página (arquivo .zip): descompacte por cima da pasta atual do programa. Abrir a página?', 'Abrir página');
    if (r) chamar('abrirLink', a.pagina);
    return;
  }
  const ok = await confirmar(`Atualizar para a versão ${a.versao}?`,
    `<p style="margin-top:0">Você está na versão ${esc(a.atual)}. O programa baixa a versão nova (${Math.max(1, Math.round(a.pacote.tamanho / 1048576))} MB) e abre de novo já atualizado. <b>As denúncias não são tocadas</b>: só os arquivos do programa mudam.</p>
     ${ficha?.sujo ? '<p style="color:var(--perigo)"><b>Atenção:</b> há alterações não salvas na ficha aberta. Salve antes.</p>' : ''}`,
    'Atualizar agora');
  if (!ok) return;
  if (ficha?.sujo) return avisar('Salve ou cancele a ficha aberta antes de atualizar.', true);
  const el = document.createElement('div');
  el.className = 'aguarde';
  el.innerHTML = '<div class="aguarde-caixa"><span class="girando"></span><span id="progresso-atualizacao">Baixando a versão nova…</span></div>';
  document.body.appendChild(el);
  try {
    await chamar('atualizarAgora');
    $('#progresso-atualizacao').textContent = 'Pronto! O programa vai abrir de novo em instantes.';
  } catch (err) {
    el.remove();
    avisar(err.message, true);
  }
}
window.api.aoProgressoAtualizacao(({ recebido, total }) => {
  const el = $('#progresso-atualizacao');
  if (el) el.textContent = total ? `Baixando a versão nova… ${Math.floor((recebido / total) * 100)}%` : `Baixando… ${(recebido / 1048576).toFixed(0)} MB`;
});
$('#btn-atualizacao').addEventListener('click', oferecerAtualizacao);

// Saída automática após 15 minutos sem uso
let ultimoUso = Date.now();
['mousemove', 'keydown', 'mousedown', 'wheel'].forEach((ev) => document.addEventListener(ev, () => { ultimoUso = Date.now(); }, { passive: true }));
setInterval(() => {
  if (!$('#app').hidden && !ficha?.sujo && !fichaAcao?.sujo && Date.now() - ultimoUso > 15 * 60 * 1000) bloquear();
}, 30000);

// =====================================================================
//  Navegação
// =====================================================================
async function ir(tela, param) {
  if (ficha?.sujo && !(tela === 'ficha' && param === ficha.d.id)) {
    const ok = await confirmar('Sair sem salvar?', 'Há alterações não salvas nesta denúncia.', 'Sair sem salvar', true);
    if (!ok) return;
  }
  if (fichaAcao?.sujo && !(tela === 'acao' && fichaAcao.a.id && param === fichaAcao.a.id)) {
    const ok = await confirmar('Sair sem salvar?', 'Há alterações não salvas nesta ação.', 'Sair sem salvar', true);
    if (!ok) return;
  }
  if (mapaLeaflet) { mapaLeaflet.remove(); mapaLeaflet = null; }
  // a lista protegida de denunciantes fecha ao sair da tela (salvar a mesma ficha não conta como sair)
  const mesmaTela = tela === telaAtual && (tela === 'cadastros' || (tela === 'ficha' && ficha && ficha.d.id === param));
  if (!mesmaTela) { fecharListaDenunciantes(); if (tela !== 'cadastros') abaCadastros = 'listas'; }
  ficha = null;
  fichaAcao = null;
  telaAtual = tela;
  $$('#nav button').forEach((b) => b.classList.toggle('ativo', b.dataset.tela === tela || (tela === 'ficha' && b.dataset.tela === 'lista') || (tela === 'acao' && b.dataset.tela === 'acoes')));
  moverIndicadorNav();
  const p = $('#principal');
  p.scrollTop = 0;
  if (tela === 'painel') telaPainel(p);
  else if (tela === 'lista') telaLista(p);
  else if (tela === 'nova') telaFicha(p, null);
  else if (tela === 'ficha') telaFicha(p, denuncias.find((d) => d.id === param));
  else if (tela === 'acoes') telaAcoes(p);
  else if (tela === 'acao') telaAcao(p, param);
  else if (tela === 'mapa') telaMapa(p);
  else if (tela === 'config') await telaConfig(p);
  else if (tela === 'padronizar') telaPadronizar(p, param);
  else if (tela === 'usuarios') await telaUsuarios(p);
  else if (tela === 'cadastros') telaCadastros(p);
  if (telaAtual === tela) Vida.entrarTela(p);
}
$$('#nav button').forEach((b) => b.addEventListener('click', () => ir(b.dataset.tela)));

// Pílula verde que desliza até o item ativo do menu
function moverIndicadorNav() {
  const ind = $('#nav-indicador');
  const ativo = $('#nav button.ativo');
  if (!ind) return;
  if (!ativo || ativo.hidden) { ind.style.opacity = '0'; return; }
  ind.style.opacity = '1';
  ind.style.transform = `translateY(${ativo.offsetTop}px)`;
  ind.style.height = ativo.offsetHeight + 'px';
}
window.addEventListener('resize', moverIndicadorNav);

document.addEventListener('keydown', (e) => {
  if ($('#app').hidden || $('#camada-dialogo').innerHTML) return;
  const ctrl = e.ctrlKey || e.metaKey;
  if (ctrl && e.key.toLowerCase() === 's' && ficha) { e.preventDefault(); salvarFicha(); }
  else if (ctrl && e.key.toLowerCase() === 's' && fichaAcao) { e.preventDefault(); salvarAcao(); }
  else if (ctrl && e.key.toLowerCase() === 'n') { e.preventDefault(); ir('nova'); }
  else if (ctrl && e.key.toLowerCase() === 'f') { e.preventDefault(); if (telaAtual !== 'lista') ir('lista').then(() => $('#busca')?.focus()); else $('#busca')?.focus(); }
  else if (ctrl && e.key.toLowerCase() === 'l') { e.preventDefault(); bloquear(); }
});

window.addEventListener('beforeunload', (e) => { if (ficha?.sujo || fichaAcao?.sujo) { e.preventDefault(); e.returnValue = ''; } });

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
  cnpjs.forEach((c) => { const dg = M.soDigitos(c); if (dg.length === 14) ch.add('CNPJ ' + dg); });
  const cpfs = String(den.nome + ' ' + (den.cpf || '') + ' ' + den.cnpj).match(/\d{3}\.?\d{3}\.?\d{3}-?\d{2}(?!\d)/g) || [];
  cpfs.forEach((c) => { const dg = M.soDigitos(c); if (dg.length === 11) ch.add('CPF ' + dg); });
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
      d.protocolo, d.ano, d.formaRecebimento, d.vinculos, culturasDe(d).join(' '), d.status,
      parceirosDe(d).map((x) => Object.values(x).join(' ')).join(' '), orgaosDe(d).map((x) => Object.values(x).join(' ')).join(' '), d.operacao, Object.values(d.denunciado).join(' '),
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
      if (!(d.culturas || {})[filtros.cultura]) return false;
    }
    if (filtros.forma && d.formaRecebimento !== filtros.forma) return false;
    if (filtros.orgao && !nomesOrgaos(d).includes(filtros.orgao)) return false;
    if (filtros.municipio && !municipiosDe(d).some((m) => m.chave === filtros.municipio)) return false;
    if (filtros.especial === 'conferir' && !(d.conferir || d.status === 'A CLASSIFICAR')) return false;
    if (filtros.especial === 'abertas' && !M.STATUS_ABERTOS.includes(d.status)) return false;
    if (filtros.especial === 'semretorno' && !semRetorno(d)) return false;
    if (filtros.especial === 'incompletas' && M.checklist(d).every((c) => c.ok)) return false;
    if (filtros.especial === 'emacao' && !acoes.some((a) => (a.denuncias || []).includes(d.id))) return false;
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
  return `<div class="barras">${pares.map(([k, v], i) => `
    <div class="barra-linha" style="--i:${Math.min(i, 12)}" data-filtro='${esc(JSON.stringify({ [onde]: k }))}' data-dica="${esc(dica(k, v))}">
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
  const porCultura = M.CULTURAS.map((c) => [c.id, denuncias.filter((d) => (d.culturas || {})[c.id] === true).length])
    .filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]);
  const nomeCultura = (id) => (M.CULTURAS.find((c) => c.id === id) || { nome: id }).nome;
  const porForma = contar(denuncias, (d) => d.formaRecebimento);
  const porOrgao = M.ORGAOS.map((o) => [o, denuncias.filter((d) => nomesOrgaos(d).includes(o)).length]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]);
  const nomesMun = new Map();
  const porMun = contar(denuncias, (d) => municipiosDe(d).map((m) => {
    if (!nomesMun.has(m.chave)) nomesMun.set(m.chave, m.nome);
    return m.chave;
  })).slice(0, 10);

  const hoje = hojeISO();
  const semRet = denuncias.filter((d) => semRetorno(d)).sort((a, b) => (dataEnvio(a) || a.dataRecebimento || '').localeCompare(dataEnvio(b) || b.dataRecebimento || ''));
  const grupos = indiceLigacoes().grupos.slice(0, 12);

  p.innerHTML = cabecalho('Painel', `${doAno} em ${anoAtual}`,
    `<button class="btn" id="p-exportar">${ICONE.excel}Exportar Excel</button><button class="btn primario" id="p-nova">${ICONE.mais}Nova denúncia</button>`) + `
  <div class="conteudo">
    <div class="indicadores">
      <div class="cartao indicador" data-tom="marca" data-ir='{"especial":""}'><div class="ind-icone">${ICONE_IND.total}</div><div class="rotulo">Total</div><div class="valor" data-contar="${total}">${total}</div><div class="nota">desde ${porAno[0]?.[0] || '—'}</div></div>
      <div class="cartao indicador" data-tom="azul" data-ir='{"especial":"abertas"}'><div class="ind-icone">${ICONE_IND.aberto}</div><div class="rotulo">Em aberto${ajuda('Denúncias que ainda exigem alguma ação da equipe.')}</div><div class="valor" data-contar="${abertas}">${abertas}</div></div>
      <div class="cartao indicador" data-tom="ambar" data-ir='{"status":["ENVIADA"]}'><div class="ind-icone">${ICONE_IND.retorno}</div><div class="rotulo">Aguardando retorno</div><div class="valor" data-contar="${enviadas}">${enviadas}</div><div class="nota">${semRet.length} há mais de 90 dias</div></div>
      <div class="cartao indicador" data-tom="ciano" data-ir='{"status":["FISCALIZADA"]}'><div class="ind-icone">${ICONE_IND.fiscal}</div><div class="rotulo">Fiscalizadas</div><div class="valor" data-contar="${fiscalizadas}">${fiscalizadas}</div><div class="nota">${total ? Math.round((fiscalizadas / total) * 100) : 0}% do total</div></div>
      <div class="cartao indicador ${conferir ? 'tem-alerta' : ''}" data-tom="${conferir ? 'alerta' : 'cinza'}" data-ir='{"especial":"conferir"}'><div class="ind-icone">${ICONE_IND.conferir}</div><div class="rotulo">A classificar / conferir${ajuda('Vieram da planilha sem cor de situação ou com cor fora da legenda.')}</div><div class="valor" data-contar="${conferir}">${conferir}</div></div>
    </div>

    <div class="painel-grade">
      <section class="cartao c7"><h3>Denúncias recebidas por ano</h3><div class="corpo">
        <div class="colunas">${porAno.map(([a, v], i) => `<div class="coluna" style="--i:${i}" data-filtro='{"ano":"${a}"}' data-dica="${a}: ${v} denúncia(s)"><div class="num">${v}</div><div class="preenchido" style="height:${(v / maxAno) * 100}%"></div></div>`).join('')}</div>
        <div class="colunas-rotulos">${porAno.map(([a]) => `<span>${a}</span>`).join('')}</div>
      </div></section>
      <section class="cartao c5"><h3>Por situação</h3><div class="corpo">
        ${barras(porStatus, { onde: 'status', rotulo: (k) => chip(k) })}
      </div></section>

      <section class="cartao c4"><h3>Por cultura</h3><div class="corpo">${barras(porCultura, { onde: 'cultura', rotulo: (k) => esc(nomeCultura(k)), dica: (k, v) => `${nomeCultura(k)}: ${v}` })}</div></section>
      <section class="cartao c4"><h3>Como a denúncia chegou</h3><div class="corpo">${barras(porForma, { onde: 'forma' })}</div></section>
      <section class="cartao c4"><h3>Órgãos acionados</h3><div class="corpo">${barras(porOrgao, { onde: 'orgao' })}</div></section>

      ${secaoAcoesPainel()}

      <section class="cartao c6"><h3>Municípios com mais denúncias <small>top 10</small></h3><div class="corpo">${barras(porMun, { onde: 'municipio', rotulo: (k) => esc(nomesMun.get(k) || k), dica: (k, v) => `${nomesMun.get(k) || k}: ${v}` })}</div></section>
      <section class="cartao c6"><h3>Enviadas sem retorno há +90 dias <small>${semRet.length}</small></h3><div class="corpo">
        ${semRet.length ? `<ul class="lista-simples">${semRet.slice(0, 8).map((d) => `<li data-abrir="${d.id}"><span class="prot">${esc(d.protocolo)}</span><span class="desc">${esc(nomeDe(d))}</span><span class="lado">${diasEntre(dataEnvio(d) || d.dataRecebimento)} dias</span></li>`).join('')}</ul>
          ${semRet.length > 8 ? `<button class="btn pequeno" data-ir='{"especial":"semretorno"}' style="margin-top:8px">Ver todas</button>` : ''}`
        : '<div class="vazio">Nenhuma pendência de retorno.</div>'}
      </div></section>

      <section class="cartao c12"><h3>Denunciados recorrentes${ajuda('Mesmo CNPJ, CPF, telefone, nome ou empresa em mais de uma denúncia.')}</h3><div class="corpo">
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
  ligarSecaoAcoesPainel(p);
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
  { campo: 'orgao', rotulo: 'Encaminhada a', valor: (d) => norm(nomesOrgaos(d).join(' ')) },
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
      <div class="busca">${ICONE.busca}<input id="busca" class="entrada" placeholder="Buscar nome, CNPJ, telefone, município, protocolo…  (Ctrl+F)" value="${esc(filtros.busca)}"></div>
      <select class="entrada" id="f-ano"><option value="">Todos os anos</option>${anos.map((a) => opt(a, a, filtros.ano)).join('')}</select>
      <select class="entrada" id="f-cultura"><option value="">Todas as culturas</option>${M.CULTURAS.map((c) => opt(c.id, c.nome, filtros.cultura)).join('')}</select>
      <select class="entrada" id="f-forma"><option value="">Qualquer forma</option>${formas.map((f) => opt(f, f, filtros.forma)).join('')}</select>
      <select class="entrada" id="f-orgao"><option value="">Qualquer órgão</option>${M.ORGAOS.map((o) => opt(o, o, filtros.orgao)).join('')}</select>
      <select class="entrada" id="f-municipio"><option value="">Todos os municípios</option>${muns.map(([k, n]) => opt(k, n, filtros.municipio)).join('')}</select>
      <select class="entrada" id="f-especial">
        <option value="">Sem filtro especial</option>
        ${opt('abertas', 'Em aberto', filtros.especial)}${opt('semretorno', 'Sem retorno +90 dias', filtros.especial)}
        ${opt('incompletas', 'Faltam informações', filtros.especial)}${opt('conferir', 'A classificar / conferir', filtros.especial)}
        ${opt('emacao', 'Em alguma ação', filtros.especial)}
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
  const acoesDaDen = new Map();
  for (const a of acoes) for (const id of a.denuncias || []) { if (!acoesDaDen.has(id)) acoesDaDen.set(id, []); acoesDaDen.get(id).push(a); }
  const ALVO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.5"/></svg>';
  $('#corpo-tabela').innerHTML = lista.map((d) => {
    const cult = culturasDe(d);
    const as = acoesDaDen.get(d.id) || [];
    const marcas = as.map((a) => `<span class="marca-acao t-${a.tipo === 'orgao' ? 'orgao' : 'privada'}" title="${esc(`Ação ${a.codigo} · ${a.titulo} (${a.situacao})`)}">${ALVO}Ação ${esc(a.codigo)}</span>`).join(' ');
    return `<tr data-id="${d.id}" class="${as.length ? `em-acao${as.every((a) => a.tipo === 'orgao') ? ' so-orgao' : ''}` : ''}">
      <td><div class="prot">${esc(d.protocolo)}</div><div class="fraco">nº ${d.numero ?? ''}</div>${marcas ? `<div>${marcas}</div>` : ''}</td>
      <td style="white-space:nowrap">${dataBR(d.dataRecebimento) || '<span class="fraco">—</span>'}<div class="fraco">${esc(d.formaRecebimento)}</div></td>
      <td>${chip(d.status)}${d.conferir && d.status !== 'A CLASSIFICAR' ? `<div style="margin-top:4px"><span class="marcador aviso">conferir</span></div>` : ''}</td>
      <td class="quebra"><b>${esc(nomeDe(d))}</b>${d.denunciado.empresa && d.denunciado.empresa !== nomeDe(d) ? `<div class="fraco quebra">${esc(d.denunciado.empresa)}</div>` : ''}</td>
      <td>${esc(d.denunciado.municipio)}${d.denunciado.localidade ? `<div class="fraco">${esc(d.denunciado.localidade)}</div>` : ''}${d.denunciado.municipio && !municipioPadronizado(d) ? '<div><span class="marcador aviso" title="Não está na lista oficial. Use a tela Padronizar.">sem padrão</span></div>' : ''}</td>
      <td>${cult.map((c) => `<span class="marcador">${esc(c)}</span>`).join(' ')}</td>
      <td class="quebra">${esc(nomesOrgaos(d).join(', '))}${d.operacao ? `<div class="fraco quebra">${esc(d.operacao)}</div>` : ''}${nomesParceiros(d).length ? `<div class="fraco quebra">Parceiros: ${esc(nomesParceiros(d).join(', '))}</div>` : ''}</td>
    </tr>`;
  }).join('') || `<tr><td colspan="${COLUNAS_LISTA.length}"><div class="vazio">Nenhuma denúncia encontrada com esses filtros.</div></td></tr>`;
  $('#rodape-tabela').innerHTML = `${lista.length} de ${denuncias.length} denúncias${ajuda('Clique no cabeçalho de uma coluna para ordenar. Ctrl+clique nas situações para combinar várias. A marca “Ação” mostra que a denúncia faz parte de uma ação (roxo: investigação privada; azul: órgão público).')}`;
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

function campo(rotulo, caminho, { tipo = 'text', sugestoes, classe = '', dica, linhas, opcoes, attrs = '', ph, ajuda: aj } = {}) {
  const v = pegar(ficha.d, caminho) ?? '';
  if (ph) attrs += ` placeholder="${esc(ph)}"`;
  if (aj) rotulo += ajuda(aj);
  let ctl;
  if (tipo === 'textarea') ctl = `<textarea data-c="${caminho}" rows="${linhas || 3}" ${attrs}>${esc(v)}</textarea>`;
  else if (tipo === 'select') ctl = `<select data-c="${caminho}" ${attrs}>${opcoes.map((o) => `<option value="${esc(o)}" ${o === v ? 'selected' : ''}>${esc(o || '—')}</option>`).join('')}${v && !opcoes.includes(v) ? `<option selected>${esc(v)}</option>` : ''}</select>`;
  else ctl = `<input data-c="${caminho}" type="${tipo}" value="${esc(v)}" ${sugestoes ? `data-sug="${sugestoes}"` : ''} ${attrs}>`;
  return `<label class="campo ${classe}"><span>${rotulo}</span>${ctl}${dica !== undefined ? `<span class="dica" data-dica-de="${caminho}">${dica}</span>` : ''}</label>`;
}

// Fontes das sugestões ao digitar na ficha
function fontesSugestoes() {
  const curtos = (l) => l.filter((x) => x && String(x).length < 60);
  return {
    formas: fonteDeValores([...M.FORMAS, ...denuncias.map((x) => x.formaRecebimento)]),
    empresas: fonteDeValores(denuncias.map((x) => x.denunciado.empresa)),
    resumos: fonteDeValores([...M.RESUMOS_RETORNO, ...denuncias.flatMap((x) => [...orgaosDe(x), ...parceirosDe(x)].map((y) => y.resumo))]),
    operacoes: fonteDeValores([...M.OPERACOES, ...denuncias.flatMap((x) => String(x.operacao || '').split('|'))]),
  };
}

// Municípios da lista oficial (IBGE) para as sugestões
const MUN_BUSCA = Padronizar.LISTA.map(([ibge, nome, uf, lat, lng]) => ({ m: { ibge, nome, uf, lat, lng }, n: norm(nome), rs: uf === 'RS' }));
function fonteMunicipios(termo) {
  if (!termo) return [];
  const t = termo.replace(/\s*[-\/]\s*[a-z]{2}$/, '').trim();
  const r = [];
  for (const x of MUN_BUSCA) {
    const p = x.n.startsWith(t) ? 3 : x.n.includes(' ' + t) ? 2 : x.n.includes(t) ? 1 : 0;
    if (p) r.push({ x, p });
  }
  r.sort((a, b) => b.p - a.p || b.x.rs - a.x.rs || a.x.n.localeCompare(b.x.n));
  const itens = r.slice(0, 12).map(({ x }) => ({ valor: x.m.nome, sub: x.m.uf, m: x.m }));
  if (!itens.length && t.length >= 3) {
    const prov = Padronizar.buscarMunicipio(t, '');
    if (prov) itens.push({ valor: prov.m.nome, sub: prov.m.uf + ' · você quis dizer?', m: prov.m });
  }
  return itens;
}
const municipioDoItem = (item) => ({ ibge: item.m.ibge, nome: item.m.nome, uf: item.m.uf });

// Formata e confere CPF / CNPJ ao sair do campo
function conferirDocumento(valor, tipo) {
  const v = String(valor || '').trim();
  if (!v) return { valor: v, aviso: '' };
  const dg = M.soDigitos(v);
  const soNumero = !/[a-zà-ú]/i.test(v) && !v.includes('|');
  if (soNumero && dg.length === 11) return { valor: M.formatarCPF(dg), aviso: M.cpfValido(dg) ? '' : 'Dígito verificador não confere: confira o número.', tipo: 'cpf' };
  if (soNumero && dg.length === 14) return { valor: M.formatarCNPJ(dg), aviso: M.cnpjValido(dg) ? '' : 'Dígito verificador não confere: confira o número.', tipo: 'cnpj' };
  const { cpfs, cnpjs } = M.separarDocumentos(v);
  const ruins = [...cpfs.filter((x) => !M.cpfValido(x)), ...cnpjs.filter((x) => !M.cnpjValido(x))];
  if (ruins.length) return { valor: v, aviso: `Confira: ${ruins.join(', ')} (dígito verificador não confere).` };
  if (soNumero && dg.length && dg.length !== (tipo === 'cpf' ? 11 : 14)) return { valor: v, aviso: `${tipo === 'cpf' ? 'O CPF tem 11' : 'O CNPJ tem 14'} números; aqui há ${dg.length}.` };
  return { valor: v, aviso: '' };
}

// Ficha já salva: os campos ficam com cara de informação registrada (estilo .salva).
// Marca os campos vazios para mostrarem um traço, e acompanha as mudanças.
function fichaSobria(raiz) {
  raiz.classList.add('salva');
  const marcar = (el) => { if (el.matches('.campo input, .campo select, .campo textarea') && !el.closest('.mun-caixa') && !el.classList.contains('situacao-sel')) el.classList.toggle('vazio', !String(el.value || '').trim()); };
  const tudo = () => $$('.campo input, .campo select, .campo textarea', raiz).forEach(marcar);
  // opções (culturas, órgãos, parceiros): só as marcadas; "alterar" mostra todas
  $$('.alternavel', raiz).forEach((g) => {
    if ($('.alterar-op', g)) return;
    g.classList.add('recolhida');
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'alterar-op'; b.textContent = 'alterar';
    b.addEventListener('click', () => { const r = g.classList.toggle('recolhida'); b.textContent = r ? 'alterar' : 'pronto'; });
    g.appendChild(b);
  });
  // municípios: etiquetas sem caixa; "+ adicionar" abre o campo de busca
  $$('.mun-caixa', raiz).forEach((c) => {
    if ($('.mun-mais', c)) return;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'alterar-op mun-mais'; b.textContent = '+ adicionar';
    b.addEventListener('click', () => $('input', c).focus());
    c.appendChild(b);
  });
  raiz.addEventListener('input', (e) => marcar(e.target));
  raiz.addEventListener('change', (e) => marcar(e.target));
  new MutationObserver(tudo).observe(raiz, { childList: true, subtree: true });
  tudo();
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


  p.innerHTML = cabecalho(nova ? 'Nova denúncia' : `Denúncia ${esc(d.protocolo)}`,
    nova ? '' : `Nº ${d.numero} · alterada em ${new Date(d.atualizadoEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}`,
    `<button class="btn" id="f-voltar">${ICONE.voltar}Voltar</button>`) + `
  <div class="conteudo">
  <div class="ficha">
    <div class="ficha-col" id="form-ficha">
      ${nova ? '' : abasFicha(d)}
      ${d.conferir || d.status === 'A CLASSIFICAR' ? `<div class="aviso-conferir">${ICONE.alerta}<div>Veio da planilha ${d.status === 'A CLASSIFICAR' ? 'sem cor de situação' : 'com cor fora da legenda'}. Confira a situação e salve.</div></div>` : ''}
      <section class="cartao ficha-topo">
        <div><div class="campo"><span>Protocolo</span></div><div class="prot-grande">${esc(d.protocolo)}</div></div>
        <label class="campo"><span>Situação${ajuda(st.desc, 'desc-status')}</span>
          <select data-c="status" class="situacao-sel" id="sel-status" style="background:${st.cor};color:${st.texto}">${M.STATUS.map((s) => `<option value="${esc(s.id)}" data-cor="${esc(s.cor)}" ${s.id === d.status ? 'selected' : ''}>${esc(s.id)}</option>`).join('')}</select>
        </label>
      </section>

      <section class="cartao"><h3>1 · Recebimento</h3><div class="corpo grade g4">
        ${campo('Ano', 'ano', { tipo: 'number', attrs: 'min="2000" max="2100"' })}
        ${campo('Protocolo interno', 'protocolo', { ph: '001/26' })}
        ${campo('Data de recebimento', 'dataRecebimento', { tipo: 'date' })}
        ${campo('Forma de recebimento', 'formaRecebimento', { sugestoes: 'formas' })}
        <div class="campo"><span>Código do denunciante</span><button type="button" class="entrada den-escolher" id="den-escolher" title="Escolher na lista protegida de denunciantes">${CADEADO}<b>${esc(d.codigoDenunciante || '—')}</b></button><input type="hidden" data-c="codigoDenunciante" value="${esc(d.codigoDenunciante || '')}"></div>
        ${campo('Vínculo com denúncias anteriores', 'vinculos', { classe: 'ocupa2', ph: '032/20 | 040/20', ajuda: 'Protocolos de denúncias anteriores ligadas a esta, separados por | (ex.: 032/20 | 040/20). Ao lado aparece um botão para abrir cada uma.' })}
        <div class="campo" id="vinculos-links" style="justify-content:flex-end"></div>
        <div class="campo ocupa-tudo"><span>Culturas envolvidas</span><div class="alternavel">
          ${M.CULTURAS.filter((c) => c.ativo !== false || d.culturas[c.id]).map((c) => `<label><input type="checkbox" data-c="culturas.${esc(c.id)}" ${d.culturas[c.id] ? 'checked' : ''}>${esc(c.nome)}</label>`).join('')}
        </div></div>
        ${campo('Espécie / cultivar / preço por kg', 'cultivar', { classe: 'ocupa2' })}
        ${campo('Operação', 'operacao', { sugestoes: 'operacoes', ph: 'Semente Segura III' })}
      </div></section>

      <section class="cartao"><h3>2 · Denunciado</h3><div class="corpo grade g3">
        ${campo('Nome do infrator', 'denunciado.nome')}
        ${campo('Empresa', 'denunciado.empresa', { sugestoes: 'empresas' })}
        ${campo('Contato (telefone)', 'denunciado.contato')}
        ${campo('CPF', 'denunciado.cpf', { attrs: 'data-doc="cpf" placeholder="000.000.000-00"', dica: '' })}
        ${campo('CNPJ', 'denunciado.cnpj', { attrs: 'data-doc="cnpj" placeholder="00.000.000/0000-00"', dica: '' })}
        <label class="campo"><span>Coordenadas</span><div class="entrada-com-botao"><input data-c="denunciado.coordenadas" value="${esc(d.denunciado.coordenadas)}" placeholder="28°02'20.5&quot;S 54°19'15.1&quot;W"><button class="btn" type="button" id="btn-mapa" title="Abrir no Google Maps">${ICONE.mapa}</button></div><span class="dica" id="coord-dica"></span></label>
        <div class="campo ocupa2"><span>Município</span>
          <div class="mun-caixa" id="mun-caixa"><span id="mun-chips"></span><input id="mun-busca" placeholder="Digite e escolha na lista…" autocomplete="off"></div>
          <span class="dica" id="mun-dica"></span></div>
        ${campo('Localidade / distrito', 'denunciado.localidade', { ajuda: 'Distrito, linha, comunidade ou interior.' })}
        ${campo('Endereço / referência', 'denunciado.endereco', { tipo: 'textarea', classe: 'ocupa2', linhas: 2 })}
        <label class="campo"><span>Rede social / links</span><textarea data-c="denunciado.redeSocial" rows="2">${esc(d.denunciado.redeSocial)}</textarea><span class="dica" id="links-rede"></span></label>
      </div></section>

      <section class="cartao"><h3>3 · Observações gerais</h3><div class="corpo">
        ${campo('', 'observacoes', { tipo: 'textarea', linhas: 5 })}
      </div></section>

      <section class="cartao"><h3>4 · Anexos <small id="n-anexos-den">${(d.anexos || []).length || ''}</small></h3><div class="corpo"><div id="anexos-den">${nova ? '<div class="vazio pequeno">Disponível depois de salvar a denúncia.</div>' : ''}</div>${nova ? '' : anexosDasAcoesDenuncia(d)}</div></section>

      ${nova ? '' : secaoLinhaTempoDenuncia(d)}
      ${nova ? '' : secaoEnviosAnteriores(d)}

      <div class="barra-salvar">
        <button class="btn primario" id="btn-salvar">${ICONE.salvar}Salvar (Ctrl+S)</button>
        <button class="btn" id="btn-cancelar">Cancelar</button>
        <span class="estado" id="estado-salvo">${nova ? 'Nova denúncia — ainda não salva' : 'Sem alterações'}</span>
        ${nova || !ehAdmin() ? '' : '<button class="btn perigo" id="btn-excluir" style="margin-left:auto">Excluir</button>'}
      </div>
    </div>

    <aside class="lateral-ficha">
      <section class="cartao"><h3>Pronta para envio?${ajuda('Com tudo preenchido, a denúncia pode ser marcada como VÁLIDA e enviada. Faltando itens, costuma ficar como NÃO ENVIADA ou INVESTIGAR.')}</h3><div class="corpo" id="painel-checklist"></div></section>
      <section class="cartao"><h3>Possíveis ligações${ajuda('Outras denúncias com o mesmo CNPJ, CPF, telefone, nome, empresa ou local.')} <small id="n-ligacoes"></small></h3><div class="corpo" id="painel-ligacoes"></div></section>
      ${nova ? '' : cartaoAcoesDaDenuncia(d)}
      ${nova ? '' : `<section class="cartao"><h3>Histórico</h3><div class="corpo"><ul class="historico">${(d.historico || []).slice().reverse().map((h) => `<li><time>${new Date(h.quando).toLocaleString('pt-BR')} · ${esc(h.usuario || '')}</time>${esc(h.texto)}</li>`).join('')}</ul></div></section>`}
    </aside>
  </div>
  </div>`;

  const fontes = fontesSugestoes();
  $$('[data-sug]', p).filter((inp) => !inp.closest('#lista-parceiros')).forEach((inp) => autocompletar(inp, { fonte: fontes[inp.dataset.sug] }));

  // anexos são gravados na hora, por fora do Salvar da ficha
  if (!nova) {
    Anexos.montar($('#anexos-den'), { tipo: 'denuncia', id: d.id, anexos: d.anexos || [], nome: 'denúncia' }, (reg) => {
      d.anexos = reg.anexos;
      const i = denuncias.findIndex((x) => x.id === reg.id);
      if (i >= 0) denuncias[i] = { ...denuncias[i], anexos: reg.anexos, anexosRemovidos: reg.anexosRemovidos, historico: reg.historico, atualizadoEm: reg.atualizadoEm };
      if (ficha.original) { ficha.original.anexos = reg.anexos; ficha.original.historico = reg.historico; }
      $('#n-anexos-den').textContent = (reg.anexos || []).length || '';
      const h = $('.lateral-ficha .historico');
      if (h) h.innerHTML = (reg.historico || []).slice().reverse().map((x) => `<li><time>${new Date(x.quando).toLocaleString('pt-BR')} · ${esc(x.usuario || '')}</time>${esc(x.texto)}</li>`).join('');
    });
  }

  const form = $('#form-ficha');
  if (!nova) fichaSobria(form);
  const marcarSujo = () => {
    ficha.sujo = true;
    const e = $('#estado-salvo');
    e.textContent = 'Alterações não salvas';
    e.classList.add('sujo');
  };
  // ---- órgãos e parceiros: um bloco para cada um ----
  const TIPOS_BLOCO = {
    orgaos: { chave: 'orgao', nomes: ativosDe('orgaos'), um: 'órgão', novo: M.novoOrgao, rotSit: 'Situação no órgão', rotProt: 'Protocolo no órgão', vazio: 'Nenhum órgão acionado nesta denúncia.' },
    parceiros: { chave: 'parceiro', nomes: ativosDe('parceiros'), um: 'parceiro', novo: M.novoParceiro, rotSit: 'Situação no parceiro', rotProt: 'Protocolo do parceiro', vazio: 'Nenhum parceiro acionado nesta denúncia.' },
  };
  const blocoHtml = (lista, t, x, i) => {
    const pre = `${lista}.${i}.`;
    const sel = `<select data-c="${pre}${t.chave}" class="sel-bloco"><option value="">Escolha o ${t.um}…</option>${t.nomes.map((n) => `<option ${n === x[t.chave] ? 'selected' : ''}>${esc(n)}</option>`).join('')}${x[t.chave] && !t.nomes.includes(x[t.chave]) ? `<option selected>${esc(x[t.chave])}</option>` : ''}</select>`;
    return `<div class="bloco-item" data-i="${i}">
      <div class="bloco-topo"><span class="num-bloco">${i + 1}</span>${sel}<button type="button" class="btn pequeno perigo tirar-bloco" title="Remover este ${t.um}">Remover</button></div>
      <div class="grade g3">
        ${campo(t.rotProt, pre + 'protocolo', lista === 'orgaos' ? { ph: '21210.002230/2022-21' } : {})}
        ${campo('Datas de envio', pre + 'datasEnvio', { ph: 'dd/mm/aaaa' })}
        ${campo(t.rotSit, pre + 'situacao', { tipo: 'select', opcoes: ['', ...M.SITUACAO_ORGAO] })}
        ${campo('Data de retorno', pre + 'dataRetorno', { tipo: 'date' })}
        ${campo('Resumo do retorno', pre + 'resumo', { sugestoes: 'resumos' })}
        ${campo('Volume apreendido', pre + 'volume')}
        ${campo('Retorno recebido', pre + 'retorno', { tipo: 'textarea', classe: 'ocupa2', linhas: 2 })}
        ${campo('Observação', pre + 'observacao', { tipo: 'textarea', linhas: 2 })}
      </div></div>`;
  };
  const atualizarBotaoBloco = (lista) => {
    const t = TIPOS_BLOCO[lista];
    const usados = new Set(ficha.d[lista].map((x) => x[t.chave]));
    const b = $('#btn-add-' + lista);
    b.innerHTML = `${ICONE.mais}${ficha.d[lista].length ? `Adicionar outro ${t.um}` : `Adicionar ${t.um}`}`;
    b.disabled = t.nomes.every((n) => usados.has(n));
    b.title = b.disabled ? `Todos os ${t.um === 'órgão' ? 'órgãos' : 'parceiros'} já estão na lista` : '';
  };
  const desenharBlocos = (lista) => {
    const t = TIPOS_BLOCO[lista];
    const itens = ficha.d[lista];
    const caixa = $('#lista-' + lista);
    caixa.innerHTML = itens.length ? itens.map((x, i) => blocoHtml(lista, t, x, i)).join('') : `<div class="vazio pequeno">${t.vazio}</div>`;
    $$('[data-sug]', caixa).forEach((inp) => autocompletar(inp, { fonte: fontes[inp.dataset.sug] }));
    $$('.tirar-bloco', caixa).forEach((b) => b.addEventListener('click', async () => {
      const i = +b.closest('.bloco-item').dataset.i;
      const x = itens[i];
      const temDados = Object.entries(x).some(([k, v]) => k !== t.chave && v);
      if (temDados && !(await confirmar(`Remover ${x[t.chave] || 'este ' + t.um}?`, 'Os dados preenchidos neste bloco serão apagados ao salvar.', 'Remover', true))) return;
      itens.splice(i, 1);
      marcarSujo(); desenharBlocos(lista); atualizarLaterais();
    }));
    $$('.sel-bloco', caixa).forEach((sel) => sel.addEventListener('change', () => atualizarBotaoBloco(lista)));
    atualizarBotaoBloco(lista);
  };
  $$('.ir-cadastros', p).forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); ir('cadastros'); }));
  if (!Array.isArray(ficha.d.parceiros)) ficha.d.parceiros = M.converterParceiros(ficha.d.parceiros);
  if (!Array.isArray(ficha.d.orgaos)) { Object.assign(ficha.d, M.converterOrgaos(ficha.d.orgao)); delete ficha.d.orgao; }
  for (const lista of Object.keys(TIPOS_BLOCO)) {
    if (!$('#btn-add-' + lista)) continue; // seções de órgãos/parceiros saíram da ficha (1.4.16)
    $('#btn-add-' + lista).addEventListener('click', () => {
      const t = TIPOS_BLOCO[lista];
      const usados = new Set(ficha.d[lista].map((x) => x[t.chave]));
      // já sugere o próximo nome que ainda não está na lista
      ficha.d[lista].push(t.novo(ficha.d[lista].length ? '' : ''));
      marcarSujo(); desenharBlocos(lista);
      const blocos = $$('#lista-' + lista + ' .bloco-item');
      const ult = blocos[blocos.length - 1];
      ult.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      const sel = $('.sel-bloco', ult);
      [...sel.options].forEach((o) => { if (o.value && usados.has(o.value)) o.disabled = true; });
      sel.focus();
    });
    desenharBlocos(lista);
  }

  form.addEventListener('input', (e) => {
    const el = e.target;
    if (el.id === 'mun-busca') return;
    if (!el.dataset.c) return;
    let v = el.type === 'checkbox' ? el.checked : el.value;
    if (el.dataset.c === 'ano') v = parseInt(v, 10) || null;
    pôr(ficha.d, el.dataset.c, v);
    marcarSujo();
    if (el.dataset.c === 'status') {
      const s = statusInfo(v);
      el.style.background = s.cor; el.style.color = s.texto;
      $('#desc-status').dataset.ajuda = s.desc;
    }
    atualizarLaterais();
  });
  // CPF e CNPJ: formata, confere o dígito e troca de campo se digitado no lugar errado
  const conferirDocs = () => $$('[data-doc]', p).forEach((inp) => {
    const r = conferirDocumento(inp.value, inp.dataset.doc);
    const dica = $(`[data-dica-de="denunciado.${inp.dataset.doc}"]`, p);
    dica.textContent = r.aviso;
    dica.classList.toggle('aviso-campo', !!r.aviso);
  });
  $$('[data-doc]', p).forEach((inp) => inp.addEventListener('blur', () => {
    const tipo = inp.dataset.doc;
    const r = conferirDocumento(inp.value, tipo);
    if (r.tipo && r.tipo !== tipo) {
      const outro = $(`[data-doc="${r.tipo}"]`, p);
      if (!outro.value.trim()) {
        outro.value = r.valor; ficha.d.denunciado[r.tipo] = r.valor;
        inp.value = ''; ficha.d.denunciado[tipo] = '';
        marcarSujo(); atualizarLaterais(); conferirDocs();
        avisar(`Isto é um ${r.tipo.toUpperCase()}: passei para o campo ${r.tipo.toUpperCase()}.`);
        return;
      }
    }
    if (r.valor !== inp.value) { inp.value = r.valor; ficha.d.denunciado[tipo] = r.valor; marcarSujo(); atualizarLaterais(); }
    conferirDocs();
  }));
  conferirDocs();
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
  if ($('#btn-excluir')) $('#btn-excluir').onclick = async () => {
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
  const adicionarMunicipio = (m) => {
    const inp = $('#mun-busca');
    ficha.d.denunciado.municipios = ficha.d.denunciado.municipios || [];
    if (!ficha.d.denunciado.municipios.some((x) => x.ibge === m.ibge)) ficha.d.denunciado.municipios.push(m);
    ficha.d.denunciado.municipio = Padronizar.textoMunicipios(ficha.d.denunciado.municipios);
    inp.value = '';
    marcarSujo(); desenharMunicipios(); atualizarLaterais();
  };
  autocompletar($('#mun-busca'), {
    fonte: fonteMunicipios, destacarPrimeiro: true, vazio: 'Nenhum município com esse nome',
    aoEscolher: (item) => adicionarMunicipio(municipioDoItem(item)),
  });
  // Backspace com o campo vazio tira o último município
  $('#mun-busca').addEventListener('keydown', (e) => {
    if (e.key === 'Backspace' && !e.target.value && (ficha.d.denunciado.municipios || []).length) {
      ficha.d.denunciado.municipios.pop();
      ficha.d.denunciado.municipio = Padronizar.textoMunicipios(ficha.d.denunciado.municipios);
      marcarSujo(); desenharMunicipios(); atualizarLaterais();
    }
  });
  $('#mun-caixa').addEventListener('click', (e) => { if (e.target.id === 'mun-caixa') $('#mun-busca').focus(); });
  desenharMunicipios();

  atualizarLaterais();
  if (!nova) { ligarCartaoAcoes(d); ligarAbasFicha(); }
  $('#den-escolher').addEventListener('click', () => escolherDenunciante($('#den-escolher'), $('[data-c="codigoDenunciante"]')));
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
      <ul class="checklist">${ck.map((c) => `<li>${c.ok ? ICONE.ok : ICONE.falta}${esc(c.item)}</li>`).join('')}</ul>`;

    const lig = ligacoesDe(d);
    $('#n-ligacoes').textContent = lig.length ? lig.length : '';
    $('#painel-ligacoes').innerHTML = lig.length
      ? lig.slice(0, 15).map((x) => `<div class="ligacao" data-abrir="${x.d.id}"><div class="l1"><b>${esc(x.d.protocolo)}</b>${chip(x.d.status, '')}<span class="por">${esc(x.por.join(', '))}</span></div><div class="l2">${esc(nomeDe(x.d))}${x.d.denunciado.municipio ? ' · ' + esc(x.d.denunciado.municipio) : ''}</div></div>`).join('')
      : '<div class="vazio" style="padding:6px">Nenhuma ligação encontrada.</div>';
    $$('#painel-ligacoes [data-abrir]').forEach((el) => el.addEventListener('click', () => { telaAnteriorAFicha = 'lista'; ir('ficha', el.dataset.abrir); }));

    const c = M.lerCoordenadas(d.denunciado.coordenadas);
    $('#coord-dica').textContent = d.denunciado.coordenadas && !c ? 'Não consegui ler estas coordenadas' : '';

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
  if (btn.disabled) return;
  btn.disabled = true;
  btn.classList.add('carregando');
  try {
    const salvo = await chamar('salvar', d);
    const i = denuncias.findIndex((x) => x.id === salvo.id);
    if (i >= 0) denuncias[i] = salvo; else denuncias.push(salvo);
    ligacoesIdx = null;
    $('#nav-total').textContent = denuncias.length;
    atualizarContadorPadronizar();
    ficha.sujo = false;
    if (ficha.nova) { celebrarProtocolo(salvo.protocolo); Vida.som('protocolada'); }
    else { avisar('Alterações salvas.'); Vida.som('salvo'); }
    ir('ficha', salvo.id);
  } catch (err) {
    avisar(err.message, true);
  } finally {
    if (btn.isConnected) { btn.disabled = false; btn.classList.remove('carregando'); }
  }
}

// lembrar de onde a ficha foi aberta
document.addEventListener('click', () => { if (telaAtual && telaAtual !== 'ficha' && telaAtual !== 'nova') telaAnteriorAFicha = telaAtual === 'acao' ? 'acoes' : telaAtual; }, true);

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
  p.innerHTML = cabecalho('Mapa das denúncias' + ajuda(`Círculo cheio: pelas coordenadas (${comCoord.length - nSede}). Círculo vazado: sem coordenada, na sede do município (${nSede}). O mapa de fundo precisa de internet.`), `${comCoord.length} no mapa de ${temFiltro ? `${lista.length} filtradas` : denuncias.length}`,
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
  const admin = ehAdmin();
  const soAdmin = '<p class="so-admin">Somente o administrador pode fazer isto.</p>';
  p.innerHTML = cabecalho('Dados e backup' + ajuda(`Os dados ficam criptografados em: ${est.pasta}`), '') + `
  <div class="conteudo">
    <div class="painel-grade">
      <section class="cartao c6"><h3>${ICONE.excel} Importar a planilha antiga${ajuda('Lê o arquivo 00_Protocolo_Denúncias.xlsx (com ou sem senha). A cor de cada protocolo vira a situação, conforme a aba “Legenda cores”. Protocolos sem cor entram como A CLASSIFICAR.')}</h3><div class="corpo">
        ${admin ? '<button class="btn primario" id="c-importar">Escolher planilha…</button>' : soAdmin}
      </div></section>
      <section class="cartao c6"><h3>${ICONE.excel} Exportar para Excel${ajuda('Gera uma planilha com todas as denúncias, com a situação escrita e pintada. Atenção: o arquivo exportado não tem senha.')}</h3><div class="corpo">
        <button class="btn" id="c-exportar">Exportar tudo…</button>
      </div></section>
      <section class="cartao c6"><h3>Cópias de segurança${ajuda('Uma cópia automática por dia (guarda as últimas 60) e outra antes de importar, excluir, padronizar ou restaurar. De vez em quando, copie a pasta dos dados para um pendrive ou nuvem.')}</h3><div class="corpo">
        <div class="linha-botoes"><button class="btn" id="c-backup">Fazer cópia agora</button><button class="btn" id="c-pasta">Abrir pasta dos dados</button>${admin ? '<button class="btn" id="c-restaurar">Restaurar uma cópia…</button>' : ''}</div>
      </div></section>
      <section class="cartao c6"><h3>Minha senha <small>${esc(usuario.nome)} · ${esc(usuario.login)}</small></h3><div class="corpo">
        <form class="grade g3" id="form-minha-senha" autocomplete="off">
          <label class="campo"><span>Senha atual</span><input type="password" id="s-atual"></label>
          <label class="campo"><span>Nova senha</span><input type="password" id="s-nova"></label>
          <label class="campo"><span>Repita a nova</span><input type="password" id="s-nova2"></label>
          <div><button class="btn" id="c-senha" type="submit">Trocar minha senha</button></div>
        </form>
      </div></section>
      <section class="cartao c12"><h3>Programa${ajuda('O programa procura versões novas sozinho ao entrar; quando houver, aparece “Nova versão” no canto inferior esquerdo. Atualizar não mexe nas denúncias.')}</h3><div class="corpo linha-botoes">
        <p class="explica" style="margin:0;flex:1">Versão instalada: <b>${esc(est.versao)}</b></p>
        <button class="btn" id="c-atualizacao">Procurar atualização</button>
      </div></section>
      <section class="cartao c12"><h3>Sons${ajuda('Um som curto ao salvar e ao protocolar uma denúncia nova. Vale só para este computador.')}</h3><div class="corpo linha-botoes">
        <p class="explica" style="margin:0;flex:1"></p>
        <label class="interruptor"><input type="checkbox" id="c-sons" ${Vida.somLigado() ? 'checked' : ''}><span class="trilho-int"></span>Sons ligados</label>
      </div></section>
      <section class="cartao c12"><h3>Significado das situações</h3><div class="corpo">
        <table class="legenda-tabela">${M.STATUS.map((s) => `<tr><td>${chip(s.id)}</td><td>${esc(s.desc)}</td><td class="fraco" style="color:var(--texto-3)">${denuncias.filter((d) => d.status === s.id).length} denúncia(s)</td></tr>`).join('')}</table>
      </div></section>
    </div>
  </div>`;
  if ($('#c-importar')) $('#c-importar').onclick = (e) => ocupado(e.currentTarget, importar);
  $('#c-exportar').onclick = (e) => ocupado(e.currentTarget, () => exportar(null));
  $('#c-backup').onclick = (e) => ocupado(e.currentTarget, async () => { try { await chamar('fazerBackup'); avisar('Cópia de segurança criada.'); } catch (err) { avisar(err.message, true); } });
  $('#c-pasta').onclick = () => chamar('abrirPasta');
  $('#c-atualizacao').onclick = (e) => ocupado(e.currentTarget, async () => {
    const a = await procurarAtualizacao(true);
    if (a && a.nova) oferecerAtualizacao();
  });
  if ($('#c-restaurar')) $('#c-restaurar').onclick = (e) => ocupado(e.currentTarget, restaurarCopia);
  $('#c-sons').addEventListener('change', (e) => {
    Vida.ligarSom(e.target.checked);
    if (e.target.checked) Vida.som('salvo');
    avisar(e.target.checked ? 'Sons ligados.' : 'Sons desligados.');
  });
  $('#form-minha-senha').addEventListener('submit', (e) => {
    e.preventDefault();
    ocupado($('#c-senha'), async () => {
      const a = $('#s-atual').value, n = $('#s-nova').value, n2 = $('#s-nova2').value;
      if (!a || !n) return avisar('Preencha a senha atual e a nova.', true);
      if (n !== n2) return avisar('As novas senhas não conferem.', true);
      try {
        usuario = await chamar('trocarSenha', a, n);
        avisar('Senha alterada.');
        $$('#s-atual,#s-nova,#s-nova2').forEach((i) => { i.value = ''; });
      } catch (err) { avisar(err.message, true); }
    });
  });
}

const MOTIVOS_BACKUP = {
  diario: 'Automática do dia', manual: 'Feita manualmente', 'antes-importar': 'Antes de importar', 'antes-excluir': 'Antes de excluir',
  'antes-padronizar': 'Antes de padronizar', 'antes-restaurar': 'Antes de restaurar', 'antes-troca-senha': 'Antes de trocar a senha',
  'antes-usuarios': 'Antes da atualização para usuários', 'antes-recuperar-acesso': 'Antes de recuperar acesso',
};

async function restaurarCopia() {
  let lista;
  try { lista = await chamar('listarBackups'); } catch (err) { return avisar(err.message, true); }
  if (!lista.length) return avisar('Ainda não há cópias de segurança.', true);
  const r = await dialogo({
    titulo: 'Restaurar uma cópia de segurança', largura: 640,
    html: `<p style="margin-top:0">As <b>denúncias</b> voltam a ficar como estavam na data escolhida. Usuários e senhas atuais <b>não mudam</b>. Antes, é feita uma cópia do estado atual (dá para desfazer).</p>
      <div class="lista-escolha">${lista.map((b, i) => `<label class="opcao-escolha"><input type="radio" name="arquivo" value="${esc(b.arquivo)}" ${i === 0 ? 'checked' : ''}>
        <span class="quando">${new Date(b.quando).toLocaleString('pt-BR')}</span><span class="motivo">${esc(MOTIVOS_BACKUP[b.motivo] || b.motivo || '—')}</span><span class="tam">${(b.tamanho / 1024).toFixed(0)} KB</span></label>`).join('')}</div>`,
    botoes: [{ rotulo: 'Cancelar', valor: null }, { rotulo: 'Restaurar esta cópia', valor: true, classe: 'perigo' }],
  });
  if (!r.valor || !r.campos.arquivo) return;
  let cred = null;
  for (;;) {
    try {
      const res = await aguarde('Restaurando a cópia…', () => chamar('restaurarBackup', r.campos.arquivo, cred));
      await carregar();
      avisar(`Cópia restaurada: ${res.total} denúncias.`);
      ir('painel');
      return;
    } catch (err) {
      if (!['PEDIR_SENHA_V1', 'PEDIR_SENHA_V2', 'SENHA'].includes(err.codigo)) return avisar(err.message, true);
      const v1 = err.codigo === 'PEDIR_SENHA_V1' || (err.codigo === 'SENHA' && cred && !cred.login);
      const f = await dialogo({
        titulo: 'Senha da época', html: `<p style="margin-top:0">${esc(err.codigo === 'SENHA' ? 'Senha incorreta. Tente de novo.' : err.message)}</p>
          ${v1 ? '' : '<label class="campo"><span>Usuário</span><input name="login" class="entrada"></label><div style="height:10px"></div>'}
          <label class="campo"><span>Senha</span><input name="senha" type="password" class="entrada"></label>`,
        botoes: [{ rotulo: 'Cancelar', valor: null }, { rotulo: 'Abrir a cópia', valor: true, classe: 'primario' }],
      });
      if (!f.valor) return;
      cred = { senha: f.campos.senha, login: f.campos.login };
    }
  }
}

async function importar() {
  try {
    const arquivo = await chamar('escolherPlanilha');
    if (!arquivo) return;
    let senha = '';
    let previa;
    for (;;) {
      try {
        previa = await aguarde('Lendo a planilha…', () => chamar('importarPlanilha', arquivo, senha, 'previa'));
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
    if (denuncias.length) botoes.push({ rotulo: 'Acrescentar só as novas', valor: 'acrescentar', classe: 'primario' });
    botoes.push({ rotulo: denuncias.length ? 'Substituir tudo' : 'Importar', valor: 'substituir', classe: denuncias.length ? 'perigo' : 'primario' });
    const r = await dialogo({
      titulo: `Encontradas ${rs.total} denúncias`,
      html: `<table>${linhas}</table>
        ${rs.aConferir ? `<p>${rs.aConferir} ficarão marcadas para conferência (sem cor ou cor fora da legenda).</p>` : ''}
        ${rs.colunasNaoEncontradas.length ? `<p style="color:var(--alerta)">Colunas não encontradas: ${esc(rs.colunasNaoEncontradas.join(', '))}</p>` : ''}
        ${denuncias.length ? `<p><b>Já existem ${denuncias.length} denúncias no sistema.</b> “Acrescentar” só inclui protocolos que ainda não existem e <b>mantém</b> tudo o que já foi editado e padronizado. “Substituir tudo” apaga as atuais e volta ao que está na planilha (com cópia de segurança antes).</p>` : ''}`,
      botoes,
    });
    if (!r.valor) return;
    if (r.valor === 'substituir' && denuncias.length && !(await confirmar('Substituir tudo?', `As ${denuncias.length} denúncias atuais, com as edições e padronizações feitas no sistema, serão trocadas pelo conteúdo da planilha. Uma cópia de segurança é feita antes.`, 'Substituir tudo', true))) return;
    const res = await aguarde('Importando…', () => chamar('importarPlanilha', arquivo, senha, r.valor));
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
//  USUÁRIOS (somente administrador)
// =====================================================================
function senhaProvisoria() {
  const letras = 'abcdefghjkmnpqrstuvwxyz', nums = '23456789';
  const r = crypto.getRandomValues(new Uint8Array(8));
  return [...r.slice(0, 4)].map((x) => letras[x % letras.length]).join('') + '-' + [...r.slice(4)].map((x) => nums[x % nums.length]).join('');
}

// =====================================================================
//  ÓRGÃOS E PARCEIROS (cadastro: nomes, contatos e tudo mais)
// =====================================================================
const INFO_CADASTRO = {
  orgaos: { titulo: 'Órgãos fiscalizadores', um: 'órgão', Um: 'Órgão', novo: 'Novo órgão', nenhum: 'Nenhum órgão cadastrado.', feito: 'Órgão cadastrado.', ex: 'Ex.: MAPA', exCompleto: 'Ex.: Ministério da Agricultura e Pecuária' },
  parceiros: { titulo: 'Parceiros fiscalizadores', um: 'parceiro', Um: 'Parceiro', novo: 'Novo parceiro', nenhum: 'Nenhum parceiro cadastrado.', feito: 'Parceiro cadastrado.', ex: 'Ex.: Abrasem', exCompleto: 'Nome completo da empresa ou entidade' },
  culturas: { titulo: 'Culturas', um: 'cultura', Um: 'Cultura', novo: 'Nova cultura', nenhum: 'Nenhuma cultura cadastrada.', feito: 'Cultura cadastrada.', ex: 'Ex.: Milho', so: true },
};
// em quantas denúncias o item aparece (órgão/parceiro: pelo nome nos blocos; cultura: pelo id)
const usosCadastro = (tipo, x) => {
  if (tipo === 'culturas') return denuncias.filter((d) => (d.culturas || {})[x.id] === true).length;
  const chave = M.CHAVE_BLOCO[tipo];
  return denuncias.filter((d) => (Array.isArray(d[tipo]) ? d[tipo] : []).some((y) => y[chave] === x.nome)).length;
};
const linkSeguro = (url) => {
  const u = String(url || '').trim();
  if (!u) return '';
  return /^https?:\/\//i.test(u) ? u : 'https://' + u;
};

// ---------- Denunciantes: aba protegida de Cadastros (só administrador, com a senha de novo) ----------
let denunciantesLista = null; // só na memória enquanto a aba está aberta
let abaCadastros = 'listas';
let codigosDen = []; // só os números, para escolher na ficha
const CADEADO = '<svg class="icone" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4.5" y="10.5" width="15" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/></svg>';
function fecharListaDenunciantes() {
  if (!denunciantesLista) return;
  denunciantesLista = null;
  chamar('fecharDenunciantes').catch(() => {});
}
const abasCadastros = () => (ehAdmin() ? `<div class="abas-ficha abas-cad">
  <button type="button" class="aba-ficha ${abaCadastros === 'listas' ? 'ativa' : ''}" data-aba-cad="listas">Órgãos, parceiros e culturas</button>
  <button type="button" class="aba-ficha ${abaCadastros === 'denunciantes' ? 'ativa' : ''}" data-aba-cad="denunciantes">${CADEADO}Denunciantes</button>
</div>` : '');
// Cadeado: pede a senha de quem está usando; com a senha certa, a lista fica aberta (até sair da tela)
async function destrancarDenunciantes() {
  if (denunciantesLista) return true;
  const r = await dialogo({
    titulo: 'Lista protegida',
    largura: 420,
    html: `<div class="cadeado-grande">${CADEADO}</div>
      <p style="margin-top:0;text-align:center">A lista de denunciantes é sigilosa.<br>Confirme a <b>sua senha</b> de entrada no programa.</p>
      <label class="campo"><span>Sua senha</span><input name="senha" type="password" class="entrada" autocomplete="off"></label>`,
    botoes: [{ rotulo: 'Cancelar', valor: null }, { rotulo: 'Abrir', valor: true, classe: 'primario' }],
    validar: async (campos) => {
      try { denunciantesLista = await chamar('abrirDenunciantes', campos.senha); return ''; } catch (err) { return err.message; }
    },
  });
  return !!(r.valor && denunciantesLista);
}
function ligarAbasCadastros(p) {
  $$('[data-aba-cad]', p).forEach((b) => b.addEventListener('click', async () => {
    if (b.dataset.abaCad === abaCadastros) return;
    if (b.dataset.abaCad === 'listas') { fecharListaDenunciantes(); abaCadastros = 'listas'; telaCadastros(p); return; }
    if (!(await destrancarDenunciantes())) return;
    abaCadastros = 'denunciantes';
    telaCadastros(p);
  }));
}
// Ficha: clicar no código do denunciante abre o cadeado e, com a senha, a lista para escolher
async function escolherDenunciante(botao, entrada) {
  if (!ehAdmin()) {
    await dialogo({ titulo: 'Lista protegida', largura: 420, html: `<div class="cadeado-grande">${CADEADO}</div><p style="text-align:center;margin:0">Só administradores abrem a lista de denunciantes.</p>` });
    return;
  }
  if (!(await destrancarDenunciantes())) return;
  let lista = denunciantesLista;
  try { lista = denunciantesLista = await chamar('listarDenunciantes'); } catch (err) {
    if (err.codigo !== 'PROTEGIDO') { avisar(err.message, true); return; }
    denunciantesLista = null;
    if (!(await destrancarDenunciantes())) return;
    lista = denunciantesLista;
  }
  const atual = codigoPessoa(entrada.value);
  let escolhido;
  // 1º passo: a empresa
  const empresas = () => `<input class="entrada" id="den-esc-busca" placeholder="Buscar por código, empresa ou nome…" autocomplete="off" data-enter-proprio>
      <div class="den-esc-lista">
        <button type="button" class="den-esc" data-cod=""><span class="mono">—</span><span class="fraco">Sem código</span></button>
        ${lista.map((x) => `<button type="button" class="den-esc ${x.codigo === atual.numero ? 'atual' : ''}" data-emp="${x.codigo}" data-busca="${esc(norm([x.codigo, x.empresa, ...(x.nomes || [])].join(' ')))}">
          <span class="mono"><b>${x.codigo}</b></span><span><b>${esc(x.empresa || '—')}</b>${(x.nomes || []).length ? `<small>${(x.nomes || []).length} denunciante(s)</small>` : ''}</span>${(x.nomes || []).length ? '<span class="den-seta">›</span>' : ''}</button>`).join('')}
      </div>
      ${lista.length ? '' : '<div class="vazio pequeno">A lista está vazia. Importe a planilha em Cadastros → Denunciantes.</div>'}`;
  // 2º passo: a pessoa daquela empresa
  const pessoas = (x) => {
    const sg = M.siglasDenunciantes(x.nomes || []);
    return `<button type="button" class="btn pequeno" id="den-esc-voltar">‹ Empresas</button>
      <div class="den-esc-empresa"><span class="mono"><b>${x.codigo}</b></span> <b>${esc(x.empresa || '—')}</b></div>
      <div class="den-esc-lista">
        ${(x.nomes || []).map((nome, i) => { const cod = `${x.codigo} - ${sg[i]}`; return `<button type="button" class="den-esc ${atual.chave === M.chaveCodigoDen(cod) ? 'atual' : ''}" data-cod="${esc(cod)}"><span class="mono"><b>${esc(cod)}</b></span><span><b>${esc(nome)}</b></span></button>`; }).join('')}
        <button type="button" class="den-esc ${atual.chave === String(x.codigo) ? 'atual' : ''}" data-cod="${x.codigo}"><span class="mono"><b>${x.codigo}</b></span><span class="fraco">Só a empresa (sem saber a pessoa)</span></button>
      </div>`;
  };
  await dialogo({
    titulo: 'Escolher o denunciante',
    largura: 720,
    html: `<div id="den-esc-passo">${empresas()}</div>`,
    botoes: [{ rotulo: 'Cancelar', valor: null }],
    aoAbrir: (el, fechar) => {
      const caixa = $('#den-esc-passo', el);
      const ligar = () => {
        const busca = $('#den-esc-busca', caixa);
        if (busca) {
          busca.focus();
          busca.addEventListener('input', () => { const q = norm(busca.value.trim()); $$('.den-esc[data-busca]', caixa).forEach((b) => { b.hidden = q && !b.dataset.busca.includes(q); }); });
        }
        $('#den-esc-voltar', caixa)?.addEventListener('click', () => { caixa.innerHTML = empresas(); ligar(); });
        $$('.den-esc', caixa).forEach((b) => b.addEventListener('click', () => {
          if (b.dataset.emp) {
            const x = lista.find((y) => y.codigo === +b.dataset.emp);
            if ((x.nomes || []).length) { caixa.innerHTML = pessoas(x); ligar(); return; }
            escolhido = String(x.codigo);
          } else escolhido = b.dataset.cod;
          fechar(null);
        }));
        $('.den-esc.atual', caixa)?.scrollIntoView({ block: 'center' });
      };
      ligar();
    },
  });
  if (escolhido === undefined) return;
  const novo = escolhido;
  entrada.value = novo;
  entrada.dispatchEvent(new Event('input', { bubbles: true }));
  $('b', botao).textContent = novo || '—';
}
const numeroCodigo = (t) => { const m = String(t || '').match(/^\s*(\d+)/); return m ? parseInt(m[1], 10) : null; };
const codigoPessoa = (t) => ({ numero: numeroCodigo(t), chave: M.chaveCodigoDen(t) });
const usosDenunciante = (cod) => denuncias.filter((d) => numeroCodigo(d.codigoDenunciante) === cod).length;
const usosPessoa = (cod) => denuncias.filter((d) => M.chaveCodigoDen(d.codigoDenunciante) === M.chaveCodigoDen(cod)).length;
// a lista foi fechada no programa (tempo esgotado): volta para as outras listas
function listaFechou(p, err) {
  if (err.codigo !== 'PROTEGIDO') return false;
  denunciantesLista = null; abaCadastros = 'listas';
  avisar(err.message, true);
  telaCadastros(p);
  return true;
}
function telaDenunciantes(p) {
  const lista = denunciantesLista;
  p.innerHTML = cabecalho('Cadastros' + ajuda('Lista sigilosa: só administradores abrem, com a própria senha. Fecha sozinha ao sair desta tela ou depois de 15 minutos parada.'), '') + `
  <div class="conteudo">${abasCadastros()}
    <section class="cartao"><h3>Denunciantes <small>${lista.length}</small></h3><div class="corpo">
      <div class="linha-botoes den-barra">
        <input class="entrada" id="den-busca" placeholder="Buscar por código, empresa ou nome…" autocomplete="off">
        <button class="btn primario" id="den-novo">${ICONE.mais}Novo denunciante</button>
        <button class="btn" id="den-importar">Importar planilha…</button>
        <button class="btn" id="den-fechar" style="margin-left:auto">${CADEADO}Fechar a lista</button>
      </div>
      ${lista.length ? `<table class="tabela tabela-den"><thead><tr><th>Código</th><th>Empresa</th><th>Denunciante(s)</th><th title="Denúncias com este código">Denúncias</th><th></th></tr></thead><tbody>
        ${lista.map((x) => `<tr data-id="${esc(x.id)}" data-busca="${esc(norm([x.codigo, x.empresa, ...(x.nomes || []), x.observacao].join(' ')))}">
          <td class="mono"><b>${x.codigo}</b></td>
          <td>${esc(x.empresa || '—')}${x.observacao ? `<div class="fraco quebra">${esc(x.observacao)}</div>` : ''}</td>
          <td>${(() => { const sg = M.siglasDenunciantes(x.nomes || []); return (x.nomes || []).map((nome, i) => { const cod = `${x.codigo} - ${sg[i]}`; const u = usosPessoa(cod); return `<div class="den-pessoa"><span class="mono den-sigla">${esc(cod)}</span> ${esc(nome)}${u ? ` <span class="marcador" title="Denúncias com ${esc(cod)}">${u}</span>` : ''}</div>`; }).join(''); })() || '<span class="fraco">—</span>'}</td>
          <td>${usosDenunciante(x.codigo) || ''}</td>
          <td class="acoes-linha"><button class="btn pequeno den-editar">Editar</button><button class="btn pequeno perigo den-excluir">Excluir</button></td>
        </tr>`).join('')}
      </tbody></table>` : '<div class="vazio">Nenhum denunciante cadastrado. Use “Importar planilha…” para trazer a lista de códigos.</div>'}
    </div></section>
  </div>`;
  ligarAbasCadastros(p);
  const busca = $('#den-busca');
  busca.addEventListener('input', () => { const q = norm(busca.value.trim()); $$('.tabela-den tbody tr', p).forEach((tr) => { tr.hidden = q && !tr.dataset.busca.includes(q); }); });
  const depois = (l, msg) => { denunciantesLista = l; codigosDen = l.map((x) => x.codigo); avisar(msg); telaCadastros(p); };
  const achar = (b) => lista.find((x) => x.id === b.closest('tr').dataset.id);
  $('#den-fechar').addEventListener('click', () => { fecharListaDenunciantes(); abaCadastros = 'listas'; telaCadastros(p); });
  $('#den-novo').addEventListener('click', () => editarDenunciante(null, depois, p));
  $$('.den-editar', p).forEach((b) => b.addEventListener('click', () => editarDenunciante(achar(b), depois, p)));
  $$('.den-excluir', p).forEach((b) => b.addEventListener('click', async () => {
    const x = achar(b);
    const n = usosDenunciante(x.codigo);
    if (!(await confirmar(`Excluir o código ${x.codigo}?`, n ? `${n} denúncia(s) usam este código; elas continuam com o número, mas ele deixa de ter a quem se referir.` : 'Os dados deste denunciante serão apagados (com cópia de segurança antes).', 'Excluir', true))) return;
    try { depois(await chamar('excluirDenunciante', x.id), `Código ${x.codigo} excluído.`); } catch (err) { if (!listaFechou(p, err)) avisar(err.message, true); }
  }));
  $('#den-importar').addEventListener('click', () => importarDenunciantes(p, depois));
}
async function editarDenunciante(item, depois, p) {
  const x = item || { codigo: Math.max(0, ...denunciantesLista.map((y) => y.codigo)) + 1, empresa: '', nomes: [], observacao: '' };
  let salvo = null;
  const r = await dialogo({
    titulo: item ? `Código ${item.codigo}` : 'Novo denunciante',
    largura: 560,
    html: `<div class="grade g2">
      <label class="campo"><span>Código</span><input name="codigo" class="entrada" inputmode="numeric" value="${esc(x.codigo)}"></label>
      <label class="campo"><span>Empresa</span><input name="empresa" class="entrada" maxlength="200" value="${esc(x.empresa)}"></label>
      <label class="campo ocupa2"><span>Denunciante(s) — um por linha</span><textarea name="nomes" rows="3" class="entrada" data-enter-proprio>${esc((x.nomes || []).join('\n'))}</textarea></label>
      <label class="campo ocupa2"><span>Observação</span><textarea name="observacao" rows="2" class="entrada" data-enter-proprio>${esc(x.observacao || '')}</textarea></label>
    </div>`,
    botoes: [{ rotulo: 'Cancelar', valor: null }, { rotulo: item ? 'Salvar' : 'Cadastrar', valor: true, classe: 'primario' }],
    validar: async (c) => {
      try { salvo = await chamar('salvarDenunciante', { id: item ? item.id : '', codigo: c.codigo, empresa: c.empresa, nomes: String(c.nomes || '').split('\n'), observacao: c.observacao }); return ''; } catch (err) { return err.message; }
    },
  });
  if (r.valor && salvo) depois(salvo, item ? 'Denunciante atualizado.' : 'Denunciante cadastrado.');
}
async function importarDenunciantes(p, depois) {
  try {
    const arquivo = await chamar('escolherPlanilhaDenunciantes');
    if (!arquivo) return;
    let senha = '';
    let previa;
    for (;;) {
      try { previa = await aguarde('Lendo a planilha…', () => chamar('importarDenunciantes', arquivo, senha, 'previa')); break; } catch (err) {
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
    const tem = denunciantesLista.length;
    const botoes = [{ rotulo: 'Cancelar', valor: null }];
    if (tem) botoes.push({ rotulo: 'Juntar', valor: 'juntar', classe: 'primario' }, { rotulo: 'Substituir tudo', valor: 'substituir', classe: 'perigo' });
    else botoes.push({ rotulo: 'Importar', valor: 'substituir', classe: 'primario' });
    const r = await dialogo({
      titulo: `Encontrados ${rs.total} códigos`,
      html: `<p style="margin-top:0">${rs.comNome} com nome de denunciante.${rs.semCodigo ? ` ${rs.semCodigo} linha(s) sem código foram ignoradas.` : ''}${rs.repetidos.length ? ` Códigos repetidos ignorados: ${esc(rs.repetidos.join(', '))}.` : ''}</p>
        ${tem ? `<p><b>Já existem ${tem} códigos.</b> “Juntar” atualiza a empresa e acrescenta nomes pelo código (${rs.existentes} já existentes) e inclui os ${rs.novos} novos, mantendo o que foi editado aqui. “Substituir tudo” troca a lista pela planilha (com cópia de segurança antes).</p>` : ''}`,
      botoes,
    });
    if (!r.valor) return;
    const res = await aguarde('Importando…', () => chamar('importarDenunciantes', arquivo, senha, r.valor));
    depois(res.lista, `${res.lista.length} códigos na lista.`);
  } catch (err) {
    if (!listaFechou(p, err)) avisar(err.message, true);
  }
}

function telaCadastros(p) {
  if (abaCadastros === 'denunciantes' && ehAdmin() && denunciantesLista) { telaDenunciantes(p); return; }
  abaCadastros = 'listas';
  const admin = ehAdmin();
  const cartao = (tipo) => {
    const info = INFO_CADASTRO[tipo];
    const itens = cadastros[tipo].slice().sort((a, b) => (b.ativo - a.ativo) || a.nome.localeCompare(b.nome, 'pt-BR'));
    return `<section class="cartao c6"><h3>${info.titulo} <small>${itens.filter((x) => x.ativo).length} ativo(s)</small></h3><div class="corpo">
      ${itens.length ? `<ul class="lista-cadastro">${itens.map((x) => {
        const usos = usosCadastro(tipo, x);
        const contato = [x.contato, x.telefone, x.email].filter(Boolean).map(esc).join(' · ');
        return `<li data-tipo="${tipo}" data-id="${esc(x.id)}" class="${x.ativo ? '' : 'inativo'}">
          <div class="cad-texto">
            <div class="cad-nome"><b>${esc(x.nome)}</b>${x.ativo ? '' : ' <span class="marcador perigo">Desativado</span>'} <span class="marcador" title="Denúncias em que aparece">${usos} denúncia(s)</span></div>
            ${x.nomeCompleto ? `<div class="cad-completo">${esc(x.nomeCompleto)}</div>` : ''}
            ${contato ? `<div class="fraco">${contato}</div>` : ''}
            ${x.site ? `<div><a href="#" class="cad-site" data-url="${esc(linkSeguro(x.site))}">${esc(x.site)}</a></div>` : ''}
            ${x.endereco ? `<div class="fraco quebra">${esc(x.endereco)}</div>` : ''}
            ${x.observacao ? `<div class="fraco quebra cad-obs">${esc(x.observacao)}</div>` : ''}
          </div>
          ${admin ? `<div class="acoes-linha">
            <button class="btn pequeno cad-editar">Editar</button>
            <button class="btn pequeno cad-ativo">${x.ativo ? 'Desativar' : 'Reativar'}</button>
            ${usos ? '' : '<button class="btn pequeno perigo cad-excluir">Excluir</button>'}
          </div>` : ''}
        </li>`;
      }).join('')}</ul>` : `<div class="vazio">${info.nenhum}</div>`}
      ${admin ? `<button class="btn primario cad-novo" data-tipo="${tipo}" style="margin-top:12px">${ICONE.mais}${info.novo}</button>` : ''}
    </div></section>`;
  };
  p.innerHTML = cabecalho('Cadastros' + ajuda(admin
    ? 'Os nomes cadastrados aqui aparecem para escolher nas fichas das denúncias e das ações. Desativado: some da lista para as novas, mas continua nas antigas.'
    : 'Órgãos, parceiros e culturas. Somente o administrador altera estas listas.'), '') + `
  <div class="conteudo">${abasCadastros()}<div class="painel-grade">${cartao('orgaos')}${cartao('parceiros')}${cartao('culturas')}</div></div>`;
  ligarAbasCadastros(p);

  const depois = async (cad, msg) => {
    cadastros = cad;
    M.definirCadastros(cadastros);
    denuncias = await chamar('listar'); // um nome trocado muda as denúncias também
    ligacoesIdx = null;
    avisar(msg);
    telaCadastros(p);
  };
  const achar = (el) => {
    const li = el.closest('li[data-id]');
    return { tipo: li.dataset.tipo, item: cadastros[li.dataset.tipo].find((x) => x.id === li.dataset.id) };
  };

  $$('.cad-site', p).forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); chamar('abrirLink', a.dataset.url).catch((err) => avisar(err.message, true)); }));
  if (!admin) return;
  $$('.cad-novo', p).forEach((b) => b.addEventListener('click', () => editarCadastro(b.dataset.tipo, null, depois)));
  $$('.cad-editar', p).forEach((b) => b.addEventListener('click', () => { const { tipo, item } = achar(b); editarCadastro(tipo, item, depois); }));
  $$('.cad-ativo', p).forEach((b) => b.addEventListener('click', async () => {
    const { tipo, item } = achar(b);
    const info = INFO_CADASTRO[tipo];
    if (item.ativo && !(await confirmar(`Desativar ${item.nome}?`, `Deixa de aparecer na lista ao escolher ${tipo === 'culturas' ? 'as culturas' : `um ${info.um}`} na ficha. As fichas que já têm ${item.nome} não mudam. Dá para reativar depois.`, 'Desativar', true))) return;
    const a = tipo === 'culturas' ? 'a' : 'o';
    try { await depois(await chamar('salvarCadastro', tipo, { ...item, ativo: !item.ativo }), item.ativo ? `${item.nome} desativad${a}.` : `${item.nome} reativad${a}.`); } catch (err) { avisar(err.message, true); }
  }));
  $$('.cad-excluir', p).forEach((b) => b.addEventListener('click', async () => {
    const { tipo, item } = achar(b);
    if (!(await confirmar(`Excluir ${item.nome}?`, tipo === 'culturas' ? 'Ela não aparece em nenhuma denúncia.' : 'Ele não aparece em nenhuma denúncia. Os dados de contato cadastrados serão apagados.', 'Excluir', true))) return;
    try { await depois(await chamar('excluirCadastro', tipo, item.id), `${item.nome} ${tipo === 'culturas' ? 'excluída' : 'excluído'}.`); } catch (err) { avisar(err.message, true); }
  }));
}

async function editarCadastro(tipo, item, depois) {
  const info = INFO_CADASTRO[tipo];
  const x = item || M.novoCadastro('');
  const usos = item ? usosCadastro(tipo, item) : 0;
  const c = (rotulo, nome, extra = {}) => extra.area
    ? `<label class="campo ${extra.classe || ''}"><span>${rotulo}</span><textarea name="${nome}" rows="2" class="entrada">${esc(x[nome])}</textarea>${extra.dica ? `<span class="dica">${extra.dica}</span>` : ''}</label>`
    : `<label class="campo ${extra.classe || ''}"><span>${rotulo}</span><input name="${nome}" class="entrada" value="${esc(x[nome])}" ${extra.attrs || ''} placeholder="${esc(extra.ph || '')}">${extra.dica ? `<span class="dica">${extra.dica}</span>` : ''}</label>`;
  let salvo = null;
  const r = await dialogo({
    titulo: item ? `Editar ${item.nome}` : info.novo,
    largura: info.so ? 420 : 640,
    html: info.so ? `<div class="grade">
      ${c('Nome', 'nome', { ph: info.ex, attrs: 'maxlength="40"', dica: usos ? `Se mudar, o nome muda nas ${usos} denúncia(s) e nas ações que têm ${esc(item.nome)}.` : '' })}
    </div>` : `<div class="grade g2">
      ${c('Nome (como aparece na ficha)', 'nome', { ph: info.ex, attrs: 'maxlength="40"', dica: usos ? `Se mudar, o nome é trocado nas ${usos} denúncia(s) que usam ${esc(item.nome)}.` : '' })}
      ${c('Nome completo', 'nomeCompleto', { ph: info.exCompleto })}
      ${c('Pessoa de contato', 'contato')}
      ${c('Telefone', 'telefone', { attrs: 'inputmode="tel"' })}
      ${c('E-mail', 'email', { attrs: 'type="email"' })}
      ${c('Site', 'site', { ph: 'www.exemplo.gov.br' })}
      ${c('Endereço', 'endereco', { area: true, classe: 'ocupa2' })}
      ${c('Observação', 'observacao', { area: true, classe: 'ocupa2' })}
    </div>`,
    botoes: [{ rotulo: 'Cancelar', valor: null }, { rotulo: item ? 'Salvar' : `Cadastrar ${info.um}`, valor: true, classe: 'primario' }],
    validar: async (campos) => {
      try { salvo = await chamar('salvarCadastro', tipo, { ...x, ...campos, id: x.id }); return ''; } catch (err) { return err.message; }
    },
  });
  if (r.valor && salvo) await depois(salvo, item ? 'Cadastro atualizado.' : info.feito);
}

async function telaUsuarios(p) {
  if (!ehAdmin()) { ir('painel'); return; }
  let lista;
  try { lista = await chamar('listarUsuarios'); } catch (err) { avisar(err.message, true); return; }
  const ordenados = lista.slice().sort((a, b) => (b.ativo - a.ativo) || a.nome.localeCompare(b.nome, 'pt-BR'));
  p.innerHTML = cabecalho('Usuários' + ajuda('Cada pessoa entra com o seu usuário e senha. O histórico das denúncias mostra quem fez cada alteração.'), '') + `
  <div class="conteudo">
    <div class="painel-grade">
      <section class="cartao c8"><h3>Pessoas com acesso <small>${lista.filter((u) => u.ativo).length} ativa(s)</small></h3>
        <table class="tabela tabela-usuarios"><thead><tr><th>Nome</th><th>Usuário</th><th>Perfil</th><th>Situação</th><th></th></tr></thead><tbody>
        ${ordenados.map((u) => `<tr data-id="${u.id}" class="${u.ativo ? '' : 'inativo'}">
          <td><b>${esc(u.nome)}</b>${u.id === usuario.id ? ' <span class="marcador">você</span>' : ''}</td>
          <td class="mono">${esc(u.login)}</td>
          <td>${u.perfil === 'admin' ? '<span class="marcador destaque">Administrador</span>' : '<span class="marcador">Editor</span>'}</td>
          <td>${!u.ativo ? '<span class="marcador perigo">Desativado</span>' : u.trocarSenha ? '<span class="marcador aviso" title="Ainda não trocou a senha provisória">Senha provisória</span>' : '<span class="fraco">Ativo</span>'}</td>
          <td class="acoes-linha">
            <button class="btn pequeno u-editar">Editar</button>
            <button class="btn pequeno u-senha">${u.ativo ? 'Redefinir senha' : 'Reativar'}</button>
            ${u.ativo && u.id !== usuario.id ? '<button class="btn pequeno perigo u-desativar">Desativar</button>' : ''}
          </td></tr>`).join('')}
        </tbody></table>
      </section>
      <section class="cartao c4"><h3>Novo usuário</h3><div class="corpo">
        <form id="form-novo-usuario" class="grade" autocomplete="off">
          <label class="campo"><span>Nome</span><input name="nome" placeholder="Ex.: Maria Silva"></label>
          <label class="campo"><span>Usuário (para entrar)${ajuda('Letras e números, sem espaços.')}</span><input name="login" placeholder="Ex.: maria" autocapitalize="off" spellcheck="false"></label>
          <div class="campo"><span>Perfil</span>
            <div class="perfis">
              <label class="perfil-opcao"><input type="radio" name="perfil" value="editor" checked><div><b>Editor</b><small>Registra, edita e padroniza denúncias.</small></div></label>
              <label class="perfil-opcao"><input type="radio" name="perfil" value="admin"><div><b>Administrador</b><small>Tudo do editor, mais excluir, importar, restaurar e cuidar dos usuários.</small></div></label>
            </div></div>
          <label class="campo"><span>Senha provisória${ajuda('Passe para a pessoa. Ela escolhe a própria senha no primeiro acesso.')}</span><div class="entrada-com-botao"><input name="senha" class="mono"><button class="btn" type="button" id="u-gerar" title="Gerar outra">Gerar</button></div></label>
          <div><button class="btn primario" type="submit" id="u-criar">${ICONE.mais}Criar usuário</button></div>
        </form>
      </div></section>
      <section class="cartao c12"><h3>Código de recuperação do administrador${ajuda('Se um administrador esquecer a senha, o código impresso permite escolher uma nova (tela de entrada → “Esqueci a senha”). Perdeu o papel? Gere um novo: o anterior deixa de valer.')}</h3><div class="corpo linha-botoes">
        <p class="explica" style="margin:0;flex:1"></p>
        <button class="btn" id="u-codigo">Gerar novo código…</button>
      </div></section>
    </div>
  </div>`;

  const form = $('#form-novo-usuario');
  form.senha.value = senhaProvisoria();
  $('#u-gerar').onclick = () => { form.senha.value = senhaProvisoria(); };
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    ocupado($('#u-criar'), async () => {
      try {
        const u = await chamar('criarUsuario', { nome: form.nome.value, login: form.login.value, perfil: form.perfil.value, senha: form.senha.value });
        await dialogo({
          titulo: 'Usuário criado',
          html: `<p style="margin-top:0">Passe estes dados para <b>${esc(u.nome)}</b>:</p>
            <div class="dados-acesso"><div><span>Usuário</span><b class="mono">${esc(u.login)}</b></div><div><span>Senha provisória</span><b class="mono">${esc(form.senha.value)}</b></div></div>
            <p>No primeiro acesso o sistema pede para a pessoa escolher a própria senha.</p>`,
        });
        telaUsuarios(p);
      } catch (err) { avisar(err.message, true); }
    });
  });

  $$('tr[data-id]', p).forEach((tr) => {
    const u = lista.find((x) => x.id === tr.dataset.id);
    $('.u-editar', tr).onclick = async () => {
      const r = await dialogo({
        titulo: `Editar ${u.nome}`,
        html: `<div class="grade"><label class="campo"><span>Nome</span><input name="nome" class="entrada" value="${esc(u.nome)}"></label>
          <label class="campo"><span>Perfil</span><select name="perfil" class="entrada"><option value="editor" ${u.perfil === 'editor' ? 'selected' : ''}>Editor</option><option value="admin" ${u.perfil === 'admin' ? 'selected' : ''}>Administrador</option></select></label>
          <p class="fraco" style="margin:0">O nome de usuário (<b class="mono">${esc(u.login)}</b>) não muda.</p></div>`,
        botoes: [{ rotulo: 'Cancelar', valor: null }, { rotulo: 'Salvar', valor: true, classe: 'primario' }],
        validar: async (c) => {
          try { await chamar('alterarUsuario', u.id, { nome: c.nome, perfil: c.perfil }); return ''; } catch (err) { return err.message; }
        },
      });
      if (!r.valor) return;
      if (u.id === usuario.id) {
        const est = await chamar('estado');
        usuario = est.usuario;
        $('#quem-nome').textContent = usuario.nome;
        if (!ehAdmin()) { avisar('Você deixou de ser administrador.'); return entrarNoApp(); }
      }
      avisar('Usuário atualizado.');
      telaUsuarios(p);
    };
    $('.u-senha', tr).onclick = async () => {
      const nova = senhaProvisoria();
      const r = await dialogo({
        titulo: u.ativo ? `Redefinir a senha de ${u.nome}` : `Reativar ${u.nome}`,
        html: `<p style="margin-top:0">${u.id === usuario.id ? 'Esta será a sua nova senha.' : 'A pessoa entra com esta senha provisória e escolhe uma nova no primeiro acesso.'}</p>
          <label class="campo"><span>${u.id === usuario.id ? 'Nova senha' : 'Senha provisória'}</span><input name="senha" class="entrada mono" value="${u.id === usuario.id ? '' : nova}"></label>`,
        botoes: [{ rotulo: 'Cancelar', valor: null }, { rotulo: u.ativo ? 'Redefinir' : 'Reativar', valor: true, classe: 'primario' }],
        validar: async (c) => {
          try { await chamar('redefinirSenha', u.id, c.senha); return ''; } catch (err) { return err.message; }
        },
      });
      if (!r.valor) return;
      avisar(u.ativo ? 'Senha redefinida.' : 'Usuário reativado.');
      telaUsuarios(p);
    };
    if ($('.u-desativar', tr)) $('.u-desativar', tr).onclick = async () => {
      if (!(await confirmar(`Desativar ${u.nome}?`, 'A pessoa deixa de conseguir entrar. O nome continua no histórico das denúncias. Dá para reativar depois.', 'Desativar', true))) return;
      try { await chamar('alterarUsuario', u.id, { ativo: false }); avisar('Usuário desativado.'); telaUsuarios(p); } catch (err) { avisar(err.message, true); }
    };
  });

  $('#u-codigo').onclick = async () => {
    if (!(await confirmar('Gerar novo código de recuperação?', 'O código anterior deixa de valer. O novo aparece uma única vez, para imprimir ou anotar.', 'Gerar novo código'))) return;
    try { await mostrarCodigoRecuperacao(await chamar('novoCodigoRecuperacao')); } catch (err) { avisar(err.message, true); }
  };
}


// =====================================================================
//  PADRONIZAR (municípios pela lista do IBGE, empresas, infratores, CPF no nome)
// =====================================================================
/* global Padronizar */
let padronizacao = { ignorados: [] };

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
    ['documentos', 'CPF/CNPJ/telefone no nome', pend.documentos.length],
  ];
  p.innerHTML = cabecalho('Padronizar nomes' + ajuda('Nada muda sem a sua confirmação. Antes de cada aplicação é feita uma cópia de segurança, e a grafia antiga fica registrada no histórico de cada denúncia.'), '') + `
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
      ${exatos.length ? `<section class="cartao bloco"><h3>Iguais à lista oficial${ajuda(`Só muda acento, maiúscula ou o “/RS”. Ex.: ${exatos.slice(0, 3).map((x) => `“${x.texto}” → ${Padronizar.textoMunicipios(x.analise.municipios)}`).join(', ')}.`)} <small>${nExatos} denúncia(s)</small></h3><div class="corpo">
        <button class="btn primario" id="pz-exatos">Padronizar estas ${nExatos}</button></div></section>` : ''}
      ${revisar.length ? `<section class="cartao bloco"><h3>Para revisar${ajuda('Confira a sugestão. Use × para tirar um município errado e o campo ao lado para incluir outro. O que não for município (distrito, linha, comunidade) vai para “Localidade”.')} <small>${revisar.length} grafia(s)</small></h3><div class="corpo">
        <table class="tabela tabela-pz"><thead><tr><th>Como estava</th><th>Sugestão (lista oficial)</th><th>Localidade</th><th></th></tr></thead><tbody>
        ${revisar.map((x, i) => {
          const [rot, cls] = ROTULO_TIPO_MUN[x.analise ? x.analise.tipo : 'nao'];
          return `<tr data-i="${i}">
            <td><div class="original">${esc(x.texto.length > 140 ? x.texto.slice(0, 140) + '…' : x.texto)}</div><div class="fraco">${x.ds.length} denúncia(s) · <span class="marcador ${cls}">${rot}</span></div></td>
            <td><div class="mun-caixa pequena"><span class="chips-sug"></span><input class="add-mun" placeholder="incluir…" autocomplete="off"></div></td>
            <td><input class="entrada loc" value="${esc(x.analise ? x.analise.localidade : '')}" placeholder="—"></td>
            <td class="acoes-linha"><button class="btn pequeno primario aplicar">Aplicar</button><button class="btn pequeno ign" title="Deixar como está e não mostrar mais">Manter</button></td>
          </tr>`;
        }).join('')}</tbody></table></div></section>` : ''}
      ${pend.porLocal.length ? `<section class="cartao bloco"><h3>Sem município, mas com coordenadas${ajuda('Sugestão pela sede de município mais próxima das coordenadas. Confira: perto da divisa, a sede mais próxima pode ser de outro município.')} <small>${pend.porLocal.length}</small></h3><div class="corpo">
        <table class="tabela tabela-pz"><thead><tr><th>Denúncia</th><th>Coordenadas</th><th>Sugestão</th><th></th></tr></thead><tbody>
        ${pend.porLocal.map((x, i) => `<tr data-l="${i}"><td><b>${esc(x.d.protocolo)}</b><div class="fraco">${esc(nomeDe(x.d))}</div></td><td class="fraco">${esc(x.d.denunciado.coordenadas.slice(0, 60))}</td>
          <td><b>${esc(Padronizar.rotuloMunicipio(x.m))}</b><div class="fraco">sede a ${x.km.toFixed(0)} km</div></td>
          <td class="acoes-linha"><button class="btn pequeno primario aplicar-l">Aplicar</button><button class="btn pequeno ign-l">Ignorar</button></td></tr>`).join('')}
        </tbody></table><button class="btn" id="pz-local-todos" style="margin-top:10px">Aplicar todas as ${pend.porLocal.length} sugestões</button></div></section>` : ''}`;

    if ($('#pz-exatos')) $('#pz-exatos').onclick = (e) => ocupado(e.currentTarget, async () => {
      const lote = exatos.flatMap((x) => loteMunicipio(x.ds, x.analise.municipios, x.analise.localidade, x.texto));
      await aplicarLote(lote, `${lote.length} denúncia(s) com município padronizado.`);
      recarregar();
    });
    // linhas de revisão: cada uma com sua lista editável
    $$('tr[data-i]', corpo).forEach((tr) => {
      const x = revisar[+tr.dataset.i];
      const sel = (x.analise ? x.analise.municipios : []).map(({ ibge, nome, uf }) => ({ ibge, nome, uf }));
      const desenhar = () => {
        $('.chips-sug', tr).innerHTML = sel.map((m, j) => `<span class="chip-mun">${esc(Padronizar.rotuloMunicipio(m))}<button type="button" data-j="${j}">×</button></span>`).join('') || '<span class="fraco">nenhum</span>';
        $$('.chips-sug [data-j]', tr).forEach((b) => b.addEventListener('click', () => { sel.splice(+b.dataset.j, 1); desenhar(); }));
      };
      const add = $('.add-mun', tr);
      autocompletar(add, {
        fonte: fonteMunicipios, destacarPrimeiro: true, vazio: 'Nenhum município com esse nome',
        aoEscolher: (item) => {
          const m = municipioDoItem(item);
          if (!sel.some((s) => s.ibge === m.ibge)) sel.push(m);
          add.value = '';
          desenhar();
        },
      });
      $('.mun-caixa', tr).addEventListener('click', (e) => { if (e.target.classList.contains('mun-caixa')) add.focus(); });
      desenhar();
      $('.aplicar', tr).onclick = (e) => ocupado(e.currentTarget, async () => {
        if (!sel.length) return avisar('Escolha pelo menos um município da lista, ou clique em “Manter”.', true);
        await aplicarLote(loteMunicipio(x.ds, sel, $('.loc', tr).value.trim(), x.texto), `“${x.texto.slice(0, 40)}” padronizado em ${x.ds.length} denúncia(s).`);
        recarregar();
      });
      $('.ign', tr).onclick = (e) => ocupado(e.currentTarget, async () => { await ignorar('mun:' + x.texto); recarregar(); });
    });
    $$('tr[data-l]', corpo).forEach((tr) => {
      const x = pend.porLocal[+tr.dataset.l];
      $('.aplicar-l', tr).onclick = (e) => ocupado(e.currentTarget, async () => { await aplicarLote(loteMunicipio([x.d], [x.m], '', ''), 'Município definido pela localização.'); recarregar(); });
      $('.ign-l', tr).onclick = (e) => ocupado(e.currentTarget, async () => { await ignorar('loc:' + x.d.id); recarregar(); });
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
      ${grupos.length ? `<p class="explica">Desmarque uma grafia se ela for de outra ${tipo === 'empresa' ? 'empresa' : 'pessoa'}.${ajuda(`${tipo === 'infrator' ? 'Só a parte do nome é trocada. O que vem depois (ex.: “ - CPF …”, “(apelido)”) continua igual. ' : ''}Nomes de pessoas nunca são unificados automaticamente.`)}</p>` : ''}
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
      $('.unificar', el).onclick = (ev) => ocupado(ev.currentTarget, async () => {
        const r = $('.escolhe:checked', el);
        const escolhida = r?.dataset.j === 'outra' ? outra.value.trim() : g.variantes[+r?.dataset.j]?.valor;
        if (!escolhida) return avisar('Escolha a grafia correta.', true);
        const incluidas = g.variantes.filter((_, j) => $(`.inclui[data-j="${j}"]`, el).checked);
        if (incluidas.length < 2 && !(r?.dataset.j === 'outra' && incluidas.length)) return avisar('Marque pelo menos duas grafias para unificar.', true);
        const lote = loteGrupo(g, escolhida, incluidas);
        if (!lote.length) return avisar('Nada a mudar.', true);
        await aplicarLote(lote, `Unificado como “${escolhida}” em ${lote.length} denúncia(s).`);
        recarregar();
      });
      $('.naosao', el).onclick = (ev) => ocupado(ev.currentTarget, async () => { await ignorar(g.chave); recarregar(); });
    });
    return;
  }

  if (aba === 'documentos') {
    const docs = pend.documentos;
    corpo.innerHTML = !docs.length ? '<div class="cartao"><div class="vazio">Nenhum CPF, CNPJ ou telefone misturado no nome do infrator.</div></div>' : `
      <p class="explica">O número sai do nome e vai para o campo certo.${ajuda('Vai para CPF, CNPJ ou Contato. Se o campo já tiver outro número, os dois ficam, separados por “|”.')}</p>
      <section class="cartao"><table class="tabela tabela-pz"><thead><tr><th style="width:30px"><input type="checkbox" id="doc-todos" checked></th><th>Denúncia</th><th>Nome hoje</th><th>Como fica</th></tr></thead><tbody>
      ${docs.map((x, i) => `<tr><td><input type="checkbox" class="doc" data-i="${i}" checked></td><td><b>${esc(x.d.protocolo)}</b></td>
        <td class="fraco">${esc(x.d.denunciado.nome)}</td>
        <td><b>${esc(x.s.nome)}</b>${x.s.cpfs.length ? `<div class="fraco">CPF: ${esc(x.s.cpfs.join(' | '))}</div>` : ''}${x.s.cnpjs.length ? `<div class="fraco">CNPJ: ${esc(x.s.cnpjs.join(' | '))}</div>` : ''}${x.s.telefones.length ? `<div class="fraco">Contato: ${esc(x.s.telefones.join(' | '))}</div>` : ''}</td></tr>`).join('')}
      </tbody></table>
      <div class="rodape-tabela"><button class="btn primario" id="doc-aplicar">Aplicar nos marcados</button><button class="btn" id="doc-ignorar">Manter os desmarcados como estão</button></div></section>`;
    if (!docs.length) return;
    $('#doc-todos').onchange = (e) => $$('.doc', corpo).forEach((c) => { c.checked = e.target.checked; });
    const juntar = (atual, novos) => {
      const partes = String(atual || '').split('|').map((s) => s.trim()).filter(Boolean);
      for (const n of novos) if (!partes.some((p) => M.soDigitos(p) === M.soDigitos(n))) partes.push(n);
      return partes.join(' | ');
    };
    $('#doc-aplicar').onclick = (ev) => ocupado(ev.currentTarget, async () => {
      const lote = $$('.doc:checked', corpo).map((c) => {
        const { d, s } = docs[+c.dataset.i];
        const campos = { 'denunciado.nome': s.nome };
        if (s.cpfs.length) campos['denunciado.cpf'] = juntar(d.denunciado.cpf, s.cpfs);
        if (s.cnpjs.length) campos['denunciado.cnpj'] = juntar(d.denunciado.cnpj, s.cnpjs);
        if (s.telefones.length) campos['denunciado.contato'] = juntar(d.denunciado.contato, s.telefones);
        return { id: d.id, campos, texto: `CPF/CNPJ/telefone retirado do nome: “${d.denunciado.nome}” → “${s.nome}”` };
      });
      if (!lote.length) return avisar('Nenhuma linha marcada.', true);
      await aplicarLote(lote);
      recarregar();
    });
    $('#doc-ignorar').onclick = async () => {
      for (const c of $$('.doc:not(:checked)', corpo)) await ignorar('doc:' + docs[+c.dataset.i].d.id);
      recarregar();
    };
  }
}

iniciar().catch((e) => avisar(e.message, true));
