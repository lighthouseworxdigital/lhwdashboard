/* ---------- who is calling ---------- */

var SYSTEM_ACTOR = { member_id: 'SYSTEM', name: 'System', role: 'Admin', kind: 'Agent' };

function memberById_(id) {
  return readRows_('Team').filter(function (m) { return m.member_id === id; })[0];
}

// v1 roles map onto the three v2 roles so an old Team tab keeps working.
function normRole_(r) {
  if (r === 'Owner' || r === 'Admin') return ROLES.ADMIN;
  if (r === 'Salesperson') return ROLES.SALES;
  if (r === 'Telecaller') return ROLES.TELE;
  return ROLES.SERVICE;
}

function actorFromMember_(m, extra) {
  if (!m) fail_('unauthorized', 'Unknown team member');
  if (m.active !== 'Yes') fail_('unauthorized', 'This team member is not active');
  var a = { member_id: m.member_id, name: m.name, role: normRole_(m.role), kind: m.kind };
  for (var k in (extra || {})) a[k] = extra[k];
  return a;
}

function actorFromKey_(key) {
  if (!key || String(key).length < 20) fail_('unauthorized', 'Missing or invalid access key');
  var raw = props_().getProperty('key_' + sha256_(String(key)));
  if (!raw) fail_('unauthorized', 'This access key is not valid or was revoked');
  var k = JSON.parse(raw);
  return actorFromMember_(memberById_(k.member_id), { key_label: k.label });
}

function isAdmin_(a) { return a.role === ROLES.ADMIN; }
function isSales_(a) { return a.role === ROLES.SALES; }
function isTele_(a) { return a.role === ROLES.TELE; }
function isService_(a) { return a.role === ROLES.SERVICE; }
function seesMoney_(a) { return isAdmin_(a) || isSales_(a); }

/* ---------- ownership ---------- */

function clientById_(id) { return readRows_('Clients').filter(function (c) { return c.client_id === id; })[0]; }

function clientIdOf_(table, rec) {
  if (!rec) return '';
  if (rec.client_id) return rec.client_id;
  if (table === 'Payments' && rec.billing_id) {
    var b = readRows_('Billing periods').filter(function (x) { return x.billing_id === rec.billing_id; })[0];
    return b ? b.client_id : '';
  }
  return '';
}

function ownsClient_(actor, clientId) {
  var c = clientId && clientById_(clientId);
  return !!c && c.salesperson === actor.member_id;
}

// Clients a person may see: everyone's for Admin and Service Team, only their own for a Salesperson, none for a Telecaller.
function visibleClientIds_(actor) {
  var out = {};
  if (isTele_(actor)) return out;
  readRows_('Clients').forEach(function (c) {
    if (isSales_(actor) ? c.salesperson === actor.member_id : (isAdmin_(actor) || c.approval !== 'Awaiting' && c.approval !== 'Rejected')) out[c.client_id] = c;
  });
  return out;
}

/* ---------- permissions ---------- */

var SALES_TABLES = { Clients: 1, Tasks: 1, Reminders: 1, Team: 1, Services: 1, 'Billing periods': 1, Payments: 1, 'Change requests': 1, Meetings: 1 };
var SERVICE_TABLES = { Clients: 1, Tasks: 1, Reminders: 1, Team: 1 };
var TELE_TABLES = { Meetings: 1, Team: 1 };
// Everything a Telecaller may call; the rest is refused before it runs.
var TELE_ACTIONS = { start: 1, whoami: 1, meta: 1, list: 1, get: 1, create: 1, meetings: 1 };

function canRead_(actor, table) {
  tableSpec_(table);
  if (isAdmin_(actor)) return true;
  if (isSales_(actor)) return !!SALES_TABLES[table];
  if (isTele_(actor)) return !!TELE_TABLES[table];
  return !!SERVICE_TABLES[table];
}

function rowVisible_(actor, table, r, vis) {
  if (isAdmin_(actor) || table === 'Team') return true;
  if (table === 'Meetings') return meetingVisible_(actor, r);
  if (table === 'Change requests') return r.requested_by === actor.member_id;
  if (table === 'Reminders') return r.owner === actor.member_id || (isSales_(actor) && !!vis[r.client_id]);
  if (table === 'Clients') return !!vis[r.client_id];
  if (isService_(actor) && table === 'Tasks') return !r.client_id || !!vis[r.client_id];
  var cid = clientIdOf_(table, r);
  return !!vis[cid];
}

function viewOf_(actor, table, r) {
  var o = clean_(r);
  if (table === 'Team' && !isAdmin_(actor)) { delete o.telegram_id; delete o.email; }
  if (table === 'Meetings' && isTele_(actor)) { delete o.outcome; delete o.client_id; }
  if (table === 'Clients' && isService_(actor)) o = { client_id: o.client_id, name: o.name, status: o.status, city: o.city };
  return o;
}

/* ---------- reading ---------- */

function apiList_(actor, p) {
  var table = p.table;
  if (!canRead_(actor, table)) fail_('forbidden', 'Your role cannot see ' + table);
  var vis = isAdmin_(actor) ? null : visibleClientIds_(actor);
  var f = p.filter || {};
  var rows = readRows_(table).filter(function (r) {
    if (!rowVisible_(actor, table, r, vis)) return false;
    for (var k in f) {
      var want = f[k];
      if (Array.isArray(want)) { if (want.indexOf(r[k]) < 0) return false; }
      else if (String(r[k]).toLowerCase() !== String(want).toLowerCase()) return false;
    }
    if (p.search && JSON.stringify(clean_(r)).toLowerCase().indexOf(String(p.search).toLowerCase()) < 0) return false;
    return true;
  });
  if (table === 'Change log' || table === 'Change requests') rows.reverse();
  var limit = Math.min(Number(p.limit) || 500, 2000);
  return { table: table, count: rows.length, rows: rows.slice(0, limit).map(function (r) { return viewOf_(actor, table, r); }) };
}

function findRow_(table, id) {
  var spec = tableSpec_(table).spec;
  return readRows_(table).filter(function (x) { return x[spec.id] === id; })[0];
}

function apiGet_(actor, p) {
  if (!canRead_(actor, p.table)) fail_('forbidden', 'Your role cannot see ' + p.table);
  var r = findRow_(p.table, p.id);
  if (!r || !rowVisible_(actor, p.table, r, isAdmin_(actor) ? null : visibleClientIds_(actor))) fail_('not_found', p.table + ' ' + p.id + ' not found');
  return viewOf_(actor, p.table, r);
}

/* ---------- writing ---------- */

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) fail_('busy', 'Another change is being saved, try again in a moment');
  // rows read before the lock may be out of date; who is calling is already settled, so Team stays
  for (var t in ROW_CACHE_) if (t !== 'Team') delete ROW_CACHE_[t];
  LOG_LAST_ = 0;
  // flush before letting go, so the next change sees everything written here
  try { return fn(); } finally { LOG_LAST_ = 0; SpreadsheetApp.flush(); lock.releaseLock(); }
}

// Builds and checks a new record without saving it.
function buildRecord_(table, input, actor) {
  var spec = tableSpec_(table).spec, rec = {};
  spec.columns.forEach(function (c) { if (c[0] !== spec.id) rec[c[0]] = checkValue_(table, c, (input || {})[c[0]]); });
  defaults_(table, rec, actor);
  normalise_(table, null, rec);
  checkRules_(table, null, rec);
  checkRefs_(table, rec);
  return rec;
}

// Saves a new row, assigns its ID and logs it. Callers hold the lock.
function appendRow_(table, rec, actor, channel, action) {
  var spec = tableSpec_(table).spec, rows = readRows_(table);
  rec[spec.id] = nextId_(table, rows);
  writeRow_(table, rows.length ? rows[rows.length - 1]._row + 1 : 2, rec);
  props_().setProperty('seq_' + table, String(parseInt(String(rec[spec.id]).replace(spec.prefix, ''), 10)));
  log_(actor, channel, action || 'create', table, rec[spec.id], null, rec);
  return rec;
}

function commitCreate_(actor, table, rec, channel) {
  appendRow_(table, rec, actor, channel);
  afterWrite_(table, null, rec, actor);
  return rec;
}

function apiCreate_(actor, p) { return withLock_(function () { return createLocked_(actor, p); }); }

// Callers hold the lock.
function createLocked_(actor, p) {
  var table = p.table, spec = tableSpec_(table).spec;
  if (spec.system || table === 'Billing periods') fail_('forbidden', table + ' is written by the system only');
  if (!canRead_(actor, table)) fail_('forbidden', 'Your role cannot add to ' + table);
  var rec = buildRecord_(table, p.record, actor);
  var opening = table === 'Services' ? normOpening_(p.opening || (p.record || {}).opening, rec) : null;
  if (table === 'Meetings') return createMeeting_(actor, rec, p._channel);
  if (isAdmin_(actor)) {
    var made = commitCreate_(actor, table, rec, p._channel);
    if (opening) applyOpening_(made, opening);
    return viewOf_(actor, table, made);
  }
  if (table === 'Reminders') {
    if (rec.owner !== actor.member_id) fail_('forbidden', 'You can add reminders for yourself only');
    if (rec.client_id && isSales_(actor) && !ownsClient_(actor, rec.client_id)) fail_('forbidden', 'That client is not yours');
    return viewOf_(actor, table, commitCreate_(actor, table, rec, p._channel));
  }
  if (!isSales_(actor)) fail_('forbidden', 'Your role cannot add to ' + table);
  if (table === 'Clients') {
    rec.salesperson = actor.member_id; rec.approval = 'Awaiting';
    commitCreate_(actor, table, rec, p._channel);
    var cr = makeRequest_(actor, table, 'Create', rec.client_id, rec, 'New client ' + rec.name, p._channel);
    var out = viewOf_(actor, table, rec); out.pending_approval = true; out.cr_id = cr.cr_id;
    return out;
  }
  if (['Services', 'Tasks', 'Payments'].indexOf(table) < 0) fail_('forbidden', 'Your role cannot add to ' + table);
  if (!ownsClient_(actor, clientIdOf_(table, rec))) fail_('forbidden', 'That client is not yours');
  var proposed = rec, summary = summarise_(table, rec);
  if (opening) { proposed = JSON.parse(JSON.stringify(rec)); proposed._opening = opening; summary += openingText_(opening); }
  return requestResult_(makeRequest_(actor, table, 'Create', '', proposed, summary, p._channel));
}

var SERVICE_TEAM_TASK_FIELDS = { delivered_qty: 1, status: 1, link: 1 };

function apiUpdate_(actor, p) {
  var table = p.table, spec = tableSpec_(table).spec;
  if (spec.system) fail_('forbidden', table + ' is written by the system only');
  return withLock_(function () {
    var row = findRow_(table, p.id);
    if (!row) fail_('not_found', table + ' ' + p.id + ' not found');
    var before = clean_(row), after = clean_(row), changes = p.changes || {}, changed = {};
    spec.columns.forEach(function (c) {
      if (c[0] === spec.id || !Object.prototype.hasOwnProperty.call(changes, c[0])) return;
      after[c[0]] = checkValue_(table, c, changes[c[0]]);
      if (String(after[c[0]]) !== String(before[c[0]])) changed[c[0]] = after[c[0]];
    });
    if (!Object.keys(changed).length) return viewOf_(actor, table, after);
    if (table === 'Meetings') {
      if (!meetingVisible_(actor, row)) fail_('not_found', table + ' ' + p.id + ' not found');
      checkMeetingChange_(actor, before, changed);
    } else if (!isAdmin_(actor)) {
      var vis = visibleClientIds_(actor);
      if (!rowVisible_(actor, table, row, vis)) fail_('not_found', table + ' ' + p.id + ' not found');
      if (table === 'Reminders') {
        if (before.owner !== actor.member_id || after.owner !== actor.member_id) fail_('forbidden', 'You can change your own reminders only');
      } else if (isService_(actor)) {
        if (table !== 'Tasks') fail_('forbidden', 'The Service Team can update tasks only');
        Object.keys(changed).forEach(function (k) { if (!SERVICE_TEAM_TASK_FIELDS[k]) fail_('forbidden', 'The Service Team can change delivered count, status and link only'); });
      } else {
        if (['Clients', 'Services', 'Tasks', 'Payments'].indexOf(table) < 0) fail_('forbidden', 'Your role cannot change ' + table);
        if (changed.salesperson || changed.approval) fail_('forbidden', 'Only an Admin can change the salesperson or approval');
        if (!ownsClient_(actor, clientIdOf_(table, after))) fail_('forbidden', 'That client is not yours');
        normalise_(table, before, after); checkRules_(table, before, after); checkRefs_(table, after);
        return requestResult_(makeRequest_(actor, table, 'Update', p.id, changed, summarise_(table, after, changed), p._channel));
      }
    }
    return viewOf_(actor, table, commitUpdate_(actor, table, row._row, before, after, p._channel));
  });
}

function commitUpdate_(actor, table, rowNum, before, after, channel) {
  normalise_(table, before, after);
  checkRules_(table, before, after);
  checkRefs_(table, after);
  writeRow_(table, rowNum, after);
  log_(actor, channel, 'update', table, after[tableSpec_(table).spec.id], before, after);
  afterWrite_(table, before, after, actor);
  return after;
}

// System updates (rules, jobs) skip permission checks but keep the log.
function systemUpdate_(table, id, changes, channel) { return updateAs_(SYSTEM_ACTOR, table, id, changes, channel || 'System'); }

function updateAs_(actor, table, id, changes, channel) {
  var row = findRow_(table, id);
  if (!row) return null;
  var before = clean_(row), after = clean_(row);
  for (var k in changes) after[k] = changes[k];
  if (JSON.stringify(before) === JSON.stringify(after)) return after;
  writeRow_(table, row._row, after);
  log_(actor, channel, 'update', table, id, before, after);
  return after;
}

var ARCHIVE_VALUE = {
  Clients: ['status', 'Ended'], Services: ['status', 'Ended'], Tasks: ['status', 'Archived'],
  Reminders: ['status', 'Archived'], Team: ['active', 'No'], Meetings: ['status', 'Cancelled'], 'Billing periods': ['status', 'Cancelled']
};

function apiArchive_(actor, p) {
  var a = ARCHIVE_VALUE[p.table];
  if (!a) fail_('not_archivable', p.table + ' records cannot be archived; update or delete them instead');
  if (!isAdmin_(actor)) fail_('forbidden', 'Only an Admin can archive');
  return withLock_(function () {
    var row = findRow_(p.table, p.id);
    if (!row) fail_('not_found', p.table + ' ' + p.id + ' not found');
    var before = clean_(row), after = clean_(row); after[a[0]] = a[1];
    return commitUpdate_(actor, p.table, row._row, before, after, p._channel);
  });
}

// What must not exist before a row can be deleted.
var DELETE_BLOCKERS = {
  Clients: [['Services', 'client_id'], ['Tasks', 'client_id']],
  Services: [['Billing periods', 'service_id']],
  'Billing periods': [['Payments', 'billing_id']]
};
var DELETABLE = { Clients: 1, Services: 1, 'Billing periods': 1, Payments: 1, Tasks: 1, Reminders: 1, Costs: 1, 'Cost rates': 1, Meetings: 1 };

// Removes a wrongly entered row for good. The full row is kept in the Change log so it can be restored.
function apiDelete_(actor, p) {
  var table = p.table;
  if (!DELETABLE[table]) fail_('not_deletable', table + ' records cannot be deleted; archive them instead');
  if (!isAdmin_(actor)) fail_('forbidden', 'Only an Admin can delete');
  return withLock_(function () {
    var row = findRow_(table, p.id);
    if (!row) fail_('not_found', table + ' ' + p.id + ' not found');
    (DELETE_BLOCKERS[table] || []).forEach(function (b) {
      var n = readRows_(b[0]).filter(function (x) { return x[b[1]] === p.id; }).length;
      if (n) fail_('in_use', p.id + ' still has ' + n + ' ' + b[0].toLowerCase() + '; delete those first, or archive it instead');
    });
    sheet_(table).deleteRow(row._row);
    delete ROW_CACHE_[table];
    log_(actor, p._channel, 'delete', table, p.id, clean_(row), null);
    afterWrite_(table, clean_(row), null, actor);
    return { deleted: p.id };
  });
}

/* ---------- defaults and rules per table ---------- */

function defaults_(table, rec, actor) {
  var t = today_();
  if (table === 'Clients') {
    if (!rec.status) rec.status = 'Active';
    if (!rec.approval) rec.approval = 'Approved';
    if (!rec.salesperson && isSales_(actor)) rec.salesperson = actor.member_id;
    if (!rec.start_date) rec.start_date = t;
  }
  if (table === 'Services') {
    if (!rec.status) rec.status = 'Active';
    if (!rec.contract_type) rec.contract_type = 'Monthly';
    if (!rec.start_date) rec.start_date = t;
    if (!rec.next_due_date) rec.next_due_date = rec.start_date;
  }
  if (table === 'Tasks') {
    if (!rec.status) rec.status = 'Open';
    if (rec.package_qty === '' || rec.package_qty === null) rec.package_qty = 1;
    if (rec.delivered_qty === '' || rec.delivered_qty === null) rec.delivered_qty = 0;
    if (!rec.start_date) rec.start_date = t;
  }
  if (table === 'Payments') {
    if (!rec.date) rec.date = t;
    if (!rec.method) rec.method = 'Bank';
    if (rec.billing_id && !rec.client_id) rec.client_id = clientIdOf_('Payments', rec);
    if ((rec.amount_inr === '' || rec.amount_inr === null) && rec.billing_id) {
      var b = findRow_('Billing periods', rec.billing_id);
      if (b) rec.amount_inr = Math.max((Number(b.amount_inr) || 0) - (Number(b.received_inr) || 0), 0);
    }
  }
  if (table === 'Costs') {
    if (!rec.billing_cycle) rec.billing_cycle = 'One-time';
    if (!rec.repeat) rec.repeat = rec.billing_cycle === 'One-time' ? 'No' : 'Yes';
    if (!rec.bill_date) rec.bill_date = t;
    if (!rec.category) rec.category = 'Other';
  }
  if (table === 'Reminders') {
    if (!rec.status) rec.status = 'Open';
    if (!rec.owner) rec.owner = actor.member_id === 'SYSTEM' ? '' : actor.member_id;
  }
  if (table === 'Meetings') {
    if (!rec.status) rec.status = 'Scheduled';
    if (!rec.mode) rec.mode = 'In person';
    if (!rec.duration_min) rec.duration_min = MEETING_MINUTES_DEFAULT;
    if (!rec.salesperson && seesMoney_(actor) && actor.member_id !== 'SYSTEM') rec.salesperson = actor.member_id;
  }
  if (table === 'Team') { if (!rec.active) rec.active = 'Yes'; if (!rec.kind) rec.kind = 'Person'; if (!rec.role) rec.role = ROLES.SERVICE; }
}

// Derived values kept in step on every write.
function normalise_(table, before, rec) {
  if (table === 'Tasks') {
    var pk = Number(rec.package_qty) || 0, dv = Number(rec.delivered_qty) || 0;
    if (rec.status !== 'Archived') {
      if (pk > 0 && dv >= pk) rec.status = 'Done';
      else if (rec.status === 'Done' && before && before.status === 'Done' && dv < pk) rec.status = 'Open';
      else if (rec.status === 'Done' && (!before || before.status !== 'Done')) rec.delivered_qty = pk;
    }
  }
  if (table === 'Payments' && rec.billing_id) rec.client_id = clientIdOf_('Payments', { billing_id: rec.billing_id });
}

function checkRules_(table, before, rec) {
  if (table === 'Meetings') checkMeeting_(before, rec);
  if (table === 'Clients' && !rec.name) fail_('bad_value', 'A client needs a name');
  if (table === 'Services') {
    if (!rec.client_id) fail_('bad_value', 'A service needs a client_id');
    if (!rec.service) fail_('bad_value', 'Pick the service');
    if (!(Number(rec.amount_inr) > 0)) fail_('bad_value', 'amount_inr must be more than 0');
    if (rec.end_date && rec.end_date < rec.start_date) fail_('bad_value', 'end_date is before start_date');
  }
  if (table === 'Tasks') {
    if (!rec.client_id) fail_('bad_value', 'A task needs a client_id');
    if (!rec.title) rec.title = (rec.type || 'Work') + (rec.start_date ? ' ' + rec.start_date.slice(0, 7) : '');
    if (Number(rec.delivered_qty) < 0) fail_('bad_value', 'delivered_qty cannot be negative');
    if (Number(rec.delivered_qty) > Number(rec.package_qty)) fail_('bad_value', 'Delivered (' + rec.delivered_qty + ') cannot be more than the package (' + rec.package_qty + ')');
    if (rec.end_date && rec.start_date && rec.end_date < rec.start_date) fail_('bad_value', 'end_date is before start_date');
  }
  if (table === 'Payments') {
    if (!rec.billing_id) fail_('bad_value', 'A payment needs a billing_id');
    if (!(Number(rec.amount_inr) > 0)) fail_('bad_value', 'amount_inr must be more than 0');
    var b = findRow_('Billing periods', rec.billing_id);
    if (b && closed_(b)) fail_('bad_value', rec.billing_id + ' is ' + b.status.toLowerCase());
  }
  if (table === 'Costs' && !(Number(rec.amount_inr) > 0)) fail_('bad_value', 'amount_inr must be more than 0');
  if (table === 'Costs' && !rec.particular) fail_('bad_value', 'Say what the cost is (particular)');
  if (table === 'Reminders' && !rec.text) fail_('bad_value', 'A reminder needs text');
}

function afterWrite_(table, before, after, actor) {
  if (table === 'Payments') {
    var ids = {}; if (before) ids[before.billing_id] = 1; if (after) ids[after.billing_id] = 1;
    Object.keys(ids).forEach(function (id) { if (id) refreshBilling_(id); });
  }
  if (table === 'Services' && after) generateBilling_(today_(), after.service_id);
  if (table === 'Meetings' && after) pingMeeting_(before, after, actor);
  if (table === 'Clients' && !after) reopenMeetings_(before.client_id);
  if (table === 'Tasks' && after) pingAssignee_(before, after, actor);
}

function pingAssignee_(before, after, actor) {
  var changedAssignee = !before || before.assigned_to !== after.assigned_to;
  var changedDue = before && before.end_date !== after.end_date;
  if (!after.assigned_to || (!changedAssignee && !changedDue) || after.assigned_to === actor.member_id) return;
  try {
    var m = memberById_(after.assigned_to);
    if (m && m.telegram_id && m.active === 'Yes') {
      var c = clientById_(after.client_id);
      tgSend_(m.telegram_id, (changedAssignee ? 'New for you: ' : 'Deadline changed: ') + after.title +
        (c ? ' (' + c.name + ')' : '') + ', ' + after.package_qty + ' ' + (after.type || '') + (after.end_date ? ', by ' + after.end_date : '') + ' [' + after.task_id + ']');
    }
  } catch (e) { console.warn('assignment ping failed: ' + e); }
}

/* ---------- change requests (Salesperson changes wait for an Admin) ---------- */

function summarise_(table, rec, changed) {
  var c = clientById_(clientIdOf_(table, rec)), who = c ? c.name : '';
  if (changed) return 'Change ' + table.toLowerCase() + ' ' + (rec[tableSpec_(table).spec.id] || '') + (who ? ' (' + who + ')' : '') + ': ' +
    Object.keys(changed).map(function (k) { return k + ' to ' + changed[k]; }).join(', ');
  if (table === 'Services') return 'New service for ' + who + ': ' + rec.service + (rec.campaign ? ' (' + rec.campaign + ')' : '') + ', ' + inr_(rec.amount_inr) + ' ' + String(rec.contract_type).toLowerCase();
  if (table === 'Payments') return 'Payment from ' + who + ': ' + inr_(rec.amount_inr) + ' on ' + rec.date + ' for ' + rec.billing_id;
  if (table === 'Tasks') return 'New task for ' + who + ': ' + rec.title + ', ' + rec.package_qty + ' ' + (rec.type || '');
  return 'New ' + table.toLowerCase() + (who ? ' for ' + who : '');
}

function makeRequest_(actor, table, action, recordId, proposed, summary, channel) {
  var cr = { requested_by: actor.member_id, requested_at: nowIso_(), table: table, record_id: recordId || '', action: action,
    proposed: JSON.stringify(proposed), summary: summary, status: 'Pending', decided_by: '', decided_at: '', reason: '' };
  appendRow_('Change requests', cr, actor, channel, 'request');
  notifyAdmins_('Approval needed from ' + actor.name + ': ' + summary + ' [' + cr.cr_id + ']',
    [[{ text: 'Approve', callback_data: 'apr:' + cr.cr_id }, { text: 'Reject', callback_data: 'rej:' + cr.cr_id }]]);
  return cr;
}

function requestResult_(cr) {
  return { pending_approval: true, cr_id: cr.cr_id, summary: cr.summary, message: 'Sent to an Admin for approval' };
}

function notifyAdmins_(text, buttons) {
  try {
    readRows_('Team').forEach(function (m) {
      if (m.active === 'Yes' && m.telegram_id && normRole_(m.role) === ROLES.ADMIN) tgSend_(m.telegram_id, text, buttons);
    });
  } catch (e) { console.warn('admin notify failed: ' + e); }
}

function apiApprovals_(actor, p) {
  if (!seesMoney_(actor)) fail_('forbidden', 'Your role has no approvals');
  var team = {}; readRows_('Team').forEach(function (m) { team[m.member_id] = m.name; });
  var rows = readRows_('Change requests').filter(function (r) {
    if (!isAdmin_(actor) && r.requested_by !== actor.member_id) return false;
    return p.status ? r.status === p.status : true;
  }).reverse().slice(0, Number(p.limit) || 100);
  return rows.map(function (r) {
    var o = clean_(r); o.proposed = JSON.parse(r.proposed || '{}'); o.requested_by_name = team[r.requested_by] || r.requested_by;
    if (r.action === 'Update' && r.status === 'Pending') { var cur = findRow_(r.table, r.record_id); o.current = cur ? clean_(cur) : null; }
    return o;
  });
}

function apiDecide_(actor, p) {
  if (!isAdmin_(actor)) fail_('forbidden', 'Only an Admin can approve or reject');
  return withLock_(function () {
    var cr = findRow_('Change requests', p.cr_id);
    if (!cr) fail_('not_found', 'No change request ' + p.cr_id);
    if (cr.status !== 'Pending') fail_('already_decided', p.cr_id + ' was already ' + cr.status.toLowerCase());
    var proposed = JSON.parse(cr.proposed || '{}'), result = null, approve = p.approve === true || p.approve === 'true' || p.decision === 'Approve';
    if (approve) {
      if (cr.action === 'Create' && cr.table === 'Clients') {
        result = systemUpdate_('Clients', cr.record_id, { approval: 'Approved' }, p._channel);
        readRows_('Services').forEach(function (s) { if (s.client_id === cr.record_id) generateBilling_(today_(), s.service_id); });
        log_(actor, p._channel, 'approve', 'Clients', cr.record_id, null, null);
      } else if (proposed._op) {
        result = applyContractRequest_(actor, cr, proposed, p._channel);
      } else if (cr.action === 'Create') {
        var requester = actorFromMember_(memberById_(cr.requested_by));
        var rec = buildRecord_(cr.table, proposed, requester);
        result = commitCreate_(actor, cr.table, rec, p._channel);
        if (cr.table === 'Services' && proposed._opening) applyOpening_(result, proposed._opening);
      } else {
        var row = findRow_(cr.table, cr.record_id);
        if (!row) fail_('not_found', cr.table + ' ' + cr.record_id + ' no longer exists');
        var before = clean_(row), after = clean_(row);
        for (var k in proposed) after[k] = proposed[k];
        result = commitUpdate_(actor, cr.table, row._row, before, after, p._channel);
      }
    } else if (cr.action === 'Create' && cr.table === 'Clients') {
      systemUpdate_('Clients', cr.record_id, { approval: 'Rejected' }, p._channel);
      reopenMeetings_(cr.record_id, p._channel);
    }
    var done = systemUpdate_('Change requests', cr.cr_id, { status: approve ? 'Approved' : 'Rejected', decided_by: actor.member_id,
      decided_at: nowIso_(), reason: approve ? '' : String(p.reason || '') }, p._channel);
    try {
      var m = memberById_(cr.requested_by);
      if (m && m.telegram_id) tgSend_(m.telegram_id, (approve ? 'Approved: ' : 'Rejected: ') + cr.summary + (approve ? '' : (p.reason ? '. Reason: ' + p.reason : '')) + ' [' + cr.cr_id + ']');
    } catch (e) { console.warn(e); }
    return { cr: clean_(done), record: result ? clean_(result) : null };
  });
}
