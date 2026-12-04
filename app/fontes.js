// Fontes públicas sobre o denunciado (CNPJ na Receita Federal + pesquisas prontas).
// Compartilhado entre o processo principal (consulta e relatório em PDF) e a tela (bloco na ficha).
(function (raiz) {
  'use strict';

  const M = (typeof module === 'object' && module.exports) ? require('./modelo.js') : raiz.Modelo;

  const FONTE_CNPJ = 'Receita Federal (cadastro CNPJ, via BrasilAPI)';
  const URL_CNPJ = (dg) => `https://brasilapi.com.br/api/cnpj/v1/${dg}`;
  const URL_EMBARGOS = 'https://servicos.ibama.gov.br/ctf/publico/areasembargadas/ConsultaPublicaAreasEmbargadas.php';

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dataBR = (iso) => (/^\d{4}-\d{2}-\d{2}/.test(String(iso || '')) ? String(iso).slice(0, 10).split('-').reverse().join('/') : '');
  const quandoBR = (iso) => (iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '');
  const tirarAcentos = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();

  // CNPJs e CPFs válidos citados na denúncia (campos CNPJ, CPF, empresa e nome)
  function documentosDa(d) {
    const den = d.denunciado || {};
    const cnpjs = new Set();
    const cpfs = new Set();
    for (const txt of [den.cnpj, den.cpf, den.empresa, den.nome]) {
      const r = M.separarDocumentos(txt || '');
      r.cnpjs.forEach((x) => { const dg = M.soDigitos(x); if (M.cnpjValido(dg)) cnpjs.add(dg); });
      r.cpfs.forEach((x) => { const dg = M.soDigitos(x); if (M.cpfValido(dg)) cpfs.add(dg); });
    }
    return { cnpjs: [...cnpjs], cpfs: [...cpfs] };
  }

  const telefone = (t) => {
    const dg = M.soDigitos(t);
    if (dg.length === 10) return `(${dg.slice(0, 2)}) ${dg.slice(2, 6)}-${dg.slice(6)}`;
    if (dg.length === 11) return `(${dg.slice(0, 2)}) ${dg.slice(2, 7)}-${dg.slice(7)}`;
    return dg;
  };
  const dinheiro = (v) => (Number.isFinite(Number(v)) ? Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : '');
  const cep = (c) => { const dg = M.soDigitos(c); return dg.length === 8 ? `${dg.slice(0, 5)}-${dg.slice(5)}` : dg; };

  // Guarda só o que interessa da resposta (e com nomes em português)
  function resumirCnpj(r) {
    const end = [
      [r.descricao_tipo_de_logradouro, r.logradouro].filter(Boolean).join(' '),
      r.numero, r.complemento, r.bairro,
    ].map((x) => String(x || '').trim()).filter(Boolean).join(', ');
    return {
      razaoSocial: r.razao_social || '',
      nomeFantasia: r.nome_fantasia || '',
      situacao: r.descricao_situacao_cadastral || '',
      dataSituacao: r.data_situacao_cadastral || '',
      motivoSituacao: r.descricao_motivo_situacao_cadastral && r.descricao_motivo_situacao_cadastral !== 'SEM MOTIVO' ? r.descricao_motivo_situacao_cadastral : '',
      situacaoEspecial: r.situacao_especial || '',
      abertura: r.data_inicio_atividade || '',
      matrizFilial: r.descricao_identificador_matriz_filial || '',
      natureza: r.natureza_juridica || '',
      porte: r.porte || '',
      capital: r.capital_social,
      simples: r.opcao_pelo_simples === true ? 'Sim' : r.opcao_pelo_simples === false ? 'Não' : '',
      mei: r.opcao_pelo_mei === true ? 'Sim' : r.opcao_pelo_mei === false ? 'Não' : '',
      atividade: r.cnae_fiscal ? `${r.cnae_fiscal} · ${r.cnae_fiscal_descricao || ''}` : '',
      atividadesSecundarias: (r.cnaes_secundarios || []).filter((c) => c && c.codigo).map((c) => `${c.codigo} · ${c.descricao || ''}`),
      endereco: end,
      municipio: [r.municipio, r.uf].filter(Boolean).join(' / '),
      cep: cep(r.cep),
      telefones: [r.ddd_telefone_1, r.ddd_telefone_2].map(telefone).filter(Boolean),
      email: r.email || '',
      socios: (r.qsa || []).map((s) => ({
        nome: s.nome_socio || '',
        documento: s.cnpj_cpf_do_socio || '',
        qualificacao: s.qualificacao_socio || '',
        entrada: s.data_entrada_sociedade || '',
        faixaEtaria: s.faixa_etaria || '',
        representante: s.nome_representante_legal || '',
      })),
    };
  }

  // A Receita mostra o CPF do sócio pela metade (***123456**): confere com o CPF da denúncia
  function cpfConfere(cpf, mascarado) {
    const m = String(mascarado || '').match(/^\*{3}(\d{6})\*{2}$/);
    return !!(m && String(cpf).slice(3, 9) === m[1]);
  }
  function nomeParecido(a, b) {
    const pa = tirarAcentos(a).split(/\s+/).filter((x) => x.length > 2);
    const pb = new Set(tirarAcentos(b).split(/\s+/));
    return pa.length >= 2 && pa.filter((x) => pb.has(x)).length >= 2;
  }

  // Sócios que parecem ser o próprio denunciado (mesmo trecho do CPF e/ou nome parecido)
  function sociosDoDenunciado(d, dados) {
    const { cpfs } = documentosDa(d);
    const nome = (d.denunciado || {}).nome || '';
    return (dados.socios || []).map((s) => {
      const porCpf = cpfs.some((c) => cpfConfere(c, s.documento));
      const porNome = nome && nomeParecido(nome, s.nome);
      return porCpf || porNome ? { nome: s.nome, porCpf, porNome } : null;
    }).filter(Boolean);
  }

  // Pesquisas prontas (abrem no navegador). Só são feitas quando a pessoa clica.
  function termosDe(d) {
    const den = d.denunciado || {};
    const { cnpjs, cpfs } = documentosDa(d);
    const termos = [];
    const add = (rotulo, termo) => {
      const t = String(termo || '').replace(/\s+/g, ' ').trim();
      if (t.length >= 4 && !termos.some((x) => tirarAcentos(x.termo) === tirarAcentos(t))) termos.push({ rotulo, termo: t });
    };
    add('Nome', den.nome && M.separarDocumentos(den.nome).sobra);
    add('Empresa', den.empresa && M.separarDocumentos(den.empresa).sobra);
    const fp = d.fontesPublicas || {};
    (fp.empresas || []).forEach((e) => { if (e.dados) { add('Razão social', e.dados.razaoSocial); add('Nome fantasia', e.dados.nomeFantasia); } });
    cnpjs.forEach((c) => add('CNPJ', M.formatarCNPJ(c)));
    cpfs.forEach((c) => add('CPF', M.formatarCPF(c)));
    return termos;
  }

  function pesquisasPara(termo) {
    const q = `"${termo}"`;
    const g = (x) => `https://www.google.com/search?q=${encodeURIComponent(x)}`;
    return [
      { rotulo: 'Google', url: g(q) },
      { rotulo: 'Autos de infração / apreensão', url: g(`${q} ("auto de infração" OR "termo de apreensão" OR "termo de embargo" OR autuação OR apreensão)`) },
      { rotulo: 'IBAMA e MAPA', url: g(`${q} (site:ibama.gov.br OR site:agricultura.gov.br OR IBAMA OR MAPA)`) },
      { rotulo: 'Sites do governo', url: g(`${q} site:gov.br`) },
      { rotulo: 'Sementes / RENASEM', url: g(`${q} (RENASEM OR semente OR sementes OR cultivar OR "semente pirata")`) },
      // modelos do catálogo OSINT Brazuca (github.com/osintbrazuca/osint-brazuca, licença MIT)
      { rotulo: 'Embargos e autos (gov.br)', url: g(`${q} "auto de infração" | "embargo" | "termo de embargo" site:gov.br`) },
      { rotulo: 'Imóvel rural (CAR, CCIR)', url: g(`${q} "matrícula" | "CAR" | "CCIR" | "fazenda"`) },
      { rotulo: 'Licenças ambientais (PDF)', url: g(`${q} "licença ambiental" | "licença de operação" | "outorga" ext:pdf`) },
      { rotulo: 'Desmatamento, queimada', url: g(`${q} "desmatamento" | "queimada" | "trabalho escravo" | "grilagem"`) },
      { rotulo: 'Diários oficiais', url: g(`${q} ("diário oficial" OR site:queridodiario.ok.org.br)`) },
      { rotulo: 'Notícias', url: `https://www.google.com/search?tbm=nws&q=${encodeURIComponent(q)}` },
      { rotulo: 'Processos (Jusbrasil)', url: `https://www.jusbrasil.com.br/busca?q=${encodeURIComponent(q)}` },
      { rotulo: 'Portal da Transparência', url: `https://portaldatransparencia.gov.br/busca?termo=${encodeURIComponent(termo)}` },
    ];
  }

  // Consultas oficiais que só funcionam com a pessoa no site (têm "não sou um robô").
  // O programa abre o site e copia o dado certo; é só colar.
  // copiar: qual dado vai para a área de transferência (cnpj, cpf, doc = CNPJ ou CPF, nome)
  const CONSULTAS = [
    { grupo: 'Empresas e sócios', rotulo: 'Rede CNPJ (ligações entre empresas e sócios)', url: 'https://www.redecnpj.com.br/rede/', copiar: 'doc' },
    { grupo: 'Empresas e sócios', rotulo: 'Cartão CNPJ (Receita)', url: 'https://solucoes.receita.fazenda.gov.br/Servicos/cnpjreva/Cnpjreva_Solicitacao.asp', copiar: 'cnpj' },
    { grupo: 'Empresas e sócios', rotulo: 'Inscrição estadual RS', url: 'https://www.sefaz.rs.gov.br/consultas/contribuinte', copiar: 'doc' },
    { grupo: 'Empresas e sócios', rotulo: 'Inscrição estadual SC', url: 'https://sat.sef.sc.gov.br/tax.NET/Sat.Cadastro.Web/ComprovanteIE/Consulta.aspx', copiar: 'doc' },
    { grupo: 'Empresas e sócios', rotulo: 'Inscrição estadual PR', url: 'http://www.sintegra.fazenda.pr.gov.br/sintegra/', copiar: 'doc' },
    { grupo: 'Agro e meio ambiente', rotulo: 'IBAMA: autuações e áreas embargadas', url: URL_EMBARGOS, copiar: 'doc' },
    { grupo: 'Agro e meio ambiente', rotulo: 'IBAMA: certificado de regularidade', url: 'https://servicos.ibama.gov.br/ctf/publico/certificado_regularidade_consulta.php', copiar: 'doc' },
    { grupo: 'Agro e meio ambiente', rotulo: 'Processos no Ministério da Agricultura (SEI)', url: 'https://sei.agro.gov.br/sei/modulos/pesquisa/md_pesq_processo_pesquisar.php?acao_externa=protocolo_pesquisar&acao_origem_externa=protocolo_pesquisar&id_orgao_acesso_externo=0', copiar: 'nome' },
    { grupo: 'Agro e meio ambiente', rotulo: 'Processos no IBAMA (SEI)', url: 'https://sei.ibama.gov.br/sei/modulos/pesquisa/md_pesq_processo_pesquisar.php?acao_externa=protocolo_pesquisar&acao_origem_externa=protocolo_pesquisar&id_orgao_acesso_externo=0', copiar: 'nome' },
    { grupo: 'Agro e meio ambiente', rotulo: 'CAR (imóvel rural)', url: 'https://www.car.gov.br/publico/imoveis/index', copiar: 'nome' },
    { grupo: 'Agro e meio ambiente', rotulo: 'INCRA: imóveis rurais (SNCR)', url: 'https://sncr.serpro.gov.br/sncr-web/consultaPublica.jsf', copiar: 'nome' },
    { grupo: 'Agro e meio ambiente', rotulo: 'Confea: engenheiro agrônomo', url: 'https://consultaprofissional.confea.org.br', copiar: 'nome' },
    { grupo: 'Sanções, dívidas e processos', rotulo: 'Sanções (CEIS, CNEP)', url: 'https://portaldatransparencia.gov.br/sancoes/consulta?cadastro=1&ordenarPor=nomeSancionado&direcao=asc', copiar: 'doc' },
    { grupo: 'Sanções, dívidas e processos', rotulo: 'Restrição para contratar (SICAF)', url: 'https://www3.comprasnet.gov.br/sicaf-web/public/pages/consultas/consultarRestricaoContratarAdministracaoPublica.jsf', copiar: 'doc' },
    { grupo: 'Sanções, dívidas e processos', rotulo: 'Dívida ativa da União (PGFN)', url: 'https://www.dividaaberta.pgfn.gov.br/consultar-devedores', copiar: 'doc' },
    { grupo: 'Sanções, dívidas e processos', rotulo: 'Protestos em cartório', url: 'https://www.pesquisaprotesto.com.br/', copiar: 'doc' },
    { grupo: 'Sanções, dívidas e processos', rotulo: 'Débitos trabalhistas (TST)', url: 'https://cndt-certidao.tst.jus.br/inicio.faces', copiar: 'doc' },
    { grupo: 'Sanções, dívidas e processos', rotulo: 'Autos de infração trabalhistas', url: 'https://eprocesso.sit.trabalho.gov.br/ProcessoEletronico/Consultar/ProcessosPorEmpregador', copiar: 'cnpj' },
    { grupo: 'Sanções, dívidas e processos', rotulo: 'Certidão da Justiça Federal', url: 'https://certidao-unificada.cjf.jus.br/#/solicitacao-certidao', copiar: 'doc' },
  ];

  // Qual dado copiar para uma consulta: o primeiro CNPJ, CPF ou nome disponível
  function dadoParaConsulta(d, c) {
    const { cnpjs, cpfs } = documentosDa(d);
    const den = d.denunciado || {};
    const fp = d.fontesPublicas || {};
    const razao = ((fp.empresas || []).find((e) => e.dados) || {}).dados;
    const nome = M.separarDocumentos(den.nome || '').sobra || M.separarDocumentos(den.empresa || '').sobra || (razao && razao.razaoSocial) || '';
    const cnpj = cnpjs[0] ? M.formatarCNPJ(cnpjs[0]) : '';
    const cpf = cpfs[0] ? M.formatarCPF(cpfs[0]) : '';
    if (c.copiar === 'cnpj') return cnpj;
    if (c.copiar === 'cpf') return cpf;
    if (c.copiar === 'doc') return cnpj || cpf;
    return nome || cnpj || cpf;
  }

  // ---------- consultas automáticas extras ----------

  // Querido Diário (diários oficiais dos municípios). Devolve só os diários em que o termo aparece mesmo.
  const URLS_DIARIOS = [
    (q) => `https://api.queridodiario.ok.org.br/gazettes?querystring=${encodeURIComponent(q)}&size=10&excerpt_size=400&number_of_excerpts=2&sort_by=descending_date`,
    (q) => `https://queridodiario.ok.org.br/api/gazettes?querystring=${encodeURIComponent(q)}&size=10&excerpt_size=400&number_of_excerpts=2&sort_by=descending_date`,
  ];
  const semTags = (s) => String(s || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
  const comparavel = (s) => tirarAcentos(s).replace(/[^A-Z0-9]/g, '');
  function lerDiarios(termo, json) {
    if (!json || !Array.isArray(json.gazettes)) throw new Error('formato');
    const alvo = comparavel(termo);
    const itens = [];
    for (const g of json.gazettes) {
      const trechos = (g.excerpts || []).map(semTags).filter(Boolean);
      if (!trechos.some((t) => comparavel(t).includes(alvo))) continue;
      itens.push({ municipio: g.territory_name || '', uf: g.state_code || '', data: g.date || '', url: g.url || g.txt_url || '', trecho: trechos.find((t) => comparavel(t).includes(alvo)).slice(0, 400) });
    }
    // a busca respondeu com diários, mas nenhum cita o termo: resposta estranha, não "nada encontrado"
    if (json.gazettes.length && !itens.length) throw new Error('formato');
    return { total: Number(json.total_gazettes) || itens.length, itens };
  }

  // Portal da Transparência: CEIS (empresas inidôneas e suspensas) e CNEP (empresas punidas)
  const URL_SANCOES = (cadastro, dg) => `https://api.portaldatransparencia.gov.br/api-de-dados/${cadastro}?codigoSancionado=${dg}&pagina=1`;
  const URL_CHAVE_TRANSPARENCIA = 'https://portaldatransparencia.gov.br/api-de-dados/cadastrar-email';
  function lerSancoes(cadastro, dg, json) {
    if (!Array.isArray(json)) throw new Error('formato');
    const doc = (s) => M.soDigitos((s && (s.codigoFormatado || s.cnpjFormatado || s.cpfFormatado)) || '');
    const deste = json.filter((x) => doc(x.sancionado) === dg || doc(x.pessoa) === dg);
    // respondeu registros, mas nenhum deste CNPJ: o filtro não funcionou; não dá para afirmar nada
    if (json.length && !deste.length) throw new Error('formato');
    return deste.map((x) => ({
      cadastro: cadastro.toUpperCase(),
      sancionado: (x.sancionado && x.sancionado.nome) || (x.pessoa && (x.pessoa.nome || x.pessoa.razaoSocialReceita)) || '',
      tipo: (x.tipoSancao && (x.tipoSancao.descricaoResumida || x.tipoSancao.descricaoPortal)) || '',
      orgao: [x.orgaoSancionador && x.orgaoSancionador.nome, x.orgaoSancionador && x.orgaoSancionador.siglaUf].filter(Boolean).join(' / '),
      inicio: x.dataInicioSancao || '',
      fim: x.dataFimSancao || '',
      processo: x.numeroProcesso || '',
      multa: x.valorMulta || '',
      fundamentacao: (x.fundamentacao || []).map((f) => f.descricao || f.codigo).filter(Boolean).join('; '),
      link: x.linkPublicacao || '',
    }));
  }

  // OpenCNPJ: segunda fonte da Receita, usada quando a primeira falha. Lê nomes de campo variados.
  const URL_CNPJ_RESERVA = (dg) => `https://api.opencnpj.org/${dg}`;
  const FONTE_CNPJ_RESERVA = 'Receita Federal (cadastro CNPJ, via OpenCNPJ)';
  function resumirCnpjReserva(r) {
    const p = (...ks) => { for (const k of ks) { const v = r && r[k]; if (v != null && v !== '') return v; } return ''; };
    const razao = p('razao_social', 'razaoSocial', 'nome');
    if (!razao) throw new Error('formato');
    const tel = p('telefones', 'telefone');
    const socios = p('QSA', 'qsa', 'socios') || [];
    const cnaeP = p('cnae_principal', 'cnae_fiscal', 'atividade_principal');
    return {
      razaoSocial: razao,
      nomeFantasia: p('nome_fantasia', 'nomeFantasia', 'fantasia'),
      situacao: String(p('situacao_cadastral', 'descricao_situacao_cadastral', 'situacao')).toUpperCase(),
      dataSituacao: p('data_situacao_cadastral'),
      motivoSituacao: '', situacaoEspecial: '',
      abertura: p('data_inicio_atividade', 'abertura'),
      matrizFilial: p('matriz_filial', 'descricao_identificador_matriz_filial'),
      natureza: p('natureza_juridica'),
      porte: p('porte_empresa', 'porte'),
      capital: Number(String(p('capital_social')).replace(/\./g, '').replace(',', '.')) || p('capital_social'),
      simples: p('opcao_simples', 'opcao_pelo_simples') === 'S' || p('opcao_simples', 'opcao_pelo_simples') === true ? 'Sim' : '',
      mei: p('opcao_mei', 'opcao_pelo_mei') === 'S' || p('opcao_mei', 'opcao_pelo_mei') === true ? 'Sim' : '',
      atividade: typeof cnaeP === 'object' ? [cnaeP.codigo || cnaeP.code, cnaeP.descricao || cnaeP.text].filter(Boolean).join(' · ') : String(cnaeP || ''),
      atividadesSecundarias: (p('cnaes_secundarios', 'atividades_secundarias') || []).map((c) => (typeof c === 'object' ? [c.codigo || c.code, c.descricao || c.text].filter(Boolean).join(' · ') : String(c))),
      endereco: [p('tipo_logradouro'), p('logradouro'), p('numero'), p('complemento'), p('bairro')].map((x) => String(x || '').trim()).filter(Boolean).join(', '),
      municipio: [p('municipio', 'cidade'), p('uf')].filter(Boolean).join(' / '),
      cep: cep(p('cep')),
      telefones: (Array.isArray(tel) ? tel.map((t) => (typeof t === 'object' ? `${t.ddd || ''}${t.numero || ''}` : t)) : [tel]).map(telefone).filter(Boolean),
      email: p('email'),
      socios: (Array.isArray(socios) ? socios : []).map((s) => ({
        nome: s.nome_socio || s.nome || '',
        documento: s.cnpj_cpf_socio || s.cnpj_cpf_do_socio || '',
        qualificacao: s.qualificacao_socio || s.qual || '',
        entrada: s.data_entrada_sociedade || '',
        faixaEtaria: s.faixa_etaria || '',
        representante: s.nome_representante || s.nome_representante_legal || '',
      })).filter((s) => s.nome),
    };
  }

  // Termos que vão para os diários oficiais: CNPJs, razão social, nome e empresa (no máximo 6)
  function termosDiarios(d) {
    return termosDe(d).filter((t) => t.rotulo !== 'CPF' && t.rotulo !== 'Nome fantasia').slice(0, 6);
  }

  // ---------- HTML (bloco da ficha e relatório) ----------

  const linha = (rot, val) => (val ? `<tr><th>${esc(rot)}</th><td>${val}</td></tr>` : '');

  function htmlEmpresa(d, e, { relatorio = false } = {}) {
    const cab = `<div class="fp-emp-cab"><b>${esc(M.formatarCNPJ(e.cnpj))}</b>`;
    if (!e.dados) return `<div class="fp-emp fp-erro">${cab}</div><p>${esc(e.erro || 'Não foi possível consultar.')}</p></div>`;
    const x = e.dados;
    const ativa = /ATIVA/.test(x.situacao) && !/INATIVA/.test(x.situacao);
    const doDen = sociosDoDenunciado(d, x);
    // quem parece ser o denunciado vem primeiro; na tela, só os 8 primeiros (o resto abre num clique)
    const marcaDe = (s) => doDen.find((m) => m.nome === s.nome);
    const ordem = [...x.socios].sort((a, b) => (marcaDe(b) ? 1 : 0) - (marcaDe(a) ? 1 : 0));
    const linhaSocio = (s) => {
      const marca = marcaDe(s);
      return `<tr${marca ? ' class="fp-marcado"' : ''}><td>${esc(s.nome)}${marca ? ` <span class="fp-etq">${marca.porCpf ? 'CPF confere com o do denunciado' : 'nome parecido com o do denunciado'}</span>` : ''}${s.faixaEtaria ? `<div class="fraco">${esc(s.faixaEtaria)}</div>` : ''}${s.representante ? `<div class="fraco">Representante: ${esc(s.representante)}</div>` : ''}</td><td>${esc(s.qualificacao)}</td><td>${esc(dataBR(s.entrada))}</td><td>${esc(s.documento)}</td></tr>`;
    };
    const LIMITE = 8;
    const recolher = !relatorio && ordem.length > LIMITE + 2;
    const socios = ordem.length ? `<table class="fp-socios"><thead><tr><th>Sócios e administradores (${ordem.length})</th><th>Qualificação</th><th>Desde</th><th>CPF/CNPJ (parcial)</th></tr></thead>
      <tbody>${(recolher ? ordem.slice(0, LIMITE) : ordem).map(linhaSocio).join('')}</tbody>
      ${recolher ? `<tbody class="fp-resto" hidden>${ordem.slice(LIMITE).map(linhaSocio).join('')}</tbody>` : ''}</table>
      ${recolher ? `<button type="button" class="link fp-ver-todos">Ver todos os ${ordem.length}</button>` : ''}` : '<p class="fraco">A Receita não lista sócios para este CNPJ (comum em empresário individual e MEI).</p>';
    return `<div class="fp-emp">${cab}<span class="fp-sit ${ativa ? 'ok' : 'nao'}">${esc(x.situacao || '—')}${x.dataSituacao && !ativa ? ` desde ${esc(dataBR(x.dataSituacao))}` : ''}</span></div>
      <div class="fp-razao">${esc(x.razaoSocial)}${x.nomeFantasia ? ` <span class="fraco">· ${esc(x.nomeFantasia)}</span>` : ''}</div>
      <table class="fp-dados">
        ${linha('Motivo da situação', esc(x.motivoSituacao))}
        ${linha('Situação especial', esc(x.situacaoEspecial))}
        ${linha('Abertura', esc(dataBR(x.abertura)) + (x.matrizFilial ? ` · ${esc(x.matrizFilial)}` : ''))}
        ${linha('Natureza', esc(x.natureza) + (x.porte ? ` · ${esc(x.porte)}` : ''))}
        ${linha('Capital social', esc(dinheiro(x.capital)))}
        ${linha('Simples / MEI', [x.simples && `Simples: ${x.simples}`, x.mei && `MEI: ${x.mei}`].filter(Boolean).map(esc).join(' · '))}
        ${linha('Atividade principal', esc(x.atividade))}
        ${linha('Outras atividades', x.atividadesSecundarias.map(esc).join('<br>'))}
        ${linha('Endereço', esc(x.endereco))}
        ${linha('Município', esc(x.municipio) + (x.cep ? ` · CEP ${esc(x.cep)}` : ''))}
        ${linha('Telefone', esc(x.telefones.join(' · ')))}
        ${linha('E-mail', esc(String(x.email).toLowerCase()))}
      </table>
      ${socios}
      <div class="fp-fonte">Fonte: ${esc(e.fonte || FONTE_CNPJ)} · consultado em ${esc(quandoBR(e.consultadoEm))}</div></div>`;
  }

  const FONTE_DIARIOS = 'Querido Diário (Open Knowledge Brasil): diários oficiais dos municípios';
  const FONTE_SANCOES = 'Portal da Transparência (CGU): CEIS e CNEP';
  const AVISO_FORMATO = 'A consulta respondeu num formato inesperado. Confira direto no site.';

  // Diários oficiais: uma linha por termo pesquisado
  function htmlDiarios(fp) {
    const di = fp.diarios;
    if (!di) return '';
    const ts = di.termos || [];
    // todas falharam pelo mesmo motivo: um aviso só
    if (ts.length > 1 && ts.every((t) => t.erro && t.erro === ts[0].erro)) {
      return `<div class="fp-secao"><h4>Diários oficiais dos municípios</h4><p class="fp-aviso">Não foi possível consultar agora: ${esc(ts[0].erro)}</p>
        <div class="fp-fonte">Fonte: ${esc(FONTE_DIARIOS)} · tentativa em ${esc(quandoBR(di.consultadoEm))}</div></div>`;
    }
    const blocos = ts.map((t) => {
      const cab = `<div class="fp-ext-cab"><span class="fp-rot2">${esc(t.rotulo)}</span> <b>${esc(t.termo)}</b>`;
      if (t.erro) return `<div class="fp-ext">${cab} <span class="fp-aviso">${esc(t.erro)}</span></div></div>`;
      if (!t.itens.length) return `<div class="fp-ext">${cab} <span class="fraco">nenhuma menção encontrada</span></div></div>`;
      return `<div class="fp-ext">${cab} <span class="fp-qtd">${t.total} menção(ões)${t.total > t.itens.length ? `, ${t.itens.length} mais recentes abaixo` : ''}</span></div>
        <ul class="fp-mencoes">${t.itens.map((m) => `<li><b>${esc(m.municipio)}${m.uf ? '/' + esc(m.uf) : ''}</b> · ${esc(dataBR(m.data))}${m.url ? ` · <a href="#" data-url="${esc(m.url)}">abrir diário</a>` : ''}<div class="fp-trecho">“${esc(m.trecho)}”</div></li>`).join('')}</ul></div>`;
    }).join('');
    return `<div class="fp-secao"><h4>Diários oficiais dos municípios</h4>${blocos || '<p class="fraco">Nada para pesquisar.</p>'}
      <div class="fp-fonte">Fonte: ${esc(FONTE_DIARIOS)} · consultado em ${esc(quandoBR(di.consultadoEm))}</div></div>`;
  }

  // Sanções do governo federal (CEIS e CNEP)
  function htmlSancoes(fp) {
    const sa = fp.sancoes;
    if (!sa) return '';
    let corpo;
    if (sa.semChave) corpo = '<p class="fraco">Sem a chave gratuita do Portal da Transparência. O administrador cadastra em Dados e backup → Consultas automáticas.</p>';
    else corpo = (sa.porCnpj || []).map((s) => {
      const cab = `<div class="fp-ext-cab"><b>${esc(M.formatarCNPJ(s.cnpj))}</b>`;
      if (s.erro) return `<div class="fp-ext">${cab} <span class="fp-aviso">${esc(s.erro)}</span></div></div>`;
      if (!s.itens.length) return `<div class="fp-ext">${cab} <span class="fp-sit ok">nenhuma sanção</span></div></div>`;
      return `<div class="fp-ext">${cab} <span class="fp-sit nao">${s.itens.length} sanção(ões)</span></div>
        <ul class="fp-mencoes">${s.itens.map((x) => `<li><b>${esc(x.cadastro)} · ${esc(x.tipo)}</b>${x.orgao ? ` · ${esc(x.orgao)}` : ''}<div>${esc([x.inicio && 'de ' + x.inicio, x.fim && 'até ' + x.fim, x.processo && 'processo ' + x.processo, x.multa && 'multa R$ ' + x.multa].filter(Boolean).join(' · '))}</div>${x.fundamentacao ? `<div class="fp-trecho">${esc(x.fundamentacao)}</div>` : ''}</li>`).join('')}</ul></div>`;
    }).join('') || '<p class="fraco">Sem CNPJ para consultar.</p>';
    return `<div class="fp-secao"><h4>Sanções do governo federal</h4>${corpo}
      <div class="fp-fonte">Fonte: ${esc(FONTE_SANCOES)}${sa.consultadoEm ? ` · consultado em ${esc(quandoBR(sa.consultadoEm))}` : ''}</div></div>`;
  }

  // Relatório completo (vira PDF no processo principal)
  function htmlRelatorio(d, { emitidoPor = '', versao = '' } = {}) {
    const fp = d.fontesPublicas || {};
    const den = d.denunciado || {};
    const termos = termosDe(d);
    const css = `
      @page { size: A4; margin: 16mm 14mm; }
      body { font: 10.5pt/1.45 "Segoe UI", Arial, sans-serif; color: #17231e; margin: 0; }
      h1 { font-size: 16pt; margin: 0 0 2px; color: #154d39; }
      h2 { font-size: 12pt; margin: 18px 0 6px; color: #154d39; border-bottom: 1.5px solid #c9d3ce; padding-bottom: 3px; }
      .sub { color: #56665f; margin-bottom: 10px; }
      table { border-collapse: collapse; width: 100%; }
      .fp-dados th { text-align: left; width: 150px; color: #56665f; font-weight: 600; vertical-align: top; padding: 2px 8px 2px 0; }
      .fp-dados td { padding: 2px 0; }
      .fp-socios { margin-top: 8px; font-size: 9.5pt; }
      .fp-socios th { text-align: left; background: #e6f3ed; padding: 4px 6px; }
      .fp-socios td { border-bottom: 1px solid #e1e7e4; padding: 4px 6px; vertical-align: top; }
      .fp-marcado td { background: #fff4e5; }
      .fp-etq { color: #b54708; font-weight: 600; font-size: 8.5pt; }
      .fp-emp { margin-bottom: 14px; }
      .fp-socios tr, .fp-dados tr { page-break-inside: avoid; }
      .fp-emp-cab, .fp-razao { page-break-after: avoid; }
      .fp-emp-cab { display: flex; gap: 10px; align-items: baseline; font-size: 11.5pt; }
      .fp-sit { font-size: 9pt; font-weight: 700; padding: 1px 8px; border-radius: 8px; }
      .fp-sit.ok { background: #e6f3ed; color: #154d39; } .fp-sit.nao { background: #fdecea; color: #b42318; }
      .fp-razao { font-weight: 600; margin: 3px 0 6px; }
      .fraco { color: #85928c; font-size: 9pt; }
      .fp-fonte { color: #85928c; font-size: 8.5pt; margin-top: 6px; }
      .termos td { padding: 3px 6px; border-bottom: 1px solid #e1e7e4; vertical-align: top; }
      .termos a { color: #1f6b4f; margin-right: 8px; white-space: nowrap; }
      .fp-secao h4 { display: none; }
      .fp-ext { margin: 6px 0 10px; page-break-inside: avoid; }
      .fp-rot2 { color: #85928c; font-size: 9pt; }
      .fp-qtd { color: #b54708; font-weight: 600; font-size: 9.5pt; }
      .fp-aviso { color: #b54708; font-size: 9.5pt; }
      .fp-mencoes { margin: 4px 0 0 18px; padding: 0; font-size: 9.5pt; }
      .fp-mencoes li { margin-bottom: 5px; }
      .fp-trecho { color: #56665f; font-style: italic; }
      .fp-mencoes a { color: #1f6b4f; }
      .rodape { margin-top: 20px; color: #85928c; font-size: 8.5pt; border-top: 1px solid #e1e7e4; padding-top: 6px; }`;
    const empresas = (fp.empresas || []).map((e) => htmlEmpresa(d, e, { relatorio: true })).join('') || '<p class="fraco">Nenhum CNPJ consultado.</p>';
    return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>Fontes públicas</title><style>${css}</style></head><body>
      <h1>Fontes públicas · Denúncia ${esc(d.protocolo)}</h1>
      <div class="sub">${esc([den.nome, den.empresa].filter(Boolean).join(' · ') || 'Denunciado sem nome')}${fp.consultadoEm ? ` · última consulta em ${esc(quandoBR(fp.consultadoEm))}` : ''}</div>
      <h2>Cadastro na Receita Federal (CNPJ)</h2>
      ${empresas}
      ${fp.sancoes ? `<h2>Sanções</h2>${htmlSancoes(fp)}` : ''}
      ${fp.diarios ? `<h2>Diários oficiais</h2>${htmlDiarios(fp)}` : ''}
      <h2>Consultas oficiais (no site, com o dado indicado)</h2>
      <table class="termos">${CONSULTAS.map((c) => { const v = dadoParaConsulta(d, c); return `<tr><td>${esc(c.grupo)}</td><td><a href="${esc(c.url)}">${esc(c.rotulo)}</a></td><td>${esc(v || '—')}</td></tr>`; }).join('')}</table>
      <h2>Pesquisas em fontes abertas</h2>
      ${termos.length ? `<table class="termos">${termos.map((t) => `<tr><td><b>${esc(t.rotulo)}</b><br>${esc(t.termo)}</td><td>${pesquisasPara(t.termo).map((p) => `<a href="${esc(p.url)}">${esc(p.rotulo)}</a>`).join(' ')}</td></tr>`).join('')}</table>` : '<p class="fraco">Sem nome, empresa, CPF ou CNPJ para pesquisar.</p>'}
      <div class="rodape">Protocolo Denúncias ${esc(versao)} · relatório gerado em ${esc(quandoBR(new Date().toISOString()))}${emitidoPor ? ` por ${esc(emitidoPor)}` : ''}. Dados de fontes públicas, conforme a data de cada consulta. Lista de fontes inspirada no catálogo OSINT Brazuca.</div>
    </body></html>`.replace(/href="#" data-url="/g, 'href="');
  }

  const api = {
    FONTE_CNPJ, URL_CNPJ, URL_EMBARGOS, documentosDa, resumirCnpj, cpfConfere, sociosDoDenunciado, termosDe, pesquisasPara, htmlEmpresa, htmlRelatorio, quandoBR,
    CONSULTAS, dadoParaConsulta, URLS_DIARIOS, lerDiarios, termosDiarios, URL_SANCOES, URL_CHAVE_TRANSPARENCIA, lerSancoes,
    URL_CNPJ_RESERVA, FONTE_CNPJ_RESERVA, resumirCnpjReserva, FONTE_DIARIOS, AVISO_FORMATO, htmlDiarios, htmlSancoes,
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else raiz.Fontes = api;
})(typeof window !== 'undefined' ? window : globalThis);
