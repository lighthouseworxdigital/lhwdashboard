/* ---------- briefs and alerts ---------- */

function briefText_(actor) {
  var s = apiSummary_(actor, {}), L = [];
  var tk = function (d) { return '- ' + d.title + (d.client_name ? ' (' + d.client_name + ')' : '') + ': ' + d.pending_qty + ' of ' + d.package_qty + ' pending' + (d.end_date ? ', by ' + d.end_date : '') + ' [' + d.task_id + ']'; };
  var fee = function (b) { return '- ' + b.client_name + ', ' + b.service + (b.campaign ? ' (' + b.campaign + ')' : '') + ': ' + inr_(b.balance_inr) + ' due ' + b.due_date + ' [' + b.billing_id + ']'; };
  L.push('Brief for ' + s.today + (s.active_clients !== undefined ? ', ' + s.active_clients + ' active clients' : ''));
  if (s.overdue_fees) {
    L.push(''); L.push(s.overdue_fees.length ? 'Fees overdue (' + inr_(sum_(s.overdue_fees, 'balance_inr')) + '):' : 'No overdue fees.');
    s.overdue_fees.slice(0, 10).forEach(function (b) { L.push(fee(b)); });
    if (s.renewals.length) { L.push(''); L.push('Due in the next 7 days:'); s.renewals.slice(0, 10).forEach(function (b) { L.push(fee(b)); }); }
    if (s.approvals_pending) { L.push(''); L.push(s.approvals_pending + ' change request' + (s.approvals_pending === 1 ? '' : 's') + (isAdmin_(actor) ? ' waiting for your approval.' : ' waiting for an Admin.')); }
  }
  if (s.meetings_today && (s.meetings_today.length || isTele_(actor))) {
    L.push(''); L.push(s.meetings_today.length ? 'Meetings today:' : 'No meetings today.');
    s.meetings_today.forEach(function (r) { L.push('- ' + r.time + ' ' + r.name + (r.place ? ', ' + r.place : '') + ' [' + r.meeting_id + ']'); });
  }
  if (!isTele_(actor)) { L.push(''); L.push(s.overdue_tasks.length ? 'Delivery overdue (' + s.overdue_tasks.length + '):' : 'No delivery overdue.'); }
  s.overdue_tasks.slice(0, 10).forEach(function (d) { L.push(tk(d)); });
  if (s.tasks_due_this_week.length) { L.push(''); L.push('Due this week:'); s.tasks_due_this_week.slice(0, 10).forEach(function (d) { L.push(tk(d)); }); }
  if (s.reminders.length) { L.push(''); L.push('Reminders:'); s.reminders.forEach(function (r) { L.push('- ' + r.text + ', ' + r.due_date + ' [' + r.reminder_id + ']'); }); }
  var app = prop_('APP_URL'); if (app) { L.push(''); L.push(app); }
  return L.join('\n');
}

function briefButtons_(actor) {
  var s = apiSummary_(actor, {}), rows = [];
  s.reminders.filter(function (r) { return r.due_date <= s.today; }).slice(0, 3).forEach(function (r) {
    rows.push([{ text: 'Close ' + r.reminder_id, callback_data: 'rdone:' + r.reminder_id }, { text: 'Snooze ' + r.reminder_id, callback_data: 'snz:' + r.reminder_id }]);
  });
  s.overdue_tasks.slice(0, 3).forEach(function (d) {
    rows.push([{ text: 'Done ' + d.task_id, callback_data: 'done:' + d.task_id }, { text: 'Snooze ' + d.task_id, callback_data: 'snz:' + d.task_id }]);
  });
  return rows;
}

// Runs every morning at 9:00 IST: renewals and statuses first, then one brief per person.
function dailyJob() {
  var t = today_(), rules;
  try { rules = withLock_(function () { return runRules_(t); }); } catch (err) { console.error('rules: ' + (err.stack || err)); rules = { turned_overdue: [] }; }
  rules.turned_overdue.forEach(function (b) {
    var c = clientById_(b.client_id);
    notifyMoneyPeople_(c, 'Fee overdue: ' + (c ? c.name : b.client_id) + ', ' + inr_(balance_(b)) + ' due since ' + b.due_date + ' [' + b.billing_id + ']');
  });
  deliveryOverdueAlerts_(t);
  var monday = Utilities.formatDate(new Date(), TZ, 'u') === '1';
  readRows_('Team').filter(function (m) { return m.active === 'Yes' && m.telegram_id && m.kind !== 'Agent'; }).forEach(function (m) {
    try {
      var actor = actorFromMember_(m), s = apiSummary_(actor, {});
      var quiet = !s.overdue_tasks.length && !s.tasks_due_this_week.length && !s.reminders.length && !(s.renewals || []).length && !(s.overdue_fees || []).length && !s.approvals_pending && !(s.meetings_today || []).length;
      if (quiet && !isAdmin_(actor)) return;
      tgSend_(m.telegram_id, briefText_(actor), briefButtons_(actor));
      if (isAdmin_(actor) && monday) weeklySummary_(m.telegram_id, actor, t);
    } catch (err) { console.error('daily job for ' + m.member_id + ': ' + (err.stack || err)); }
  });
}

// The day after a task's end date with units still pending: tell its assignee, the Admins and the salesperson.
function deliveryOverdueAlerts_(t) {
  var y = addDays_(t, -1);
  readRows_('Tasks').forEach(function (x) {
    if (x.status !== 'Open' || x.end_date !== y || (Number(x.delivered_qty) || 0) >= (Number(x.package_qty) || 0)) return;
    var c = clientById_(x.client_id);
    if (c && !clientIsLive_(c)) return;
    var text = 'Delivery overdue: ' + x.title + (c ? ' (' + c.name + ')' : '') + ', ' + ((Number(x.package_qty) || 0) - (Number(x.delivered_qty) || 0)) + ' of ' + x.package_qty + ' pending, was due ' + x.end_date + ' [' + x.task_id + ']';
    var sentTo = {};
    readRows_('Team').forEach(function (m) {
      if (m.active !== 'Yes' || !m.telegram_id || sentTo[m.telegram_id]) return;
      if (normRole_(m.role) === ROLES.ADMIN || m.member_id === x.assigned_to || (c && c.salesperson === m.member_id)) { sentTo[m.telegram_id] = 1; tgSend_(m.telegram_id, text); }
    });
  });
}

function weeklySummary_(chatId, actor, t) {
  var lastWeek = addDays_(t, -7);
  var pays = readRows_('Payments').filter(function (p) { return p.date >= lastWeek && p.date < t; });
  var c = apiCosts_(actor, { month: t.slice(0, 7) });
  var L = ['Weekly summary', '', 'Collected last week: ' + inr_(sum_(pays, 'amount_inr')) + ' from ' + pays.length + ' payment' + (pays.length === 1 ? '' : 's'),
    'This month so far: collected ' + inr_(c.totals.month_collected) + ', costs ' + inr_(c.totals.month_costs) + ', profit ' + inr_(c.totals.month_profit),
    'Year so far: collected ' + inr_(c.totals.year_collected) + ', costs ' + inr_(c.totals.year_costs) + ', profit ' + inr_(c.totals.year_profit)];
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

  // make any missing tab, and put the header row in place
  ensureTabs_();
  // text format on every non-number column so IDs, dates and phones stay as typed
  for (var book in SCHEMA.books) for (var table in SCHEMA.books[book]) {
    var sh = sheet_(table), cols = SCHEMA.books[book][table].columns;
    cols.forEach(function (c, i) { sh.getRange(2, i + 1, sh.getMaxRows() - 1, 1).setNumberFormat(c[1] === 'number' ? '0' : '@'); });
  }

  var team = readRows_('Team');
  var owner = team.filter(function (m) { return normRole_(m.role) === ROLES.ADMIN; })[0];
  if (!owner) {
    owner = { member_id: 'TM-001', name: 'Anurag', role: ROLES.ADMIN, job: 'Founder', kind: 'Person', telegram_id: '', email: Session.getEffectiveUser().getEmail(), active: 'Yes' };
    writeRow_('Team', team.length ? team[team.length - 1]._row + 1 : 2, owner);
  } else if (owner.role === 'Owner') {
    owner.role = ROLES.ADMIN; writeRow_('Team', owner._row, clean_(owner));
  }

  var hasOwnerKey = Object.keys(p.getProperties()).some(function (k) {
    return k.indexOf('key_') === 0 && JSON.parse(p.getProperty(k)).member_id === owner.member_id;
  });
  var key = '';
  if (!hasOwnerKey) {
    key = newKey_();
    p.setProperty('key_' + sha256_(key), JSON.stringify({ member_id: owner.member_id, label: 'Admin (setup)', created: nowIso_(), tail: key.slice(-6) }));
  }
  var code = String(Math.floor(100000 + Math.random() * 900000));
  p.setProperty('OWNER_LINK_CODE', code);

  installTriggers();

  console.log('Setup done.');
  if (key) console.log('YOUR OWNER ACCESS KEY (copy it now, it is shown only once): ' + key);
  else console.log('An Admin key already exists. To make a new one, run makeOwnerKey().');
  console.log('To link Telegram later, send this to your bot: /link ' + code);
}

// Tabs the schema needs that the sheets do not have yet (v1 to v2), with their header row.
// Old column names that v2 renamed; their data moves to the new name.
var RENAMED_COLUMNS = { contact_phone: 'phone', service_type: 'service' };

function ensureTabs_() {
  for (var book in SCHEMA.books) {
    var ss = SpreadsheetApp.openById(prop_(book === 'Finance' ? 'FIN_ID' : 'OPS_ID'));
    for (var table in SCHEMA.books[book]) {
      var cols = SCHEMA.books[book][table].columns.map(function (c) { return c[0]; });
      var sh = ss.getSheetByName(table);
      if (!sh) { sh = ss.insertSheet(table); console.log('Added tab ' + table + ' to ' + book); }
      var width = Math.max(sh.getLastColumn(), cols.length, 1);
      // Old dropdown rules from v1 reject v2 values (a phone where status was); the data link checks values.
      if (sh.getMaxRows() > 1) sh.getRange(2, 1, sh.getMaxRows() - 1, width).clearDataValidations();
      var head = sh.getRange(1, 1, 1, width).getDisplayValues()[0];
      while (head.length && !head[head.length - 1]) head.pop();
      if (head.join('|') === cols.join('|')) continue;
      var last = sh.getLastRow();
      if (last > 1 && head.length) {
        if (head[0] !== cols[0]) throw new Error('Tab ' + table + ' has data under different columns; fix it by hand first');
        // Move each value to its column by name, so existing rows keep their meaning.
        var data = sh.getRange(2, 1, last - 1, head.length).getValues();
        var out = data.map(function (row) {
          var o = {}; head.forEach(function (h, i) { o[RENAMED_COLUMNS[h] && cols.indexOf(h) < 0 ? RENAMED_COLUMNS[h] : h] = row[i]; });
          return cols.map(function (c) { return o[c] === undefined ? '' : o[c]; });
        });
        sh.getRange(2, 1, last - 1, width).clearContent();
        sh.getRange(2, 1, out.length, cols.length).setValues(out);
        console.log('Moved ' + out.length + ' row(s) of ' + table + ' to the v2 columns');
      }
      sh.getRange(1, 1, 1, width).clearContent();
      sh.getRange(1, 1, 1, cols.length).setValues([cols]);
      if (sh.setFrozenRows) sh.setFrozenRows(1);
    }
  }
}

// One-off fresh start: clears every record (clients, services, billing, payments, tasks, reminders,
// costs, cost rates, change requests and the unused v1 tabs) and restarts all IDs at 001.
// Keeps Team (so access keys still work) and the Change log (the history of edits).
// Run from the Apps Script editor. It cannot be undone, apart from the nightly backup.
// Refuses while there are clients, unless the Script Property ALLOW_FRESH_START is set to yes (used once).
var KEEP_ON_FRESH_START = { 'Team': 1, 'Change log': 1 };
function freshStart() {
  var n = readRows_('Clients').length;
  if (n && props_().getProperty('ALLOW_FRESH_START') !== 'yes') {
    throw new Error('Stopped: ' + n + ' client(s) would be erased. If you really want that, add the Script Property ALLOW_FRESH_START = yes and run it again.');
  }
  props_().deleteProperty('ALLOW_FRESH_START');
  withLock_(function () {
    var books = { Operations: SpreadsheetApp.openById(prop_('OPS_ID')), Finance: SpreadsheetApp.openById(prop_('FIN_ID')) };
    var clear = function (ss, name) {
      var sh = ss.getSheetByName(name);
      if (sh && sh.getLastRow() > 1) { sh.getRange(2, 1, sh.getLastRow() - 1, Math.max(sh.getLastColumn(), 1)).clearContent(); console.log('Cleared ' + name); }
    };
    for (var book in SCHEMA.books) for (var table in SCHEMA.books[book]) {
      if (KEEP_ON_FRESH_START[table]) continue;
      clear(books[book], table);
      props_().deleteProperty('seq_' + table);
      delete ROW_CACHE_[table];
    }
    ['Projects', 'Deliverables'].forEach(function (t) { clear(books.Operations, t); });
    ['Contracts', 'Invoices', 'Expenses'].forEach(function (t) { clear(books.Finance, t); });
    var all = props_().getProperties();
    Object.keys(all).forEach(function (k) { if (/^opening_|^inv_seq_|^endclient_/.test(k)) props_().deleteProperty(k); });
  });
  console.log('Done. Everything is cleared; the next client you add will be CL-001.');
}

function makeOwnerKey() {
  var owner = readRows_('Team').filter(function (m) { return normRole_(m.role) === ROLES.ADMIN && m.active === 'Yes'; })[0];
  var key = newKey_();
  props_().setProperty('key_' + sha256_(key), JSON.stringify({ member_id: owner.member_id, label: 'Admin (manual)', created: nowIso_(), tail: key.slice(-6) }));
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
  var owner = readRows_('Team').filter(function (m) { return normRole_(m.role) === ROLES.ADMIN; })[0];
  var a = actorFromMember_(owner);
  console.log('Tables readable: ' + allTables_().filter(function (t) { return canRead_(a, t); }).join(', '));
  console.log('Summary: ' + JSON.stringify(apiSummary_(a, {})).slice(0, 500));
  console.log('Dashboard: ' + JSON.stringify(apiDashboard_(a, {}).year_tracker).slice(0, 300));
}
