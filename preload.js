'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const chamar = (canal) => (...args) => ipcRenderer.invoke(canal, ...args);

contextBridge.exposeInMainWorld('api', {
  estado: chamar('estado'),
  // acesso
  criarBanco: chamar('criarBanco'),
  converterBanco: chamar('converterBanco'),
  entrar: chamar('entrar'),
  recuperarAcesso: chamar('recuperarAcesso'),
  bloquear: chamar('bloquear'),
  trocarSenha: chamar('trocarSenha'),
  // usuários (administrador)
  listarUsuarios: chamar('listarUsuarios'),
  listarCadastros: chamar('listarCadastros'),
  salvarCadastro: chamar('salvarCadastro'),
  excluirCadastro: chamar('excluirCadastro'),
  criarUsuario: chamar('criarUsuario'),
  alterarUsuario: chamar('alterarUsuario'),
  redefinirSenha: chamar('redefinirSenha'),
  novoCodigoRecuperacao: chamar('novoCodigoRecuperacao'),
  // denúncias
  listar: chamar('listar'),
  salvar: chamar('salvar'),
  excluir: chamar('excluir'),
  aplicarLote: chamar('aplicarLote'),
  lerPadronizacao: chamar('lerPadronizacao'),
  ignorarPadronizacao: chamar('ignorarPadronizacao'),
  // denunciantes (lista protegida)
  abrirDenunciantes: chamar('abrirDenunciantes'),
  listarDenunciantes: chamar('listarDenunciantes'),
  fecharDenunciantes: chamar('fecharDenunciantes'),
  codigosDenunciantes: chamar('codigosDenunciantes'),
  salvarDenunciante: chamar('salvarDenunciante'),
  excluirDenunciante: chamar('excluirDenunciante'),
  importarDenunciantes: chamar('importarDenunciantes'),
  escolherPlanilhaDenunciantes: chamar('escolherPlanilhaDenunciantes'),
  // ações de combate
  listarAcoes: chamar('listarAcoes'),
  salvarAcao: chamar('salvarAcao'),
  excluirAcao: chamar('excluirAcao'),
  // anexos (ações e denúncias)
  anexar: chamar('anexar'),
  anexarDados: chamar('anexarDados'),
  anexarLink: chamar('anexarLink'),
  abrirAnexo: chamar('abrirAnexo'),
  lerAnexo: chamar('lerAnexo'),
  textoDoAnexo: chamar('textoDoAnexo'),
  previaAnexo: chamar('previaAnexo'),
  miniaturas: chamar('miniaturas'),
  salvarMiniatura: chamar('salvarMiniatura'),
  removerAnexo: chamar('removerAnexo'),
  // planilhas e cópias
  escolherPlanilha: chamar('escolherPlanilha'),
  importarPlanilha: chamar('importarPlanilha'),
  exportarExcel: chamar('exportarExcel'),
  fazerBackup: chamar('fazerBackup'),
  listarBackups: chamar('listarBackups'),
  restaurarBackup: chamar('restaurarBackup'),
  abrirPasta: chamar('abrirPasta'),
  abrirLink: chamar('abrirLink'),
  gerarPdf: chamar('gerarPdf'),
  escolherArquivos: chamar('escolherArquivos'),
  // atualização do programa
  verificarAtualizacao: chamar('verificarAtualizacao'),
  atualizarAgora: chamar('atualizarAgora'),
  aoProgressoAtualizacao: (fn) => ipcRenderer.on('progressoAtualizacao', (_e, p) => fn(p)),
});
