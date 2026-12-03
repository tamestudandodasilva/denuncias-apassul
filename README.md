# Protocolo Denúncias (desktop, APASSUL)

Aplicativo de desktop (Electron) que substitui a planilha `00_Protocolo_Denúncias.xlsx`.
Instruções para quem usa: [LEIA-ME.txt](LEIA-ME.txt).

## Desenvolvimento

```bash
npm install
npm start
```

Montar a versão portátil para Windows (gera `dist/Protocolo-Denuncias-Windows-v<versão>.zip`):

```bash
npm run montar:windows
```

## Estrutura

| Arquivo | O que faz |
|---|---|
| `main.js` | Janela, canais IPC, sessão e perfis (admin/editor, conferidos aqui), migrações de dados |
| `preload.js` | Ponte segura entre a tela e o processo principal |
| `armazenamento.js` | Banco local criptografado (AES-256-GCM): chave dos dados embrulhada pela senha de cada usuário (scrypt) e pelo código de recuperação; backups |
| `importador.js` | Lê a planilha antiga (com senha) e converte a cor do protocolo em situação |
| `exportador.js` | Gera planilha Excel com as denúncias |
| `app/modelo.js` | Situações, listas, protocolo automático, leitura de coordenadas, checklist |
| `app/padronizar.js` | Leitura de municípios pela lista do IBGE e agrupamento de nomes parecidos |
| `app/municipios.js` | Lista de municípios (IBGE, via github.com/kelvins/municipios-brasileiros) |
| `app/autocompletar.js` | Sugestões ao digitar (substitui `<datalist>`) |
| `app/tela.js` | Telas: entrada, painel, lista, ficha, padronizar, mapa, usuários, dados e backup |

Os dados ficam em `Documentos/Denúncias APASSUL/` no computador de quem usa. Planilhas e
arquivos `.dat` estão no `.gitignore`: **dados de denúncias nunca devem ir para o repositório**.
