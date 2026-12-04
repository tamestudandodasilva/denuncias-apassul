// Listas de escolha (<select>) com o mesmo visual das sugestões de empresa/município.
// O <select> nativo continua na tela e guardando o valor; só a lista que abre é nossa.
// Funciona para qualquer <select> criado depois (escuta no documento todo).
//   - mais de BUSCA_A_PARTIR itens: aparece um campo para filtrar digitando
//   - <option data-cor="#hex">: mostra uma bolinha com a cor (usado em Situação)
'use strict';

(function () {
  const BUSCA_A_PARTIR = 10;
  const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const destacar = (t, termo) => (window.destacarTermo ? window.destacarTermo(t, termo) : esc(t));

  let caixa = null;
  let atual = null; // { sel, opcoes, visiveis, ativo, busca }

  const serve = (sel) => sel && sel.tagName === 'SELECT' && !sel.multiple && !sel.disabled && !(sel.size > 1) && !sel.hasAttribute('data-nativo');

  function garantirCaixa() {
    if (caixa) return caixa;
    caixa = document.createElement('div');
    caixa.className = 'ac-lista lista-sel';
    caixa.setAttribute('role', 'listbox');
    caixa.hidden = true;
    caixa.addEventListener('mousedown', (e) => {
      if (e.target.closest('.lista-busca')) return; // deixa clicar no campo de busca
      e.preventDefault();
      const el = e.target.closest('[data-i]');
      if (el && atual) escolher(+el.dataset.i);
    });
    caixa.addEventListener('mousemove', (e) => {
      const el = e.target.closest('[data-i]');
      if (el && atual && atual.ativo !== +el.dataset.i) { atual.ativo = +el.dataset.i; marcar(false); }
    });
    caixa.addEventListener('input', (e) => { if (e.target.matches('.lista-busca input')) filtrar(e.target.value); });
    caixa.addEventListener('keydown', teclas);
    document.body.appendChild(caixa);
    window.addEventListener('resize', fechar);
    window.addEventListener('blur', fechar);
    document.addEventListener('scroll', (e) => { if (atual && !caixa.contains(e.target)) posicionar(); }, true);
    document.addEventListener('mousedown', (e) => { if (atual && !caixa.contains(e.target) && e.target !== atual.sel) fechar(); }, true);
    return caixa;
  }

  function posicionar() {
    if (!atual) return;
    if (!atual.sel.isConnected) { fechar(); return; }
    const r = atual.sel.getBoundingClientRect();
    const embaixo = window.innerHeight - r.bottom;
    caixa.style.left = Math.min(r.left, window.innerWidth - Math.max(r.width, 200) - 8) + 'px';
    caixa.style.minWidth = Math.max(r.width, 200) + 'px';
    caixa.style.width = '';
    if (embaixo < 200 && r.top > embaixo) {
      caixa.style.top = '';
      caixa.style.bottom = (window.innerHeight - r.top + 4) + 'px';
      caixa.style.maxHeight = Math.min(340, r.top - 12) + 'px';
      caixa.style.transformOrigin = 'bottom';
    } else {
      caixa.style.bottom = '';
      caixa.style.top = (r.bottom + 4) + 'px';
      caixa.style.maxHeight = Math.min(340, embaixo - 12) + 'px';
      caixa.style.transformOrigin = 'top';
    }
  }

  function itemHTML(o, i, termo) {
    const cor = o.cor ? `<span class="lista-cor" style="background:${esc(o.cor)}"></span>` : '';
    const cls = ['ac-item', o.valor === '' ? 'lista-vazio' : '', o.escolhido ? 'escolhido' : ''].join(' ');
    return `<div class="${cls}" data-i="${i}" role="option">${cor}<span class="ac-rotulo">${destacar(o.rotulo, termo)}</span>${o.escolhido ? '<span class="lista-check" aria-hidden="true"></span>' : ''}</div>`;
  }

  function desenhar(termo = '') {
    const lista = caixa.querySelector('.lista-itens');
    lista.innerHTML = atual.visiveis.length
      ? atual.visiveis.map((o, i) => itemHTML(o, i, termo)).join('')
      : '<div class="ac-vazio">Nada encontrado</div>';
    marcar();
  }

  function filtrar(texto) {
    const termo = norm(texto.trim());
    atual.visiveis = termo ? atual.opcoes.filter((o) => o.valor !== '' && o.norm.includes(termo)) : atual.opcoes.slice();
    atual.ativo = atual.visiveis.length ? 0 : -1;
    desenhar(termo);
  }

  function marcar(rolar = true) {
    caixa.querySelectorAll('[data-i]').forEach((el) => {
      const sim = +el.dataset.i === atual.ativo;
      el.classList.toggle('ativo', sim);
      el.setAttribute('aria-selected', sim ? 'true' : 'false');
      if (sim && rolar) el.scrollIntoView({ block: 'nearest' });
    });
  }

  function abrir(sel) {
    garantirCaixa();
    const opcoes = [...sel.options].filter((o) => !o.disabled && !o.hidden).map((o) => ({
      valor: o.value, rotulo: o.textContent.trim() || '—', norm: norm(o.textContent), cor: o.dataset.cor || '', escolhido: o.selected, el: o,
    }));
    const busca = opcoes.length > BUSCA_A_PARTIR;
    atual = { sel, opcoes, visiveis: opcoes.slice(), ativo: Math.max(0, opcoes.findIndex((o) => o.escolhido)), busca };
    caixa.innerHTML = (busca ? '<div class="lista-busca"><input type="text" placeholder="Digite para procurar…" autocomplete="off" spellcheck="false"></div>' : '') + '<div class="lista-itens"></div>';
    caixa.hidden = false;
    caixa.classList.toggle('com-busca', busca);
    sel.classList.add('lista-aberta');
    sel.setAttribute('aria-expanded', 'true');
    posicionar();
    desenhar();
    if (busca) caixa.querySelector('.lista-busca input').focus({ preventScroll: true });
  }

  function fechar(devolverFoco) {
    if (!caixa || !atual) return;
    const sel = atual.sel;
    caixa.hidden = true;
    sel.classList.remove('lista-aberta');
    sel.setAttribute('aria-expanded', 'false');
    atual = null;
    if (devolverFoco === true && sel.isConnected) sel.focus({ preventScroll: true });
  }

  function escolher(i) {
    if (!atual || !atual.visiveis[i]) return;
    const { sel } = atual;
    const o = atual.visiveis[i];
    fechar(true);
    if (sel.value === o.valor && o.el.selected) return;
    o.el.selected = true;
    sel.dispatchEvent(new Event('input', { bubbles: true }));
    sel.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function teclas(e) {
    if (!atual) return;
    const n = atual.visiveis.length;
    if (e.key === 'ArrowDown') { e.preventDefault(); if (n) { atual.ativo = (atual.ativo + 1) % n; marcar(); } }
    else if (e.key === 'ArrowUp') { e.preventDefault(); if (n) { atual.ativo = atual.ativo <= 0 ? n - 1 : atual.ativo - 1; marcar(); } }
    else if (e.key === 'Home' && !atual.busca) { e.preventDefault(); atual.ativo = 0; marcar(); }
    else if (e.key === 'End' && !atual.busca) { e.preventDefault(); atual.ativo = n - 1; marcar(); }
    else if (e.key === 'Enter' || (e.key === ' ' && !atual.busca)) { e.preventDefault(); e.stopImmediatePropagation(); if (atual.ativo >= 0) escolher(atual.ativo); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); fechar(true); }
    else if (e.key === 'Tab') { fechar(); }
    else if (!atual.busca && e.key.length === 1 && !e.ctrlKey && !e.altKey) {
      // sem campo de busca: a letra pula para o primeiro item que começa com ela
      const l = norm(e.key);
      const ini = atual.ativo + 1;
      for (let k = 0; k < n; k++) {
        const j = (ini + k) % n;
        if (atual.visiveis[j].norm.startsWith(l)) { atual.ativo = j; marcar(); break; }
      }
    }
  }

  // Abre com o clique (impede a lista nativa do Windows)
  document.addEventListener('mousedown', (e) => {
    const sel = e.target.closest && e.target.closest('select');
    if (!serve(sel) || e.button !== 0) return;
    e.preventDefault();
    if (atual && atual.sel === sel) { fechar(true); return; }
    fechar();
    sel.focus({ preventScroll: true });
    abrir(sel);
  }, true);

  // Teclado no select fechado: Enter, Espaço, Alt+↓ ou F4 abrem a nossa lista
  document.addEventListener('keydown', (e) => {
    const sel = e.target;
    if (!serve(sel)) return;
    if (atual && atual.sel === sel) { teclas(e); return; }
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'F4' || (e.altKey && (e.key === 'ArrowDown' || e.key === 'ArrowUp'))) {
      e.preventDefault();
      e.stopImmediatePropagation();
      abrir(sel);
    }
  }, true);

  window.Listas = { fechar };
})();
