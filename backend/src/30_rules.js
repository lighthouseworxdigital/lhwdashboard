/* ---------- billing periods: created ahead of each renewal, statuses kept in step ---------- */

var MONTHS_SHORT_ = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
var CONTRACT_MONTHS = { Monthly: 1, Quarterly: 3, 'Six-monthly': 6, Yearly: 12 };
var RENEWAL_NOTICE_DAYS = 7;

function monthsIn_(contractType) { return CONTRACT_MONTHS[contractType] || 1; }
function graceDays_() { var g = Number(props_().getProperty('GRACE_DAYS')); return isNaN(g) || props_().getProperty('GRACE_DAYS') === null ? GRACE_DAYS_DEFAULT : g; }
function balance_(b) { return Math.max((Number(b.amount_inr) || 0) - (Number(b.received_inr) || 0), 0); }

// Where an unpaid balance stands on day t, from its due date alone.
function billingStage_(b, t) {
  if (b.due_date > t) return 'Upcoming';
  if (b.due_date.slice(0, 7) < t.slice(0, 7)) return 'Past overdue';
  if (daysBetween_(b.due_date, t) > graceDays_()) return 'Overdue';
  return 'Pending';
}

function billingStatus_(b, t) {
  if (b.status === 'Cancelled') return 'Cancelled';
  var amt = Number(b.amount_inr) || 0, got = Number(b.received_inr) || 0;
  if (amt > 0 && got >= amt) return 'Received';
  if (got > 0) return 'Partly paid';
  return billingStage_(b, t);
}

// Sums a period's payments and stores received_inr and status.
function refreshBilling_(billingId) {
  var b = findRow_('Billing periods', billingId);
  if (!b) return null;
  var got = readRows_('Payments').filter(function (p) { return p.billing_id === billingId; })
    .reduce(function (s, p) { return s + (Number(p.amount_inr) || 0); }, 0);
  var next = { received_inr: got }; var tmp = clean_(b); tmp.received_inr = got;
  next.status = billingStatus_(tmp, today_());
  return systemUpdate_('Billing periods', billingId, next);
}

function clientIsLive_(c) { return c && (c.status === 'Active' || !c.status) && c.approval !== 'Awaiting' && c.approval !== 'Rejected'; }

// Creates every billing period that is due within the notice window, for one service or all.
// Catches up on past periods too, so a service entered with an old start date gets its history.
function generateBilling_(t, serviceId) {
  var created = [];
  readRows_('Services').forEach(function (s) {
    if (serviceId && s.service_id !== serviceId) return;
    if (s.status !== 'Active' || !s.next_due_date) return;
    var c = clientById_(s.client_id);
    if (!clientIsLive_(c)) return;
    var due = s.next_due_date, n = monthsIn_(s.contract_type), horizon = addDays_(t, RENEWAL_NOTICE_DAYS), guard = 0;
    while (due <= horizon && (!s.end_date || due <= s.end_date) && guard++ < 120) {
      var b = { service_id: s.service_id, client_id: s.client_id, period_start: due, period_end: addDays_(addMonths_(due, n), -1),
        due_date: due, amount_inr: Number(s.amount_inr) || 0, received_inr: 0, status: '', invoice_no: '', invoice_date: '' };
      b.status = billingStatus_(b, t);
      appendRow_('Billing periods', b, SYSTEM_ACTOR, 'System');
      if (due === s.start_date) applyStoredOpening_(s, b);
      // Every billing period gets its task: the units the fee covers (1 when none are given).
      var qty = Number(s.included_units) > 0 ? Number(s.included_units) : 1, past = b.period_end < t;
      appendRow_('Tasks', { client_id: s.client_id, service_id: s.service_id, billing_id: b.billing_id, type: s.service,
        title: s.service + (s.campaign ? ' (' + s.campaign + ')' : '') + ' \u00b7 ' + MONTHS_SHORT_[Number(due.slice(5, 7)) - 1] + ' ' + due.slice(0, 4), package_qty: qty, delivered_qty: past ? qty : 0,
        start_date: b.period_start, end_date: b.period_end, assigned_to: '', status: past ? 'Done' : 'Open', link: '' }, SYSTEM_ACTOR, 'System');
      created.push({ billing: b, client: c, service: s });
      due = addMonths_(due, n);
    }
    if (due !== s.next_due_date) systemUpdate_('Services', s.service_id, { next_due_date: due });
  });
  // past periods caught up on, and one due today when it was just entered, need no notice
  created.forEach(function (x) { if (x.billing.due_date > t) renewalNotice_(x, t); });
  return created;
}

function renewalNotice_(x, t) {
  var left = daysBetween_(t, x.billing.due_date);
  var text = 'Renewal ' + (left === 0 ? 'today' : 'in ' + left + ' day' + (left === 1 ? '' : 's')) + ': ' + x.client.name + ', ' + x.service.service +
    (x.service.campaign ? ' (' + x.service.campaign + ')' : '') + ', ' + inr_(x.billing.amount_inr) + ' ' + x.service.contract_type.toLowerCase() + ', due ' + x.billing.due_date + ' [' + x.billing.billing_id + ']';
  notifyMoneyPeople_(x.client, text);
}

// Sends to every Admin and to the client's salesperson.
function notifyMoneyPeople_(client, text, buttons) {
  try {
    readRows_('Team').forEach(function (m) {
      if (m.active !== 'Yes' || !m.telegram_id) return;
      if (normRole_(m.role) === ROLES.ADMIN || (client && client.salesperson === m.member_id)) tgSend_(m.telegram_id, text, buttons);
    });
  } catch (e) { console.warn('notify failed: ' + e); }
}

// Recomputes every open period's status; returns the ones whose unpaid balance turned Overdue today.
function refreshStatuses_(t) {
  var turned = [], y = addDays_(t, -1);
  readRows_('Billing periods').forEach(function (b) {
    if (b.status === 'Cancelled' || b.status === 'Received') return;
    var s = billingStatus_(b, t);
    if (s !== b.status) systemUpdate_('Billing periods', b.billing_id, { status: s });
    if (balance_(b) > 0 && billingStage_(b, t) === 'Overdue' && billingStage_(b, y) === 'Pending') turned.push(b);
  });
  return turned;
}

function runRules_(t) {
  t = t || today_();
  var created = generateBilling_(t, null);
  var turned = refreshStatuses_(t);
  return { created: created.length, turned_overdue: turned };
}

/* ---------- anchor clients ---------- */

function serviceMonthly_(s) { return Math.round((Number(s.amount_inr) || 0) / monthsIn_(s.contract_type)); }

function monthlyValues_() {
  var out = {};
  readRows_('Services').forEach(function (s) {
    if (s.status !== 'Active') return;
    out[s.client_id] = (out[s.client_id] || 0) + serviceMonthly_(s);
  });
  return out;
}

function isAnchor_(monthly) { return (Number(monthly) || 0) >= ANCHOR_MONTHLY_INR; }

/* ---------- costs ---------- */

// What one cost row adds to month m (YYYY-MM). Yearly bills are spread evenly over 12 months.
function costInMonth_(c, m) {
  var amt = Number(c.amount_inr) || 0, start = (c.bill_date || '').slice(0, 7);
  if (!amt || !start || m < start) return 0;
  var stop = c.end_date ? c.end_date.slice(0, 7) : '';
  if (stop && m > stop) return 0;
  if (c.billing_cycle === 'One-time') return m === start ? amt : 0;
  if (c.billing_cycle === 'Monthly') return (c.repeat === 'Yes' || m === start) ? amt : 0;
  // Yearly
  if (c.repeat !== 'Yes' && m > monthAdd_(start, 11)) return 0;
  return Math.round(amt / 12);
}

function rateFor_(rates, service, date) {
  return rates.filter(function (r) { return r.service === service && (!r.effective_from || r.effective_from <= date); })
    .sort(function (a, b) { return String(b.effective_from).localeCompare(String(a.effective_from)); })[0] || null;
}

// Delivery cost of a task: delivered units x the cost rate in force when it started.
function taskCost_(task, rates) {
  var r = rateFor_(rates, task.type, task.start_date || today_());
  return r ? (Number(task.delivered_qty) || 0) * (Number(r.cost_inr) || 0) : 0;
}

/* ---------- opening fee status, set when a service is added ----------
   The client form asks whether the first period's fee is Collected (date and amount
   received) or Pending (the date it fell due). Collected becomes a Payment on the first
   billing period; Pending sets that period's due date. If the first period does not exist
   yet (start date more than a week ahead, or the client still awaits approval), the entry
   is kept in a script property and applied when the period is created. */
function normOpening_(op, svc) {
  if (!op || !op.status) return null;
  var st = String(op.status).trim().toLowerCase();
  if (st === 'received') st = 'collected';
  if (st !== 'collected' && st !== 'pending') fail_('bad_value', 'Fee status must be Collected or Pending');
  var fee = Number(svc.amount_inr) || 0;
  if (st === 'pending') {
    var dp = op.date_pending ? checkValue_('Billing periods', ['due_date', 'date'], op.date_pending) : svc.start_date;
    return { status: 'Pending', date_pending: dp };
  }
  var amt = op.amount_collected === undefined || op.amount_collected === '' ? fee : checkValue_('Payments', ['amount_inr', 'number'], op.amount_collected);
  if (!(amt > 0)) fail_('bad_value', 'The amount collected must be more than 0');
  if (amt > fee) fail_('bad_value', 'The amount collected (' + amt + ') is more than the fee (' + fee + ')');
  var dc = op.date_collected ? checkValue_('Payments', ['date', 'date'], op.date_collected) : today_();
  if (dc > today_()) fail_('bad_value', 'The date collected cannot be in the future');
  var method = op.method && SCHEMA.lists.payment_method.indexOf(op.method) >= 0 ? op.method : 'Other';
  return { status: 'Collected', date_collected: dc, amount_collected: amt, method: method };
}

function openingText_(op) {
  return op.status === 'Collected' ? ', ' + op.amount_collected + ' collected on ' + op.date_collected : ', pending from ' + op.date_pending;
}

function firstPeriod_(svc) {
  return readRows_('Billing periods').filter(function (b) { return b.service_id === svc.service_id && b.period_start === svc.start_date; })[0] || null;
}

function applyOpening_(svc, op) {
  var b = firstPeriod_(svc);
  if (b) return applyOpeningTo_(b, op);
  props_().setProperty('opening_' + svc.service_id, JSON.stringify(op));
  return null;
}

function applyStoredOpening_(svc, b) {
  var key = 'opening_' + svc.service_id, raw = props_().getProperty(key);
  if (!raw) return;
  props_().deleteProperty(key);
  applyOpeningTo_(b, JSON.parse(raw));
}

function applyOpeningTo_(b, op) {
  if (op.status === 'Collected') {
    var pay = buildRecord_('Payments', { billing_id: b.billing_id, amount_inr: op.amount_collected, date: op.date_collected, method: op.method, note: 'Entered with the service' }, SYSTEM_ACTOR);
    commitCreate_(SYSTEM_ACTOR, 'Payments', pay, 'System');
  } else if (op.date_pending && op.date_pending !== b.due_date) {
    systemUpdate_('Billing periods', b.billing_id, { due_date: op.date_pending });
    refreshBilling_(b.billing_id);
  }
  return findRow_('Billing periods', b.billing_id);
}
