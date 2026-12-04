// Banco de dados local criptografado.
// Um único arquivo "denuncias.dat" + cópias de segurança na pasta "backups".
//
// Formato 2 (versão 1.2 em diante, com usuários):
//   - os dados são cifrados (AES-256-GCM) com uma CHAVE DOS DADOS aleatória;
//   - essa chave é guardada "embrulhada" (cifrada) uma vez para cada usuário, com uma chave derivada
//     da senha dele (scrypt), e uma vez com o CÓDIGO DE RECUPERAÇÃO do administrador;
//   - trocar ou redefinir a senha só reembrulha a chave: os dados e as cópias de segurança continuam
//     legíveis com a mesma chave dos dados.
// Formato 1 (versões 1.0 e 1.1): senha única. É convertido no primeiro acesso da versão 1.2.
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ARQUIVO = 'denuncias.dat';
const PASTA_BACKUP = 'backups';
const MANTER_BACKUPS = 60;
const FORMATO = 'denuncias-apassul';
const ALFABETO_CODIGO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sem 0/O e 1/I

function erroSenha(msg = 'Usuário ou senha incorretos.') {
  const e = new Error(msg);
  e.codigo = 'SENHA';
  return e;
}

function derivarChave(segredo, sal) {
  return crypto.scryptSync(String(segredo), sal, 32, { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
}

function cifrarBuffer(buf, chave) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', chave, iv);
  const dados = Buffer.concat([c.update(buf), c.final()]);
  return { iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), dados: dados.toString('base64') };
}

function decifrarBuffer(caixa, chave) {
  const d = crypto.createDecipheriv('aes-256-gcm', chave, Buffer.from(caixa.iv, 'base64'));
  d.setAuthTag(Buffer.from(caixa.tag, 'base64'));
  return Buffer.concat([d.update(Buffer.from(caixa.dados, 'base64')), d.final()]);
}

function normalizarLogin(login) {
  return String(login || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();
}

function normalizarCodigo(codigo) {
  return String(codigo || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function novoCodigo() {
  const b = crypto.randomBytes(20);
  let s = '';
  for (let i = 0; i < 20; i++) s += ALFABETO_CODIGO[b[i] % 32];
  return s.match(/.{4}/g).join('-');
}

function lerEnvelope(arquivo) {
  const env = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
  if (env.formato !== FORMATO) throw new Error('Arquivo de dados desconhecido.');
  return env;
}

// Formato 1: chave derivada direto da senha única
function abrirV1(env, senha) {
  const chave = derivarChave(senha, Buffer.from(env.sal, 'base64'));
  try {
    return JSON.parse(decifrarBuffer(env, chave).toString('utf8'));
  } catch {
    throw erroSenha('Senha incorreta.');
  }
}

class Armazenamento {
  constructor(pasta) {
    this.pasta = pasta;
    this.chave = null; // chave dos dados
    this.env = null; // { salId, acessos: { id: caixa }, recuperacao: caixa }
    this.banco = null;
  }

  get arquivo() { return path.join(this.pasta, ARQUIVO); }
  existe() { return fs.existsSync(this.arquivo); }
  aberto() { return !!this.banco; }
  formatoArquivo() { return this.existe() ? (lerEnvelope(this.arquivo).versao || 1) : 0; }

  // id do acesso no arquivo: não guarda o nome de usuário em texto aberto
  idAcesso(login, env = this.env) {
    return crypto.createHmac('sha256', Buffer.from(env.salId, 'base64')).update(normalizarLogin(login)).digest('hex').slice(0, 32);
  }

  embrulhar(segredo) {
    const sal = crypto.randomBytes(16);
    return { sal: sal.toString('base64'), ...cifrarBuffer(this.chave, derivarChave(segredo, sal)) };
  }

  static desembrulhar(caixa, segredo) {
    try {
      return decifrarBuffer(caixa, derivarChave(segredo, Buffer.from(caixa.sal, 'base64')));
    } catch {
      return null;
    }
  }

  // ---------- criação e entrada ----------

  // Cria o banco (formato 2) com o primeiro acesso. Retorna o código de recuperação.
  criar(login, senha, bancoInicial) {
    if (this.existe()) throw new Error('Já existe um banco de dados nesta pasta.');
    fs.mkdirSync(this.pasta, { recursive: true });
    this.iniciarEnvelope(bancoInicial);
    this.definirSenha(login, senha);
    const codigo = this.novoCodigoRecuperacao();
    this.gravar();
    return codigo;
  }

  iniciarEnvelope(banco) {
    this.chave = crypto.randomBytes(32);
    this.env = { salId: crypto.randomBytes(16).toString('base64'), acessos: {}, recuperacao: null };
    this.banco = banco;
  }

  // Converte um arquivo do formato 1 (senha única). O administrador é criado pelo chamador.
  // Retorna o código de recuperação.
  converterV1(senhaAntiga, login, senhaNova, prepararBanco) {
    const env = lerEnvelope(this.arquivo);
    if ((env.versao || 1) !== 1) throw new Error('Este banco já está atualizado.');
    const banco = abrirV1(env, senhaAntiga);
    this.copiaDeSeguranca('antes-usuarios');
    this.iniciarEnvelope(prepararBanco(banco));
    this.definirSenha(login, senhaNova);
    const codigo = this.novoCodigoRecuperacao();
    this.gravar();
    return codigo;
  }

  // Entra com usuário e senha. Retorna o banco aberto.
  entrar(login, senha) {
    const env = lerEnvelope(this.arquivo);
    if ((env.versao || 1) === 1) throw Object.assign(new Error('Banco da versão anterior.'), { codigo: 'V1' });
    const caixa = env.acessos[this.idAcesso(login, env)];
    const chave = caixa && Armazenamento.desembrulhar(caixa, senha);
    if (!chave) throw erroSenha();
    this.abrirCom(env, chave);
    return this.banco;
  }

  // Entra com o código de recuperação do administrador.
  entrarComCodigo(codigo) {
    const env = lerEnvelope(this.arquivo);
    const chave = env.recuperacao && Armazenamento.desembrulhar(env.recuperacao, normalizarCodigo(codigo));
    if (!chave) throw erroSenha('Código de recuperação incorreto.');
    this.abrirCom(env, chave);
    return this.banco;
  }

  abrirCom(env, chave) {
    this.banco = JSON.parse(decifrarBuffer(env, chave).toString('utf8'));
    this.chave = chave;
    this.env = { salId: env.salId, acessos: env.acessos, recuperacao: env.recuperacao };
    this.backupDiario();
  }

  fechar() {
    this.banco = null;
    this.chave = null;
    this.env = null;
  }

  // ---------- senhas ----------

  confereSenha(login, senha) {
    const caixa = this.env.acessos[this.idAcesso(login)];
    return !!(caixa && Armazenamento.desembrulhar(caixa, senha));
  }

  definirSenha(login, senha) {
    this.env.acessos[this.idAcesso(login)] = this.embrulhar(senha);
  }

  removerAcesso(login) {
    delete this.env.acessos[this.idAcesso(login)];
  }

  novoCodigoRecuperacao() {
    const codigo = novoCodigo();
    this.env.recuperacao = this.embrulhar(normalizarCodigo(codigo));
    return codigo;
  }

  // ---------- gravação ----------

  gravar() {
    if (!this.banco || !this.chave) throw new Error('Banco não está aberto.');
    this.banco.salvoEm = new Date().toISOString();
    const conteudo = JSON.stringify({
      formato: FORMATO, versao: 2,
      salId: this.env.salId, acessos: this.env.acessos, recuperacao: this.env.recuperacao,
      ...cifrarBuffer(Buffer.from(JSON.stringify(this.banco), 'utf8'), this.chave),
    });
    const tmp = this.arquivo + '.tmp';
    fs.writeFileSync(tmp, conteudo);
    fs.renameSync(tmp, this.arquivo);
  }

  // ---------- anexos (cada um num arquivo próprio, cifrado com a mesma chave dos dados) ----------

  get pastaAnexos() { return path.join(this.pasta, 'anexos'); }

  arquivoAnexo(id) {
    if (!/^[a-z0-9-]{6,40}$/.test(String(id))) throw new Error('Anexo inválido.');
    return path.join(this.pastaAnexos, id + '.anexo');
  }

  // Formato: 12 bytes do iv + 16 da etiqueta + dados cifrados
  gravarAnexo(id, buf) {
    if (!this.chave) throw new Error('Banco não está aberto.');
    fs.mkdirSync(this.pastaAnexos, { recursive: true });
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', this.chave, iv);
    const dados = Buffer.concat([c.update(buf), c.final()]);
    const tmp = this.arquivoAnexo(id) + '.tmp';
    fs.writeFileSync(tmp, Buffer.concat([iv, c.getAuthTag(), dados]));
    fs.renameSync(tmp, this.arquivoAnexo(id));
  }

  lerAnexo(id) {
    if (!this.chave) throw new Error('Banco não está aberto.');
    const arq = this.arquivoAnexo(id);
    if (!fs.existsSync(arq)) throw new Error('O arquivo deste anexo não foi encontrado na pasta de dados.');
    const buf = fs.readFileSync(arq);
    const d = crypto.createDecipheriv('aes-256-gcm', this.chave, buf.subarray(0, 12));
    d.setAuthTag(buf.subarray(12, 28));
    return Buffer.concat([d.update(buf.subarray(28)), d.final()]);
  }

  apagarAnexo(id) {
    try { fs.unlinkSync(this.arquivoAnexo(id)); } catch { /* já não existe */ }
  }

  // ---------- cópias de segurança ----------

  get pastaBackup() { return path.join(this.pasta, PASTA_BACKUP); }

  copiaDeSeguranca(sufixo) {
    if (!this.existe()) return null;
    fs.mkdirSync(this.pastaBackup, { recursive: true });
    const carimbo = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const destino = path.join(this.pastaBackup, `denuncias-${carimbo}${sufixo ? '-' + sufixo : ''}.dat`);
    fs.copyFileSync(this.arquivo, destino);
    this.limparBackups();
    return destino;
  }

  backup(sufixo) { return this.copiaDeSeguranca(sufixo); }

  backupDiario() {
    const hoje = new Date().toISOString().slice(0, 10);
    const dir = this.pastaBackup;
    const jaTem = fs.existsSync(dir) && fs.readdirSync(dir).some((f) => f.startsWith('denuncias-' + hoje));
    if (!jaTem) this.backup('diario');
  }

  limparBackups() {
    const lista = fs.readdirSync(this.pastaBackup).filter((f) => f.endsWith('.dat')).sort();
    while (lista.length > MANTER_BACKUPS) fs.unlinkSync(path.join(this.pastaBackup, lista.shift()));
  }

  listarBackups() {
    if (!fs.existsSync(this.pastaBackup)) return [];
    return fs.readdirSync(this.pastaBackup).filter((f) => /^denuncias-.*\.dat$/.test(f)).sort().reverse().map((f) => {
      const st = fs.statSync(path.join(this.pastaBackup, f));
      const m = f.match(/^denuncias-(\d{4}-\d{2}-\d{2})-(\d{2})-(\d{2})-(\d{2})(?:-(.*))?\.dat$/);
      return { arquivo: f, tamanho: st.size, quando: m ? `${m[1]}T${m[2]}:${m[3]}:${m[4]}Z` : st.mtime.toISOString(), motivo: m ? (m[5] || '') : '' };
    });
  }

  // Lê o conteúdo de uma cópia. Formato 2 com a mesma chave dos dados abre direto;
  // senão pede a senha da época (formato 1) ou usuário + senha da época (formato 2).
  lerBackup(nome, { senha, login } = {}) {
    const arq = path.join(this.pastaBackup, path.basename(nome));
    if (!fs.existsSync(arq)) throw new Error('Cópia não encontrada.');
    const env = lerEnvelope(arq);
    if ((env.versao || 1) === 1) {
      if (!senha) throw Object.assign(new Error('Esta cópia é da versão anterior. Digite a senha única que era usada na época.'), { codigo: 'PEDIR_SENHA_V1' });
      return abrirV1(env, senha);
    }
    try {
      return JSON.parse(decifrarBuffer(env, this.chave).toString('utf8'));
    } catch { /* chave diferente: banco recriado */ }
    if (!senha) throw Object.assign(new Error('Esta cópia é de outro banco. Digite um usuário e senha que valiam na época.'), { codigo: 'PEDIR_SENHA_V2' });
    const caixa = env.acessos[this.idAcesso(login, env)];
    const chave = caixa && Armazenamento.desembrulhar(caixa, senha);
    if (!chave) throw erroSenha();
    return JSON.parse(decifrarBuffer(env, chave).toString('utf8'));
  }
}

module.exports = { Armazenamento, normalizarLogin, normalizarCodigo };
