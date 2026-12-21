/* ---------- access keys (Admin only) ---------- */

function newKey_() { return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''); }

function apiCreateKey_(actor, p) {
  needAdmin_(actor);
  var m = memberById_(p.member_id);
  if (!m) fail_('not_found', 'No team member ' + p.member_id);
  var key = newKey_();
  props_().setProperty('key_' + sha256_(key), JSON.stringify({ member_id: m.member_id, label: p.label || m.name, created: nowIso_(), tail: key.slice(-6) }));
  log_(actor, p._channel, 'create_key', 'Team', m.member_id, null, { label: p.label || m.name });
  var app = prop_('APP_URL');
  return { member_id: m.member_id, key: key, sign_in_link: app ? app + (app.indexOf('?') < 0 ? '?' : '&') + 'k=' + key : '', note: 'Shown once. Send it privately.' };
}

function apiListKeys_(actor) {
  needAdmin_(actor);
  var all = props_().getProperties(), out = [];
  for (var k in all) if (k.indexOf('key_') === 0) {
    var v = JSON.parse(all[k]);
    out.push({ key_id: k.slice(4, 16), member_id: v.member_id, label: v.label, created: v.created, ends_with: v.tail });
  }
  return out;
}

function apiRevokeKey_(actor, p) {
  needAdmin_(actor);
  var all = props_().getProperties(), gone = 0;
  for (var k in all) if (k.indexOf('key_' + p.key_id) === 0 && p.key_id && p.key_id.length >= 8) { props_().deleteProperty(k); gone++; }
  if (!gone) fail_('not_found', 'No key with id ' + p.key_id);
  log_(actor, p._channel, 'revoke_key', 'Team', p.key_id, null, null);
  return { revoked: gone };
}

/* ---------- web entry points ---------- */

function apiMeta_(actor) {
  var tables = {};
  for (var book in SCHEMA.books) for (var t in SCHEMA.books[book]) if (canRead_(actor, t)) tables[t] = SCHEMA.books[book][t];
  return { lists: SCHEMA.lists, tables: tables, app_url: prop_('APP_URL'), anchor_monthly_inr: ANCHOR_MONTHLY_INR, grace_days: graceDays_(),
    team: readRows_('Team').filter(function (m) { return m.active === 'Yes'; }).map(function (m) { return { member_id: m.member_id, name: m.name, role: normRole_(m.role), job: m.job }; }) };
}

// Everything the app needs to open, in one call.
function apiStart_(actor) {
  return { me: actor, meta: apiMeta_(actor), clients: canRead_(actor, 'Clients') ? apiList_(actor, { table: 'Clients', limit: 2000 }).rows : [], team: apiList_(actor, { table: 'Team' }).rows };
}

var ACTIONS = {
  start: apiStart_,
  whoami: function (a) { return a; },
  meta: apiMeta_,
  list: apiList_, get: apiGet_, create: apiCreate_, update: apiUpdate_, archive: apiArchive_, delete: apiDelete_,
  dashboard: apiDashboard_, clients: apiClients_, client: apiClient_, fees: apiFees_, record_payment: apiRecordPayment_,
  tasks: apiTasks_, deliver: apiDeliver_, costs: apiCosts_, calendar: apiCalendar_, summary: apiSummary_,
  edit_period: contractAction_('edit_period'), decline_period: contractAction_('decline_period'),
  end_service: contractAction_('end_service'), restart_service: contractAction_('restart_service'),
  meetings: apiMeetings_, close_meeting: apiCloseMeeting_,
  approvals: apiApprovals_, decide: apiDecide_,
  invoice: function (a, p) { return apiInvoice_(a, p); },
  run_rules: function (a) { needAdmin_(a); return withLock_(function () { var r = runRules_(); return { created: r.created, turned_overdue: r.turned_overdue.length }; }); },
  log: function (a, p) { return apiList_(a, { table: 'Change log', limit: p.limit || 100 }); },
  create_key: apiCreateKey_, list_keys: apiListKeys_, revoke_key: apiRevokeKey_
};

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  return json_({ ok: true, service: 'Lighthouseworx Dashboard data link', version: 2, time: nowIso_(),
    how: 'POST JSON {action, params, key}. See API.md.' });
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
    if (isTele_(actor) && !TELE_ACTIONS[action]) fail_('forbidden', 'A Telecaller can only book meetings and see the meeting calendar');
    params._channel = ['App', 'API', 'Claude', 'Agent'].indexOf(channel) >= 0 ? channel : 'API';
    return { ok: true, data: fn(actor, params) };
  } catch (err) {
    return { ok: false, error: err.code || 'error', message: String(err.message || err) };
  }
}
