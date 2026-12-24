const vm = require('vm');
const assert = require('assert');
const { load } = require('./harness');

let pass = 0;
function ok(name, fn) { try { fn(); pass++; console.log('ok  ' + name); } catch (e) { console.log('FAIL ' + name + '\n   ' + (e.stack || e).split('\n').slice(0, 4).join('\n   ')); process.exitCode = 1; } }

const env = load({
  claude: [
    // Telegram turn: mark a task delivered (runs now) and record a payment (held for Yes)
    body => ({ stop_reason: 'tool_use', content: [
      { type: 'text', text: 'On it.' },
      { type: 'tool_use', id: 't1', name: 'mark_delivered', input: { task_id: 'TK-0001', add: 2 } },
      { type: 'tool_use', id: 't2', name: 'record_payment', input: { billing_id: env.tgBilling, amount_inr: 5000, method: 'UPI' } }
    ] }),
    { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Marked 2 delivered. The payment is waiting for your OK.' }] }
  ]
});
const C = env.ctx;
env.props.TELEGRAM_TOKEN = 't';
const out = r => JSON.parse(r.s);
const t = C.today_(), m = t.slice(0, 7);
const mStart = (n) => C.monthAdd_(m, n) + '-01';
let adminKey, salesKey, serviceKey, sales2Key;

ok('setup creates the Admin and a key', () => {
  const logs = []; const orig = console.log; console.log = x => logs.push(x);
  C.setup(); console.log = orig;
  adminKey = logs.find(l => /OWNER ACCESS KEY/.test(l)).split(': ').pop();
  assert(adminKey.length >= 40);
  assert.deepEqual(env.ops.sheets.Team.grid[1].slice(0, 3), ['TM-001', 'Anurag', 'Admin']);
});

const call = (action, params, key = adminKey) => out(C.doPost({ postData: { contents: JSON.stringify({ key, action, params, channel: 'App' }) }, parameter: {} }));
const must = r => { assert(r.ok, JSON.stringify(r)); return r.data; };

ok('date helpers', () => {
  assert.equal(C.addMonths_('2026-01-31', 1), '2026-02-28');
  assert.equal(C.addMonths_('2026-11-15', 3), '2027-02-15');
  assert.equal(C.monthAdd_('2026-01', -1), '2025-12');
});

ok('team, roles and keys', () => {
  assert.equal(must(call('whoami', {})).role, 'Admin');
  assert.equal(call('whoami', {}, 'x'.repeat(40)).error, 'unauthorized');
  must(call('create', { table: 'Team', record: { name: 'Riya', role: 'Salesperson', telegram_id: '555' } }));
  must(call('create', { table: 'Team', record: { name: 'Dev', role: 'Service Team', job: 'Designer', telegram_id: '666' } }));
  must(call('create', { table: 'Team', record: { name: 'Karan', role: 'Salesperson' } }));
  salesKey = must(call('create_key', { member_id: 'TM-002' })).key;
  serviceKey = must(call('create_key', { member_id: 'TM-003' })).key;
  sales2Key = must(call('create_key', { member_id: 'TM-004' })).key;
  assert.equal(must(call('whoami', {}, salesKey)).role, 'Salesperson');
  assert.equal(call('create_key', { member_id: 'TM-002' }, salesKey).error, 'forbidden');
});

ok('services create billing history, tasks and move next_due_date', () => {
  must(call('create', { table: 'Clients', record: { name: 'Ruheen Developers', phone: '9800000001', salesperson: 'TM-002', city: 'Jaipur' } }));
  const sv = must(call('create', { table: 'Services', record: { client_id: 'CL-001', service: 'organic branding', contract_type: 'Monthly', amount_inr: '20,000', included_units: 12, unit: 'post', start_date: mStart(-3) } }));
  assert.equal(sv.service, 'Organic branding');
  const bp = env.fin.sheets['Billing periods'].grid.slice(1).filter(r => r && r[1] === 'SV-001');
  const expect = (C.addDays_(t, 7) >= mStart(1)) ? 5 : 4; // 3 past months + this month (+ next if within 7 days)
  assert.equal(bp.length, expect);
  const svc = must(call('get', { table: 'Services', id: 'SV-001' }));
  assert.equal(svc.next_due_date, mStart(expect - 3));
  const tasks = must(call('list', { table: 'Tasks', filter: { service_id: 'SV-001' } }));
  assert.equal(tasks.count, expect); assert.equal(tasks.rows[0].package_qty, 12);
  must(call('create', { table: 'Services', record: { client_id: 'CL-001', service: 'Meta ads', contract_type: 'Quarterly', amount_inr: 30000, start_date: mStart(-3) } }));
  const q = env.fin.sheets['Billing periods'].grid.slice(1).filter(r => r && r[1] === 'SV-002');
  assert.equal(q.length, 2); assert.equal(q[0][4], C.addDays_(mStart(0), -1));
});

ok('billing stages follow the due date and grace period', () => {
  const st = d => C.billingStage_({ due_date: '2026-12-01' }, d);
  assert.equal(st('2026-11-28'), 'Upcoming'); assert.equal(st('2026-12-01'), 'Pending'); assert.equal(st('2026-12-08'), 'Pending');
  assert.equal(st('2026-12-09'), 'Overdue'); assert.equal(st('2027-01-02'), 'Past overdue');
  assert.equal(C.billingStatus_({ due_date: '2026-12-01', amount_inr: 100, received_inr: 40 }, '2026-12-20'), 'Partly paid');
  assert.equal(C.billingStatus_({ due_date: '2026-12-01', amount_inr: 100, received_inr: 100 }, '2026-12-20'), 'Received');
});

ok('partial payments, then paid in full', () => {
  const fees = must(call('fees', { month: m }));
  const cur = fees.rows.find(r => r.service_id === 'SV-001' && r.group === 'This month');
  assert(cur, 'current month period listed');
  let p = must(call('record_payment', { billing_id: cur.billing_id, amount_inr: 8000, method: 'UPI' }));
  assert.equal(p.client_id, 'CL-001');
  let b = must(call('get', { table: 'Billing periods', id: cur.billing_id }));
  assert.equal(b.received_inr, 8000); assert.equal(b.status, 'Partly paid');
  must(call('record_payment', { billing_id: cur.billing_id }));   // the rest, by default
  b = must(call('get', { table: 'Billing periods', id: cur.billing_id }));
  assert.equal(b.received_inr, 20000); assert.equal(b.status, 'Received');
  const f2 = must(call('fees', { month: m }));
  assert.equal(f2.totals.collected, 20000);
  assert(f2.totals.past_overdue >= 60000, 'three unpaid past months carried forward');
  assert(f2.rows.some(r => r.group === 'Carried forward' && r.status === 'Past overdue'));
  assert.equal(call('record_payment', { billing_id: cur.billing_id, amount_inr: 0 }).error, 'bad_value');
});

ok('anchor clients: monthly value of 10,000 or more', () => {
  must(call('create', { table: 'Clients', record: { name: 'Small Co', salesperson: 'TM-004' } }));
  must(call('create', { table: 'Services', record: { client_id: 'CL-002', service: 'Graphics', amount_inr: 5000, start_date: mStart(0) } }));
  must(call('create', { table: 'Clients', record: { name: 'Quarter Co', salesperson: 'TM-004' } }));
  must(call('create', { table: 'Services', record: { client_id: 'CL-003', service: 'Video reels', contract_type: 'Quarterly', amount_inr: 30000, start_date: mStart(0) } }));
  const cl = must(call('clients', {})).rows;
  const by = id => cl.find(c => c.client_id === id);
  assert.equal(by('CL-001').monthly_value, 30000); assert(by('CL-001').anchor);
  assert.equal(by('CL-002').anchor, false); assert.equal(by('CL-003').monthly_value, 10000); assert(by('CL-003').anchor);
  const d = must(call('dashboard', {}));
  assert.equal(d.anchors.length, 2); assert.equal(d.split.regular.count, 1);
  assert(d.by_salesperson.some(s => s.name === 'Riya' && s.collected_ytd >= 20000 || s.name === 'Riya' && t.slice(0, 4) !== mStart(0).slice(0, 4)));
  assert(d.profit && 'year_profit' in d.profit);
});

ok('costs: one-time, monthly repeat and yearly spread', () => {
  const y = { amount_inr: 24000, billing_cycle: 'Yearly', bill_date: '2026-04-10', repeat: 'No' };
  assert.equal(C.costInMonth_(y, '2026-03'), 0); assert.equal(C.costInMonth_(y, '2026-04'), 2000); assert.equal(C.costInMonth_(y, '2027-03'), 2000); assert.equal(C.costInMonth_(y, '2027-04'), 0);
  const mo = { amount_inr: 1000, billing_cycle: 'Monthly', bill_date: '2026-01-05', repeat: 'Yes', end_date: '2026-06-30' };
  assert.equal(C.costInMonth_(mo, '2026-06'), 1000); assert.equal(C.costInMonth_(mo, '2026-07'), 0);
  must(call('create', { table: 'Costs', record: { particular: 'Canva Pro', category: 'Software', amount_inr: 12000, billing_cycle: 'Yearly', bill_date: mStart(0) } }));
  must(call('create', { table: 'Costs', record: { particular: 'Drone', amount_inr: 3500, bill_date: t } }));
  const c = must(call('costs', { month: m }));
  assert.equal(c.totals.month_costs, 4500);
  assert.equal(c.totals.month_profit, 20000 - 4500);
  assert.equal(c.rows.find(r => r.particular === 'Canva Pro').monthly_share, 1000);
});

ok('salesperson: own clients only, changes wait for approval', () => {
  let r = must(call('clients', {}, salesKey));
  assert.deepEqual(r.rows.map(x => x.client_id), ['CL-001']);
  assert.equal(call('get', { table: 'Clients', id: 'CL-002' }, salesKey).error, 'not_found');
  assert.equal(call('costs', {}, salesKey).error, 'forbidden');
  assert.equal(call('list', { table: 'Costs' }, salesKey).error, 'forbidden');
  assert.equal(call('delete', { table: 'Tasks', id: 'TK-0001' }, salesKey).error, 'forbidden');
  // new client: written as Awaiting, outside totals, with a change request
  const nc = must(call('create', { table: 'Clients', record: { name: 'Tulsi Ayurveda', salesperson: 'TM-004' } }, salesKey));
  assert.equal(nc.salesperson, 'TM-002'); assert.equal(nc.approval, 'Awaiting'); assert(nc.pending_approval);
  // a service for it is only a request
  const before = env.fin.sheets.Services.getLastRow();
  const req = must(call('create', { table: 'Services', record: { client_id: nc.client_id, service: 'Meta ads', amount_inr: 15000, start_date: mStart(0) } }, salesKey));
  assert(req.pending_approval); assert.equal(env.fin.sheets.Services.getLastRow(), before);
  // editing an own client is a request; someone else's client is refused
  const ed = must(call('update', { table: 'Clients', id: 'CL-001', changes: { city: 'Ajmer' } }, salesKey));
  assert(ed.pending_approval); assert.equal(must(call('get', { table: 'Clients', id: 'CL-001' })).city, 'Jaipur');
  assert.equal(call('update', { table: 'Clients', id: 'CL-002', changes: { city: 'X' } }, salesKey).error, 'not_found');
  assert.equal(call('update', { table: 'Clients', id: 'CL-001', changes: { salesperson: 'TM-004' } }, salesKey).error, 'forbidden');
  // invalid values are caught at request time
  assert.equal(call('create', { table: 'Services', record: { client_id: 'CL-001', service: 'Nope', amount_inr: 1 } }, salesKey).error, 'bad_value');
  // the other salesperson sees none of it
  assert.equal(must(call('approvals', {}, sales2Key)).length, 0);
  assert.deepEqual(must(call('clients', {}, sales2Key)).rows.map(x => x.client_id).sort(), ['CL-002', 'CL-003']);
  // admin sees three pending requests; the awaiting client is outside dashboard totals
  const pend = must(call('approvals', { status: 'Pending' }));
  assert.equal(pend.length, 3);
  assert(!must(call('dashboard', {})).anchors.some(a => a.client_id === nc.client_id));
});

ok('admin approves and rejects', () => {
  const pend = must(call('approvals', { status: 'Pending' }));
  const byTable = tb => pend.find(p => p.table === tb && p.action === 'Create');
  assert.equal(call('decide', { cr_id: byTable('Clients').cr_id, approve: true }, salesKey).error, 'forbidden');
  must(call('decide', { cr_id: byTable('Clients').cr_id, approve: true }));
  assert.equal(must(call('get', { table: 'Clients', id: 'CL-004' })).approval, 'Approved');
  must(call('decide', { cr_id: byTable('Services').cr_id, approve: true }));
  const sv = must(call('list', { table: 'Services', filter: { client_id: 'CL-004' } }));
  assert.equal(sv.count, 1);
  assert(must(call('list', { table: 'Billing periods', filter: { client_id: 'CL-004' } })).count >= 1, 'billing generated once approved');
  const rej = must(call('decide', { cr_id: pend.find(p => p.action === 'Update').cr_id, approve: false, reason: 'City is right' }));
  assert.equal(rej.cr.status, 'Rejected'); assert.equal(must(call('get', { table: 'Clients', id: 'CL-001' })).city, 'Jaipur');
  assert.equal(call('decide', { cr_id: rej.cr.cr_id, approve: true }).error, 'already_decided');
  const mine = must(call('approvals', {}, salesKey));
  assert.equal(mine.filter(x => x.status === 'Rejected')[0].reason, 'City is right');
});

ok('fee status on a new service: collected, part collected, pending, and after approval', () => {
  must(call('create', { table: 'Clients', record: { name: 'Opening Co', salesperson: 'TM-002' } }));
  const cid = must(call('list', { table: 'Clients', filter: { name: 'Opening Co' } })).rows[0].client_id;
  const first = sid => must(call('list', { table: 'Billing periods', filter: { service_id: sid } })).rows.sort((a, b) => a.period_start < b.period_start ? -1 : 1)[0];
  // collected in full
  let s = must(call('create', { table: 'Services', record: { client_id: cid, service: 'Graphics', amount_inr: 8000, start_date: mStart(0) }, opening: { status: 'Collected', date_collected: t, method: 'UPI' } }));
  let b = first(s.service_id);
  assert.equal(b.received_inr, 8000); assert.equal(b.status, 'Received');
  // part collected
  s = must(call('create', { table: 'Services', record: { client_id: cid, service: 'Meta ads', amount_inr: 10000, start_date: mStart(0) }, opening: { status: 'Collected', date_collected: t, amount_collected: 4000 } }));
  b = first(s.service_id); assert.equal(b.received_inr, 4000); assert.equal(b.status, 'Partly paid');
  // pending with its own date
  s = must(call('create', { table: 'Services', record: { client_id: cid, service: 'Video reels', amount_inr: 6000, start_date: mStart(0) }, opening: { status: 'Pending', date_pending: C.addDays_(mStart(0), 2) } }));
  b = first(s.service_id); assert.equal(b.received_inr, 0); assert.equal(b.due_date, C.addDays_(mStart(0), 2));
  // bad values
  assert.equal(call('create', { table: 'Services', record: { client_id: cid, service: 'Graphics', amount_inr: 1000, start_date: t }, opening: { status: 'Collected', amount_collected: 5000 } }).error, 'bad_value');
  assert.equal(call('create', { table: 'Services', record: { client_id: cid, service: 'Graphics', amount_inr: 1000, start_date: t }, opening: { status: 'Maybe' } }).error, 'bad_value');
  // a start date far ahead: kept until the period exists, then applied
  s = must(call('create', { table: 'Services', record: { client_id: cid, service: 'Model shoot', amount_inr: 20000, start_date: C.addDays_(t, 40) }, opening: { status: 'Collected', date_collected: t, amount_collected: 5000 } }));
  assert.equal(first(s.service_id), undefined);
  assert(env.props['opening_' + s.service_id]);
  C.generateBilling_(C.addDays_(t, 40), s.service_id);
  assert.equal(first(s.service_id).received_inr, 5000); assert(!env.props['opening_' + s.service_id]);
  // salesperson: the status rides on the request and is applied on approval
  const req = must(call('create', { table: 'Services', record: { client_id: cid, service: 'Leads management', amount_inr: 7000, start_date: mStart(0) }, opening: { status: 'Collected', date_collected: t } }, salesKey));
  assert(req.pending_approval && /collected/.test(req.summary));
  must(call('decide', { cr_id: req.cr_id, approve: true }));
  const sv = must(call('list', { table: 'Services', filter: { service: 'Leads management' } })).rows[0];
  assert.equal(first(sv.service_id).status, 'Received');
});

ok('service team: sees tasks, marks delivered, never money', () => {
  assert.equal(call('fees', {}, serviceKey).error, 'forbidden');
  assert.equal(call('list', { table: 'Services' }, serviceKey).error, 'forbidden');
  const cl = must(call('list', { table: 'Clients' }, serviceKey));
  assert(!('salesperson' in cl.rows[0]) && !('phone' in cl.rows[0]));
  const tasks = must(call('tasks', {}, serviceKey));
  assert(tasks.count > 0);
  const open = tasks.rows.find(x => x.status === 'Open');
  let r = must(call('deliver', { task_id: open.task_id }, serviceKey));
  assert.equal(r.delivered_qty, 1);
  assert.equal(call('update', { table: 'Tasks', id: open.task_id, changes: { title: 'x' } }, serviceKey).error, 'forbidden');
  assert.equal(call('deliver', { task_id: open.task_id, delivered_qty: 99 }, serviceKey).error, 'bad_value');
  r = must(call('deliver', { task_id: open.task_id, delivered_qty: open.package_qty }, serviceKey));
  assert.equal(r.status, 'Done');
  const d = must(call('dashboard', {}, serviceKey));
  assert(!('year_tracker' in d) && 'tasks' in d);
  const sd = must(call('dashboard', {}, salesKey));
  assert(sd.year_tracker && !sd.profit && !sd.by_salesperson);
});

ok('invoices: LWX/yyyy/mm/001, one per client and month, stable number', () => {
  const ym = t.slice(0, 4) + '/' + t.slice(5, 7);
  const bp = must(call('list', { table: 'Billing periods', filter: { client_id: 'CL-001' } })).rows.filter(b => b.due_date.slice(0, 7) === mStart(-3).slice(0, 7));
  assert.equal(bp.length, 2, 'organic + meta ads due the same month');
  const inv = must(call('invoice', { billing_id: bp[0].billing_id }));
  assert.equal(inv.invoice_no, 'LWX/' + ym + '/001'); assert.equal(inv.total_inr, 50000);
  assert(inv.pdf_base64 && inv.file_url.indexOf('Invoices') > 0);
  assert.equal(must(call('get', { table: 'Billing periods', id: bp[1].billing_id })).invoice_no, inv.invoice_no);
  assert.equal(must(call('invoice', { billing_id: bp[1].billing_id })).invoice_no, inv.invoice_no);
  const other = must(call('list', { table: 'Billing periods', filter: { client_id: 'CL-002' } })).rows[0];
  assert.equal(must(call('invoice', { billing_id: other.billing_id })).invoice_no, 'LWX/' + ym + '/002');
  assert.equal(call('invoice', { billing_id: other.billing_id }, salesKey).error, 'not_found');
  const html = env.files[0].html;
  assert(/Organic branding/.test(html) && /Meta ads/.test(html) && /INVOICE/.test(html) && !/GST/.test(html));
});

ok('delete: admin only, blocked while in use, logged in full', () => {
  assert.equal(call('delete', { table: 'Clients', id: 'CL-001' }).error, 'in_use');
  const rm = must(call('create', { table: 'Reminders', record: { client_id: 'CL-001', text: 'Typo', due_date: t } }));
  assert.equal(call('delete', { table: 'Reminders', id: rm.reminder_id }, serviceKey).error, 'forbidden');
  must(call('delete', { table: 'Reminders', id: rm.reminder_id }));
  const log = env.ops.sheets['Change log'].grid.filter(x => x && x[4] === 'delete')[0];
  assert(log && /Typo/.test(log[7]));
  const next = must(call('create', { table: 'Reminders', record: { text: 'Again', due_date: t } }));
  assert.notEqual(next.reminder_id, rm.reminder_id);
});

ok('money values never reach the change log', () => {
  const rows = env.ops.sheets['Change log'].grid.filter(r => r && ['Services', 'Payments', 'Billing periods', 'Costs', 'Change requests'].indexOf(r[5]) >= 0);
  assert(rows.length > 0); rows.forEach(r => assert(!/20000|amount_inr/.test(r[7] + r[8])));
});

ok('calendar: collected, costs and profit per month', () => {
  const c = must(call('calendar', {}));
  const cur = c.months.find(x => x.month === m);
  const got = must(call('fees', { month: m })).totals.collected;
  assert.equal(cur.collected, got); assert.equal(cur.costs, 4500); assert.equal(cur.profit, got - 4500);
  assert(!('costs' in must(call('calendar', {}, salesKey)).months[0]));
});

ok('delivery rates flow into costs: client page, Costs, calendar and Home profit', () => {
  const tk = must(call('list', { table: 'Tasks' })).rows.find(x => x.start_date.slice(0, 7) === m && x.client_id);
  const before = must(call('costs', { month: m })).totals;
  const cal0 = must(call('calendar', {})).months.find(x => x.month === m).costs;
  must(call('create', { table: 'Cost rates', record: { service: tk.type, unit: 'post', cost_inr: 300, effective_from: m + '-01' } }));
  must(call('update', { table: 'Tasks', id: tk.task_id, changes: { delivered_qty: 3 } }));
  const cs = must(call('costs', { month: m }));
  const line = cs.delivery.find(g => g.client_id === tk.client_id && g.service === tk.type);
  assert(line && line.rate === 300 && line.amount >= 900, JSON.stringify(cs.delivery));
  assert.equal(cs.totals.month_costs, before.month_costs + (cs.totals.month_delivery - (before.month_delivery || 0)));
  assert(cs.by_category.find(x => x.category === 'Delivery'));
  assert.equal(must(call('calendar', {})).months.find(x => x.month === m).costs, cal0 + cs.totals.month_delivery - (before.month_delivery || 0));
  const cl = must(call('client', { client_id: tk.client_id }));
  assert(cl.delivery_costs.lines.some(l => l.task_id === tk.task_id && l.amount === 900));
  assert(cl.margin.delivery_only >= 900);
  assert.equal(must(call('dashboard', {})).profit.month_costs, cs.totals.month_costs);
  assert(!must(call('client', { client_id: tk.client_id }, salesKey)).delivery_costs);
});

ok('telegram: link, agent tools, confirmation, approvals from the chat', () => {
  const code = env.props.OWNER_LINK_CODE;
  env.props.TG_SECRET = 'sec'; env.props.ANTHROPIC_API_KEY = 'k';
  const hook = u => C.doPost({ parameter: { tg: 'sec' }, postData: { contents: JSON.stringify(u) } });
  hook({ update_id: 1, message: { text: '/link ' + code, chat: { id: 99 }, from: { id: 99 } } });
  assert.equal(env.ops.sheets.Team.grid[1][5], '99');
  env.tgBilling = must(call('list', { table: 'Billing periods', filter: { client_id: 'CL-002' } })).rows[0].billing_id;
  must(call('update', { table: 'Tasks', id: 'TK-0001', changes: { delivered_qty: 0, status: 'Open' } }));
  const payBefore = env.fin.sheets.Payments.getLastRow();
  hook({ update_id: 2, message: { text: '2 posts delivered for Ruheen, Small Co paid 5000 by UPI', chat: { id: 99 }, from: { id: 99 } } });
  assert.equal(must(call('get', { table: 'Tasks', id: 'TK-0001' })).delivered_qty, 2);
  assert.equal(env.fin.sheets.Payments.getLastRow(), payBefore, 'payment waits for Yes');
  const pend = env.sent.filter(s => s.body.reply_markup && /Waiting for your OK/.test(s.body.text)).pop();
  hook({ update_id: 3, callback_query: { id: 'q', data: pend.body.reply_markup.inline_keyboard[0][0].callback_data, from: { id: 99 }, message: { chat: { id: 99 }, message_id: 5 } } });
  assert.equal(env.fin.sheets.Payments.getLastRow(), payBefore + 1);
  // a salesperson request shows Approve / Reject buttons to the Admin, and the tap decides it
  must(call('update', { table: 'Clients', id: 'CL-001', changes: { notes: 'VIP' } }, salesKey));
  const ask = env.sent.filter(s => s.body.chat_id === '99' && /Approval needed/.test(s.body.text)).pop();
  assert(ask, 'admin was asked');
  hook({ update_id: 4, callback_query: { id: 'q2', data: ask.body.reply_markup.inline_keyboard[0][0].callback_data, from: { id: 99 }, message: { chat: { id: 99 }, message_id: 6 } } });
  assert.equal(must(call('get', { table: 'Clients', id: 'CL-001' })).notes, 'VIP');
  assert(env.sent.some(s => s.body.chat_id === '555' && /^Approved/.test(s.body.text)), 'salesperson told');
  const before = env.sent.length;
  hook({ update_id: 5, message: { text: 'hi', chat: { id: 7 }, from: { id: 7 } } });
  assert.equal(env.sent.length, before, 'strangers get nothing');
  assert.equal(C.doPost({ parameter: { tg: 'nope' }, postData: { contents: '{}' } }).html, 'no');
});

ok('daily job: rules, briefs and delivery alerts', () => {
  must(call('create', { table: 'Tasks', record: { client_id: 'CL-001', type: 'Video shoot', title: 'Site shoot', package_qty: 1, start_date: C.addDays_(t, -5), end_date: C.addDays_(t, -1), assigned_to: 'TM-003' } }));
  const before = env.sent.length;
  C.dailyJob();
  const msgs = env.sent.slice(before).filter(s => s.method === 'sendMessage');
  assert(msgs.some(x => x.body.chat_id === '99' && /^Brief for/.test(x.body.text) && /Fees overdue/.test(x.body.text)));
  assert(msgs.some(x => x.body.chat_id === '666' && /Delivery overdue: Site shoot/.test(x.body.text)));
  assert(!msgs.some(x => x.body.chat_id === '666' && /Fees/.test(x.body.text)), 'service team never sees fees');
});

ok('setup moves existing rows to the v2 columns; fresh start clears and restarts IDs', () => {
  const { load } = require('./harness');
  const e2 = load(); const C2 = e2.ctx;
  // a v1 Clients tab with one row in the old column order
  e2.ops.sheets.Clients.grid.length = 0;
  e2.ops.sheets.Clients.grid.push(['client_id', 'name', 'status', 'industry', 'city', 'contact_name', 'contact_phone', 'start_date', 'notes'],
    ['CL-001', 'Krishanvir Choudhary', 'Active', 'Real Estate', 'Jaipur', 'Krishanvir', '+918290927072', '2026-12-19', '']);
  const o = console.log; console.log = () => {}; C2.setup(); console.log = o;
  const row = e2.ops.sheets.Clients.grid[1];
  const head = e2.ops.sheets.Clients.grid[0];
  const rec = {}; head.forEach((h, i) => rec[h] = row[i]);
  assert.equal(rec.status, 'Active'); assert.equal(rec.phone, '+918290927072'); assert.equal(rec.city, 'Jaipur'); assert.equal(rec.start_date, '2026-12-19');
  assert.equal(head.filter(Boolean).length, 12);
  // fresh start clears every record and restarts IDs, keeping Team
  e2.props.seq_Clients = '3'; e2.props.opening_SV_009 = '{}';
  assert.throws(() => C2.freshStart(), /would be erased/); assert.equal(C2.readRows_('Clients').length, 1);
  e2.props.ALLOW_FRESH_START = 'yes';
  console.log = () => {}; C2.freshStart(); console.log = o;
  assert(!('ALLOW_FRESH_START' in e2.props));
  assert.equal(C2.readRows_('Clients').length, 0);
  assert(C2.readRows_('Team').length > 0);
  assert(!('seq_Clients' in e2.props) && !('opening_SV_009' in e2.props));
  const adm = C2.readRows_('Team').filter(m => m.role === 'Admin')[0];
  assert.equal(C2.apiCreate_(Object.assign({}, adm), { table: 'Clients', record: { name: 'First' } }).client_id, 'CL-001');
});

ok('old v1 dropdown rules are cleared before a row is written', () => {
  const { load } = require('./harness');
  const e3 = load(); const C3 = e3.ctx;
  const o = console.log; console.log = () => {}; C3.setup(); console.log = o;
  const before = e3.ops.sheets.Clients.validated || 0;
  assert(before > 0, 'setup clears the tab');
  const admin = C3.readRows_('Team').filter(m => m.role === 'Admin')[0];
  C3.apiCreate_(Object.assign({}, admin), { table: 'Clients', record: { name: 'Dropdown Test', phone: '+919999999999' } });
  assert(e3.ops.sheets.Clients.validated > before, 'write clears its row');
});

ok('contracts: edit a period, shift, decline, end, restart', () => {
  const { load } = require('./harness');
  const e4 = load(); const C4 = e4.ctx;
  // an older sheet without the new columns gets their headings on the first write
  e4.fin.sheets['Billing periods'].grid[0].length = 11;
  const logs = []; const o = console.log; console.log = x => logs.push(String(x)); C4.setup(); console.log = o;
  e4.fin.sheets['Billing periods'].grid[0].length = 11;
  const key = logs.find(l => /OWNER ACCESS KEY/.test(l)).split(': ').pop();
  const go = (action, params, k = key) => out(C4.doPost({ postData: { contents: JSON.stringify({ key: k, action, params, channel: 'App' }) }, parameter: {} }));
  const d = n => C4.addDays_(t, n), end1 = s => C4.addDays_(C4.addMonths_(s, 1), -1);
  const periods = sid => must(go('list', { table: 'Billing periods', filter: { service_id: sid } })).rows;
  const taskOf = b => must(go('list', { table: 'Tasks', filter: { billing_id: b.billing_id } })).rows[0];
  const svc = id => must(go('get', { table: 'Services', id }));
  const start = C4.addDays_(C4.addMonths_(d(5), -1), 0);   // the next period starts in about 5 days, so it exists already
  const add = (cid, service) => must(go('create', { table: 'Services', record: { client_id: cid, service, amount_inr: 10000, included_units: 4, unit: 'reel', start_date: start } }));
  must(go('create', { table: 'Team', record: { name: 'Riya', role: 'Salesperson' } }));
  must(go('create', { table: 'Team', record: { name: 'Dev', role: 'Service Team' } }));
  const sk = must(go('create_key', { member_id: 'TM-002' })).key, dk = must(go('create_key', { member_id: 'TM-003' })).key;
  must(go('create', { table: 'Clients', record: { name: 'Ruheen', salesperson: 'TM-002' } }));
  add('CL-001', 'Video reels'); add('CL-001', 'Meta ads');
  assert.equal(e4.fin.sheets['Billing periods'].grid[0][12], 'decline_reason');
  let [a, b] = periods('SV-001'); assert(a && b, 'two periods');

  // edit one period only: its task follows, the next one stays
  must(go('edit_period', { billing_id: a.billing_id, due_date: C4.addDays_(a.due_date, 4), amount_inr: 9000, delivery_by: C4.addDays_(a.period_end, 3) }));
  let a2 = periods('SV-001')[0];
  assert.equal(a2.due_date, C4.addDays_(a.due_date, 4)); assert.equal(a2.amount_inr, 9000);
  assert.equal(taskOf(a).end_date, C4.addDays_(a.period_end, 3)); assert.equal(periods('SV-001')[1].period_start, b.period_start);
  assert.equal(go('edit_period', { billing_id: a.billing_id, period_end: C4.addDays_(a.period_start, -1) }).error, 'bad_value');
  assert.equal(go('edit_period', { billing_id: a.billing_id, due_date: '2026-02-31' }).error, 'bad_value');
  // shift: following periods and the next due date move, day after day
  const newEnd = C4.addDays_(a.period_end, 9);
  assert.equal(must(go('edit_period', { billing_id: a.billing_id, period_end: newEnd, shift_following: true })).shifted, 1);
  let b2 = periods('SV-001')[1];
  assert.equal(b2.period_start, C4.addDays_(newEnd, 1)); assert.equal(b2.due_date, b2.period_start); assert.equal(b2.period_end, end1(b2.period_start));
  assert.equal(taskOf(b).start_date, b2.period_start); assert.equal(taskOf(b).end_date, b2.period_end);
  assert.equal(svc('SV-001').next_due_date, C4.addDays_(b2.period_end, 1)); assert.equal(periods('SV-001').length, 2);

  // the fee cannot drop below what is received, and a part-paid period cannot be declined
  must(go('record_payment', { billing_id: a.billing_id, amount_inr: 4000 }));
  assert.equal(go('edit_period', { billing_id: a.billing_id, amount_inr: 3000 }).error, 'bad_value');
  assert.equal(go('decline_period', { billing_id: a.billing_id }).error, 'bad_value');

  // a salesperson's decline waits for approval; the service team is refused
  assert.equal(go('decline_period', { billing_id: b.billing_id }, dk).error, 'forbidden');
  const req = must(go('decline_period', { billing_id: b.billing_id, reason: 'Budget' }, sk));
  assert(req.pending_approval && /Declined: Ruheen/.test(req.summary)); assert.notEqual(periods('SV-001')[1].status, 'Declined');
  assert.equal(must(go('client', { client_id: 'CL-001' }, sk)).requests.length, 1);
  const due0 = must(go('client', { client_id: 'CL-001' })).balance_due;
  must(go('decide', { cr_id: req.cr_id, approve: true }));
  b2 = periods('SV-001')[1];
  assert.equal(b2.status, 'Declined'); assert.equal(b2.decline_reason, 'Budget'); assert.equal(b2.declined_on, t);
  assert.equal(taskOf(b).status, 'Archived');
  let cl = must(go('client', { client_id: 'CL-001' }));
  assert.equal(cl.balance_due, due0 - 10000); assert(cl.billing.some(x => x.status === 'Declined' && x.balance_inr === 0));
  assert.equal(svc('SV-001').end_date, newEnd); assert.equal(svc('SV-001').status, 'Active', 'runs to its last day');
  assert.equal(go('record_payment', { billing_id: b.billing_id, amount_inr: 1 }).error, 'bad_value');
  assert.equal(go('invoice', { billing_id: b.billing_id }).error, 'bad_value');
  // stretching the final period keeps the contract ending with it, and creates nothing new
  must(go('edit_period', { billing_id: a.billing_id, period_end: C4.addDays_(newEnd, 2) }));
  assert.equal(svc('SV-001').end_date, C4.addDays_(newEnd, 2));
  C4.runRules_(C4.addDays_(newEnd, 60));
  assert.equal(periods('SV-001').length, 2); assert.equal(svc('SV-001').status, 'Ended');
  assert.equal(must(go('get', { table: 'Clients', id: 'CL-001' })).status, 'Active', 'only that service ended');

  // the last service: end early, client marked Ended once the last day passes; money owed stays owed
  must(go('create', { table: 'Clients', record: { name: 'Solo', salesperson: 'TM-002' } }));
  add('CL-002', 'Graphics');
  const [g1, g2] = periods('SV-003');
  assert(must(go('client', { client_id: 'CL-002' })).services[0].last_service);
  must(go('end_service', { service_id: 'SV-003', end_date: g1.period_end, end_client: true }));
  assert.equal(periods('SV-003')[1].status, 'Declined'); assert.equal(svc('SV-003').status, 'Active');
  assert.equal(must(go('get', { table: 'Clients', id: 'CL-002' })).status, 'Active');
  // a later last day brings the dropped period back as a new one
  must(go('end_service', { service_id: 'SV-003', end_date: g2.period_end, end_client: true }));
  assert.equal(periods('SV-003').filter(x => x.status !== 'Declined').length, 2);
  must(go('end_service', { service_id: 'SV-003', end_date: C4.addDays_(t, -1), end_client: true }));
  assert.equal(svc('SV-003').status, 'Ended'); assert.equal(must(go('get', { table: 'Clients', id: 'CL-002' })).status, 'Ended');
  cl = must(go('client', { client_id: 'CL-002' })); assert.equal(cl.balance_due, 10000); assert.equal(cl.monthly_value, 0);
  // restart after the last period: new cycle, client active again
  assert.equal(go('restart_service', { service_id: 'SV-003', start_date: g1.period_end }).error, 'bad_value');
  must(go('restart_service', { service_id: 'SV-003', start_date: C4.addDays_(g1.period_end, 3) }));
  assert.equal(svc('SV-003').status, 'Active'); assert.equal(svc('SV-003').end_date, '');
  assert.equal(must(go('get', { table: 'Clients', id: 'CL-002' })).status, 'Active');
  assert.equal(periods('SV-003').pop().period_start, C4.addDays_(g1.period_end, 3));

  // declining the very first period ends the contract at once; delivered work stays on record
  must(go('create', { table: 'Clients', record: { name: 'Never Paid' } }));
  const n = must(go('create', { table: 'Services', record: { client_id: 'CL-003', service: 'Graphics', amount_inr: 5000, included_units: 4, start_date: t } }));
  const np = periods(n.service_id)[0]; must(go('deliver', { task_id: taskOf(np).task_id, add: 1 }));
  must(go('decline_period', { billing_id: np.billing_id }));
  assert.equal(svc(n.service_id).status, 'Ended'); assert.equal(taskOf(np).status, 'Done'); assert.equal(taskOf(np).package_qty, 1);
  C4.runRules_(d(40)); assert.equal(periods(n.service_id).length, 1);

  // rows kept in memory after writes match what a fresh read of the sheet gives
  ['Clients', 'Services', 'Billing periods', 'Payments', 'Tasks', 'Change requests'].forEach(tb => {
    const kept = JSON.stringify(C4.readRows_(tb)); vm.runInContext('ROW_CACHE_ = {}', C4);
    assert.equal(kept, JSON.stringify(C4.readRows_(tb)), tb);
  });
  // the opening call carries what the app needs, cut to the role
  const st = must(go('start', {})); assert(st.me.role === 'Admin' && st.meta.lists && st.clients.length === 3 && st.team.length === 3);
  assert.equal(must(go('start', {}, sk)).clients.length, 2);
});

ok('meetings: telecaller books, salesperson runs them, closing makes the client', () => {
  const e = load(), X = e.ctx, o = console.log; e.props.TELEGRAM_TOKEN = 't';
  delete e.ops.sheets.Meetings; // the live sheet has no such tab yet
  let k; console.log = x => { if (/OWNER ACCESS KEY/.test(x)) k = x.split(': ').pop(); }; X.setup(); console.log = o;
  delete e.ops.sheets.Meetings; vm.runInContext('SHEET_CACHE_ = {}; ROW_CACHE_ = {}', X);
  const go = (a, p, key = k) => out(X.doPost({ postData: { contents: JSON.stringify({ key, action: a, params: p, channel: 'App' }) }, parameter: {} }));
  [['Riya', 'Salesperson'], ['Pooja', 'Telecaller'], ['Dev', 'Service Team'], ['Karan', 'Salesperson']].forEach(x => must(go('create', { table: 'Team', record: { name: x[0], role: x[1], telegram_id: x[0] === 'Riya' ? '55' : '' } })));
  const key = id => must(go('create_key', { member_id: id })).key, sk = key('TM-002'), tk = key('TM-003'), vk = key('TM-004'), s2 = key('TM-005');
  must(go('create', { table: 'Clients', record: { name: 'Secret Client', salesperson: 'TM-002' } }));

  // reading before the tab exists makes nothing; the first booking makes it with its headings
  assert.equal(must(go('meetings', {}, tk)).rows.length, 0); assert(!e.ops.sheets.Meetings);
  const D1 = X.addDays_(t, 1), book = (rec, key = tk) => go('create', { table: 'Meetings', record: Object.assign({ name: 'Pink City', phone: '98', date: D1, time: '11:00', salesperson: 'TM-002' }, rec) }, key);
  assert.equal(book({ status: 'Closed' }).error, 'bad_value');
  const a = must(book({ status: 'Follow-up', outcome: 'x', client_id: 'CL-001' }));
  assert.equal(e.ops.sheets.Meetings.grid[0][0], 'meeting_id');
  const raw = id => X.clean_(X.findRow_('Meetings', id));
  assert.equal(raw(a.meeting_id).status, 'Scheduled'); assert.equal(raw(a.meeting_id).client_id, ''); assert.equal(raw(a.meeting_id).scheduled_by, 'TM-003');
  assert(e.sent.some(m => /New meeting: Pink City/.test(m.body.text)));

  // clashes, bad input, past times
  assert.equal(book({ time: '11:30' }).error, 'busy_slot'); assert.equal(book({ time: '11:30', status: 'Follow-up' }).error, 'busy_slot'); must(book({ time: '12:00', name: 'Back to back' })); must(book({ time: '11:30', salesperson: 'TM-001', name: 'Boss' }));
  assert.equal(book({ time: '25:00' }).error, 'bad_value'); assert.equal(must(book({ time: '9:30', name: 'Early', duration_min: 30 })).time, '09:30');
  assert.equal(book({ date: X.addDays_(t, -1) }).error, 'bad_value'); assert.equal(book({ time: '20:00', salesperson: 'TM-004' }).error, 'bad_value'); assert.equal(book({ time: '20:00', salesperson: '' }).error, 'bad_value');

  // the telecaller sees the whole calendar and nothing else
  const st = must(go('start', {}, tk)); assert.equal(st.clients.length, 0); assert.deepEqual(Object.keys(st.meta.tables).sort(), ['Meetings', 'Team']);
  ['dashboard', 'clients', 'client', 'fees', 'tasks', 'costs', 'calendar', 'summary', 'approvals', 'decide', 'update', 'archive', 'delete', 'deliver', 'close_meeting', 'log', 'record_payment', 'invoice', 'create_key', 'edit_period'].forEach(x =>
    assert.equal(go(x, { table: 'Meetings', id: a.meeting_id, meeting_id: a.meeting_id, client_id: 'CL-001', changes: { status: 'Cancelled' } }, tk).error, 'forbidden', x));
  ['Clients', 'Tasks', 'Reminders', 'Services', 'Payments', 'Change log'].forEach(x => { assert.equal(go('list', { table: x }, tk).error, 'forbidden', x); assert.equal(go('create', { table: x, record: { name: 'x', text: 'x', client_id: 'CL-001' } }, tk).error, 'forbidden', x); });
  assert.equal(go('create', { table: 'Team', record: { name: 'x' } }, tk).error, 'forbidden');
  const tactor = X.actorFromKey_(tk); assert.throws(() => X.runTool_(tactor, 'today_summary', {})); assert.throws(() => X.runTool_(tactor, 'update_record', { table: 'Meetings', id: a.meeting_id, changes: { notes: 'x' } }));
  const month = must(go('meetings', { month: D1.slice(0, 7) }, tk)); assert.equal(month.rows.length, 4); assert(!('outcome' in month.rows[0]) && !('client_id' in month.rows[0]));
  assert.equal(new Date(month.from + 'T00:00:00Z').getUTCDay(), 1);
  assert.equal(go('meetings', {}, vk).error, 'forbidden'); assert.equal(go('list', { table: 'Meetings' }, vk).error, 'forbidden');

  // a salesperson works on their own meetings, without approval
  assert.equal(must(go('meetings', { month: D1.slice(0, 7) }, sk)).rows.length, 3); assert.equal(must(go('meetings', { month: D1.slice(0, 7) }, s2)).rows.length, 0);
  const upd = (ch, key = sk, id = a.meeting_id) => go('update', { table: 'Meetings', id, changes: ch }, key);
  assert.equal(upd({ notes: 'x' }, s2).error, 'not_found'); assert.equal(upd({ salesperson: 'TM-005' }).error, 'forbidden'); assert.equal(book({ time: '20:00', salesperson: 'TM-005' }, sk).error, 'forbidden');
  assert.equal(upd({ time: '12:30' }).error, 'busy_slot'); must(upd({ time: '14:00' })); must(upd({ status: 'No-show' })); must(upd({ status: 'Scheduled' }));
  assert.equal(upd({ status: 'Closed' }).error, 'bad_value'); assert.equal(upd({ status: 'Closed' }, k).error, 'bad_value');

  // closing: the salesperson's client waits for approval; rejecting it reopens the meeting
  assert.equal(go('close_meeting', { meeting_id: a.meeting_id }, s2).error, 'not_found');
  const c1 = must(go('close_meeting', { meeting_id: a.meeting_id, record: { industry: 'Healthcare' }, outcome: 'Yes' }, sk));
  assert(c1.pending_approval && c1.name === 'Pink City' && c1.phone === '98'); assert.equal(raw(a.meeting_id).status, 'Closed'); assert.equal(raw(a.meeting_id).client_id, c1.client_id);
  assert.equal(go('close_meeting', { meeting_id: a.meeting_id }, sk).error, 'already_closed'); assert.equal(upd({ status: 'Cancelled' }).error, 'bad_value'); assert.equal(go('archive', { table: 'Meetings', id: a.meeting_id }).error, 'bad_value');
  must(go('decide', { cr_id: c1.cr_id, approve: false })); assert.equal(raw(a.meeting_id).status, 'Scheduled'); assert.equal(raw(a.meeting_id).client_id, '');
  // an Admin's is live at once; deleting that client reopens the meeting too
  const c2 = must(go('close_meeting', { meeting_id: a.meeting_id })); assert.equal(c2.approval, 'Approved'); assert.equal(c2.salesperson, 'TM-002');
  assert(must(go('clients', {})).rows.some(x => x.client_id === c2.client_id));
  must(go('delete', { table: 'Clients', id: c2.client_id })); assert.equal(raw(a.meeting_id).status, 'Scheduled');
  must(go('archive', { table: 'Meetings', id: a.meeting_id })); assert.equal(raw(a.meeting_id).status, 'Cancelled');
});

ok('a client keeps Meta ad account IDs as clean text; an older sheet gets the heading', () => {
  const { ctx: X, ops } = require('./harness').load();
  const o = console.log; console.log = () => {}; X.setup(); console.log = o;
  assert.equal(X.adAccountIds_('act_1332246405615023;\n533367305700604 533367305700604'), '1332246405615023, 533367305700604');
  assert.throws(() => X.adAccountIds_('Ruheen'), /digits only/);
  const sh = ops.sheets.Clients, n = X.tableSpec_('Clients').spec.columns.length;
  assert.equal(X.tableSpec_('Clients').spec.columns[n - 1][0], 'ad_account_ids');
  sh.grid[0].length = n - 1;
  X.writeRow_('Clients', 2, { client_id: 'CL-001', name: 'A', ad_account_ids: X.checkValue_('Clients', ['ad_account_ids', 'text'], 'act_39203400912345678') });
  assert.equal(sh.grid[0][n - 1], 'ad_account_ids'); assert.strictEqual(sh.grid[1][n - 1], '39203400912345678');
  assert.equal(X.readRows_('Clients')[0].ad_account_ids, '39203400912345678');
});

console.log(pass + ' passed');
