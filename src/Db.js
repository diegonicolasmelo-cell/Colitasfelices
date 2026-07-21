/**
 * Capa de datos de Life OS sobre Google Sheets (base relacional serverless).
 *
 * SCHEMA es la única fuente de verdad de los módulos: para agregar un dominio
 * de vida nuevo basta con añadir una entrada aquí (y su vista en app.html).
 * La primera columna de cada módulo debe ser la clave primaria.
 *
 * Arquitectura según la Especificación Maestra (PPV + PARA + GTD):
 *  - DB_Projects: proyectos anclados a un Área (PARA) y un Pilar (PPV).
 *  - DB_Tasks: tareas GTD con contexto y estado de Kanban (inbox/next/done).
 *  - DB_Habits: hábitos con log de check-ins en un campo JSON (log_json),
 *    lo que permite flexibilidad de esquema sin alterar columnas.
 *  - DB_Reviews: rollups de la cascada de revisión (diario/semanal/mensual).
 *
 * Banco de datos vital (memoria externa organizacional):
 *  - DB_Fichas: entidades de la vida — personas, activos (auto, casa), temas
 *    (colegio, trámites). Campos flexibles en datos_json (cumpleaños, km…).
 *  - DB_Registros: historial ligado a fichas — mantenciones, controles
 *    médicos, recetas, actas de reunión, regalos, pagos, recuerdos, notas y
 *    recursos (absorbe al antiguo Vault). Adjuntos de Drive en `link`.
 *  - DB_Vencimientos: fechas que vuelven — cumpleaños, contribuciones,
 *    mantenciones por meses o por kilometraje — con recurrencia y aviso.
 */

var DB_PROP_KEY = 'LIFEOS_DB_ID';
var DB_NAME = 'Life OS DB';

var SCHEMA = {
  proyectos: {
    sheet: 'DB_Projects',
    cols: ['id', 'titulo', 'area', 'pilar', 'estado', 'deadline', 'creado']
  },
  tareas: {
    sheet: 'DB_Tasks',
    cols: ['id', 'proyecto_id', 'accion', 'contexto', 'prioridad', 'estado', 'fecha', 'creado']
  },
  habitos: {
    sheet: 'DB_Habits',
    cols: ['id', 'nombre', 'icono', 'frecuencia', 'meta_semanal', 'activo', 'log_json', 'creado']
  },
  fichas: {
    sheet: 'DB_Fichas',
    cols: ['id', 'nombre', 'tipo', 'area', 'icono', 'datos_json', 'notas', 'creado']
  },
  registros: {
    sheet: 'DB_Registros',
    cols: ['id', 'ficha_id', 'tipo', 'titulo', 'detalle', 'fecha', 'tags', 'link', 'datos_json', 'creado']
  },
  vencimientos: {
    sheet: 'DB_Vencimientos',
    cols: ['id', 'ficha_id', 'titulo', 'proxima_fecha', 'recurrencia', 'intervalo', 'aviso_dias', 'por_km', 'activo', 'notas', 'creado']
  },
  metas: {
    sheet: 'DB_Goals',
    cols: ['id', 'titulo', 'pilar', 'progreso', 'fecha_objetivo', 'obstaculo', 'plan', 'estado', 'creado']
  },
  finanzas: {
    sheet: 'DB_Finance',
    cols: ['id', 'tipo', 'categoria', 'monto', 'descripcion', 'fecha']
  },
  salud: {
    sheet: 'DB_Health',
    cols: ['id', 'tipo', 'valor', 'nota', 'fecha']
  },
  diario: {
    sheet: 'DB_Journal',
    cols: ['id', 'fecha', 'animo', 'texto']
  },
  revisiones: {
    sheet: 'DB_Reviews',
    cols: ['id', 'tipo', 'periodo', 'datos_json', 'creado']
  },
  config: {
    sheet: 'Config',
    cols: ['clave', 'valor']
  }
};

/**
 * Devuelve el Spreadsheet de datos, creándolo (con todas sus pestañas y
 * cabeceras) la primera vez que se usa la app.
 */
function getDb_() {
  var props = PropertiesService.getUserProperties();
  var id = props.getProperty(DB_PROP_KEY);
  if (id) {
    try {
      return SpreadsheetApp.openById(id);
    } catch (e) {
      // La hoja fue borrada: se vuelve a aprovisionar.
    }
  }
  var ss = SpreadsheetApp.create(DB_NAME);
  props.setProperty(DB_PROP_KEY, ss.getId());
  ensureSheets_(ss);
  var extra = ss.getSheetByName('Hoja 1') || ss.getSheetByName('Sheet1');
  if (extra) ss.deleteSheet(extra);
  return ss;
}

/** Garantiza que exista una pestaña por módulo con su fila de cabecera. */
function ensureSheets_(ss) {
  Object.keys(SCHEMA).forEach(function (module) {
    var def = SCHEMA[module];
    var sheet = ss.getSheetByName(def.sheet);
    if (!sheet) {
      sheet = ss.insertSheet(def.sheet);
      sheet.getRange(1, 1, 1, def.cols.length).setValues([def.cols]).setFontWeight('bold');
      sheet.setFrozenRows(1);
    }
  });
}

function getSheet_(module) {
  var def = SCHEMA[module];
  if (!def) throw new Error('Módulo desconocido: ' + module);
  var ss = getDb_();
  var sheet = ss.getSheetByName(def.sheet);
  if (!sheet) {
    ensureSheets_(ss);
    sheet = ss.getSheetByName(def.sheet);
  }
  return sheet;
}

/** Convierte valores de celda a tipos serializables por google.script.run. */
function cellOut_(value) {
  if (value instanceof Date) {
    return Utilities.formatDate(value, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  return value;
}

/** Lista todas las filas de un módulo como objetos {columna: valor}. */
function dbList(module) {
  var def = SCHEMA[module];
  var sheet = getSheet_(module);
  var last = sheet.getLastRow();
  if (last < 2) return [];
  var values = sheet.getRange(2, 1, last - 1, def.cols.length).getValues();
  return values
    .filter(function (row) { return row[0] !== '' && row[0] !== null; })
    .map(function (row) {
      var obj = {};
      def.cols.forEach(function (col, i) { obj[col] = cellOut_(row[i]); });
      return obj;
    });
}

/**
 * Inserta o actualiza (por clave primaria) un registro. Devuelve el registro
 * guardado, con id generado si era nuevo.
 */
function dbSave(module, obj) {
  var def = SCHEMA[module];
  var sheet = getSheet_(module);
  var pk = def.cols[0];
  if (!obj[pk]) obj[pk] = Utilities.getUuid();
  var row = def.cols.map(function (col) {
    return obj[col] === undefined || obj[col] === null ? '' : obj[col];
  });
  var rowIndex = findRowByPk_(sheet, obj[pk]);
  if (rowIndex === -1) {
    sheet.appendRow(row);
  } else {
    sheet.getRange(rowIndex, 1, 1, def.cols.length).setValues([row]);
  }
  return obj;
}

/** Elimina un registro por su clave primaria. Devuelve true si existía. */
function dbDelete(module, pkValue) {
  var sheet = getSheet_(module);
  var rowIndex = findRowByPk_(sheet, pkValue);
  if (rowIndex === -1) return false;
  sheet.deleteRow(rowIndex);
  return true;
}

/** Índice (1-based) de la fila cuya primera columna es pkValue, o -1. */
function findRowByPk_(sheet, pkValue) {
  var last = sheet.getLastRow();
  if (last < 2) return -1;
  var keys = sheet.getRange(2, 1, last - 1, 1).getValues();
  for (var i = 0; i < keys.length; i++) {
    if (String(keys[i][0]) === String(pkValue)) return i + 2;
  }
  return -1;
}
