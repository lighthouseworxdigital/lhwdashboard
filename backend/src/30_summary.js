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
