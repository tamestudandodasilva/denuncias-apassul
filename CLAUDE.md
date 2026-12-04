# Contexto do projeto — Protocolo Denúncias (APASSUL)

## O que é
Programa de computador (Electron 45, Windows) para registrar e acompanhar
denúncias de sementes piratas da APASSUL. Tudo em português.
- Código: este repositório (`tamestudandodasilva/denuncias-apassul`, branch `main`).
- Versões publicadas: repositório público `tamestudandodasilva/protocolo-denuncias-versoes`.
- Versão atual: **1.4.7**.

## Como combinamos de trabalhar (IMPORTANTE)
1. **Sempre que eu pedir algo, faça perguntas antes** para confirmar que entendeu
   e para contribuir com sugestões. Exceção: quando eu só aprovo algo que você
   já propôs ("sim, lance a 1.4.x").
2. **Não consultar `api.github.com` sem login** em loop: gasta a cota que o
   atualizador do programa usa. Para conferir se uma versão saiu, use o link de
   download do arquivo (`.../releases/download/v1.4.x/...`), ou a ferramenta do
   GitHub já conectada.
3. Normalmente: mostrar a mudança antes e lançar só depois da minha aprovação,
   a não ser que eu diga "lançar direto".
4. Pouca poluição visual: nada de textos de ajuda longos na tela. O contexto
   essencial fica num botão (?) que abre um balão (função `ajuda(texto)` em
   `app/tela.js`). Exemplos de preenchimento vão como placeholder dentro do campo.

## Estrutura
- `inicio.js` carrega `main.js`: canais IPC envolvidos em `resposta()`,
  dados cifrados (AES-256-GCM) em `Documentos\Denúncias APASSUL\denuncias.dat`
  e anexos cifrados na pasta `anexos/`.
- `preload.js` expõe `window.api`.
- `app/`: index.html, tela.js (quase todas as telas), acoes.js (aba Ações),
  modelo.js, estilo.css, padronizar.js, autocompletar.js, listas.js, vida.js,
  municipios.js.
- Os scripts da tela são clássicos e dividem variáveis globais:
  `denuncias`, `acoes`, `ficha`, `fichaAcao`, `ligacoesIdx`.
- O CSS novo vai em seções por versão no fim do `estilo.css`, antes de
  "menos movimento".
- A pasta `teste-visual/` (servidor de teste com dados falsos e `teste-acoes.js`)
  fica só no computador principal, fora do Git.

## Como lançar uma versão
1. Commit das mudanças. Mensagem no padrão "Versão 1.4.x: resumo", lista de
   mudanças e a linha `Co-Authored-By: Claude ...`.
2. Subir o `"version"` no `package.json` (ex.: 1.4.5 → 1.4.6) no mesmo envio.
3. Push no `main`. O workflow `.github/workflows/publicar.yml` gera e publica
   sozinho (leva de 3 a 5 min):
   - `Protocolo-Denuncias-app-v1.4.x.asar` e `.sha256`
   - `Protocolo-Denuncias-Windows-v1.4.x.zip` e `.sha256`
4. Os computadores atualizam pelo atualizador do programa.

Atenção ao editar no Windows: salve sempre em **UTF-8**. Da 1.3.1 à 1.4.5 o
`package.json` foi gravado com a codificação errada e o nome do programa
("Protocolo Denúncias") ficou com acentos estragados, piorando a cada versão;
com isso o programa esquecia o último login e o som a cada atualização.
Corrigido na 1.4.6; agora a montagem (`scripts/montar-windows.sh`) para com
erro se o nome não estiver exatamente "Protocolo Denúncias".
Não mudar o nome do programa: a pasta interna do Windows depende dele.

Atenção: qualquer push no `main` dispara o workflow. Para enviar algo que não
é versão nova (ex.: só documentação), coloque `[skip ci]` na mensagem do commit.

## O que já foi feito (recente)
- 1.3.x: todas as listas iguais à de empresas e municípios.
- 1.4.0 e 1.4.1: aba **Ações** (investigações privadas e operações com órgãos).
  Cada ação tem código 001/26, situação, tipo (privada/órgão), culturas, prazo
  com aviso de vencido, linha do tempo de etapas, situação individual de cada
  denúncia dentro da ação, resultado (apreensão, autuações), anexos cifrados e
  histórico. O que acontece na ação vai para o histórico das denúncias.
- 1.4.2: lista de ações em tabela limpa, com barra de andamento dos casos; página
  da ação em uma coluna com faixa de números no topo; histórico recolhível.
- 1.4.3: limpeza visual do programa todo (explicações foram para o (?)).
  Na lista de Denúncias, etiqueta "Ação 001/25" e faixa colorida (roxo =
  investigação privada, azul = órgão público) nas denúncias que estão em
  alguma ação. Novo filtro "Em alguma ação".
- 1.4.4: ficha da denúncia mais enxuta. Saíram o (?) do código do denunciante,
  "lista oficial do IBGE" e o "Lido como…" das coordenadas; a localidade
  ganhou (?).
- 1.4.5: cada ação tem cor própria (10 cores, pela ordem de criação; função
  `corAcao()` em `acoes.js`), na lista de Ações, na página da ação e nas últimas
  ações do Painel. As etiquetas na lista de Denúncias continuam roxas ou azuis.

- 1.4.6: nome do programa com os acentos corrigidos no `package.json` (volta a
  guardar último login e som entre as versões) e trava na montagem.
- 1.4.7: **Fontes públicas (OSINT)** na ficha da denúncia, seção "6 · Fontes
  públicas" (`app/fontes.js` é compartilhado entre tela e processo principal;
  consultas em `main.js`, canal `buscarFontes`). Ao salvar (primeira vez ou
  CNPJ novo) consulta sozinho:
  - CNPJ na Receita via BrasilAPI (reserva: OpenCNPJ) com sócios; sócio cujo
    CPF parcial confere com o do denunciado fica destacado;
  - menções nos diários oficiais (Querido Diário) por nome, empresa, razão
    social e CNPJ;
  - sanções CEIS/CNEP (Portal da Transparência), com chave gratuita que o
    administrador cadastra em Dados e backup (guardada cifrada no banco).
  Resultado fica em `d.fontesPublicas` (só o processo principal grava; o
  `salvar` preserva). Também: 19 consultas oficiais com um clique (abre o site
  e copia CNPJ/CPF/nome), pesquisas Google prontas (modelos do catálogo
  OSINT Brazuca, github.com/osintbrazuca/osint-brazuca, MIT) e relatório PDF.
  Resposta em formato inesperado vira aviso ("confira no site"), nunca
  "nada encontrado".

## Pendente
- **Calendário das ações**: vou mandar o calendário e quero isso no
  programa (ainda não começou).
- **Fontes públicas, conferir no computador real**: Querido Diário, Portal da
  Transparência e OpenCNPJ foram feitos pela documentação e testados com
  respostas de exemplo; o ambiente de nuvem do Claude não alcança esses
  sites. Na primeira denúncia real, conferir se aparecem resultados ou avisos.
- **Outras empresas dos mesmos sócios** automático: exige baixar a base de
  sócios da Receita (vários GB). Por enquanto, botão "Rede CNPJ".
- CPF não tem consulta pública gratuita: só pesquisas, sem contratar serviço.
