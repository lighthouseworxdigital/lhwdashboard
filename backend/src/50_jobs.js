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
