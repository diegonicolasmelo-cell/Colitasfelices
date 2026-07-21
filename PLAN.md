# Life OS — Plan de trabajo

Implementación de la **Especificación Maestra de Arquitectura: Life OS
Escalable (GAS + Tailwind)**: una infraestructura digital unificada para la
gestión crítica de recursos (atención, tiempo y energía cognitiva), construida
sobre **Google Apps Script** con **Google Sheets** como base de datos
relacional serverless y **Tailwind CSS** en el frontend.

Una sola web app privada ("Solo yo"): en el móvil funciona como asistente de
bolsillo (instalable con "Añadir a pantalla de inicio") y en escritorio
despliega el panel completo.

## Fundamentos (según la especificación)

- **PPV — Pillars, Pipelines & Vaults**: pilares como áreas de responsabilidad
  permanentes; pipelines que destilan objetivos en tareas ejecutables; vaults
  donde el conocimiento resurge en el contexto de la acción.
- **PARA**: jerarquía por accionabilidad — Proyectos, Áreas, Recursos, Archivo.
- **GTD**: Inbox centralizado (mitiga el Efecto Zeigarnik), filtros por
  contexto y estados de flujo (Inbox → Next → Done).
- **WOOP**: anticipación de obstáculos con planes de contingencia Si-Entonces
  en las metas.
- **Anti-sobre-diseño**: el exceso de configuración es deuda técnica; el MVP
  prioriza la integridad de los datos sobre la estética.

## Arquitectura

### Backend (GAS + Sheets)

| Hoja | Contenido |
|---|---|
| `DB_Projects` | id, título, área (PARA), pilar (PPV), estado, deadline |
| `DB_Tasks` | id, proyecto_id, acción, contexto (GTD), prioridad, estado Kanban, fecha |
| `DB_Habits` | id, nombre, frecuencia, meta semanal, **log_json** (check-ins como JSON: flexibilidad de esquema sin alterar columnas) |
| `DB_Vault` | id, título, tipo (recurso/archivo), tags, contenido, link, pilar, proyecto |
| `DB_Goals` | id, título, pilar, progreso, obstáculo + plan (WOOP) |
| `DB_Finance` / `DB_Health` / `DB_Journal` | dominios de bienestar (finanzas, salud, diario con ánimo) |
| `DB_Reviews` | rollups de la cascada de revisión (diario/semanal/mensual) |
| `Config` | preferencias clave-valor (nombre, moneda, pilares) |

La base se auto-aprovisiona la primera vez que se abre la app. Los rollups se
calculan con un trigger nocturno (`ScriptApp.newTrigger`, 23:00): cada noche
consolida el día; los domingos, la semana; el último día del mes, el mes.

### Frontend (SPA + Tailwind)

`google.script.run` inyecta componentes de forma asíncrona (sin recargas).
Tailwind gestiona los estados visuales críticos — una tarea vencida activa
`ring-2 ring-red-500` para demandar atención inmediata.

## Módulos operativos (ecosistema de tarjetas)

1. **Hoy** — dashboard con captura rápida al Inbox, hábitos del día, tareas
   urgentes y balance del mes.
2. **Tareas (GTD)** — Kanban dinámico con drag-and-drop (Inbox / Next / Done),
   filtros por contexto y proyecto, resaltado de tareas retrasadas.
3. **Hábitos (Tracking)** — registro de alta velocidad + **grid de calor de
   365 días estilo GitHub** por hábito.
4. **Vault (Conocimiento)** — buscador en vivo sobre título/tags/contenido,
   tarjetas con enlaces y vinculación a proyectos y pilares.
5. **Revisión (Cycles)** — auditoría semanal con **gráficos de progreso
   radial** por pilar PPV + historial de rollups automáticos.
6. **Proyectos (PARA)** — proyectos con área, pilar, deadline y % de avance
   calculado desde sus tareas.
7. **Metas (WOOP)** — objetivos con progreso y plan de contingencia.
8. **Bienestar** — Finanzas, Salud y Diario (dominios personales adicionales).
9. **Ajustes** — nombre, moneda, pilares configurables, activación de rollups,
   acceso directo a la base de datos.

## Roadmap

### Fase 1 — MVP completo (esta entrega) ✅
Backend auto-aprovisionado, API CRUD genérica + endpoints especializados
(captura rápida, toggle de hábitos, mover tarea, revisión), SPA Tailwind con
los 9 módulos, cascada de rollups instalable desde Ajustes.

### Fase 2 — Asistente proactivo
- Correo matinal (agenda del día: tareas urgentes + hábitos pendientes).
- Alerta vespertina de hábitos sin marcar.
- Informe semanal por correo generado desde `DB_Reviews`.

### Fase 3 — Integraciones Google
- Google Calendar: eventos del día en "Hoy" y time-blocking desde tareas.
- Gmail: captura de tareas desde correos destacados.

### Fase 4 — Escala y pulido
- Gráficos de tendencias (peso, gastos, ánimo).
- Temas (oscuro/acentos), exportación/respaldo.
- Migración opcional del backend a Firebase (la lógica de módulos permanece
  intacta gracias a la capa `Db.js`).

## Seguridad y gobernanza

La web app se despliega con acceso **"Solo yo"** (`access: MYSELF` en
`appsscript.json`): privacidad total en el entorno serverless de Google sin
sacrificar accesibilidad móvil. Ver despliegue en `README.md`.
