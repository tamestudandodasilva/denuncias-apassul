// Banco de dados local criptografado (AES-256-GCM, chave derivada da senha com scrypt).
// Um único arquivo "denuncias.dat" + cópias de segurança diárias na pasta "backups".
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ARQUIVO = 'denuncias.dat';
const PASTA_BACKUP = 'backups';
const MANTER_BACKUPS = 60;

function derivarChave(senha, sal) {
  return crypto.scryptSync(String(senha), sal, 32, { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
}

function cifrar(obj, chave, sal) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', chave, iv);
  const dados = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return JSON.stringify({
    formato: 'denuncias-apassul', versao: 1,
    sal: sal.toString('base64'), iv: iv.toString('base64'),
    tag: c.getAuthTag().toString('base64'), dados: dados.toString('base64'),
  });
}

function decifrar(conteudo, senha) {
  const env = JSON.parse(conteudo);
  if (env.formato !== 'denuncias-apassul') throw new Error('Arquivo de dados desconhecido.');
  const sal = Buffer.from(env.sal, 'base64');
  const chave = derivarChave(senha, sal);
  try {
    const d = crypto.createDecipheriv('aes-256-gcm', chave, Buffer.from(env.iv, 'base64'));
    d.setAuthTag(Buffer.from(env.tag, 'base64'));
    const txt = Buffer.concat([d.update(Buffer.from(env.dados, 'base64')), d.final()]).toString('utf8');
    return { banco: JSON.parse(txt), chave, sal };
  } catch {
    const e = new Error('Senha incorreta.');
    e.codigo = 'SENHA';
    throw e;
  }
}

class Armazenamento {
  constructor(pasta) {
    this.pasta = pasta;
    this.chave = null;
    this.sal = null;
    this.banco = null;
  }

  get arquivo() { return path.join(this.pasta, ARQUIVO); }
  existe() { return fs.existsSync(this.arquivo); }
  aberto() { return !!this.banco; }

  criar(senha) {
    if (this.existe()) throw new Error('Já existe um banco de dados nesta pasta.');
    fs.mkdirSync(this.pasta, { recursive: true });
    this.sal = crypto.randomBytes(16);
    this.chave = derivarChave(senha, this.sal);
    this.banco = { versao: 1, criadoEm: new Date().toISOString(), denuncias: [] };
    this.gravar();
    return this.banco;
  }

  abrir(senha) {
    const r = decifrar(fs.readFileSync(this.arquivo, 'utf8'), senha);
    this.banco = r.banco;
    this.chave = r.chave;
    this.sal = r.sal;
    this.backupDiario();
    return this.banco;
  }

  fechar() {
    this.banco = null;
    this.chave = null;
  }

  trocarSenha(atual, nova) {
    decifrar(fs.readFileSync(this.arquivo, 'utf8'), atual); // confere a atual
    this.backup('antes-troca-senha');
    this.sal = crypto.randomBytes(16);
    this.chave = derivarChave(nova, this.sal);
    this.gravar();
  }

  gravar() {
    if (!this.banco || !this.chave) throw new Error('Banco não está aberto.');
    this.banco.salvoEm = new Date().toISOString();
    const tmp = this.arquivo + '.tmp';
    fs.writeFileSync(tmp, cifrar(this.banco, this.chave, this.sal));
    fs.renameSync(tmp, this.arquivo);
  }

  backup(sufixo) {
    if (!this.existe()) return null;
    const dir = path.join(this.pasta, PASTA_BACKUP);
    fs.mkdirSync(dir, { recursive: true });
    const carimbo = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const destino = path.join(dir, `denuncias-${carimbo}${sufixo ? '-' + sufixo : ''}.dat`);
    fs.copyFileSync(this.arquivo, destino);
    this.limparBackups();
    return destino;
  }

  backupDiario() {
    const dir = path.join(this.pasta, PASTA_BACKUP);
    const hoje = new Date().toISOString().slice(0, 10);
    const jaTem = fs.existsSync(dir) && fs.readdirSync(dir).some((f) => f.startsWith('denuncias-' + hoje));
    if (!jaTem) this.backup('diario');
  }

  limparBackups() {
    const dir = path.join(this.pasta, PASTA_BACKUP);
    const lista = fs.readdirSync(dir).filter((f) => f.endsWith('.dat')).sort();
    while (lista.length > MANTER_BACKUPS) fs.unlinkSync(path.join(dir, lista.shift()));
  }

  restaurar(arquivoBackup, senha) {
    const r = decifrar(fs.readFileSync(arquivoBackup, 'utf8'), senha);
    this.backup('antes-restaurar');
    this.banco = r.banco;
    this.chave = r.chave;
    this.sal = r.sal;
    this.gravar();
    return this.banco;
  }
}

module.exports = { Armazenamento };
