/* ---------- contract changes: edit a period, decline it, end a contract, restart it ----------
   Each action first builds a plan (checks everything, writes nothing). An Admin's plan is applied at
   once; a Salesperson's is stored as a change request and planned again when an Admin approves it. */

function closed_(b) { return b.status === 'Cancelled' || b.status === 'Declined'; }

function dateParam_(name, v, fallback) {
  var d = checkValue_('Billing periods', [name, 'date'], v === undefined || v === null || v === '' ? fallback : v);
  if (d && addDays_(d, 0) !== d) fail_('bad_value', name + ' is not a real date: ' + d);
  return d;
}
function yes_(v) { return v === true || v === 'true' || v === 'Yes'; }

// Periods of a service that still count (not cancelled or declined), oldest first.
function livePeriods_(serviceId) {
  return readRows_('Billing periods').filter(function (b) { return b.service_id === serviceId && !closed_(b); })
    .sort(function (a, b) { return a.period_start.localeCompare(b.period_start); });
}
function periodTasks_(billingId) {
  return readRows_('Tasks').filter(function (x) { return x.billing_id === billingId && x.status !== 'Archived'; });
}
function autoTitle_(s, start) {
  return s.service + (s.campaign ? ' (' + s.campaign + ')' : '') + ' \u00b7 ' + MONTHS_SHORT_[Number(start.slice(5, 7)) - 1] + ' ' + start.slice(0, 4);
}
function serviceLabel_(s) {
  var c = clientById_(s.client_id);
  return (c ? c.name + ', ' : '') + s.service + (s.campaign ? ' (' + s.campaign + ')' : '');
}

// True when no other service of this client carries on.
function lastService_(services, s) {
  return !services.some(function (x) { return x.client_id === s.client_id && x.service_id !== s.service_id && x.status !== 'Ended' && !x.end_date; });
}

// Moves a period, and its tasks with it. deliveryBy is optional: a deadline equal to the old end follows the new end.
function movePeriod_(actor, s, b, next, deliveryBy, channel) {
  updateAs_(actor, 'Billing periods', b.billing_id, next, channel);
  periodTasks_(b.billing_id).forEach(function (x) {
    var ch = { start_date: next.period_start };
    if (x.title === autoTitle_(s, b.period_start)) ch.title = autoTitle_(s, next.period_start);
    if (deliveryBy) ch.end_date = deliveryBy;
    else if (!x.end_date || x.end_date === b.period_end || x.end_date < next.period_start) ch.end_date = next.period_end;
    var after = updateAs_(actor, 'Tasks', x.task_id, ch, channel);
    if (after.status === 'Open') pingAssignee_(clean_(x), after, actor);
  });
  refreshBilling_(b.billing_id);
}

function planEditPeriod_(b, p) {
  if (closed_(b)) fail_('bad_value', b.billing_id + ' is ' + b.status.toLowerCase() + ' and cannot be edited');
  var s = findRow_('Services', b.service_id);
  if (!s) fail_('not_found', 'The service of ' + b.billing_id + ' no longer exists');
  var next = { period_start: dateParam_('period_start', p.period_start, b.period_start), period_end: dateParam_('period_end', p.period_end, b.period_end),
    due_date: dateParam_('due_date', p.due_date, b.due_date), amount_inr: p.amount_inr === undefined || p.amount_inr === '' ? Number(b.amount_inr) || 0 : checkValue_('Billing periods', ['amount_inr', 'number'], p.amount_inr) };
  if (next.period_end < next.period_start) fail_('bad_value', 'The period ends before it starts');
  if (!(next.amount_inr > 0)) fail_('bad_value', 'The fee must be more than 0');
  if (next.amount_inr < (Number(b.received_inr) || 0)) fail_('bad_value', inr_(b.received_inr) + ' is already received for this period, so the fee cannot be less than that');
  var deliveryBy = dateParam_('delivery_by', p.delivery_by, '');
  if (deliveryBy && deliveryBy < next.period_start) fail_('bad_value', 'The delivery deadline is before the period starts');

  var live = livePeriods_(s.service_id), later = live.filter(function (x) { return x.period_start > b.period_start; }), shift = yes_(p.shift_following);
  if (!shift && later.length && next.period_start >= later[0].period_start) fail_('bad_value', 'The next period starts on ' + later[0].period_start + '. Tick "Shift the following periods too", or pick an earlier start.');
  var show = {};
  ['period_start', 'period_end', 'due_date', 'amount_inr'].forEach(function (k) { if (String(next[k]) !== String(b[k] === null ? '' : b[k])) show[k] = next[k]; });
  if (deliveryBy && periodTasks_(b.billing_id).some(function (x) { return x.end_date !== deliveryBy; })) show.delivery_by = deliveryBy;
  var params = { period_start: next.period_start, period_end: next.period_end, due_date: next.due_date, amount_inr: next.amount_inr, delivery_by: deliveryBy, shift_following: shift };
  var summary = 'Edit billing period of ' + serviceLabel_(s) + ': ' + Object.keys(show).map(function (k) { return k.replace('_inr', '').replace(/_/g, ' ') + ' to ' + show[k]; }).join(', ') + (shift ? ', and shift the following periods' : '');
  return { params: params, show: show, summary: summary, nothing: !Object.keys(show).length && !shift, apply: function (actor, channel) {
    movePeriod_(actor, s, b, next, deliveryBy, channel);
    var sv = {}, months = monthsIn_(s.contract_type), lastEnd = later.length ? later[later.length - 1].period_end : b.period_end, newLast = later.length ? lastEnd : next.period_end;
    if (shift) {
      var start = addDays_(next.period_end, 1);
      later.forEach(function (x) {
        var end = addDays_(addMonths_(start, months), -1);
        movePeriod_(actor, s, x, { period_start: start, period_end: end, due_date: addDays_(start, daysBetween_(x.period_start, x.due_date)) }, '', channel);
        newLast = end; start = addDays_(end, 1);
      });
      sv.next_due_date = start;
    }
    // a contract set to end with its last period still ends with it after the move
    if (s.status !== 'Ended' && s.end_date && s.end_date === lastEnd && newLast !== lastEnd) { sv.end_date = newLast; sv.next_due_date = addDays_(newLast, 1); }
    if (Object.keys(sv).length) updateAs_(actor, 'Services', s.service_id, sv, channel);
    generateBilling_(today_(), s.service_id);
    return { billing: clean_(findRow_('Billing periods', b.billing_id)), shifted: shift ? later.length : 0 };
  } };
}

// Takes a period out of what is owed. Work already delivered stays on record; the rest of its task is closed.
function closePeriod_(actor, b, on, reason, channel) {
  updateAs_(actor, 'Billing periods', b.billing_id, { status: 'Declined', declined_on: on, decline_reason: reason }, channel);
  periodTasks_(b.billing_id).forEach(function (x) {
    var done = Number(x.delivered_qty) || 0;
    updateAs_(actor, 'Tasks', x.task_id, done > 0 ? { package_qty: done, status: 'Done' } : { status: 'Archived' }, channel);
  });
}

function setEndClient_(s, on) {
  if (on) props_().setProperty('endclient_' + s.client_id, '1'); else props_().deleteProperty('endclient_' + s.client_id);
}

function planDecline_(b, p) {
  if (closed_(b)) fail_('bad_value', b.billing_id + ' is already ' + b.status.toLowerCase());
  var s = findRow_('Services', b.service_id);
  if (!s) fail_('not_found', 'The service of ' + b.billing_id + ' no longer exists');
  if (Number(b.received_inr) > 0) fail_('bad_value', inr_(b.received_inr) + ' is already received for this period, so it cannot be declined. End the contract after it instead.');
  var live = livePeriods_(s.service_id), drop = live.filter(function (x) { return x.period_start >= b.period_start; });
  var paid = drop.filter(function (x) { return Number(x.received_inr) > 0; })[0];
  if (paid) fail_('bad_value', 'The client has paid for a later period (from ' + paid.period_start + '), so the contract cannot end here');
  var on = dateParam_('date', p.date, today_()), reason = String(p.reason || '').trim();
  if (on > today_()) fail_('bad_value', 'The date they declined cannot be in the future');
  var before = live.filter(function (x) { return x.period_start < b.period_start; }).pop();
  var end = before ? before.period_end : addDays_(b.period_start, -1);
  if (end < s.start_date) end = s.start_date;
  var over = !before || end < today_(), endClient = yes_(p.end_client);
  return { params: { date: on, reason: reason, end_client: endClient }, show: { declined_on: on, decline_reason: reason },
    summary: 'Declined: ' + serviceLabel_(s) + ', ' + inr_(b.amount_inr) + ' for ' + b.period_start + ' to ' + b.period_end + (reason ? ' (' + reason + ')' : '') + '. The contract ends' + (before ? ' on ' + end : '') + (endClient ? ' and the client is marked Ended' : ''),
    apply: function (actor, channel) {
      drop.forEach(function (x) { closePeriod_(actor, x, on, reason, channel); });
      var next = addDays_(end, 1); if (b.period_start > next) next = b.period_start;
      updateAs_(actor, 'Services', s.service_id, { end_date: end, next_due_date: next, status: over ? 'Ended' : s.status }, channel);
      setEndClient_(s, endClient);
      finishClients_(channel);
      return { declined: drop.map(function (x) { return x.billing_id; }), service: clean_(findRow_('Services', s.service_id)) };
    } };
}

function planEndService_(s, p) {
  if (s.status === 'Ended') fail_('bad_value', s.service_id + ' has already ended');
  var end = dateParam_('end_date', p.end_date, today_());
  if (end < s.start_date) fail_('bad_value', 'The last day is before the contract started (' + s.start_date + ')');
  var drop = livePeriods_(s.service_id).filter(function (x) { return x.period_start > end; });
  var paid = drop.filter(function (x) { return Number(x.received_inr) > 0; }).pop();
  if (paid) fail_('bad_value', inr_(paid.received_inr) + ' is already received for the period from ' + paid.period_start + ', so the last day must be on or after that date');
  var reason = String(p.reason || '').trim(), endClient = yes_(p.end_client);
  return { params: { end_date: end, reason: reason, end_client: endClient }, show: { end_date: end },
    summary: 'End contract: ' + serviceLabel_(s) + ', last day ' + end + (reason ? ' (' + reason + ')' : '') + (endClient ? ', and mark the client Ended' : ''),
    apply: function (actor, channel) {
      drop.forEach(function (x) { closePeriod_(actor, x, today_(), reason || 'Contract ended on ' + end, channel); });
      updateAs_(actor, 'Services', s.service_id, { end_date: end, next_due_date: drop.length ? drop[0].period_start : s.next_due_date }, channel);
      setEndClient_(s, endClient);
      generateBilling_(today_(), s.service_id);
      endFinished_(today_(), channel);
      return { declined: drop.map(function (x) { return x.billing_id; }), service: clean_(findRow_('Services', s.service_id)) };
    } };
}

function planRestart_(s, p) {
  if (s.status !== 'Ended' && !s.end_date) fail_('bad_value', s.service_id + ' is still running');
  var last = livePeriods_(s.service_id).pop(), start = dateParam_('start_date', p.start_date, today_());
  if (start < s.start_date) fail_('bad_value', 'The restart is before the contract first started (' + s.start_date + ')');
  if (last && start <= last.period_end) fail_('bad_value', 'The last period runs to ' + last.period_end + '; pick a later date');
  return { params: { start_date: start }, show: { start_date: start }, summary: 'Restart: ' + serviceLabel_(s) + ' from ' + start,
    apply: function (actor, channel) {
      setEndClient_(s, false);
      var c = clientById_(s.client_id);
      if (c && c.status !== 'Active') updateAs_(actor, 'Clients', c.client_id, { status: 'Active' }, channel);
      updateAs_(actor, 'Services', s.service_id, { status: 'Active', end_date: '', next_due_date: start }, channel);
      generateBilling_(today_(), s.service_id);
      return { service: clean_(findRow_('Services', s.service_id)) };
    } };
}

// Marks services Ended once their last day has passed, then their clients where that was asked for.
function endFinished_(t, channel) {
  readRows_('Services').forEach(function (s) {
    if (s.status !== 'Ended' && s.end_date && s.end_date < t) systemUpdate_('Services', s.service_id, { status: 'Ended' }, channel);
  });
  finishClients_(channel);
}

function finishClients_(channel) {
  Object.keys(props_().getProperties()).forEach(function (k) {
    if (k.indexOf('endclient_') !== 0) return;
    var id = k.slice(10);
    if (readRows_('Services').some(function (s) { return s.client_id === id && s.status !== 'Ended'; })) return;
    props_().deleteProperty(k);
    systemUpdate_('Clients', id, { status: 'Ended' }, channel);
  });
}

var CONTRACT_OPS = {
  edit_period: { table: 'Billing periods', id: 'billing_id', plan: planEditPeriod_ },
  decline_period: { table: 'Billing periods', id: 'billing_id', plan: planDecline_ },
  end_service: { table: 'Services', id: 'service_id', plan: planEndService_ },
  restart_service: { table: 'Services', id: 'service_id', plan: planRestart_ }
};

function contractAction_(name) {
  return function (actor, p) {
    needMoney_(actor);
    var op = CONTRACT_OPS[name];
    return withLock_(function () {
      var row = findRow_(op.table, p[op.id]);
      if (!row || (!isAdmin_(actor) && !ownsClient_(actor, row.client_id))) fail_('not_found', op.table + ' ' + p[op.id] + ' not found');
      var plan = op.plan(row, p);
      if (plan.nothing) return { unchanged: true };
      if (isAdmin_(actor)) return plan.apply(actor, p._channel);
      var proposed = JSON.parse(JSON.stringify(plan.show));
      proposed._op = name; proposed._params = plan.params;
      return requestResult_(makeRequest_(actor, op.table, 'Update', p[op.id], proposed, plan.summary, p._channel));
    });
  };
}

// An approved request is planned again, since things may have changed while it waited.
function applyContractRequest_(actor, cr, proposed, channel) {
  var op = CONTRACT_OPS[proposed._op], row = op && findRow_(op.table, cr.record_id);
  if (!row) fail_('not_found', cr.table + ' ' + cr.record_id + ' no longer exists');
  op.plan(row, proposed._params || {}).apply(actor, channel);
  return findRow_(op.table, cr.record_id);
}
