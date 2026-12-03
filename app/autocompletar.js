// Sugestões ao digitar (substitui as listas nativas <datalist>, que no Windows ficam
// pequenas, sem acento-insensível e sem destaque).
//
//   autocompletar(input, {
//     fonte: (termo) => [{ valor, rotulo?, sub? }],   // termo já sem acento e minúsculo
//     aoEscolher: (item) => {},                        // padrão: põe o valor no campo
//     destacarPrimeiro: false,                          // Enter escolhe a 1ª sugestão sem precisar da seta
//     vazio: 'Nada encontrado',                         // mensagem quando não há resultado (opcional)
//   })
//   fonteDeValores(lista)  -> fonte pronta para uma lista de textos (conta repetições)
'use strict';

(function (raiz) {
  const tirarAcento = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '');
  const normAC = (s) => tirarAcento(s).toLowerCase();
  const escAC = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // Destaca o trecho procurado, ignorando acentos
  function destacar(texto, termo) {
    texto = String(texto ?? '');
    if (!termo) return escAC(texto);
    let n = '';
    const mapa = [];
    for (let i = 0; i < texto.length; i++) {
      const c = normAC(texto[i]);
      for (let k = 0; k < c.length; k++) mapa.push(i);
      n += c;
    }
    const p = n.indexOf(termo);
    if (p < 0) return escAC(texto);
    const ini = mapa[p];
    const fim = (mapa[p + termo.length - 1] ?? texto.length - 1) + 1;
    return escAC(texto.slice(0, ini)) + '<mark>' + escAC(texto.slice(ini, fim)) + '</mark>' + escAC(texto.slice(fim));
  }

  // Ordena: começa com o termo > alguma palavra começa com o termo > contém
  function pontuar(textoNorm, termo) {
    if (!termo) return 1;
    if (textoNorm.startsWith(termo)) return 3;
    if (textoNorm.includes(' ' + termo)) return 2;
    if (textoNorm.includes(termo)) return 1;
    return 0;
  }

  function fonteDeValores(valores, { max = 12, mostrarContagem = true } = {}) {
    const cont = new Map();
    for (const v of valores) {
      const t = String(v ?? '').trim();
      if (!t) continue;
      const k = normAC(t);
      const atual = cont.get(k);
      if (atual) atual.n++;
      else cont.set(k, { valor: t, n: 1, norm: k });
    }
    const itens = [...cont.values()];
    return (termo) => itens
      .map((x) => ({ x, p: pontuar(x.norm, termo) }))
      .filter((r) => r.p > 0 && r.x.norm !== termo)
      .sort((a, b) => b.p - a.p || b.x.n - a.x.n || a.x.valor.localeCompare(b.x.valor, 'pt-BR'))
      .slice(0, max)
      .map(({ x }) => ({ valor: x.valor, sub: mostrarContagem && x.n > 1 ? `${x.n}×` : '' }));
  }

  // Uma única caixa de sugestões para a janela toda
  let caixa = null;
  let atual = null; // { input, opcoes, itens, ativo }

  function garantirCaixa() {
    if (caixa) return caixa;
    caixa = document.createElement('div');
    caixa.className = 'ac-lista';
    caixa.setAttribute('role', 'listbox');
    caixa.hidden = true;
    // mousedown (e não click) para escolher antes do campo perder o foco
    caixa.addEventListener('mousedown', (e) => {
      e.preventDefault();
      const el = e.target.closest('[data-i]');
      if (el && atual) escolher(+el.dataset.i);
    });
    caixa.addEventListener('mousemove', (e) => {
      const el = e.target.closest('[data-i]');
      if (el && atual && atual.ativo !== +el.dataset.i) { atual.ativo = +el.dataset.i; marcarAtivo(false); }
    });
    document.body.appendChild(caixa);
    window.addEventListener('resize', fechar);
    document.addEventListener('scroll', (e) => { if (atual && !caixa.contains(e.target)) posicionar(); }, true);
    return caixa;
  }

  function posicionar() {
    if (!atual) return;
    if (!atual.input.isConnected) { fechar(); return; }
    const r = atual.input.getBoundingClientRect();
    const alturaMax = 300;
    const embaixo = window.innerHeight - r.bottom;
    caixa.style.left = r.left + 'px';
    caixa.style.width = Math.max(r.width, 240) + 'px';
    if (embaixo < 180 && r.top > embaixo) {
      caixa.style.top = '';
      caixa.style.bottom = (window.innerHeight - r.top + 4) + 'px';
      caixa.style.maxHeight = Math.min(alturaMax, r.top - 12) + 'px';
    } else {
      caixa.style.bottom = '';
      caixa.style.top = (r.bottom + 4) + 'px';
      caixa.style.maxHeight = Math.min(alturaMax, embaixo - 12) + 'px';
    }
  }

  function marcarAtivo(rolar = true) {
    [...caixa.querySelectorAll('[data-i]')].forEach((el) => {
      const sim = +el.dataset.i === atual.ativo;
      el.classList.toggle('ativo', sim);
      el.setAttribute('aria-selected', sim ? 'true' : 'false');
      if (sim && rolar) el.scrollIntoView({ block: 'nearest' });
    });
  }

  function abrir(input, opcoes) {
    garantirCaixa();
    const termo = normAC(input.value.trim());
    const itens = opcoes.fonte(termo, input.value) || [];
    if (!itens.length && !(termo && opcoes.vazio)) { fechar(); return; }
    atual = { input, opcoes, itens, ativo: opcoes.destacarPrimeiro && itens.length ? 0 : -1 };
    caixa.innerHTML = itens.length
      ? itens.map((it, i) => `<div class="ac-item" data-i="${i}" role="option"><span class="ac-rotulo">${destacar(it.rotulo ?? it.valor, termo)}</span>${it.sub ? `<span class="ac-sub">${escAC(it.sub)}</span>` : ''}</div>`).join('')
      : `<div class="ac-vazio">${escAC(opcoes.vazio)}</div>`;
    caixa.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    posicionar();
    marcarAtivo();
  }

  function fechar() {
    if (!caixa) return;
    caixa.hidden = true;
    if (atual) atual.input.setAttribute('aria-expanded', 'false');
    atual = null;
  }

  function escolher(i) {
    if (!atual || !atual.itens[i]) return;
    const { input, opcoes, itens } = atual;
    const item = itens[i];
    fechar();
    if (opcoes.aoEscolher) opcoes.aoEscolher(item, input);
    else {
      input.value = item.valor;
      input._acIgnorar = true;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  function autocompletar(input, opcoes) {
    input.setAttribute('autocomplete', 'off');
    input.setAttribute('aria-autocomplete', 'list');
    input.removeAttribute('list');
    input.classList.add('com-sugestoes');
    let espera;
    input.addEventListener('input', (e) => {
      if (input._acIgnorar) { input._acIgnorar = false; return; } // valor acabou de ser escolhido
      clearTimeout(espera);
      espera = setTimeout(() => { if (document.activeElement === input) abrir(input, opcoes); }, 60);
    });
    input.addEventListener('focus', () => abrir(input, opcoes));
    input.addEventListener('click', () => { if (!atual || atual.input !== input) abrir(input, opcoes); });
    input.addEventListener('blur', () => { clearTimeout(espera); if (atual && atual.input === input) fechar(); });
    input.addEventListener('keydown', (e) => {
      const aberto = atual && atual.input === input;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (!aberto) { abrir(input, opcoes); return; }
        if (atual.itens.length) { atual.ativo = (atual.ativo + 1) % atual.itens.length; marcarAtivo(); }
      } else if (e.key === 'ArrowUp') {
        if (!aberto || !atual.itens.length) return;
        e.preventDefault();
        atual.ativo = atual.ativo <= 0 ? atual.itens.length - 1 : atual.ativo - 1;
        marcarAtivo();
      } else if (e.key === 'Enter') {
        if (aberto && atual.ativo >= 0) { e.preventDefault(); e.stopPropagation(); escolher(atual.ativo); }
      } else if (e.key === 'Escape') {
        if (aberto) { e.preventDefault(); e.stopPropagation(); fechar(); }
      } else if (e.key === 'Tab') {
        if (aberto) fechar();
      }
    });
    return { abrir: () => abrir(input, opcoes), fechar };
  }

  raiz.autocompletar = autocompletar;
  raiz.fonteDeValores = fonteDeValores;
  raiz.destacarTermo = destacar;
})(typeof window !== 'undefined' ? window : globalThis);
