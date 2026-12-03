// Tira do LEIA-ME.txt o bloco "NOVIDADES DA VERSÃO x.y" da versão atual (vira a nota do release
// e aparece para quem vai atualizar).
'use strict';
const fs = require('fs');
const path = require('path');
const versao = require('../package.json').version;
const curta = versao.split('.').slice(0, 2).join('.');
const linhas = fs.readFileSync(path.join(__dirname, '..', 'LEIA-ME.txt'), 'utf8').split(/\r?\n/);
const ini = linhas.findIndex((l) => l.startsWith('NOVIDADES DA VERSÃO ' + versao) || l.startsWith('NOVIDADES DA VERSÃO ' + curta));
let notas = [];
if (ini >= 0) {
  for (let i = ini + 1; i < linhas.length && !/^[A-ZÀ-Ú0-9 ]{6,}$/.test(linhas[i].trim()); i++) notas.push(linhas[i]);
}
while (notas.length && !notas[notas.length - 1].trim()) notas.pop();
process.stdout.write((notas.length ? notas.join('\n') : `Versão ${versao}.`) + '\n');
