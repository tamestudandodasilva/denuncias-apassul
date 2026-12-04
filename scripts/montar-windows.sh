#!/usr/bin/env bash
# Monta a versão portátil para Windows (64 bits): uma pasta com "Protocolo Denúncias.exe",
# compactada em .zip. Pode ser rodado no Linux, macOS ou Windows (Git Bash).
set -euo pipefail
cd "$(dirname "$0")/.."

VERSAO_APP=$(node -p "require('./package.json').version")
# acentos estragados no package.json (acontece ao editar no Windows com a codificação errada)
if [ "$(node -p "require('./package.json').productName")" != "Protocolo Denúncias" ] || grep -q 'Ã' package.json; then
  echo "ERRO: package.json com acentos estragados (productName deve ser \"Protocolo Denúncias\"). Salve-o em UTF-8." >&2
  exit 1
fi
VERSAO_ELECTRON=$(node -p "require('./node_modules/electron/package.json').version")
NOME_ZIP="electron-v${VERSAO_ELECTRON}-win32-x64.zip"
mkdir -p .cache
if [ ! -f ".cache/${NOME_ZIP}" ]; then
  echo "Baixando Electron ${VERSAO_ELECTRON} para Windows..."
  curl -L --fail --retry 3 -o ".cache/${NOME_ZIP}.parcial" \
    "https://github.com/electron/electron/releases/download/v${VERSAO_ELECTRON}/${NOME_ZIP}"
  mv ".cache/${NOME_ZIP}.parcial" ".cache/${NOME_ZIP}"
fi

# Confere a integridade do download com a soma publicada pelo próprio pacote electron
ESPERADO=$(node -p "require('./node_modules/electron/checksums.json')['${NOME_ZIP}']")
OBTIDO=$(node -e "const c=require('crypto'),f=require('fs');process.stdout.write(c.createHash('sha256').update(f.readFileSync('.cache/${NOME_ZIP}')).digest('hex'))")
if [ "$ESPERADO" != "$OBTIDO" ]; then
  echo "ERRO: soma SHA-256 do Electron não confere." >&2
  exit 1
fi

rm -rf ./dist
PASTA="dist/Protocolo Denúncias"
mkdir -p "$PASTA"
unzip -q ".cache/${NOME_ZIP}" -d "$PASTA"
mv "$PASTA/electron.exe" "$PASTA/Protocolo Denúncias.exe"
rm -f "$PASTA/resources/default_app.asar"

APP="dist/app-temp"
mkdir -p "$APP"
cp inicio.js main.js preload.js importador.js armazenamento.js exportador.js atualizador.js package.json package-lock.json "$APP/"
cp -r app "$APP/app"
(cd "$APP" && npm ci --omit=dev --no-audit --no-fund --loglevel=error && rm -f package-lock.json)
# libheif-js (fotos do iPhone) traz 4 versões da biblioteca; o programa usa só libheif-bundle.js
rm -rf "$APP/node_modules/libheif-js/libheif"
# pdf-lib (anexos dentro do relatório em PDF): o programa usa só a versão cjs
rm -rf "$APP/node_modules/pdf-lib/dist" "$APP/node_modules/pdf-lib/es" "$APP/node_modules/pdf-lib/src" "$APP/node_modules/pdf-lib/ts3.4"
rm -f "$APP/node_modules/libheif-js/libheif-wasm/libheif-bundle.mjs" "$APP/node_modules/libheif-js/libheif-wasm/libheif.js" "$APP/node_modules/libheif-js/libheif-wasm/libheif.wasm"
# Um único arquivo app.asar abre mais rápido no Windows do que milhares de arquivos soltos
npx --no-install asar pack "$APP" "$PASTA/resources/app.asar"
rm -rf ./dist/app-temp
# O mesmo app.asar, publicado à parte: é o que a atualização automática baixa (poucos MB)
PACOTE="dist/Protocolo-Denuncias-app-v${VERSAO_APP}.asar"
cp "$PASTA/resources/app.asar" "$PACOTE"
(cd dist && sha256sum "$(basename "$PACOTE")" > "$(basename "$PACOTE").sha256")

node scripts/ajustar-exe.js "$PASTA/Protocolo Denúncias.exe" build/icone.ico "$VERSAO_APP"
cp "LEIA-ME.txt" "$PASTA/LEIA-ME.txt"

# Python grava os nomes com acento marcados como UTF-8 (o "zip" do Linux não marca)
python3 scripts/zipar.py "$PASTA" "dist/Protocolo-Denuncias-Windows-v${VERSAO_APP}.zip"
# Soma SHA-256 publicada junto: o programa confere o download antes de instalar
(cd dist && sha256sum "Protocolo-Denuncias-Windows-v${VERSAO_APP}.zip" > "Protocolo-Denuncias-Windows-v${VERSAO_APP}.zip.sha256")
echo "Pronto: dist/Protocolo-Denuncias-Windows-v${VERSAO_APP}.zip"
