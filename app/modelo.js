// Modelo de dados compartilhado entre o processo principal (Node) e a tela (navegador).
(function (raiz) {
  'use strict';

  // Situações = a legenda de cores da planilha antiga
  const STATUS = [
    { id: 'NÃO ENVIADA', cor: '#a9c4eb', texto: '#17325c', desc: 'Denúncia sem as informações básicas' },
    { id: 'INVESTIGAR', cor: '#ff99ff', texto: '#5a0f5a', desc: 'Falta algo para enviar a denúncia' },
    { id: 'INVESTIGAÇÃO PRIVADA', cor: '#aeaaaa', texto: '#2b2b2b', desc: 'Encaminhada para a investigação privada' },
    { id: 'VÁLIDA', cor: '#9bd38f', texto: '#173d12', desc: 'Denúncia pronta, só enviar' },
    { id: 'ENVIADA', cor: '#ffe699', texto: '#5c4500', desc: 'Aguardando retorno da fiscalização' },
    { id: 'FISCALIZADA', cor: '#8fd3e6', texto: '#0b3f4d', desc: 'Independente se foi encontrada ou não irregularidade' },
    { id: 'NÃO FISCALIZADA', cor: '#ff6b6b', texto: '#4d0000', desc: 'Enviada, mas por algum motivo não fiscalizada' },
    { id: 'ARQUIVADO', cor: '#ff9a4d', texto: '#4d2200', desc: 'Sem potencial de encaminhamento' },
    { id: 'A CLASSIFICAR', cor: '#e6e6e6', texto: '#333333', desc: 'Veio da planilha sem cor reconhecida — defina a situação' },
  ];

  // Situações que ainda exigem ação da equipe
  const STATUS_ABERTOS = ['NÃO ENVIADA', 'INVESTIGAR', 'INVESTIGAÇÃO PRIVADA', 'VÁLIDA', 'ENVIADA', 'A CLASSIFICAR'];

  // Antiga coluna "STATUS DA DENÚNCIA" (lista suspensa nunca usada na planilha)
  const ETAPAS = [
    'PROTOCOLADA', 'VALIDADA', 'ENCAMINHADA P/INVESTIGAÇÃO', 'INVESTIGAÇÃO PRIVADA',
    'FINALIZADA C/ IRREGULARIDADE', 'FINALIZADA S/ IRREGULARIDADE',
  ];

  const FORMAS = ['WhatsApp', 'Pessoalmente', 'Ligação', 'E-mail', 'Site APASSUL', 'Apuração Apassul', 'Informação DRACO', 'Indeterminado'];

  // Culturas: lista única para denúncias (d.culturas[id] = true) e ações (a.culturas = nomes).
  // O administrador acrescenta outras na tela "Cadastros"; CULTURAS reflete esse cadastro.
  const CULTURAS_PADRAO = [
    { id: 'soja', nome: 'Soja' },
    { id: 'trigo', nome: 'Trigo' },
    { id: 'forrageiraInverno', nome: 'Forr. Inverno' },
    { id: 'forrageiraVerao', nome: 'Forr. Verão' },
    { id: 'arroz', nome: 'Arroz' },
    { id: 'mudas', nome: 'Mudas' },
    { id: 'viveiros', nome: 'Viveiros' },
    { id: 'tabaco', nome: 'Tabaco' },
    { id: 'feijao', nome: 'Feijão' },
  ];
  const CULTURAS = CULTURAS_PADRAO.map((c) => ({ ...c, ativo: true }));

  // Listas iniciais. Depois o administrador mantém as listas na tela "Cadastros"
  // (ficam no banco, em "cadastros"); ORGAOS e PARCEIROS passam a refletir esse cadastro.
  const ORGAOS_PADRAO = ['MAPA', 'SEAPI', 'DRACO', 'DICRAB', 'CIDASC'];
  const PARCEIROS_PADRAO = ['Abrasem', 'CLB', 'GDM', 'Bayer', 'Biotrigo', 'Croplife'];
  const ORGAOS = [...ORGAOS_PADRAO];
  const PARCEIROS = [...PARCEIROS_PADRAO];
  const OPERACOES = ['Semente Segura II', 'Semente Segura III'];
  const SITUACAO_ORGAO = ['AGUARDANDO FISCALIZAÇÃO', 'FISCALIZADA', 'NÃO FISCALIZADA'];
  const RESUMOS_RETORNO = [
    'Sem irregularidade', 'Auto de Infração', 'Auto de Infração | Suspensão', 'Termo de Fiscalização e Prazo',
    'Termo de Apreensão | Suspensão', 'Auto de Apreensão e Depósito',
  ];

  function novaDenuncia() {
    return {
      id: '',
      numero: null,
      ano: new Date().getFullYear(),
      protocolo: '',
      dataRecebimento: '',
      vinculos: '',
      formaRecebimento: '',
      culturas: {}, // id da cultura (CULTURAS) → true
      status: 'NÃO ENVIADA',
      conferir: false,
      corOriginal: '',
      parceiros: [], // [{ parceiro, protocolo, datasEnvio, situacao, dataRetorno, resumo, retorno, volume, observacao }]
      orgaos: [], // [{ orgao, protocolo, datasEnvio, situacao, dataRetorno, resumo, retorno, volume, observacao }]
      operacao: '', // ex.: Semente Segura III
      denunciado: { nome: '', contato: '', redeSocial: '', empresa: '', cpf: '', cnpj: '', municipio: '', municipios: [], localidade: '', coordenadas: '', endereco: '' },
      cultivar: '',
      codigoDenunciante: '',
      observacoes: '',
      historico: [],
      criadoEm: '',
      atualizadoEm: '',
    };
  }

  // "34/2026", "034/26", "034.26" -> "034/26" (para comparar protocolos escritos de jeitos diferentes)
  function chaveProtocolo(p) {
    const m = String(p || '').trim().match(/^(\d{1,4})\s*[\/.]\s*(\d{2}|\d{4})$/);
    if (!m) return String(p || '').trim().toUpperCase();
    return m[1].padStart(3, '0') + '/' + m[2].slice(-2);
  }

  // Próximo protocolo do ano no formato da planilha: 001/26 (considera também 034/2026)
  function proximoProtocolo(denuncias, ano) {
    const aa = String(ano).slice(-2);
    let maior = 0;
    for (const d of denuncias) {
      const m = chaveProtocolo(d.protocolo).match(/^(\d+)\/(\d{2})$/);
      if (m && m[2] === aa) maior = Math.max(maior, parseInt(m[1], 10));
    }
    return String(maior + 1).padStart(3, '0') + '/' + aa;
  }

  function proximoNumero(denuncias) {
    return denuncias.reduce((m, d) => Math.max(m, d.numero || 0), 0) + 1;
  }

  // Lê coordenadas digitadas de vários jeitos: 28°02'20.5"S 54°19'15.1"W, S28°53'38" W53°16'16",
  // 28 24'32"S 54 44'39"W, 28.196655 S, 53.377070 W, -28.03, -54.32 ... -> {lat, lng}
  // Sem letra de hemisfério, assume Sul/Oeste (Brasil).
  function lerCoordenadas(txt) {
    if (!txt) return null;
    const s = String(txt)
      .replace(/(\d),(\d)/g, '$1.$2')
      .replace(/[°º'’′"”“″`´,;:()\[\]]/g, ' ');
    const re = /([NSWO])?\s*(?:(-?\d{1,3}\.\d+)|(-?\d{1,3})(?:\s+(\d{1,2}(?:\.\d+)?))?(?:\s+(\d{1,3}(?:\.\d+)?))?)\s*([NSWO])?(?![a-zà-ú])/g;
    const vals = [];
    let m;
    while ((m = re.exec(s)) && vals.length < 2) {
      const graus = parseFloat(m[2] || m[3]);
      if (Math.abs(graus) > 180) continue;
      let v = Math.abs(graus) + parseFloat(m[4] || 0) / 60 + parseFloat(m[5] || 0) / 3600;
      const hemi = m[1] || m[6] || '';
      v = hemi === 'N' ? v : -v; // S, W, O ou nada -> negativo
      vals.push(v);
    }
    if (vals.length < 2) return null;
    const [lat, lng] = vals;
    if (Math.abs(lat) > 40 || Math.abs(lng) < 30 || Math.abs(lng) > 80) return null;
    return { lat, lng };
  }

  function soDigitos(s) {
    return String(s || '').replace(/\D/g, '');
  }

  // ---- CPF / CNPJ ----
  function formatarCPF(dg) { return dg.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4'); }
  function formatarCNPJ(dg) { return dg.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5'); }

  function cpfValido(v) {
    const d = soDigitos(v);
    if (d.length !== 11 || /^(\d)\1+$/.test(d)) return false;
    for (const n of [9, 10]) {
      let s = 0;
      for (let i = 0; i < n; i++) s += +d[i] * (n + 1 - i);
      if (((s * 10) % 11) % 10 !== +d[n]) return false;
    }
    return true;
  }
  function cnpjValido(v) {
    const d = soDigitos(v);
    if (d.length !== 14 || /^(\d)\1+$/.test(d)) return false;
    for (const n of [12, 13]) {
      let s = 0;
      for (let i = 0; i < n; i++) s += +d[i] * ((n - 1 - i) % 8 + 2);
      const r = s % 11 < 2 ? 0 : 11 - (s % 11);
      if (r !== +d[n]) return false;
    }
    return true;
  }

  // Tira CPFs e CNPJs de um texto livre ("CPF: 000.000.000-00", "00.000.000/0000-00 00.000...")
  // -> { cpfs: [...formatados], cnpjs: [...formatados], sobra: 'texto que não é documento' }
  function separarDocumentos(txt) {
    const cpfs = [], cnpjs = [];
    let sobra = String(txt || '');
    sobra = sobra.replace(/\d{2}[.\s]?\d{3}[.\s]?\d{3}\.?\s?\/?\.?\s?\d{4}\s?-?\s?\d{2}(?!\d)/g, (m) => {
      const dg = soDigitos(m);
      if (dg.length !== 14) return m;
      const f = formatarCNPJ(dg);
      if (!cnpjs.includes(f)) cnpjs.push(f);
      return ' ';
    });
    sobra = sobra.replace(/(?<!\d)\d{3}[.\s]?\d{3}[.\s]?\d{3}\s?-?\s?\d{2}(?!\d)/g, (m) => {
      const dg = soDigitos(m);
      if (dg.length !== 11) return m;
      const f = formatarCPF(dg);
      if (!cpfs.includes(f)) cpfs.push(f);
      return ' ';
    });
    sobra = sobra.replace(/\b(cpf|cnpj|c\.p\.f\.?|c\.n\.p\.j\.?|n[ºo°]?|e|ou)\b\s*:?/gi, ' ')
      .replace(/[|,;:\/\-–]+/g, ' ').replace(/\s+/g, ' ').trim();
    return { cpfs, cnpjs, sobra };
  }

  // Campo antigo "CNPJ / CPF" -> campos separados. Retorna true se mudou algo.
  function moverDocumentos(den) {
    if (den.cpf === undefined) den.cpf = '';
    const original = String(den.cnpj || '').trim();
    if (!original) return false;
    const { cpfs, cnpjs, sobra } = separarDocumentos(original);
    if (!cpfs.length) return false; // só CNPJ (ou texto desconhecido): continua como está
    const juntar = (atual, novos) => [...new Set([...String(atual || '').split('|').map((x) => x.trim()).filter(Boolean), ...novos])].join(' | ');
    den.cpf = juntar(den.cpf, cpfs);
    den.cnpj = cnpjs.join(' | ');
    if (sobra) {
      if (den.cnpj) den.cnpj += ' (' + sobra + ')';
      else den.cpf += ' (' + sobra + ')';
    }
    return true;
  }

  // Texto livre da planilha ("MAPA | DRACO", "operação da DECRAB / MAPA E SEAPI", "Semente Segura II")
  // -> { orgaos: ['MAPA', ...] (só os 5 órgãos, na ordem oficial), operacoes: [...], sobra }
  function lerOrgaos(txt) {
    let resto = String(txt || '');
    const achados = new Set();
    const operacoes = [];
    resto = resto.replace(/(?:opera[çc][ãa]o\s+)?semente\s+segura\s*(iii|ii|i|\d+)?/gi, (_m, n) => {
      const nome = 'Semente Segura' + (n ? ' ' + n.toUpperCase() : '');
      if (!operacoes.includes(nome)) operacoes.push(nome);
      return ' ';
    });
    resto = resto.replace(/\b(mapa|seapi|draco|dicrab|decrab|cidasc)\b/gi, (m) => {
      achados.add(m.toUpperCase() === 'DECRAB' ? 'DICRAB' : m.toUpperCase());
      return ' ';
    });
    const sobra = resto.replace(/\b(opera[çc][ãa]o|da|de|do|e)\b/gi, ' ').replace(/[|\/,;+&-]+/g, ' ').replace(/\s+/g, ' ').trim();
    return { orgaos: ORGAOS.filter((o) => achados.has(o)), operacoes, sobra };
  }

  // Ajusta o bloco "orgao" de uma denúncia antiga. Retorna o texto antigo se mudou algo.
  function arrumarOrgaos(orgao) {
    if (orgao.operacao === undefined) orgao.operacao = '';
    const antes = String(orgao.orgaos || '').trim();
    const { orgaos, operacoes, sobra } = lerOrgaos(antes);
    const novo = orgaos.join(' | ');
    if (novo === antes && !operacoes.length && !sobra) return null;
    orgao.orgaos = novo;
    if (operacoes.length) orgao.operacao = [...new Set([...String(orgao.operacao).split('|').map((x) => x.trim()).filter(Boolean), ...operacoes])].join(' | ');
    if (sobra) orgao.observacao = [String(orgao.observacao || '').trim(), `Órgãos na planilha: ${antes}`].filter(Boolean).join('\n');
    return antes || null;
  }

  // ---- Parceiros fiscalizadores: um bloco para cada parceiro ----
  function novoParceiro(nome = '') {
    return { parceiro: nome, protocolo: '', datasEnvio: '', situacao: '', dataRetorno: '', resumo: '', retorno: '', volume: '', observacao: '' };
  }

  const reParceiro = (n) => new RegExp('(^|[^a-z])' + n + '(?![a-z])', 'i');

  // Formato antigo (um bloco só, com "Parceiro / status" em texto livre) -> lista de parceiros
  function converterParceiros(p) {
    if (Array.isArray(p)) return p;
    p = p || {};
    const val = (k) => String(p[k] || '').trim();
    if (!['status', 'protocolo', 'datasEnvio', 'resumo', 'volume', 'situacao'].some(val)) return [];
    const texto = val('status');
    const nomes = PARCEIROS.filter((n) => reParceiro(n).test(texto)).sort((a, b) => texto.search(reParceiro(a)) - texto.search(reParceiro(b)));
    let sobra = texto;
    for (const n of nomes) sobra = sobra.replace(new RegExp(n, 'ig'), ' ');
    sobra = sobra.replace(/[|\/,;+&-]+/g, ' ').replace(/\b(e)\b/gi, ' ').replace(/\s+/g, ' ').trim();
    const lista = (nomes.length ? nomes : ['']).map((n) => novoParceiro(n));
    // "GDM: 12/02/2025 | Bayer: 08/08/2025" -> cada data com o seu parceiro
    const distribuir = (campo) => {
      const partes = val(campo).split('|').map((x) => x.trim()).filter(Boolean);
      const resto = [];
      for (const parte of partes) {
        const alvo = lista.find((x) => x.parceiro && new RegExp('^' + x.parceiro + '\\s*[:\\-]?\\s*', 'i').test(parte));
        if (alvo && lista.length > 1) {
          const limpo = parte.replace(new RegExp('^' + alvo.parceiro + '\\s*[:\\-]?\\s*', 'i'), '');
          alvo[campo] = [alvo[campo], limpo].filter(Boolean).join(' | ');
        } else resto.push(parte);
      }
      if (resto.length) lista[0][campo] = [lista[0][campo], resto.join(' | ')].filter(Boolean).join(' | ');
    };
    distribuir('protocolo');
    distribuir('datasEnvio');
    lista[0].resumo = val('resumo');
    lista[0].volume = val('volume');
    lista[0].situacao = val('situacao');
    if (sobra) lista[0].observacao = `Na planilha: ${texto}`;
    if (lista.length > 1 && (lista[0].resumo || lista[0].volume || lista[0].situacao)) {
      for (const x of lista.slice(1)) x.observacao = `Resumo, volume e status anotados junto com ${lista[0].parceiro} na planilha.`;
    }
    return lista;
  }

  // ---- Órgãos fiscalizadores: um bloco para cada órgão ----
  function novoOrgao(nome = '') {
    return { orgao: nome, protocolo: '', datasEnvio: '', situacao: '', dataRetorno: '', resumo: '', retorno: '', volume: '', observacao: '' };
  }

  // "MAPA: 23/08/2022 DICRAB: 08/08/2025" -> { MAPA: '23/08/2022', DICRAB: '08/08/2025' } (só com "NOME:")
  function separarPorRotulo(texto, nomes) {
    const t = String(texto || '');
    const re = new RegExp('(?:^|[^A-Za-z])(' + nomes.join('|') + '|DECRAB)\\s*:', 'gi');
    const marcas = [];
    let m;
    while ((m = re.exec(t))) {
      const nome = m[1].toUpperCase() === 'DECRAB' ? 'DICRAB' : nomes.find((n) => n.toUpperCase() === m[1].toUpperCase());
      marcas.push({ nome, ini: m.index + m[0].indexOf(m[1]), fim: re.lastIndex });
    }
    if (!marcas.length) return null;
    const limpar = (s) => s.replace(/^[\s|,;\-–]+|[\s|,;\-–]+$/g, '');
    const porNome = {};
    marcas.forEach((x, i) => {
      const pedaco = limpar(t.slice(x.fim, i + 1 < marcas.length ? marcas[i + 1].ini : t.length));
      if (pedaco) porNome[x.nome] = [porNome[x.nome], pedaco].filter(Boolean).join(' | ');
    });
    return { porNome, resto: limpar(t.slice(0, marcas[0].ini)) };
  }

  // Formato antigo (bloco único "orgao") -> { orgaos: [blocos], operacao }
  function converterOrgaos(o) {
    o = o || {};
    const val = (k) => String(o[k] || '').trim();
    const { orgaos: nomes, operacoes } = lerOrgaos(val('orgaos'));
    const operacao = [val('operacao'), ...operacoes].filter(Boolean).filter((x, i, a) => a.indexOf(x) === i).join(' | ');
    const campos = ['protocoloMapa', 'datasEnvio', 'situacao', 'dataRetorno', 'resumo', 'retorno', 'volume', 'observacao'];
    if (!nomes.length && !campos.some(val)) return { orgaos: [], operacao };
    const lista = nomes.map((n) => novoOrgao(n));
    if (val('protocoloMapa') && !lista.some((x) => x.orgao === 'MAPA')) lista.unshift(novoOrgao('MAPA'));
    if (!lista.length) lista.push(novoOrgao(''));
    const bloco = (n) => lista.find((x) => x.orgao === n);
    if (val('protocoloMapa')) bloco('MAPA').protocolo = val('protocoloMapa');
    for (const campo of ['datasEnvio', 'retorno', 'resumo', 'volume']) {
      const sep = lista.length > 1 ? separarPorRotulo(val(campo), ORGAOS) : null;
      if (sep && Object.keys(sep.porNome).every((n) => bloco(n))) {
        for (const [n, v] of Object.entries(sep.porNome)) bloco(n)[campo] = v;
        if (sep.resto) lista[0][campo] = [sep.resto, lista[0][campo]].filter(Boolean).join(' | ');
      } else lista[0][campo] = val(campo);
    }
    lista[0].situacao = val('situacao');
    lista[0].dataRetorno = val('dataRetorno');
    lista[0].observacao = val('observacao');
    const juntos = lista.length > 1 && ['situacao', 'dataRetorno', 'resumo', 'retorno', 'volume'].some((c) => lista[0][c]) && lista.slice(1).every((x) => !x.retorno && !x.resumo);
    if (juntos) for (const x of lista.slice(1)) x.observacao = `Situação e retorno anotados junto com ${lista[0].orgao || 'o primeiro órgão'} na planilha.`;
    return { orgaos: lista, operacao };
  }

  // Itens básicos para a denúncia poder ser enviada
  function checklist(d) {
    const den = d.denunciado || {};
    const temCultura = Object.entries(d.culturas || {}).some(([k, v]) => (k === 'outras' ? !!v : v === true));
    return [
      { item: 'Nome do infrator ou empresa', ok: !!(den.nome && den.nome !== '*') || !!den.empresa },
      { item: 'Município', ok: !!((den.municipios && den.municipios.length) || den.municipio) },
      { item: 'Localização (coordenadas ou endereço)', ok: !!(den.coordenadas || den.endereco) },
      { item: 'Cultura envolvida', ok: temCultura },
      { item: 'Data de recebimento', ok: !!d.dataRecebimento },
      { item: 'Forma de recebimento', ok: !!d.formaRecebimento && d.formaRecebimento !== 'Indeterminado' },
    ];
  }

  // ---------- cadastro de órgãos e parceiros ----------
  const CAMPOS_CADASTRO = ['nome', 'nomeCompleto', 'contato', 'telefone', 'email', 'site', 'endereco', 'observacao'];
  const CHAVE_BLOCO = { orgaos: 'orgao', parceiros: 'parceiro' };
  const chaveNome = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();

  function novoCadastro(nome = '') {
    const c = { id: '', ativo: true };
    for (const k of CAMPOS_CADASTRO) c[k] = '';
    c.nome = String(nome).trim();
    return c;
  }

  function cadastrosPadrao() {
    const lista = (tipo, nomes) => nomes.map((n) => ({ ...novoCadastro(n), id: tipo[0] + '-' + chaveNome(n).replace(/[^a-z0-9]+/g, '') }));
    return { orgaos: lista('orgaos', ORGAOS_PADRAO), parceiros: lista('parceiros', PARCEIROS_PADRAO), culturas: culturasPadrao() };
  }
  const culturasPadrao = () => CULTURAS_PADRAO.map((c) => ({ ...novoCadastro(c.nome), id: c.id }));

  // "Forrageira de inverno" e "Forr. Inverno" são a mesma cultura
  const chaveCultura = (s) => chaveNome(s).replace(/[^a-z0-9]+/g, ' ').trim().replace(/^forrageiras?( de)? /, 'forr ');
  function acharOuCriarCultura(cad, nome) {
    nome = String(nome).replace(/\s+/g, ' ').trim().replace(/\.$/, '').slice(0, 40);
    let c = cad.culturas.find((x) => chaveCultura(x.nome) === chaveCultura(nome));
    if (!c) {
      const base = 'c-' + (chaveNome(nome).replace(/[^a-z0-9]+/g, '') || 'cultura');
      let id = base;
      for (let i = 2; cad.culturas.some((x) => x.id === id); i++) id = base + i;
      c = { ...novoCadastro(nome.charAt(0).toUpperCase() + nome.slice(1)), id };
      cad.culturas.push(c);
    }
    return c;
  }
  const separarCulturas = (t) => String(t || '').split(/\s*(?:[,;\/+|]|\be\b)\s*/i).map((x) => x.trim()).filter((x) => x && !/^[-x*?]$/i.test(x));

  // Denunciantes: cada pessoa de uma empresa tem o código "número - inicial" (ex.: "6 - V").
  // Mesma inicial na mesma empresa: duas letras do nome ("6 - VA"); ainda igual: + inicial do
  // último sobrenome; ainda igual: + ordem.
  function siglasDenunciantes(nomes) {
    const limpa = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z ]+/g, ' ').trim().split(/\s+/).filter(Boolean);
    const partes = nomes.map(limpa);
    let sg = partes.map((p) => (p[0] || '?')[0]);
    const repetidas = (l) => l.map((x, i) => l.indexOf(x) !== i || l.lastIndexOf(x) !== i);
    let rep = repetidas(sg);
    sg = sg.map((x, i) => (rep[i] ? (partes[i][0] || '?').slice(0, 2) : x)); // "VI", "VA"
    rep = repetidas(sg);
    sg = sg.map((x, i) => (rep[i] && partes[i].length > 1 ? x + partes[i][partes[i].length - 1][0] : x));
    rep = repetidas(sg);
    return sg.map((x, i) => (rep[i] ? x + (i + 1) : x));
  }
  // "6-v", "6 - V", " 6 -V " → "6 - V"; "6" → "6"
  const chaveCodigoDen = (t) => { const m = String(t || '').trim().match(/^(\d+)\s*(?:-\s*([A-Za-z0-9]+))?/); return m ? m[1] + (m[2] ? ' - ' + m[2].toUpperCase() : '') : ''; };

  // Uma linha no histórico de uma denúncia ou ação (o único jeito de anotar)
  function anotar(reg, texto, usuario = 'Sistema', quando = new Date().toISOString()) {
    if (!Array.isArray(reg.historico)) reg.historico = [];
    reg.historico.push({ quando, usuario, texto });
    return reg;
  }

  // O campo "Outras culturas" saiu (1.4.16): o texto vira cultura da lista, marcada.
  function absorverOutrasCulturas(cad, denuncias, acoes) {
    let n = 0;
    const agora = new Date().toISOString();
    const nota = (reg, txt, nomes) => anotar(reg, `“Outras culturas” (${txt}) passou para a lista de culturas: ${nomes.join(', ')}`, 'Sistema', agora);
    for (const d of denuncias || []) {
      if (!d.culturas || typeof d.culturas !== 'object') { d.culturas = {}; n++; continue; }
      if (!('outras' in d.culturas)) continue;
      const txt = String(d.culturas.outras || '').trim();
      delete d.culturas.outras;
      n++;
      const cs = separarCulturas(txt).map((x) => acharOuCriarCultura(cad, x));
      if (!cs.length) continue;
      cs.forEach((c) => { d.culturas[c.id] = true; });
      nota(d, txt, cs.map((c) => c.nome));
    }
    for (const a of acoes || []) {
      if (!('culturasOutras' in a)) continue;
      const txt = String(a.culturasOutras || '').trim();
      delete a.culturasOutras;
      n++;
      const cs = separarCulturas(txt).map((x) => acharOuCriarCultura(cad, x));
      if (!cs.length) continue;
      a.culturas = Array.isArray(a.culturas) ? a.culturas : [];
      cs.forEach((c) => { if (!a.culturas.includes(c.nome)) a.culturas.push(c.nome); });
      nota(a, txt, cs.map((c) => c.nome));
    }
    return n;
  }

  // Põe no cadastro os nomes usados nas denúncias que ainda não estão nele. Devolve quantos entraram.
  function completarCadastros(cad, denuncias, acoes) {
    let n = 0;
    if (!Array.isArray(cad.culturas)) { cad.culturas = culturasPadrao(); n++; }
    n += absorverOutrasCulturas(cad, denuncias, acoes);
    for (const tipo of Object.keys(CHAVE_BLOCO)) {
      const conhecidos = new Set(cad[tipo].map((x) => chaveNome(x.nome)));
      for (const d of denuncias || []) {
        for (const b of Array.isArray(d[tipo]) ? d[tipo] : []) {
          const nome = String(b[CHAVE_BLOCO[tipo]] || '').trim();
          if (!nome || conhecidos.has(chaveNome(nome))) continue;
          conhecidos.add(chaveNome(nome));
          cad[tipo].push({ ...novoCadastro(nome), id: tipo[0] + '-' + Date.now().toString(36) + n });
          n++;
        }
      }
    }
    return n;
  }

  // Faz ORGAOS e PARCEIROS refletirem o cadastro (todos os nomes, ativos ou não)
  function definirCadastros(cad) {
    if (!cad) return;
    ORGAOS.splice(0, ORGAOS.length, ...cad.orgaos.map((x) => x.nome));
    PARCEIROS.splice(0, PARCEIROS.length, ...cad.parceiros.map((x) => x.nome));
    if (Array.isArray(cad.culturas)) {
      CULTURAS.splice(0, CULTURAS.length, ...cad.culturas.map((x) => ({ id: x.id, nome: x.nome, ativo: x.ativo !== false })));
      CULTURAS_ACAO.splice(0, CULTURAS_ACAO.length, ...CULTURAS.map((x) => x.nome));
    }
  }

  // O bloco "Andamento" saiu da ficha: o que estava nele vai para as Observações gerais.
  // Devolve o texto movido ('' se não havia nada).
  function retirarAndamento(d) {
    const partes = [];
    const v = (k) => String(d[k] || '').trim();
    if (v('investigacaoPrivada')) partes.push(`Investigação privada APASSUL: ${v('investigacaoPrivada')}`);
    if (v('proximaAcao')) partes.push(`Próxima ação: ${v('proximaAcao')}`);
    if (v('dataProximaAcao')) partes.push(`Data da próxima ação: ${v('dataProximaAcao').split('-').reverse().join('/')}`);
    if (v('etapa')) partes.push(`Etapa: ${v('etapa')}`);
    for (const k of ['investigacaoPrivada', 'proximaAcao', 'dataProximaAcao', 'etapa']) delete d[k];
    if (!partes.length) return '';
    d.observacoes = [String(d.observacoes || '').trim(), ...partes].filter(Boolean).join('\n');
    return partes.join('; ');
  }

  // ---------- Ações de combate à pirataria ----------
  // Uma ação (investigação privada ou operação com órgãos) pode atender várias denúncias.
  const TIPOS_ACAO = [
    { id: 'privada', nome: 'Investigação privada', cor: '#e4e1f5', texto: '#3b2d7a' },
    { id: 'orgao', nome: 'Órgão público', cor: '#d8ecf7', texto: '#0b3f5c' },
  ];
  const SITUACAO_ACAO = [
    { id: 'PLANEJADA', cor: '#e6e6e6', texto: '#333333' },
    { id: 'EM ANDAMENTO', cor: '#ffe699', texto: '#5c4500' },
    { id: 'CONCLUÍDA', cor: '#9bd38f', texto: '#173d12' },
    { id: 'CANCELADA', cor: '#ff9a4d', texto: '#4d2200' },
  ];
  const UNIDADES_VOLUME = ['kg', 'sacas', 't'];
  const CULTURAS_ACAO = CULTURAS.map((c) => c.nome); // nomes, para as ações (segue o cadastro)
  // Situação de cada denúncia (caso) dentro de uma ação; "status" = a situação da denúncia sugerida ao mudar
  const SITUACAO_CASO = [
    { id: 'AGUARDANDO', cor: '#e6e6e6', texto: '#333333', status: '' },
    { id: 'EM INVESTIGAÇÃO', cor: '#d9d4f2', texto: '#3b2d7a', status: 'INVESTIGAÇÃO PRIVADA' },
    { id: 'ENVIADA AO ÓRGÃO', cor: '#ffe699', texto: '#5c4500', status: 'ENVIADA' },
    { id: 'FISCALIZADA', cor: '#8fd3e6', texto: '#0b3f4d', status: 'FISCALIZADA' },
    { id: 'NÃO FISCALIZADA', cor: '#ff6b6b', texto: '#4d0000', status: 'NÃO FISCALIZADA' },
    { id: 'DESCARTADA', cor: '#ff9a4d', texto: '#4d2200', status: 'ARQUIVADO' },
  ];

  function novaAcao() {
    return {
      id: '',
      numero: null,
      ano: new Date().getFullYear(),
      codigo: '',
      titulo: '', // nome da operação ou da investigação
      tipo: 'orgao',
      orgaos: [], // nomes do cadastro de órgãos
      parceiros: [], // nomes do cadastro de parceiros
      data: '',
      dataFim: '',
      situacao: 'PLANEJADA',
      municipios: [], // [{ ibge, nome, uf }]
      localidade: '',
      denuncias: [], // ids das denúncias atendidas
      casos: {}, // { idDenuncia: { situacao, nota } } — cada caso anda no seu ritmo
      etapas: [], // [{ id, data, descricao, quem, denuncias: [ids] }] — a linha do tempo
      culturas: [], // nomes de CULTURAS_ACAO
      prazo: '',
      resultado: { volume: '', unidade: 'kg', autuacoes: '', apreensao: '', descricao: '' },
      observacoes: '',
      anexos: [], // [{ id, nome, tamanho, tipo, quando, por }]
      historico: [],
      criadoEm: '',
      atualizadoEm: '',
    };
  }

  // "A001/26": numeração própria das ações, por ano
  function proximoCodigoAcao(acoes, ano) {
    const aa = String(ano).slice(-2);
    let max = 0;
    for (const a of acoes || []) {
      const m = String(a.codigo || '').match(/^(\d{1,4})\/(\d{2})$/);
      if (m && m[2] === aa) max = Math.max(max, parseInt(m[1], 10));
    }
    return String(max + 1).padStart(3, '0') + '/' + aa;
  }

  // Volume apreendido em kg (para somar ações com unidades diferentes; saca = 40 kg)
  function volumeEmKg(r) {
    const v = parseFloat(String((r && r.volume) || '').replace(/\./g, '').replace(',', '.'));
    if (!isFinite(v) || v <= 0) return 0;
    if (r.unidade === 't') return v * 1000;
    if (r.unidade === 'sacas') return v * 40;
    return v;
  }

  const api = {
    TIPOS_ACAO, SITUACAO_ACAO, UNIDADES_VOLUME, CULTURAS_ACAO, SITUACAO_CASO, novaAcao, proximoCodigoAcao, volumeEmKg,
    STATUS, STATUS_ABERTOS, ETAPAS, FORMAS, CULTURAS, ORGAOS, OPERACOES, PARCEIROS, SITUACAO_ORGAO, RESUMOS_RETORNO,
    novaDenuncia, chaveProtocolo, proximoProtocolo, proximoNumero, lerCoordenadas, soDigitos, checklist,
    lerOrgaos, arrumarOrgaos, novoOrgao, converterOrgaos, separarPorRotulo, novoParceiro, converterParceiros, formatarCPF, formatarCNPJ, cpfValido, cnpjValido, separarDocumentos, moverDocumentos,
    ORGAOS_PADRAO, PARCEIROS_PADRAO, CAMPOS_CADASTRO, CHAVE_BLOCO, chaveNome, novoCadastro, cadastrosPadrao, completarCadastros, definirCadastros, CULTURAS_PADRAO, acharOuCriarCultura, siglasDenunciantes, chaveCodigoDen, retirarAndamento, anotar,
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else raiz.Modelo = api;
})(typeof window !== 'undefined' ? window : globalThis);
