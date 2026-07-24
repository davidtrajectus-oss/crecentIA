# CrecentIA — Sitio web

Sitio web estático (HTML + CSS + JavaScript) de **CrecentIA**, agencia de
crecimiento y digitalización para pymes y emprendedores.

No necesita Node, PHP ni base de datos: son archivos que se suben tal cual al
hosting.

---

## 🚀 Publicar en Hostinger (rápido)

La forma más sencilla es subir el ZIP ya preparado que hay en este repositorio:

1. Descarga el archivo **`crecentia-deploy.zip`** de este repositorio.
2. Entra en **hPanel → Archivos → Administrador de archivos** y abre la carpeta
   **`public_html`** de tu dominio.
3. Sube ahí el `crecentia-deploy.zip` y, con clic derecho, elige **Extraer**
   (directamente en `public_html`, no en una subcarpeta).
4. Borra el ZIP. Debe quedar `public_html/index.html` (no
   `public_html/crecentia/index.html`).
5. Activa el **SSL gratuito** en hPanel → Seguridad → SSL. El `.htaccess`
   incluido ya redirige todo a HTTPS.

> ℹ️ Instrucciones detalladas (FTP, comprobaciones posteriores, Search Console…)
> en **[`DEPLOY.md`](DEPLOY.md)**.

---

## ⚠️ Antes de publicar: activar el formulario de contacto

El formulario usa **Web3Forms** (gratis). Sin una clave real, **no se enviarán
los mensajes**:

1. Crea una Access Key gratuita en <https://web3forms.com> (solo pide el email
   donde quieres recibir los mensajes).
2. Abre `contacto.html`, busca `TU_ACCESS_KEY_WEB3FORMS` y sustitúyelo por tu
   clave real.
3. Si editas `contacto.html`, vuelve a generar el ZIP (ver abajo) antes de subir.

---

## 🔧 Regenerar el ZIP tras cambios

Si modificas cualquier archivo (HTML, CSS, JS…), regenera el paquete de subida:

```bash
./crear-deploy-zip.sh
```

Esto crea un `crecentia-deploy.zip` limpio con **solo** los archivos que van al
hosting (excluye `partials/`, documentación, imágenes de referencia, etc.).

> En Windows sin bash, puedes crear el ZIP a mano seleccionando estos elementos:
> `index.html`, `soluciones.html`, `nosotros.html`, `contacto.html`,
> `politicas.html`, `robots.txt`, `sitemap.xml`, `.htaccess` y la carpeta
> `assets/` completa.

---

## 📁 Estructura

```
index.html, soluciones.html, nosotros.html, contacto.html, politicas.html
robots.txt, sitemap.xml, .htaccess     → se publican
assets/                                → CSS, JS, fuentes, imágenes, datos
partials/                              → fragmentos de referencia (NO se publican)
crear-deploy-zip.sh                    → genera el ZIP de despliegue
crecentia-deploy.zip                   → paquete listo para Hostinger
DEPLOY.md                              → guía de despliegue detallada
prototipo.JPG, preview-globo.html      → material de diseño (NO se publican)
```

---

## 💻 Ver el sitio en local

Al usar módulos de JavaScript, ábrelo con un pequeño servidor (no con
`file://`):

```bash
python3 -m http.server 8000
# luego abre http://localhost:8000
```

---

## 🔁 Actualizaciones de caché

Al cambiar `styles.css` o los `.js`, sube el archivo **y** actualiza el número
de versión en las referencias del HTML (`?v=8` → `?v=9`, etc.). Ese número
obliga a los navegadores de los visitantes a descargar la versión nueva.
