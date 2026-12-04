// Importa a planilha "00_Protocolo_Denúncias.xlsx" (com ou sem senha) para o formato do aplicativo.
// A situação de cada denúncia, que na planilha é indicada pela COR da célula do protocolo,
// é lida a partir da aba "Legenda cores" e vira um campo de verdade.
'use strict';

const ExcelJS = require('exceljs');
const officeCrypto = require('officecrypto-tool');
const Modelo = require('./app/modelo.js');
const { STATUS, novaDenuncia } = Modelo;
const Padronizar = require('./app/padronizar.js');

// Cores que não estão na legenda, mas cujo significado foi confirmado pela equipe.
const CORES_CONFIRMADAS = {
  'rgb:FF00B0F0': 'VÁLIDA', // azul-ciano usado em 2025/2026
};

// Cores parecidas com as da legenda, mas não idênticas (pintadas à mão ao longo dos anos).
// São convertidas, mas ficam marcadas para conferência.
const CORES_APROXIMADAS = {
  'rgb:FFEE0000': 'NÃO FISCALIZADA',
  'rgb:FFFF66CC': 'INVESTIGAR',
  'theme:7:0.40': 'ENVIADA',
};

function chaveCor(fill) {
  if (!fill || fill.type !== 'pattern' || fill.pattern === 'none' || !fill.fgColor) return null;
  const c = fill.fgColor;
  if (c.argb) return 'rgb:' + c.argb.toUpperCase();
  if (c.theme !== undefined) return `theme:${c.theme}:${(c.tint || 0).toFixed(2)}`;
  return null;
}

function texto(v) {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return dataBR(v);
  if (typeof v === 'object') {
    if (v.richText) return v.richText.map((p) => p.text).join('').trim();
    if (v.text !== undefined) return texto(v.text);
    if (v.result !== undefined) return texto(v.result);
    if (v.hyperlink) return String(v.hyperlink);
    return '';
  }
  return String(v).trim();
}

function dataISO(v) {
  if (v instanceof Date && !isNaN(v)) {
    // As datas do Excel chegam em UTC à meia-noite
    return v.toISOString().slice(0, 10);
  }
  const t = texto(v);
  const m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (m) {
    const ano = m[3].length === 2 ? '20' + m[3] : m[3];
    return `${ano}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }
  return '';
}

function dataBR(d) {
  const iso = d.toISOString().slice(0, 10);
  const [a, m, dia] = iso.split('-');
  return `${dia}/${m}/${a}`;
}

function marcado(v) {
  return texto(v) !== '';
}

async function lerPlanilha(buffer, senha) {
  if (officeCrypto.isEncrypted(buffer)) {
    if (!senha) {
      const e = new Error('A planilha está protegida por senha.');
      e.codigo = 'SENHA';
      throw e;
    }
    try {
      buffer = await officeCrypto.decrypt(buffer, { password: String(senha) });
    } catch (err) {
      const e = new Error('Senha incorreta ou arquivo não pôde ser aberto.');
      e.codigo = 'SENHA';
      throw e;
    }
  }
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  return wb;
}

function lerLegenda(wb) {
  const mapa = {};
  const ws = wb.getWorksheet('Legenda cores');
  if (!ws) return mapa;
  ws.eachRow((row) => {
    const cor = chaveCor(row.getCell(2).fill);
    const rotulo = texto(row.getCell(3).value).toUpperCase();
    if (cor && rotulo) {
      const st = STATUS.find((s) => s.id === rotulo);
      if (st) mapa[cor] = st.id;
    }
  });
  return mapa;
}

/**
 * Converte a planilha em uma lista de denúncias.
 * Retorna { denuncias, resumo } — resumo traz contagens para mostrar ao usuário.
 */
async function importarPlanilha(buffer, senha) {
  const wb = await lerPlanilha(buffer, senha);
  const ws = wb.getWorksheet('Lista Mestra') || wb.worksheets[0];
  const legenda = lerLegenda(wb);

  // Descobre as colunas pelo cabeçalho (há nomes repetidos, então guardamos a ordem)
  const cab = [];
  ws.getRow(1).eachCell({ includeEmpty: true }, (cell, col) => {
    cab[col] = texto(cell.value).toUpperCase().replace(/\s+/g, ' ').trim();
  });
  const achar = (nome, ocorrencia = 1) => {
    let n = 0;
    for (let i = 1; i < cab.length; i++) {
      if (cab[i] === nome && ++n === ocorrencia) return i;
    }
    return -1;
  };
  const C = {
    numero: achar('NUMERO GERAL'),
    ano: achar('ANO'),
    protocolo: achar('PROTOCOLO INTERNO'),
    data: achar('DATA RECEBIMENTO'),
    vinculo: achar('VÍNCULO DENUNCIAS ANTERIORES'),
    forma: achar('FORMA DE RECEBIMENTO'),
    soja: achar('SOJA'),
    forrInv: achar('FORR. INVERNO'),
    forrVer: achar('FORR. VERÃO'),
    trigo: achar('TRIGO'),
    arroz: achar('ARROZ'),
    outras: achar('OUTRAS'),
    etapa: achar('STATUS DA DENÚNCIA'),
    invPrivada: achar('INVESTIGAÇÃO PRIVADA APASSUL'),
    encaminhamento: achar('ENCAMINHAMENTO FUTURO'),
    parStatus: achar('STATUS PARCEIROS FISCALIZADORES'),
    parProtocolo: achar('PROTOCOLO'),
    parDatas: achar('DATAS DE ENVIO', 1),
    parResumo: achar('RESUMO', 1),
    parVolume: achar('VOLUME APREENDIDO', 1),
    parSituacao: achar('STATUS ATUAL', 1),
    orgaos: achar('ORGÃOS FISCALIZADOR'),
    protMapa: achar('PROTOCOLO MAPA'),
    orgDatas: achar('DATAS DE ENVIO', 2),
    orgObs: achar('OBSERVAÇÃO'),
    orgRetorno: achar('STATUS DE RETORNO'),
    orgResumo: achar('RESUMO', 2),
    orgVolume: achar('VOLUME APREENDIDO', 2),
    orgDataRetorno: achar('DATA DE RETORNO'),
    orgSituacao: achar('STATUS ATUAL', 2),
    nome: achar('NOME INFRATOR'),
    contato: achar('CONTATO'),
    rede: achar('REDE SOCIAL'),
    empresa: achar('EMPRESA'),
    cnpj: achar('CNPJ'),
    municipio: achar('MUNICÍPIO'),
    coord: achar('COORDENADAS'),
    endereco: achar('ENDEREÇO'),
    cultivar: achar('ESPÉCIE CULTIVAR PREÇO PORKG'),
    denunciante: achar('CÓDIGO DENUNCIANTE'),
    obs: achar('OBSERVAÇÕES'),
  };
  const faltando = Object.entries(C).filter(([, v]) => v < 0).map(([k]) => k);

  const denuncias = [];
  const resumo = { total: 0, porStatus: {}, aConferir: 0, semCor: 0, coresDesconhecidas: {}, colunasNaoEncontradas: faltando };
  const agora = new Date().toISOString();

  ws.eachRow((row, r) => {
    if (r === 1) return;
    const v = (col) => (col > 0 ? row.getCell(col).value : null);
    const t = (col) => texto(v(col));
    const temAlgo = [C.numero, C.protocolo, C.nome, C.empresa, C.municipio].some((c) => t(c));
    if (!temAlgo) return;

    const d = novaDenuncia();
    d.numero = parseInt(t(C.numero), 10) || null;
    d.ano = parseInt(t(C.ano), 10) || null;
    d.protocolo = t(C.protocolo);
    d.dataRecebimento = dataISO(v(C.data));
    d.vinculos = t(C.vinculo);
    d.formaRecebimento = t(C.forma);
    d.culturas = {
      soja: marcado(v(C.soja)),
      forrageiraInverno: marcado(v(C.forrInv)),
      forrageiraVerao: marcado(v(C.forrVer)),
      trigo: marcado(v(C.trigo)),
      arroz: marcado(v(C.arroz)),
      outras: (() => {
        const o = t(C.outras);
        return o.toLowerCase() === 'x' ? 'Outras' : o;
      })(),
    };
    d.etapa = t(C.etapa);
    d.investigacaoPrivada = t(C.invPrivada);
    d.proximaAcao = t(C.encaminhamento);
    d.parceiros = {
      status: t(C.parStatus),
      protocolo: t(C.parProtocolo),
      datasEnvio: t(C.parDatas),
      resumo: t(C.parResumo),
      volume: t(C.parVolume),
      situacao: t(C.parSituacao),
    };
    d.orgao = {
      orgaos: t(C.orgaos),
      protocoloMapa: t(C.protMapa),
      datasEnvio: t(C.orgDatas),
      observacao: t(C.orgObs),
      retorno: t(C.orgRetorno),
      resumo: t(C.orgResumo),
      volume: t(C.orgVolume),
      dataRetorno: dataISO(v(C.orgDataRetorno)),
      situacao: t(C.orgSituacao),
    };
    d.denunciado = {
      nome: t(C.nome),
      contato: t(C.contato),
      redeSocial: t(C.rede),
      empresa: t(C.empresa),
      cpf: '',
      cnpj: t(C.cnpj),
      municipio: t(C.municipio),
      municipios: [],
      localidade: '',
      coordenadas: t(C.coord),
      endereco: t(C.endereco),
    };
    // Município: se o texto bate exatamente com a lista oficial (só muda acento, maiúscula ou "/RS"),
    // já entra padronizado; os demais ficam para revisão na tela "Padronizar".
    const analise = Padronizar.analisarMunicipio(d.denunciado.municipio);
    let notaMun = '';
    if (analise && analise.tipo === 'exato') {
      d.denunciado.municipios = analise.municipios.map(({ ibge, nome, uf }) => ({ ibge, nome, uf }));
      const novo = Padronizar.textoMunicipios(analise.municipios);
      if (novo !== d.denunciado.municipio) notaMun = `; município "${d.denunciado.municipio}" padronizado como "${novo}"`;
      d.denunciado.municipio = novo;
      resumo.municipiosPadronizados = (resumo.municipiosPadronizados || 0) + 1;
    }
    // Parceiros: um bloco por parceiro (Abrasem, CLB, GDM...)
    d.parceiros = Modelo.converterParceiros(d.parceiros);
    // Órgãos: só os 5 oficiais; "Semente Segura II/III" vai para Operação; o resto para a observação
    if (Modelo.arrumarOrgaos(d.orgao)) resumo.orgaosArrumados = (resumo.orgaosArrumados || 0) + 1;
    // um bloco por órgão; a operação vira campo da denúncia
    Object.assign(d, Modelo.converterOrgaos(d.orgao));
    delete d.orgao;
    // A coluna da planilha mistura CNPJ e CPF: cada um vai para o seu campo
    if (Modelo.moverDocumentos(d.denunciado)) resumo.cpfsSeparados = (resumo.cpfsSeparados || 0) + 1;
    d.cultivar = t(C.cultivar);
    d.codigoDenunciante = t(C.denunciante);
    d.observacoes = t(C.obs);
    Modelo.retirarAndamento(d); // a ficha não tem mais o bloco "Andamento"

    // Situação a partir da cor do protocolo
    const cor = chaveCor(row.getCell(C.protocolo > 0 ? C.protocolo : 1).fill);
    d.corOriginal = cor || '';
    if (cor && legenda[cor]) {
      d.status = legenda[cor];
    } else if (cor && CORES_CONFIRMADAS[cor]) {
      d.status = CORES_CONFIRMADAS[cor];
    } else if (cor && CORES_APROXIMADAS[cor]) {
      d.status = CORES_APROXIMADAS[cor];
      d.conferir = true;
      resumo.aConferir++;
    } else {
      d.status = 'A CLASSIFICAR';
      d.conferir = true;
      resumo.aConferir++;
      if (cor) resumo.coresDesconhecidas[cor] = (resumo.coresDesconhecidas[cor] || 0) + 1;
      else resumo.semCor++;
    }

    d.criadoEm = d.dataRecebimento ? d.dataRecebimento + 'T12:00:00.000Z' : agora;
    d.atualizadoEm = agora;
    d.historico = [{ quando: agora, usuario: 'Importação', texto: 'Importada da planilha Excel' + (cor ? ` (cor ${cor})` : ' (sem cor)') + notaMun }];

    denuncias.push(d);
    resumo.porStatus[d.status] = (resumo.porStatus[d.status] || 0) + 1;
  });

  // Garante número geral único
  let maior = denuncias.reduce((m, d) => Math.max(m, d.numero || 0), 0);
  const vistos = new Set();
  for (const d of denuncias) {
    if (!d.numero || vistos.has(d.numero)) d.numero = ++maior;
    vistos.add(d.numero);
    d.id = 'd' + d.numero;
  }
  resumo.total = denuncias.length;
  return { denuncias, resumo };
}

// Planilha "Código Denunciantes": EMPRESA | CÓDIGO | DENUNCIANTE (uma ou mais colunas).
// Retorna { denunciantes: [{ codigo, empresa, nomes }], resumo }.
async function lerDenunciantes(buffer, senha) {
  const wb = await lerPlanilha(buffer, senha);
  const chave = (v) => texto(v).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  for (const ws of wb.worksheets) {
    for (let h = 1; h <= Math.min(10, ws.rowCount); h++) {
      const cab = ws.getRow(h);
      const cols = { empresa: 0, codigo: 0, nomes: [] };
      for (let c = 1; c <= ws.columnCount; c++) {
        const k = chave(cab.getCell(c).value);
        if (!cols.codigo && /^COD/.test(k)) cols.codigo = c;
        else if (!cols.empresa && /^EMPRESA/.test(k)) cols.empresa = c;
        else if (/^DENUNCIANTE/.test(k)) cols.nomes.push(c);
      }
      if (!cols.codigo || !cols.empresa) continue;
      const denunciantes = [];
      const resumo = { total: 0, semCodigo: 0, repetidos: [], comNome: 0, colunasDenunciante: cols.nomes.length };
      const vistos = new Set();
      for (let r = h + 1; r <= ws.rowCount; r++) {
        const row = ws.getRow(r);
        const empresa = texto(row.getCell(cols.empresa).value).replace(/\s+/g, ' ');
        const nomes = cols.nomes.map((c) => texto(row.getCell(c).value).replace(/\s+/g, ' ')).filter(Boolean);
        const cod = texto(row.getCell(cols.codigo).value);
        if (!empresa && !nomes.length && !cod) continue;
        const codigo = /^\d+$/.test(cod) ? parseInt(cod, 10) : NaN;
        if (!Number.isFinite(codigo)) { resumo.semCodigo++; continue; }
        if (vistos.has(codigo)) { resumo.repetidos.push(codigo); continue; }
        vistos.add(codigo);
        denunciantes.push({ codigo, empresa, nomes });
        if (nomes.length) resumo.comNome++;
      }
      resumo.total = denunciantes.length;
      return { denunciantes, resumo };
    }
  }
  throw new Error('Não encontrei as colunas EMPRESA e CÓDIGO nesta planilha.');
}

module.exports = { importarPlanilha, lerDenunciantes };
