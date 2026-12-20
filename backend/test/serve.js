// Local test server: serves the web app and runs Code.gs (with mock sheets) behind /api.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { load } = require('./harness');

const env = load();
const C = env.ctx;
const logs = []; const orig = console.log; console.log = m => logs.push(String(m)); C.setup(); console.log = orig;
const KEY = logs.find(l => /OWNER ACCESS KEY/.test(l)).split(': ').pop();
fs.writeFileSync(__dirname + '/key.txt', KEY);

const call = (action, params) => JSON.parse(C.doPost({ parameter: {}, postData: { contents: JSON.stringify({ key: KEY, action, params }) } }).s);
const t = C.today_();
const d = n => C.addDays_(t, n);
[['Ruheen Developers', 'Real estate', 'Jaipur', 'Mahendra ji', '9800000001'], ['Brajeshwar Builders', 'Real estate', 'Jaipur'], ['Puja Prime II', 'Real estate', 'Jaipur'],
 ['Swaraj Kotputli', 'Real estate', 'Kotputli'], ['Tulsi Ayurveda', 'Healthcare', 'Dehradun'], ['RITC Cybersecurity', 'IT security', 'USA']].forEach((c, i) =>
  call('create', { table: 'Clients', record: { name: c[0], industry: c[1], city: c[2], contact_name: c[3] || '', contact_phone: c[4] || '', start_date: d(-60 - i * 20), status: i === 5 ? 'Paused' : 'Active' } }));
call('create', { table: 'Projects', record: { client_id: 'CL-002', name: 'Brajeshwar Crown', location: 'Vaishali Nagar, Jaipur' } });
[['Designer', 'Graphic designer'], ['Editor', 'Video editor'], ['Coordinator', 'Social media coordinator']].forEach(m =>
  call('create', { table: 'Team', record: { name: m[0], job: m[1], role: 'Contributor' } }));
[['Graphics', 'post', 300], ['Video', 'reel', 1500], ['Shoot', 'shoot', 6000], ['Other', 'month', 18000]].forEach(r =>
  call('create', { table: 'Cost rates', record: { service_type: r[0], unit: r[1], cost_inr: r[2], effective_from: '2026-01-01' } }));
[['CL-001', 'Organic', 20000, 12], ['CL-001', 'Meta ads', 5000, 200], ['CL-002', 'Meta ads', 5000, 25], ['CL-003', 'Organic', 20000, 6], ['CL-004', 'Meta ads', 5000, 40], ['CL-005', 'Organic', 15000, 90]].forEach(c =>
  call('create', { table: 'Contracts', record: { client_id: c[0], service_type: c[1], monthly_fee_inr: c[2], start_date: '2026-07-01', renewal_date: d(c[3]), included_units: c[1] === 'Organic' ? '12 posts, 4 reels' : 'Ad management' } }));
const dl = (client, svc, title, q, due, who, status) => call('create', { table: 'Deliverables', record: { client_id: client, service_type: svc, title, quantity: q, due_date: due, assigned_to: who, status: status || 'Planned' } });
dl('CL-001', 'Graphics', 'December carousel set', 4, d(-2), 'TM-002', 'In progress');
dl('CL-001', 'Video', 'Site walkthrough reel', 1, d(1), 'TM-003');
dl('CL-002', 'Meta ads', 'New lead form campaign', 1, d(3), 'TM-001');
dl('CL-003', 'Graphics', 'Possession offer posts', 6, d(5), 'TM-002', 'Review');
dl('CL-005', 'Video', 'Doctor explainer reel', 2, d(-1), 'TM-003');
dl('CL-004', 'Shoot', 'Show flat shoot', 1, d(12), 'TM-001');
dl('CL-001', 'Graphics', 'Festive posts', 8, d(-6), 'TM-002', 'Done');
dl('CL-003', 'Video', 'Testimonial reel', 2, d(-4), 'TM-003', 'Done');
dl('CL-005', 'Graphics', 'Monthly posts', 10, d(-8), 'TM-002', 'Done');
call('create', { table: 'Reminders', record: { client_id: 'CL-004', text: 'Ask Swaraj for January offer details', due_date: d(0) } });
call('create', { table: 'Invoices', record: { client_id: 'CL-001', period: t.slice(0, 7), amount_inr: 25000, issued_date: d(-10), due_date: d(-3), status: 'Sent' } });
call('create', { table: 'Invoices', record: { client_id: 'CL-003', period: t.slice(0, 7), amount_inr: 20000, issued_date: d(-5), due_date: d(5), status: 'Sent' } });
call('create', { table: 'Expenses', record: { client_id: 'CL-004', description: 'Drone for shoot', amount_inr: 3500, date: d(-2), paid_to: 'Vendor' } });

['07','08','09','10','11'].forEach((mm, i) => { ['CL-001','CL-002','CL-003','CL-004','CL-005'].forEach((c, j) => { if ((i + j) % 4 !== 3) call('record_payment', { client_id: c, month: t.slice(0,4) + '-' + mm, status: 'Paid', paid_date: t.slice(0,4) + '-' + mm + '-10' }); }); });
call('record_payment', { client_id: 'CL-002', month: t.slice(0, 7), status: 'Paid' });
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
