// Troca o ícone e as informações de versão do .exe do Electron (sem precisar do Windows/Wine).
'use strict';
const fs = require('fs');
const ResEdit = require('resedit');

const [, , exe, ico, versao] = process.argv;
const dados = fs.readFileSync(exe);
const pe = ResEdit.NtExecutable.from(dados, { ignoreCert: true });
const res = ResEdit.NtExecutableResource.from(pe);

const icone = ResEdit.Data.IconFile.from(fs.readFileSync(ico));
const grupos = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
const idGrupo = grupos.length ? grupos[0].id : 1;
const idioma = grupos.length ? grupos[0].lang : 1033;
ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, idGrupo, idioma, icone.icons.map((i) => i.data));

const vi = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0];
const [a, b, c] = versao.split('.').map(Number);
vi.setFileVersion(a, b, c, 0, 1033);
vi.setProductVersion(a, b, c, 0, 1033);
vi.setStringValues({ lang: 1033, codepage: 1200 }, {
  FileDescription: 'Protocolo Denúncias',
  ProductName: 'Protocolo Denúncias',
  CompanyName: 'APASSUL',
  OriginalFilename: 'Protocolo Denúncias.exe',
  InternalName: 'Protocolo Denúncias',
  LegalCopyright: '',
});
vi.outputToResourceEntries(res.entries);

res.outputResource(pe);
fs.writeFileSync(exe, Buffer.from(pe.generate()));
console.log('Ícone e versão aplicados em', exe);
