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

var SCHEMA = {
 "lists": {
  "client_status": [
   "Lead",
   "Active",
   "Paused",
   "Ended"
  ],
  "project_status": [
   "Active",
   "Paused",
   "Ended"
  ],
  "service_type": [
   "Meta ads",
   "Graphics",
   "Video",
   "Shoot",
   "Organic",
   "Personal branding",
   "Leads management",
   "Other"
  ],
  "deliverable_status": [
   "Planned",
   "In progress",
   "Review",
   "Done",
   "Delayed",
   "Archived"
  ],
  "member_kind": [
   "Person",
   "Agent"
  ],
  "role": [
   "Owner",
   "Admin",
   "Contributor",
   "Viewer"
  ],
  "yes_no": [
   "Yes",
   "No"
  ],
  "reminder_status": [
   "Open",
   "Done",
   "Snoozed",
   "Archived"
  ],
  "contract_status": [
   "Active",
   "Paused",
   "Ended"
  ],
  "billing_cycle": [
   "Monthly",
   "Quarterly",
   "One-off"
  ],
  "invoice_status": [
   "Draft",
   "Sent",
   "Paid",
   "Overdue",
   "Cancelled"
  ],
  "unit": [
   "post",
   "video",
   "reel",
   "shoot",
   "month",
   "hour",
   "item"
  ]
 },
 "books": {
  "Operations": {
   "Clients": {
    "id": "client_id",
    "prefix": "CL-",
    "pad": 3,
    "columns": [
     [
      "client_id",
      "id",
      "Unique ID, e.g. CL-001"
     ],
     [
      "name",
      "text",
      "Client or brand name"
     ],
     [
      "status",
      "list:client_status",
      "Lead, Active, Paused or Ended"
     ],
     [
      "industry",
      "text",
      "e.g. Real estate, Healthcare"
     ],
     [
      "city",
      "text",
      "City"
     ],
     [
      "contact_name",
      "text",
      "Main contact person"
     ],
     [
      "contact_phone",
      "text",
      "Phone, as text"
     ],
     [
      "start_date",
      "date",
      "First day of work, YYYY-MM-DD"
     ],
     [
      "notes",
      "text",
      "Anything else"
     ]
    ]
   },
   "Projects": {
    "id": "project_id",
    "prefix": "PR-",
    "pad": 3,
    "columns": [
     [
      "project_id",
      "id",
      "Unique ID, e.g. PR-001"
     ],
     [
      "client_id",
      "ref:Clients",
      "Client this project belongs to"
     ],
     [
      "name",
      "text",
      "Project or brand name, e.g. Brajeshwar Crown"
     ],
     [
      "location",
      "text",
      "Area and city"
     ],
     [
      "status",
      "list:project_status",
      "Active, Paused or Ended"
     ]
    ]
   },
   "Deliverables": {
    "id": "deliverable_id",
    "prefix": "DL-",
    "pad": 4,
    "columns": [
     [
      "deliverable_id",
      "id",
      "Unique ID, e.g. DL-0001"
     ],
     [
      "client_id",
      "ref:Clients",
      "Client"
     ],
     [
      "project_id",
      "ref:Projects",
      "Project, optional"
     ],
     [
      "service_type",
      "list:service_type",
      "Service this belongs to"
     ],
     [
      "title",
      "text",
      "What it is, e.g. Diwali offer reel"
     ],
     [
      "quantity",
      "number",
      "How many units, usually 1"
     ],
     [
      "due_date",
      "date",
      "YYYY-MM-DD"
     ],
     [
      "assigned_to",
      "ref:Team",
      "Team member ID, e.g. TM-002"
     ],
     [
      "status",
      "list:deliverable_status",
      "Planned, In progress, Review, Done, Delayed, Archived"
     ],
     [
      "done_date",
      "date",
      "YYYY-MM-DD, filled when Done"
     ],
     [
      "link",
      "text",
      "Link to the file or post"
     ]
    ]
   },
   "Team": {
    "id": "member_id",
    "prefix": "TM-",
    "pad": 3,
    "columns": [
     [
      "member_id",
      "id",
      "Unique ID, e.g. TM-001"
     ],
     [
      "name",
      "text",
      "Name"
     ],
     [
      "role",
      "list:role",
      "Owner, Admin, Contributor or Viewer"
     ],
     [
      "job",
      "text",
      "e.g. Graphic designer, Video editor"
     ],
     [
      "kind",
      "list:member_kind",
      "Person or Agent"
     ],
     [
      "telegram_id",
      "text",
      "Numeric Telegram user ID, as text"
     ],
     [
      "email",
      "text",
      "Email"
     ],
     [
      "active",
      "list:yes_no",
      "Yes or No"
     ]
    ]
   },
   "Reminders": {
    "id": "reminder_id",
    "prefix": "RM-",
    "pad": 4,
    "columns": [
     [
      "reminder_id",
      "id",
      "Unique ID, e.g. RM-0001"
     ],
     [
      "client_id",
      "ref:Clients",
      "Client, optional"
     ],
     [
      "text",
      "text",
      "What to be reminded about"
     ],
     [
      "due_date",
      "date",
      "YYYY-MM-DD"
     ],
     [
      "owner",
      "ref:Team",
      "Who gets reminded"
     ],
     [
      "status",
      "list:reminder_status",
      "Open, Done, Snoozed, Archived"
     ]
    ]
   },
   "Change log": {
    "id": "log_id",
    "prefix": "LG-",
    "pad": 6,
    "system": true,
    "columns": [
     [
      "log_id",
      "id",
      "Written by the data link"
     ],
     [
      "timestamp",
      "text",
      "ISO time"
     ],
     [
      "actor_id",
      "text",
      "Team member ID"
     ],
     [
      "channel",
      "text",
      "App, Telegram, API or Claude"
     ],
     [
      "action",
      "text",
      "create, update or archive"
     ],
     [
      "table",
      "text",
      "Tab name"
     ],
     [
      "record_id",
      "text",
      "Changed record"
     ],
     [
      "before",
      "text",
      "JSON before"
     ],
     [
      "after",
      "text",
      "JSON after"
     ]
    ]
   }
  },
  "Finance": {
   "Contracts": {
    "id": "contract_id",
    "prefix": "CT-",
    "pad": 3,
    "columns": [
     [
      "contract_id",
      "id",
      "Unique ID, e.g. CT-001"
     ],
     [
      "client_id",
      "ref:Clients",
      "Client ID from the Operations sheet"
     ],
     [
      "service_type",
      "list:service_type",
      "Service"
     ],
     [
      "monthly_fee_inr",
      "number",
      "Fee per month in rupees, no commas"
     ],
     [
      "billing_cycle",
      "list:billing_cycle",
      "Monthly, Quarterly or One-off"
     ],
     [
      "start_date",
      "date",
      "YYYY-MM-DD"
     ],
     [
      "renewal_date",
      "date",
      "YYYY-MM-DD"
     ],
     [
      "included_units",
      "text",
      "What the fee covers, e.g. 12 posts, 4 reels"
     ],
     [
      "status",
      "list:contract_status",
      "Active, Paused or Ended"
     ]
    ]
   },
   "Invoices": {
    "id": "invoice_id",
    "prefix": "INV-",
    "pad": 4,
    "columns": [
     [
      "invoice_id",
      "id",
      "Unique ID, e.g. INV-0001"
     ],
     [
      "client_id",
      "ref:Clients",
      "Client"
     ],
     [
      "period",
      "text",
      "Month billed, YYYY-MM"
     ],
     [
      "amount_inr",
      "number",
      "Rupees, no commas"
     ],
     [
      "issued_date",
      "date",
      "YYYY-MM-DD"
     ],
     [
      "due_date",
      "date",
      "YYYY-MM-DD"
     ],
     [
      "status",
      "list:invoice_status",
      "Draft, Sent, Paid, Overdue, Cancelled"
     ],
     [
      "paid_date",
      "date",
      "YYYY-MM-DD"
     ]
    ]
   },
   "Cost rates": {
    "id": "rate_id",
    "prefix": "RT-",
    "pad": 3,
    "columns": [
     [
      "rate_id",
      "id",
      "Unique ID, e.g. RT-001"
     ],
     [
      "service_type",
      "list:service_type",
      "Service"
     ],
     [
      "unit",
      "list:unit",
      "post, video, reel, shoot, month, hour, item"
     ],
     [
      "cost_inr",
      "number",
      "What one unit costs you, rupees"
     ],
     [
      "paid_to",
      "ref:Team",
      "Team member ID, optional"
     ],
     [
      "effective_from",
      "date",
      "YYYY-MM-DD"
     ]
    ]
   },
   "Expenses": {
    "id": "expense_id",
    "prefix": "EX-",
    "pad": 4,
    "columns": [
     [
      "expense_id",
      "id",
      "Unique ID, e.g. EX-0001"
     ],
     [
      "client_id",
      "ref:Clients",
      "Client, optional"
     ],
     [
      "deliverable_id",
      "ref:Deliverables",
      "Deliverable, optional"
     ],
     [
      "description",
      "text",
      "What it was"
     ],
     [
      "amount_inr",
      "number",
      "Rupees"
     ],
     [
      "date",
      "date",
      "YYYY-MM-DD"
     ],
     [
      "paid_to",
      "text",
      "Person or vendor"
     ]
    ]
   }
  }
 }
};



// Run this first: pick "setup" in the toolbar dropdown and click Run.
function setup() { setup_(); }

var TZ = 'Asia/Kolkata';
var DEFAULT_MODEL = 'claude-sonnet-5-5';
var DEFAULT_IDS = {
  OPS_ID: '132FABnpWkeeNpBw1iKZ3GIFXw2wEk0Uprf-tH3f53B0',
  FIN_ID: '1GA0Pr3swgpMlVnFLUOxtWpR3i1QQrKp7GK455dYqy0s',
  BACKUP_FOLDER_ID: '1F2pp__pqsULJPlsVftRW476kkL8y4hgF'
};

var ROLE_RANK = { Viewer: 1, Contributor: 2, Admin: 3, Owner: 4 };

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

var BOOK_CACHE_ = {}, ROW_CACHE_ = {};
function sheet_(table) {
  var ts = tableSpec_(table);
  var id = ts.book === 'Finance' ? prop_('FIN_ID') : prop_('OPS_ID');
  if (!BOOK_CACHE_[id]) BOOK_CACHE_[id] = SpreadsheetApp.openById(id);
  var sh = BOOK_CACHE_[id].getSheetByName(table);
  if (!sh) fail_('missing_tab', 'Tab "' + table + '" is missing from the ' + ts.book + ' sheet');
  return sh;
}

/* ---------- rows ---------- */

// Reads a tab as an array of objects keyed by column name. Values come back as shown text.
function readRows_(table) {
  if (ROW_CACHE_[table]) return ROW_CACHE_[table].map(function (r) { var o = {}; for (var k in r) o[k] = r[k]; return o; });
  var ts = tableSpec_(table);
  var sh = sheet_(table);
  var last = sh.getLastRow();
  var cols = ts.spec.columns;
  if (last < 2) return [];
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
  if (typ.indexOf('list:') === 0) {
    var allowed = SCHEMA.lists[typ.slice(5)];
    var hit = allowed.filter(function (a) { return a.toLowerCase() === value.toLowerCase(); })[0];
    if (!hit) fail_('bad_value', name + ' must be one of: ' + allowed.join(', ') + '. Got "' + value + '"');
    return hit;
  }
  if (name === 'period' && !/^\d{4}-\d{2}$/.test(value)) fail_('bad_value', 'period must look like 2026-12');
  return value;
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
  range.setValues([line]);
  delete ROW_CACHE_[table];
}

/* ---------- change log ---------- */

function log_(actor, channel, action, table, id, before, after) {
  var sh = sheet_('Change log');
  var n = Math.max(sh.getLastRow(), 1);
  var logId = 'LG-' + ('00000' + n).slice(-6);
  // the Change log sits in the team-visible Operations sheet, so money records are logged without their values
  var hide = isFinance_(table);
  var line = [logId, nowIso_(), actor.member_id || '', channel || 'API', action, table, id,
    before ? (hide ? '(private)' : JSON.stringify(before)) : '', after ? (hide ? '(private)' : JSON.stringify(after)) : ''];
  var r = sh.getRange(n + 1, 1, 1, line.length);
  r.setNumberFormat('@');
  r.setValues([line]);
  delete ROW_CACHE_['Change log'];
}

/* ---------- who is calling ---------- */

function memberById_(id) {
  return readRows_('Team').filter(function (m) { return m.member_id === id; })[0];
}

function actorFromMember_(m, extra) {
  if (!m) fail_('unauthorized', 'Unknown team member');
  if (m.active !== 'Yes') fail_('unauthorized', 'This team member is not active');
  var a = { member_id: m.member_id, name: m.name, role: m.role || 'Viewer', kind: m.kind, finance: m.role === 'Owner' };
  for (var k in (extra || {})) a[k] = extra[k];
  return a;
}

function actorFromKey_(key) {
  if (!key || String(key).length < 20) fail_('unauthorized', 'Missing or invalid access key');
  var raw = props_().getProperty('key_' + sha256_(String(key)));
  if (!raw) fail_('unauthorized', 'This access key is not valid or was revoked');
  var k = JSON.parse(raw);
  return actorFromMember_(memberById_(k.member_id), { finance: k.finance || false, key_label: k.label });
}

function rank_(actor) { return ROLE_RANK[actor.role] || 0; }
function isOwner_(actor) { return actor.role === 'Owner'; }

/* ---------- permissions ---------- */

function canRead_(actor, table) {
  if (isFinance_(table)) return isOwner_(actor) || actor.finance === true;
  if (table === 'Change log') return rank_(actor) >= ROLE_RANK.Admin;
  return rank_(actor) >= ROLE_RANK.Viewer;
}

function mine_(actor, table, rec) {
  if (!rec) return true;
  if (table === 'Deliverables') return rec.assigned_to === actor.member_id;
  if (table === 'Reminders') return rec.owner === actor.member_id;
  return false;
}

function canWrite_(actor, table, before, after) {
  if (table === 'Change log') return false;
  if (isFinance_(table)) return isOwner_(actor) || (actor.finance === true && rank_(actor) >= ROLE_RANK.Contributor);
  if (rank_(actor) >= ROLE_RANK.Admin) {
    if (table === 'Team' && !isOwner_(actor)) {
      if ((after && after.role === 'Owner') || (before && before.role === 'Owner')) return false;
    }
    return true;
  }
  if (rank_(actor) === ROLE_RANK.Contributor && (table === 'Deliverables' || table === 'Reminders')) {
    return mine_(actor, table, before) && mine_(actor, table, after);
  }
  return false;
}

function viewOf_(actor, table, r) {
  var o = clean_(r);
  if (table === 'Team' && rank_(actor) < ROLE_RANK.Admin) { delete o.telegram_id; delete o.email; }
  return o;
}

/* ---------- actions ---------- */

function apiList_(actor, p) {
  var table = p.table;
  if (!canRead_(actor, table)) fail_('forbidden', 'Your role cannot read ' + table);
  var rows = readRows_(table);
  var f = p.filter || {};
  rows = rows.filter(function (r) {
    for (var k in f) {
      var want = f[k];
      if (Array.isArray(want)) { if (want.indexOf(r[k]) < 0) return false; }
      else if (String(r[k]).toLowerCase() !== String(want).toLowerCase()) return false;
    }
    if (p.search) {
      var hay = JSON.stringify(clean_(r)).toLowerCase();
      if (hay.indexOf(String(p.search).toLowerCase()) < 0) return false;
    }
    return true;
  });
  if (table === 'Change log') rows.reverse();
  var limit = Math.min(Number(p.limit) || 500, 2000);
  return { table: table, count: rows.length, rows: rows.slice(0, limit).map(function (r) { return viewOf_(actor, table, r); }) };
}

function apiGet_(actor, p) {
  var spec = tableSpec_(p.table).spec;
  if (!canRead_(actor, p.table)) fail_('forbidden', 'Your role cannot read ' + p.table);
  var r = readRows_(p.table).filter(function (x) { return x[spec.id] === p.id; })[0];
  if (!r) fail_('not_found', p.table + ' ' + p.id + ' not found');
  return viewOf_(actor, p.table, r);
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) fail_('busy', 'Another change is being saved, try again in a moment');
  try { return fn(); } finally { lock.releaseLock(); }
}

function apiCreate_(actor, p) {
  var table = p.table, ts = tableSpec_(table), spec = ts.spec;
  if (spec.system) fail_('forbidden', table + ' is written by the system only');
  return withLock_(function () {
    var rows = readRows_(table);
    var rec = {};
    spec.columns.forEach(function (c) { rec[c[0]] = checkValue_(table, c, (p.record || {})[c[0]]); });
    rec[spec.id] = nextId_(table, rows);
    defaults_(table, rec, actor);
    if (!canWrite_(actor, table, null, rec)) fail_('forbidden', 'Your role cannot add to ' + table);
    checkRefs_(table, rec);
    writeRow_(table, rows.length ? rows[rows.length - 1]._row + 1 : 2, rec);
    props_().setProperty('seq_' + table, String(parseInt(String(rec[spec.id]).replace(spec.prefix, ''), 10)));
    log_(actor, p._channel, 'create', table, rec[spec.id], null, rec);
    afterWrite_(table, null, rec, actor);
    return viewOf_(actor, table, rec);
  });
}

function apiUpdate_(actor, p) {
  var table = p.table, spec = tableSpec_(table).spec;
  if (spec.system) fail_('forbidden', table + ' is written by the system only');
  return withLock_(function () {
    var row = readRows_(table).filter(function (x) { return x[spec.id] === p.id; })[0];
    if (!row) fail_('not_found', table + ' ' + p.id + ' not found');
    var before = clean_(row), after = clean_(row);
    var changes = p.changes || {};
    spec.columns.forEach(function (c) {
      if (c[0] === spec.id) return;
      if (Object.prototype.hasOwnProperty.call(changes, c[0])) after[c[0]] = checkValue_(table, c, changes[c[0]]);
    });
    if (table === 'Deliverables' && after.status === 'Done' && !after.done_date) after.done_date = today_();
    if (table === 'Deliverables' && after.status !== 'Done' && before.status === 'Done' && !Object.prototype.hasOwnProperty.call(changes, 'done_date')) after.done_date = '';
    if (!canWrite_(actor, table, before, after)) fail_('forbidden', 'Your role cannot change this ' + table + ' record');
    checkRefs_(table, after);
    if (JSON.stringify(before) === JSON.stringify(after)) return viewOf_(actor, table, after);
    writeRow_(table, row._row, after);
    log_(actor, p._channel, 'update', table, p.id, before, after);
    afterWrite_(table, before, after, actor);
    return viewOf_(actor, table, after);
  });
}

var ARCHIVE_VALUE = {
  Clients: ['status', 'Ended'], Projects: ['status', 'Ended'], Deliverables: ['status', 'Archived'],
  Reminders: ['status', 'Archived'], Team: ['active', 'No'], Contracts: ['status', 'Ended'], Invoices: ['status', 'Cancelled']
};

function apiArchive_(actor, p) {
  var a = ARCHIVE_VALUE[p.table];
  if (!a) fail_('not_archivable', p.table + ' records cannot be archived; update them instead');
  if (rank_(actor) < ROLE_RANK.Admin && !isOwner_(actor)) fail_('forbidden', 'Only Admins and the Owner can archive');
  var changes = {}; changes[a[0]] = a[1];
  return apiUpdate_(actor, { table: p.table, id: p.id, changes: changes, _channel: p._channel });
}

var DELETABLE = { Deliverables: 1, Reminders: 1 };

// Removes a wrongly entered row for good. The full row is kept in the Change log so it can be restored.
function apiDelete_(actor, p) {
  var table = p.table;
  if (!DELETABLE[table]) fail_('not_deletable', table + ' records cannot be deleted; archive them instead');
  if (rank_(actor) < ROLE_RANK.Admin) fail_('forbidden', 'Only Admins and the Owner can delete');
  var spec = tableSpec_(table).spec;
  return withLock_(function () {
    var row = readRows_(table).filter(function (x) { return x[spec.id] === p.id; })[0];
    if (!row) fail_('not_found', table + ' ' + p.id + ' not found');
    sheet_(table).deleteRow(row._row);
    delete ROW_CACHE_[table];
    log_(actor, p._channel, 'delete', table, p.id, clean_(row), null);
    return { deleted: p.id };
  });
}

function defaults_(table, rec, actor) {
  if (table === 'Deliverables') {
    if (!rec.status) rec.status = 'Planned';
    if (!rec.quantity) rec.quantity = 1;
    if (!rec.assigned_to && rank_(actor) === ROLE_RANK.Contributor) rec.assigned_to = actor.member_id;
    if (rec.status === 'Done' && !rec.done_date) rec.done_date = today_();
  }
  if (table === 'Reminders') {
    if (!rec.status) rec.status = 'Open';
    if (!rec.owner) rec.owner = actor.member_id;
  }
  if (table === 'Clients' && !rec.status) rec.status = 'Active';
  if (table === 'Projects' && !rec.status) rec.status = 'Active';
  if (table === 'Contracts' && !rec.status) rec.status = 'Active';
  if (table === 'Contracts' && !rec.billing_cycle) rec.billing_cycle = 'Monthly';
  if (table === 'Invoices' && !rec.status) rec.status = 'Draft';
  if (table === 'Team') { if (!rec.active) rec.active = 'Yes'; if (!rec.kind) rec.kind = 'Person'; if (!rec.role) rec.role = 'Contributor'; }
}

function afterWrite_(table, before, after, actor) {
  if (table !== 'Deliverables') return;
  var changedAssignee = !before || before.assigned_to !== after.assigned_to;
  var changedDue = before && before.due_date !== after.due_date;
  if (!after.assigned_to || (!changedAssignee && !changedDue)) return;
  if (after.assigned_to === actor.member_id) return;
  try {
    var m = memberById_(after.assigned_to);
    if (m && m.telegram_id && m.active === 'Yes') {
      var c = readRows_('Clients').filter(function (x) { return x.client_id === after.client_id; })[0];
      tgSend_(m.telegram_id, (changedAssignee ? 'New for you: ' : 'Due date changed: ') + after.title +
        (c ? ' (' + c.name + ')' : '') + (after.due_date ? ', due ' + after.due_date : '') + ' [' + after.deliverable_id + ']');
    }
  } catch (e) { console.warn('assignment ping failed: ' + e); }
}

/* ---------- Today view ---------- */

function openDeliverable_(d) { return d.status !== 'Done' && d.status !== 'Archived'; }

function apiSummary_(actor, p) {
  var t = today_(), week = addDays_(t, 7);
  var clients = readRows_('Clients');
  var cname = {}; clients.forEach(function (c) { cname[c.client_id] = c.name; });
  var dels = readRows_('Deliverables').filter(openDeliverable_);
  if (rank_(actor) === ROLE_RANK.Contributor) dels = dels.filter(function (d) { return d.assigned_to === actor.member_id; });
  var withName = function (d) { var o = clean_(d); o.client_name = cname[d.client_id] || ''; return o; };
  var byDue = function (a, b) { return String(a.due_date).localeCompare(String(b.due_date)); };

  var out = {
    today: t,
    overdue: dels.filter(function (d) { return d.due_date && d.due_date < t; }).sort(byDue).map(withName),
    due_this_week: dels.filter(function (d) { return d.due_date && d.due_date >= t && d.due_date <= week; }).sort(byDue).map(withName),
    no_due_date: dels.filter(function (d) { return !d.due_date; }).length,
    reminders: readRows_('Reminders').filter(function (r) {
      return (r.status === 'Open' || r.status === 'Snoozed') && r.due_date && r.due_date <= week &&
        (rank_(actor) >= ROLE_RANK.Admin || r.owner === actor.member_id);
    }).sort(byDue).map(function (r) { var o = clean_(r); o.client_name = cname[r.client_id] || ''; return o; }),
    active_clients: clients.filter(function (c) { return c.status === 'Active'; }).length
  };

  if (canRead_(actor, 'Contracts')) {
    var month = addDays_(t, 30);
    out.renewals = readRows_('Contracts').filter(function (c) {
      return c.status === 'Active' && c.renewal_date && c.renewal_date <= month;
    }).sort(function (a, b) { return a.renewal_date.localeCompare(b.renewal_date); })
      .map(function (c) { var o = clean_(c); o.client_name = cname[c.client_id] || ''; o.days_left = daysBetween_(t, c.renewal_date); return o; });
    out.unpaid = readRows_('Invoices').filter(function (i) { return i.status === 'Sent' || i.status === 'Overdue'; })
      .map(function (i) { var o = clean_(i); o.client_name = cname[i.client_id] || ''; o.late = i.due_date && i.due_date < t; return o; });
  }
  return out;
}

/* ---------- money ---------- */

function monthBounds_(m) {
  var y = Number(m.slice(0, 4)), mo = Number(m.slice(5, 7));
  var last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  return { start: m + '-01', end: m + '-' + ('0' + last).slice(-2) };
}

function rateFor_(rates, service, date) {
  var hits = rates.filter(function (r) {
    return r.service_type === service && r.unit !== 'month' && (!r.effective_from || r.effective_from <= date);
  }).sort(function (a, b) { return String(b.effective_from).localeCompare(String(a.effective_from)); });
  return hits[0] || null;
}

// Fees, costs and margin per client and per service for one month (YYYY-MM).
function apiFinanceSummary_(actor, p) {
  if (!canRead_(actor, 'Contracts')) fail_('forbidden', 'Only the Owner can see money');
  var m = p.month || today_().slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(m)) fail_('bad_value', 'month must look like 2026-12');
  var b = monthBounds_(m);
  var clients = readRows_('Clients');
  var cname = {}; clients.forEach(function (c) { cname[c.client_id] = c.name; });
  var contracts = readRows_('Contracts');
  var rates = readRows_('Cost rates');
  var dels = readRows_('Deliverables');
  var exps = readRows_('Expenses');
  var invs = readRows_('Invoices');

  var per = {}, svc = {};
  var row = function (id) {
    if (!per[id]) per[id] = { client_id: id, client_name: cname[id] || id, fees: 0, cost: 0, deliverables_done: 0, billed: 0, paid: 0, unpaid: 0 };
    return per[id];
  };
  var srow = function (s) { if (!svc[s]) svc[s] = { service_type: s, fees: 0, cost: 0, units: 0 }; return svc[s]; };
  var notes = [];

  contracts.forEach(function (c) {
    if (c.status === 'Ended' && (!c.renewal_date || c.renewal_date < b.start)) return;
    if (c.start_date && c.start_date > b.end) return;
    if (c.status === 'Paused') return;
    var fee = Number(c.monthly_fee_inr) || 0;
    if (c.billing_cycle === 'One-off' && !(c.start_date >= b.start && c.start_date <= b.end)) return;
    row(c.client_id).fees += fee;
    srow(c.service_type || 'Other').fees += fee;
  });

  dels.forEach(function (d) {
    if (d.status !== 'Done' || !d.done_date || d.done_date < b.start || d.done_date > b.end) return;
    var q = Number(d.quantity) || 1;
    var rate = rateFor_(rates, d.service_type, d.done_date);
    var cost = rate ? q * (Number(rate.cost_inr) || 0) : 0;
    if (!rate && d.service_type !== 'Meta ads' && d.service_type !== 'Organic') notes.push('No cost rate for ' + d.service_type + ' (' + d.deliverable_id + ')');
    var r = row(d.client_id); r.cost += cost; r.deliverables_done += q;
    var s = srow(d.service_type || 'Other'); s.cost += cost; s.units += q;
  });

  exps.forEach(function (e) {
    if (!e.date || e.date < b.start || e.date > b.end) return;
    var amt = Number(e.amount_inr) || 0;
    if (e.client_id) row(e.client_id).cost += amt; else srow('Other').cost += amt;
  });

  invs.forEach(function (i) {
    if (i.period !== m || i.status === 'Cancelled') return;
    var r = row(i.client_id), a = Number(i.amount_inr) || 0;
    r.billed += a;
    if (i.status === 'Paid') r.paid += a; else if (i.status !== 'Draft') r.unpaid += a;
  });

  var overhead = rates.filter(function (r) { return r.unit === 'month' && (!r.effective_from || r.effective_from <= b.end); })
    .reduce(function (s, r) { return s + (Number(r.cost_inr) || 0); }, 0);

  var clientsOut = Object.keys(per).map(function (k) { var r = per[k]; r.margin = r.fees - r.cost; r.margin_pct = r.fees ? Math.round(r.margin / r.fees * 100) : null; return r; })
    .sort(function (a, b2) { return b2.fees - a.fees; });
  var servicesOut = Object.keys(svc).map(function (k) { var s = svc[k]; s.margin = s.fees - s.cost; return s; })
    .sort(function (a, b2) { return b2.fees - a.fees; });
  var tot = clientsOut.reduce(function (t, r) { t.fees += r.fees; t.cost += r.cost; t.billed += r.billed; t.paid += r.paid; t.unpaid += r.unpaid; return t; },
    { fees: 0, cost: 0, billed: 0, paid: 0, unpaid: 0 });
  tot.direct_margin = tot.fees - tot.cost;
  tot.monthly_overhead = overhead;
  tot.net = tot.direct_margin - overhead;

  return { month: m, totals: tot, clients: clientsOut, services: servicesOut, notes: notes.slice(0, 20) };
}

// Fees and margin for the last n months, for the trend chart.
function apiFinanceTrend_(actor, p) {
  if (!canRead_(actor, 'Contracts')) fail_('forbidden', 'Only the Owner can see money');
  var n = Math.min(Number(p.months) || 6, 12), out = [];
  var d = new Date(today_().slice(0, 7) + '-15T12:00:00+05:30');
  for (var i = n - 1; i >= 0; i--) {
    var x = new Date(d); x.setMonth(d.getMonth() - i);
    var m = Utilities.formatDate(x, TZ, 'yyyy-MM');
    var s = apiFinanceSummary_(actor, { month: m });
    out.push({ month: m, fees: s.totals.fees, cost: s.totals.cost, margin: s.totals.direct_margin });
  }
  return out;
}

/* ---------- keys (Owner only) ---------- */

function newKey_() { return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''); }

function apiCreateKey_(actor, p) {
  if (!isOwner_(actor)) fail_('forbidden', 'Only the Owner can create access keys');
  var m = memberById_(p.member_id);
  if (!m) fail_('not_found', 'No team member ' + p.member_id);
  var key = newKey_();
  props_().setProperty('key_' + sha256_(key), JSON.stringify({
    member_id: m.member_id, label: p.label || m.name, finance: !!p.finance && m.role !== 'Viewer', created: nowIso_(), tail: key.slice(-6)
  }));
  log_(actor, p._channel, 'create_key', 'Team', m.member_id, null, { label: p.label || m.name, finance: !!p.finance });
  var app = prop_('APP_URL');
  return { member_id: m.member_id, key: key, sign_in_link: app ? app + (app.indexOf('?') < 0 ? '?' : '&') + 'k=' + key : '', note: 'Shown once. Send it privately.' };
}

function apiListKeys_(actor) {
  if (!isOwner_(actor)) fail_('forbidden', 'Only the Owner can see access keys');
  var all = props_().getProperties(), out = [];
  for (var k in all) if (k.indexOf('key_') === 0) {
    var v = JSON.parse(all[k]);
    out.push({ key_id: k.slice(4, 16), member_id: v.member_id, label: v.label, finance: v.finance, created: v.created, ends_with: v.tail });
  }
  return out;
}

function apiRevokeKey_(actor, p) {
  if (!isOwner_(actor)) fail_('forbidden', 'Only the Owner can revoke access keys');
  var all = props_().getProperties(), gone = 0;
  for (var k in all) if (k.indexOf('key_' + p.key_id) === 0 && p.key_id && p.key_id.length >= 8) { props_().deleteProperty(k); gone++; }
  if (!gone) fail_('not_found', 'No key with id ' + p.key_id);
  log_(actor, p._channel, 'revoke_key', 'Team', p.key_id, null, null);
  return { revoked: gone };
}

/* ---------- web entry points ---------- */

var ACTIONS = {
  whoami: function (a) { return a; },
  meta: function (a) { return { lists: SCHEMA.lists, tables: SCHEMA.books, app_url: prop_('APP_URL') }; },
  list: apiList_, get: apiGet_, create: apiCreate_, update: apiUpdate_, archive: apiArchive_, delete: apiDelete_,
  summary: apiSummary_, finance_summary: apiFinanceSummary_, finance_trend: apiFinanceTrend_,
  fees_calendar: apiFeesCalendar_, record_payment: apiRecordPayment_, reports: apiReports_, spend: apiSpend_,
  log: function (a, p) { return apiList_(a, { table: 'Change log', limit: p.limit || 100 }); },
  create_key: apiCreateKey_, list_keys: apiListKeys_, revoke_key: apiRevokeKey_
};

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  return json_({ ok: true, service: 'Lighthouseworx Dashboard data link', time: nowIso_(),
    how: 'POST JSON {action, params, key}. See the README tab and API.md.' });
}

function doPost(e) {
  // Telegram calls this same address with ?tg=<secret>
  if (e && e.parameter && e.parameter.tg) return handleTelegramWebhook_(e);
  var body;
  try { body = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: 'bad_json', message: 'Body must be JSON' }); }
  return json_(runAction_(body.key, body.action, body.params || {}, body.channel || 'API'));
}

function runAction_(key, action, params, channel) {
  try {
    var actor = actorFromKey_(key);
    var fn = ACTIONS[action];
    if (!fn) fail_('unknown_action', 'Unknown action "' + action + '". Actions: ' + Object.keys(ACTIONS).join(', '));
    params._channel = ['App', 'API', 'Claude', 'Agent'].indexOf(channel) >= 0 ? channel : 'API';
    return { ok: true, data: fn(actor, params) };
  } catch (err) {
    return { ok: false, error: err.code || 'error', message: String(err.message || err) };
  }
}

/* ---------- fees calendar, reports and spend ---------- */

function needMoney_(actor) { if (!canRead_(actor, 'Contracts')) fail_('forbidden', 'Only the Owner can see money'); }
function curMonth_() { return today_().slice(0, 7); }
function yearMonths_(y) { var out = []; for (var i = 1; i <= 12; i++) out.push(y + '-' + ('0' + i).slice(-2)); return out; }
function round_(n) { return Math.round(n || 0); }

// What a contract is worth in a month (YYYY-MM), from its dates and status.
function contractMonthFee_(c, m) {
  var fee = Number(c.monthly_fee_inr) || 0;
  if (!fee) return 0;
  var sm = c.start_date ? c.start_date.slice(0, 7) : '';
  if (sm && m < sm) return 0;
  if (c.billing_cycle === 'One-off') return m === sm ? fee : 0;
  var cur = curMonth_();
  if (c.status === 'Ended') {
    if (c.renewal_date) { if (m >= c.renewal_date.slice(0, 7)) return 0; }
    else if (m > cur) return 0;
  }
  if (c.status === 'Paused' && m >= cur) return 0;
  return fee;
}

function moneyData_() {
  var clients = readRows_('Clients'), cname = {};
  clients.forEach(function (c) { cname[c.client_id] = c.name; });
  var team = {}; readRows_('Team').forEach(function (m) { team[m.member_id] = m.name; });
  return { clients: clients, cname: cname, team: team, contracts: readRows_('Contracts'), invoices: readRows_('Invoices'),
    deliverables: readRows_('Deliverables'), rates: readRows_('Cost rates'), expenses: readRows_('Expenses') };
}

// Fee potential, collected and pending for one month, per client. Filters: client_id, service_type.
function feeMonth_(D, m, f) {
  f = f || {};
  var cur = curMonth_(), per = {};
  var line = function (id) {
    if (!per[id]) per[id] = { client_id: id, client_name: D.cname[id] || id, expected: 0, expected_all: 0, services: [], collected_all: 0, billed_all: 0, invoices: [] };
    return per[id];
  };
  D.contracts.forEach(function (c) {
    if (f.client_id && c.client_id !== f.client_id) return;
    var fee = contractMonthFee_(c, m);
    if (!fee) return;
    var l = line(c.client_id);
    l.expected_all += fee;
    if (!f.service_type || c.service_type === f.service_type) { l.expected += fee; l.services.push(c.service_type); }
  });
  D.invoices.forEach(function (i) {
    if (i.period !== m || i.status === 'Cancelled' || i.status === 'Draft') return;
    if (f.client_id && i.client_id !== f.client_id) return;
    var l = line(i.client_id), a = Number(i.amount_inr) || 0;
    if (i.status === 'Paid') l.collected_all += a; else l.billed_all += a;
    l.invoices.push({ invoice_id: i.invoice_id, amount_inr: a, status: i.status, paid_date: i.paid_date });
  });
  var lines = Object.keys(per).map(function (k) {
    var l = per[k];
    // with a service filter, a client's payments are split across services in proportion to their fees
    var share = f.service_type ? (l.expected_all ? l.expected / l.expected_all : 0) : 1;
    l.collected = round_(l.collected_all * share);
    l.billed_unpaid = round_(l.billed_all * share);
    l.pending = m <= cur ? Math.max(l.expected - l.collected, 0) : 0;
    l.upcoming = m > cur ? l.expected : 0;
    l.status = l.expected === 0 && l.collected > 0 ? 'Extra' : l.expected > 0 && l.collected >= l.expected ? 'Collected'
      : l.collected > 0 ? 'Part paid' : l.billed_unpaid > 0 ? 'Billed' : m > cur ? 'Upcoming' : l.expected > 0 ? 'Not billed' : '';
    delete l.collected_all; delete l.billed_all;
    return l;
  }).filter(function (l) { return l.expected || l.collected || l.billed_unpaid; })
    .sort(function (a, b) { return b.expected - a.expected; });
  var sum = function (k) { return lines.reduce(function (s, l) { return s + l[k]; }, 0); };
  return { month: m, potential: sum('expected'), collected: sum('collected'), pending: sum('pending'), upcoming: sum('upcoming'), billed_unpaid: sum('billed_unpaid'), lines: lines };
}

function apiFeesCalendar_(actor, p) {
  needMoney_(actor);
  var y = String(p.year || today_().slice(0, 4)), D = moneyData_(), f = { client_id: p.client_id || '', service_type: p.service_type || '' };
  var months = yearMonths_(y).map(function (m) { var r = feeMonth_(D, m, f); var o = {}; for (var k in r) if (k !== 'lines') o[k] = r[k]; return o; });
  var detailMonth = p.month && p.month.slice(0, 4) === y ? p.month : (curMonth_().slice(0, 4) === y ? curMonth_() : y + '-01');
  var renewals = D.contracts.filter(function (c) {
    return c.status === 'Active' && c.renewal_date && c.renewal_date.slice(0, 4) === y && (!f.client_id || c.client_id === f.client_id) && (!f.service_type || c.service_type === f.service_type);
  }).map(function (c) { return { contract_id: c.contract_id, client_id: c.client_id, client_name: D.cname[c.client_id] || c.client_id, service_type: c.service_type, renewal_date: c.renewal_date, monthly_fee_inr: Number(c.monthly_fee_inr) || 0 }; })
    .sort(function (a, b) { return a.renewal_date.localeCompare(b.renewal_date); });
  var tot = months.reduce(function (t, x) { t.potential += x.potential; t.collected += x.collected; t.pending += x.pending; t.upcoming += x.upcoming; return t; }, { potential: 0, collected: 0, pending: 0, upcoming: 0 });
  return { year: y, filters: f, months: months, totals: tot, detail: feeMonth_(D, detailMonth, f), renewals: renewals, current_month: curMonth_() };
}

// Marks a client's fee for a month as billed or collected, creating or updating the invoice.
function apiRecordPayment_(actor, p) {
  needMoney_(actor);
  if (!p.client_id || !/^\d{4}-\d{2}$/.test(p.month || '')) fail_('bad_value', 'client_id and month (YYYY-MM) are needed');
  var status = p.status === 'Sent' ? 'Sent' : 'Paid';
  var D = moneyData_(), m = feeMonth_(D, p.month, { client_id: p.client_id });
  var l = m.lines.filter(function (x) { return x.client_id === p.client_id; })[0] || { expected: 0, collected: 0, billed_unpaid: 0 };
  var open = D.invoices.filter(function (i) { return i.client_id === p.client_id && i.period === p.month && (i.status === 'Sent' || i.status === 'Overdue' || i.status === 'Draft'); })[0];
  var t = today_();
  if (open) {
    var ch = { status: status };
    if (status === 'Paid') ch.paid_date = p.paid_date || t;
    if (p.amount_inr) ch.amount_inr = p.amount_inr;
    return apiUpdate_(actor, { table: 'Invoices', id: open.invoice_id, changes: ch, _channel: p._channel });
  }
  var amount = Number(p.amount_inr) || Math.max(l.expected - l.collected, 0);
  if (!amount) fail_('bad_value', 'Nothing left to ' + (status === 'Paid' ? 'collect' : 'bill') + ' for this month; give an amount');
  return apiCreate_(actor, { table: 'Invoices', _channel: p._channel, record: {
    client_id: p.client_id, period: p.month, amount_inr: amount, issued_date: t, due_date: status === 'Sent' ? addDays_(t, 7) : t,
    status: status, paid_date: status === 'Paid' ? (p.paid_date || t) : '' } });
}

// Costs for one month: delivery work (done units x cost rate), expenses and fixed monthly costs.
function costMonth_(D, m, f) {
  f = f || {};
  var b = monthBounds_(m), items = [];
  D.deliverables.forEach(function (d) {
    if (d.status !== 'Done' || !d.done_date || d.done_date < b.start || d.done_date > b.end) return;
    if (f.client_id && d.client_id !== f.client_id) return;
    var rate = rateFor_(D.rates, d.service_type, d.done_date);
    if (!rate) return;
    var q = Number(d.quantity) || 1;
    items.push({ kind: 'Delivery', service: d.service_type, who: rate.paid_to ? (D.team[rate.paid_to] || rate.paid_to) : 'Not assigned', client_id: d.client_id,
      amount: q * (Number(rate.cost_inr) || 0), label: d.title, units: q });
  });
  D.expenses.forEach(function (e) {
    if (!e.date || e.date < b.start || e.date > b.end) return;
    if (f.client_id && e.client_id !== f.client_id) return;
    items.push({ kind: 'Expense', service: 'Expenses', who: e.paid_to || 'Not set', client_id: e.client_id || '', amount: Number(e.amount_inr) || 0, label: e.description });
  });
  if (!f.client_id) D.rates.forEach(function (r) {
    if (r.unit !== 'month' || (r.effective_from && r.effective_from > b.end)) return;
    items.push({ kind: 'Fixed', service: r.service_type, who: r.paid_to ? (D.team[r.paid_to] || r.paid_to) : r.service_type + ' (fixed)', client_id: '', amount: Number(r.cost_inr) || 0, label: 'Monthly ' + r.service_type });
  });
  return items;
}

function group_(items, key, extra) {
  var g = {};
  items.forEach(function (it) {
    var k = typeof key === 'function' ? key(it) : it[key];
    if (!g[k]) g[k] = { name: k, amount: 0, count: 0 };
    g[k].amount += it.amount; g[k].count += it.units || 1;
    if (extra) extra(g[k], it);
  });
  return Object.keys(g).map(function (k) { return g[k]; }).sort(function (a, b) { return b.amount - a.amount; });
}

function monthsSoFar_(y) {
  var cur = curMonth_();
  return yearMonths_(y).filter(function (m) { return m <= cur; });
}

function apiReports_(actor, p) {
  needMoney_(actor);
  var y = String(p.year || today_().slice(0, 4)), D = moneyData_(), months = monthsSoFar_(y);
  if (!months.length) months = yearMonths_(y);
  var per = {}, monthly = [], allCost = [];
  months.forEach(function (m) {
    var fm = feeMonth_(D, m, {}), cm = costMonth_(D, m, {});
    allCost = allCost.concat(cm);
    var direct = 0;
    fm.lines.forEach(function (l) {
      var r = per[l.client_id] = per[l.client_id] || { client_id: l.client_id, client_name: l.client_name, potential: 0, collected: 0, pending: 0, cost: 0 };
      r.potential += l.expected; r.collected += l.collected; r.pending += l.pending;
    });
    cm.forEach(function (c) {
      if (c.kind === 'Fixed') return;
      direct += c.amount;
      if (!c.client_id) return;
      var r = per[c.client_id] = per[c.client_id] || { client_id: c.client_id, client_name: D.cname[c.client_id] || c.client_id, potential: 0, collected: 0, pending: 0, cost: 0 };
      r.cost += c.amount;
    });
    monthly.push({ month: m, potential: fm.potential, collected: fm.collected, cost: direct });
  });
  var clients = Object.keys(per).map(function (k) {
    var r = per[k]; r.margin = r.potential - r.cost; r.margin_pct = r.potential ? Math.round(r.margin / r.potential * 100) : null; return r;
  }).sort(function (a, b) { return b.margin - a.margin; });
  var sum = function (arr, k) { return arr.reduce(function (s, x) { return s + (x[k] || 0); }, 0); };
  var direct = sum(allCost.filter(function (c) { return c.kind !== 'Fixed'; }), 'amount');
  var fixed = sum(allCost.filter(function (c) { return c.kind === 'Fixed'; }), 'amount');
  var potential = sum(clients, 'potential'), collected = sum(clients, 'collected');
  var dels = D.deliverables.filter(function (d) { return d.status === 'Done' && d.done_date && d.done_date.slice(0, 4) === y; });
  var withPct = clients.filter(function (c) { return c.potential > 0; });
  return {
    year: y, months_counted: months.length, through: months[months.length - 1],
    totals: { potential: potential, collected: collected, pending: sum(clients, 'pending'), collection_rate: potential ? Math.round(collected / potential * 100) : null,
      direct_cost: direct, fixed_cost: fixed, profit_on_fees: potential - direct - fixed, profit_on_collections: collected - direct - fixed },
    most_profitable: clients[0] || null,
    best_margin_pct: withPct.slice().sort(function (a, b) { return b.margin_pct - a.margin_pct; })[0] || null,
    top_collected: clients.slice().sort(function (a, b) { return b.collected - a.collected; })[0] || null,
    most_pending: clients.slice().sort(function (a, b) { return b.pending - a.pending; }).filter(function (c) { return c.pending > 0; })[0] || null,
    clients: clients, monthly: monthly,
    clients_won: D.clients.filter(function (c) { return c.start_date && c.start_date.slice(0, 4) === y; }).map(function (c) { return { client_id: c.client_id, name: c.name, start_date: c.start_date }; }),
    active_clients: D.clients.filter(function (c) { return c.status === 'Active'; }).length,
    work_done: group_(dels.map(function (d) { return { service_type: d.service_type, amount: Number(d.quantity) || 1 }; }), 'service_type')
  };
}

function apiSpend_(actor, p) {
  needMoney_(actor);
  var y = String(p.year || today_().slice(0, 4)), D = moneyData_(), f = { client_id: p.client_id || '' };
  var months = monthsSoFar_(y); if (!months.length) months = yearMonths_(y);
  var all = [], monthly = [], potential = 0;
  months.forEach(function (m) {
    var cm = costMonth_(D, m, f);
    all = all.concat(cm.map(function (c) { c.month = m; return c; }));
    var by = function (k) { return cm.filter(function (c) { return c.kind === k; }).reduce(function (s, c) { return s + c.amount; }, 0); };
    monthly.push({ month: m, delivery: by('Delivery'), expenses: by('Expense'), fixed: by('Fixed') });
    potential += feeMonth_(D, m, f).potential;
  });
  var total = all.reduce(function (s, c) { return s + c.amount; }, 0);
  return {
    year: y, filters: f, through: months[months.length - 1], total: total, fee_potential: potential,
    cost_share_of_fees: potential ? Math.round(total / potential * 100) : null,
    by_kind: group_(all, 'kind'),
    by_service: group_(all.filter(function (c) { return c.kind === 'Delivery'; }), 'service'),
    by_payee: group_(all, 'who'),
    by_client: group_(all.filter(function (c) { return c.client_id; }), function (c) { return D.cname[c.client_id] || c.client_id; }),
    monthly: monthly,
    largest: all.filter(function (c) { return c.kind !== 'Fixed'; }).sort(function (a, b) { return b.amount - a.amount; }).slice(0, 10)
      .map(function (c) { return { month: c.month, kind: c.kind, label: c.label, who: c.who, client_name: D.cname[c.client_id] || '', amount: c.amount }; })
  };
}

/* ---------- Telegram ---------- */

function tgApi_(method, payload) {
  var token = prop_('TELEGRAM_TOKEN');
  if (!token) throw new Error('TELEGRAM_TOKEN is not set in Script Properties');
  var res = UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/' + method, {
    method: 'post', contentType: 'application/json', payload: JSON.stringify(payload), muteHttpExceptions: true
  });
  var out = JSON.parse(res.getContentText());
  if (!out.ok) console.warn('Telegram ' + method + ' failed: ' + res.getContentText());
  return out;
}

function tgSend_(chatId, text, buttons) {
  var msg = { chat_id: chatId, text: String(text).slice(0, 4000), disable_web_page_preview: true };
  if (buttons && buttons.length) msg.reply_markup = { inline_keyboard: buttons };
  return tgApi_('sendMessage', msg);
}

function memberByTelegram_(tgId) {
  return readRows_('Team').filter(function (m) { return String(m.telegram_id) === String(tgId) && m.active === 'Yes'; })[0];
}

// Telegram posts updates here. HtmlService answers with a plain 200, which Telegram expects.
function handleTelegramWebhook_(e) {
  if (e.parameter.tg !== props_().getProperty('TG_SECRET')) return HtmlService.createHtmlOutput('no');
  try {
    var update = JSON.parse(e.postData.contents);
    handleUpdate_(update);
  } catch (err) { console.error('telegram update failed: ' + (err.stack || err)); }
  return HtmlService.createHtmlOutput('ok');
}

function handleUpdate_(update) {
  var cache = CacheService.getScriptCache();
  var seen = 'upd_' + update.update_id;
  if (cache.get(seen)) return; // Telegram can deliver the same update twice
  cache.put(seen, '1', 21600);
  if (update.callback_query) return handleCallback_(update.callback_query);
  var msg = update.message;
  if (!msg || !msg.text) {
    if (msg && msg.chat) tgSend_(msg.chat.id, 'I can read text messages for now. Voice notes come later.');
    return;
  }
  var text = msg.text.trim(), chatId = msg.chat.id, fromId = msg.from.id;

  if (/^\/myid/.test(text)) return tgSend_(chatId, 'Your Telegram ID is ' + fromId + '. Send it to Anurag to get access.');
  if (/^\/link\s+/.test(text)) return linkOwner_(chatId, fromId, text.split(/\s+/)[1]);

  var member = memberByTelegram_(fromId);
  if (!member) return; // unknown people get no reply
  var actor = actorFromMember_(member, { finance: member.role === 'Owner' });

  if (/^\/(start|help)/.test(text)) return tgSend_(chatId, helpText_(actor));
  if (/^\/today/.test(text)) return tgSend_(chatId, briefText_(actor));
  if (/^\/reset/.test(text)) { cache.remove('hist_' + chatId); return tgSend_(chatId, 'Conversation cleared.'); }
  runAgent_(actor, chatId, text);
}

function linkOwner_(chatId, fromId, code) {
  var want = props_().getProperty('OWNER_LINK_CODE');
  if (!want || code !== want) return tgSend_(chatId, 'That link code is not valid.');
  var owner = readRows_('Team').filter(function (m) { return m.role === 'Owner'; })[0];
  if (!owner) return tgSend_(chatId, 'No Owner row in the Team tab yet. Run setup() first.');
  var actor = actorFromMember_(owner, { finance: true });
  apiUpdate_(actor, { table: 'Team', id: owner.member_id, changes: { telegram_id: String(fromId) }, _channel: 'Telegram' });
  props_().deleteProperty('OWNER_LINK_CODE');
  tgSend_(chatId, 'Linked. Hi ' + owner.name + ', this bot now answers only you (and team members you add).\n\n' + helpText_(actor));
}

function helpText_(actor) {
  return 'Tell me what happened or ask a question, in plain words. For example:\n' +
    '- Ruheen\'s 3 reels are done\n- Add 12 posts for Brajeshwar due 2027-01-31, assign to the designer\n' +
    (isOwner_(actor) ? '- December invoice sent to Swaraj, 20000\n- What is my margin on Puja Prime this month?\n' : '') +
    '- What is overdue?\n\nCommands: /today for the brief, /reset to start a fresh conversation, /myid for your Telegram ID.';
}

function handleCallback_(q) {
  var member = memberByTelegram_(q.from.id);
  tgApi_('answerCallbackQuery', { callback_query_id: q.id });
  if (!member) return;
  var actor = actorFromMember_(member, { finance: member.role === 'Owner' });
  var chatId = q.message.chat.id, parts = String(q.data).split(':'), kind = parts[0], arg = parts[1];
  var clearButtons = function () { tgApi_('editMessageReplyMarkup', { chat_id: chatId, message_id: q.message.message_id, reply_markup: { inline_keyboard: [] } }); };
  try {
    if (kind === 'ok' || kind === 'no') {
      var cache = CacheService.getScriptCache();
      var raw = cache.get('pend_' + arg);
      clearButtons();
      if (!raw) return tgSend_(chatId, 'That request expired. Send it again.');
      cache.remove('pend_' + arg);
      if (kind === 'no') return tgSend_(chatId, 'Cancelled, nothing changed.');
      var ops = JSON.parse(raw), lines = [];
      ops.forEach(function (op) {
        try { lines.push('Done: ' + describeResult_(op.tool, runTool_(actor, op.tool, op.input, true))); }
        catch (err) { lines.push('Failed: ' + op.summary + ' (' + err.message + ')'); }
      });
      return tgSend_(chatId, lines.join('\n'));
    }
    if (kind === 'done') {
      var d = apiUpdate_(actor, { table: 'Deliverables', id: arg, changes: { status: 'Done' }, _channel: 'Telegram' });
      return tgSend_(chatId, 'Marked done: ' + d.title + ' [' + d.deliverable_id + ']');
    }
    if (kind === 'snz') {
      var table = arg.indexOf('RM-') === 0 ? 'Reminders' : 'Deliverables';
      var cur = apiGet_(actor, { table: table, id: arg });
      var changes = { due_date: addDays_(today_() > cur.due_date ? today_() : cur.due_date, 1) };
      if (table === 'Reminders') changes.status = 'Snoozed';
      apiUpdate_(actor, { table: table, id: arg, changes: changes, _channel: 'Telegram' });
      return tgSend_(chatId, 'Moved ' + arg + ' to ' + changes.due_date + '.');
    }
    if (kind === 'rdone') {
      apiUpdate_(actor, { table: 'Reminders', id: arg, changes: { status: 'Done' }, _channel: 'Telegram' });
      return tgSend_(chatId, 'Reminder ' + arg + ' closed.');
    }
  } catch (err) { tgSend_(chatId, 'Could not do that: ' + err.message); }
}

/* ---------- the agent (Claude API with tools) ---------- */

var AGENT_TOOLS = [
  { name: 'list_records', description: 'List rows of a table, optionally filtered by exact column values (a value may be a list of allowed values) or by a search word.',
    input_schema: { type: 'object', properties: { table: { type: 'string' }, filter: { type: 'object' }, search: { type: 'string' }, limit: { type: 'integer' } }, required: ['table'] } },
  { name: 'get_record', description: 'Get one row by its ID.',
    input_schema: { type: 'object', properties: { table: { type: 'string' }, id: { type: 'string' } }, required: ['table', 'id'] } },
  { name: 'create_record', description: 'Add a row. Leave the ID out: it is assigned. Use IDs for links (client_id, assigned_to).',
    input_schema: { type: 'object', properties: { table: { type: 'string' }, record: { type: 'object' } }, required: ['table', 'record'] } },
  { name: 'update_record', description: 'Change some columns of one row. Only send the columns that change.',
    input_schema: { type: 'object', properties: { table: { type: 'string' }, id: { type: 'string' }, changes: { type: 'object' } }, required: ['table', 'id', 'changes'] } },
  { name: 'archive_record', description: 'Archive a row (sets it to Ended, Archived or Cancelled). Nothing is deleted.',
    input_schema: { type: 'object', properties: { table: { type: 'string' }, id: { type: 'string' } }, required: ['table', 'id'] } },
  { name: 'delete_record', description: 'Delete a wrongly entered Deliverable or Reminder for good. Only for entries made by mistake; use archive_record for finished or cancelled work.',
    input_schema: { type: 'object', properties: { table: { type: 'string' }, id: { type: 'string' } }, required: ['table', 'id'] } },
  { name: 'record_payment', description: 'Mark a client\'s fee for a month as collected (status Paid) or billed (status Sent). Creates or updates the invoice. Amount defaults to what is still due. Owner only.',
    input_schema: { type: 'object', properties: { client_id: { type: 'string' }, month: { type: 'string' }, status: { type: 'string', enum: ['Paid', 'Sent'] }, amount_inr: { type: 'number' }, paid_date: { type: 'string' } }, required: ['client_id', 'month'] } },
  { name: 'fees_calendar', description: 'Fee potential, collected and pending per month for a year, with an optional client or service filter, and the per-client lines for one month.',
    input_schema: { type: 'object', properties: { year: { type: 'string' }, month: { type: 'string' }, client_id: { type: 'string' }, service_type: { type: 'string' } } } },
  { name: 'year_report', description: 'Year to date: fees collected, pending, most profitable client, margins per client, work done. Owner only.',
    input_schema: { type: 'object', properties: { year: { type: 'string' } } } },
  { name: 'spend_report', description: 'Where money is spent this year: cost by type, service, person or vendor, client and month. Owner only.',
    input_schema: { type: 'object', properties: { year: { type: 'string' }, client_id: { type: 'string' } } } },
  { name: 'today_summary', description: 'Overdue and upcoming deliverables, reminders, renewals and unpaid invoices.',
    input_schema: { type: 'object', properties: {} } },
  { name: 'money_summary', description: 'Fees, costs and margin per client and per service for a month (YYYY-MM). Owner only.',
    input_schema: { type: 'object', properties: { month: { type: 'string' } } } }
];

var WRITE_TOOLS = { create_record: 1, update_record: 1, archive_record: 1, delete_record: 1, record_payment: 1 };

function needsConfirm_(tool, input, writesSoFar) {
  if (!WRITE_TOOLS[tool]) return false;
  if (tool === 'archive_record' || tool === 'delete_record' || tool === 'record_payment') return true;
  try { if (isFinance_(input.table)) return true; } catch (e) { return true; }
  if (input.table === 'Team' || input.table === 'Clients' && tool === 'update_record' && input.changes && input.changes.status) return true;
  return writesSoFar >= 5;
}

function runTool_(actor, tool, input, confirmed) {
  input = input || {};
  var p = { table: input.table, id: input.id, record: input.record, changes: input.changes, filter: input.filter,
    search: input.search, limit: input.limit || 50, month: input.month, _channel: 'Telegram' };
  switch (tool) {
    case 'list_records': return apiList_(actor, p);
    case 'get_record': return apiGet_(actor, p);
    case 'create_record': return apiCreate_(actor, p);
    case 'update_record': return apiUpdate_(actor, p);
    case 'archive_record': return apiArchive_(actor, p);
    case 'delete_record': return apiDelete_(actor, p);
    case 'record_payment': return apiRecordPayment_(actor, { client_id: input.client_id, month: input.month, status: input.status, amount_inr: input.amount_inr, paid_date: input.paid_date, _channel: 'Telegram' });
    case 'fees_calendar': return apiFeesCalendar_(actor, { year: input.year, month: input.month, client_id: input.client_id, service_type: input.service_type });
    case 'year_report': return apiReports_(actor, { year: input.year });
    case 'spend_report': return apiSpend_(actor, { year: input.year, client_id: input.client_id });
    case 'today_summary': return apiSummary_(actor, p);
    case 'money_summary': return apiFinanceSummary_(actor, p);
  }
  fail_('unknown_tool', tool);
}

function describeOp_(tool, input) {
  if (tool === 'create_record') return 'Add to ' + input.table + ': ' + JSON.stringify(input.record);
  if (tool === 'update_record') return 'Change ' + input.table + ' ' + input.id + ': ' + JSON.stringify(input.changes);
  if (tool === 'archive_record') return 'Archive ' + input.table + ' ' + input.id;
  if (tool === 'delete_record') return 'DELETE ' + input.table + ' ' + input.id + ' (permanent)';
  if (tool === 'record_payment') return 'Mark ' + input.client_id + ' ' + input.month + ' as ' + (input.status === 'Sent' ? 'billed' : 'collected') + (input.amount_inr ? ' for ' + inr_(input.amount_inr) : '');
  return tool;
}

function describeResult_(tool, rec) {
  if (!rec || typeof rec !== 'object') return String(rec);
  var keys = Object.keys(rec);
  return keys.slice(0, 5).map(function (k) { return k + '=' + rec[k]; }).join(', ');
}

function agentSystem_(actor) {
  var tables = [];
  for (var book in SCHEMA.books) for (var t in SCHEMA.books[book]) {
    if (!canRead_(actor, t)) continue;
    tables.push(t + ' (' + book + '): ' + SCHEMA.books[book][t].columns.map(function (c) { return c[0] + ':' + c[1]; }).join(', '));
  }
  var lists = Object.keys(SCHEMA.lists).map(function (k) { return k + ' = ' + SCHEMA.lists[k].join(' | '); });
  var clients = readRows_('Clients').filter(function (c) { return c.status !== 'Ended'; })
    .map(function (c) { return c.client_id + ' ' + c.name + ' (' + c.status + ')'; });
  var projects = readRows_('Projects').filter(function (p) { return p.status !== 'Ended'; })
    .map(function (p) { return p.project_id + ' ' + p.name + ' -> ' + p.client_id; });
  var team = readRows_('Team').filter(function (m) { return m.active === 'Yes'; })
    .map(function (m) { return m.member_id + ' ' + m.name + ' (' + (m.job || m.role) + ')'; });
  return [
    'You are the operations assistant for Lighthouseworx Digital, a marketing agency in India run by Anurag.',
    'You talk to ' + actor.name + ' (' + actor.member_id + ', role ' + actor.role + ') on Telegram. Today is ' + today_() + ' (IST).',
    'You read and change the agency\'s records only through the tools. Never invent figures, IDs or dates; look them up.',
    'Turn what the person says into record changes. Match clients and projects by name to their IDs below. ',
    'Relative dates ("Friday", "end of month") become YYYY-MM-DD. Amounts are whole rupees. "Done" means status Done.',
    'If a name matches more than one record, or a needed detail is missing, ask one short question instead of guessing.',
    'Some changes (money, archiving, team, many changes at once) are held for a Yes tap; the tool result will say so. Tell the person briefly what is waiting.',
    'Reply in short plain text for a phone screen: what you changed (with IDs) or the answer. No markdown tables, no headings.',
    'Tables and columns you can use:', tables.join('\n'),
    'Allowed values:', lists.join('\n'),
    'Clients: ' + (clients.join('; ') || 'none yet'),
    'Projects: ' + (projects.join('; ') || 'none yet'),
    'Team: ' + (team.join('; ') || 'none yet')
  ].join('\n');
}

function claude_(system, messages) {
  var key = prop_('ANTHROPIC_API_KEY');
  if (!key) throw new Error('ANTHROPIC_API_KEY is not set in Script Properties');
  var res = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    payload: JSON.stringify({ model: prop_('CLAUDE_MODEL') || DEFAULT_MODEL, max_tokens: 1500, system: system, tools: AGENT_TOOLS, messages: messages })
  });
  var code = res.getResponseCode(), body = JSON.parse(res.getContentText());
  if (code !== 200) throw new Error('Claude API ' + code + ': ' + (body.error && body.error.message || res.getContentText()));
  return body;
}

function runAgent_(actor, chatId, text) {
  var cache = CacheService.getScriptCache();
  var hist = JSON.parse(cache.get('hist_' + chatId) || '[]');
  var messages = hist.concat([{ role: 'user', content: text }]);
  var system = agentSystem_(actor);
  var pending = [], writes = 0, finalText = '';
  tgApi_('sendChatAction', { chat_id: chatId, action: 'typing' });
  try {
    for (var turn = 0; turn < 8; turn++) {
      var resp = claude_(system, messages);
      messages.push({ role: 'assistant', content: resp.content });
      var uses = resp.content.filter(function (b) { return b.type === 'tool_use'; });
      finalText = resp.content.filter(function (b) { return b.type === 'text'; }).map(function (b) { return b.text; }).join('\n').trim();
      if (resp.stop_reason !== 'tool_use' || !uses.length) break;
      var results = uses.map(function (u) {
        var out;
        if (needsConfirm_(u.name, u.input, writes)) {
          pending.push({ tool: u.name, input: u.input, summary: describeOp_(u.name, u.input) });
          out = { held_for_confirmation: true, note: 'Not done yet. It runs only after ' + actor.name + ' taps Yes.' };
        } else {
          try { out = runTool_(actor, u.name, u.input); if (WRITE_TOOLS[u.name]) writes++; }
          catch (err) { out = { error: err.code || 'error', message: String(err.message || err) }; }
        }
        var s = JSON.stringify(out);
        if (s.length > 12000) s = s.slice(0, 12000) + '... (cut; narrow the filter)';
        return { type: 'tool_result', tool_use_id: u.id, content: s };
      });
      messages.push({ role: 'user', content: results });
    }
  } catch (err) {
    console.error(err.stack || err);
    return tgSend_(chatId, 'Sorry, something went wrong: ' + err.message);
  }
  if (finalText) tgSend_(chatId, finalText);
  if (pending.length) {
    var id = Utilities.getUuid().slice(0, 8);
    cache.put('pend_' + id, JSON.stringify(pending), 3600);
    tgSend_(chatId, 'Waiting for your OK:\n' + pending.map(function (p, i) { return (i + 1) + '. ' + p.summary; }).join('\n'),
      [[{ text: 'Yes, do it', callback_data: 'ok:' + id }, { text: 'No', callback_data: 'no:' + id }]]);
  }
  // keep a short text-only memory so "mark it done" works on the next message
  var keep = hist.concat([{ role: 'user', content: text }, { role: 'assistant', content: finalText || '(done)' }]).slice(-10);
  cache.put('hist_' + chatId, JSON.stringify(keep), 21600);
}

/* ---------- connecting Telegram ---------- */

// Run once after deploying the web app (and again after each new deployment URL).
function connectTelegram() {
  var url = props_().getProperty('WEBAPP_URL') || ScriptApp.getService().getUrl();
  if (!url || !/\/exec$/.test(url)) throw new Error('Set WEBAPP_URL in Script Properties to the web app address that ends in /exec');
  var secret = props_().getProperty('TG_SECRET');
  if (!secret) { secret = newKey_().slice(0, 32); props_().setProperty('TG_SECRET', secret); }
  var out = tgApi_('setWebhook', { url: url + '?tg=' + secret, allowed_updates: ['message', 'callback_query'], drop_pending_updates: true });
  console.log(JSON.stringify(out));
  console.log(JSON.stringify(tgApi_('getWebhookInfo', {})));
}

// Fallback if the webhook shows errors: check Telegram every minute instead.
function usePollingInstead() {
  tgApi_('deleteWebhook', { drop_pending_updates: false });
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'pollTelegram') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('pollTelegram').timeBased().everyMinutes(1).create();
  console.log('Polling every minute. Run connectTelegram() to go back to the webhook.');
}

function pollTelegram() {
  var offset = Number(props_().getProperty('TG_OFFSET') || 0);
  var out = tgApi_('getUpdates', { offset: offset, timeout: 0, allowed_updates: ['message', 'callback_query'] });
  (out.result || []).forEach(function (u) {
    props_().setProperty('TG_OFFSET', String(u.update_id + 1));
    try { handleUpdate_(u); } catch (err) { console.error(err.stack || err); }
  });
}

/* ---------- briefs and reminders ---------- */

function briefText_(actor) {
  var s = apiSummary_(actor, {});
  var L = [];
  var dl = function (d) { return '- ' + d.title + (d.client_name ? ' (' + d.client_name + ')' : '') + (d.due_date ? ', due ' + d.due_date : '') + ' [' + d.deliverable_id + ']'; };
  L.push('Brief for ' + s.today + (isOwner_(actor) ? ', ' + s.active_clients + ' active clients' : ''));
  L.push('');
  L.push(s.overdue.length ? 'Overdue (' + s.overdue.length + '):' : 'Nothing overdue.');
  s.overdue.slice(0, 10).forEach(function (d) { L.push(dl(d)); });
  if (s.overdue.length > 10) L.push('- and ' + (s.overdue.length - 10) + ' more');
  var soon = s.due_this_week;
  if (soon.length) { L.push(''); L.push('Due in the next 7 days (' + soon.length + '):'); soon.slice(0, 10).forEach(function (d) { L.push(dl(d)); }); }
  if (s.reminders.length) { L.push(''); L.push('Reminders:'); s.reminders.forEach(function (r) { L.push('- ' + r.text + ', ' + r.due_date + ' [' + r.reminder_id + ']'); }); }
  if (s.renewals && s.renewals.length) {
    L.push(''); L.push('Renewals in 30 days:');
    s.renewals.forEach(function (c) { L.push('- ' + c.client_name + ' ' + c.service_type + ' ' + inr_(c.monthly_fee_inr) + '/month, renews ' + c.renewal_date + ' (' + c.days_left + ' days)'); });
  }
  if (s.unpaid && s.unpaid.length) {
    var total = s.unpaid.reduce(function (t, i) { return t + (Number(i.amount_inr) || 0); }, 0);
    L.push(''); L.push('Unpaid invoices: ' + inr_(total));
    s.unpaid.forEach(function (i) { L.push('- ' + i.client_name + ' ' + i.period + ' ' + inr_(i.amount_inr) + (i.late ? ', late since ' + i.due_date : '')); });
  }
  if (s.no_due_date) { L.push(''); L.push(s.no_due_date + ' open deliverables have no due date.'); }
  var app = prop_('APP_URL'); if (app) { L.push(''); L.push(app); }
  return L.join('\n');
}

function briefButtons_(actor) {
  var s = apiSummary_(actor, {});
  var rows = [];
  s.overdue.concat(s.due_this_week.filter(function (d) { return d.due_date === s.today; })).slice(0, 4).forEach(function (d) {
    rows.push([{ text: 'Done ' + d.deliverable_id, callback_data: 'done:' + d.deliverable_id }, { text: 'Snooze ' + d.deliverable_id, callback_data: 'snz:' + d.deliverable_id }]);
  });
  s.reminders.filter(function (r) { return r.due_date <= s.today; }).slice(0, 3).forEach(function (r) {
    rows.push([{ text: 'Close ' + r.reminder_id, callback_data: 'rdone:' + r.reminder_id }, { text: 'Snooze ' + r.reminder_id, callback_data: 'snz:' + r.reminder_id }]);
  });
  return rows;
}

// Runs every morning at 9:00 IST.
function dailyJob() {
  var t = today_();
  var team = readRows_('Team').filter(function (m) { return m.active === 'Yes' && m.telegram_id && m.kind !== 'Agent'; });
  markOverdueInvoices_(t);
  team.forEach(function (m) {
    try {
      var actor = actorFromMember_(m, { finance: m.role === 'Owner' });
      var s = apiSummary_(actor, {});
      var quiet = !s.overdue.length && !s.due_this_week.length && !s.reminders.length && !(s.renewals || []).length && !(s.unpaid || []).length;
      if (quiet && !isOwner_(actor)) return;
      tgSend_(m.telegram_id, briefText_(actor), briefButtons_(actor));
      if (isOwner_(actor)) {
        renewalAlerts_(m.telegram_id, t);
        invoiceChase_(m.telegram_id, t);
        if (Utilities.formatDate(new Date(), TZ, 'u') === '1') weeklySummary_(m.telegram_id, actor, t);
      }
    } catch (err) { console.error('daily job for ' + m.member_id + ': ' + (err.stack || err)); }
  });
}

function markOverdueInvoices_(t) {
  var owner = readRows_('Team').filter(function (m) { return m.role === 'Owner' && m.active === 'Yes'; })[0];
  if (!owner) return;
  var actor = actorFromMember_(owner, { finance: true });
  readRows_('Invoices').forEach(function (i) {
    if (i.status === 'Sent' && i.due_date && i.due_date < t) apiUpdate_(actor, { table: 'Invoices', id: i.invoice_id, changes: { status: 'Overdue' }, _channel: 'System' });
  });
}

function renewalAlerts_(chatId, t) {
  var cname = {}; readRows_('Clients').forEach(function (c) { cname[c.client_id] = c.name; });
  readRows_('Contracts').forEach(function (c) {
    if (c.status !== 'Active' || !c.renewal_date) return;
    var left = daysBetween_(t, c.renewal_date);
    if ([30, 7, 1, 0].indexOf(left) < 0) return;
    tgSend_(chatId, 'Renewal ' + (left === 0 ? 'today' : 'in ' + left + ' day' + (left === 1 ? '' : 's')) + ': ' + (cname[c.client_id] || c.client_id) +
      ', ' + c.service_type + ' at ' + inr_(c.monthly_fee_inr) + '/month, renewal date ' + c.renewal_date + ' [' + c.contract_id + ']');
  });
}

function invoiceChase_(chatId, t) {
  var monday = Utilities.formatDate(new Date(), TZ, 'u') === '1';
  var cname = {}; readRows_('Clients').forEach(function (c) { cname[c.client_id] = c.name; });
  readRows_('Invoices').forEach(function (i) {
    if (i.status !== 'Overdue' || !i.due_date) return;
    var late = daysBetween_(i.due_date, t);
    if (late === 3 || (late > 3 && monday)) {
      tgSend_(chatId, 'Chase payment: ' + (cname[i.client_id] || i.client_id) + ', ' + i.period + ', ' + inr_(i.amount_inr) + ', ' + late + ' days late [' + i.invoice_id + ']');
    }
  });
}

function weeklySummary_(chatId, actor, t) {
  var lastWeek = addDays_(t, -7);
  var done = readRows_('Deliverables').filter(function (d) { return d.status === 'Done' && d.done_date >= lastWeek && d.done_date < t; });
  var f = apiFinanceSummary_(actor, { month: t.slice(0, 7) });
  var L = ['Weekly summary', '', 'Done last week: ' + done.reduce(function (s, d) { return s + (Number(d.quantity) || 1); }, 0) + ' items',
    '', 'This month so far: fees ' + inr_(f.totals.fees) + ', delivery cost ' + inr_(f.totals.cost) + ', margin ' + inr_(f.totals.direct_margin) +
    (f.totals.monthly_overhead ? ', after fixed costs ' + inr_(f.totals.net) : '')];
  f.clients.slice(0, 8).forEach(function (c) { L.push('- ' + c.client_name + ': ' + inr_(c.fees) + ' fees, ' + inr_(c.margin) + ' margin' + (c.margin_pct !== null ? ' (' + c.margin_pct + '%)' : '')); });
  tgSend_(chatId, L.join('\n'));
}

/* ---------- backups ---------- */

// Runs every night: dated copies of both sheets in the Backups folder, kept 30 days.
function nightlyBackup() {
  var folder = DriveApp.getFolderById(prop_('BACKUP_FOLDER_ID'));
  var stamp = today_();
  [['OPS_ID', 'Operations'], ['FIN_ID', 'Finance']].forEach(function (x) {
    DriveApp.getFileById(prop_(x[0])).makeCopy('Backup ' + x[1] + ' ' + stamp, folder);
  });
  var cutoff = new Date(Date.now() - 30 * 864e5), files = folder.getFiles();
  while (files.hasNext()) { var f = files.next(); if (f.getDateCreated() < cutoff && /^Backup /.test(f.getName())) f.setTrashed(true); }
}

/* ---------- one-time setup ---------- */

// Run once from the editor: Run > setup. Read the Execution log afterwards.
function setup_() {
  var p = props_();
  ['OPS_ID', 'FIN_ID', 'BACKUP_FOLDER_ID'].forEach(function (k) { if (!p.getProperty(k)) p.setProperty(k, DEFAULT_IDS[k]); });

  // text format on every non-number column so IDs, dates and phones stay as typed
  for (var book in SCHEMA.books) for (var table in SCHEMA.books[book]) {
    var sh = sheet_(table), cols = SCHEMA.books[book][table].columns;
    cols.forEach(function (c, i) { sh.getRange(2, i + 1, sh.getMaxRows() - 1, 1).setNumberFormat(c[1] === 'number' ? '0' : '@'); });
  }

  var team = readRows_('Team');
  var owner = team.filter(function (m) { return m.role === 'Owner'; })[0];
  if (!owner) {
    owner = { member_id: 'TM-001', name: 'Anurag', role: 'Owner', job: 'Founder', kind: 'Person', telegram_id: '', email: Session.getEffectiveUser().getEmail(), active: 'Yes' };
    writeRow_('Team', team.length ? team[team.length - 1]._row + 1 : 2, owner);
  }

  var hasOwnerKey = Object.keys(p.getProperties()).some(function (k) {
    return k.indexOf('key_') === 0 && JSON.parse(p.getProperty(k)).member_id === owner.member_id;
  });
  var key = '';
  if (!hasOwnerKey) {
    key = newKey_();
    p.setProperty('key_' + sha256_(key), JSON.stringify({ member_id: owner.member_id, label: 'Owner (setup)', finance: true, created: nowIso_(), tail: key.slice(-6) }));
  }
  var code = String(Math.floor(100000 + Math.random() * 900000));
  p.setProperty('OWNER_LINK_CODE', code);

  installTriggers();

  console.log('Setup done.');
  if (key) console.log('YOUR OWNER ACCESS KEY (copy it now, it is shown only once): ' + key);
  else console.log('An Owner key already exists. To make a new one, run makeOwnerKey().');
  console.log('To link Telegram later, send this to your bot: /link ' + code);
}

function makeOwnerKey() {
  var owner = readRows_('Team').filter(function (m) { return m.role === 'Owner'; })[0];
  var key = newKey_();
  props_().setProperty('key_' + sha256_(key), JSON.stringify({ member_id: owner.member_id, label: 'Owner (manual)', finance: true, created: nowIso_(), tail: key.slice(-6) }));
  console.log('NEW OWNER ACCESS KEY: ' + key);
}

function newTelegramLinkCode() {
  var code = String(Math.floor(100000 + Math.random() * 900000));
  props_().setProperty('OWNER_LINK_CODE', code);
  console.log('Send this to your bot: /link ' + code);
}

function installTriggers() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (['dailyJob', 'nightlyBackup'].indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('dailyJob').timeBased().everyDays(1).atHour(9).inTimezone(TZ).create();
  ScriptApp.newTrigger('nightlyBackup').timeBased().everyDays(1).atHour(2).inTimezone(TZ).create();
}

// Quick self-test you can run from the editor after setup.
function selfTest() {
  var owner = readRows_('Team').filter(function (m) { return m.role === 'Owner'; })[0];
  var a = actorFromMember_(owner, { finance: true });
  console.log('Tables readable: ' + allTables_().filter(function (t) { return canRead_(a, t); }).join(', '));
  console.log('Summary: ' + JSON.stringify(apiSummary_(a, {})).slice(0, 500));
  console.log('Money: ' + JSON.stringify(apiFinanceSummary_(a, {}).totals));
}
