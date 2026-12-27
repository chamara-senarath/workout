/**
 * Workout log receiver. Lives inside the tracker spreadsheet and can only
 * touch that one file.
 * @OnlyCurrentDoc
 */
var LOG_FIRST_ROW = 8;
var SESSIONS_FIRST_ROW = 10;
var MAX_SETS = 5;

/** Run once from the editor. Run again to replace the key if it ever leaks. */
function createKey() {
  var key = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  PropertiesService.getScriptProperties().setProperty('APP_KEY', key);
  console.log('Your app key (paste it into the app once):\n' + key);
}

function doGet() {
  return ContentService.createTextOutput('Workout log is running.');
}

function doPost(e) {
  var out;
  try {
    var req = JSON.parse(e.postData.contents);
    var key = PropertiesService.getScriptProperties().getProperty('APP_KEY');
    if (!key || typeof req.key !== 'string' || req.key !== key) {
      out = { ok: false, error: 'bad_key' };
    } else if (req.action === 'load') {
      out = load_();
    } else if (req.action === 'save') {
      out = save_(req.session);
    } else {
      out = { ok: false, error: 'Unknown action' };
    }
  } catch (err) {
    out = { ok: false, error: String((err && err.message) || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function sheet_(name) {
  var s = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(name);
  if (!s) throw new Error('Tab not found: ' + name);
  return s;
}

function list_(text) {
  return String(text).split('/').map(function (x) { return Number(x.trim()); })
    .filter(function (n) { return n > 0; });
}

function load_() {
  var tz = SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone();

  var p = sheet_('Plan');
  var plan = p.getRange(4, 1, p.getLastRow() - 3, 15).getValues()
    .filter(function (r) { return r[0] && r[3]; })
    .map(function (r) {
      return {
        day: String(r[0]), split: String(r[1]), order: Number(r[2]), name: String(r[3]), alt: String(r[4]),
        prog: String(r[5]), warmups: Number(r[6]) || 0, warmReps: String(r[7]),
        reps: list_(r[8]).slice(0, MAX_SETS), rpe: list_(r[9]).slice(0, MAX_SETS),
        restMin: Number(r[10]) || 1, restMax: Number(r[11]) || 2,
        optional: r[12] === 'Yes', bodyweight: r[13] === 'Yes', note: String(r[14])
      };
    });

  var s = sheet_('Sessions');
  var sessions = s.getRange(SESSIONS_FIRST_ROW, 1, s.getLastRow() - SESSIONS_FIRST_ROW + 1, 11).getValues()
    .filter(function (r) { return r[0]; })
    .map(function (r) {
      var d = r[3];
      return {
        id: String(r[0]), week: Number(r[1]), day: String(r[2]),
        date: d instanceof Date ? Utilities.formatDate(d, tz, 'yyyy-MM-dd') : String(d || ''),
        minutes: Number(r[6]) || 0
      };
    });

  var l = sheet_('Workout log');
  var history = l.getRange(LOG_FIRST_ROW, 1, l.getLastRow() - LOG_FIRST_ROW + 1, 23).getValues()
    .map(function (r) {
      var sets = [];
      for (var i = 0; i < MAX_SETS; i++) {
        var w = r[8 + i * 2], n = r[9 + i * 2];
        sets.push(typeof w === 'number' && typeof n === 'number' ? { w: w, r: n } : null);
      }
      return { id: String(r[0]), name: String(r[2]), sets: sets, note: String(r[22]) };
    })
    .filter(function (r) { return r.name && r.sets.some(function (x) { return x; }); });

  return { ok: true, plan: plan, sessions: sessions, history: history };
}

/** Days since 1899-12-30: a sheet date with no time zone attached. */
function dateSerial_(iso) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) throw new Error('Bad date');
  return Math.round((Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.UTC(1899, 11, 30)) / 86400000);
}

function num_(v, min, max, what) {
  if (typeof v !== 'number' || !isFinite(v) || v < min || v > max) throw new Error('Bad ' + what);
  return v;
}

/** Text that can never be read as a formula. */
function text_(v) {
  v = String(v == null ? '' : v).slice(0, 500);
  return /^[=+\-@']/.test(v) ? "'" + v : v;
}

/** Saving the same session twice rewrites the same rows, so retries are safe. */
function save_(x) {
  if (!x || !Array.isArray(x.entries) || !x.entries.length) throw new Error('Nothing to save');
  var date = dateSerial_(x.date);
  var minutes = num_(x.minutes, 0, 1440, 'minutes');

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var log = sheet_('Workout log');
    var ids = log.getRange(LOG_FIRST_ROW, 1, log.getLastRow() - LOG_FIRST_ROW + 1, 1).getValues();
    var first = -1, count = 0;
    ids.forEach(function (r, i) {
      if (r[0] === x.id) { if (first < 0) first = i; count++; }
    });
    if (first < 0) throw new Error('Session not in the log: ' + x.id);
    if (x.entries.length > count) throw new Error('Not enough rows for ' + x.id);
    for (var k = first; k < first + count; k++) {
      if (ids[k][0] !== x.id) throw new Error('Rows for ' + x.id + ' are not together');
    }

    var ses = sheet_('Sessions');
    var sid = ses.getRange(SESSIONS_FIRST_ROW, 1, ses.getLastRow() - SESSIONS_FIRST_ROW + 1, 1).getValues()
      .map(function (r) { return r[0]; }).indexOf(x.id);
    if (sid < 0) throw new Error('Session not found: ' + x.id);

    var rows = x.entries.map(function (en) {
      if (!en.name || !Array.isArray(en.sets) || en.sets.length > MAX_SETS) throw new Error('Bad exercise');
      var row = [text_(en.name), text_(en.prog), num_(en.warmups, 0, 20, 'warm-ups'),
        num_(en.planned, 1, MAX_SETS, 'planned sets'), text_(en.repsPlan), text_(en.rpePlan)];
      for (var i = 0; i < MAX_SETS; i++) {
        var st = en.sets[i];
        if (st) row.push(num_(st.w, 0, 2000, 'load'), num_(st.r, 1, 500, 'reps'));
        else row.push('', '');
      }
      var any = en.sets.some(function (st) { return st; });
      row.push(text_(en.rpeActual), any ? num_(en.rest, 0, 60, 'rest') : '');
      return row;
    });
    var notes = x.entries.map(function (en) { return [text_(en.note)]; });

    // Columns C:T and W only. B, U and V hold the tracker's own formulas.
    var top = LOG_FIRST_ROW + first, n = rows.length;
    log.getRange(top, 7, n, 2).setNumberFormat('@');
    log.getRange(top, 19, n, 1).setNumberFormat('@');
    log.getRange(top, 3, n, 18).setValues(rows);
    log.getRange(top, 23, n, 1).setValues(notes);

    // The date goes last: it is what marks a session as finished.
    var sr = SESSIONS_FIRST_ROW + sid;
    ses.getRange(sr, 7).setValue(minutes);
    ses.getRange(sr, 11).setValue(text_(x.note));
    ses.getRange(sr, 4).setValue(date).setNumberFormat('dd mmm yyyy');
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  return { ok: true, id: x.id };
}
