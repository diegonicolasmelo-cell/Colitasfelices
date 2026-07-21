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
  guardarRollup_('diario', hoy, statsDelPeriodo_(hoy, hoy));

  var d = new Date();
  if (d.getDay() === 0) { // domingo: cierra la semana (lunes a domingo)
    guardarRollup_('semanal', daysAgo_(6) + '..' + hoy, statsDelPeriodo_(daysAgo_(6), hoy));
  }
  var manana = new Date(d);
  manana.setDate(d.getDate() + 1);
  if (manana.getDate() === 1) { // último día del mes: cierra el mes
    var mes = hoy.substring(0, 7);
    guardarRollup_('mensual', mes, statsDelPeriodo_(mes + '-01', hoy));
  }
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
