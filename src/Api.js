/**
 * API expuesta al cliente vía google.script.run.
 * Todas las funciones devuelven objetos serializables (fechas como 'yyyy-MM-dd').
 */

/** Fecha de hoy en la zona horaria del script. */
function today_() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

/** Carga inicial de la app: configuración + datos del dashboard. */
function apiBootstrap() {
  return {
    hoy: today_(),
    usuario: Session.getActiveUser().getEmail(),
    config: apiGetConfig(),
    dashboard: apiDashboard()
  };
}

/** Configuración como objeto {clave: valor}. */
function apiGetConfig() {
  var config = {};
  dbList('config').forEach(function (row) { config[row.clave] = row.valor; });
  return config;
}

function apiSetConfig(clave, valor) {
  dbSave('config', { clave: clave, valor: valor });
  return apiGetConfig();
}

/** CRUD genérico por módulo. */
function apiList(module) {
  return dbList(module);
}

function apiSave(module, obj) {
  return dbSave(module, obj);
}

function apiDelete(module, id) {
  return dbDelete(module, id);
}

/**
 * Marca o desmarca un hábito para una fecha dada.
 * Devuelve el estado resultante {hecho: boolean}.
 */
function apiToggleHabito(habitoId, fecha) {
  fecha = fecha || today_();
  var logs = dbList('habitos_log');
  for (var i = 0; i < logs.length; i++) {
    if (logs[i].habito_id === habitoId && logs[i].fecha === fecha) {
      dbDelete('habitos_log', logs[i].id);
      return { hecho: false };
    }
  }
  dbSave('habitos_log', { habito_id: habitoId, fecha: fecha });
  return { hecho: true };
}

/** Datos agregados para la vista "Hoy". */
function apiDashboard() {
  var hoy = today_();
  var mes = hoy.substring(0, 7);

  var tareas = dbList('tareas').filter(function (t) {
    return t.estado !== 'hecha';
  });
  var tareasHoy = tareas.filter(function (t) {
    return t.fecha_limite && t.fecha_limite <= hoy;
  });

  var habitos = dbList('habitos').filter(function (h) {
    return String(h.activo) !== 'false';
  });
  var logs = dbList('habitos_log');
  var hechosHoy = {};
  logs.forEach(function (l) {
    if (l.fecha === hoy) hechosHoy[l.habito_id] = true;
  });
  var habitosHoy = habitos.map(function (h) {
    return { id: h.id, nombre: h.nombre, icono: h.icono, hecho: !!hechosHoy[h.id] };
  });

  var ingresos = 0;
  var gastos = 0;
  dbList('finanzas').forEach(function (f) {
    if (!f.fecha || f.fecha.substring(0, 7) !== mes) return;
    var monto = Number(f.monto) || 0;
    if (f.tipo === 'ingreso') ingresos += monto;
    else gastos += monto;
  });

  var diario = dbList('diario').sort(function (a, b) {
    return a.fecha < b.fecha ? 1 : -1;
  });

  var metas = dbList('metas').filter(function (m) { return m.estado !== 'lograda'; });

  return {
    fecha: hoy,
    tareasPendientes: tareas.length,
    tareasHoy: tareasHoy,
    habitos: habitosHoy,
    finanzasMes: { ingresos: ingresos, gastos: gastos, balance: ingresos - gastos },
    ultimoAnimo: diario.length ? { fecha: diario[0].fecha, animo: Number(diario[0].animo) } : null,
    metasActivas: metas.length
  };
}

/** URL de la hoja de cálculo de datos, para abrirla desde Ajustes. */
function apiDbUrl() {
  return getDb_().getUrl();
}
