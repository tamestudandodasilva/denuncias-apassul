// Ponto de entrada do programa.
// Se a atualização automática já baixou uma versão mais nova (em %APPDATA%\Protocolo Denúncias\
// atualizacoes), carrega ela; senão, carrega a versão que veio no .zip.
'use strict';

const { app } = require('electron');
const path = require('path');
const Atualizador = require('./atualizador.js');

let carregada = false;
try {
  const embutida = require('./package.json').version;
  const pasta = Atualizador.pastaAtualizacoes(app);
  // tenta da mais nova para a mais antiga; a que não carregar é marcada e não volta a ser usada
  for (let i = 0; i < 10 && !carregada; i++) {
    const arq = Atualizador.escolherVersao(pasta, embutida);
    if (!arq) break;
    try {
      require(path.join(arq, 'main.js'));
      carregada = true;
    } catch (err) {
      try { require('original-fs').writeFileSync(path.join(path.dirname(arq), 'ruim'), String((err && err.stack) || err)); } catch { /* */ }
    }
  }
} catch { /* qualquer problema aqui: usa a versão do .zip */ }

if (!carregada) require('./main.js');
