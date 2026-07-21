# Life OS 🌱

Tu sistema operativo de vida personal: una plataforma de gestión de estilo de
vida y bienestar construida sobre **Google Apps Script**, con **Google Sheets**
como base de datos. Funciona como asistente de bolsillo en el móvil y como
panel completo en escritorio, todo desde una misma web app privada en tu
cuenta de Google.

Ver el plan de trabajo y las fases en [`PLAN.md`](PLAN.md).

## Módulos

☀️ **Hoy** (dashboard) · 🔁 **Hábitos** · ✅ **Tareas** · 💰 **Finanzas** ·
❤️ **Salud** · 📓 **Diario** · 🎯 **Metas** · ⚙️ **Ajustes**

## Estructura

```
src/
  appsscript.json   Manifiesto del proyecto GAS (web app privada, zona horaria)
  Main.js           doGet() e include() — punto de entrada de la web app
  Db.js             Capa de datos: SCHEMA de módulos + CRUD sobre Google Sheets
  Api.js            API para el cliente (google.script.run)
  index.html        Shell de la SPA
  styles.html       Estilos (mobile-first, sidebar en escritorio)
  app.html          Lógica de cliente: router, vistas y formularios
```

La primera vez que abras la app se crea automáticamente en tu Drive la hoja de
cálculo **"Life OS DB"** con todas las pestañas. Tus datos siempre son tuyos:
puedes abrirlos desde Ajustes → "Abrir base de datos".

## Despliegue (una sola vez, ~10 minutos)

Necesitas Node.js y [`clasp`](https://github.com/google/clasp), la CLI oficial
de Google para Apps Script.

```bash
npm install -g @google/clasp
clasp login                      # autoriza con tu cuenta de Google

# Habilita la API de Apps Script (solo la primera vez):
# https://script.google.com/home/usersettings

# Crea el proyecto GAS y vincúlalo a src/:
clasp create --title "Life OS" --type webapp --rootDir src
# (esto genera .clasp.json en la raíz; no se versiona)

clasp push                       # sube el código
clasp deploy --description "v1"  # publica la web app
clasp open                       # abre el editor para copiar la URL de la web app
```

En el editor de Apps Script: **Implementar → Administrar implementaciones**
y copia la URL que termina en `/exec`.

### En el móvil

Abre la URL `/exec` en el navegador del teléfono y usa
**"Añadir a pantalla de inicio"**: tendrás Life OS como una app más, con su
ícono, a pantalla completa.

### Actualizaciones

Después de cada cambio en `src/`:

```bash
clasp push
clasp deploy   # o actualiza la implementación existente para mantener la URL
```

> Consejo: usa `clasp deployments` y
> `clasp deploy -i <deploymentId>` para actualizar la implementación existente
> y que la URL no cambie.

## Cómo moldearlo a tu medida

- **Nuevo dominio de vida**: agrega una entrada al objeto `SCHEMA` en
  `src/Db.js` (pestaña + columnas) y una vista en `src/app.html`
  (entrada en `VIEWS` + función `RENDER.<id>`). El CRUD genérico
  (`apiList`/`apiSave`/`apiDelete`) ya funciona para cualquier módulo del esquema.
- **Preferencias**: nombre y moneda se configuran desde Ajustes; puedes añadir
  más claves de configuración sin tocar la base de datos.
- **Estilo**: los colores y radios viven como variables CSS al inicio de
  `src/styles.html`.
