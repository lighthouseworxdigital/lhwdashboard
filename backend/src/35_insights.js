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
