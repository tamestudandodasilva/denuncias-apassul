'use strict';
// =====================================================================
//  ANEXOS — grade de miniaturas e visualizador (ações e denúncias)
// =====================================================================
// As miniaturas são feitas aqui na tela, uma vez para cada anexo, e ficam
// guardadas cifradas junto com o arquivo (canal 'salvarMiniatura').

const Anexos = (() => {
  const LIMITE = 50 * 1024 * 1024;
  const GRUPOS = {
    imagem: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'avif', 'jfif'],
    heic: ['heic', 'heif'],
    video: ['mp4', 'mov', 'webm', 'mkv', '3gp', 'avi', 'm4v', 'wmv'],
    audio: ['mp3', 'ogg', 'opus', 'm4a', 'aac', 'wav', 'amr', 'wma'],
    pdf: ['pdf'],
    texto: ['txt', 'csv', 'log', 'md', 'json', 'xml', 'html', 'htm'],
    office: ['docx', 'odt', 'xlsx', 'ods', 'pptx'],
    zip: ['zip'],
  };
  const grupo = (ext) => (ext === 'link' ? 'link' : Object.keys(GRUPOS).find((g) => GRUPOS[g].includes(ext)) || 'outro');
  // Sites conhecidos: nome e cor do cartão quando a página não tem imagem de prévia
  const SITES = [
    [/(^|\.)(mail\.google\.com|outlook\.(live|office|office365)\.com|mail\.yahoo\.com|webmail\.)/, 'E-mail', '#2a63c6'],
    [/(^|\.)instagram\.com$/, 'Instagram', '#c13584'],
    [/(^|\.)(facebook\.com|fb\.com|fb\.watch)$/, 'Facebook', '#1877f2'],
    [/(^|\.)(youtube\.com|youtu\.be)$/, 'YouTube', '#d62b2b'],
    [/(^|\.)(whatsapp\.com|wa\.me)$/, 'WhatsApp', '#1e8f52'],
    [/(^|\.)(tiktok\.com)$/, 'TikTok', '#222'],
    [/(^|\.)(mercadolivre\.com\.br|olx\.com\.br)$/, 'Anúncio', '#c98a00'],
    [/(^|\.)(drive|docs)\.google\.com$/, 'Google Drive', '#188038'],
    [/\.gov\.br$/, 'Gov.br', '#1351b4'],
  ];
  const tipoSite = (site) => { const s = SITES.find(([re]) => re.test(site || '')); return s ? { nome: s[1], cor: s[2] } : { nome: 'Link', cor: '#4a5d72' }; };
  function cartaoLink(x) {
    const t = tipoSite(x.site);
    const c = tela(W, 360); const ctx = c.getContext('2d');
    ctx.fillStyle = t.cor; ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = 'rgba(255,255,255,.16)'; retangulo(ctx, 30, 30, 64, 64, 14); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(52, 72); ctx.lineTo(72, 52); ctx.stroke();
    ctx.beginPath(); ctx.arc(50, 64, 10, Math.PI * .75, Math.PI * 1.75); ctx.stroke();
    ctx.beginPath(); ctx.arc(74, 60, 10, Math.PI * 1.75, Math.PI * .75); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = `bold 38px ${FONTE}`; ctx.fillText(t.nome === 'Link' ? (x.site || 'Link') : t.nome, 30, 156);
    ctx.font = `24px ${FONTE}`; ctx.fillStyle = 'rgba(255,255,255,.94)';
    quebrar(ctx, x.descricao || x.titulo || x.url, W - 60, 4).forEach((l, i) => ctx.fillText(l, 30, 204 + i * 32));
    return jpeg(c);
  }
  const COR_EXT = (ext) => {
    if (['pdf'].includes(ext)) return '#c8372d';
    if (['doc', 'docx', 'odt', 'rtf'].includes(ext)) return '#2a63c6';
    if (['xls', 'xlsx', 'ods', 'csv'].includes(ext)) return '#1e8049';
    if (['ppt', 'pptx', 'odp'].includes(ext)) return '#cf5d22';
    if (['zip', 'rar', '7z'].includes(ext)) return '#6d52b8';
    if (GRUPOS.audio.includes(ext)) return '#b8386f';
    if (GRUPOS.video.includes(ext)) return '#2d3540';
    if (GRUPOS.heic.includes(ext)) return '#11807e';
    return '#56677c';
  };
  const NOME_GRUPO = { imagem: 'Foto', heic: 'Foto', video: 'Vídeo', audio: 'Áudio', pdf: 'PDF', texto: 'Texto', office: 'Documento', zip: 'ZIP', outro: 'Arquivo' };

  const W = 480; // lado maior da miniatura
  const tamanho = (b) => (b < 1024 ? b + ' B' : b < 1048576 ? Math.round(b / 1024) + ' KB' : (b / 1048576).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' MB');
  const duracao = (s) => (Number.isFinite(s) && s > 0 ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '');
  const tela = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
  const jpeg = (c) => c.toDataURL('image/jpeg', 0.8);
  const blobDe = (bytes, tipo) => new Blob([bytes], tipo ? { type: tipo } : {});
  const MIME = { mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/mp4', webm: 'video/webm', mkv: 'video/webm', '3gp': 'video/3gpp', mp3: 'audio/mpeg', ogg: 'audio/ogg', opus: 'audio/ogg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav' };

  // ---------- leitura dos textos ----------
  function decodificar(bytes) {
    const u = new Uint8Array(bytes);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(u); } catch { return new TextDecoder('windows-1252').decode(u); }
  }
  // Conversa exportada do WhatsApp: "12/03/2025 14:05 - Nome: texto" ou "[12/03/2025, 14:05:10] Nome: texto"
  const LINHA_CONVERSA = /^‎?\[?(\d{1,2}\/\d{1,2}\/\d{2,4}),?\s+(\d{1,2}:\d{2})(?::\d{2})?\]?\s*(?:-\s*)?([^:]{1,60}?):\s?(.*)$/;
  function lerConversa(texto) {
    const msgs = [];
    for (const linha of texto.split(/\r?\n/)) {
      const m = linha.match(LINHA_CONVERSA);
      if (m) msgs.push({ data: m[1], hora: m[2], quem: m[3].trim(), texto: m[4].replace(/‎/g, '') });
      else if (msgs.length && linha.trim()) msgs[msgs.length - 1].texto += '\n' + linha;
    }
    return msgs.length >= 2 ? msgs : null;
  }

  // ---------- desenho das miniaturas ----------
  function quebrar(ctx, texto, largura, maxLinhas) {
    const linhas = [];
    for (const par of String(texto).split('\n')) {
      let atual = '';
      for (const palavra of par.split(/\s+/)) {
        const t = atual ? atual + ' ' + palavra : palavra;
        if (ctx.measureText(t).width > largura && atual) { linhas.push(atual); atual = palavra; } else atual = t;
        if (linhas.length >= maxLinhas) return linhas;
      }
      linhas.push(atual);
      if (linhas.length >= maxLinhas) return linhas;
    }
    return linhas;
  }
  function retangulo(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  const FONTE = '"Segoe UI", system-ui, sans-serif';

  // Folha de papel com as primeiras linhas do texto
  function papel(texto, ext) {
    const c = tela(W, 360); const ctx = c.getContext('2d');
    ctx.fillStyle = '#eef1f5'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#fff'; ctx.shadowColor = 'rgba(0,0,0,.12)'; ctx.shadowBlur = 8;
    ctx.fillRect(34, 22, W - 68, 360); ctx.shadowBlur = 0;
    ctx.fillStyle = COR_EXT(ext); ctx.fillRect(34, 22, W - 68, 8);
    ctx.fillStyle = '#2a3340'; ctx.font = `15px ${FONTE}`;
    const linhas = quebrar(ctx, texto.replace(/\t/g, '   ').trim() || '(sem texto)', W - 116, 14);
    linhas.forEach((l, i) => { ctx.fillText(l, 58, 62 + i * 21); });
    return jpeg(c);
  }

  // Balões de conversa
  function conversa(msgs) {
    const c = tela(W, 360); const ctx = c.getContext('2d');
    ctx.fillStyle = '#ece5dd'; ctx.fillRect(0, 0, c.width, c.height);
    const autores = [...new Set(msgs.map((m) => m.quem))];
    let y = 14;
    for (const m of msgs) {
      if (y > c.height - 30) break;
      const direita = autores.indexOf(m.quem) % 2 === 1;
      ctx.font = `14px ${FONTE}`;
      const linhas = quebrar(ctx, m.texto || '…', W * 0.62, 3);
      const larg = Math.min(W * 0.72, Math.max(ctx.measureText(m.quem).width + 10, ...linhas.map((l) => ctx.measureText(l).width)) + 24);
      const alt = 26 + linhas.length * 18;
      const x = direita ? W - larg - 14 : 14;
      ctx.fillStyle = direita ? '#dcf8c6' : '#fff';
      ctx.shadowColor = 'rgba(0,0,0,.08)'; ctx.shadowBlur = 2;
      retangulo(ctx, x, y, larg, alt, 9); ctx.fill(); ctx.shadowBlur = 0;
      ctx.fillStyle = direita ? '#1e7a4a' : '#2a63c6'; ctx.font = `bold 12px ${FONTE}`;
      ctx.fillText(m.quem.slice(0, 40), x + 12, y + 17);
      ctx.fillStyle = '#222'; ctx.font = `14px ${FONTE}`;
      linhas.forEach((l, i) => ctx.fillText(l, x + 12, y + 36 + i * 18));
      y += alt + 8;
    }
    return jpeg(c);
  }

  // Quadro colorido com a extensão (para o que não dá para mostrar)
  function quadro(ext, sub) {
    const c = tela(W, 360); const ctx = c.getContext('2d');
    const cor = COR_EXT(ext);
    ctx.fillStyle = cor; ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = 'rgba(255,255,255,.14)'; retangulo(ctx, W / 2 - 62, 84, 124, 150, 14); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
    ctx.font = `bold ${ext.length > 4 ? 30 : 40}px ${FONTE}`; ctx.fillText((ext || '?').toUpperCase(), W / 2, 174);
    if (sub) { ctx.font = `16px ${FONTE}`; ctx.fillText(sub, W / 2, 290); }
    return jpeg(c);
  }

  function reduzir(fonte, w, h) {
    const k = Math.min(1, W / Math.max(w, h));
    const c = tela(w * k, h * k);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(fonte, 0, 0, c.width, c.height);
    return jpeg(c);
  }

  function quadroDoVideo(url) {
    return new Promise((ok, falha) => {
      const v = document.createElement('video');
      v.muted = true; v.preload = 'auto'; v.playsInline = true;
      const fim = setTimeout(() => { v.src = ''; falha(new Error('tempo')); }, 12000);
      v.addEventListener('loadedmetadata', () => { v.currentTime = Math.min(1, (v.duration || 0) * 0.1); });
      v.addEventListener('seeked', () => {
        clearTimeout(fim);
        if (!v.videoWidth) { falha(new Error('sem imagem')); return; }
        ok({ img: reduzir(v, v.videoWidth, v.videoHeight), dur: v.duration });
        v.src = '';
      }, { once: true });
      v.addEventListener('error', () => { clearTimeout(fim); falha(new Error('formato')); });
      v.src = url;
    });
  }
  function duracaoDoAudio(url) {
    return new Promise((ok) => {
      const a = document.createElement('audio');
      const fim = setTimeout(() => ok(0), 8000);
      a.preload = 'metadata';
      a.addEventListener('loadedmetadata', () => { clearTimeout(fim); ok(a.duration); });
      a.addEventListener('error', () => { clearTimeout(fim); ok(0); });
      a.src = url;
    });
  }

  // pdf.js (Mozilla), carregado só quando aparece o primeiro PDF
  let pdfjsCarregando = null;
  function pdfjs() {
    pdfjsCarregando ||= import('./vendor/pdfjs/pdf.min.mjs').then((m) => {
      m.GlobalWorkerOptions.workerSrc = new URL('vendor/pdfjs/pdf.worker.min.mjs', location.href).href;
      return m;
    });
    return pdfjsCarregando;
  }
  async function abrirPdf(bytes) {
    const m = await pdfjs();
    return m.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false, standardFontDataUrl: new URL('vendor/pdfjs/standard_fonts/', location.href).href }).promise;
  }
  async function desenharPagina(doc, n, largura) {
    const pag = await doc.getPage(n);
    const v1 = pag.getViewport({ scale: 1 });
    const vp = pag.getViewport({ scale: largura / v1.width });
    const c = tela(vp.width, vp.height);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    await pag.render({ canvasContext: ctx, canvas: c, viewport: vp }).promise;
    return c;
  }

  // Planilha (xlsx ou csv) desenhada como grade
  function lerCsv(texto) {
    const primeira = texto.split(/\r?\n/, 1)[0] || '';
    const sep = [';', '\t', ','].map((c) => [c, primeira.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
    const linhas = [];
    let campo = '', linha = [], aspas = false;
    for (let i = 0; i < texto.length && linhas.length < 300; i++) {
      const c = texto[i];
      if (aspas) {
        if (c === '"' && texto[i + 1] === '"') { campo += '"'; i++; } else if (c === '"') aspas = false; else campo += c;
      } else if (c === '"') aspas = true;
      else if (c === sep) { linha.push(campo); campo = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && texto[i + 1] === '\n') i++;
        linha.push(campo); campo = '';
        if (linha.some((x) => x !== '')) linhas.push(linha.slice(0, 20));
        linha = [];
      } else campo += c;
    }
    if (campo || linha.length) { linha.push(campo); linhas.push(linha.slice(0, 20)); }
    return linhas;
  }
  function grade(linhas, ext) {
    const c = tela(W, 360); const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    const nCol = Math.max(1, Math.min(5, Math.max(0, ...linhas.slice(0, 14).map((l) => l.length))));
    const larg = (W - 30) / nCol, alt = 24;
    const cor = COR_EXT(ext);
    ctx.font = `12px ${FONTE}`;
    linhas.slice(0, 14).forEach((l, y) => {
      if (y === 0) { ctx.fillStyle = cor + '22'; ctx.fillRect(30, 0, W - 30, alt); }
      ctx.fillStyle = '#8a96a3'; ctx.textAlign = 'center'; ctx.fillText(String(y + 1), 15, y * alt + 16);
      ctx.textAlign = 'left';
      for (let x = 0; x < nCol; x++) {
        const t = String(l[x] ?? '');
        ctx.save(); ctx.beginPath(); ctx.rect(30 + x * larg, y * alt, larg - 4, alt); ctx.clip();
        ctx.fillStyle = y === 0 ? '#1d2722' : '#333'; ctx.font = `${y === 0 ? 'bold ' : ''}12px ${FONTE}`;
        ctx.fillText(t, 30 + x * larg + 5, y * alt + 16); ctx.restore();
      }
    });
    ctx.strokeStyle = '#d5dbe1'; ctx.lineWidth = 1;
    for (let y = 0; y <= 15; y++) { ctx.beginPath(); ctx.moveTo(0, y * alt + .5); ctx.lineTo(W, y * alt + .5); ctx.stroke(); }
    for (let x = 0; x <= nCol; x++) { ctx.beginPath(); ctx.moveTo(30 + x * larg + .5, 0); ctx.lineTo(30 + x * larg + .5, 360); ctx.stroke(); }
    ctx.fillStyle = '#f1f3f5'; ctx.fillRect(0, 0, 29, 360);
    ctx.fillStyle = '#8a96a3'; ctx.textAlign = 'center';
    linhas.slice(0, 14).forEach((l, y) => ctx.fillText(String(y + 1), 15, y * alt + 16));
    return jpeg(c);
  }
  function tabelaHtml(linhas) {
    const nCol = Math.max(1, ...linhas.map((l) => l.length));
    return `<table class="visor-tabela"><tbody>${linhas.map((l, i) => `<tr><th>${i + 1}</th>${Array.from({ length: nCol }, (_, x) => `<td>${esc(l[x] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  }
  // Foto do iPhone: vem decodificada do processo principal
  function telaDeRgba(p) {
    const c = tela(p.largura, p.altura);
    c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(p.rgba.buffer, p.rgba.byteOffset, p.rgba.byteLength), p.largura, p.altura), 0, 0);
    return c;
  }
  // Até 4 fotos lado a lado (ZIP com fotos)
  async function mosaico(imagens) {
    const bmps = [];
    for (const b of imagens) { try { bmps.push(await createImageBitmap(blobDe(b))); } catch { /* foto estragada */ } }
    if (!bmps.length) return null;
    const c = tela(W, 360); const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    const n = bmps.length;
    const caixas = n === 1 ? [[0, 0, W, 360]] : n === 2 ? [[0, 0, W / 2, 360], [W / 2, 0, W / 2, 360]]
      : n === 3 ? [[0, 0, W / 2, 360], [W / 2, 0, W / 2, 180], [W / 2, 180, W / 2, 180]]
        : [[0, 0, W / 2, 180], [W / 2, 0, W / 2, 180], [0, 180, W / 2, 180], [W / 2, 180, W / 2, 180]];
    bmps.forEach((b, i) => {
      const [x, y, w, h] = caixas[i];
      const k = Math.max(w / b.width, h / b.height);
      const sw = w / k, sh = h / k;
      ctx.drawImage(b, (b.width - sw) / 2, (b.height - sh) / 2, sw, sh, x + 1, y + 1, w - 2, h - 2);
      b.close();
    });
    return jpeg(c);
  }

  // Faz a miniatura de um anexo: { img, info }
  async function fazerMiniatura(dono, x) {
    const ext = x.tipo || '';
    const g = grupo(ext);
    const ler = () => chamar('lerAnexo', dono.tipo, dono.id, x.id);
    try {
      if (g === 'link') {
        const info = tipoSite(x.site).nome;
        if (x.imagem) {
          try {
            const bmp = await createImageBitmap(blobDe(await ler()));
            const img = reduzir(bmp, bmp.width, bmp.height); bmp.close();
            return { img, info };
          } catch { /* imagem de prévia estragada: usa o cartão */ }
        }
        return { img: cartaoLink(x), info };
      }
      if (g === 'imagem') {
        const bmp = await createImageBitmap(blobDe(await ler()));
        const img = reduzir(bmp, bmp.width, bmp.height); bmp.close();
        return { img, info: '' };
      }
      if (g === 'video') {
        const url = URL.createObjectURL(blobDe(await ler(), MIME[ext]));
        try { const r = await quadroDoVideo(url); return { img: r.img, info: `Vídeo · ${duracao(r.dur)}` }; } finally { URL.revokeObjectURL(url); }
      }
      if (g === 'audio') {
        const url = URL.createObjectURL(blobDe(await ler(), MIME[ext]));
        try { const d = duracao(await duracaoDoAudio(url)); return { img: quadro(ext), info: `Áudio${d ? ' · ' + d : ''}` }; } finally { URL.revokeObjectURL(url); }
      }
      if (g === 'pdf') {
        const doc = await abrirPdf(await ler());
        try {
          const c = await desenharPagina(doc, 1, W);
          return { img: reduzir(c, c.width, c.height), info: `PDF · ${doc.numPages} pág${doc.numPages > 1 ? 's' : ''}.` };
        } finally { doc.destroy(); }
      }
      if (g === 'heic') {
        const c = telaDeRgba(await chamar('previaAnexo', dono.tipo, dono.id, x.id));
        return { img: reduzir(c, c.width, c.height), info: '' };
      }
      if (ext === 'xlsx') {
        const p = await chamar('previaAnexo', dono.tipo, dono.id, x.id);
        const aba = p.abas.find((a) => a.linhas.length) || p.abas[0];
        if (aba && aba.linhas.length) return { img: grade(aba.linhas, ext), info: `Planilha · ${aba.total} linha${aba.total === 1 ? '' : 's'}` };
      }
      if (ext === 'csv') {
        const linhas = lerCsv(decodificar(await ler()));
        return { img: grade(linhas, ext), info: `Planilha · ${linhas.length}${linhas.length >= 300 ? '+' : ''} linhas` };
      }
      if (g === 'texto') {
        const t = decodificar(await ler()).slice(0, 20000);
        const msgs = lerConversa(t);
        return msgs ? { img: conversa(msgs), info: 'Conversa' } : { img: papel(t.slice(0, 2000), ext), info: ext.toUpperCase() };
      }
      if (g === 'office' || g === 'zip') {
        const r = await chamar('textoDoAnexo', dono.tipo, dono.id, x.id);
        if (g === 'zip') {
          const msgs = r.conversa && lerConversa(r.texto);
          if (msgs) return { img: conversa(msgs), info: `Conversa${r.fotos ? ` · ${r.fotos} foto${r.fotos > 1 ? 's' : ''}` : ''}` };
          const qtd = `${r.arquivos} arquivo${r.arquivos === 1 ? '' : 's'}`;
          if (r.fotos) {
            const img = await mosaico((await chamar('previaAnexo', dono.tipo, dono.id, x.id)).imagens);
            if (img) return { img, info: `ZIP · ${qtd}` };
          }
          return { img: quadro(ext, qtd), info: 'ZIP' };
        }
        return { img: papel(r.texto, ext), info: ext.toUpperCase() };
      }
    } catch (err) {
      console.warn('miniatura', x.nome, err);
    }
    return { img: quadro(ext || '?', g === 'heic' ? 'foto do iPhone' : ''), info: NOME_GRUPO[g] === 'Arquivo' ? (ext || 'arquivo').toUpperCase() : NOME_GRUPO[g] };
  }

  // ---------- grade ----------
  const ICONES = {
    clipe: '<svg class="icone" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21 11.5-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l8.6-8.6a3.7 3.7 0 0 1 5.2 5.2l-8.6 8.6a1.8 1.8 0 0 1-2.6-2.6l7.9-7.9"/></svg>',
    play: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>',
    fechar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    esq: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5-7 7 7 7"/></svg>',
    dir: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 5 7 7-7 7"/></svg>',
    link: '<svg class="icone" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3.2-3.2a4.5 4.5 0 0 0-6.4-6.4L11.6 6"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3.2 3.2a4.5 4.5 0 0 0 6.4 6.4l1.6-1.6"/></svg>',
    abrir: '<svg class="icone" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/></svg>',
  };

  let ativo = null; // grade que está na tela (recebe Ctrl+V e arquivos arrastados)

  // dono: { tipo: 'acao'|'denuncia', id, anexos, nome: 'ação'|'denúncia' }
  // aoMudar(registro): chamado com o registro atualizado pelo banco
  function montar(caixa, dono, aoMudar) {
    const g = { caixa, dono, aoMudar, minis: null, fila: [], fazendo: false };
    ativo = g;
    caixa.classList.add('anexos-zona');
    desenhar(g);
    chamar('miniaturas', dono.tipo, dono.id).then((m) => { g.minis = m || {}; }).catch(() => { g.minis = {}; }).then(() => { if (caixa.isConnected) desenhar(g); });
    caixa.addEventListener('dragenter', (e) => { if (temArquivos(e)) { e.preventDefault(); caixa.classList.add('arrastando'); } });
    caixa.addEventListener('dragover', (e) => { if (temArquivos(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
    caixa.addEventListener('dragleave', (e) => { if (!caixa.contains(e.relatedTarget)) caixa.classList.remove('arrastando'); });
    caixa.addEventListener('drop', (e) => {
      e.preventDefault(); caixa.classList.remove('arrastando');
      enviar(g, [...e.dataTransfer.files]);
    });
    return g;
  }
  const temArquivos = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  // anexo registrado junto com uma etapa da linha do tempo
  const rotuloEtapa = (dono, x) => {
    const e = x.etapa && (dono.etapas || []).find((y) => y.id === x.etapa);
    return e ? `<em class="anexo-etapa">Etapa ${e.data ? esc(e.data.split('-').reverse().join('/')) : 'sem data'}</em> · ` : '';
  };

  function desenhar(g) {
    const lista = g.dono.anexos || [];
    g.caixa.innerHTML = `<div class="anexos-grade">${lista.map((x) => {
      const m = g.minis && g.minis[x.id];
      const gr = grupo(x.tipo);
      return `<div class="anexo-card" data-id="${esc(x.id)}">
        <button type="button" class="anexo-mini ${m ? '' : 'fazendo'}" data-ver="${esc(x.id)}" title="Ver “${esc(x.nome)}”">
          ${m ? `<img src="${esc(m.img)}" alt="">` : '<i class="anexo-espera"></i>'}
          ${gr === 'video' ? `<span class="anexo-play">${ICONES.play}</span>` : ''}
          ${m && m.info ? `<span class="anexo-selo">${esc(m.info)}</span>` : ''}
        </button>
        <div class="anexo-rodape"><b title="${esc(gr === 'link' ? x.url : x.nome)}">${esc(x.nome)}</b><span>${rotuloEtapa(g.dono, x)}${gr === 'link' ? esc(x.site) : tamanho(x.tamanho)} · ${new Date(x.quando).toLocaleDateString('pt-BR')}${x.por ? ' · ' + esc(x.por) : ''}</span></div>
        <button type="button" class="anexo-tirar" data-tirar="${esc(x.id)}" title="Remover anexo">${ICONES.fechar}</button>
      </div>`;
    }).join('')}
      <div class="anexo-novos">
        <button type="button" class="anexo-novo" data-anexar>${ICONES.clipe}<b>Anexar arquivo</b><span>ou arraste para cá · Ctrl+V cola um print</span></button>
        <button type="button" class="anexo-novo" data-link>${ICONES.link}<b>Adicionar link</b><span>e-mail, site, notícia…</span></button>
      </div>
    </div>`;
    $$('img', g.caixa).forEach((img) => img.addEventListener('load', () => { if (img.naturalHeight > img.naturalWidth * 1.25) img.classList.add('alta'); }));
    $('[data-anexar]', g.caixa).addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      try { atualizar(g, await chamar('anexar', g.dono.tipo, g.dono.id)); } catch (err) { avisar(err.message, true); } finally { if (btn.isConnected) btn.disabled = false; }
    });
    $('[data-link]', g.caixa).addEventListener('click', () => pedirLink(g));
    $$('[data-ver]', g.caixa).forEach((b) => b.addEventListener('click', () => ver(g, b.dataset.ver)));
    $$('[data-tirar]', g.caixa).forEach((b) => b.addEventListener('click', async () => {
      const x = lista.find((y) => y.id === b.dataset.tirar);
      if (!(await confirmar(`Remover “${esc(x.nome)}”?`, `O anexo sai da ${g.dono.nome}. Fica registrado no histórico.`, 'Remover', true))) return;
      try {
        const reg = await chamar('removerAnexo', g.dono.tipo, g.dono.id, x.id);
        g.dono.anexos = reg.anexos;
        g.aoMudar(reg);
        avisar('Anexo removido.');
        desenhar(g);
      } catch (err) { avisar(err.message, true); }
    }));
    // miniaturas que faltam: uma de cada vez
    if (g.minis) { g.fila = lista.filter((x) => !g.minis[x.id]); processarFila(g); }
  }

  async function processarFila(g) {
    if (g.fazendo) return;
    g.fazendo = true;
    try {
      while (g.fila.length && g.caixa.isConnected) {
        const x = g.fila.shift();
        if (g.minis[x.id]) continue;
        const m = await fazerMiniatura(g.dono, x);
        g.minis[x.id] = m;
        chamar('salvarMiniatura', g.dono.tipo, g.dono.id, x.id, m).catch((err) => console.warn(err));
        document.dispatchEvent(new CustomEvent('anexo-miniatura', { detail: { id: x.id, img: m.img } }));
        const card = $(`.anexo-card[data-id="${x.id}"] .anexo-mini`, g.caixa);
        if (card) {
          card.classList.remove('fazendo');
          card.querySelector('.anexo-espera')?.remove();
          const img = document.createElement('img');
          img.alt = ''; img.src = m.img;
          img.addEventListener('load', () => { if (img.naturalHeight > img.naturalWidth * 1.25) img.classList.add('alta'); });
          card.prepend(img);
          if (m.info) { const s = document.createElement('span'); s.className = 'anexo-selo'; s.textContent = m.info; card.append(s); }
        }
      }
    } finally { g.fazendo = false; }
  }

  function atualizar(g, r) {
    if (r.grandes?.length) avisar(`Não anexado (passa de 50 MB): ${r.grandes.join(', ')}`, true);
    if (r.novos?.length) {
      const link = r.novos.length === 1 && (r.dono.anexos || []).find((x) => x.id === r.novos[0])?.tipo === 'link';
      avisar(link ? 'Link adicionado.' : r.novos.length === 1 ? 'Arquivo anexado.' : `${r.novos.length} arquivos anexados.`); Vida.som('salvo');
    }
    g.dono.anexos = r.dono.anexos;
    g.aoMudar(r.dono);
    desenhar(g);
  }

  // Arquivos arrastados ou colados
  async function enviar(g, arquivos) {
    if (!arquivos.length) return;
    const grandes = arquivos.filter((f) => f.size > LIMITE).map((f) => f.name);
    const ok = arquivos.filter((f) => f.size <= LIMITE);
    try {
      const dados = [];
      for (const f of ok) {
        let nome = f.name || 'print';
        // print colado vem como "image.png": dá um nome com data e hora
        if (/^image\.(png|jpe?g|gif|webp)$/i.test(nome)) {
          const a = new Date();
          const p = (n) => String(n).padStart(2, '0');
          nome = `Print ${p(a.getDate())}-${p(a.getMonth() + 1)}-${a.getFullYear()} ${p(a.getHours())}h${p(a.getMinutes())}m${p(a.getSeconds())}.${nome.split('.').pop().toLowerCase()}`;
        }
        dados.push({ nome, bytes: new Uint8Array(await f.arrayBuffer()) });
      }
      const r = dados.length ? await chamar('anexarDados', g.dono.tipo, g.dono.id, dados) : { dono: { anexos: g.dono.anexos }, grandes: [], novos: [] };
      r.grandes = [...grandes, ...(r.grandes || [])];
      if (!dados.length) { avisar(`Não anexado (passa de 50 MB): ${r.grandes.join(', ')}`, true); return; }
      atualizar(g, r);
    } catch (err) { avisar(err.message, true); }
  }

  // Adicionar link: endereço e uma descrição opcional
  async function pedirLink(g, inicial = '') {
    const r = await dialogo({
      titulo: 'Adicionar link',
      largura: 520,
      html: `<div class="grade" style="gap:12px">
        <label class="campo"><span>Link</span><input name="url" class="entrada" placeholder="https://…" value="${esc(inicial)}" autocomplete="off"></label>
        <label class="campo"><span>Descrição <small class="fraco">(opcional)</small></span><input name="descricao" class="entrada" maxlength="200" placeholder="Ex.: E-mail enviado ao MAPA em 03/12" autocomplete="off"></label>
      </div>`,
      botoes: [{ rotulo: 'Cancelar', valor: null }, { rotulo: 'Adicionar', valor: true, classe: 'primario' }],
      validar: (c) => (/^(https?:\/\/)?[^\s/]+\.[^\s]{2,}/i.test(String(c.url || '').trim()) ? '' : 'Cole um link válido (ex.: https://…).'),
    });
    if (!r || !r.valor) return;
    const btn = $('[data-link]', g.caixa);
    if (btn) { btn.disabled = true; btn.classList.add('carregando'); btn.querySelector('span').textContent = 'buscando a prévia…'; }
    try {
      atualizar(g, await chamar('anexarLink', g.dono.tipo, g.dono.id, { url: r.campos.url, descricao: r.campos.descricao }));
    } catch (err) {
      avisar(err.message, true);
      if (btn && btn.isConnected) { btn.disabled = false; btn.classList.remove('carregando'); btn.querySelector('span').textContent = 'e-mail, site, notícia…'; }
    }
  }

  // Ctrl+V: imagem copiada (print) anexa direto; link copiado abre "Adicionar link"
  document.addEventListener('paste', (e) => {
    if (!ativo || !ativo.caixa.isConnected || $('.visor')) return;
    if (document.querySelector('.fundo-dialogo')) return;
    const arquivos = [...(e.clipboardData?.files || [])];
    if (!arquivos.length) {
      const editando = e.target.closest && e.target.closest('input, textarea, select, [contenteditable]');
      const txt = (e.clipboardData?.getData('text/plain') || '').trim();
      if (!editando && /^https?:\/\/\S+$/i.test(txt)) { e.preventDefault(); pedirLink(ativo, txt); }
      return;
    }
    e.preventDefault();
    ativo.caixa.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    enviar(ativo, arquivos);
  });
  // arquivo solto fora da área de anexos não pode abrir no lugar do programa
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => e.preventDefault());

  // ---------- visualizador ----------
  let visor = null;
  function ver(g, anexoId) {
    fecharVisor();
    const el = document.createElement('div');
    el.className = 'visor';
    el.setAttribute('role', 'dialog');
    el.innerHTML = `<div class="visor-topo">
        <div class="visor-titulo"><b></b><span></span></div>
        <button type="button" class="btn" data-v="windows">${ICONES.abrir}Abrir no Windows</button>
        <button type="button" class="visor-fechar" data-v="fechar" title="Fechar (Esc)">${ICONES.fechar}</button>
      </div>
      <button type="button" class="visor-seta esq" data-v="ant" title="Anterior (←)">${ICONES.esq}</button>
      <div class="visor-corpo"></div>
      <button type="button" class="visor-seta dir" data-v="prox" title="Próximo (→)">${ICONES.dir}</button>`;
    document.body.appendChild(el);
    visor = { el, g, id: anexoId, urls: [], vez: 0 };
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-v]');
      if (b) {
        const v = b.dataset.v;
        if (v === 'fechar') fecharVisor();
        else if (v === 'ant') andar(-1);
        else if (v === 'prox') andar(1);
        else if (v === 'windows') chamar('abrirAnexo', g.dono.tipo, g.dono.id, visor.id).catch((err) => avisar(err.message, true));
      } else if (e.target === el || e.target.classList.contains('visor-corpo')) fecharVisor();
    });
    document.addEventListener('keydown', teclaVisor, true);
    mostrar();
  }
  function teclaVisor(e) {
    if (!visor) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fecharVisor(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); andar(-1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); andar(1); }
  }
  function fecharVisor() {
    if (!visor) return;
    limparVisor();
    visor.el.remove();
    visor = null;
    document.removeEventListener('keydown', teclaVisor, true);
  }
  function limparVisor() {
    visor.vez++;
    $$('video, audio', visor.el).forEach((m) => { m.pause(); m.removeAttribute('src'); m.load(); });
    visor.urls.forEach((u) => URL.revokeObjectURL(u));
    visor.urls = [];
    if (visor.pdf) { visor.pdf.destroy(); visor.pdf = null; }
  }
  function andar(passo) {
    const lista = visor.g.dono.anexos || [];
    if (lista.length < 2) return;
    const i = lista.findIndex((x) => x.id === visor.id);
    visor.id = lista[(i + passo + lista.length) % lista.length].id;
    mostrar();
  }
  async function mostrar() {
    limparVisor();
    const { g, el } = visor;
    const vez = visor.vez;
    const lista = g.dono.anexos || [];
    const i = lista.findIndex((x) => x.id === visor.id);
    const x = lista[i];
    if (!x) { fecharVisor(); return; }
    el.querySelector('.visor-titulo b').textContent = x.nome;
    el.querySelector('.visor-titulo span').textContent = `${i + 1} de ${lista.length} · ${x.tipo === 'link' ? x.site : tamanho(x.tamanho)} · ${new Date(x.quando).toLocaleDateString('pt-BR')}${x.por ? ' · ' + x.por : ''}`;
    el.querySelector('.visor-topo [data-v="windows"]').innerHTML = `${ICONES.abrir}${x.tipo === 'link' ? 'Abrir no navegador' : 'Abrir no Windows'}`;
    $$('.visor-seta', el).forEach((b) => b.classList.toggle('sumida', lista.length < 2));
    const corpo = el.querySelector('.visor-corpo');
    corpo.className = 'visor-corpo';
    corpo.innerHTML = '<i class="anexo-espera"></i>';
    const ext = x.tipo || '';
    const gr = grupo(ext);
    const vale = () => visor && visor.vez === vez;
    const semPrevia = () => {
      const m = g.minis && g.minis[x.id];
      corpo.innerHTML = `<div class="visor-sem">${m ? `<img src="${esc(m.img)}" alt="">` : ''}<p>Este tipo de arquivo abre no programa próprio do Windows.</p>
        <button type="button" class="btn primario" data-v="windows">${ICONES.abrir}Abrir no Windows</button></div>`;
    };
    try {
      if (gr === 'link') {
        let img = '';
        if (x.imagem) {
          const u = URL.createObjectURL(blobDe(await chamar('lerAnexo', g.dono.tipo, g.dono.id, x.id)));
          visor.urls.push(u);
          img = `<img src="${u}" alt="">`;
        } else if (g.minis && g.minis[x.id]) img = `<img src="${esc(g.minis[x.id].img)}" alt="">`;
        if (!vale()) return;
        corpo.innerHTML = `<div class="visor-link">${img}<div class="visor-link-texto">
          <span class="fraco">${esc(tipoSite(x.site).nome === 'Link' ? x.site : tipoSite(x.site).nome + ' · ' + x.site)}</span>
          ${x.descricao ? `<b>${esc(x.descricao)}</b>` : ''}
          ${x.titulo && x.titulo !== x.descricao ? `<div class="vl-titulo">${esc(x.titulo)}</div>` : ''}
          ${x.resumo ? `<p>${esc(x.resumo)}</p>` : ''}
          <a class="vl-url" data-v="windows" href="#">${esc(x.url)}</a>
          <button type="button" class="btn primario" data-v="windows">${ICONES.abrir}Abrir no navegador</button></div></div>`;
        return;
      }
      if (gr === 'heic') {
        const c = telaDeRgba(await chamar('previaAnexo', g.dono.tipo, g.dono.id, x.id));
        if (!vale()) return;
        const url = URL.createObjectURL(await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.9)));
        visor.urls.push(url);
        corpo.innerHTML = `<img class="visor-midia" src="${url}" alt="">`;
        return;
      }
      if (ext === 'xlsx' || ext === 'csv') {
        const abas = ext === 'csv' ? [{ nome: '', linhas: lerCsv(decodificar(await chamar('lerAnexo', g.dono.tipo, g.dono.id, x.id))) }]
          : (await chamar('previaAnexo', g.dono.tipo, g.dono.id, x.id)).abas;
        if (!vale()) return;
        corpo.innerHTML = `<div class="visor-planilha">${abas.map((a) => `${abas.length > 1 ? `<h4>${esc(a.nome)}</h4>` : ''}${a.linhas.length ? tabelaHtml(a.linhas) : '<p class="fraco">Aba vazia.</p>'}${a.linhas.length >= 300 ? '<p class="fraco">Mostrando as primeiras 300 linhas. Para ver tudo, abra no Windows.</p>' : ''}`).join('')}</div>`;
        return;
      }
      if (gr === 'outro' || (gr === 'office' && !['docx', 'odt'].includes(ext))) { semPrevia(); return; }
      if (gr === 'office' || gr === 'zip') {
        const r = await chamar('textoDoAnexo', g.dono.tipo, g.dono.id, x.id);
        if (!vale()) return;
        const msgs = gr === 'zip' && r.conversa ? lerConversa(r.texto) : null;
        if (msgs) { corpo.innerHTML = conversaHtml(msgs, true); return; }
        if (gr === 'zip') {
          const p = r.fotos ? await chamar('previaAnexo', g.dono.tipo, g.dono.id, x.id) : { imagens: [] };
          if (!vale()) return;
          const urls = p.imagens.map((b) => { const u = URL.createObjectURL(blobDe(b)); visor.urls.push(u); return u; });
          corpo.innerHTML = `<div class="visor-zip">${urls.length ? `<div class="visor-zip-fotos">${urls.map((u) => `<img src="${u}" alt="">`).join('')}</div>` : ''}
            <div class="visor-zip-lista"><b>${r.arquivos} arquivo${r.arquivos === 1 ? '' : 's'} dentro do ZIP</b><ul>${(r.nomes || []).map((n) => `<li>${esc(n)}</li>`).join('')}</ul></div></div>`;
          return;
        }
        if (!r.texto) { semPrevia(); return; }
        corpo.innerHTML = `<div class="visor-texto"><pre></pre><p class="fraco">Prévia só do texto. Para ver com a formatação, abra no Windows.</p></div>`;
        corpo.querySelector('pre').textContent = r.texto + (r.texto.length >= 3000 ? '\n…' : '');
        return;
      }
      const bytes = await chamar('lerAnexo', g.dono.tipo, g.dono.id, x.id);
      if (!vale()) return;
      if (gr === 'texto') {
        const t = decodificar(bytes);
        const msgs = lerConversa(t);
        if (msgs) { corpo.innerHTML = conversaHtml(msgs, false); return; }
        corpo.innerHTML = '<div class="visor-texto"><pre></pre></div>';
        corpo.querySelector('pre').textContent = t.slice(0, 300000);
        return;
      }
      if (gr === 'pdf') {
        corpo.classList.add('rola');
        corpo.innerHTML = '<div class="visor-pdf"></div>';
        const doc = await abrirPdf(bytes);
        if (!vale()) { doc.destroy(); return; }
        visor.pdf = doc;
        const caixaPdf = corpo.querySelector('.visor-pdf');
        const larg = Math.min(1100, corpo.clientWidth - 40) * Math.min(2, window.devicePixelRatio || 1);
        for (let n = 1; n <= Math.min(doc.numPages, 60); n++) {
          const c = await desenharPagina(doc, n, larg);
          if (!vale()) return;
          caixaPdf.appendChild(c);
        }
        if (doc.numPages > 60) caixaPdf.insertAdjacentHTML('beforeend', `<p class="fraco">Mostrando 60 de ${doc.numPages} páginas. Para ver todas, abra no Windows.</p>`);
        return;
      }
      const url = URL.createObjectURL(blobDe(bytes, MIME[ext]));
      visor.urls.push(url);
      if (gr === 'imagem') corpo.innerHTML = `<img class="visor-midia" src="${url}" alt="">`;
      else if (gr === 'video') corpo.innerHTML = `<video class="visor-midia" src="${url}" controls autoplay></video>`;
      else if (gr === 'audio') {
        const m = g.minis && g.minis[x.id];
        corpo.innerHTML = `<div class="visor-sem">${m ? `<img src="${esc(m.img)}" alt="">` : ''}<audio src="${url}" controls autoplay></audio></div>`;
      }
      const midia = corpo.querySelector('video, audio');
      if (midia) midia.addEventListener('error', () => { if (vale()) semPrevia(); });
    } catch (err) {
      console.warn(err);
      if (vale()) semPrevia();
    }
  }

  function conversaHtml(msgs, parcial) {
    const autores = [...new Set(msgs.map((m) => m.quem))];
    let dia = '';
    return `<div class="visor-conversa">${msgs.slice(0, 3000).map((m) => {
      const sep = m.data !== dia ? `<div class="conv-dia">${esc(m.data)}</div>` : '';
      dia = m.data;
      return `${sep}<div class="conv-msg ${autores.indexOf(m.quem) % 2 ? 'dir' : ''}"><b>${esc(m.quem)}</b><span>${esc(m.texto)}</span><time>${esc(m.hora)}</time></div>`;
    }).join('')}${parcial ? '<p class="fraco">Começo da conversa. Para ver tudo, abra no Windows.</p>' : ''}</div>`;
  }

  // Abre o visualizador para uma lista qualquer (ex.: os anexos de uma etapa)
  function abrir(dono, minis, anexoId) { ver({ dono, minis: minis || {} }, anexoId); }
  // miniaturas que ainda não existem (anexo mostrado fora da grade do dono): faz, guarda e avisa
  const fazendoFora = new Set();
  async function miniaturasQueFaltam(dono, lista) {
    for (const x of lista) {
      if (fazendoFora.has(x.id)) continue;
      fazendoFora.add(x.id);
      try {
        const m = await fazerMiniatura(dono, x);
        if (!m) continue;
        chamar('salvarMiniatura', dono.tipo, dono.id, x.id, m).catch(() => {});
        document.dispatchEvent(new CustomEvent('anexo-miniatura', { detail: { id: x.id, img: m.img } }));
      } catch { /* fica sem miniatura */ } finally { fazendoFora.delete(x.id); }
    }
  }
  return { montar, abrir, miniaturasQueFaltam, grupo, tamanho, LIMITE };
})();
