// Gera uma planilha Excel a partir das denúncias (mesma ordem de colunas da planilha antiga,
// com a situação escrita E pintada na linha).
'use strict';

const ExcelJS = require('exceljs');
const { STATUS, CULTURAS } = require('./app/modelo.js');

function br(iso) {
  if (!iso) return '';
  const [a, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${a}`;
}

const blocosDe = (d, lista) => (Array.isArray(d[lista]) ? d[lista] : []);
const parceirosDe = (d) => blocosDe(d, 'parceiros');
// Um valor por bloco; com mais de um, cada valor leva o nome: "MAPA: 123 | DRACO: 456"
function porBloco(d, lista, chaveNome, campo, fmt = (v) => v) {
  const todos = blocosDe(d, lista);
  return todos.filter((x) => x[campo]).map((x) => (todos.length > 1 ? `${x[chaveNome] || '?'}: ` : '') + fmt(x[campo])).join(' | ');
}
const porParceiro = (d, campo, fmt) => porBloco(d, 'parceiros', 'parceiro', campo, fmt);

async function exportarExcel(denuncias, destino) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Protocolo Denúncias';
  const ws = wb.addWorksheet('Lista Mestra', { views: [{ state: 'frozen', xSplit: 3, ySplit: 1 }] });

  const colunas = [
    ['Nº Geral', 9, (d) => d.numero],
    ['Ano', 7, (d) => d.ano],
    ['Protocolo interno', 12, (d) => d.protocolo],
    ['Situação', 22, (d) => d.status],
    ['Data recebimento', 13, (d) => br(d.dataRecebimento)],
    ['Vínculo denúncias anteriores', 16, (d) => d.vinculos],
    ['Forma de recebimento', 16, (d) => d.formaRecebimento],
    ...CULTURAS.map((c) => [c.nome, 8, (d) => (d.culturas[c.id] ? 'x' : '')]),
    ['Outras', 12, (d) => d.culturas.outras],
    ['Etapa', 18, (d) => d.etapa],
    ['Investigação privada Apassul', 22, (d) => d.investigacaoPrivada],
    ['Próxima ação', 30, (d) => d.proximaAcao],
    ['Data próxima ação', 13, (d) => br(d.dataProximaAcao)],
    ['Parceiros fiscalizadores', 22, (d) => parceirosDe(d).map((x) => x.parceiro || '(sem nome)').join(' | ')],
    ['Protocolo parceiro', 18, (d) => porParceiro(d, 'protocolo')],
    ['Datas de envio (parceiros)', 18, (d) => porParceiro(d, 'datasEnvio')],
    ['Status atual (parceiros)', 22, (d) => porParceiro(d, 'situacao')],
    ['Data de retorno (parceiros)', 14, (d) => porParceiro(d, 'dataRetorno', br)],
    ['Resumo (parceiros)', 22, (d) => porParceiro(d, 'resumo')],
    ['Retorno (parceiros)', 30, (d) => porParceiro(d, 'retorno')],
    ['Volume apreendido (parceiros)', 16, (d) => porParceiro(d, 'volume')],
    ['Observação (parceiros)', 26, (d) => porParceiro(d, 'observacao')],
    ['Órgãos fiscalizadores', 22, (d) => blocosDe(d, 'orgaos').map((x) => x.orgao || '(sem nome)').join(' | ')],
    ['Operação', 18, (d) => d.operacao || ''],
    ['Protocolo (órgãos)', 22, (d) => porBloco(d, 'orgaos', 'orgao', 'protocolo')],
    ['Datas de envio (órgãos)', 16, (d) => porBloco(d, 'orgaos', 'orgao', 'datasEnvio')],
    ['Situação (órgãos)', 22, (d) => porBloco(d, 'orgaos', 'orgao', 'situacao')],
    ['Data de retorno (órgãos)', 14, (d) => porBloco(d, 'orgaos', 'orgao', 'dataRetorno', br)],
    ['Resumo do retorno (órgãos)', 22, (d) => porBloco(d, 'orgaos', 'orgao', 'resumo')],
    ['Retorno recebido (órgãos)', 40, (d) => porBloco(d, 'orgaos', 'orgao', 'retorno')],
    ['Volume apreendido (órgãos)', 16, (d) => porBloco(d, 'orgaos', 'orgao', 'volume')],
    ['Observação (órgãos)', 26, (d) => porBloco(d, 'orgaos', 'orgao', 'observacao')],
    ['Nome infrator', 26, (d) => d.denunciado.nome],
    ['Contato', 18, (d) => d.denunciado.contato],
    ['Rede social', 26, (d) => d.denunciado.redeSocial],
    ['Empresa', 24, (d) => d.denunciado.empresa],
    ['CNPJ', 20, (d) => d.denunciado.cnpj],
    ['CPF', 16, (d) => d.denunciado.cpf || ''],
    ['Município(s)', 22, (d) => d.denunciado.municipio],
    ['Localidade / distrito', 18, (d) => d.denunciado.localidade || ''],
    ['Código IBGE', 12, (d) => (d.denunciado.municipios || []).map((m) => m.ibge).join(' / ')],
    ['Coordenadas', 26, (d) => d.denunciado.coordenadas],
    ['Endereço', 30, (d) => d.denunciado.endereco],
    ['Espécie / cultivar / preço por kg', 24, (d) => d.cultivar],
    ['Código denunciante', 12, (d) => d.codigoDenunciante],
    ['Observações', 40, (d) => d.observacoes],
  ];

  ws.columns = colunas.map(([header, width]) => ({ header, width }));
  const cab = ws.getRow(1);
  cab.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  cab.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E3D' } };
  cab.alignment = { vertical: 'middle', wrapText: true };
  cab.height = 32;

  const corDe = {};
  for (const s of STATUS) corDe[s.id] = 'FF' + s.cor.replace('#', '').toUpperCase();

  const ordenadas = [...denuncias].sort((a, b) => (a.numero || 0) - (b.numero || 0));
  for (const d of ordenadas) {
    const linha = ws.addRow(colunas.map(([, , f]) => {
      const v = f(d);
      return v === undefined || v === null ? '' : v;
    }));
    const fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: corDe[d.status] || 'FFFFFFFF' } };
    for (let c = 1; c <= 4; c++) linha.getCell(c).fill = fill;
    linha.alignment = { vertical: 'top', wrapText: false };
  }
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: colunas.length } };

  const leg = wb.addWorksheet('Legenda situações');
  leg.columns = [{ header: 'Situação', width: 26 }, { header: 'Significado', width: 60 }];
  leg.getRow(1).font = { bold: true };
  for (const s of STATUS) {
    const r = leg.addRow([s.id, s.desc]);
    r.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: corDe[s.id] } };
  }

  await wb.xlsx.writeFile(destino);
  return destino;
}

module.exports = { exportarExcel };
