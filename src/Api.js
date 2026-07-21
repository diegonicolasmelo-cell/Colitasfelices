/**
 * API expuesta al cliente vía google.script.run.
 * Todas las funciones devuelven objetos serializables (fechas como 'yyyy-MM-dd').
 */

var PILARES_DEFAULT = 'Salud,Finanzas,Carrera,Relaciones,Crecimiento';

/** Fecha de hoy en la zona horaria del script. */
function today_() {
  return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

/** Fecha ISO de hace n días. */
function daysAgo_(n) {
  var d = new Date();
  d.setDate(d.getDate() - n);
  return Utilities.formatDate(d, Session.getScriptTimeZone(), 'yyyy-MM-dd');
}

/** Carga inicial de la app: configuración + datos del dashboard. */
function apiBootstrap() {
  var config = apiGetConfig();
  return {
    hoy: today_(),
    usuario: Session.getActiveUser().getEmail(),
    config: config,
    pilares: (config.pilares || PILARES_DEFAULT).split(',').map(function (p) { return p.trim(); }).filter(String),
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
 * Captura rápida GTD: todo estímulo entra al Inbox sin fricción.
 * Devuelve la tarea creada.
 */
function apiQuickCapture(texto) {
  return dbSave('tareas', {
    accion: texto,
    estado: 'inbox',
    prioridad: 'media',
    creado: today_()
  });
}

/** Cambia el estado Kanban de una tarea (inbox / next / done). */
function apiMoverTarea(tareaId, estado) {
  var tareas = dbList('tareas');
  for (var i = 0; i < tareas.length; i++) {
    if (tareas[i].id === tareaId) {
      tareas[i].estado = estado;
      return dbSave('tareas', tareas[i]);
    }
  }
  throw new Error('Tarea no encontrada');
}

/** Parsea el log JSON de un hábito de forma tolerante. */
function habitLog_(h) {
  try {
    return JSON.parse(h.log_json || '{}') || {};
  } catch (e) {
    return {};
  }
}

/**
 * Marca o desmarca un hábito para una fecha dada, sobre el campo log_json
 * (flexibilidad de esquema: el log vive como JSON en la fila del hábito).
 * Devuelve {hecho: boolean, log: Object}.
 */
function apiToggleHabito(habitoId, fecha) {
  fecha = fecha || today_();
  var habitos = dbList('habitos');
  for (var i = 0; i < habitos.length; i++) {
    if (habitos[i].id === habitoId) {
      var log = habitLog_(habitos[i]);
      var hecho;
      if (log[fecha]) {
        delete log[fecha];
        hecho = false;
      } else {
        log[fecha] = 1;
        hecho = true;
      }
      habitos[i].log_json = JSON.stringify(log);
      dbSave('habitos', habitos[i]);
      return { hecho: hecho, log: log };
    }
  }
  throw new Error('Hábito no encontrado');
}

/** Datos agregados para la vista "Hoy". */
function apiDashboard() {
  var hoy = today_();
  var mes = hoy.substring(0, 7);

  var tareas = dbList('tareas');
  var pendientes = tareas.filter(function (t) { return t.estado !== 'done'; });
  var inbox = pendientes.filter(function (t) { return t.estado === 'inbox'; });
  var urgentes = pendientes.filter(function (t) { return t.fecha && t.fecha <= hoy; });

  var habitos = dbList('habitos').filter(function (h) { return String(h.activo) !== 'false'; });
  var habitosHoy = habitos.map(function (h) {
    return { id: h.id, nombre: h.nombre, icono: h.icono, hecho: !!habitLog_(h)[hoy] };
  });

  var ingresos = 0;
  var gastos = 0;
  dbList('finanzas').forEach(function (f) {
    if (!f.fecha || String(f.fecha).substring(0, 7) !== mes) return;
    var monto = Number(f.monto) || 0;
    if (f.tipo === 'ingreso') ingresos += monto;
    else gastos += monto;
  });

  var diario = dbList('diario').sort(function (a, b) {
    return a.fecha < b.fecha ? 1 : -1;
  });

  return {
    fecha: hoy,
    inbox: inbox.length,
    tareasPendientes: pendientes.length,
    tareasHoy: urgentes,
    habitos: habitosHoy,
    finanzasMes: { ingresos: ingresos, gastos: gastos, balance: ingresos - gastos },
    ultimoAnimo: diario.length ? { fecha: diario[0].fecha, animo: Number(diario[0].animo) } : null,
    metasActivas: dbList('metas').filter(function (m) { return m.estado !== 'lograda'; }).length
  };
}

/**
 * Auditoría semanal (módulo Revisión): cumplimiento por pilar PPV de los
 * últimos 7 días + cumplimiento global de hábitos.
 */
function apiRevision() {
  var hoy = today_();
  var desde = daysAgo_(6);
  var config = apiGetConfig();
  var pilares = (config.pilares || PILARES_DEFAULT).split(',').map(function (p) { return p.trim(); }).filter(String);

  var proyectos = dbList('proyectos');
  var pilarDeProyecto = {};
  proyectos.forEach(function (p) { pilarDeProyecto[p.id] = p.pilar; });

  var tareas = dbList('tareas');
  var metas = dbList('metas');

  var porPilar = pilares.map(function (pilar) {
    var delPilar = tareas.filter(function (t) {
      return pilarDeProyecto[t.proyecto_id] === pilar;
    });
    var hechas = delPilar.filter(function (t) { return t.estado === 'done'; }).length;
    var metasPilar = metas.filter(function (m) { return m.pilar === pilar && m.estado !== 'lograda'; });
    var progresoMetas = metasPilar.length
      ? Math.round(metasPilar.reduce(function (s, m) { return s + (Number(m.progreso) || 0); }, 0) / metasPilar.length)
      : null;
    return {
      pilar: pilar,
      tareasHechas: hechas,
      tareasTotal: delPilar.length,
      pctTareas: delPilar.length ? Math.round(hechas * 100 / delPilar.length) : null,
      progresoMetas: progresoMetas
    };
  });

  // Cumplimiento global de hábitos en los últimos 7 días.
  var habitos = dbList('habitos').filter(function (h) { return String(h.activo) !== 'false'; });
  var posibles = 0;
  var cumplidos = 0;
  habitos.forEach(function (h) {
    var log = habitLog_(h);
    for (var i = 0; i < 7; i++) {
      var f = daysAgo_(i);
      posibles++;
      if (log[f]) cumplidos++;
    }
  });

  var historial = dbList('revisiones')
    .sort(function (a, b) { return a.periodo < b.periodo ? 1 : -1; })
    .slice(0, 14)
    .map(function (r) {
      var datos;
      try { datos = JSON.parse(r.datos_json || '{}'); } catch (e) { datos = {}; }
      return { tipo: r.tipo, periodo: r.periodo, datos: datos };
    });

  return {
    desde: desde,
    hasta: hoy,
    porPilar: porPilar,
    habitos: {
      posibles: posibles,
      cumplidos: cumplidos,
      pct: posibles ? Math.round(cumplidos * 100 / posibles) : null
    },
    historial: historial,
    rollupActivo: rollupInstalado_()
  };
}

/** URL de la hoja de cálculo de datos, para abrirla desde Ajustes. */
function apiDbUrl() {
  return getDb_().getUrl();
}
