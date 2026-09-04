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
| `DB_Fichas` | **núcleo**: entidades de la vida — personas, activos (auto, casa), temas (colegio, trámites) — con campos flexibles en `datos_json` (cumpleaños, kilometraje…) |
| `DB_Registros` | historial ligado a fichas: mantenciones, controles médicos, recetas, actas de reunión, regalos, pagos, recuerdos con adjuntos, notas y recursos (absorbe al Vault) |
| `DB_Vencimientos` | fechas que vuelven: cumpleaños, contribuciones, mantenciones — recurrencia única/anual/cada X meses o por kilometraje, con ventana de aviso |
| `DB_Projects` | id, título, área (PARA), pilar (PPV), estado, deadline |
| `DB_Tasks` | id, proyecto_id, acción, contexto (GTD), prioridad, estado Kanban, fecha |
| `DB_Habits` | id, nombre, frecuencia, meta semanal, **log_json** (check-ins como JSON: flexibilidad de esquema sin alterar columnas) |
| `DB_Goals` | id, título, pilar, progreso, obstáculo + plan (WOOP) |
| `DB_Finance` / `DB_Health` / `DB_Journal` | dominios de bienestar (finanzas, salud, diario con ánimo) |
| `DB_Reviews` | rollups de la cascada de revisión (diario/semanal/mensual) |
| `Config` | preferencias clave-valor (nombre, moneda, pilares, avisos por correo) |

Los adjuntos (fotos de recuerdos, recetas escaneadas, actas) se suben desde la
app a la carpeta **"Life OS Adjuntos"** de tu Drive y quedan enlazados al
registro correspondiente.

La base se auto-aprovisiona la primera vez que se abre la app. Los rollups se
calculan con un trigger nocturno (`ScriptApp.newTrigger`, 23:00): cada noche
consolida el día; los domingos, la semana; el último día del mes, el mes.

### Frontend (SPA + Tailwind)

`google.script.run` inyecta componentes de forma asíncrona (sin recargas).
Tailwind gestiona los estados visuales críticos — una tarea vencida activa
`ring-2 ring-red-500` para demandar atención inmediata.

## Módulos operativos (ecosistema de tarjetas)

1. **Fichas (banco de datos vital)** — el corazón: cada persona, activo o tema
   tiene su página con historial completo. Abres "Mamá" y ves su cumpleaños,
   los regalos de años anteriores y recuerdos; abres "Auto" y ves kilometraje,
   última mantención y cuándo toca la próxima; abres "Colegio" y están todas
   las actas de reuniones. Búsqueda global en vivo sobre fichas y registros.
2. **Próximo (agenda de vencimientos)** — todo lo que vence agrupado por
   urgencia (vencido / esta semana / este mes / más adelante), con contexto
   relacional automático: al acercarse un cumpleaños te muestra qué regalaste
   el año pasado; una mantención por km compara el kilometraje actual del
   vehículo. Botón "Hecho" que avanza la fecha según la recurrencia.
3. **Hoy** — dashboard con captura rápida al Inbox, próximos vencimientos,
   hábitos del día, tareas urgentes y balance del mes.
4. **Tareas (GTD)** — Kanban dinámico con drag-and-drop (Inbox / Next / Done),
   filtros por contexto y proyecto, resaltado de tareas retrasadas.
5. **Hábitos (Tracking)** — registro de alta velocidad + **grid de calor de
   365 días estilo GitHub** por hábito.
6. **Revisión (Cycles)** — auditoría semanal con **gráficos de progreso
   radial** por pilar PPV + historial de rollups automáticos.
7. **Proyectos (PARA)** — proyectos con área, pilar, deadline y % de avance
   calculado desde sus tareas.
8. **Metas (WOOP)** — objetivos con progreso y plan de contingencia.
9. **Bienestar** — Finanzas, Salud y Diario (dominios personales adicionales).
10. **Ajustes** — nombre, moneda, pilares, avisos por correo, rollups y acceso
    directo a la base de datos.

## Roadmap

### Fase 1 — MVP completo (esta entrega) ✅
Backend auto-aprovisionado, API CRUD genérica + endpoints especializados
(captura rápida, toggle de hábitos, mover tarea, revisión), SPA Tailwind con
los 9 módulos, cascada de rollups instalable desde Ajustes.

### Fase 1.5 — Banco de datos vital (esta entrega) ✅
- Fichas + Registros + Vencimientos como núcleo de la app.
- Vista "Próximo" con contexto relacional (regalo del año anterior,
  kilometraje del vehículo) y avisos diarios por correo opcionales.
- Adjuntos subidos a Drive desde la app; Vault fusionado en los registros.

### Fase 2 — Asistente proactivo ✅
- Correo matinal (07:00, activable en Ajustes): agenda del calendario, tareas
  urgentes, hábitos del día, vencimientos cercanos e Inbox pendiente.
- Informe semanal por correo generado desde el rollup del domingo.
- Tareas automáticas: cada vencimiento que entra en su ventana de aviso crea
  su tarea en el Kanban (Next, prioridad alta), sin duplicar ocurrencias.
- Captura rápida con destino: al Inbox (tarea) o directo a una ficha (nota).

### Fase 3 — Integraciones Google ✅ (parcial)
- Google Calendar: eventos del día se muestran en "Hoy" y en el correo
  matinal (lectura best-effort del calendario principal).
- Pendiente opcional: captura de tareas desde correos destacados de Gmail y
  time-blocking desde tareas.

### Fase 4 — Escala y pulido ✅ (parcial)
- Gráficos de tendencias: peso (Salud), ánimo (Diario) y balance por mes
  (Finanzas).
- Respaldo con un clic: exportación .xlsx de toda la base desde Ajustes.
- Pendiente opcional: tema oscuro y migración del backend a Firebase (la
  lógica de módulos permanece intacta gracias a la capa `Db.js`).

## Seguridad y gobernanza

La web app se despliega con acceso **"Solo yo"** (`access: MYSELF` en
`appsscript.json`): privacidad total en el entorno serverless de Google sin
sacrificar accesibilidad móvil. Ver despliegue en `README.md`.
