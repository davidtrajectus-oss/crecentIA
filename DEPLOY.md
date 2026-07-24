# Cómo publicar CrecentIA en Hostinger

El sitio es HTML/CSS/JS estático: no necesita Node, PHP ni base de datos.
Publicar = subir los archivos a la carpeta pública del hosting.

## Antes de subir (checklist)

1. **Web3Forms (formulario de contacto) — IMPRESCINDIBLE**
   - Ir a https://web3forms.com y crear una Access Key gratuita
     (solo pide el email donde se recibirán los mensajes, p. ej. info@crecentiadigital.com).
   - Abrir `contacto.html`, buscar `TU_ACCESS_KEY_WEB3FORMS` y sustituirlo
     por la clave real. Sin esto el formulario NO enviará mensajes.
2. Comprobar que el dominio en `sitemap.xml`, `robots.txt` y las etiquetas
   `canonical`/`og:url` es el definitivo (ahora: https://crecentiadigital.com).
3. El SSL gratuito de Hostinger debe estar activo (hPanel → Seguridad → SSL).
   El `.htaccess` incluido redirige todo a HTTPS automáticamente.

## Opción A — hPanel File Manager (recomendada, sin programas extra)

1. Entrar en hPanel → **Archivos → Administrador de archivos**.
2. Entrar en la carpeta **`public_html`** del dominio.
3. Vaciar lo que hubiera de la web antigua (hacer copia antes si se quiere conservar).
4. Subir el archivo `crecentia-deploy.zip` (botón Subir).
5. Clic derecho sobre el zip → **Extract** (extraer en `public_html`, no en una subcarpeta).
6. Borrar el zip.
7. Verificar que `public_html/index.html` existe (no `public_html/crecentia/index.html`).

## Opción B — FTP (FileZilla o similar)

1. hPanel → **Archivos → Cuentas FTP**: ahí están host, usuario y puerto (21).
2. Conectar con FileZilla y entrar en `public_html`.
3. Subir TODO el contenido del proyecto (arrastrar):
   - `index.html`, `soluciones.html`, `nosotros.html`, `contacto.html`, `politicas.html`
   - `robots.txt`, `sitemap.xml`, `.htaccess`
   - la carpeta `assets/` completa
   - NO hace falta subir: `partials/` (referencia de desarrollo), `DEPLOY.md`, `.claude/`
4. Ojo: `.htaccess` empieza por punto — activar "mostrar archivos ocultos"
   en FileZilla (Servidor → Forzar mostrar archivos ocultos) para verificar que se subió.

## Después de subir

1. Abrir https://crecentiadigital.com y navegar por las 4 páginas + política.
2. Enviar una prueba real del formulario de contacto y confirmar que llega el email.
3. Comprobar que NO hay `noindex`: ver código fuente de la home → no debe existir
   `<meta name="robots" content="noindex">`.
4. Dar de alta el sitemap en Google Search Console:
   https://search.google.com/search-console → añadir propiedad → enviar `sitemap.xml`.

## Actualizaciones futuras

- Cambios de contenido: editar el HTML y volver a subir solo ese archivo.
- Cambios en `styles.css` o los `.js`: subir el archivo Y subir también los HTML
  cambiando `?v=2` por `?v=3` (y sucesivos) en las referencias. Ese número fuerza
  a los navegadores de los visitantes a descargar la versión nueva.
