/**
 * Lighthouseworx Dashboard - data link (API), Telegram bot and timed jobs.
 * One Apps Script project. Paste this whole file into Code.gs.
 *
 * Settings live in Project Settings > Script Properties:
 *   OPS_ID, FIN_ID, BACKUP_FOLDER_ID   (filled by setup())
 *   TELEGRAM_TOKEN                     (from @BotFather)
 *   ANTHROPIC_API_KEY                  (from console.anthropic.com)
 *   CLAUDE_MODEL                       (optional, default below)
 *   APP_URL                            (the frontend address, for links)
 * Never put keys in the sheets or in this code.
 */

// Run this first: pick "setup" in the toolbar dropdown and click Run.
function setup() { setup_(); }

var TZ = 'Asia/Kolkata';
var DEFAULT_MODEL = 'claude-sonnet-5-5';
var DEFAULT_IDS = {
  OPS_ID: '132FABnpWkeeNpBw1iKZ3GIFXw2wEk0Uprf-tH3f53B0',
  FIN_ID: '1GA0Pr3swgpMlVnFLUOxtWpR3i1QQrKp7GK455dYqy0s',
  BACKUP_FOLDER_ID: '1F2pp__pqsULJPlsVftRW476kkL8y4hgF'
};

// Admin sees and changes everything. A Salesperson works only on their own clients, and their changes wait
// for an Admin's approval. A Telecaller books meetings and sees the meeting calendar, nothing else. The Service Team sees all tasks (no money) and marks work delivered.
var ROLES = { ADMIN: 'Admin', SALES: 'Salesperson', TELE: 'Telecaller', SERVICE: 'Service Team' };
var GRACE_DAYS_DEFAULT = 7;   // days after the due date before an unpaid fee is Overdue
var ANCHOR_MONTHLY_INR = 10000; // monthly value at or above this makes a client an Anchor

/* ---------- small helpers ---------- */

function props_() { return PropertiesService.getScriptProperties(); }
function prop_(k) { return props_().getProperty(k) || DEFAULT_IDS[k] || ''; }
function today_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }
function nowIso_() { return Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd'T'HH:mm:ssXXX"); }
function addDays_(iso, n) {
  var d = new Date(iso + 'T12:00:00+05:30');
  d.setDate(d.getDate() + n);
  return Utilities.formatDate(d, TZ, 'yyyy-MM-dd');
}
function addMonths_(iso, n) { // same day n months later, clamped to the month's last day
  var y = Number(iso.slice(0, 4)), m = Number(iso.slice(5, 7)) - 1 + n, d = Number(iso.slice(8, 10));
  y += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
  var last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return y + '-' + ('0' + (m + 1)).slice(-2) + '-' + ('0' + Math.min(d, last)).slice(-2);
}
function monthAdd_(ym, n) { return addMonths_(ym + '-01', n).slice(0, 7); }
function daysBetween_(a, b) { // b - a in days
  return Math.round((new Date(b + 'T12:00:00+05:30') - new Date(a + 'T12:00:00+05:30')) / 864e5);
}
function sha256_(s) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}
function fail_(code, message) { var e = new Error(message); e.code = code; throw e; }
function inr_(n) { return '\u20b9' + Number(n || 0).toLocaleString('en-IN'); }

/* ---------- schema ---------- */

function tableSpec_(table) {
  var books = SCHEMA.books;
  for (var book in books) {
    if (books[book][table]) return { book: book, table: table, spec: books[book][table] };
  }
  fail_('unknown_table', 'No table called "' + table + '". Tables: ' + allTables_().join(', '));
}
function allTables_() {
  var out = [];
  for (var book in SCHEMA.books) for (var t in SCHEMA.books[book]) out.push(t);
  return out;
}
function isFinance_(table) { return tableSpec_(table).book === 'Finance'; }

var BOOK_CACHE_ = {}, SHEET_CACHE_ = {}, ROW_CACHE_ = {}, HEAD_OK_ = {}, LOG_LAST_ = 0;
function sheet_(table) {
  if (SHEET_CACHE_[table]) return SHEET_CACHE_[table];
  var ts = tableSpec_(table);
  var id = ts.book === 'Finance' ? prop_('FIN_ID') : prop_('OPS_ID');
  if (!BOOK_CACHE_[id]) BOOK_CACHE_[id] = SpreadsheetApp.openById(id);
  var sh = BOOK_CACHE_[id].getSheetByName(table);
  // tabs added after v2 went live make themselves; an older tab that is missing is a problem to look at
  if (!sh && ts.spec.auto) {
    sh = BOOK_CACHE_[id].insertSheet(table);
    sh.getRange(1, 1, 1, ts.spec.columns.length).setValues([ts.spec.columns.map(function (c) { return c[0]; })]);
    if (sh.setFrozenRows) sh.setFrozenRows(1);
  }
  if (!sh) fail_('missing_tab', 'Tab "' + table + '" is missing from the ' + ts.book + ' sheet');
  return SHEET_CACHE_[table] = sh;
}

function hasTab_(table) {
  if (SHEET_CACHE_[table]) return true;
  var id = isFinance_(table) ? prop_('FIN_ID') : prop_('OPS_ID');
  if (!BOOK_CACHE_[id]) BOOK_CACHE_[id] = SpreadsheetApp.openById(id);
  return !!BOOK_CACHE_[id].getSheetByName(table);
}

/* ---------- rows ---------- */

// Reads a tab as an array of objects keyed by column name. Values come back as shown text.
function readRows_(table) {
  if (ROW_CACHE_[table]) return ROW_CACHE_[table].map(function (r) { var o = {}; for (var k in r) o[k] = r[k]; return o; });
  var ts = tableSpec_(table);
  if (ts.spec.auto && !hasTab_(table)) return []; // made by the first write, which holds the lock
  var sh = sheet_(table);
  var last = sh.getLastRow();
  var cols = ts.spec.columns;
  if (last < 2) { ROW_CACHE_[table] = []; return []; }
  var vals = sh.getRange(2, 1, last - 1, cols.length).getDisplayValues();
  var rows = [];
  for (var i = 0; i < vals.length; i++) {
    if (!vals[i][0]) continue;
    var r = { _row: i + 2 };
    for (var c = 0; c < cols.length; c++) {
      var v = vals[i][c];
      if (cols[c][1] === 'number') v = v === '' ? null : Number(String(v).replace(/[^0-9.\-]/g, ''));
      r[cols[c][0]] = v;
    }
    rows.push(r);
  }
  ROW_CACHE_[table] = rows;
  return readRows_(table);
}

function clean_(r) {
  var o = {};
  for (var k in r) if (k.charAt(0) !== '_') o[k] = r[k];
  return o;
}

function nextId_(table, rows) {
  var spec = tableSpec_(table).spec;
  var max = 0;
  rows.forEach(function (r) {
    var n = parseInt(String(r[spec.id]).replace(spec.prefix, ''), 10);
    if (n > max) max = n;
  });
  // never hand out an ID again, even if its row was deleted
  var seen = Number(props_().getProperty('seq_' + table) || 0);
  if (seen > max) max = seen;
  var s = String(max + 1);
  while (s.length < spec.pad) s = '0' + s;
  return spec.prefix + s;
}

// Checks one value against its column type. Returns the cleaned value.
function checkValue_(table, col, value) {
  var typ = col[1], name = col[0];
  if (value === null || value === undefined || value === '') return '';
  if (typ === 'number') {
    var n = Number(String(value).replace(/[,\u20b9\s]/g, ''));
    if (isNaN(n)) fail_('bad_value', name + ' must be a number, got "' + value + '"');
    return n;
  }
  value = String(value).trim();
  if (typ === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(value)) fail_('bad_value', name + ' must be a date like 2026-12-20, got "' + value + '"');
  if (typ === 'time') {
    if (/^\d:\d{2}$/.test(value)) value = '0' + value;
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) fail_('bad_value', name + ' must be a 24-hour time like 15:30, got "' + value + '"');
  }
  if (typ.indexOf('list:') === 0) {
    var allowed = SCHEMA.lists[typ.slice(5)];
    var hit = allowed.filter(function (a) { return a.toLowerCase() === value.toLowerCase(); })[0];
    if (!hit) fail_('bad_value', name + ' must be one of: ' + allowed.join(', ') + '. Got "' + value + '"');
    return hit;
  }
  if (name === 'ad_account_ids') return adAccountIds_(value);
  return value;
}

// Meta ad account IDs, pasted any way ("act_123", spaces, new lines), kept as "123, 456".
function adAccountIds_(value) {
  var ids = value.split(/[\s,;]+/).filter(Boolean).map(function (x) { return x.replace(/^act[_=]/i, ''); });
  ids.forEach(function (x) { if (!/^\d{6,20}$/.test(x)) fail_('bad_value', 'ad_account_ids must be ad account IDs (digits only), got "' + x + '"'); });
  return ids.filter(function (x, i) { return ids.indexOf(x) === i; }).join(', ');
}

function checkRefs_(table, rec) {
  var spec = tableSpec_(table).spec;
  spec.columns.forEach(function (col) {
    if (col[1].indexOf('ref:') !== 0 || !rec[col[0]]) return;
    var target = col[1].slice(4);
    var tspec = tableSpec_(target).spec;
    var found = readRows_(target).some(function (r) { return r[tspec.id] === rec[col[0]]; });
    if (!found) fail_('bad_ref', col[0] + ' "' + rec[col[0]] + '" does not exist in ' + target);
  });
}

function writeRow_(table, rowNum, rec) {
  var spec = tableSpec_(table).spec;
  var sh = sheet_(table);
  var line = spec.columns.map(function (c) { return rec[c[0]] === undefined || rec[c[0]] === null ? '' : rec[c[0]]; });
  var range = sh.getRange(rowNum, 1, 1, line.length);
  // keep IDs, dates and phones as plain text so Sheets never converts them
  var formats = spec.columns.map(function (c) { return c[1] === 'number' ? '0' : '@'; });
  range.setNumberFormats([formats]);
  // v1 put dropdown rules on columns that v2 uses for other things; the app checks values itself
  if (range.clearDataValidations) range.clearDataValidations();
  range.setValues([line]);
  // columns added to the end of the schema get their heading without a new setup run
  if (!HEAD_OK_[table] && props_().getProperty('head_' + table) !== String(line.length)) {
    var headRange = sh.getRange(1, 1, 1, line.length), names = spec.columns.map(function (c) { return c[0]; }), head = headRange.getDisplayValues()[0];
    if (head[0] === names[0] && head.every(function (x, i) { return !x || x === names[i]; }) && head.join('|') !== names.join('|')) headRange.setValues([names]);
    props_().setProperty('head_' + table, String(line.length));
  }
  HEAD_OK_[table] = 1;
  cacheRow_(table, rowNum, line);
}

// Keeps the rows already read in step with a write, so the tab is not read again after every change.
// Values are stored the way the sheet shows them.
function cacheRow_(table, rowNum, line) {
  var rows = ROW_CACHE_[table];
  if (!rows) return;
  var r = { _row: rowNum };
  tableSpec_(table).spec.columns.forEach(function (c, i) {
    r[c[0]] = c[1] === 'number' ? (line[i] === '' ? null : Math.round(Number(line[i]))) : String(line[i]);
  });
  for (var i = 0; i < rows.length; i++) if (rows[i]._row === rowNum) { rows[i] = r; return; }
  rows.push(r);
}

/* ---------- change log ---------- */

function log_(actor, channel, action, table, id, before, after) {
  var sh = sheet_('Change log');
  var n = LOG_LAST_ || Math.max(sh.getLastRow(), 1);
  var logId = 'LG-' + ('00000' + n).slice(-6);
  // the Change log sits in the team-visible Operations sheet, so money records are logged without their values
  var hide = isFinance_(table);
  var line = [logId, nowIso_(), actor.member_id || '', channel || 'API', action, table, id,
    before ? (hide ? '(private)' : JSON.stringify(before)) : '', after ? (hide ? '(private)' : JSON.stringify(after)) : ''];
  var r = sh.getRange(n + 1, 1, 1, line.length);
  r.setNumberFormat('@');
  r.setValues([line]);
  LOG_LAST_ = n + 1;
  delete ROW_CACHE_['Change log'];
}
