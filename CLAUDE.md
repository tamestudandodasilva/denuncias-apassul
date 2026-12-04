# Contexto do projeto — Protocolo Denúncias (APASSUL)

## O que é
Programa de computador (Electron 45, Windows) para registrar e acompanhar
denúncias de sementes piratas da APASSUL. Tudo em português.
- Código: este repositório (`tamestudandodasilva/denuncias-apassul`, branch `main`).
- Versões publicadas: repositório público `tamestudandodasilva/protocolo-denuncias-versoes`.
- Versão atual: **1.4.23**.

## Como combinamos de trabalhar (IMPORTANTE)
1. **Sempre que eu pedir algo, faça perguntas antes** para confirmar que entendeu
   e para contribuir com sugestões. Exceção: quando eu só aprovo algo que você
   já propôs ("sim, lance a 1.4.x"). **"Sempre me faça perguntas"** (pedido
   reforçado em dez/2026): antes de cada pedido novo, perguntar (com opções
   e prévia quando for visual), mesmo que pareça simples.
2. **Não consultar `api.github.com` sem login** em loop: gasta a cota que o
   atualizador do programa usa. Para conferir se uma versão saiu, use o link de
   download do arquivo (`.../releases/download/v1.4.x/...`), ou a ferramenta do
   GitHub já conectada.
3. Normalmente: mostrar a mudança antes e lançar só depois da minha aprovação,
   a não ser que eu diga "lançar direto".
4. Pouca poluição visual: nada de textos de ajuda longos na tela. O contexto
   essencial fica num botão (?) que abre um balão (função `ajuda(texto)` em
   `app/tela.js`). Exemplos de preenchimento vão como placeholder dentro do campo.

## Pontos de volta (códigos que eu combino com você)
- **ante10**: commit `8144daea11e79385ad39719508a2f79706b94898` (etiqueta local `ante10`;
  o servidor recusou enviar a etiqueta). Visual das fichas como era antes da
  revisão em duas colunas da 1.4.15 (já com os órgãos/parceiros da ação na
  ficha da denúncia). Se eu disser "volte para ante10", restaurar o visual
  desse ponto (app/acoes.js, app/tela.js, app/estilo.css), sem perder o que
  veio depois e não for visual, e mostrar antes de lançar.

## Estrutura
- `inicio.js` carrega `main.js`: canais IPC envolvidos em `resposta()`,
  dados cifrados (AES-256-GCM) em `Documentos\Denúncias APASSUL\denuncias.dat`
  e anexos cifrados na pasta `anexos/`.
- `preload.js` expõe `window.api`.
- `app/`: index.html, tela.js (quase todas as telas), acoes.js (aba Ações),
  anexos.js (grade de miniaturas e visualizador, usado nas ações e denúncias),
  vendor/pdfjs (pdf.js da Mozilla, copiado de `node_modules/pdfjs-dist`;
  `pdfjs-dist` fica em devDependencies para não ir inteiro no programa),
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
- 1.4.7: seção "6 · Fontes públicas" (OSINT: Receita, diários oficiais,
  sanções, consultas oficiais e pesquisas prontas). **Não agradou e foi
  retirada na 1.4.8**, que volta ao código da 1.4.6 e apaga o que a 1.4.7
  guardou (`d.fontesPublicas` e `configFontes`). O código ficou no commit
  70c1358, se um dia quiser aproveitar algo. Antes de refazer algo assim,
  perguntar como quero o visual.
- 1.4.8: igual à 1.4.6 (fontes públicas retiradas).
- 1.4.9: anexos em **miniaturas**, nas ações e agora também nas denúncias
  (seção "6 · Anexos", depois de salvar). Foto, print, vídeo (1º quadro e
  duração), PDF (1ª página e nº de páginas), conversa do WhatsApp (.txt ou .zip
  exportado, em balões), Word/LibreOffice (começo do texto), Excel .xlsx e
  CSV (grade com as primeiras linhas), foto do iPhone HEIC (decodificada no
  main com `heic-decode`; a montagem apaga as cópias da libheif que não usa),
  ZIP com fotos (mosaico); o resto (.xls/.doc antigos, áudio) vira um quadro
  colorido com a extensão. Canal `previaAnexo` para HEIC, xlsx e fotos do ZIP. Clicar abre dentro do programa (setas ← →,
  Esc); o que não dá para mostrar tem "Abrir no Windows". Anexa pelo botão,
  arrastando arquivos ou com Ctrl+V (print). As miniaturas são feitas uma vez
  e guardadas cifradas como `<id do anexo>-m.anexo`. Canais genéricos
  `anexar`, `anexarDados`, `lerAnexo`, `textoDoAnexo`, `miniaturas`,
  `salvarMiniatura`, `abrirAnexo`, `removerAnexo` com (tipo 'acao'|'denuncia', id).
  O `salvar` da denúncia preserva `anexos`/`anexosRemovidos` do banco.
- 1.4.10: visualizador de anexos corrigido: com um só anexo a foto ia para a
  faixa da esquerda (as setas somem e a grade se deslocava) e prints altos
  passavam da altura da tela.
  A janela de "Anexar" abre mostrando todos os arquivos (antes abria
  filtrando por "Fotos e prints").
  **Links nos anexos** (ações e denúncias): botão "Adicionar link" (ou Ctrl+V
  de um link fora de campo), com descrição opcional. O programa busca título,
  resumo e imagem de prévia da página (og:title/og:image, canal `anexarLink`);
  sem prévia (ex.: e-mail do Gmail/Outlook, que precisa de login) fica um
  cartão colorido com o tipo do site. Abre no navegador. Links do denunciado
  continuam no campo "Rede social / links" do bloco 2 · Denunciado.
  Na página da ação, em tela larga (≥ 1600 px), "Denúncias em aberto nestes
  municípios" fica numa coluna à direita que acompanha a rolagem; em tela
  menor continua embaixo da lista de denúncias.
- 1.4.11: a coluna da direita não agradou. "Denúncias em aberto nestes
  municípios" voltou para baixo da lista de denúncias da ação, como acordeão
  (recolhido; clicar no título abre; lembra a última escolha em localStorage
  `sugestoesAbertas`; mostra até 60, com rolagem).
- 1.4.12: **Relatório da ação em PDF** (botão "Relatório PDF" no topo da
  ação salva): números, ficha, denúncias com a situação na ação, linha do
  tempo, resultado, observações e miniaturas dos anexos. `app/relatorio.js`
  monta o HTML; o canal `gerarPdf` imprime numa janela escondida sem
  JavaScript (printToPDF, A4, rodapé com páginas), salva onde a pessoa
  escolher e abre o PDF. Não leva CPF/CNPJ nem contato dos denunciados.
- 1.4.13: no relatório, **tudo clicável**: links de anexo viram links do PDF;
  arquivos (fotos, vídeos, PDFs, planilhas...) vão **dentro do PDF** (pdf-lib,
  `embutirAnexos` no main.js) e a miniatura abre o arquivo no Adobe Reader /
  Foxit (ação JavaScript `exportDataObject`; no HTML a miniatura aponta para
  `https://anexo.invalid/<id>`, trocado depois de impresso). Também ficam no
  painel de anexos (clipe). Passando de 20 MB com vídeo, pergunta se leva os
  vídeos; os que ficam fora aparecem como "não incluído no PDF". A pessoa
  usa Adobe e Foxit (navegador não abre anexo embutido).
- 1.4.14: linha do tempo do relatório PDF arrumada (bolinhas saíam cortadas
  na margem da página; agora centradas na linha) e linhas em branco dentro
  de uma etapa viram um espaço pequeno entre parágrafos.
  **Ficha salva com cara de informação registrada** ("formulário sóbrio"):
  ação e denúncia já salvas ganham a classe `.salva` (`fichaSobria()` em
  tela.js): campos sem borda, fundo cinza leve, texto em negrito, sem
  placeholders; campo vazio mostra um traço (classe `.vazio`); nas opções
  (culturas, órgãos, parceiros) as marcadas ficam fortes e as outras
  apagadas. Continua tudo editável direto (a pessoa não quis botão Editar).
  Nova ação/denúncia continua como formulário normal.
  **Anexos nas etapas da linha do tempo**: na janela "Registrar etapa"
  (botão, arrastar, Ctrl+V, link com Enter). Os arquivos ficam esperando na
  janela e só são gravados ao registrar (canal `escolherArquivos` lê sem
  gravar); gravam na hora como os outros anexos, com `anexo.etapa = id da
  etapa`; a etapa em si vai ao salvar a ação. Aparecem como miniaturas
  embaixo da etapa (ação e linha do tempo da denúncia; clique abre o
  visualizador, `Anexos.abrir`), na seção Anexos com "Etapa dd/mm" e no PDF
  embaixo da etapa (clicáveis). Etapa apagada: os anexos ficam como gerais.
- 1.4.15: **órgãos e parceiros da ação entram na ficha da denúncia**
  (seções Órgãos/Parceiros fiscalizadores), `sincronizarBlocos()` no main.js,
  chamado ao salvar a ação. Bloco criado pela ação guarda `.acoes` (ids);
  se a denúncia já tinha o bloco, usa o dela (sem marca). A situação no
  órgão acompanha o caso: Fiscalizada/Não fiscalizada iguais; Enviada ao
  órgão/Em investigação → AGUARDANDO FISCALIZAÇÃO (Aguardando/Descartada não
  mexem). Saiu da ação (ou o órgão saiu): bloco criado pela ação e sem nada
  escrito à mão sai; com algo escrito fica, sem a marca. Não preenche data
  nem observação (a pessoa só quis a situação). Ações já cadastradas:
  migração `blocosDasAcoes` ao entrar, com backup "antes-orgaos-das-acoes".
  A "Linha do tempo das ações" da denúncia fica como está (a pessoa gostou).
  **Revisão visual**: ficha da ação em duas colunas, largura até 1480px
  (`.acao-colunas`): à esquerda denúncias, linha do tempo, resultado,
  anexos, observações, histórico; à direita (380px) Identificação e
  Participantes. Abaixo de 1150px vira uma coluna (dados em cima). Na ficha
  salva (ação e denúncia): opções (culturas/órgãos/parceiros) mostram só as
  marcadas + botão "alterar" (`.alternavel.recolhida`); municípios como
  etiquetas sem caixa + "+ adicionar". Ponto de volta: ante10.
- 1.4.16: **a pessoa desistiu dos blocos da 1.4.15** e tirou da ficha da
  denúncia as seções "Parceiros fiscalizadores" e "Órgãos fiscalizadores".
  Os dados (d.orgaos/d.parceiros, muitos vindos da planilha) continuam no
  banco e na exportação; na ficha viram itens da linha do tempo
  (`enviosAntigos()` em acoes.js: "Enviada ao órgão" na 1ª data de envio e
  "Retorno" na data de retorno), montados na hora, não gravados. A ação não
  cria mais blocos; migração `blocosDasAcoesRetirados` apagou os que a 1.4.15
  criou sem nada escrito (os com algo escrito ficam, sem `.acoes`) e devolveu
  as situações que a ação mudou (pelo histórico), com backup
  "antes-retirar-orgaos-das-acoes". "Operação" foi para 1 · Recebimento;
  seções renumeradas (3 Observações, 4 Anexos). Lista, filtro "Encaminhada a"
  e Painel por órgão: envios antigos + órgãos/parceiros das ações
  (`nomesOrgaos`/`nomesParceiros` em tela.js).
  **Linha do tempo da denúncia com abas**: "Todas" (conjunta, por data), uma
  aba por ação (com "abrir") e "Envios anteriores"; lembra a última
  (localStorage `abaLinhaTempo`). Com um grupo só, sem abas.
  **Anexos das etapas na denúncia**: cada anexo de etapa da ação aparece nos
  Anexos de cada denúncia marcada na etapa (`anexosDasAcoesDenuncia()` em
  acoes.js), o mesmo arquivo (guardado na ação; remover só na ação). Vale
  para as etapas antigas. Miniatura que falta é feita na hora
  (`Anexos.miniaturasQueFaltam`).
  **Culturas numa lista só**: tela "Órgãos e parceiros" virou **"Cadastros"**,
  com o cartão Culturas (`cadastros.culturas`, itens {id, nome, ativo}).
  Padrão: as 9 (Soja, Trigo, Forr. Inverno, Forr. Verão, Arroz, Mudas,
  Viveiros, Tabaco, Feijão); novas ganham id `c-<nome>`. Denúncia guarda
  `d.culturas[id] = true`; ação guarda nomes (`a.culturas`); renomear troca
  nas ações. `M.CULTURAS`/`M.CULTURAS_ACAO` seguem o cadastro
  (`definirCadastros`). Campo "Outras culturas" saiu (denúncia e ação):
  `absorverOutrasCulturas` (em `completarCadastros`, roda sempre, também após
  importar) transforma o texto em culturas da lista, com nota no histórico;
  backup "antes-culturas-na-lista". Planilha com "x" em Outras vira a cultura
  "Outras".
- 1.4.17: tirado o link "editar lista" ao lado de "Culturas envolvidas" na
  ficha da denúncia (a lista se mantém só na tela Cadastros).
  **Envios anteriores fora da linha do tempo**: os blocos antigos
  (d.orgaos/d.parceiros) saíram da linha do tempo e das abas dela; ficam
  numa aba própria da ficha ("Ficha" | "Envios anteriores n", `abasFicha`/
  `secaoEnviosAnteriores`/`ligarAbasFicha` em acoes.js), só leitura, todos
  os campos. Os dados continuam no banco e na exportação: a pessoa ainda vai
  decidir o destino deles. Lista, filtro "Encaminhada a" e Painel por órgão
  passam a usar só os órgãos/parceiros das ações (`nomesOrgaos`/
  `nomesParceiros`). A busca de texto e o "sem retorno" do Painel ainda leem
  os blocos.
- 1.4.18: **Denunciantes (lista sigilosa)**. `banco.denunciantes` =
  [{id, codigo (número), empresa, nomes[], observacao}], dentro do banco
  criptografado. Só administrador, e só depois de confirmar a própria senha
  (`abrirDenunciantes`; vale 15 min parado, renovado a cada uso; fecha ao
  sair da tela, `fecharDenunciantes`). Cadastros ganhou abas: "Órgãos,
  parceiros e culturas" | "Denunciantes" (cadeado): tabela com busca,
  novo/editar/excluir, "Importar planilha…" (`lerDenunciantes` em
  importador.js: colunas EMPRESA, CÓDIGO, DENUNCIANTE…; com senha do Excel;
  "Juntar" pelo código ou "Substituir tudo", backup antes). Na ficha, o campo
  "Código do denunciante" é um botão com cadeado: pede a senha e abre a lista
  completa (código, empresa, nomes) para escolher; grava só o número (se o
  valor antigo era "6 - V" e escolher o 6, mantém). Editor vê o cadeado mas
  não abre. `codigosDenunciantes` só devolve números. A planilha real da
  APASSUL (00_Código_Denunciantes.xlsx) **nunca** vai para o repositório: a
  pessoa importa pelo programa, no computador dela.
- 1.4.19: **um código por pessoa**. Cada denunciante de uma empresa tem o
  código "número - inicial" (`M.siglasDenunciantes`: inicial do nome; se
  repetir na empresa, duas letras "VA"; depois + inicial do último sobrenome;
  depois + ordem). `M.chaveCodigoDen` normaliza ("6-v" = "6 - V"). Na ficha,
  escolha em 2 passos: empresa → pessoa (ou "Só a empresa" = "6"). Em
  Cadastros, cada pessoa aparece com o seu código e quantas denúncias o usam.
  As denúncias antigas ficam como estão. A sigla sai do nome: mudar o nome ou
  incluir alguém com a mesma inicial pode mudar a sigla.
- 1.4.20: **revisão geral (sem mudança visual)**.
  - Histórico: anote SEMPRE com `Modelo.anotar(reg, texto, usuario, quando)`
    (main: `registrarNaAcao`/`registrarNoDono` usam ele); na tela,
    `itensHistorico(lista)` desenha.
  - `tirarDenunciasSumidas(b, usuario)` (main) tira das ações (denúncias,
    casos, etapas) os ids de denúncias que não existem mais. Roda ao excluir,
    ao importar com "Substituir", ao restaurar e em toda `migrarDados`.
  - Importar "Substituir": mesmo protocolo mantém o id e os anexos.
  - `salvar` denúncia: `numero` e `criadoEm` vêm do banco, nunca da tela.
  - `bancoNovo()` roda `migrarDados` (as marcas de migração não são mais
    listadas à mão: migração nova só precisa existir em `migrarDados`).
  - Um só diálogo de planilha (`escolherUmaPlanilha`), de anexos
    (`escolherParaAnexar`) e de senha de planilha (`lerPlanilhaComSenha`).
  - Saíram: editor de blocos de órgãos/parceiros da ficha, `chipTipo`,
    `resultadoCurto`, restos de "envios" na linha do tempo, rótulos antigos.
- 1.4.21: **etapa em destaque** na linha do tempo (ação e ficha da denúncia):
  a mais recente (última visível) "salta" como no hover (cartão branco,
  maior, com sombra; `.lt-ativa`) e as outras ficam menores e apagadas até
  passar o mouse; clicar em
  outra etapa passa o destaque (`ligarDestaqueEtapas`/`destacarEtapa` em
  acoes.js). Só enquanto a tela está aberta; ao voltar, é a mais recente.
- 1.4.22: a pedido, **sem efeitos nem blocos coloridos** no destaque: só zoom
  (`zoom` no conteúdo do item, fora o ponto): a etapa destacada 1.12, as
  outras .75. Cores, fundo e hover como antes da 1.4.21.
- 1.4.23: **animação** da linha do tempo (só movimento, sem cor): o zoom anda
  (transition de `zoom`, .4s), a linha vertical se desenha ao abrir, as etapas
  entram uma a uma e a destacada "aproxima" por último (`.lt-entrando` no
  `ol` por 1,6 s, posto por `ligarDestaqueEtapas`).

## Pendente
- **Calendário das ações**: vou mandar o calendário e quero isso no
  programa (ainda não começou).
