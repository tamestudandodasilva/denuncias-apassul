# Compacta a pasta do programa marcando os nomes como UTF-8 (o Windows mostra "Denúncias" certo).
import os, sys, zipfile
pasta, destino = sys.argv[1], sys.argv[2]
base = os.path.dirname(os.path.abspath(pasta))
with zipfile.ZipFile(destino, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for raiz, _, arquivos in os.walk(pasta):
        for a in sorted(arquivos):
            caminho = os.path.join(raiz, a)
            z.write(caminho, os.path.relpath(caminho, base).replace(os.sep, '/'))
