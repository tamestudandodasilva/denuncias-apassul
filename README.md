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

## Publicar uma versão nova

1. Suba a versão em `package.json`. Não escreva descrição das mudanças em lugar nenhum (nem no LEIA-ME, nem na publicação, nem nos commits): a publicação sai só com o nome e o número da versão.
2. Junte no `main`. Se a versão do `package.json` ainda não foi publicada, a publicação roda sozinha
   (enviar a etiqueta `v1.2.1` também dispara).
3. A automação `.github/workflows/publicar.yml` monta o zip para Windows e publica em
   [protocolo-denuncias-versoes](https://github.com/tamestudandodasilva/protocolo-denuncias-versoes)
   (repositório **público só com os instaladores**). Os programas instalados encontram a versão
   nova sozinhos e oferecem atualizar.

Configuração (uma vez): segredo `TOKEN_PUBLICAR_VERSOES` neste repositório, com um *fine-grained
token* que tenha **Contents: Read and write** apenas no repositório de versões.

## Estrutura

| Arquivo | O que faz |
|---|---|
| `main.js` | Janela, canais IPC, sessão e perfis (admin/editor, conferidos aqui), migrações de dados |
| `preload.js` | Ponte segura entre a tela e o processo principal |
| `armazenamento.js` | Banco local criptografado (AES-256-GCM): chave dos dados embrulhada pela senha de cada usuário (scrypt) e pelo código de recuperação; backups |
| `importador.js` | Lê a planilha antiga (com senha) e converte a cor do protocolo em situação |
| `atualizador.js` | Atualização automática do programa (consulta o repositório público de versões, confere SHA-256, troca os arquivos) |
| `exportador.js` | Gera planilha Excel com as denúncias |
| `app/modelo.js` | Situações, listas, protocolo automático, leitura de coordenadas, checklist |
| `app/padronizar.js` | Leitura de municípios pela lista do IBGE e agrupamento de nomes parecidos |
| `app/municipios.js` | Lista de municípios (IBGE, via github.com/kelvins/municipios-brasileiros) |
| `app/autocompletar.js` | Sugestões ao digitar (substitui `<datalist>`) |
| `app/tela.js` | Telas: entrada, painel, lista, ficha, padronizar, mapa, usuários, dados e backup |

Os dados ficam em `Documentos/Denúncias APASSUL/` no computador de quem usa. Planilhas e
arquivos `.dat` estão no `.gitignore`: **dados de denúncias nunca devem ir para o repositório**.
