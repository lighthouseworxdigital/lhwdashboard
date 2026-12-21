// Minimal fakes of the Apps Script services, enough to run Code.gs end to end.
const fs = require('fs');
const crypto = require('crypto');
const vm = require('vm');

function makeSheet(name) {
  const grid = [];
  const sheetRef = {};
  return Object.assign(sheetRef, {
    name, grid,
    getLastRow() { let n = 0; grid.forEach((r, i) => { if (r && r.some(v => v !== '' && v !== undefined)) n = i + 1; }); return n; },
    getMaxRows() { return 1000; },
    getLastColumn() { let n = 0; grid.forEach(r => { if (r) r.forEach((v, j) => { if (v !== '' && v !== undefined) n = Math.max(n, j + 1); }); }); return n; },
    setFrozenRows() {},
    deleteRow(n) { grid.splice(n - 1, 1); },
    getRange(row, col, nr = 1, nc = 1) {
      return {
        getDisplayValues() { const out = []; for (let i = 0; i < nr; i++) { const r = grid[row - 1 + i] || []; const line = []; for (let j = 0; j < nc; j++) line.push(r[col - 1 + j] === undefined ? '' : String(r[col - 1 + j])); out.push(line); } return out; },
        setValues(v) { for (let i = 0; i < nr; i++) { grid[row - 1 + i] = grid[row - 1 + i] || []; for (let j = 0; j < nc; j++) grid[row - 1 + i][col - 1 + j] = v[i][j]; } },
        getValues() { const out = []; for (let i = 0; i < nr; i++) { const r = grid[row - 1 + i] || []; const line = []; for (let j = 0; j < nc; j++) line.push(r[col - 1 + j] === undefined ? '' : r[col - 1 + j]); out.push(line); } return out; },
        clearContent() { for (let i = 0; i < nr; i++) { const r = grid[row - 1 + i]; if (r) for (let j = 0; j < nc; j++) r[col - 1 + j] = ''; } },
        clearDataValidations() { const s = sheetRef; s.validated = (s.validated || 0) + 1; },
        setNumberFormats() {}, setNumberFormat() {}
      };
    }
  });
}

function makeBook(tabs, schemaBook) {
  const sheets = {};
  tabs.forEach(t => { sheets[t] = makeSheet(t); sheets[t].grid[0] = schemaBook[t].columns.map(c => c[0]); });
  return { getSheetByName: n => sheets[n], insertSheet: n => (sheets[n] = makeSheet(n)), sheets };
}

function load(opts = {}) {
  const code = fs.readFileSync(__dirname + '/../Code.gs', 'utf8');
  const schema = JSON.parse(fs.readFileSync(__dirname + '/../schema.json', 'utf8'));
  const ops = makeBook(Object.keys(schema.books.Operations), schema.books.Operations);
  const fin = makeBook(Object.keys(schema.books.Finance), schema.books.Finance);
  const props = {};
  const cache = {};
  const sent = [];
  const claudeScript = opts.claude || [];
  const files = [];
  const folders = {};
  const folder = name => folders[name] = folders[name] || { name, getFiles: () => ({ hasNext: () => false }), getParents: () => ({ next: () => folder('Lighthouseworx Dashboard') }),
    getFoldersByName: n => { const has = !!folders[name + '/' + n]; return { hasNext: () => has, next: () => folders[name + '/' + n] }; },
    createFolder: n => { folders[name + '/' + n] = folder(name + '/' + n); return folders[name + '/' + n]; },
    createFile: b => ({ getUrl: () => 'https://drive.google.com/file/' + encodeURIComponent(name + '/' + b.getName()) }) };
  const ctx = {
    console, JSON, Math, Date, Object, Array, String, Number, Error, isNaN, parseInt,
    PropertiesService: { getScriptProperties: () => ({
      getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = String(v); },
      deleteProperty: k => { delete props[k]; }, getProperties: () => Object.assign({}, props) }) },
    CacheService: { getScriptCache: () => ({ get: k => cache[k] || null, put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) },
    SpreadsheetApp: { openById: id => (id === props.FIN_ID || id === '1GA0Pr3swgpMlVnFLUOxtWpR3i1QQrKp7GK455dYqy0s' ? fin : ops), flush() {} },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    Utilities: {
      formatDate(d, tz, fmt) {
        const s = new Date(d.getTime() + 5.5 * 3600e3).toISOString();
        if (fmt === 'yyyy-MM-dd') return s.slice(0, 10);
        if (fmt === 'yyyy-MM') return s.slice(0, 7);
        if (fmt === 'u') { const w = new Date(d.getTime() + 5.5 * 3600e3).getUTCDay(); return String(w === 0 ? 7 : w); }
        return s.slice(0, 19) + '+05:30';
      },
      computeDigest(alg, s) { return Array.from(crypto.createHash('sha256').update(s, 'utf8').digest()).map(b => (b > 127 ? b - 256 : b)); },
      DigestAlgorithm: { SHA_256: 1 }, Charset: { UTF_8: 1 },
      getUuid: () => crypto.randomUUID(),
      base64Encode: b => Buffer.from(b.map(x => (x + 256) % 256)).toString('base64')
    },
    ContentService: { createTextOutput: s => ({ s, setMimeType() { return this; } }), MimeType: { JSON: 1 } },
    HtmlService: { createHtmlOutput: s => ({ html: s, getAs: () => { const blob = { name: '', setName(n) { blob.name = n; return blob; }, getName: () => blob.name, getBytes: () => Array.from(Buffer.from(s.slice(0, 200))) }; files.push({ html: s, blob }); return blob; } }) },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'lighthouseworxdigital@gmail.com' }) },
    ScriptApp: { getProjectTriggers: () => [], deleteTrigger() {}, newTrigger: () => { const b = { timeBased: () => b, everyDays: () => b, atHour: () => b, inTimezone: () => b, everyMinutes: () => b, create: () => b }; return b; }, getService: () => ({ getUrl: () => 'https://script.google.com/macros/s/X/exec' }) },
    DriveApp: { getFolderById: () => folder('Backups'), getFileById: () => ({ makeCopy() {} }) },
    UrlFetchApp: { fetch(url, o) {
      const body = JSON.parse(o.payload);
      if (url.indexOf('api.telegram.org') >= 0) { sent.push({ method: url.split('/').pop(), body }); return { getContentText: () => JSON.stringify({ ok: true, result: [] }), getResponseCode: () => 200 }; }
      if (url.indexOf('api.anthropic.com') >= 0) { const next = claudeScript.shift(); const r = typeof next === 'function' ? next(body) : next; return { getResponseCode: () => 200, getContentText: () => JSON.stringify(r) }; }
      throw new Error('unexpected fetch ' + url);
    } }
  };
  vm.createContext(ctx);
  vm.runInContext(code, ctx);
  return { ctx, ops, fin, props, cache, sent, files };
}

module.exports = { load };
