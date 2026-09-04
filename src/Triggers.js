/**
 * Cascada de Revisión (rollups automáticos): Diario -> Semanal -> Mensual.
 *
 * Un trigger nocturno (ScriptApp.newTrigger) agrega el rendimiento del día a
 * DB_Reviews; los domingos consolida la semana y el último día del mes
 * consolida el mes. Así los datos crudos se transforman en inteligencia sin
 * intervención manual.
 */

var ROLLUP_HANDLER = 'rollupNocturno';

function rollupInstalado_() {
  return ScriptApp.getProjectTriggers().some(function (t) {
    return t.getHandlerFunction() === ROLLUP_HANDLER;
  });
}

/** Estado del trigger nocturno, para mostrarlo en Ajustes. */
function apiRollupEstado() {
  return { instalado: rollupInstalado_() };
}

/** Instala (una sola vez) el trigger nocturno de rollups. */
function apiInstalarRollups() {
  if (!rollupInstalado_()) {
    ScriptApp.newTrigger(ROLLUP_HANDLER)
      .timeBased()
      .everyDays(1)
      .atHour(23)
      .create();
  }
  return { instalado: true };
}

/** Desinstala el trigger nocturno. */
function apiDesinstalarRollups() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === ROLLUP_HANDLER) ScriptApp.deleteTrigger(t);
  });
  return { instalado: false };
}

/** Punto de entrada del trigger nocturno. */
function rollupNocturno() {
  var hoy = today_();
  var config = apiGetConfig();
  guardarRollup_('diario', hoy, statsDelPeriodo_(hoy, hoy));

  if (config.auto_tareas !== 'false') crearTareasDeVencimientos_();
  if (config.avisos_correo === 'true') enviarAvisos_();

  var d = new Date();
  if (d.getDay() === 0) { // domingo: cierra la semana (lunes a domingo)
    var statsSemana = statsDelPeriodo_(daysAgo_(6), hoy);
    guardarRollup_('semanal', daysAgo_(6) + '..' + hoy, statsSemana);
    if (config.avisos_correo === 'true') enviarInformeSemanal_(statsSemana);
  }
  var manana = new Date(d);
  manana.setDate(d.getDate() + 1);
  if (manana.getDate() === 1) { // último día del mes: cierra el mes
    var mes = hoy.substring(0, 7);
    guardarRollup_('mensual', mes, statsDelPeriodo_(mes + '-01', hoy));
  }
}

/**
 * Pipeline PPV en acción: cada vencimiento que entra en su ventana de aviso
 * genera automáticamente su tarea en el Kanban (columna Next, prioridad alta).
 * Idempotente: no duplica si ya existe la tarea de esa ocurrencia.
 */
function crearTareasDeVencimientos_() {
  var tareas = dbList('tareas');
  apiProximos(60).forEach(function (v) {
    var ventana = Number(v.aviso_dias) || 7;
    var toca = (v.dias !== null && v.dias <= ventana) || (v.km && v.km.faltan <= 500);
    if (!toca) return;
    var accion = '⏰ ' + (v.fichaNombre ? v.fichaNombre + ': ' : '') + v.titulo;
    var existe = tareas.some(function (t) {
      return t.accion === accion && (t.fecha === v.proxima_fecha || t.estado !== 'done');
    });
    if (existe) return;
    dbSave('tareas', {
      accion: accion,
      prioridad: 'alta',
      estado: 'next',
      fecha: v.proxima_fecha || '',
      creado: today_()
    });
  });
}

/** Upsert de un rollup por (tipo, periodo) para que el trigger sea idempotente. */
function guardarRollup_(tipo, periodo, datos) {
  var existente = dbList('revisiones').find(function (r) {
    return r.tipo === tipo && r.periodo === periodo;
  });
  dbSave('revisiones', {
    id: existente ? existente.id : undefined,
    tipo: tipo,
    periodo: periodo,
    datos_json: JSON.stringify(datos),
    creado: today_()
  });
}

/**
 * Correo de avisos: vencimientos dentro de su ventana de aviso (o ya
 * vencidos, o cerca por kilometraje), con el contexto de su ficha — por
 * ejemplo, el regalo del año pasado cuando se acerca un cumpleaños.
 */
function enviarAvisos_() {
  var pendientes = apiProximos(60).filter(function (v) {
    var ventana = Number(v.aviso_dias) || 7;
    return (v.dias !== null && v.dias <= ventana) || (v.km && v.km.faltan <= 500);
  });
  if (!pendientes.length) return;

  var lineas = pendientes.map(function (v) {
    var cuando = v.dias === null ? ''
      : v.dias < 0 ? 'VENCIDO hace ' + (-v.dias) + ' día(s)'
      : v.dias === 0 ? 'HOY'
      : 'en ' + v.dias + ' día(s) (' + v.proxima_fecha + ')';
    var linea = '• ' + (v.fichaIcono ? v.fichaIcono + ' ' : '') + v.fichaNombre +
      ' — ' + v.titulo + (cuando ? ': ' + cuando : '');
    if (v.km) linea += ' · km: ' + v.km.actual + '/' + v.km.objetivo + ' (faltan ' + v.km.faltan + ')';
    if (v.ultimoRegalo) linea += '\n    🎁 Regalo anterior: ' + v.ultimoRegalo.titulo + ' (' + v.ultimoRegalo.fecha + ')';
    return linea;
  });

  MailApp.sendEmail({
    to: Session.getEffectiveUser().getEmail(),
    subject: '🔔 Life OS: ' + pendientes.length + ' vencimiento(s) requieren tu atención',
    body: 'Hola,\n\nEsto es lo que viene:\n\n' + lineas.join('\n\n') +
      '\n\n— Tu Life OS'
  });
}

/** Informe semanal por correo, generado desde el rollup del domingo. */
function enviarInformeSemanal_(stats) {
  var cuerpo = 'Hola,\n\nAsí estuvo tu semana (' + daysAgo_(6) + ' → ' + today_() + '):\n\n' +
    '🔁 Hábitos: ' + (stats.habitosPct === null ? 'sin datos' : stats.habitosPct + '% de cumplimiento (' + stats.habitosCumplidos + ' check-ins)') + '\n' +
    '✅ Tareas completadas: ' + stats.tareasHechas + '\n' +
    '💰 Balance de la semana: ' + stats.balance + '\n' +
    '🙂 Ánimo promedio: ' + (stats.animoPromedio === null ? 'sin registros en el diario' : stats.animoPromedio + '/5') + '\n\n' +
    'Revisa el detalle por pilar en el módulo Revisión de tu Life OS.\n\n— Tu Life OS';
  MailApp.sendEmail({
    to: Session.getEffectiveUser().getEmail(),
    subject: '🧭 Life OS: tu revisión semanal',
    body: cuerpo
  });
}

/* ===================== Correo matinal ===================== */

var MATINAL_HANDLER = 'correoMatinal';

function matinalInstalado_() {
  return ScriptApp.getProjectTriggers().some(function (t) {
    return t.getHandlerFunction() === MATINAL_HANDLER;
  });
}

function apiMatinalEstado() {
  return { instalado: matinalInstalado_() };
}

/** Instala el trigger del correo matinal (07:00). */
function apiInstalarMatinal() {
  if (!matinalInstalado_()) {
    ScriptApp.newTrigger(MATINAL_HANDLER)
      .timeBased()
      .everyDays(1)
      .atHour(7)
      .create();
  }
  return { instalado: true };
}

function apiDesinstalarMatinal() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === MATINAL_HANDLER) ScriptApp.deleteTrigger(t);
  });
  return { instalado: false };
}

/**
 * Agenda del día en tu correo, a las 07:00: eventos del calendario, tareas
 * urgentes, hábitos por hacer y vencimientos cercanos.
 */
function correoMatinal() {
  var d = apiDashboard();
  var partes = [];

  if (d.eventos.length) {
    partes.push('📆 Agenda de hoy:\n' + d.eventos.map(function (e) {
      return '  • ' + (e.todoElDia ? 'Todo el día' : e.inicio + '–' + e.fin) + ' — ' + e.titulo;
    }).join('\n'));
  }
  if (d.tareasHoy.length) {
    partes.push('🔥 Tareas que vencen hoy o están atrasadas:\n' + d.tareasHoy.map(function (t) {
      return '  • ' + t.accion + (t.fecha ? ' (' + t.fecha + ')' : '');
    }).join('\n'));
  }
  if (d.habitos.length) {
    var pendientes = d.habitos.filter(function (h) { return !h.hecho; });
    partes.push('🔁 Hábitos de hoy: ' + (pendientes.length ? pendientes.map(function (h) {
      return (h.icono || '') + h.nombre;
    }).join(', ') : '¡todos listos!'));
  }
  if (d.proximos.length) {
    partes.push('📅 Se acerca:\n' + d.proximos.map(function (v) {
      var linea = '  • ' + v.fichaNombre + ' — ' + v.titulo +
        (v.dias === 0 ? ' (¡HOY!)' : v.dias > 0 ? ' (en ' + v.dias + ' días)' : ' (VENCIDO)');
      if (v.ultimoRegalo) linea += '\n      🎁 El año pasado: ' + v.ultimoRegalo.titulo;
      return linea;
    }).join('\n'));
  }
  if (d.inbox > 0) {
    partes.push('📥 Tienes ' + d.inbox + ' captura(s) sin procesar en el Inbox.');
  }
  if (!partes.length) partes.push('Día despejado. Nada urgente en el radar 🎉');

  MailApp.sendEmail({
    to: Session.getEffectiveUser().getEmail(),
    subject: '☀️ Life OS: tu día de hoy (' + d.fecha + ')',
    body: 'Buenos días,\n\n' + partes.join('\n\n') + '\n\n— Tu Life OS'
  });
}

/** Métricas agregadas de un rango de fechas [desde, hasta] (ISO yyyy-MM-dd). */
function statsDelPeriodo_(desde, hasta) {
  var enRango = function (f) { return f && f >= desde && f <= hasta; };

  var habitos = dbList('habitos').filter(function (h) { return String(h.activo) !== 'false'; });
  var dias = Math.round((new Date(hasta) - new Date(desde)) / 86400000) + 1;
  var posibles = habitos.length * dias;
  var cumplidos = 0;
  habitos.forEach(function (h) {
    var log = habitLog_(h);
    Object.keys(log).forEach(function (f) { if (enRango(f)) cumplidos++; });
  });

  var tareas = dbList('tareas');
  var hechas = tareas.filter(function (t) { return t.estado === 'done' && enRango(t.fecha || t.creado); }).length;

  var ingresos = 0;
  var gastos = 0;
  dbList('finanzas').forEach(function (f) {
    if (!enRango(f.fecha)) return;
    var monto = Number(f.monto) || 0;
    if (f.tipo === 'ingreso') ingresos += monto; else gastos += monto;
  });

  var animos = dbList('diario').filter(function (e) { return enRango(e.fecha); })
    .map(function (e) { return Number(e.animo) || 0; })
    .filter(function (n) { return n > 0; });
  var animoPromedio = animos.length
    ? Math.round(animos.reduce(function (s, n) { return s + n; }, 0) * 10 / animos.length) / 10
    : null;

  return {
    habitosPct: posibles ? Math.round(cumplidos * 100 / posibles) : null,
    habitosCumplidos: cumplidos,
    tareasHechas: hechas,
    balance: ingresos - gastos,
    animoPromedio: animoPromedio
  };
}
