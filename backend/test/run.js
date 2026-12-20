const assert = require('assert');
const { load } = require('./harness');

let pass = 0;
function ok(name, fn) { try { fn(); pass++; console.log('ok  ' + name); } catch (e) { console.log('FAIL ' + name + '\n   ' + (e.stack || e).split('\n').slice(0, 3).join('\n   ')); process.exitCode = 1; } }

const env = load({
  claude: [
    // turn 1: look up deliverables, then mark one done and try an invoice change (held)
    { stop_reason: 'tool_use', content: [
      { type: 'text', text: 'Checking.' },
      { type: 'tool_use', id: 't1', name: 'update_record', input: { table: 'Deliverables', id: 'DL-0001', changes: { status: 'Done' } } },
      { type: 'tool_use', id: 't2', name: 'create_record', input: { table: 'Invoices', record: { client_id: 'CL-001', period: '2026-12', amount_inr: 20000, status: 'Sent', issued_date: '2026-12-20', due_date: '2026-12-27' } } }
    ] },
    { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Marked DL-0001 done. Invoice is waiting for your OK.' }] }
  ]
});
const C = env.ctx;
env.props.TELEGRAM_TOKEN = 't';
const out = r => JSON.parse(r.s);
let ownerKey;

ok('setup creates owner and key', () => {
  const logs = []; const orig = console.log; console.log = m => logs.push(m);
  C.setup(); console.log = orig;
  const line = logs.find(l => /OWNER ACCESS KEY/.test(l));
  ownerKey = line.split(': ').pop();
  assert(ownerKey.length >= 40);
  assert.equal(env.ops.sheets.Team.grid[1][0], 'TM-001');
});

const call = (action, params, key = ownerKey) => out(C.doPost({ postData: { contents: JSON.stringify({ key, action, params, channel: 'App' }) }, parameter: {} }));

ok('whoami', () => { const r = call('whoami', {}); assert(r.ok, JSON.stringify(r)); assert.equal(r.data.role, 'Owner'); });
ok('bad key refused', () => { const r = call('whoami', {}, 'x'.repeat(40)); assert(!r.ok); assert.equal(r.error, 'unauthorized'); });

ok('create client, project, team, rates, contract', () => {
  let r = call('create', { table: 'Clients', record: { name: 'Ruheen Developers', status: 'Active', industry: 'Real estate', city: 'Jaipur', start_date: '2026-10-01' } });
  assert(r.ok, JSON.stringify(r)); assert.equal(r.data.client_id, 'CL-001');
  r = call('create', { table: 'Clients', record: { name: 'Brajeshwar Builders' } }); assert.equal(r.data.client_id, 'CL-002'); assert.equal(r.data.status, 'Active');
  r = call('create', { table: 'Team', record: { name: 'Designer', job: 'Graphic designer', role: 'Contributor', telegram_id: '555' } }); assert.equal(r.data.member_id, 'TM-002');
  r = call('create', { table: 'Cost rates', record: { service_type: 'Graphics', unit: 'post', cost_inr: 300, effective_from: '2026-01-01' } }); assert(r.ok, JSON.stringify(r));
  r = call('create', { table: 'Cost rates', record: { service_type: 'Video', unit: 'reel', cost_inr: 1500, effective_from: '2026-01-01' } }); assert(r.ok);
  r = call('create', { table: 'Cost rates', record: { service_type: 'Other', unit: 'month', cost_inr: 15000, effective_from: '2026-01-01' } }); assert(r.ok);
  r = call('create', { table: 'Contracts', record: { client_id: 'CL-001', service_type: 'Organic', monthly_fee_inr: '20,000', start_date: '2026-10-01', renewal_date: '2027-01-05' } });
  assert(r.ok, JSON.stringify(r)); assert.equal(r.data.monthly_fee_inr, 20000);
  r = call('create', { table: 'Contracts', record: { client_id: 'CL-002', service_type: 'Meta ads', monthly_fee_inr: 5000, start_date: '2026-11-01', renewal_date: '2027-05-01' } }); assert(r.ok);
});

ok('validation errors are clear', () => {
  let r = call('create', { table: 'Deliverables', record: { client_id: 'CL-009', title: 'x' } }); assert.equal(r.error, 'bad_ref');
  r = call('create', { table: 'Deliverables', record: { client_id: 'CL-001', title: 'x', due_date: '20/12/2026' } }); assert.equal(r.error, 'bad_value');
  r = call('create', { table: 'Deliverables', record: { client_id: 'CL-001', title: 'x', service_type: 'graphix' } }); assert.equal(r.error, 'bad_value');
  r = call('create', { table: 'Change log', record: {} }); assert.equal(r.error, 'forbidden');
});

ok('deliverables + done date', () => {
  let r = call('create', { table: 'Deliverables', record: { client_id: 'CL-001', service_type: 'graphics', title: 'Dec posts', quantity: 12, due_date: '2026-12-18', assigned_to: 'TM-002' } });
  assert(r.ok, JSON.stringify(r)); assert.equal(r.data.service_type, 'Graphics'); assert.equal(r.data.status, 'Planned');
  r = call('create', { table: 'Deliverables', record: { client_id: 'CL-001', service_type: 'Video', title: 'Reel 1', quantity: 2, due_date: '2026-12-22', assigned_to: 'TM-001' } }); assert.equal(r.data.deliverable_id, 'DL-0002');
  r = call('update', { table: 'Deliverables', id: 'DL-0002', changes: { status: 'Done' } }); assert(r.data.done_date && r.data.done_date.length === 10);
  // assignment ping went to the designer
  assert(env.sent.some(s => s.body.chat_id === '555' && /New for you/.test(s.body.text)));
});

ok('contributor key: own items only, no money', () => {
  const k = call('create_key', { member_id: 'TM-002' }); assert(k.ok, JSON.stringify(k));
  const dk = k.data.key;
  let r = call('list', { table: 'Contracts' }, dk); assert.equal(r.error, 'forbidden');
  r = call('summary', {}, dk); assert(r.ok); assert(!('renewals' in r.data));
  r = call('update', { table: 'Deliverables', id: 'DL-0001', changes: { status: 'In progress' } }, dk); assert(r.ok, JSON.stringify(r));
  r = call('update', { table: 'Deliverables', id: 'DL-0002', changes: { status: 'Review' } }, dk); assert.equal(r.error, 'forbidden');
  r = call('update', { table: 'Deliverables', id: 'DL-0001', changes: { assigned_to: 'TM-001' } }, dk); assert.equal(r.error, 'forbidden');
  r = call('list', { table: 'Team' }, dk); assert(!('telegram_id' in r.data.rows[0]));
  r = call('archive', { table: 'Deliverables', id: 'DL-0001' }, dk); assert.equal(r.error, 'forbidden');
  r = call('create', { table: 'Deliverables', record: { client_id: 'CL-002', title: 'Ad creative', service_type: 'Graphics' } }, dk);
  assert(r.ok, JSON.stringify(r)); assert.equal(r.data.assigned_to, 'TM-002');
  const keys = call('list_keys', {}); assert.equal(keys.data.length, 2);
  r = call('revoke_key', { key_id: keys.data.find(x => x.member_id === 'TM-002').key_id }); assert(r.ok);
  r = call('whoami', {}, dk); assert.equal(r.error, 'unauthorized');
});

ok('delete: admin only, logged with full row', () => {
  const tmp = call('create', { table: 'Deliverables', record: { client_id: 'CL-002', title: 'Typo entry', service_type: 'Graphics' } }).data.deliverable_id;
  let r = call('delete', { table: 'Contracts', id: 'CT-001' }); assert.equal(r.error, 'not_deletable');
  const k = call('create_key', { member_id: 'TM-002' }).data.key;
  r = call('delete', { table: 'Deliverables', id: tmp }, k); assert.equal(r.error, 'forbidden');
  r = call('delete', { table: 'Deliverables', id: tmp }); assert(r.ok, JSON.stringify(r));
  r = call('get', { table: 'Deliverables', id: tmp }); assert.equal(r.error, 'not_found');
  const log = env.ops.sheets['Change log'].grid.filter(x => x && x[4] === 'delete')[0];
  assert(log && /Typo entry/.test(log[7]));
  // other rows untouched and next ID does not reuse a gap wrongly
  r = call('get', { table: 'Deliverables', id: 'DL-0001' }); assert(r.ok);
  const next = call('create', { table: 'Deliverables', record: { client_id: 'CL-002', title: 'After delete', service_type: 'Graphics' } }).data.deliverable_id;
  assert.notEqual(next, tmp, 'deleted ID must not be reused');
});

ok('summary and finance', () => {
  const s = call('summary', {}); assert(s.ok, JSON.stringify(s));
  assert(s.data.overdue.some(d => d.deliverable_id === 'DL-0001'));
  const month = s.data.today.slice(0, 7);
  const f = call('finance_summary', { month }); assert(f.ok, JSON.stringify(f));
  const ru = f.data.clients.find(c => c.client_id === 'CL-001');
  assert.equal(ru.fees, 20000); assert.equal(ru.cost, 3000); assert.equal(ru.margin, 17000);
  assert.equal(f.data.totals.fees, 25000); assert.equal(f.data.totals.monthly_overhead, 15000);
  const t = call('finance_trend', { months: 3 }); assert(t.ok); assert.equal(t.data.length, 3);
});

ok('fees calendar, payments, reports, spend', () => {
  const y = C.today_().slice(0, 4), m = C.today_().slice(0, 7);
  let r = call('fees_calendar', { year: y }); assert(r.ok, JSON.stringify(r));
  const cur = r.data.months.find(x => x.month === m);
  assert.equal(cur.potential, 25000);
  const before = cur.collected;
  // Ruheen: invoice was created via Telegram as Sent; mark it collected
  r = call('record_payment', { client_id: 'CL-001', month: m }); assert(r.ok, JSON.stringify(r)); assert.equal(r.data.status, 'Paid');
  r = call('record_payment', { client_id: 'CL-002', month: m, status: 'Sent' }); assert(r.ok, JSON.stringify(r)); assert.equal(r.data.amount_inr, 5000);
  r = call('fees_calendar', { year: y }); const now = r.data.months.find(x => x.month === m);
  assert.equal(now.collected, before + 20000); assert.equal(now.pending, 5000);
  const line = r.data.detail.lines.find(l => l.client_id === 'CL-002'); assert.equal(line.status, 'Billed');
  r = call('fees_calendar', { year: y, service_type: 'Organic' }); assert.equal(r.data.months.find(x => x.month === m).potential, 20000);
  r = call('fees_calendar', { year: y, client_id: 'CL-002' }); assert.equal(r.data.months.find(x => x.month === m).potential, 5000);
  r = call('reports', { year: y }); assert(r.ok, JSON.stringify(r)); assert(r.data.most_profitable); assert(r.data.totals.collected >= 20000);
  r = call('spend', { year: y }); assert(r.ok, JSON.stringify(r)); assert(r.data.total > 0); assert(r.data.by_kind.some(k => k.name === 'Fixed'));
  const k = call('create_key', { member_id: 'TM-002' }).data.key;
  ['fees_calendar', 'reports', 'spend', 'record_payment'].forEach(a => assert.equal(call(a, { year: y, client_id: 'CL-001', month: m }, k).error, 'forbidden'));
});

ok('money values never reach the change log', () => {
  const rows = env.ops.sheets['Change log'].grid.filter(r => r && (r[5] === 'Contracts' || r[5] === 'Invoices'));
  assert(rows.length > 0); rows.forEach(r => { assert(!/20000|monthly_fee/.test(r[7] + r[8])); });
});

ok('change log written', () => {
  const r = call('log', { limit: 5 }); assert(r.ok); assert(r.data.count > 5); assert.equal(r.data.rows[0].channel, 'App');
});

ok('telegram: link, agent, confirmation', () => {
  const code = env.props.OWNER_LINK_CODE;
  env.props.TG_SECRET = 'sec'; env.props.TELEGRAM_TOKEN = 't'; env.props.ANTHROPIC_API_KEY = 'k';
  const hook = (u) => C.doPost({ parameter: { tg: 'sec' }, postData: { contents: JSON.stringify(u) } });
  hook({ update_id: 1, message: { text: '/link ' + code, chat: { id: 99 }, from: { id: 99 } } });
  assert.equal(env.ops.sheets.Team.grid[1][5], '99');
  const invBefore = env.fin.sheets.Invoices.getLastRow();
  hook({ update_id: 2, message: { text: 'Ruheen posts done, and Dec invoice sent 20000', chat: { id: 99 }, from: { id: 99 } } });
  hook({ update_id: 2, message: { text: 'duplicate', chat: { id: 99 }, from: { id: 99 } } });
  const d1 = env.ops.sheets.Deliverables.grid[1]; assert.equal(d1[8], 'Done');
  assert.equal(env.fin.sheets.Invoices.getLastRow(), invBefore, 'invoice must wait for Yes');
  const pend = env.sent.filter(s => s.body.reply_markup && /Waiting for your OK/.test(s.body.text)).pop();
  assert(pend, 'confirmation message sent');
  const cb = pend.body.reply_markup.inline_keyboard[0][0].callback_data;
  hook({ update_id: 3, callback_query: { id: 'q', data: cb, from: { id: 99 }, message: { chat: { id: 99 }, message_id: 5 } } });
  assert.equal(env.fin.sheets.Invoices.getLastRow(), invBefore + 1);
  // stranger gets nothing
  const before = env.sent.length;
  hook({ update_id: 4, message: { text: 'hi', chat: { id: 7 }, from: { id: 7 } } });
  assert.equal(env.sent.length, before);
  // wrong secret
  const r = C.doPost({ parameter: { tg: 'nope' }, postData: { contents: '{}' } }); assert.equal(r.html, 'no');
});

ok('daily job sends brief with buttons', () => {
  call('create', { table: 'Deliverables', record: { client_id: 'CL-002', title: 'Late ad', service_type: 'Meta ads', due_date: '2026-12-01', assigned_to: 'TM-001' } });
  const before = env.sent.length;
  C.dailyJob();
  const msgs = env.sent.slice(before).filter(s => s.method === 'sendMessage');
  assert(msgs.some(m => /^Brief for/.test(m.body.text) && m.body.chat_id === '99'));
  assert(msgs.some(m => m.body.reply_markup));
});

console.log(pass + ' passed');
