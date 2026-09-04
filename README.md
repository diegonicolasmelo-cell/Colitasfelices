# Life OS 🌱

Tu sistema operativo de vida personal según la *Especificación Maestra de
Arquitectura (GAS + Tailwind)*: infraestructura unificada para gestionar
atención, tiempo y energía, construida sobre **Google Apps Script**, con
**Google Sheets** como base de datos relacional serverless y **Tailwind CSS**
en el frontend. Funciona como asistente de bolsillo en el móvil y como panel
completo en escritorio, todo desde una misma web app privada en tu cuenta de
Google.

Marco metodológico: **PPV** (Pillars, Pipelines & Vaults) + **PARA** +
**GTD** + **WOOP**. Ver el plan de trabajo y el roadmap en [`PLAN.md`](PLAN.md).

El corazón es el **banco de datos vital**: fichas de personas, activos y temas
(tu mamá, el auto, la casa, el colegio) con su historial de registros
(mantenciones, controles médicos, recetas, actas, regalos, recuerdos con foto)
y sus vencimientos recurrentes (cumpleaños, contribuciones, mantención por
meses o por kilometraje). Todo relacionado: al acercarse un cumpleaños, la app
te recuerda qué regalaste el año pasado.

Y es proactivo: correo matinal con tu día (opcional), avisos cuando algo entra
en su ventana de vencimiento, informe semanal, y cada vencimiento cercano crea
solo su tarea en el Kanban. Los eventos de tu Google Calendar aparecen en
"Hoy", y en Ajustes puedes descargar un respaldo .xlsx completo con un clic.

## Módulos

📇 **Fichas** (banco de datos con búsqueda en vivo) · 📅 **Próximo** (agenda de
vencimientos con contexto) · ☀️ **Hoy** (captura rápida + resumen) ·
✅ **Tareas** (Kanban GTD drag-and-drop) · 🔁 **Hábitos** (grid de calor 365
días) · 🧭 **Revisión** (radiales por pilar PPV + rollups) · 📁 **Proyectos**
(PARA) · 🎯 **Metas** (WOOP) · 💰 **Finanzas** · ❤️ **Salud** · 📓 **Diario** ·
⚙️ **Ajustes**

## Estructura

```
src/
  appsscript.json   Manifiesto del proyecto GAS (web app privada "Solo yo")
  Main.js           doGet() e include() — punto de entrada de la web app
  Db.js             Capa de datos: SCHEMA de módulos + CRUD sobre Google Sheets
  Api.js            API para el cliente (dashboard, GTD, hábitos, revisión)
  Triggers.js       Rollups nocturnos, auto-tareas, avisos, correo matinal e informe semanal
  index.html        Shell de la SPA (carga Tailwind por CDN)
  styles.html       Complementos CSS (heatmap, checks, kanban, spinner)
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

### Rollups automáticos (cascada de revisión)

En **Ajustes → Cascada de revisión** pulsa "Activar rollup nocturno": se
instala un trigger diario (23:00) que consolida tu rendimiento en `DB_Reviews`
(cada noche el día; los domingos la semana; el último día del mes, el mes).
La primera vez Google pedirá autorizar el script.

## Cómo moldearlo a tu medida

- **Nuevo dominio de vida**: agrega una entrada al objeto `SCHEMA` en
  `src/Db.js` (pestaña + columnas) y una vista en `src/app.html`
  (entrada en `VIEWS` + función `RENDER.<id>`). El CRUD genérico
  (`apiList`/`apiSave`/`apiDelete`) ya funciona para cualquier módulo del esquema.
- **Pilares PPV**: edítalos desde Ajustes (lista separada por comas); se usan
  en Proyectos, Metas y Revisión.
- **Preferencias**: nombre y moneda se configuran desde Ajustes; puedes añadir
  más claves de configuración sin tocar la base de datos.
- **Estilo**: Tailwind se configura en `src/index.html` (`tailwind.config`) y
  las clases compartidas de componentes viven como constantes (`CARD`, `BTN`,
  `INPUT`…) al inicio de `src/app.html`.
