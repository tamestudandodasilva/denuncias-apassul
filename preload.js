'use strict';
const { contextBridge, ipcRenderer } = require('electron');

const chamar = (canal) => (...args) => ipcRenderer.invoke(canal, ...args);

contextBridge.exposeInMainWorld('api', {
  estado: chamar('estado'),
  criarBanco: chamar('criarBanco'),
  abrirBanco: chamar('abrirBanco'),
  bloquear: chamar('bloquear'),
  listar: chamar('listar'),
  salvar: chamar('salvar'),
  excluir: chamar('excluir'),
  escolherPlanilha: chamar('escolherPlanilha'),
  importarPlanilha: chamar('importarPlanilha'),
  exportarExcel: chamar('exportarExcel'),
  trocarSenha: chamar('trocarSenha'),
  fazerBackup: chamar('fazerBackup'),
  abrirPasta: chamar('abrirPasta'),
  abrirLink: chamar('abrirLink'),
  aplicarLote: chamar('aplicarLote'),
  lerPadronizacao: chamar('lerPadronizacao'),
  ignorarPadronizacao: chamar('ignorarPadronizacao'),
});
