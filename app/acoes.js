/* global Modelo, M, $, $$, esc, norm, dataBR, hojeISO, chamar, ir, avisar, confirmar, cabecalho, chip, nomeDe, municipiosDe,
   denuncias, acoes, fichaAcao, ativosDe, ehAdmin, autocompletar, fonteMunicipios, municipioDoItem, Padronizar, pegar, pôr,
   ICONE, Vida, telaAnteriorAFicha */
'use strict';

// =====================================================================
//  AÇÕES DE COMBATE À PIRATARIA
//  Uma ação (investigação privada ou operação com órgãos públicos) junta várias denúncias.
// =====================================================================

const filtrosAcoes = { busca: '', tipo: '', situacao: '', ano: '', quem: '', cultura: '' };

const ICONE_PDF = '<svg class="icone" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M12 12v6M9.5 15.5 12 18l2.5-2.5"/></svg>';
const tipoAcao = (id) => M.TIPOS_ACAO.find((t) => t.id === id) || M.TIPOS_ACAO[1];
const situacaoAcao = (id) => M.SITUACAO_ACAO.find((s) => s.id === id) || M.SITUACAO_ACAO[0];
const chipSituacaoAcao = (id) => { const s = situacaoAcao(id); return `<span class="chip" style="background:${s.cor};color:${s.texto}"><span class="bolinha"></span>${esc(s.id)}</span>`; };
const situacaoCaso = (id) => M.SITUACAO_CASO.find((s) => s.id === id) || M.SITUACAO_CASO[0];
const chipCaso = (id) => { const s = situacaoCaso(id); return `<span class="chip" style="background:${s.cor};color:${s.texto}"><span class="bolinha"></span>${esc(s.id)}</span>`; };
const culturasAcao = (a) => a.culturas || [];
const quemDe = (a) => [...(a.orgaos || []), ...(a.parceiros || [])];
const denunciasDaAcao = (a) => (a.denuncias || []).map((id) => denuncias.find((d) => d.id === id)).filter(Boolean);
const acoesDaDenuncia = (id) => acoes.filter((a) => (a.denuncias || []).includes(id));
const prazoVencido = (a) => !!(a.prazo && a.prazo < hojeISO() && !['CONCLUÍDA', 'CANCELADA'].includes(a.situacao));
const munsAcao = (a) => (a.municipios || []).map((m) => Padronizar.rotuloMunicipio(m));

// Barra com a situação dos casos da ação (uma cor por situação) e "x de n finalizados"
const FINALIZADOS = ['FISCALIZADA', 'NÃO FISCALIZADA', 'DESCARTADA'];
function barraAndamento(a, grande = false) {
  const ds = denunciasDaAcao(a);
  if (!ds.length) return '<span class="fraco">sem denúncias</span>';
  const sit = (d) => (a.casos && a.casos[d.id] || {}).situacao || 'AGUARDANDO';
  const partes = M.SITUACAO_CASO.map((s) => [s, ds.filter((d) => sit(d) === s.id).length]).filter((x) => x[1]);
  const fin = ds.filter((d) => FINALIZADOS.includes(sit(d))).length;
  const dica = partes.map(([s, n]) => `${n} ${s.id.toLowerCase()}`).join(' · ');
  return `<div class="andamento ${grande ? 'grande' : ''}" title="${esc(dica)}">
    <div class="andamento-barra">${partes.map(([s, n]) => `<span style="width:${(n / ds.length) * 100}%;background:${s.cor}"></span>`).join('')}</div>
    <div class="andamento-texto"><b>${fin} de ${ds.length}</b> ${ds.length === 1 ? 'caso finalizado' : 'casos finalizados'}</div>
  </div>`;
}

function formatarKg(kg) {
  if (!kg) return '0 kg';
  if (kg >= 1000) return (kg / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' t';
  return Math.round(kg).toLocaleString('pt-BR') + ' kg';
}
// ---------------------------------------------------------------------
//  Lista de ações
// ---------------------------------------------------------------------
function textoBuscaAcao(a) {
  return norm([a.codigo, a.titulo, tipoAcao(a.tipo).nome, culturasAcao(a).join(' '), (a.etapas || []).map((e) => e.descricao).join(' '), a.situacao, quemDe(a).join(' '), munsAcao(a).join(' '), a.localidade,
    a.resultado?.apreensao, a.resultado?.descricao, a.observacoes, denunciasDaAcao(a).map((d) => d.protocolo + ' ' + nomeDe(d)).join(' ')].join(' '));
}

function filtrarAcoes() {
  const termos = norm(filtrosAcoes.busca).split(/\s+/).filter(Boolean);
  return acoes.filter((a) => {
    if (filtrosAcoes.tipo && a.tipo !== filtrosAcoes.tipo) return false;
    if (filtrosAcoes.situacao && a.situacao !== filtrosAcoes.situacao) return false;
    if (filtrosAcoes.ano && String(a.ano) !== filtrosAcoes.ano) return false;
    if (filtrosAcoes.quem && !quemDe(a).includes(filtrosAcoes.quem)) return false;
    if (filtrosAcoes.cultura && !(a.culturas || []).includes(filtrosAcoes.cultura)) return false;
    if (termos.length) { const t = textoBuscaAcao(a); if (!termos.every((x) => t.includes(x))) return false; }
    return true;
  }).sort((a, b) => (b.data || b.criadoEm || '').localeCompare(a.data || a.criadoEm || '') || (b.numero || 0) - (a.numero || 0));
}

// Cor própria de cada ação (pela ordem de criação, para ações vizinhas terem cores diferentes)
const CORES_ACAO = ['#0e9384', '#e8590c', '#d6336c', '#4c6ef5', '#2f9e44', '#f08c00', '#1098ad', '#ae3ec9', '#a1663a', '#e03131'];
function corAcao(a) {
  const ordem = acoes.slice().sort((x, y) => String(x.criadoEm || x.codigo || '').localeCompare(String(y.criadoEm || y.codigo || '')));
  const i = ordem.findIndex((x) => x.id === a.id);
  return CORES_ACAO[(i < 0 ? acoes.length : i) % CORES_ACAO.length];
}

function telaAcoes(p) {
  const anos = [...new Set(acoes.map((a) => a.ano).filter(Boolean))].sort((a, b) => b - a);
  const quem = [...new Set(acoes.flatMap(quemDe))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const opt = (v, r, sel) => `<option value="${esc(v)}" ${String(sel) === String(v) ? 'selected' : ''}>${esc(r)}</option>`;
  const atendidas = new Set(acoes.flatMap((a) => a.denuncias || [])).size;
  const kg = acoes.reduce((s, a) => s + M.volumeEmKg(a.resultado), 0);

  p.innerHTML = cabecalho('Ações de combate', `${acoes.length} ${acoes.length === 1 ? 'ação registrada' : 'ações registradas'} · ${atendidas} denúncia(s) atendida(s) · ${formatarKg(kg)} apreendidos`,
    `<button class="btn primario" id="a-nova">${ICONE.mais}Nova ação</button>`) + `
  <div class="conteudo">
    <div class="filtros">
      <div class="busca">${ICONE.busca}<input id="a-busca" class="entrada" placeholder="Buscar por nome, órgão, município, protocolo de denúncia, resultado…" value="${esc(filtrosAcoes.busca)}"></div>
      <select class="entrada" id="a-tipo"><option value="">Todos os tipos</option>${M.TIPOS_ACAO.map((t) => opt(t.id, t.nome, filtrosAcoes.tipo)).join('')}</select>
      <select class="entrada" id="a-situacao"><option value="">Todas as situações</option>${M.SITUACAO_ACAO.map((s) => `<option value="${esc(s.id)}" data-cor="${s.cor}" ${filtrosAcoes.situacao === s.id ? 'selected' : ''}>${esc(s.id)}</option>`).join('')}</select>
      <select class="entrada" id="a-ano"><option value="">Todos os anos</option>${anos.map((a) => opt(a, a, filtrosAcoes.ano)).join('')}</select>
      <select class="entrada" id="a-quem"><option value="">Qualquer órgão ou parceiro</option>${quem.map((q) => opt(q, q, filtrosAcoes.quem)).join('')}</select>
      <select class="entrada" id="a-cultura"><option value="">Todas as culturas</option>${M.CULTURAS_ACAO.map((c) => opt(c, c, filtrosAcoes.cultura)).join('')}</select>
      <button class="btn" id="a-limpar">Limpar</button>
    </div>
    <div class="cartao">
      <div class="tabela-caixa"><table class="tabela tabela-acoes"><thead><tr>
        <th>Ação</th><th>Nome</th><th>Participantes</th><th>Andamento dos casos</th><th>Situação</th>
      </tr></thead><tbody id="a-corpo"></tbody></table></div>
      <div class="rodape-tabela" id="a-rodape"></div>
    </div>
  </div>`;

  const desenhar = () => {
    const lista = filtrarAcoes();
    $('#a-corpo').innerHTML = lista.map((a) => {
      const muns = munsAcao(a);
      const linha2 = [
        culturasAcao(a).join(', '),
        muns.length ? muns[0].replace(/\s*\(.*\)$/, '').replace(/\/[A-Z]{2}$/, '') + (muns.length > 1 ? ` +${muns.length - 1}` : '') : '',
      ].filter(Boolean).map(esc).join(' · ');
      const prazo = a.prazo ? `<span class="${prazoVencido(a) ? 'prazo-vencido' : ''}">prazo ${dataBR(a.prazo).slice(0, 5)}${prazoVencido(a) ? ' · vencido' : ''}</span>` : '';
      return `<tr data-id="${esc(a.id)}" class="acao-colorida" style="--cor-acao:${corAcao(a)}">
        <td><div class="prot prot-acao">${esc(a.codigo)}</div><div class="fraco">${dataBR(a.data) || 'sem data'}</div></td>
        <td class="quebra"><div class="acao-nome">${esc(a.titulo)}</div><div class="fraco acao-sub">${[linha2, prazo].filter(Boolean).join(' · ')}</div></td>
        <td><div class="tipo-ponto t-${esc(a.tipo)}">${esc(tipoAcao(a.tipo).nome)}</div><div class="fraco quebra">${esc(quemDe(a).join(', ')) || '—'}</div></td>
        <td>${barraAndamento(a)}</td>
        <td>${chipSituacaoAcao(a.situacao)}</td>
      </tr>`;
    }).join('') || `<tr><td colspan="5"><div class="vazio">${acoes.length ? 'Nenhuma ação encontrada com esses filtros.' : 'Nenhuma ação registrada ainda. Clique em “Nova ação” para registrar a primeira investigação ou operação.'}</div></td></tr>`;
    $('#a-rodape').textContent = `${lista.length} de ${acoes.length} ações · clique numa linha para abrir`;
  };
  let espera;
  $('#a-busca').addEventListener('input', (e) => { filtrosAcoes.busca = e.target.value; clearTimeout(espera); espera = setTimeout(desenhar, 120); });
  [['#a-tipo', 'tipo'], ['#a-situacao', 'situacao'], ['#a-ano', 'ano'], ['#a-quem', 'quem'], ['#a-cultura', 'cultura']]
    .forEach(([sel, k]) => $(sel).addEventListener('change', (e) => { filtrosAcoes[k] = e.target.value; desenhar(); }));
  $('#a-limpar').onclick = () => { Object.keys(filtrosAcoes).forEach((k) => { filtrosAcoes[k] = ''; }); telaAcoes(p); };
  $('#a-nova').onclick = () => ir('acao', null);
  $('#a-corpo').addEventListener('click', (e) => { const tr = e.target.closest('tr[data-id]'); if (tr) ir('acao', tr.dataset.id); });
  desenhar();
}

// ---------------------------------------------------------------------
//  Ficha da ação (nova / editar)
// ---------------------------------------------------------------------
// param: id de uma ação existente, null (nova) ou { denuncias: [ids] } (nova já com denúncias)
function telaAcao(p, param) {
  const existente = typeof param === 'string' ? acoes.find((a) => a.id === param) : null;
  const nova = !existente;
  const a = nova ? M.novaAcao() : JSON.parse(JSON.stringify(existente));
  if (nova) {
    a.data = hojeISO();
    a.codigo = M.proximoCodigoAcao(acoes, a.ano);
    if (param && Array.isArray(param.denuncias)) {
      a.denuncias = param.denuncias.slice();
      // já traz os municípios das denúncias escolhidas
      for (const d of denunciasDaAcao(a)) for (const m of d.denunciado.municipios || []) if (!a.municipios.some((x) => x.ibge === m.ibge)) a.municipios.push({ ibge: m.ibge, nome: m.nome, uf: m.uf });
    }
  }
  if (!a.resultado) a.resultado = M.novaAcao().resultado;
  if (!a.casos || typeof a.casos !== 'object') a.casos = {};
  if (!Array.isArray(a.etapas)) a.etapas = [];
  if (!Array.isArray(a.culturas)) a.culturas = [];
  if (a.prazo === undefined) a.prazo = '';
  const garantirCaso = (id) => { if (!a.casos[id]) a.casos[id] = { situacao: 'AGUARDANDO', nota: '' }; return a.casos[id]; };
  a.denuncias.forEach(garantirCaso);
  // culturas das denúncias já trazidas (ação nova a partir de uma denúncia)
  if (nova) for (const d of denunciasDaAcao(a)) for (const c of culturasDe(d)) if (M.CULTURAS_ACAO.includes(c) && !a.culturas.includes(c)) a.culturas.push(c);
  fichaAcao = { a, original: existente, sujo: nova && !!(param && param.denuncias), nova, mudarSituacao: {} };
  const st = situacaoAcao(a.situacao);
  const orgaosOp = [...new Set([...ativosDe('orgaos'), ...a.orgaos])];
  const parceirosOp = [...new Set([...ativosDe('parceiros'), ...a.parceiros])];
  const campoA = (rotulo, caminho, { tipo = 'text', classe = '', dica, linhas, attrs = '' } = {}) => {
    const v = pegar(a, caminho) ?? '';
    const ctl = tipo === 'textarea' ? `<textarea data-a="${caminho}" rows="${linhas || 3}" ${attrs}>${esc(v)}</textarea>` : `<input data-a="${caminho}" type="${tipo}" value="${esc(v)}" ${attrs}>`;
    return `<label class="campo ${classe}"><span>${rotulo}</span>${ctl}${dica ? `<span class="dica">${dica}</span>` : ''}</label>`;
  };

  const chipsMarcar = (lista, nomes, marcados) => nomes.map((n) => `<label><input type="checkbox" data-lista="${lista}" value="${esc(n)}" ${marcados.includes(n) ? 'checked' : ''}>${esc(n)}</label>`).join('') || '<span class="fraco">Nenhum cadastrado.</span>';

  p.innerHTML = cabecalho(nova ? 'Nova ação' : esc(a.titulo),
    nova ? '' : `Ação ${esc(a.codigo)} · registrada em ${new Date(a.criadoEm).toLocaleDateString('pt-BR')}`,
    `${nova ? '' : `<button class="btn" id="ac-pdf" title="Relatório da ação em PDF, para enviar a um órgão ou à diretoria">${ICONE_PDF}Relatório PDF</button>`}<button class="btn" id="ac-voltar">${ICONE.voltar}Voltar</button>`) + `
  <div class="conteudo">
    <div class="ficha-acao" id="form-acao">
      <section class="cartao acao-topo acao-colorida" style="--cor-acao:${corAcao(a)}">
        <div class="acao-topo-linha">
          <div class="acao-codigo"><span>Ação</span><b>${esc(a.codigo)}</b></div>
          <select data-a="situacao" class="situacao-sel" id="ac-situacao" title="Situação da ação" style="background:${st.cor};color:${st.texto}">${M.SITUACAO_ACAO.map((s) => `<option value="${esc(s.id)}" data-cor="${s.cor}" ${s.id === a.situacao ? 'selected' : ''}>${esc(s.id)}</option>`).join('')}</select>
          <div class="segmentado" id="ac-tipo">${M.TIPOS_ACAO.map((t) => `<button type="button" data-tipo="${t.id}" class="${a.tipo === t.id ? 'ativo' : ''}">${esc(t.nome)}</button>`).join('')}</div>
        </div>
        <div class="acao-numeros" id="ac-resumo"></div>
      </section>

      <div class="acao-colunas">
      <div class="acao-principal">
      <section class="cartao"><h3>Denúncias <small id="ac-n-den"></small></h3><div class="corpo">
        <div class="busca" style="max-width:520px">${ICONE.busca}<input id="ac-den-busca" class="entrada" placeholder="Adicionar denúncia: protocolo, nome ou município…" autocomplete="off"></div>
        <div id="ac-den-lista" class="acao-denuncias"></div>
        <div id="ac-den-sugestoes"></div>
      </div></section>

      <section class="cartao"><h3>Linha do tempo <small id="ac-n-etapas"></small><button type="button" class="btn pequeno" id="ac-nova-etapa" style="margin-left:auto">${ICONE.mais}Registrar etapa</button></h3><div class="corpo">
        <div id="ac-etapas"></div>
      </div></section>

      <section class="cartao"><h3>Resultado</h3><div class="corpo grade g4">
        <label class="campo"><span>Volume apreendido</span><div class="entrada-com-botao"><input data-a="resultado.volume" value="${esc(a.resultado.volume)}" inputmode="decimal" placeholder="0">
          <select data-a="resultado.unidade" class="unidade-sel">${M.UNIDADES_VOLUME.map((u) => `<option ${u === a.resultado.unidade ? 'selected' : ''}>${u}</option>`).join('')}</select></div></label>
        ${campoA('Autuações', 'resultado.autuacoes', { tipo: 'number', attrs: 'min="0" step="1" placeholder="0"' })}
        ${campoA('O que foi apreendido', 'resultado.apreensao', { classe: 'ocupa2', attrs: 'placeholder="Ex.: sementes sem origem, big bags"' })}
        ${campoA('Descrição', 'resultado.descricao', { tipo: 'textarea', classe: 'ocupa-tudo', linhas: 2 })}
      </div></section>

      <section class="cartao"><h3>Anexos <small id="ac-n-anexos"></small></h3><div class="corpo" id="ac-anexos"></div></section>

      <section class="cartao"><h3>Observações</h3><div class="corpo">
        ${campoA('', 'observacoes', { tipo: 'textarea', linhas: 3 })}
      </div></section>

      ${nova ? '' : `<details class="cartao historico-acao"><summary>Histórico <small>${(a.historico || []).length}</small></summary><div class="corpo"><ul class="historico">${itensHistorico(a.historico)}</ul></div></details>`}

      <div class="barra-salvar">
        <button class="btn primario" id="ac-salvar">${ICONE.salvar}Salvar (Ctrl+S)</button>
        <button class="btn" id="ac-cancelar">Cancelar</button>
        <span class="estado ${fichaAcao.sujo ? 'sujo' : ''}" id="ac-estado">${nova ? 'Ainda não salva' : 'Sem alterações'}</span>
        ${nova || !ehAdmin() ? '' : '<button class="btn perigo" id="ac-excluir" style="margin-left:auto">Excluir</button>'}
      </div>
      </div>
      <aside class="acao-lado">
      <section class="cartao"><h3>Identificação</h3><div class="corpo grade g2">
        ${campoA('Nome da ação', 'titulo', { classe: 'ocupa-tudo', attrs: 'placeholder="Ex.: Operação Semente Segura IV" maxlength="160"' })}
        ${campoA('Início', 'data', { tipo: 'date' })}
        ${campoA('Término', 'dataFim', { tipo: 'date' })}
        ${campoA('Prazo', 'prazo', { tipo: 'date' })}
        ${campoA('Localidade', 'localidade', { attrs: 'placeholder="Distrito, linha, rodovia…"' })}
        <div class="campo ocupa-tudo"><span>Municípios</span>
          <div class="mun-caixa" id="ac-mun-caixa"><span id="ac-mun-chips"></span><input id="ac-mun-busca" placeholder="Digite e escolha na lista…" autocomplete="off"></div></div>
        <div class="campo ocupa-tudo"><span>Culturas</span><div class="alternavel" id="ac-culturas">
          ${M.CULTURAS.filter((c) => c.ativo !== false || a.culturas.includes(c.nome)).map((c) => c.nome).map((c) => `<label><input type="checkbox" data-cultura value="${esc(c)}" ${a.culturas.includes(c) ? 'checked' : ''}>${esc(c)}</label>`).join('')}
        </div></div>
      </div></section>

      <section class="cartao"><h3>Participantes</h3><div class="corpo grade">
        <div class="campo"><span>Órgãos</span><div class="alternavel" id="ac-orgaos">${chipsMarcar('orgaos', orgaosOp, a.orgaos)}</div></div>
        <div class="campo"><span>Parceiros</span><div class="alternavel" id="ac-parceiros">${chipsMarcar('parceiros', parceirosOp, a.parceiros)}</div></div>
        <div class="dica ocupa-tudo" id="ac-dica-quem"></div>
      </div></section>

      </aside>
      </div>
    </div>
  </div>`;

  if (!nova) fichaSobria($('#form-acao'));
  const marcarSujo = () => {
    fichaAcao.sujo = true;
    const e = $('#ac-estado');
    e.textContent = 'Alterações não salvas';
    e.classList.add('sujo');
  };

  // ---- campos simples ----
  $('#form-acao').addEventListener('input', (e) => {
    const el = e.target;
    if (el.dataset.a) {
      pôr(a, el.dataset.a, el.value);
      if (el.dataset.a === 'situacao') { const s = situacaoAcao(el.value); el.style.background = s.cor; el.style.color = s.texto; }
      marcarSujo(); resumo();
    } else if (el.dataset.lista) {
      const l = a[el.dataset.lista];
      if (el.checked && !l.includes(el.value)) l.push(el.value);
      if (!el.checked) l.splice(l.indexOf(el.value), 1);
      marcarSujo(); dicaQuem(); resumo();
    } else if (el.hasAttribute('data-cultura')) {
      if (el.checked && !a.culturas.includes(el.value)) a.culturas.push(el.value);
      if (!el.checked) a.culturas = a.culturas.filter((c) => c !== el.value);
      marcarSujo();
    }
  });
  // situação de cada caso: pergunta se a situação da denúncia também deve mudar
  $('#form-acao').addEventListener('change', async (e) => {
    const el = e.target;
    if (!el.dataset.caso) return;
    const id = el.dataset.caso;
    garantirCaso(id).situacao = el.value;
    delete fichaAcao.mudarSituacao[id];
    marcarSujo();
    const sc = situacaoCaso(el.value);
    const d = denuncias.find((x) => x.id === id);
    el.style.background = sc.cor; el.style.color = sc.texto;
    if (d && sc.status && d.status !== sc.status) {
      const ok = await confirmar('Mudar a situação da denúncia também?',
        `O caso <b>${esc(d.protocolo)}</b> ficou <b>${esc(sc.id)}</b> nesta ação.<br>Mudar também a situação da denúncia de ${chip(d.status)} para ${chip(sc.status)}?<br><span class="fraco">A mudança é gravada quando você salvar a ação.</span>`,
        `Mudar para ${sc.status}`);
      if (ok && fichaAcao) fichaAcao.mudarSituacao[id] = sc.status;
    }
    if (fichaAcao) { desenharDenuncias(); resumo(); }
  });
  $$('#ac-tipo button').forEach((b) => b.addEventListener('click', () => {
    if (a.tipo === b.dataset.tipo) return;
    a.tipo = b.dataset.tipo;
    $$('#ac-tipo button').forEach((x) => x.classList.toggle('ativo', x === b));
    marcarSujo(); dicaQuem(); resumo();
  }));
  const dicaQuem = () => {
    const el = $('#ac-dica-quem');
    el.classList.remove('aviso-campo');
    if (a.tipo === 'orgao' && !a.orgaos.length) { el.textContent = 'Marque o órgão (ou os órgãos) que participou desta operação.'; el.classList.add('aviso-campo'); }
    else el.textContent = '';
    el.hidden = !el.textContent;
  };

  // ---- municípios ----
  const desenharMunicipios = () => {
    $('#ac-mun-chips').innerHTML = a.municipios.map((m, i) => `<span class="chip-mun">${esc(Padronizar.rotuloMunicipio(m))}<button type="button" data-tirar="${i}" title="Remover">×</button></span>`).join('');
    $$('#ac-mun-chips [data-tirar]').forEach((b) => b.addEventListener('click', () => { a.municipios.splice(+b.dataset.tirar, 1); marcarSujo(); desenharMunicipios(); sugestoes(); }));
  };
  autocompletar($('#ac-mun-busca'), {
    fonte: fonteMunicipios, destacarPrimeiro: true, vazio: 'Nenhum município com esse nome',
    aoEscolher: (item) => {
      const m = municipioDoItem(item);
      if (!a.municipios.some((x) => x.ibge === m.ibge)) a.municipios.push(m);
      $('#ac-mun-busca').value = '';
      marcarSujo(); desenharMunicipios(); sugestoes();
    },
  });
  $('#ac-mun-busca').addEventListener('keydown', (e) => {
    if (e.key === 'Backspace' && !e.target.value && a.municipios.length) { a.municipios.pop(); marcarSujo(); desenharMunicipios(); sugestoes(); }
  });
  $('#ac-mun-caixa').addEventListener('click', (e) => { if (e.target.id === 'ac-mun-caixa') $('#ac-mun-busca').focus(); });

  // ---- denúncias atendidas ----
  const buscaDen = denuncias.map((d) => ({ d, n: norm([d.protocolo, nomeDe(d), d.denunciado.empresa, d.denunciado.municipio, d.denunciado.cnpj, d.denunciado.cpf].join(' ')) }));
  const adicionarDenuncia = (id) => {
    if (a.denuncias.includes(id)) return;
    a.denuncias.push(id);
    garantirCaso(id);
    const d = denuncias.find((x) => x.id === id);
    for (const m of d?.denunciado.municipios || []) if (!a.municipios.some((x) => x.ibge === m.ibge)) a.municipios.push({ ibge: m.ibge, nome: m.nome, uf: m.uf });
    marcarSujo(); desenharMunicipios(); desenharDenuncias(); resumo();
  };
  autocompletar($('#ac-den-busca'), {
    destacarPrimeiro: true, vazio: 'Nenhuma denúncia encontrada',
    fonte: (termo) => {
      if (!termo) return [];
      const t = termo.split(/\s+/).filter(Boolean);
      return buscaDen.filter((x) => !a.denuncias.includes(x.d.id) && t.every((p) => x.n.includes(p)))
        .sort((x, y) => (y.d.numero || 0) - (x.d.numero || 0)).slice(0, 12)
        .map((x) => ({ valor: x.d.protocolo, rotulo: `${x.d.protocolo} · ${nomeDe(x.d)}`, sub: x.d.status, id: x.d.id }));
    },
    aoEscolher: (item) => { $('#ac-den-busca').value = ''; adicionarDenuncia(item.id); },
  });
  const desenharDenuncias = () => {
    const ds = denunciasDaAcao(a);
    $('#ac-n-den').textContent = ds.length || '';
    $('#ac-den-lista').innerHTML = ds.length
      ? ds.map((d) => {
        const c = garantirCaso(d.id);
        const sc = situacaoCaso(c.situacao);
        const vai = fichaAcao.mudarSituacao[d.id];
        return `<div class="acao-den" data-id="${esc(d.id)}">
          <span class="prot">${esc(d.protocolo)}</span>${chip(d.status)}
          <span class="nome quebra">${esc(nomeDe(d))}${d.denunciado.municipio ? `<span class="fraco"> · ${esc(d.denunciado.municipio)}</span>` : ''}${vai ? `<span class="marcador aviso" title="Será gravado ao salvar a ação">denúncia → ${esc(vai)} ao salvar</span>` : ''}</span>
          <select class="caso-sel" data-caso="${esc(d.id)}" title="Situação deste caso na ação" style="background:${sc.cor};color:${sc.texto}">${M.SITUACAO_CASO.map((s) => `<option value="${esc(s.id)}" data-cor="${s.cor}" ${s.id === c.situacao ? 'selected' : ''}>${esc(s.id)}</option>`).join('')}</select>
          <button type="button" class="btn pequeno" data-abrir="${esc(d.id)}">Abrir</button>
          <button type="button" class="btn pequeno perigo" data-tirar="${esc(d.id)}" title="Tirar da ação">×</button>
        </div>`;
      }).join('')
      : '<div class="vazio pequeno">Nenhuma denúncia ainda.</div>';
    $$('#ac-den-lista [data-tirar]').forEach((b) => b.addEventListener('click', async () => {
      const id = b.dataset.tirar;
      const d = denuncias.find((x) => x.id === id);
      const emEtapas = a.etapas.filter((e) => e.denuncias.includes(id)).length;
      if (emEtapas && !(await confirmar(`Tirar ${esc(d ? d.protocolo : 'a denúncia')} da ação?`, `Ela aparece em ${emEtapas} etapa(s) da linha do tempo e sai delas também. O que já foi para o histórico da denúncia continua lá.`, 'Tirar', true))) return;
      a.denuncias = a.denuncias.filter((x) => x !== id);
      delete a.casos[id];
      delete fichaAcao.mudarSituacao[id];
      a.etapas.forEach((e) => { e.denuncias = e.denuncias.filter((x) => x !== id); });
      marcarSujo(); desenharDenuncias(); desenharEtapas(); resumo();
    }));
    $$('#ac-den-lista [data-abrir]').forEach((b) => b.addEventListener('click', () => ir('ficha', b.dataset.abrir)));
    sugestoes();
  };
  // Denúncias em aberto nos mesmos municípios, que ainda não estão na ação.
  // Fica embaixo da lista, recolhida; abre e fecha clicando no título (lembra a última escolha).
  const sugestoes = () => {
    const caixa = $('#ac-den-sugestoes');
    if (!caixa) return;
    const chaves = new Set(a.municipios.map((m) => 'ibge:' + m.ibge));
    const lista = chaves.size ? denuncias.filter((d) => !a.denuncias.includes(d.id) && M.STATUS_ABERTOS.includes(d.status) && municipiosDe(d).some((m) => chaves.has(m.chave)))
      .sort((x, y) => (y.numero || 0) - (x.numero || 0)) : [];
    const max = 60;
    const aberta = localStorage.getItem('sugestoesAbertas') === '1';
    caixa.innerHTML = lista.length ? `<details class="acao-sugestoes" ${aberta ? 'open' : ''}><summary class="titulo-sug">Denúncias em aberto nestes municípios <small>${lista.length}</small></summary>
      <div class="sug-lista">${lista.slice(0, max).map((d) => `<div class="acao-den sugerida"><span class="prot">${esc(d.protocolo)}</span>${chip(d.status)}<span class="nome quebra">${esc(nomeDe(d))}<span class="fraco"> · ${esc(d.denunciado.municipio)}</span></span><button type="button" class="btn pequeno" data-por="${esc(d.id)}">${ICONE.mais}Incluir</button></div>`).join('')}</div>
      ${lista.length > max ? `<div class="fraco" style="padding:4px 2px">e mais ${lista.length - max}… use a busca acima.</div>` : ''}</details>` : '';
    const det = $('details', caixa);
    if (det) det.addEventListener('toggle', () => localStorage.setItem('sugestoesAbertas', det.open ? '1' : '0'));
    $$('[data-por]', caixa).forEach((b) => b.addEventListener('click', () => adicionarDenuncia(b.dataset.por)));
  };

  // ---- linha do tempo (etapas) ----
  let etapaDestacada = null; // a clicada; sem clique, a mais recente
  const ordenarEtapas = () => a.etapas.sort((x, y) => (x.data || '9999').localeCompare(y.data || '9999'));
  const desenharEtapas = () => {
    ordenarEtapas();
    $('#ac-n-etapas').textContent = a.etapas.length || '';
    const total = a.denuncias.length;
    $('#ac-etapas').innerHTML = a.etapas.length ? `<ol class="linha-tempo">${a.etapas.map((e, i) => {
      const ds = e.denuncias.map((id) => denuncias.find((d) => d.id === id)).filter(Boolean);
      const todas = total && ds.length === total;
      return `<li style="--i:${Math.min(i, 12)}" data-etapa="${esc(e.id)}">
        <span class="lt-ponto"></span>
        <div class="lt-cabeca"><time>${e.data ? dataBR(e.data) : 'sem data'}</time>${e.quem ? `<span class="marcador destaque">${esc(e.quem)}</span>` : ''}
          <span class="lt-botoes"><button type="button" class="btn pequeno" data-editar-etapa="${esc(e.id)}">Editar</button><button type="button" class="btn pequeno perigo" data-tirar-etapa="${esc(e.id)}" title="Apagar etapa">×</button></span></div>
        <div class="lt-texto">${esc(e.descricao)}</div>
        ${tirinhaEtapa(a, e)}
        <div class="lt-dens">${todas ? `<span class="fraco">Todas as ${total} denúncias da ação</span>` : ds.length ? ds.map((d) => `<span class="marcador" title="${esc(nomeDe(d))}">${esc(d.protocolo)}</span>`).join(' ') : '<span class="fraco">Nenhuma denúncia marcada</span>'}</div>
      </li>`;
    }).join('')}</ol>` : '<div class="vazio pequeno">Nenhuma etapa ainda.</div>';
    resumo();
    ligarTirinhas($('#ac-etapas'));
    ligarDestaqueEtapas($('#ac-etapas .linha-tempo'), etapaDestacada, (id) => { etapaDestacada = id; });
    $$('[data-editar-etapa]', $('#ac-etapas')).forEach((b) => b.addEventListener('click', () => editarEtapa(a.etapas.find((x) => x.id === b.dataset.editarEtapa))));
    $$('[data-tirar-etapa]', $('#ac-etapas')).forEach((b) => b.addEventListener('click', async () => {
      const e = a.etapas.find((x) => x.id === b.dataset.tirarEtapa);
      if (!(await confirmar('Apagar esta etapa?', `“${esc(e.descricao)}” sai da linha do tempo da ação ao salvar. O que já foi para o histórico das denúncias continua lá.`, 'Apagar', true))) return;
      a.etapas = a.etapas.filter((x) => x !== e);
      marcarSujo(); desenharEtapas();
    }));
  };
  const editarEtapa = async (etapa) => {
    const nova = !etapa;
    const e = etapa || { id: 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), data: hojeISO(), descricao: '', quem: '', denuncias: a.denuncias.slice() };
    const quem = [...new Set([...quemDe(a), ...ativosDe('orgaos'), ...ativosDe('parceiros'), ...(e.quem ? [e.quem] : [])])];
    const ds = denunciasDaAcao(a);
    const jaAnexados = nova ? [] : (a.anexos || []).filter((x) => x.etapa === e.id);
    const pend = []; // arquivos e links escolhidos; só são gravados ao registrar a etapa
    const linkOk = (u) => /^(https?:\/\/)?[^\s/]+\.[^\s]{2,}/i.test(u);
    const prom = dialogo({
      titulo: nova ? 'Registrar etapa' : 'Editar etapa',
      largura: 620,
      html: `<div class="grade g3">
          <label class="campo"><span>Data</span><input type="date" name="data" value="${esc(e.data)}"></label>
          <label class="campo ocupa2"><span>Com quem</span><select name="quem"><option value="">— (equipe APASSUL)</option>${quem.map((q) => `<option ${q === e.quem ? 'selected' : ''}>${esc(q)}</option>`).join('')}</select></label>
          <label class="campo ocupa-tudo"><span>O que foi feito</span><textarea name="descricao" rows="3" maxlength="1000" placeholder="Ex.: Enviado ofício à SEAPI com os 4 casos; fiscalização em campo; retorno do MAPA…">${esc(e.descricao)}</textarea></label>
        </div>
        <div class="campo" style="margin-top:12px"><span>Denúncias que fizeram parte desta etapa</span>
          ${ds.length ? `<div class="etapa-dens">${ds.map((d) => `<label><input type="checkbox" name="den:${esc(d.id)}" ${e.denuncias.includes(d.id) ? 'checked' : ''}><b>${esc(d.protocolo)}</b> ${esc(nomeDe(d))}</label>`).join('')}</div>` : '<div class="fraco">A ação ainda não tem denúncias. A etapa fica só na ação.</div>'}
        </div>
        <div class="campo" style="margin-top:12px"><span>Anexos desta etapa</span>
          ${!a.id ? '<div class="fraco">Disponível depois de salvar a ação.</div>' : `<div class="etapa-anexos" id="et-anexos" hidden></div>
          <div class="etapa-anexos-botoes"><button type="button" class="btn pequeno" id="et-arq">${ICONE.mais}Anexar arquivo</button>
            <input class="entrada" id="et-link" name="link" data-enter-proprio placeholder="Colar um link (e-mail, site…) e Enter" autocomplete="off"></div>
          <span class="dica">Também dá para arrastar arquivos para esta janela ou colar um print (Ctrl+V).</span>`}
        </div>`,
      botoes: [{ rotulo: 'Cancelar', valor: false }, { rotulo: nova ? 'Registrar' : 'Guardar', valor: true, classe: 'primario' }],
      validar: (c) => (!String(c.descricao || '').trim() ? 'Escreva o que foi feito nesta etapa.'
        : String(c.link || '').trim() && !linkOk(String(c.link).trim()) ? 'O link no campo de anexos não parece válido (ex.: https://…).' : ''),
    });
    const caixaEt = $('#et-anexos');
    let soltarColar = () => {};
    if (caixaEt) {
      const desenharPend = () => {
        caixaEt.innerHTML = [
          ...jaAnexados.map((x) => `<span class="et-anexo ja" title="Já anexado"><b>${esc(x.nome)}</b></span>`),
          ...pend.map((p, i) => `<span class="et-anexo">${p.img ? `<img src="${p.img}" alt="">` : ''}<b>${esc(p.nome || p.url)}</b><button type="button" data-tirar-pend="${i}" title="Tirar">×</button></span>`),
        ].join('');
        caixaEt.hidden = !jaAnexados.length && !pend.length;
        $$('[data-tirar-pend]', caixaEt).forEach((b) => b.addEventListener('click', () => {
          const p = pend.splice(+b.dataset.tirarPend, 1)[0];
          if (p.img) URL.revokeObjectURL(p.img);
          desenharPend();
        }));
      };
      const ehImagem = (nome) => /\.(png|jpe?g|gif|webp|bmp)$/i.test(nome);
      const juntar = async (arquivos) => {
        for (const f of arquivos) {
          if (f.size > Anexos.LIMITE) { avisar(`Não anexado (passa de 50 MB): ${f.name}`, true); continue; }
          let nome = f.name || 'print';
          if (/^image\.(png|jpe?g|gif|webp)$/i.test(nome)) {
            const h = new Date(); const z = (n) => String(n).padStart(2, '0');
            nome = `Print ${z(h.getDate())}-${z(h.getMonth() + 1)}-${h.getFullYear()} ${z(h.getHours())}h${z(h.getMinutes())}m${z(h.getSeconds())}.${nome.split('.').pop().toLowerCase()}`;
          }
          pend.push({ nome, bytes: new Uint8Array(await f.arrayBuffer()), img: ehImagem(nome) ? URL.createObjectURL(f) : '' });
        }
        desenharPend();
      };
      $('#et-arq').addEventListener('click', async (ev) => {
        const b = ev.currentTarget;
        b.disabled = true;
        try {
          const r = await chamar('escolherArquivos');
          if (r.grandes.length) avisar(`Não anexado (passa de 50 MB): ${r.grandes.join(', ')}`, true);
          for (const x of r.arquivos) pend.push({ nome: x.nome, bytes: x.bytes, img: ehImagem(x.nome) ? URL.createObjectURL(new Blob([x.bytes])) : '' });
          desenharPend();
        } catch (err) { avisar(err.message, true); } finally { b.disabled = false; }
      });
      const link = $('#et-link');
      link.addEventListener('keydown', (ev) => {
        if (ev.key !== 'Enter') return;
        ev.preventDefault();
        const u = link.value.trim();
        if (!u) return;
        if (!linkOk(u)) { avisar('Cole um link válido (ex.: https://…).', true); return; }
        pend.push({ url: u }); link.value = '';
        desenharPend();
      });
      const janelaEt = caixaEt.closest('.dialogo');
      janelaEt.addEventListener('dragover', (ev) => { ev.preventDefault(); janelaEt.classList.add('arrastando'); });
      janelaEt.addEventListener('dragleave', (ev) => { if (!janelaEt.contains(ev.relatedTarget)) janelaEt.classList.remove('arrastando'); });
      janelaEt.addEventListener('drop', (ev) => { ev.preventDefault(); janelaEt.classList.remove('arrastando'); juntar([...ev.dataTransfer.files]); });
      const colar = (ev) => {
        const arquivos = [...(ev.clipboardData?.files || [])];
        if (!arquivos.length) return;
        ev.preventDefault();
        juntar(arquivos);
      };
      document.addEventListener('paste', colar);
      soltarColar = () => document.removeEventListener('paste', colar);
      desenharPend();
    }
    const r = await prom;
    soltarColar();
    pend.forEach((p) => p.img && URL.revokeObjectURL(p.img));
    if (!r.valor || !fichaAcao) return;
    e.data = r.campos.data || '';
    e.quem = r.campos.quem || '';
    e.descricao = String(r.campos.descricao).trim();
    e.denuncias = ds.filter((d) => r.campos['den:' + d.id]).map((d) => d.id);
    if (nova) a.etapas.push(e);
    marcarSujo(); desenharEtapas();
    // anexos da etapa: gravados na hora (como os outros anexos); a etapa vai junto ao salvar a ação
    const arqs = pend.filter((p) => p.bytes);
    const links = [...pend.filter((p) => p.url).map((p) => p.url), ...(String(r.campos.link || '').trim() ? [String(r.campos.link).trim()] : [])];
    if (!a.id || (!arqs.length && !links.length)) return;
    try {
      let reg = null;
      if (arqs.length) {
        const res = await chamar('anexarDados', 'acao', a.id, arqs.map((p) => ({ nome: p.nome, bytes: p.bytes })), e.id);
        if (res.grandes?.length) avisar(`Não anexado (passa de 50 MB): ${res.grandes.join(', ')}`, true);
        reg = res.dono;
      }
      for (const u of links) reg = (await chamar('anexarLink', 'acao', a.id, { url: u, etapa: e.id })).dono;
      if (!fichaAcao || !reg) return;
      a.anexos = reg.anexos; a.historico = reg.historico;
      atualizarNaLista(reg);
      desenharAnexos(); desenharEtapas();
      const n = arqs.length + links.length;
      avisar(`${n === 1 ? 'Anexo guardado' : n + ' anexos guardados'} na etapa. Salve a ação para registrar a etapa.`);
      Vida.som('salvo');
    } catch (err) { avisar(err.message, true); }
  };
  $('#ac-nova-etapa').onclick = () => editarEtapa(null);

  // ---- anexos ----
  const desenharAnexos = () => {
    const caixa = $('#ac-anexos');
    $('#ac-n-anexos').textContent = (a.anexos || []).length || '';
    if (nova) {
      caixa.innerHTML = '<div class="vazio pequeno">Disponível depois de salvar a ação.</div>';
      return;
    }
    Anexos.montar(caixa, { tipo: 'acao', id: a.id, anexos: a.anexos || [], get etapas() { return a.etapas; }, nome: 'ação' }, (reg) => {
      a.anexos = reg.anexos; a.historico = reg.historico;
      atualizarNaLista(reg);
      $('#ac-n-anexos').textContent = (a.anexos || []).length || '';
      resumo();
      desenharEtapas();
    });
  };
  // anexos são gravados na hora: atualiza a cópia da lista sem mexer no que está sendo editado
  const atualizarNaLista = (salva) => {
    const i = acoes.findIndex((x) => x.id === salva.id);
    if (i >= 0) acoes[i] = { ...acoes[i], anexos: salva.anexos, historico: salva.historico, atualizadoEm: salva.atualizadoEm };
    if (fichaAcao?.original) { fichaAcao.original.anexos = salva.anexos; }
  };

  // ---- números do topo ----
  const resumo = () => {
    const kg = M.volumeEmKg(a.resultado);
    const venc = prazoVencido(a);
    const dias = a.prazo ? Math.round((new Date(a.prazo) - new Date(hojeISO())) / 86400000) : null;
    const num = (rot, val, extra = '') => `<div class="acao-num ${extra}"><span>${rot}</span><b>${val}</b></div>`;
    $('#ac-resumo').innerHTML = `
      <div class="acao-num andamento-num"><span>Andamento</span>${barraAndamento(a, true)}</div>
      ${num('Prazo', a.prazo ? `${dataBR(a.prazo)}<small>${venc ? 'vencido' : dias === 0 ? 'hoje' : dias > 0 && !['CONCLUÍDA', 'CANCELADA'].includes(a.situacao) ? `faltam ${dias} dia${dias === 1 ? '' : 's'}` : ''}</small>` : '—', venc ? 'alerta' : '')}
      ${num('Etapas', a.etapas.length)}
      ${num('Apreendido', kg ? formatarKg(kg) : '—')}
      ${num('Anexos', (a.anexos || []).length)}`;
  };

  // ---- botões ----
  $('#ac-salvar').onclick = salvarAcao;
  $('#ac-cancelar').onclick = async () => {
    if (fichaAcao.sujo && !(await confirmar('Descartar alterações?', 'As alterações feitas nesta ação serão perdidas.', 'Descartar', true))) return;
    fichaAcao.sujo = false;
    if (nova) ir('acoes'); else ir('acao', a.id);
  };
  $('#ac-voltar').onclick = () => ir('acoes');
  if ($('#ac-pdf')) $('#ac-pdf').onclick = (e) => {
    if (fichaAcao.sujo) { avisar('Salve ou cancele as alterações antes de gerar o relatório.', true); return; }
    ocupado(e.currentTarget, async () => {
      try { if (await Relatorio.acao(a)) avisar('Relatório salvo.'); } catch (err) { avisar(err.message, true); }
    });
  };
  if ($('#ac-excluir')) $('#ac-excluir').onclick = async () => {
    if (!(await confirmar(`Excluir a ação ${esc(a.codigo)}?`, 'Ela sai da lista. As denúncias continuam como estão. Uma cópia de segurança é feita antes, e o registro fica guardado na lixeira interna do banco.', 'Excluir', true))) return;
    try {
      await chamar('excluirAcao', a.id);
      fichaAcao.sujo = false;
      acoes = await chamar('listarAcoes');
      $('#nav-acoes').textContent = acoes.length;
      avisar('Ação excluída.');
      ir('acoes');
    } catch (err) { avisar(err.message, true); }
  };

  desenharMunicipios();
  desenharDenuncias();
  desenharEtapas();
  desenharAnexos();
  dicaQuem();
  resumo();
  if (nova) $('[data-a="titulo"]').focus();
}

async function salvarAcao() {
  if (!fichaAcao) return;
  const a = fichaAcao.a;
  if (!String(a.titulo || '').trim()) {
    avisar('Dê um nome para a ação (ex.: Operação Semente Segura IV).', true);
    $('[data-a="titulo"]')?.focus();
    return;
  }
  if (a.dataFim && a.data && a.dataFim < a.data) return avisar('A data de término está antes da data de início.', true);
  const btn = $('#ac-salvar');
  if (!btn || btn.disabled) return;
  btn.disabled = true;
  btn.classList.add('carregando');
  try {
    const r = await chamar('salvarAcao', a, fichaAcao.mudarSituacao);
    const salva = r.acao;
    for (const d of r.denuncias || []) {
      const j = denuncias.findIndex((x) => x.id === d.id);
      if (j >= 0) denuncias[j] = d;
    }
    if ((r.denuncias || []).length) ligacoesIdx = null;
    const i = acoes.findIndex((x) => x.id === salva.id);
    if (i >= 0) acoes[i] = salva; else acoes.push(salva);
    $('#nav-acoes').textContent = acoes.length;
    const nova = fichaAcao.nova;
    fichaAcao.sujo = false;
    const mudaram = Object.keys(fichaAcao.mudarSituacao).length;
    if (nova) { avisar(`Ação ${salva.codigo} registrada. Agora você pode anexar fotos e documentos.`); Vida.som('protocolada'); }
    else { avisar(mudaram ? `Alterações salvas. Situação atualizada em ${mudaram} denúncia(s).` : 'Alterações salvas.'); Vida.som('salvo'); }
    ir('acao', salva.id);
  } catch (err) {
    avisar(err.message, true);
  } finally {
    if (btn.isConnected) { btn.disabled = false; btn.classList.remove('carregando'); }
  }
}

// ---------------------------------------------------------------------
//  Na ficha da denúncia: cartão com as ações em que ela está
// ---------------------------------------------------------------------
function cartaoAcoesDaDenuncia(d) {
  if (!d.id) return '';
  const lista = acoesDaDenuncia(d.id);
  return `<section class="cartao"><h3>Ações de combate <small>${lista.length || ''}</small></h3><div class="corpo">
    ${lista.length ? lista.map((a) => `<div class="ligacao" data-acao="${esc(a.id)}"><div class="l1"><b>${esc(a.codigo)}</b>${chipCaso((a.casos && a.casos[d.id] || {}).situacao)}</div><div class="l2">${esc(a.titulo)} · ${esc(tipoAcao(a.tipo).nome)}${a.data ? ' · ' + dataBR(a.data) : ''}</div></div>`).join('')
      : '<div class="vazio" style="padding:6px">Esta denúncia ainda não está em nenhuma ação.</div>'}
    <button class="btn pequeno" type="button" id="btn-nova-acao-den" style="margin-top:8px">${ICONE.mais}Nova ação com esta denúncia</button>
  </div></section>`;
}
// Miniaturas dos anexos de uma etapa (linha do tempo da ação e da denúncia)
function tirinhaEtapa(a, e) {
  const xs = (a.anexos || []).filter((x) => x.etapa === e.id);
  if (!xs.length) return '';
  return `<div class="lt-anexos">${xs.map((x) => `<button type="button" class="lt-anexo" data-tira-acao="${esc(a.id)}" data-tira-etapa="${esc(e.id)}" data-tira-anexo="${esc(x.id)}" title="${esc(x.nome)}"><span>${esc(x.tipo === 'link' ? 'LINK' : (x.tipo || '?').toUpperCase())}</span></button>`).join('')}</div>`;
}
const pintarTirinha = (b, img) => { b.innerHTML = `<img src="${esc(img)}" alt="">`; b.classList.add('com-img'); };
function ligarTirinhas(raiz) {
  const botoes = $$('[data-tira-anexo]', raiz);
  for (const id of new Set(botoes.map((b) => b.dataset.tiraAcao))) {
    chamar('miniaturas', 'acao', id).then((m) => {
      m = m || {};
      botoes.filter((b) => b.dataset.tiraAcao === id && m[b.dataset.tiraAnexo]).forEach((b) => pintarTirinha(b, m[b.dataset.tiraAnexo].img));
      const acao = (fichaAcao && fichaAcao.a && fichaAcao.a.id === id ? fichaAcao.a : null) || acoes.find((x) => x.id === id);
      const faltam = new Set(botoes.filter((b) => b.dataset.tiraAcao === id && !m[b.dataset.tiraAnexo]).map((b) => b.dataset.tiraAnexo));
      if (acao && faltam.size) Anexos.miniaturasQueFaltam({ tipo: 'acao', id, anexos: acao.anexos || [] }, (acao.anexos || []).filter((x) => faltam.has(x.id)));
    }).catch(() => {});
  }
  botoes.forEach((b) => b.addEventListener('click', async (ev) => {
    ev.stopPropagation();
    const acao = (fichaAcao && fichaAcao.a && fichaAcao.a.id === b.dataset.tiraAcao ? fichaAcao.a : null) || acoes.find((x) => x.id === b.dataset.tiraAcao);
    if (!acao) return;
    const lista = (acao.anexos || []).filter((x) => x.etapa === b.dataset.tiraEtapa);
    let minis = {};
    try { minis = await chamar('miniaturas', 'acao', acao.id) || {}; } catch { /* sem miniaturas */ }
    Anexos.abrir({ tipo: 'acao', id: acao.id, anexos: lista, nome: 'ação' }, minis, b.dataset.tiraAnexo);
  }));
}
// Anexos das etapas das ações em que a denúncia foi marcada: aparecem também na ficha
// da denúncia (o mesmo arquivo, guardado na ação; para remover, é na ação)
function anexosDasAcoesDenuncia(d) {
  if (!d.id) return '';
  const itens = acoesDaDenuncia(d.id).flatMap((a) => (a.etapas || []).filter((e) => (e.denuncias || []).includes(d.id))
    .flatMap((e) => (a.anexos || []).filter((x) => x.etapa === e.id).map((x) => ({ a, e, x }))));
  if (!itens.length) return '';
  return `<div class="anexos-acoes"><div class="anexos-acoes-titulo">Das etapas das ações <small>${itens.length}</small></div>
    <div class="anexos-grade">${itens.map(({ a, e, x }) => `<div class="anexo-card anexo-da-acao" title="Anexo registrado na Ação ${esc(a.codigo)}. Para remover, abra a ação.">
      <button type="button" class="anexo-mini" data-tira-acao="${esc(a.id)}" data-tira-etapa="${esc(e.id)}" data-tira-anexo="${esc(x.id)}"><span class="anexo-sem-mini">${esc(x.tipo === 'link' ? 'LINK' : (x.tipo || '?').toUpperCase())}</span></button>
      <div class="anexo-rodape"><b title="${esc(x.tipo === 'link' ? x.url : x.nome)}">${esc(x.nome)}</b><span><em class="anexo-etapa" data-acao="${esc(a.id)}" style="cursor:pointer">Ação ${esc(a.codigo)} · Etapa ${e.data ? dataBR(e.data) : 'sem data'}</em></span></div>
    </div>`).join('')}</div></div>`;
}

// miniatura que acabou de ficar pronta (feita pela grade de anexos)
document.addEventListener('anexo-miniatura', (ev) => $$(`[data-tira-anexo="${ev.detail.id}"]`).forEach((b) => pintarTirinha(b, ev.detail.img)));

// Abas da linha do tempo: "Todas" (conjunta, por data) e uma por ação
function abasLinhaTempo(d, lista, itens) {
  const conta = (g) => itens.filter((x) => x.a.id === g).length;
  const abas = [
    `<button type="button" class="caso-den aba-lt" data-aba="todas"><b>Todas</b> <small>${itens.length}</small></button>`,
    ...lista.map((a) => `<button type="button" class="caso-den aba-lt" data-aba="${esc(a.id)}"><b>${esc(a.codigo)}</b> ${esc(a.titulo)} ${chipCaso((a.casos && a.casos[d.id] || {}).situacao)} <small>${conta(a.id)}</small><span class="aba-abrir" data-acao="${esc(a.id)}" title="Abrir a ação">abrir</span></button>`),
  ];
  if (abas.length > 2) return `<div class="casos-den abas-lt">${abas.join('')}</div>`;
  // um grupo só: não há o que separar; mostra a ação como antes
  return lista.length ? `<div class="casos-den">${lista.map((a) => `<span class="caso-den" data-acao="${esc(a.id)}"><b>${esc(a.codigo)}</b> ${esc(a.titulo)} ${chipCaso((a.casos && a.casos[d.id] || {}).situacao)}</span>`).join('')}</div>` : '';
}
// mostra só o grupo da aba escolhida; lembra a última escolha
function ligarAbasLinhaTempo() {
  const caixa = $('.abas-lt');
  if (!caixa) return;
  const secao = caixa.closest('.cartao');
  const mostrar = (aba) => {
    if (!$(`.aba-lt[data-aba="${CSS.escape(aba)}"]`, caixa)) aba = 'todas';
    $$('.aba-lt', caixa).forEach((b) => b.classList.toggle('ativa', b.dataset.aba === aba));
    secao.classList.toggle('lt-filtrada', aba !== 'todas');
    $$('.linha-tempo > li', secao).forEach((li) => { li.hidden = aba !== 'todas' && li.dataset.grupo !== aba; });
    // a destacada sumiu com o filtro: destaca a mais recente da aba
    const ol = $('.linha-tempo', secao);
    if (ol && !$('li.lt-ativa:not([hidden])', ol)) destacarEtapa(ol, null);
  };
  $$('.aba-lt', caixa).forEach((b) => b.addEventListener('click', (e) => {
    if (e.target.closest('.aba-abrir')) return; // "abrir" vai para a ação
    localStorage.setItem('abaLinhaTempo', b.dataset.aba);
    mostrar(b.dataset.aba);
  }));
  const ultima = localStorage.getItem('abaLinhaTempo') || 'todas';
  // a última foi uma ação que esta denúncia não tem: abre a primeira ação
  const primeiraAcao = $$('.aba-lt', caixa).map((b) => b.dataset.aba).find((x) => x !== 'todas');
  mostrar($(`.aba-lt[data-aba="${CSS.escape(ultima)}"]`, caixa) ? ultima : (ultima !== 'todas' && primeiraAcao) || 'todas');
}

// Aba "Envios anteriores" da ficha: os blocos antigos, só para consulta
const CAMPOS_ENVIO = [['protocolo', 'Protocolo'], ['datasEnvio', 'Data(s) de envio'], ['situacao', 'Situação'], ['dataRetorno', 'Data do retorno'], ['resumo', 'Resumo do retorno'], ['retorno', 'Retorno'], ['volume', 'Volume apreendido'], ['observacao', 'Observação']];
const blocosAntigos = (d) => [['orgaos', 'orgao', 'Órgão'], ['parceiros', 'parceiro', 'Parceiro']]
  .flatMap(([lista, chave, rotulo]) => (Array.isArray(d[lista]) ? d[lista] : []).map((x) => ({ x, nome: x[chave] || '(sem nome)', rotulo })));
function abasFicha(d) {
  const n = blocosAntigos(d).length;
  if (!n) return '';
  return `<div class="abas-ficha"><button type="button" class="aba-ficha ativa" data-aba-ficha="ficha">Ficha</button><button type="button" class="aba-ficha" data-aba-ficha="envios">Envios anteriores <small>${n}</small></button></div>`;
}
function secaoEnviosAnteriores(d) {
  const bs = blocosAntigos(d);
  if (!bs.length) return '';
  const valor = (k, v) => (k === 'dataRetorno' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? dataBR(v) : v);
  return `<section class="cartao" id="sec-envios"><h3>Envios anteriores <small>${bs.length}</small></h3><div class="corpo">
    <p class="fraco" style="margin:0 0 12px">Registrados antes das ações (muitos vindos da planilha). Só para consulta.</p>
    <div class="envios-antigos">${bs.map(({ x, nome, rotulo }) => {
      const campos = CAMPOS_ENVIO.filter(([k]) => String(x[k] || '').trim());
      return `<div class="envio-antigo"><div class="envio-cabeca"><span class="fraco">${rotulo}</span> <b>${esc(nome)}</b></div>
        ${campos.length ? `<dl class="grade g3">${campos.map(([k, r]) => `<div class="${k === 'retorno' || k === 'observacao' ? 'ocupa-tudo' : ''}"><dt>${r}</dt><dd class="quebra">${esc(valor(k, String(x[k]).trim()))}</dd></div>`).join('')}</dl>` : '<div class="fraco">Sem dados além do nome.</div>'}
      </div>`;
    }).join('')}</div>
  </div></section>`;
}
function ligarAbasFicha() {
  const form = $('#form-ficha');
  $$('.aba-ficha', form).forEach((b) => b.addEventListener('click', () => {
    $$('.aba-ficha', form).forEach((x) => x.classList.toggle('ativa', x === b));
    form.classList.toggle('vendo-envios', b.dataset.abaFicha === 'envios');
    window.scrollTo(0, 0); $('.conteudo')?.scrollTo?.(0, 0);
  }));
}

// Destaque na linha do tempo: a etapa mais recente (a última visível); clicar em outra
// etapa passa o destaque para ela (só enquanto a tela está aberta)
function destacarEtapa(ol, id) {
  const itens = $$(':scope > li', ol);
  const alvo = (id && itens.find((li) => li.dataset.etapa === id && !li.hidden)) || itens.filter((li) => !li.hidden).pop();
  itens.forEach((li) => li.classList.toggle('lt-ativa', li === alvo));
}
function ligarDestaqueEtapas(ol, id = null, aoMudar = () => {}) {
  if (!ol) return;
  destacarEtapa(ol, id);
  // ao abrir, a destacada "aproxima" depois que as outras entram
  ol.classList.add('lt-entrando');
  setTimeout(() => ol.classList.remove('lt-entrando'), 1600);
  ol.addEventListener('click', (ev) => {
    const li = ev.target.closest('li[data-etapa]');
    if (!li || li.classList.contains('lt-ativa') || ev.target.closest('button, a, [data-acao]')) return;
    destacarEtapa(ol, li.dataset.etapa);
    aoMudar(li.dataset.etapa);
  });
}

// Linha do tempo da denúncia: as etapas de todas as ações em que ela foi marcada
function secaoLinhaTempoDenuncia(d) {
  if (!d.id) return '';
  const lista = acoesDaDenuncia(d.id);
  if (!lista.length) return '';
  const itens = lista.flatMap((a) => (a.etapas || []).filter((e) => (e.denuncias || []).includes(d.id)).map((e) => ({ a, e, data: e.data })))
    .sort((x, y) => (x.data || '9999').localeCompare(y.data || '9999'));
  const item = (x, i) => `<li style="--i:${Math.min(i, 12)}" data-grupo="${esc(x.a.id)}" data-etapa="${esc(x.e.id)}">
        <span class="lt-ponto"></span>
        <div class="lt-cabeca"><time>${x.e.data ? dataBR(x.e.data) : 'sem data'}</time><span class="marcador lt-qual-acao" data-acao="${esc(x.a.id)}" title="${esc(x.a.titulo)}" style="cursor:pointer">Ação ${esc(x.a.codigo)}</span>${x.e.quem ? `<span class="marcador destaque">${esc(x.e.quem)}</span>` : ''}</div>
        <div class="lt-texto">${esc(x.e.descricao)}</div>
        ${tirinhaEtapa(x.a, x.e)}
      </li>`;
  return `<section class="cartao"><h3>Linha do tempo das ações <small>${itens.length || ''}</small></h3><div class="corpo">
    ${abasLinhaTempo(d, lista, itens)}
    ${itens.length ? `<ol class="linha-tempo">${itens.map(item).join('')}</ol>` : '<div class="vazio pequeno">As ações ainda não registraram etapas com esta denúncia.</div>'}
  </div></section>`;
}

function ligarCartaoAcoes(d) {
  $$('[data-acao]').forEach((el) => el.addEventListener('click', () => ir('acao', el.dataset.acao)));
  ligarTirinhas(document);
  ligarDestaqueEtapas($('.lateral-ficha .linha-tempo, #form-ficha .linha-tempo'));
  ligarAbasLinhaTempo();
  const b = $('#btn-nova-acao-den');
  if (b) b.onclick = () => ir('acao', { denuncias: [d.id] });
}

// ---------------------------------------------------------------------
//  No Painel: números das ações
// ---------------------------------------------------------------------
function secaoAcoesPainel() {
  const ano = new Date().getFullYear();
  const doAno = acoes.filter((a) => a.ano === ano);
  const andamento = acoes.filter((a) => a.situacao === 'EM ANDAMENTO').length;
  const concluidas = acoes.filter((a) => a.situacao === 'CONCLUÍDA').length;
  const kg = acoes.reduce((s, a) => s + M.volumeEmKg(a.resultado), 0);
  const autuacoes = acoes.reduce((s, a) => s + (parseInt(a.resultado?.autuacoes, 10) || 0), 0);
  const atendidas = new Set(acoes.flatMap((a) => a.denuncias || [])).size;
  const porQuem = new Map();
  for (const a of acoes) {
    if (a.tipo === 'privada') porQuem.set('Investigação privada', (porQuem.get('Investigação privada') || 0) + 1);
    for (const q of quemDe(a)) porQuem.set(q, (porQuem.get(q) || 0) + 1);
  }
  const pares = [...porQuem.entries()].sort((x, y) => y[1] - x[1]).slice(0, 8);
  const max = Math.max(1, ...pares.map((x) => x[1]));
  const ultimas = acoes.slice().sort((x, y) => (y.data || y.criadoEm || '').localeCompare(x.data || x.criadoEm || '')).slice(0, 6);
  const num = (v, rot, nota = '') => `<div class="mini-ind"><div class="valor" data-contar="${v}">${v}</div><div class="rotulo">${rot}</div>${nota ? `<div class="nota">${nota}</div>` : ''}</div>`;

  return `
    <section class="cartao c4 painel-acoes" data-ir-acoes="1"><h3>Ações de combate <small>${acoes.length} no total</small></h3><div class="corpo">
      <div class="mini-inds">
        ${num(doAno.length, `em ${ano}`)}${num(andamento, 'em andamento')}${num(concluidas, 'concluídas')}
        ${num(atendidas, 'denúncias atendidas')}${num(autuacoes, 'autuações')}
        <div class="mini-ind"><div class="valor">${formatarKg(kg)}</div><div class="rotulo">apreendidos</div></div>
      </div>
    </div></section>
    <section class="cartao c4"><h3>Ações por tipo e participante</h3><div class="corpo">
      ${pares.length ? `<div class="barras">${pares.map(([k, v], i) => `<div class="barra-linha" style="--i:${i}" data-acoes-quem="${esc(k)}" data-dica="${esc(k)}: ${v} ação(ões)"><div class="nome">${esc(k)}</div><div class="trilho"><div class="preenchido" style="width:${(v / max) * 100}%"></div></div><div class="num">${v}</div></div>`).join('')}</div>` : '<div class="vazio">Nenhuma ação registrada ainda.</div>'}
    </div></section>
    <section class="cartao c4"><h3>Últimas ações</h3><div class="corpo">
      ${ultimas.length ? `<ul class="lista-simples">${ultimas.map((a) => `<li data-abrir-acao="${esc(a.id)}" class="acao-colorida" style="--cor-acao:${corAcao(a)}"><span class="prot prot-acao">${esc(a.codigo)}</span><span class="desc">${esc(a.titulo)}</span><span class="lado">${chipSituacaoAcao(a.situacao)}</span></li>`).join('')}</ul>`
        : `<div class="vazio">Nenhuma ação registrada ainda.</div><button class="btn pequeno" data-nova-acao="1" style="margin-top:8px">${ICONE.mais}Registrar a primeira</button>`}
    </div></section>`;
}
function ligarSecaoAcoesPainel(p) {
  $$('[data-ir-acoes]', p).forEach((el) => el.addEventListener('click', () => ir('acoes')));
  $$('[data-acoes-quem]', p).forEach((el) => el.addEventListener('click', () => {
    Object.keys(filtrosAcoes).forEach((k) => { filtrosAcoes[k] = ''; });
    const k = el.dataset.acoesQuem;
    if (k === 'Investigação privada') filtrosAcoes.tipo = 'privada'; else filtrosAcoes.quem = k;
    ir('acoes');
  }));
  $$('[data-abrir-acao]', p).forEach((el) => el.addEventListener('click', () => ir('acao', el.dataset.abrirAcao)));
  $$('[data-nova-acao]', p).forEach((el) => el.addEventListener('click', () => ir('acao', null)));
}
