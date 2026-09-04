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
 * Captura rápida GTD: todo estímulo entra sin fricción.
 * Sin ficha → tarea al Inbox; con ficha → registro tipo nota en su historial.
 */
function apiQuickCapture(texto, fichaId) {
  if (fichaId) {
    return dbSave('registros', {
      ficha_id: fichaId,
      tipo: 'nota',
      titulo: texto,
      fecha: today_(),
      creado: today_()
    });
  }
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

/**
 * Eventos de hoy del calendario principal de Google (integración Calendar).
 * Best-effort: si el permiso no está disponible devuelve lista vacía.
 */
function apiEventosHoy() {
  try {
    var tz = Session.getScriptTimeZone();
    return CalendarApp.getDefaultCalendar().getEventsForDay(new Date())
      .slice(0, 8)
      .map(function (e) {
        return {
          titulo: e.getTitle(),
          todoElDia: e.isAllDayEvent(),
          inicio: Utilities.formatDate(e.getStartTime(), tz, 'HH:mm'),
          fin: Utilities.formatDate(e.getEndTime(), tz, 'HH:mm')
        };
      });
  } catch (err) {
    return [];
  }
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
    metasActivas: dbList('metas').filter(function (m) { return m.estado !== 'lograda'; }).length,
    proximos: apiProximos(14).slice(0, 5),
    eventos: apiEventosHoy()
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

/* ===================== Banco de datos vital ===================== */

/** Parseo tolerante de un campo datos_json. */
function datosJson_(obj) {
  try {
    return JSON.parse(obj.datos_json || '{}') || {};
  } catch (e) {
    return {};
  }
}

/** Días entre hoy y una fecha ISO (negativo si ya pasó). */
function diasHasta_(fechaIso) {
  if (!fechaIso) return null;
  var hoy = new Date(today_() + 'T12:00:00');
  var f = new Date(fechaIso + 'T12:00:00');
  return Math.round((f - hoy) / 86400000);
}

/**
 * Vencimientos activos dentro de una ventana de días, enriquecidos con el
 * contexto relacional de su ficha: último registro y último regalo (para
 * responder "¿qué le regalé el año pasado?" al acercarse un cumpleaños).
 */
function apiProximos(diasVentana) {
  diasVentana = diasVentana || 90;
  var fichas = {};
  dbList('fichas').forEach(function (f) { fichas[f.id] = f; });
  var registros = dbList('registros').sort(function (a, b) {
    return a.fecha < b.fecha ? 1 : -1;
  });

  return dbList('vencimientos')
    .filter(function (v) { return String(v.activo) !== 'false'; })
    .map(function (v) {
      var ficha = fichas[v.ficha_id];
      var dias = diasHasta_(v.proxima_fecha);
      var km = null;
      if (v.por_km && ficha) {
        var actual = Number(datosJson_(ficha).km_actual) || 0;
        km = { objetivo: Number(v.por_km), actual: actual, faltan: Number(v.por_km) - actual };
      }
      var regs = registros.filter(function (r) { return r.ficha_id === v.ficha_id; });
      var regalo = null;
      for (var i = 0; i < regs.length; i++) {
        if (regs[i].tipo === 'regalo') { regalo = regs[i]; break; }
      }
      return {
        id: v.id,
        ficha_id: v.ficha_id,
        titulo: v.titulo,
        proxima_fecha: v.proxima_fecha,
        recurrencia: v.recurrencia,
        intervalo: v.intervalo,
        aviso_dias: v.aviso_dias,
        por_km: v.por_km,
        notas: v.notas,
        dias: dias,
        km: km,
        fichaNombre: ficha ? ficha.nombre : '',
        fichaIcono: ficha ? ficha.icono : '',
        ultimoRegistro: regs.length ? { tipo: regs[0].tipo, titulo: regs[0].titulo, fecha: regs[0].fecha } : null,
        ultimoRegalo: regalo ? { titulo: regalo.titulo, detalle: regalo.detalle, fecha: regalo.fecha } : null
      };
    })
    .filter(function (v) {
      return (v.dias !== null && v.dias <= diasVentana) || (v.km && v.km.faltan <= 1500);
    })
    .sort(function (a, b) { return (a.dias === null ? 9999 : a.dias) - (b.dias === null ? 9999 : b.dias); });
}

/** Ficha completa: datos + historial de registros + vencimientos propios. */
function apiFichaDetalle(fichaId) {
  var ficha = dbList('fichas').find(function (f) { return f.id === fichaId; });
  if (!ficha) throw new Error('Ficha no encontrada');
  return {
    ficha: ficha,
    registros: dbList('registros')
      .filter(function (r) { return r.ficha_id === fichaId; })
      .sort(function (a, b) { return a.fecha < b.fecha ? 1 : -1; }),
    vencimientos: dbList('vencimientos')
      .filter(function (v) { return v.ficha_id === fichaId && String(v.activo) !== 'false'; })
      .map(function (v) { v.dias = diasHasta_(v.proxima_fecha); return v; })
  };
}

/**
 * Marca un vencimiento como atendido: avanza la próxima fecha según su
 * recurrencia (única → se desactiva; anual → +1 año; meses → +intervalo),
 * siempre hasta quedar en el futuro.
 */
function apiCompletarVencimiento(id) {
  var v = dbList('vencimientos').find(function (x) { return x.id === id; });
  if (!v) throw new Error('Vencimiento no encontrado');
  if (v.recurrencia === 'unica' || !v.recurrencia) {
    v.activo = 'false';
  } else {
    var tz = Session.getScriptTimeZone();
    var hoy = new Date(today_() + 'T12:00:00');
    var d = new Date((v.proxima_fecha || today_()) + 'T12:00:00');
    do {
      if (v.recurrencia === 'anual') d.setFullYear(d.getFullYear() + 1);
      else d.setMonth(d.getMonth() + (Number(v.intervalo) || 1));
    } while (d <= hoy);
    v.proxima_fecha = Utilities.formatDate(d, tz, 'yyyy-MM-dd');
  }
  return dbSave('vencimientos', v);
}

/** Actualiza el kilometraje actual de una ficha (activo tipo vehículo). */
function apiActualizarKm(fichaId, km) {
  var ficha = dbList('fichas').find(function (f) { return f.id === fichaId; });
  if (!ficha) throw new Error('Ficha no encontrada');
  var datos = datosJson_(ficha);
  datos.km_actual = Number(km) || 0;
  ficha.datos_json = JSON.stringify(datos);
  return dbSave('fichas', ficha);
}

/** Carpeta de adjuntos en Drive (se crea la primera vez). */
function getAdjuntosFolder_() {
  var props = PropertiesService.getUserProperties();
  var id = props.getProperty('LIFEOS_ADJ_ID');
  if (id) {
    try {
      return DriveApp.getFolderById(id);
    } catch (e) { /* carpeta borrada: se recrea */ }
  }
  var folder = DriveApp.createFolder('Life OS Adjuntos');
  props.setProperty('LIFEOS_ADJ_ID', folder.getId());
  return folder;
}

/**
 * Sube un adjunto (recuerdo, receta escaneada, acta) a Drive y devuelve su
 * URL para ligarla a un registro. El contenido llega en base64.
 */
function apiSubirAdjunto(nombre, mimeType, base64) {
  var blob = Utilities.newBlob(Utilities.base64Decode(base64), mimeType, nombre);
  var file = getAdjuntosFolder_().createFile(blob);
  return { id: file.getId(), url: file.getUrl() };
}
