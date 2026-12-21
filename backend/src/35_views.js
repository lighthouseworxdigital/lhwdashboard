/* ---------- screen data: one call per screen, already cut to the caller's role ---------- */

function curMonth_() { return today_().slice(0, 7); }
function yearMonths_(y) { var out = []; for (var i = 1; i <= 12; i++) out.push(y + '-' + ('0' + i).slice(-2)); return out; }
function sum_(arr, f) { return arr.reduce(function (s, x) { return s + (Number(typeof f === 'function' ? f(x) : x[f]) || 0); }, 0); }
function needMoney_(actor) { if (!seesMoney_(actor)) fail_('forbidden', 'Your role cannot see fees'); }
function needAdmin_(actor) { if (!isAdmin_(actor)) fail_('forbidden', 'Only an Admin can see this'); }

// Everything a screen needs, limited to the clients the caller may see.
// "live" clients (approved) count in totals; a salesperson's new client waits outside them until approved.
function data_(actor) {
  var vis = visibleClientIds_(actor), live = {}, team = {};
  Object.keys(vis).forEach(function (id) { if (vis[id].approval !== 'Awaiting' && vis[id].approval !== 'Rejected') live[id] = vis[id]; });
  readRows_('Team').forEach(function (m) { team[m.member_id] = m.name; });
  var D = { t: today_(), vis: vis, live: live, team: team, tasks: readRows_('Tasks').filter(function (x) { return !x.client_id || vis[x.client_id]; }) };
  if (seesMoney_(actor)) {
    D.services = readRows_('Services').filter(function (x) { return vis[x.client_id]; });
    D.billing = readRows_('Billing periods').filter(function (x) { return vis[x.client_id]; });
    D.payments = readRows_('Payments').filter(function (x) { return vis[x.client_id]; });
  }
  if (isAdmin_(actor)) { D.costs = readRows_('Costs'); D.rates = readRows_('Cost rates'); }
  return D;
}

function billingView_(D, b) {
  var c = D.vis[b.client_id] || {}, ix = billingIndex_(D), s = ix.services[b.service_id] || {};
  return { billing_id: b.billing_id, client_id: b.client_id, client_name: c.name || b.client_id, phone: c.phone || '', salesperson: D.team[c.salesperson] || '',
    service_id: b.service_id, service: s.service || '', campaign: s.campaign || '', contract_type: s.contract_type || '',
    period_start: b.period_start, period_end: b.period_end, due_date: b.due_date, amount_inr: Number(b.amount_inr) || 0,
    received_inr: Number(b.received_inr) || 0, balance_inr: closed_(b) ? 0 : balance_(b), status: billingStatus_(b, D.t),
    stage: billingStage_(b, D.t), invoice_no: b.invoice_no || '', invoice_date: b.invoice_date || '',
    declined_on: b.declined_on || '', decline_reason: b.decline_reason || '', delivery_by: deadlineOf_(D, b.billing_id),
    can_decline: !closed_(b) && !(ix.paidTo[b.service_id] >= b.period_start),
    last_service: !!s.service_id && lastService_(D.services, s) };
}

// Lookups shared by every period on a screen: services by ID, and the latest period with money received.
function billingIndex_(D) {
  if (D.index) return D.index;
  D.index = { services: {}, paidTo: {} };
  (D.services || []).forEach(function (s) { D.index.services[s.service_id] = s; });
  D.billing.forEach(function (b) {
    if (!closed_(b) && Number(b.received_inr) > 0 && !(D.index.paidTo[b.service_id] >= b.period_start)) D.index.paidTo[b.service_id] = b.period_start;
  });
  return D.index;
}

// Delivery deadline of the task a billing period created.
function deadlineOf_(D, billingId) {
  if (!D.deadlines) { D.deadlines = {}; D.tasks.forEach(function (x) { if (x.billing_id && x.status !== 'Archived') D.deadlines[x.billing_id] = x.end_date || ''; }); }
  return D.deadlines[billingId] || '';
}

function taskView_(D, x) {
  var pk = Number(x.package_qty) || 0, dv = Number(x.delivered_qty) || 0, c = D.vis[x.client_id] || {};
  return { task_id: x.task_id, client_id: x.client_id, client_name: c.name || '', service_id: x.service_id, type: x.type, title: x.title,
    package_qty: pk, delivered_qty: dv, pending_qty: Math.max(pk - dv, 0), start_date: x.start_date, end_date: x.end_date,
    assigned_to: x.assigned_to, assigned_name: D.team[x.assigned_to] || '', status: x.status, link: x.link,
    overdue: x.status === 'Open' && !!x.end_date && x.end_date < D.t && pk > dv };
}

function collectedIn_(D, prefix) { return sum_(D.payments.filter(function (p) { return D.live[p.client_id] && String(p.date).indexOf(prefix) === 0; }), 'amount_inr'); }
// Delivery costs: delivered units x the cost rate for that service, counted in the month the task's period starts.
function deliveryTasks_(D, m, clientId) {
  return D.tasks.filter(function (x) { return x.client_id && D.live[x.client_id] && (!clientId || x.client_id === clientId) && x.status !== 'Archived' &&
    (!m || String(x.start_date).slice(0, m.length) === m) && (Number(x.delivered_qty) || 0) > 0; });
}
function deliveryIn_(D, m, clientId) { return sum_(deliveryTasks_(D, m, clientId), function (x) { return taskCost_(x, D.rates); }); }
function deliveryLine_(D, x) {
  var r = rateFor_(D.rates, x.type, x.start_date || D.t), c = D.vis[x.client_id] || {}, s = (D.services || []).filter(function (v) { return v.service_id === x.service_id; })[0] || {};
  return { task_id: x.task_id, client_id: x.client_id, client_name: c.name || '', service: x.type, campaign: s.campaign || '', title: x.title,
    month: String(x.start_date).slice(0, 7), units: Number(x.delivered_qty) || 0, unit: r ? r.unit : (s.unit || ''), rate: r ? Number(r.cost_inr) || 0 : null,
    amount: taskCost_(x, D.rates), paid_to: r ? (D.team[r.paid_to] || r.paid_to || '') : '' };
}
function otherCostsIn_(D, m) { return sum_(D.costs, function (c) { return costInMonth_(c, m); }); }
function costsIn_(D, m) { return otherCostsIn_(D, m) + deliveryIn_(D, m); }
function openBilling_(D) { return D.billing.filter(function (b) { return D.live[b.client_id] && !closed_(b) && balance_(b) > 0; }); }

/* ---------- Home ---------- */

function apiDashboard_(actor, p) {
  var D = data_(actor), t = D.t, m = curMonth_(), y = String(p.year || t.slice(0, 4)), ly = String(Number(y) - 1);
  var tasks = D.tasks.filter(function (x) { return x.status === 'Open' && (!x.client_id || D.live[x.client_id]); }).map(function (x) { return taskView_(D, x); });
  var week = addDays_(t, 7);
  var taskBlock = {
    open: tasks.length, overdue: tasks.filter(function (x) { return x.overdue; }),
    due_this_week: tasks.filter(function (x) { return !x.overdue && x.end_date && x.end_date <= week; }),
    pending_units: sum_(tasks, 'pending_qty')
  };
  if (!seesMoney_(actor)) return { role: actor.role, today: t, tasks: taskBlock };

  var through = y === t.slice(0, 4) ? m.slice(5) : '12';
  var monthsY = yearMonths_(y).map(function (mm) { return { month: mm, collected: collectedIn_(D, mm) }; });
  var monthsLY = yearMonths_(ly).map(function (mm) { return { month: mm, collected: collectedIn_(D, mm) }; });
  var ytd = sum_(monthsY.filter(function (x) { return x.month.slice(5) <= through; }), 'collected');
  var lytd = sum_(monthsLY.filter(function (x) { return x.month.slice(5) <= through; }), 'collected');

  var mv = {}; D.services.forEach(function (s) { if (s.status === 'Active' && D.live[s.client_id]) mv[s.client_id] = (mv[s.client_id] || 0) + serviceMonthly_(s); });
  var clientRows = Object.keys(D.live).filter(function (id) { return D.live[id].status === 'Active'; }).map(function (id) {
    var c = D.live[id];
    return { client_id: id, name: c.name, salesperson: c.salesperson, salesperson_name: D.team[c.salesperson] || '', monthly_value: mv[id] || 0,
      anchor: isAnchor_(mv[id]), collected_ytd: sum_(D.payments.filter(function (p) { return p.client_id === id && String(p.date).slice(0, 4) === y; }), 'amount_inr'),
      collected_month: sum_(D.payments.filter(function (p) { return p.client_id === id && String(p.date).slice(0, 7) === m; }), 'amount_inr') };
  }).sort(function (a, b) { return b.monthly_value - a.monthly_value; });
  var group = function (anchor) {
    var g = clientRows.filter(function (c) { return c.anchor === anchor; });
    return { count: g.length, monthly_value: sum_(g, 'monthly_value'), collected_ytd: sum_(g, 'collected_ytd'), collected_month: sum_(g, 'collected_month') };
  };

  var open = openBilling_(D).map(function (b) { return billingView_(D, b); });
  var renewals = open.filter(function (b) { return b.due_date >= t && b.due_date <= week; });
  D.services.forEach(function (s) {
    if (s.status === 'Active' && s.end_date && s.end_date >= t && s.end_date <= week && D.live[s.client_id])
      renewals.push({ client_id: s.client_id, client_name: D.live[s.client_id].name, service: s.service, campaign: s.campaign, contract_ends: s.end_date, service_id: s.service_id });
  });
  var pendingCr = readRows_('Change requests').filter(function (r) { return r.status === 'Pending' && (isAdmin_(actor) || r.requested_by === actor.member_id); }).length;

  var out = {
    role: actor.role, today: t, year: y, month: m,
    year_tracker: { collected: ytd, previous_year_same_period: lytd, previous_year_total: sum_(monthsLY, 'collected'), months: monthsY, previous_months: monthsLY },
    month_tracker: { collected: collectedIn_(D, m), previous_month: collectedIn_(D, monthAdd_(m, -1)), month: m, previous: monthAdd_(m, -1) },
    anchors: clientRows.filter(function (c) { return c.anchor; }),
    split: { anchor: group(true), regular: group(false), threshold: ANCHOR_MONTHLY_INR },
    attention: { overdue_fees: open.filter(function (b) { return b.stage === 'Overdue' || b.stage === 'Past overdue'; }), renewals: renewals,
      overdue_tasks: taskBlock.overdue, approvals_pending: pendingCr },
    tasks: taskBlock
  };
  if (isAdmin_(actor)) {
    var by = {};
    clientRows.forEach(function (c) {
      var k = c.salesperson || '-', r = by[k] = by[k] || { member_id: c.salesperson, name: c.salesperson_name || 'Not set', clients: 0, monthly_value: 0, collected_ytd: 0, balance_due: 0 };
      r.clients++; r.monthly_value += c.monthly_value; r.collected_ytd += c.collected_ytd;
    });
    open.forEach(function (b) { var c = D.live[b.client_id]; var k = c.salesperson || '-'; if (by[k]) by[k].balance_due += b.balance_inr; });
    out.by_salesperson = Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.collected_ytd - a.collected_ytd; });
    var costYtd = sum_(yearMonths_(y).filter(function (mm) { return mm.slice(5) <= through; }), function (mm) { return costsIn_(D, mm); });
    out.profit = { month_costs: costsIn_(D, m), month_profit: out.month_tracker.collected - costsIn_(D, m), year_costs: costYtd, year_profit: ytd - costYtd };
  }
  return out;
}

/* ---------- Fees ---------- */

function apiFees_(actor, p) {
  needMoney_(actor);
  var D = data_(actor), m = p.month || curMonth_();
  if (!/^\d{4}-\d{2}$/.test(m)) fail_('bad_value', 'month must look like 2026-12');
  var rows = [], tot = { billed: 0, collected: collectedIn_(D, m), pending: 0, overdue: 0, past_overdue: 0, collected_year: collectedIn_(D, m.slice(0, 4)) };
  D.billing.forEach(function (b) {
    if (!D.live[b.client_id] || closed_(b)) return;
    var dm = b.due_date.slice(0, 7), v;
    if (dm === m) {
      v = billingView_(D, b); v.group = 'This month'; tot.billed += v.amount_inr;
      if (v.balance_inr) { if (v.stage === 'Overdue' || v.stage === 'Past overdue') tot.overdue += v.balance_inr; else tot.pending += v.balance_inr; }
      rows.push(v);
    } else if (dm < m && balance_(b) > 0) {
      v = billingView_(D, b); v.group = 'Carried forward'; tot.past_overdue += v.balance_inr; rows.push(v);
    }
  });
  var order = { 'Past overdue': 0, Overdue: 1, 'Partly paid': 2, Pending: 3, Upcoming: 4, Received: 5 };
  rows.sort(function (a, b) { return (order[a.status] - order[b.status]) || a.due_date.localeCompare(b.due_date); });
  var pays = D.payments.filter(function (x) { return D.live[x.client_id] && String(x.date).slice(0, 7) === m; })
    .map(function (x) { var o = clean_(x); o.client_name = (D.vis[x.client_id] || {}).name || ''; return o; });
  return { month: m, totals: tot, rows: rows, payments: pays, grace_days: graceDays_() };
}

function apiRecordPayment_(actor, p) {
  needMoney_(actor);
  return apiCreate_(actor, { table: 'Payments', _channel: p._channel, record: { billing_id: p.billing_id, amount_inr: p.amount_inr, date: p.date, method: p.method, note: p.note } });
}

/* ---------- Costs and calendar (money totals) ---------- */

function apiCosts_(actor, p) {
  needAdmin_(actor);
  var D = data_(actor), m = p.month || curMonth_(), y = m.slice(0, 4), through = y === curMonth_().slice(0, 4) ? curMonth_() : y + '-12';
  var ytdMonths = yearMonths_(y).filter(function (mm) { return mm <= through; });
  var rows = D.costs.map(function (c) {
    var o = clean_(c); o.this_month = costInMonth_(c, m); o.client_name = c.client_id ? ((D.vis[c.client_id] || {}).name || '') : '';
    o.monthly_share = c.billing_cycle === 'Yearly' ? Math.round((Number(c.amount_inr) || 0) / 12) : null; return o;
  }).sort(function (a, b) { return b.this_month - a.this_month || String(b.bill_date).localeCompare(String(a.bill_date)); });
  var byCat = {};
  rows.forEach(function (r) { if (r.this_month) byCat[r.category] = (byCat[r.category] || 0) + r.this_month; });
  // Delivery costs from cost rates, one line per client and service for the month
  var lines = deliveryTasks_(D, m).map(function (x) { return deliveryLine_(D, x); }), grp = {};
  lines.forEach(function (l) {
    var k = l.client_id + '|' + l.service + '|' + l.rate, g = grp[k] = grp[k] || { client_id: l.client_id, client_name: l.client_name, service: l.service, unit: l.unit, rate: l.rate, units: 0, amount: 0, paid_to: l.paid_to };
    g.units += l.units; g.amount += l.amount;
  });
  var delivery = Object.keys(grp).map(function (k) { return grp[k]; }).sort(function (a, b) { return b.amount - a.amount || a.client_name.localeCompare(b.client_name); });
  var delM = sum_(delivery, 'amount');
  if (delM) byCat['Delivery'] = (byCat['Delivery'] || 0) + delM;
  var missing = {}; delivery.forEach(function (g) { if (g.rate === null) missing[g.service] = 1; });
  var collM = collectedIn_(D, m), costM = costsIn_(D, m);
  var collY = sum_(ytdMonths, function (mm) { return collectedIn_(D, mm); }), costY = sum_(ytdMonths, function (mm) { return costsIn_(D, mm); });
  return { month: m, year: y, through: through,
    totals: { month_costs: costM, year_costs: costY, month_collected: collM, year_collected: collY, month_profit: collM - costM, year_profit: collY - costY,
      month_delivery: delM, year_delivery: sum_(ytdMonths, function (mm) { return deliveryIn_(D, mm); }) },
    delivery: delivery, missing_rates: Object.keys(missing),
    by_category: Object.keys(byCat).map(function (k) { return { category: k, amount: byCat[k] }; }).sort(function (a, b) { return b.amount - a.amount; }),
    rows: rows, rates: D.rates.map(clean_) };
}

function apiCalendar_(actor, p) {
  needMoney_(actor);
  var D = data_(actor), y = String(p.year || today_().slice(0, 4));
  var months = yearMonths_(y).map(function (mm) {
    var o = { month: mm, collected: collectedIn_(D, mm),
      billed: sum_(D.billing.filter(function (b) { return D.live[b.client_id] && !closed_(b) && b.due_date.slice(0, 7) === mm; }), 'amount_inr') };
    if (isAdmin_(actor)) { o.delivery = deliveryIn_(D, mm); o.costs = otherCostsIn_(D, mm) + o.delivery; o.profit = o.collected - o.costs; }
    return o;
  });
  var tot = { collected: sum_(months, 'collected'), billed: sum_(months, 'billed') };
  if (isAdmin_(actor)) { tot.costs = sum_(months, 'costs'); tot.profit = tot.collected - tot.costs; }
  return { year: y, current_month: curMonth_(), months: months, totals: tot };
}

/* ---------- Clients ---------- */

var STAGE_RANK = { 'Past overdue': 4, Overdue: 3, Pending: 2, Upcoming: 1 };

function apiClients_(actor, p) {
  var D = data_(actor);
  var rows = Object.keys(D.vis).map(function (id) {
    var c = D.vis[id];
    if (!seesMoney_(actor)) return { client_id: id, name: c.name, status: c.status, city: c.city };
    var svcs = D.services.filter(function (s) { return s.client_id === id; });
    var mv = sum_(svcs.filter(function (s) { return s.status === 'Active'; }), serviceMonthly_);
    var open = D.billing.filter(function (b) { return b.client_id === id && !closed_(b) && balance_(b) > 0; });
    var worst = '', due = 0;
    open.forEach(function (b) { var st = billingStage_(b, D.t); due += balance_(b); if ((STAGE_RANK[st] || 0) > (STAGE_RANK[worst] || 0)) worst = st; });
    var next = svcs.filter(function (s) { return s.status === 'Active' && !(s.end_date && s.next_due_date > s.end_date); }).map(function (s) { return s.next_due_date; }).sort()[0] || '';
    var o = clean_(c);
    o.salesperson_name = D.team[c.salesperson] || ''; o.monthly_value = mv; o.anchor = isAnchor_(mv);
    o.services = svcs.filter(function (s) { return s.status === 'Active'; }).map(function (s) { return s.service + (s.campaign ? ' (' + s.campaign + ')' : ''); });
    o.balance_due = due; o.payment_state = worst || (svcs.length ? 'Paid up' : 'No services'); o.next_due_date = next;
    o.open_tasks = D.tasks.filter(function (x) { return x.client_id === id && x.status === 'Open'; }).length;
    return o;
  }).sort(function (a, b) { return (b.monthly_value || 0) - (a.monthly_value || 0) || String(a.name).localeCompare(String(b.name)); });
  return { count: rows.length, rows: rows };
}

function apiClient_(actor, p) {
  var D = data_(actor), c = D.vis[p.client_id];
  if (!c) fail_('not_found', 'Client ' + p.client_id + ' not found');
  var out = { client: viewOf_(actor, 'Clients', c),
    tasks: D.tasks.filter(function (x) { return x.client_id === c.client_id && x.status !== 'Archived'; }).map(function (x) { return taskView_(D, x); })
      .sort(function (a, b) { return String(b.start_date).localeCompare(String(a.start_date)); }),
    reminders: readRows_('Reminders').filter(function (r) { return r.client_id === c.client_id && r.status !== 'Archived' && (isAdmin_(actor) || r.owner === actor.member_id || isSales_(actor)); }).map(clean_) };
  if (!seesMoney_(actor)) return out;
  out.client.salesperson_name = D.team[c.salesperson] || '';
  out.services = D.services.filter(function (s) { return s.client_id === c.client_id; }).map(function (s) { var o = clean_(s); o.monthly_value = serviceMonthly_(s); o.last_service = lastService_(D.services, s); return o; });
  out.monthly_value = sum_(out.services.filter(function (s) { return s.status === 'Active'; }), 'monthly_value');
  out.anchor = isAnchor_(out.monthly_value);
  out.billing = D.billing.filter(function (b) { return b.client_id === c.client_id; }).map(function (b) { return billingView_(D, b); })
    .sort(function (a, b) { return b.due_date.localeCompare(a.due_date); });
  out.payments = D.payments.filter(function (x) { return x.client_id === c.client_id; }).map(clean_).sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
  out.balance_due = sum_(out.billing, 'balance_inr');
  out.requests = readRows_('Change requests').filter(function (r) {
    if (r.status !== 'Pending' || (!isAdmin_(actor) && r.requested_by !== actor.member_id)) return false;
    if (r.record_id === c.client_id) return true;
    try { var pr = JSON.parse(r.proposed || '{}'); if (pr.client_id === c.client_id) return true; } catch (e) {}
    var rec = r.record_id && r.table !== 'Clients' ? findRow_(r.table, r.record_id) : null;
    return !!rec && clientIdOf_(r.table, rec) === c.client_id;
  }).map(function (r) { var o = clean_(r); o.proposed = JSON.parse(r.proposed || '{}'); return o; });
  if (isAdmin_(actor)) {
    var y = D.t.slice(0, 4);
    var dl = D.tasks.filter(function (x) { return x.client_id === c.client_id && x.status !== 'Archived' && (Number(x.delivered_qty) || 0) > 0; }).map(function (x) { return deliveryLine_(D, x); })
      .sort(function (a, b) { return b.month.localeCompare(a.month) || a.service.localeCompare(b.service); });
    var delY = sum_(dl.filter(function (l) { return l.month.slice(0, 4) === y; }), 'amount');
    var direct = sum_(D.costs.filter(function (x) { return x.client_id === c.client_id; }), function (x) { return sum_(yearMonths_(y), function (mm) { return mm <= curMonth_() ? costInMonth_(x, mm) : 0; }); });
    var cost = delY + direct;
    out.delivery_costs = { lines: dl, year: delY, all_time: sum_(dl, 'amount'), direct_year: direct };
    var coll = sum_(out.payments.filter(function (x) { return String(x.date).slice(0, 4) === y; }), 'amount_inr');
    out.margin = { year: y, collected: coll, delivery_cost: cost, delivery_only: delY, direct_costs: direct, margin: coll - cost, margin_pct: coll ? Math.round((coll - cost) / coll * 100) : null };
  }
  return out;
}

/* ---------- Tasks ---------- */

function apiTasks_(actor, p) {
  var D = data_(actor);
  var rows = D.tasks.filter(function (x) { return (p.include_done ? x.status !== 'Archived' : x.status === 'Open') && (!x.client_id || D.vis[x.client_id]); })
    .map(function (x) { return taskView_(D, x); })
    .sort(function (a, b) { return (b.overdue - a.overdue) || String(a.end_date || '9').localeCompare(String(b.end_date || '9')); });
  return { today: D.t, count: rows.length, rows: rows, team: Object.keys(D.team).map(function (k) { return { member_id: k, name: D.team[k] }; }) };
}

// "+1 delivered" and setting the delivered count directly.
function apiDeliver_(actor, p) {
  var x = findRow_('Tasks', p.task_id);
  if (!x) fail_('not_found', 'Task ' + p.task_id + ' not found');
  var n = p.delivered_qty !== undefined && p.delivered_qty !== '' ? Number(p.delivered_qty) : (Number(x.delivered_qty) || 0) + (Number(p.add) || 1);
  return apiUpdate_(actor, { table: 'Tasks', id: p.task_id, changes: { delivered_qty: n }, _channel: p._channel });
}

/* ---------- morning brief data ---------- */

function apiSummary_(actor, p) {
  var D = data_(actor), t = D.t, week = addDays_(t, 7);
  var mine = function (x) { return isAdmin_(actor) || isSales_(actor) || x.assigned_to === actor.member_id || !x.assigned_to; };
  var tasks = D.tasks.filter(function (x) { return x.status === 'Open' && (!x.client_id || D.live[x.client_id]) && mine(x); }).map(function (x) { return taskView_(D, x); });
  var out = {
    today: t, role: actor.role,
    overdue_tasks: tasks.filter(function (x) { return x.overdue; }),
    tasks_due_this_week: tasks.filter(function (x) { return !x.overdue && x.end_date && x.end_date <= week; }),
    reminders: readRows_('Reminders').filter(function (r) {
      return (r.status === 'Open' || r.status === 'Snoozed') && r.due_date && r.due_date <= week && (isAdmin_(actor) || r.owner === actor.member_id);
    }).map(function (r) { var o = clean_(r); o.client_name = (D.vis[r.client_id] || {}).name || ''; return o; })
  };
  if (canRead_(actor, 'Meetings')) out.meetings_today = readRows_('Meetings').filter(function (r) { return r.date === t && r.status === 'Scheduled' && meetingVisible_(actor, r); })
    .sort(function (a, b) { return a.time.localeCompare(b.time); }).map(function (r) { return viewOf_(actor, 'Meetings', r); });
  if (seesMoney_(actor)) {
    var open = openBilling_(D).map(function (b) { return billingView_(D, b); });
    out.renewals = open.filter(function (b) { return b.due_date >= t && b.due_date <= week; });
    out.overdue_fees = open.filter(function (b) { return b.stage === 'Overdue' || b.stage === 'Past overdue'; });
    out.due_today = open.filter(function (b) { return b.due_date === t; });
    out.approvals_pending = readRows_('Change requests').filter(function (r) { return r.status === 'Pending' && (isAdmin_(actor) || r.requested_by === actor.member_id); }).length;
    out.active_clients = Object.keys(D.live).filter(function (id) { return D.live[id].status === 'Active'; }).length;
  }
  return out;
}
