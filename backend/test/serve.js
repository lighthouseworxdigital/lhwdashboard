// Local test server: serves the web app and runs Code.gs (with mock sheets) behind /api.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { load } = require('./harness');

const env = load();
const C = env.ctx;
const logs = []; const orig = console.log; console.log = m => logs.push(String(m)); C.setup(); console.log = orig;
const KEY = logs.find(l => /OWNER ACCESS KEY/.test(l)).split(': ').pop();
// Mock keys go to test/shots (gitignored), never key.txt, which holds the live key.
fs.mkdirSync(__dirname + '/shots', { recursive: true });

const call = (action, params, key = KEY) => { const r = JSON.parse(C.doPost({ parameter: {}, postData: { contents: JSON.stringify({ key, action, params }) } }).s); if (!r.ok) console.error(action, r); return r.data; };
const t = C.today_();
const d = n => C.addDays_(t, n);
const m0 = t.slice(0, 7), mStart = n => C.monthAdd_(m0, n) + '-01';

[['Riya Sharma', 'Salesperson', 'Sales'], ['Karan Mehta', 'Salesperson', 'Sales'], ['Dev', 'Service Team', 'Graphic designer'], ['Neha', 'Service Team', 'Video editor'], ['Pooja', 'Telecaller', 'Telecaller']].forEach(m =>
  call('create', { table: 'Team', record: { name: m[0], role: m[1], job: m[2] } }));
const keys = { admin: KEY, sales: call('create_key', { member_id: 'TM-002' }).key, service: call('create_key', { member_id: 'TM-004' }).key, tele: call('create_key', { member_id: 'TM-006' }).key };
fs.writeFileSync(__dirname + '/shots/keys.json', JSON.stringify(keys));

const clients = [
  ['Ruheen Developers', '9800000001', 'Mahendra ji', 'Jaipur', 'Real estate', 'TM-002'],
  ['Brajeshwar Builders', '9800000002', 'Amit', 'Jaipur', 'Real estate', 'TM-002'],
  ['Puja Prime II', '9800000003', '', 'Jaipur', 'Real estate', 'TM-003'],
  ['Swaraj Kotputli', '9800000004', '', 'Kotputli', 'Real estate', 'TM-003'],
  ['Tulsi Ayurveda', '9800000005', 'Dr. Rawat', 'Dehradun', 'Healthcare', 'TM-002'],
  ['Café Mocha', '9800000006', '', 'Jaipur', 'Food', 'TM-003']];
clients.forEach(c => call('create', { table: 'Clients', record: { name: c[0], phone: c[1], contact_name: c[2], city: c[3], industry: c[4], salesperson: c[5], start_date: mStart(-14) } }));

// [client, service, contract, amount, units, unit, start offset (months), campaign, assignee]
[['CL-001', 'Organic branding', 'Monthly', 20000, 12, 'post', -13, '', 'TM-004'],
 ['CL-001', 'Meta ads', 'Quarterly', 30000, 0, '', -12, '', ''],
 ['CL-001', 'Video reels', 'Monthly', 12000, 4, 'reel', -5, '', 'TM-005'],
 ['CL-002', 'Meta ads', 'Monthly', 15000, 0, '', -11, 'Crown', ''],
 ['CL-002', 'Model shoot', 'Six-monthly', 36000, 1, 'shoot', -6, 'Crown', 'TM-005'],
 ['CL-003', 'Organic branding', 'Monthly', 18000, 10, 'post', -9, '', 'TM-004'],
 ['CL-004', 'Graphics', 'Monthly', 6000, 8, 'post', -4, '', 'TM-004'],
 ['CL-005', 'Personal branding', 'Yearly', 96000, 0, '', -3, '', ''],
 ['CL-006', 'Graphics', 'Monthly', 5000, 6, 'post', -2, '', 'TM-004']].forEach(s =>
  call('create', { table: 'Services', record: { client_id: s[0], service: s[1], contract_type: s[2], amount_inr: s[3], included_units: s[4] || '', unit: s[5], start_date: mStart(s[6]), campaign: s[7] } }));

// Pay most past periods on time, leave a few unpaid or part paid.
const bp = call('list', { table: 'Billing periods', limit: 5000 }).rows;
bp.forEach((b, i) => {
  if (b.due_date > t) return;
  const cur = b.due_date.slice(0, 7) === m0;
  if (cur && i % 2) return;
  if (!cur && i % 9 === 4) return;
  const amt = !cur && i % 11 === 3 ? Math.round(b.amount_inr / 2) : b.amount_inr;
  call('record_payment', { billing_id: b.billing_id, amount_inr: amt, date: C.addDays_(b.due_date, 3 + (i % 5)), method: i % 3 ? 'UPI' : 'Bank' });
});
// Tasks: assign and deliver most of the past
call('list', { table: 'Tasks', limit: 5000 }).rows.forEach((tk, i) => {
  const ch = { assigned_to: /Video|Model/.test(tk.type) ? 'TM-005' : 'TM-004' };
  if (tk.end_date < t) ch.delivered_qty = i % 7 === 2 ? Math.max(tk.package_qty - 2, 0) : tk.package_qty;
  else ch.delivered_qty = Math.floor(tk.package_qty / 2);
  call('update', { table: 'Tasks', id: tk.task_id, changes: ch });
});
call('create', { table: 'Tasks', record: { client_id: 'CL-004', type: 'Video shoot', title: 'Show flat shoot', package_qty: 1, start_date: d(-6), end_date: d(-1), assigned_to: 'TM-005' } });

[['Salaries', 'Team salaries', 'Monthly', 38000, mStart(-12), 'Yes'], ['Rent', 'Office rent', 'Monthly', 12000, mStart(-12), 'Yes'], ['Software', 'Adobe Creative Cloud', 'Yearly', 54000, mStart(-8), 'Yes'],
 ['Software', 'Canva Pro', 'Yearly', 12000, mStart(-3), 'No'], ['Freelancers', 'Reel editor (freelance)', 'Monthly', 15000, mStart(-5), 'Yes'], ['Equipment', 'Drone for shoot', 'One-time', 3500, d(-2), 'No'], ['Travel', 'Kotputli site visit', 'One-time', 2400, d(-9), 'No']].forEach(c =>
  call('create', { table: 'Costs', record: { category: c[0], particular: c[1], billing_cycle: c[2], amount_inr: c[3], bill_date: c[4], repeat: c[5], client_id: c[1] === 'Drone for shoot' ? 'CL-004' : '' } }));
[['Graphics', 'post', 300], ['Organic branding', 'post', 350], ['Video reels', 'reel', 1500], ['Model shoot', 'shoot', 9000]].forEach(r =>
  call('create', { table: 'Cost rates', record: { service: r[0], unit: r[1], cost_inr: r[2], effective_from: mStart(-14) } }));

call('create', { table: 'Reminders', record: { client_id: 'CL-004', text: 'Ask Swaraj for January offer details', due_date: t } });
call('create', { table: 'Reminders', record: { client_id: 'CL-002', text: 'Share Crown shoot moodboard', due_date: d(2) } });

[['Pink City Dental', 0, '11:00', 'TM-001', 'Meta ads'], ['Aravali Resorts', 0, '16:30', 'TM-002', 'Video reels'], ['Marwar Homes', 1, '12:00', 'TM-001', 'Organic branding'],
 ['Sanganer Prints', 1, '15:00', 'TM-001', ''], ['Hawa Cafe', 1, '17:30', 'TM-001', ''], ['Kota Classes', 1, '18:30', 'TM-003', ''], ['Amer Jewels', -3, '13:00', 'TM-001', 'Graphics'], ['Ajmer Motors', -5, '10:30', 'TM-002', '']].forEach(x =>
  call('create', { table: 'Meetings', record: { name: x[0], date: d(x[1]), time: x[2], salesperson: x[3], interest: x[4], phone: '9811100000', contact_name: 'Mr. Jain', place: 'MI Road, Jaipur' } }));
call('update', { table: 'Meetings', id: 'MT-0007', changes: { status: 'Follow-up', outcome: 'Wants a quote for 12 posts' } });
call('update', { table: 'Meetings', id: 'MT-0008', changes: { status: 'No-show' } });

// Salesperson requests waiting for approval
call('create', { table: 'Clients', record: { name: 'Shree Jewellers', phone: '9800000007', city: 'Jaipur', industry: 'Retail' } }, keys.sales);
call('update', { table: 'Services', id: 'SV-004', changes: { amount_inr: 18000 } }, keys.sales);
call('create', { table: 'Services', record: { client_id: 'CL-005', service: 'Video shoot', amount_inr: 25000, start_date: mStart(1) } }, keys.sales);
console.log('seeded: keys in test/shots/keys.json');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
http.createServer((req, res) => {
  if (req.method === 'POST' && req.url.startsWith('/api')) {
    let b = ''; req.on('data', c => b += c); req.on('end', () => {
      const out = C.doPost({ parameter: {}, postData: { contents: b } });
      res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(out.s);
    }); return;
  }
  let p = req.url.split('?')[0]; if (p === '/') p = '/index.html';
  if (p === '/config.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }); return res.end("window.LWX_CONFIG={API_URL:'http://localhost:8765/api'};"); }
  const f = path.join(__dirname, '../..', p);
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'text/plain' }); fs.createReadStream(f).pipe(res);
}).listen(8765, () => console.log('serving on 8765'));
