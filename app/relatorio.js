'use strict';
// =====================================================================
//  RELATÓRIO DA AÇÃO EM PDF
// =====================================================================
// Monta uma página HTML só com texto e imagens embutidas; o processo
// principal transforma em PDF (canal 'gerarPdf').

const Relatorio = (() => {
  const dataBR = (iso) => (iso ? iso.split('-').reverse().join('/') : '');
  const tamanho = (b) => (b < 1024 ? b + ' B' : b < 1048576 ? Math.round(b / 1024) + ' KB' : (b / 1048576).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' MB');
  const etiqueta = (txt, cor, texto) => `<span class="et" style="background:${cor};color:${texto}">${esc(txt)}</span>`;

  const CSS = `
    @page { size: A4; }
    * { box-sizing: border-box; }
    body { margin: 0; font: 10.5pt/1.45 "Segoe UI", Arial, sans-serif; color: #17231e; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .topo { display: flex; align-items: center; gap: 14px; padding: 0 0 12px; border-bottom: 3px solid var(--cor); margin-bottom: 14px; }
    .selo { width: 40px; height: 40px; border-radius: 10px; background: #1f6b4f; color: #fff; display: grid; place-items: center; flex: none; }
    .topo .t { flex: 1; }
    .topo small { display: block; color: #56665f; font-size: 8.5pt; letter-spacing: .06em; text-transform: uppercase; }
    .topo h1 { margin: 1px 0 0; font-size: 17pt; line-height: 1.2; }
    .codigo { text-align: right; }
    .codigo b { display: block; font-size: 20pt; color: var(--cor); line-height: 1; }
    .codigo span { font-size: 8.5pt; color: #56665f; }
    .et { display: inline-block; padding: 1px 8px; border-radius: 99px; font-size: 8pt; font-weight: 700; white-space: nowrap; }
    .numeros { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; margin: 0 0 14px; }
    .numeros div { border: 1px solid #dfe6e2; border-radius: 8px; padding: 6px 9px; }
    .numeros small { display: block; font-size: 7.5pt; color: #56665f; text-transform: uppercase; letter-spacing: .05em; }
    .numeros b { font-size: 13pt; }
    h2 { font-size: 11pt; margin: 16px 0 6px; padding-bottom: 3px; border-bottom: 1px solid #dfe6e2; color: #154d39; break-after: avoid; }
    .ficha { display: grid; grid-template-columns: 150px 1fr; gap: 3px 12px; }
    .ficha dt { color: #56665f; }
    .ficha dd { margin: 0; }
    table { width: 100%; border-collapse: collapse; font-size: 9.5pt; }
    th { text-align: left; font-size: 8pt; text-transform: uppercase; letter-spacing: .04em; color: #56665f; border-bottom: 1.5px solid #c9d3ce; padding: 4px 6px; }
    td { border-bottom: 1px solid #e6ece9; padding: 5px 6px; vertical-align: top; }
    tr { break-inside: avoid; }
    .prot { font-weight: 700; color: #154d39; white-space: nowrap; }
    .fraco { color: #6b7a73; }
    .nota { font-size: 8.5pt; color: #56665f; }
    ol.tempo { list-style: none; margin: 2px 0 0 7px; padding: 0; border-left: 2px solid #cfe0d7; }
    ol.tempo li { position: relative; padding: 0 0 10px 16px; break-inside: avoid; }
    ol.tempo li:last-child { padding-bottom: 2px; }
    ol.tempo li::before { content: ''; position: absolute; left: -7px; top: 4px; width: 12px; height: 12px; border-radius: 50%; background: #fff; border: 2.5px solid #1f6b4f; }
    ol.tempo .par { display: block; margin-top: 5px; }
    ol.tempo time { font-weight: 700; color: #154d39; margin-right: 6px; }
    .texto { white-space: pre-wrap; }
    .et-minis { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 5px; }
    .et-mini { width: 84px; height: 63px; border: 1px solid #dfe6e2; border-radius: 6px; overflow: hidden; display: grid; place-items: center; background: #eef1f5; color: #56665f; font-size: 7.5pt; font-weight: 700; text-decoration: none; }
    .et-mini img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .et-mini img.alta { object-position: top; }
    .anexos { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
    a.anexo { display: block; color: inherit; text-decoration: none; }
    a.anexo .nome span { color: #1f6b4f; text-decoration: underline; }
    .dica-anexos { margin: -2px 0 8px; }
    .anexo { border: 1px solid #dfe6e2; border-radius: 8px; overflow: hidden; break-inside: avoid; }
    .anexo .mini { aspect-ratio: 4 / 3; background: #eef1f5; overflow: hidden; display: grid; place-items: center; color: #56665f; font-weight: 700; }
    .anexo .mini img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .anexo .mini img.alta { object-position: top; }
    .anexo .nome { padding: 4px 6px 5px; font-size: 8pt; line-height: 1.3; word-break: break-word; }
    .anexo .nome span { display: block; color: #6b7a73; font-size: 7.5pt; }
    .rodape { margin-top: 18px; font-size: 8pt; color: #6b7a73; }`;

  // Bloco de denúncias: protocolo, denunciado, município, situação na ação
  function linhasDenuncias(a) {
    const ds = denunciasDaAcao(a);
    if (!ds.length) return '<p class="fraco">Nenhuma denúncia nesta ação.</p>';
    return `<table><thead><tr><th>Protocolo</th><th>Denunciado</th><th>Município</th><th>Situação na ação</th></tr></thead><tbody>
      ${ds.map((d) => {
        const c = (a.casos || {})[d.id] || {};
        const s = situacaoCaso(c.situacao);
        const emp = d.denunciado.empresa && d.denunciado.empresa !== nomeDe(d) ? `<div class="nota">${esc(d.denunciado.empresa)}</div>` : '';
        return `<tr><td class="prot">${esc(d.protocolo)}</td><td>${esc(nomeDe(d))}${emp}</td><td>${esc(municipiosDe(d).map((m) => m.nome.replace(' (sem padrão)', '')).join(', ') || '—')}</td>
          <td>${etiqueta(s.id, s.cor, s.texto)}${c.nota ? `<div class="nota">${esc(c.nota)}</div>` : ''}</td></tr>`;
      }).join('')}</tbody></table>`;
  }

  // Linhas em branco viram um espaço pequeno entre parágrafos (não uma linha inteira vazia)
  const paragrafos = (t) => String(t || '').trim().split(/\n\s*\n/).map((p, i) => (i ? `<span class="par texto">${esc(p.trim())}</span>` : `<span class="texto">${esc(p.trim())}</span>`)).join('');

  // Destino do clique numa miniatura: link do anexo, ou o arquivo guardado dentro do PDF
  const destino = (x, incluidos) => (x.tipo === 'link' ? (/^https?:\/\//i.test(x.url || '') ? x.url : '') : incluidos.has(x.id) ? `https://anexo.invalid/${x.id}` : '');

  function linhaDoTempo(a, minis, incluidos) {
    const es = a.etapas || [];
    if (!es.length) return '<p class="fraco">Nenhuma etapa registrada.</p>';
    return `<ol class="tempo">${es.map((e) => {
      const ds = (e.denuncias || []).map((id) => denuncias.find((d) => d.id === id)).filter(Boolean);
      const todas = ds.length && ds.length === (a.denuncias || []).length;
      return `<li><time>${esc(dataBR(e.data) || 'sem data')}</time>${e.quem ? `<b>${esc(e.quem)}</b> · ` : ''}${paragrafos(e.descricao)}
        ${ds.length ? `<div class="nota">${todas ? 'Todas as denúncias da ação' : 'Denúncias: ' + ds.map((d) => esc(d.protocolo)).join(', ')}</div>` : ''}${miniaturasEtapa(a, e, minis, incluidos)}</li>`;
    }).join('')}</ol>`;
  }

  function miniaturasEtapa(a, e, minis, incluidos) {
    const xs = (a.anexos || []).filter((x) => x.etapa === e.id);
    if (!xs.length) return '';
    return `<div class="et-minis">${xs.map((x) => {
      const url = destino(x, incluidos);
      const tag = url ? `a href="${esc(url)}"` : 'div';
      const m = minis[x.id];
      return `<${tag} class="et-mini" title="${esc(x.nome)}">${m ? `<img src="${m.img}" alt=""${m.alta ? ' class="alta"' : ''}>` : `<span>${esc(x.tipo === 'link' ? 'LINK' : (x.tipo || '?').toUpperCase())}</span>`}</${tag.split(' ')[0]}>`;
    }).join('')}</div>`;
  }

  function resultado(a) {
    const r = a.resultado || {};
    const itens = [
      r.volume ? ['Volume apreendido', `${r.volume} ${r.unidade || 'kg'}`] : null,
      r.autuacoes ? ['Autuações', r.autuacoes] : null,
      r.apreensao ? ['O que foi apreendido', r.apreensao] : null,
      r.descricao ? ['Descrição', r.descricao] : null,
    ].filter(Boolean);
    if (!itens.length) return '<p class="fraco">Sem resultado registrado.</p>';
    return `<dl class="ficha">${itens.map(([k, v]) => `<dt>${k}</dt><dd class="texto">${esc(v)}</dd>`).join('')}</dl>`;
  }

  // Arquivos guardados dentro do PDF: a miniatura aponta para "https://anexo.invalid/<id>",
  // que o processo principal troca pelo comando de abrir o arquivo embutido.
  function anexos(a, minis, incluidos) {
    const lista = a.anexos || [];
    if (!lista.length) return '';
    const algum = lista.some((x) => incluidos.has(x.id));
    return `<h2>Anexos (${lista.length})</h2>${algum ? '<p class="nota dica-anexos">Os arquivos estão guardados dentro deste PDF: clique na miniatura para abrir (no Adobe Acrobat Reader ou no Foxit). Também aparecem no painel de anexos do leitor (ícone de clipe).</p>' : ''}<div class="anexos">${lista.map((x) => {
      const m = minis[x.id];
      const fora = x.tipo !== 'link' && !incluidos.has(x.id);
      const et = x.etapa && (a.etapas || []).find((y) => y.id === x.etapa);
      const sub = (et ? `Etapa ${et.data ? dataBR(et.data) : 'sem data'} · ` : '') + (x.tipo === 'link' ? x.url : `${tamanho(x.tamanho)} · ${new Date(x.quando).toLocaleDateString('pt-BR')}${fora ? ' · não incluído no PDF' : ''}`);
      // link: o cartão inteiro é clicável; arquivo: abre o que está dentro do PDF
      const tag = x.tipo === 'link' ? (/^https?:\/\//i.test(x.url || '') ? `a href="${esc(x.url)}"` : 'div')
        : incluidos.has(x.id) ? `a href="https://anexo.invalid/${esc(x.id)}"` : 'div';
      return `<${tag} class="anexo"><div class="mini">${m ? `<img src="${m.img}" alt=""${m.alta ? ' class="alta"' : ''}>` : esc((x.tipo || '?').toUpperCase())}</div>
        <div class="nome">${esc(x.nome)}<span>${esc(sub)}</span></div></${tag.split(' ')[0]}>`;
    }).join('')}</div>`;
  }

  // Lê o tamanho de cada miniatura para saber se é "alta" (print de celular)
  async function medir(minis) {
    await Promise.all(Object.values(minis).map((m) => new Promise((ok) => {
      const i = new Image();
      i.onload = () => { m.alta = i.naturalHeight > i.naturalWidth * 1.25; ok(); };
      i.onerror = ok;
      i.src = m.img;
    })));
    return minis;
  }

  // Arquivos que vão dentro do PDF. Passando de 20 MB, pergunta se leva os vídeos.
  const LIMITE = 20 * 1048576;
  async function escolherIncluidos(a) {
    const arqs = (a.anexos || []).filter((x) => x.tipo !== 'link');
    const total = arqs.reduce((s, x) => s + (x.tamanho || 0), 0);
    const videos = arqs.filter((x) => x.tipo && /^(mp4|mov|webm|3gp|avi|mkv|m4v|wmv)$/i.test(x.tipo));
    if (total <= LIMITE || !videos.length) return new Set(arqs.map((x) => x.id));
    const semVideos = total - videos.reduce((s, x) => s + (x.tamanho || 0), 0);
    const r = await dialogo({
      titulo: 'Relatório PDF com anexos',
      html: `<p>Os anexos somam <b>${tamanho(total)}</b>, dos quais <b>${tamanho(total - semVideos)}</b> são ${videos.length === 1 ? 'o vídeo' : `${videos.length} vídeos`}.</p>
        <p class="fraco">Um PDF grande pode não passar por e-mail ou WhatsApp. Sem os vídeos, fica com cerca de ${tamanho(semVideos)}.</p>`,
      botoes: [{ rotulo: 'Cancelar', valor: null }, { rotulo: `Com os vídeos (${tamanho(total)})`, valor: 'com' }, { rotulo: 'Sem os vídeos', valor: 'sem', classe: 'primario' }],
    });
    if (!r.valor) return null;
    const fora = new Set(r.valor === 'sem' ? videos.map((x) => x.id) : []);
    return new Set(arqs.filter((x) => !fora.has(x.id)).map((x) => x.id));
  }

  async function acao(a) {
    const incluidos = await escolherIncluidos(a);
    if (!incluidos) return null;
    const minis = (a.id && (a.anexos || []).length) ? await medir(await chamar('miniaturas', 'acao', a.id)) : {};
    const st = situacaoAcao(a.situacao);
    const tp = tipoAcao(a.tipo);
    const ds = denunciasDaAcao(a);
    const kg = M.volumeEmKg(a.resultado);
    const periodo = a.data ? `${dataBR(a.data)}${a.dataFim ? ' a ' + dataBR(a.dataFim) : ''}` : '';
    const linhas = [
      ['Tipo', etiqueta(tp.nome, tp.cor, tp.texto)],
      ['Situação', etiqueta(st.id, st.cor, st.texto)],
      periodo ? ['Período', esc(periodo)] : null,
      a.prazo ? ['Prazo', esc(dataBR(a.prazo)) + (prazoVencido(a) ? ' <span class="fraco">(vencido)</span>' : '')] : null,
      munsAcao(a).length ? ['Municípios', esc(munsAcao(a).join(', '))] : null,
      a.localidade ? ['Localidade', esc(a.localidade)] : null,
      culturasAcao(a).length ? ['Culturas', esc(culturasAcao(a).join(', '))] : null,
      (a.orgaos || []).length ? ['Órgãos', esc(a.orgaos.join(', '))] : null,
      (a.parceiros || []).length ? ['Parceiros', esc(a.parceiros.join(', '))] : null,
    ].filter(Boolean);
    const agora = new Date();
    const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8">
      <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
      <title>${esc(`Ação ${a.codigo} - ${a.titulo}`)}</title><style>${CSS}</style></head>
      <body style="--cor:${corAcao(a)}">
      <div class="topo">
        <div class="selo"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21.5c-4.6-1.7-8-6-8-11V5l8-3 8 3v5.5c0 5-3.4 9.3-8 11z"/><path d="M12 17v-5M12 12c0-2.5 1.8-4 4.5-4 0 2.6-1.9 4-4.5 4zM12 13.5c0-2-1.5-3.2-3.6-3.2 0 2 1.5 3.2 3.6 3.2z"/></svg></div>
        <div class="t"><small>APASSUL · Relatório de ação</small><h1>${esc(a.titulo || '(sem nome)')}</h1></div>
        <div class="codigo"><b>${esc(a.codigo)}</b><span>ação</span></div>
      </div>
      <div class="numeros">
        <div><small>Denúncias</small><b>${ds.length}</b></div>
        <div><small>Etapas</small><b>${(a.etapas || []).length}</b></div>
        <div><small>Apreendido</small><b>${kg ? esc(formatarKg(kg)) : '—'}</b></div>
        <div><small>Autuações</small><b>${esc((a.resultado || {}).autuacoes || '—')}</b></div>
        <div><small>Anexos</small><b>${(a.anexos || []).length}</b></div>
      </div>
      <dl class="ficha">${linhas.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
      <h2>Denúncias (${ds.length})</h2>${linhasDenuncias(a)}
      <h2>Linha do tempo</h2>${linhaDoTempo(a, minis, incluidos)}
      <h2>Resultado</h2>${resultado(a)}
      ${a.observacoes ? `<h2>Observações</h2><p class="texto">${esc(a.observacoes)}</p>` : ''}
      ${anexos(a, minis, incluidos)}
      <p class="rodape">Gerado em ${agora.toLocaleDateString('pt-BR')} às ${agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} por ${esc(usuario?.nome || '')}.</p>
      </body></html>`;
    const nome = `Ação ${String(a.codigo || '').replace('/', '-')} - ${a.titulo || 'relatório'}`.slice(0, 120);
    return chamar('gerarPdf', html, nome, { tipo: 'acao', id: a.id, anexos: [...incluidos] });
  }

  return { acao };
})();
