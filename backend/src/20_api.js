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
