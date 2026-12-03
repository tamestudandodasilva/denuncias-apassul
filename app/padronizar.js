// Padronização de municípios (lista oficial IBGE) e de nomes de empresas e infratores.
// Usado pela tela "Padronizar" e pelo importador. Nada aqui altera dados: só sugere.
(function (raiz) {
  'use strict';

  const LISTA = typeof module === 'object' && module.exports ? require('./municipios.js') : raiz.MUNICIPIOS;
  const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'];
  const UF_PADRAO = 'RS';

  const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[-–'’`´.]/g, ' ').replace(/\s+/g, ' ').trim();

  function lev(a, b) {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    let ant = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const at = [i];
      for (let j = 1; j <= b.length; j++) {
        at[j] = Math.min(ant[j] + 1, at[j - 1] + 1, ant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      ant = at;
    }
    return ant[b.length];
  }

  // ---------------- Municípios ----------------
  const porNome = new Map();
  const porCodigo = new Map();
  for (const [ibge, nome, uf, lat, lng] of LISTA) {
    const m = { ibge, nome, uf, lat, lng };
    porCodigo.set(ibge, m);
    const k = norm(nome);
    if (!porNome.has(k)) porNome.set(k, []);
    porNome.get(k).push(m);
  }
  const semLigacao = (k) => k.replace(/\b(de|da|do|das|dos|d)\b/g, ' ').replace(/\s+/g, ' ').trim();
  const porNomeCurto = new Map();
  for (const [k, ms] of porNome) {
    const c = semLigacao(k);
    if (!porNomeCurto.has(c)) porNomeCurto.set(c, []);
    porNomeCurto.get(c).push(...ms);
  }
  const chavesNomes = [...porNome.keys()];

  const rotuloMunicipio = (m) => (m.uf === UF_PADRAO ? m.nome : `${m.nome}/${m.uf}`);
  const textoMunicipios = (lista) => (lista || []).map(rotuloMunicipio).join(' / ');

  function escolherUF(candidatos, ufDica) {
    return candidatos.find((m) => m.uf === ufDica) || candidatos.find((m) => m.uf === UF_PADRAO) || (candidatos.length === 1 ? candidatos[0] : null);
  }

  function buscarMunicipio(parte, ufDica) {
    const k = norm(parte);
    if (!k || k.length < 3) return null;
    const exato = porNome.get(k);
    if (exato) {
      const m = escolherUF(exato, ufDica);
      if (m) return { m, tipo: 'exato' };
    }
    const curto = porNomeCurto.get(semLigacao(k));
    if (curto) {
      const m = escolherUF(curto, ufDica);
      if (m) return { m, tipo: 'provavel' };
    }
    // erro de digitação: até 1 letra (nomes curtos) ou 2 letras (nomes longos) de diferença
    const limite = k.length >= 9 ? 2 : 1;
    let melhor = null;
    for (const c of chavesNomes) {
      if (Math.abs(c.length - k.length) > limite) continue;
      const d = lev(k, c);
      if (d > limite) continue;
      const m = escolherUF(porNome.get(c), ufDica);
      if (!m) continue;
      const pontos = d * 10 + (m.uf === (ufDica || UF_PADRAO) ? 0 : 5);
      if (!melhor || pontos < melhor.pontos) melhor = { m, pontos };
    }
    return melhor ? { m: melhor.m, tipo: 'provavel' } : null;
  }

  /**
   * Lê o texto livre do campo município, ex.: "Cidade A / Distrito B - RS", "Cidade A / Cidade B",
   * "Giruá/RS", "São Grabriel". Retorna municípios encontrados, o que sobrou (vai para
   * "localidade") e o tipo: exato | provavel | parcial | nao.
   */
  function analisarMunicipio(texto) {
    const original = String(texto || '').trim();
    if (!original) return null;
    let t = original
      .replace(/\d+\s*°[^|;\n]*?[NSWO]\b/gi, ' ') // coordenadas
      .replace(/-?\d{1,2}\.\d{3,}/g, ' ')
      .replace(/\(([^)]*)\)/g, ' ');
    let ufDica = '';
    const mUf = t.match(/(?:^|[\s\/,-])(RS|SC|PR|SP|MS|MT|GO|MG)\s*\.?\s*$/);
    if (mUf) ufDica = mUf[1];
    t = t.replace(/[–—]/g, '-');
    const RE_UF_FIM = new RegExp('[\\s\\-\\/,.]+(' + UFS.join('|') + ')[\\s.]*$', 'i');
    const partes = t.split(/[\/,;|\n]|\s+-\s+|\s+e\s+|\s+ou\s+/i)
      .map((p) => {
        let q = p.trim().replace(/[.;:]+$/, '');
        const u = q.match(RE_UF_FIM);
        if (u && q.length > u[0].length) {
          if (!ufDica) ufDica = u[1].toUpperCase();
          q = q.slice(0, q.length - u[0].length);
        }
        q = q.replace(/^\s*E\.\s*/, 'Entre ');
        return q.replace(/^\s*(interior de|distrito de|zona rural de|região de|regiao de|interior|cidade de|munic[ií]pio de)\s+/i, '').trim();
      })
      .filter(Boolean);

    const municipios = [];
    const sobras = [];
    let algumProvavel = false;
    for (const p of partes) {
      if (UFS.includes(p.toUpperCase().replace(/\./g, ''))) continue;
      if (/^(rs|brasil|br)$/i.test(p)) continue;
      let r = buscarMunicipio(p, ufDica);
      if (!r) {
        // "Nome do Município Nome da Localidade": município no começo, localidade depois
        const pal = p.split(/\s+/);
        for (let n = pal.length - 1; n >= 1 && !r; n--) {
          const ini = pal.slice(0, n).join(' ');
          const e = porNome.get(norm(ini));
          const m = e && escolherUF(e, ufDica);
          const resto = pal.slice(n).join(' ');
          if (m && !/^(de|da|do|das|dos)\b/i.test(resto)) { r = { m, tipo: 'exato' }; sobras.push(resto); }
        }
      }
      if (r) {
        if (!municipios.some((m) => m.ibge === r.m.ibge)) municipios.push(r.m);
        if (r.tipo === 'provavel') algumProvavel = true;
      } else if (/[a-zà-ú]{3,}/i.test(p)) {
        sobras.push(p.replace(/\s*-\s*RS$/i, '').trim());
      }
    }
    let tipo;
    if (!municipios.length) tipo = 'nao';
    else if (sobras.length) tipo = 'parcial';
    else if (algumProvavel) tipo = 'provavel';
    else tipo = 'exato';
    return { original, municipios, localidade: [...new Set(sobras)].join(' / '), tipo };
  }

  // ---------------- Nomes (empresas e infratores) ----------------
  const RE_CPF = /\b\d{3}\.?\d{3}\.?\d{3}-\d{2}\b/g;
  const RE_CNPJ = /\b\d{2}\.?\d{3}\.?\d{3}\/\d{4}-\d{2}\b/g;
  const RE_TEL = /(?:\(?\b\d{2}\)?\s*)?\b9?\s?\d{4}[\s.-]?\d{4}\b/g;

  // Parte "nome" de um campo: antes de " - ", "(", "," ou quebra de linha
  function parteNome(v) {
    return String(v || '').split(/\s[-–]\s|\(|,|\n/)[0].trim();
  }
  const chaveEmpresa = (v) => norm(v).replace(/\b(ltda|me|epp|eireli|s a|sa)\b/g, '').replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
  const chaveInfrator = (v) => norm(parteNome(v)).replace(/[^a-z ]/g, '').replace(/\s+/g, ' ').trim();

  // Preferir a grafia mais usada; empate: a com palavras mais comuns no conjunto (evita erro de
  // digitação), depois a que tem acentos e iniciais maiúsculas
  function melhorGrafia(variantes, freqPalavras) {
    const comum = (v) => norm(v.valor).split(' ').reduce((s, w) => s + Math.min(freqPalavras.get(w) || 0, 20), 0);
    const nota = (v) => v.n * 1000 + comum(v) * 10 + (/[À-ú]/.test(v.valor) ? 5 : 0) + (/^[A-ZÀ-Ú]/.test(v.valor) ? 3 : 0) + (v.valor === v.valor.toUpperCase() ? -4 : 0);
    return [...variantes].sort((a, b) => nota(b) - nota(a))[0].valor;
  }

  /**
   * Agrupa grafias parecidas. itens: [{id, valor, cnpj?}]. tipoCampo: 'empresa' | 'infrator'.
   * Retorna grupos [{chave, tipo: 'exato'|'parecido', variantes: [{valor, ids, n}], sugestao}].
   */
  function agruparNomes(itens, tipoCampo, ignorados = []) {
    const chaveDe = tipoCampo === 'empresa' ? chaveEmpresa : chaveInfrator;
    const freqPalavras = new Map();
    for (const it of itens) for (const w of norm(it.valor).split(' ')) if (w.length > 2) freqPalavras.set(w, (freqPalavras.get(w) || 0) + 1);
    const variantes = new Map(); // grafia -> {valor, chave, ids}
    for (const it of itens) {
      // infrator: compara só a parte do nome (o complemento, ex. " - CPF", fica como está)
      const v = (tipoCampo === 'infrator' ? parteNome(it.valor) : String(it.valor || '')).trim();
      if (!v || v === '*' || v.toLowerCase() === 'x') continue;
      const k = chaveDe(v);
      if (k.length < 3) continue;
      if (!variantes.has(v)) variantes.set(v, { valor: v, chave: k, ids: [], cnpjs: new Set() });
      const reg = variantes.get(v);
      reg.ids.push(it.id);
      const dg = String(it.cnpj || '').replace(/\D/g, '');
      if (dg.length === 14) reg.cnpjs.add(dg);
    }
    const lista = [...variantes.values()];
    const porCnpj = new Set();
    const pai = lista.map((_, i) => i);
    const raizDe = (i) => { while (pai[i] !== i) { pai[i] = pai[pai[i]]; i = pai[i]; } return i; };
    const unir = (a, b) => { pai[raizDe(a)] = raizDe(b); };
    for (let i = 0; i < lista.length; i++) {
      for (let j = i + 1; j < lista.length; j++) {
        const a = lista[i], b = lista[j];
        if (a.chave === b.chave) { unir(i, j); continue; }
        if (tipoCampo === 'empresa' && [...a.cnpjs].some((c) => b.cnpjs.has(c))) { unir(i, j); porCnpj.add(i); porCnpj.add(j); continue; }
        if (Math.abs(a.chave.length - b.chave.length) > 2) continue;
        const sa = a.chave.replace(/ /g, ''), sb = b.chave.replace(/ /g, '');
        const limite = Math.max(1, Math.floor(Math.min(sa.length, sb.length) / 7));
        if (sa === sb || lev(sa, sb) <= limite) unir(i, j);
      }
    }
    const grupos = new Map();
    lista.forEach((v, i) => {
      const r = raizDe(i);
      if (!grupos.has(r)) grupos.set(r, []);
      v.indice = i;
      grupos.get(r).push(v);
    });
    const ign = new Set(ignorados);
    return [...grupos.values()]
      .filter((g) => g.length > 1)
      .map((g) => {
        const vs = g.map((v) => ({ valor: v.valor, ids: v.ids, n: v.ids.length })).sort((a, b) => b.n - a.n || a.valor.localeCompare(b.valor));
        const chave = tipoCampo + ':' + [...new Set(g.map((v) => v.chave))].sort().join('||');
        const tipo = new Set(g.map((v) => v.chave)).size === 1 ? 'exato' : 'parecido';
        const motivo = tipo === 'exato' ? 'Só muda acento, maiúscula ou pontuação'
          : g.some((v) => porCnpj.has(v.indice)) ? 'Mesmo CNPJ (podem ser nome fantasia e razão social)' : 'Grafia parecida (possível erro de digitação)';
        return { chave, tipo, motivo, variantes: vs, sugestao: melhorGrafia(vs, freqPalavras) };
      })
      .filter((g) => !ign.has(g.chave))
      .sort((a, b) => (a.tipo === b.tipo ? b.variantes.reduce((s, v) => s + v.n, 0) - a.variantes.reduce((s, v) => s + v.n, 0) : a.tipo === 'exato' ? -1 : 1));
  }

  // Troca só a parte "nome", mantendo o que vem depois (ex.: " - 525.037.040-34")
  function trocarParteNome(valorAtual, novoNome, tipoCampo) {
    if (tipoCampo === 'empresa') return novoNome;
    const p = parteNome(valorAtual);
    return novoNome + String(valorAtual).slice(p.length);
  }

  /**
   * Encontra CPF, CNPJ e telefones digitados dentro do nome do infrator.
   * Retorna null se não houver nada a separar.
   */
  function separarDoNome(nome) {
    const v = String(nome || '');
    const cpfs = v.match(RE_CPF) || [];
    const cnpjs = v.match(RE_CNPJ) || [];
    let resto = v.replace(RE_CNPJ, ' ').replace(RE_CPF, ' ');
    const tels = (resto.match(RE_TEL) || []).filter((t) => t.replace(/\D/g, '').length >= 8);
    if (!cpfs.length && !cnpjs.length && !tels.length) return null;
    for (const t of tels) resto = resto.replace(t, ' ');
    resto = resto.replace(/\b(cpf|cnpj|rg|cel|celular|fone|tel|telefone|whats|whatsapp)\b\s*[:.]?/gi, ' ');
    const limpo = resto.replace(/\s*[-–:|,;]\s*(?=[-–:|,;]|$)/g, ' ').replace(/[-–:|,;]\s*$/g, '').replace(/^\s*[-–:|,;]\s*/, '').replace(/\(\s*\)/g, '').replace(/\s+/g, ' ').trim();
    return { nome: limpo, documentos: [...cnpjs, ...cpfs], cpfs: cpfs.map((x) => x.trim()), cnpjs: cnpjs.map((x) => x.trim()), telefones: tels.map((t) => t.trim()) };
  }

  const api = {
    norm, lev, analisarMunicipio, buscarMunicipio, rotuloMunicipio, textoMunicipios, porCodigo,
    agruparNomes, trocarParteNome, separarDoNome, parteNome, LISTA,
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else raiz.Padronizar = api;
})(typeof window !== 'undefined' ? window : globalThis);
