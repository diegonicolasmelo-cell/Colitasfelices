# Life OS — Plan de trabajo

Plataforma personal de gestión de estilo de vida y bienestar, construida sobre
**Google Apps Script** (web app) con **Google Sheets** como base de datos.
Una sola app: en el móvil se usa como asistente de bolsillo (se instala desde
el navegador con "Añadir a pantalla de inicio") y en escritorio despliega el
panel completo.

## Principios de diseño

1. **Personal pero profesional**: código modular, limpio y documentado, listo
   para crecer.
2. **Moldeable**: los dominios de vida (módulos) se definen en un esquema
   central (`src/Db.js` → `SCHEMA`). Agregar un dominio nuevo = agregar una
   entrada al esquema + una vista.
3. **Sin servidores propios ni costos**: todo vive en tu cuenta de Google
   (Apps Script + Sheets). Tus datos son tuyos, en una hoja de cálculo que
   puedes abrir, auditar y respaldar.
4. **Mobile-first**: barra de navegación inferior en móvil, barra lateral en
   escritorio; la misma app se adapta.

## Dominios de vida (módulos iniciales)

| Módulo | Qué gestiona |
|---|---|
| **Hoy** (dashboard) | Resumen del día: tareas pendientes, hábitos de hoy, balance del mes, ánimo reciente |
| **Hábitos** | Hábitos con meta semanal y registro diario (racha) |
| **Tareas** | Pendientes con prioridad, estado y fecha límite |
| **Finanzas** | Ingresos y gastos por categoría, balance mensual |
| **Salud** | Registros de peso, agua, sueño, ejercicio |
| **Diario** | Entrada diaria con estado de ánimo (1–5) y texto |
| **Metas** | Objetivos por dominio con % de progreso y fecha objetivo |
| **Ajustes** | Configuración (nombre, moneda, módulos visibles) |

## Fases

### Fase 1 — Fundamento y núcleo (esta entrega) ✅
- Estructura del proyecto con `clasp` para versionar el código GAS en GitHub.
- Capa de datos genérica sobre Google Sheets con auto-aprovisionamiento
  (la primera vez que se ejecuta crea la hoja "Life OS DB" con todas las pestañas).
- API de servidor (`google.script.run`): CRUD genérico por módulo + endpoints
  del dashboard y de hábitos.
- Interfaz SPA responsive: shell de navegación + los 8 módulos con sus vistas
  y formularios.

### Fase 2 — Asistente proactivo
- Recordatorios por correo/notificación (triggers de tiempo): tareas que
  vencen hoy, hábitos sin marcar al final del día.
- Resumen semanal automático (correo con balance de finanzas, cumplimiento de
  hábitos y ánimo promedio).

### Fase 3 — Integraciones Google
- Google Calendar: ver eventos del día en "Hoy" y crear bloques de tiempo.
- Gmail: captura rápida de tareas desde correos destacados.

### Fase 4 — Personalización profunda
- Editor de módulos desde Ajustes (activar/desactivar, renombrar, campos extra).
- Temas (claro/oscuro/acentos), exportación/respaldo de datos.
- Gráficos de tendencias (peso, gastos, ánimo) en cada módulo.

## Cómo se despliega

Ver `README.md`. En resumen: `clasp` sube `src/` a tu cuenta de Apps Script y
se publica como *web app* privada (solo tú). La URL resultante se abre en
cualquier dispositivo.
