// "Vida" da tela: sons sutis, efeito de onda no clique, números que contam,
// abertura animada e entrada das telas em cascata. Sem dependências.
'use strict';
(function (raiz) {
  const calmo = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- sons (sintetizados, sem arquivos) ----------
  const CHAVE_SOM = 'sons';
  let ctx = null;
  const somLigado = () => localStorage.getItem(CHAVE_SOM) !== 'nao';
  function nota(freq, inicio, dur, vol = 0.05, tipo = 'sine') {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = tipo;
    o.frequency.value = freq;
    const t = ctx.currentTime + inicio;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
  const SONS = {
    // duas notas curtas e suaves: "salvo"
    salvo: () => { nota(784, 0, 0.18, 0.045); nota(1175, 0.07, 0.26, 0.04); },
    // arpejo ascendente: "denúncia protocolada"
    protocolada: () => { nota(523, 0, 0.22, 0.05); nota(659, 0.09, 0.24, 0.05); nota(784, 0.18, 0.26, 0.05); nota(1047, 0.28, 0.5, 0.045); },
    // nota grave e curta: erro
    erro: () => { nota(220, 0, 0.16, 0.05, 'triangle'); nota(196, 0.1, 0.22, 0.045, 'triangle'); },
  };
  function som(nome) {
    if (!somLigado() || !SONS[nome]) return;
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') ctx.resume();
      SONS[nome]();
    } catch (_) { /* sem áudio: segue em silêncio */ }
  }

  // ---------- onda no clique (botões e itens clicáveis) ----------
  const ALVO_ONDA = '.btn, .nav button, .lateral .rodape button, .aba';
  document.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || calmo()) return;
    const b = e.target.closest?.(ALVO_ONDA);
    if (!b || b.disabled) return;
    const r = b.getBoundingClientRect();
    const tam = Math.max(r.width, r.height) * 2;
    const o = document.createElement('span');
    o.className = 'onda';
    o.style.cssText = `width:${tam}px;height:${tam}px;left:${e.clientX - r.left - tam / 2}px;top:${e.clientY - r.top - tam / 2}px`;
    b.appendChild(o);
    o.addEventListener('animationend', () => o.remove());
  }, { passive: true });

  // ---------- números que contam até o valor ----------
  function contar(raizEl) {
    raizEl.querySelectorAll('[data-contar]').forEach((el) => {
      const alvo = Number(el.dataset.contar);
      if (!isFinite(alvo) || calmo() || alvo === 0) { el.textContent = alvo.toLocaleString('pt-BR'); return; }
      const dur = Math.min(900, 450 + alvo * 4);
      const ini = performance.now();
      const passo = (agora) => {
        const t = Math.min(1, (agora - ini) / dur);
        const v = Math.round(alvo * (1 - Math.pow(1 - t, 3)));
        el.textContent = v.toLocaleString('pt-BR');
        if (t < 1) requestAnimationFrame(passo);
      };
      el.textContent = '0';
      requestAnimationFrame(passo);
    });
  }

  // ---------- entrada da tela: conteúdo sobe em cascata ----------
  const CASCATA = '.indicadores > *, .painel-grade > *, .ficha-col > *, .lateral-ficha > *, .grupos-pz > *, .conteudo > .cartao, .conteudo > .filtros, .conteudo > .pilulas, .conteudo > .abas, .conteudo > .bloco';
  function entrarTela(p) {
    p.classList.remove('tela-entra');
    void p.offsetWidth;
    p.classList.add('tela-entra');
    p.querySelectorAll(CASCATA).forEach((el, i) => { el.style.setProperty('--i', Math.min(i, 12)); el.classList.add('em-cascata'); });
    contar(p);
  }

  // ---------- abertura (só ao abrir o programa) ----------
  function abertura() {
    const el = document.getElementById('abertura');
    if (!el) return Promise.resolve();
    if (calmo()) { el.remove(); return Promise.resolve(); }
    return new Promise((resolve) => {
      setTimeout(() => {
        el.classList.add('saindo');
        resolve();
        setTimeout(() => el.remove(), 600);
      }, 1500);
    });
  }

  raiz.Vida = { som, somLigado, ligarSom: (v) => localStorage.setItem(CHAVE_SOM, v ? 'sim' : 'nao'), contar, entrarTela, abertura, calmo };
})(window);
