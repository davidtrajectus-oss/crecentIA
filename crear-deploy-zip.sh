#!/usr/bin/env bash
#
# crear-deploy-zip.sh
# Genera crecentia-deploy.zip con SOLO los archivos que deben subirse a
# Hostinger (public_html). Excluye archivos de desarrollo (partials/, docs,
# imágenes de referencia, configuración de git, etc.).
#
# Uso:
#   ./crear-deploy-zip.sh
#
set -euo pipefail
cd "$(dirname "$0")"

ZIP="crecentia-deploy.zip"

# Archivos y carpetas que SÍ forman parte del sitio publicado.
INCLUIR=(
  index.html
  soluciones.html
  nosotros.html
  contacto.html
  politicas.html
  robots.txt
  sitemap.xml
  .htaccess
  assets
)

echo "Regenerando $ZIP ..."
rm -f "$ZIP"

# -r recursivo, -X sin metadatos extra de macOS, y excluimos basura del SO.
zip -r -X "$ZIP" "${INCLUIR[@]}" \
  -x "*.DS_Store" \
  -x "__MACOSX*" >/dev/null

echo "Listo. Contenido:"
unzip -l "$ZIP"
echo
echo "Sube '$ZIP' a Hostinger (public_html) y extráelo ahí mismo."
