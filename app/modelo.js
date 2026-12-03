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

  const CULTURAS = [
    { id: 'soja', nome: 'Soja' },
    { id: 'trigo', nome: 'Trigo' },
    { id: 'forrageiraInverno', nome: 'Forr. Inverno' },
    { id: 'forrageiraVerao', nome: 'Forr. Verão' },
    { id: 'arroz', nome: 'Arroz' },
  ];

  const ORGAOS = ['MAPA', 'SEAPI', 'DRACO', 'DICRAB', 'CIDASC', 'Semente Segura II', 'Semente Segura III'];
  const PARCEIROS = ['Abrasem', 'CLB', 'GDM', 'Bayer', 'Biotrigo', 'Croplife'];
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
      culturas: { soja: false, forrageiraInverno: false, forrageiraVerao: false, trigo: false, arroz: false, outras: '' },
      status: 'NÃO ENVIADA',
      etapa: '',
      conferir: false,
      corOriginal: '',
      investigacaoPrivada: '',
      proximaAcao: '',
      dataProximaAcao: '',
      parceiros: { status: '', protocolo: '', datasEnvio: '', resumo: '', volume: '', situacao: '' },
      orgao: { orgaos: '', protocoloMapa: '', datasEnvio: '', observacao: '', retorno: '', resumo: '', volume: '', dataRetorno: '', situacao: '' },
      denunciado: { nome: '', contato: '', redeSocial: '', empresa: '', cnpj: '', municipio: '', municipios: [], localidade: '', coordenadas: '', endereco: '' },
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

  const api = {
    STATUS, STATUS_ABERTOS, ETAPAS, FORMAS, CULTURAS, ORGAOS, PARCEIROS, SITUACAO_ORGAO, RESUMOS_RETORNO,
    novaDenuncia, chaveProtocolo, proximoProtocolo, proximoNumero, lerCoordenadas, soDigitos, checklist,
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else raiz.Modelo = api;
})(typeof window !== 'undefined' ? window : globalThis);
