/* ---------- Telegram ---------- */

function tgApi_(method, payload) {
  var token = prop_('TELEGRAM_TOKEN');
  if (!token) throw new Error('TELEGRAM_TOKEN is not set in Script Properties');
  var res = UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/' + method, {
    method: 'post', contentType: 'application/json', payload: JSON.stringify(payload), muteHttpExceptions: true
  });
  var out = JSON.parse(res.getContentText());
  if (!out.ok) console.warn('Telegram ' + method + ' failed: ' + res.getContentText());
  return out;
}

function tgSend_(chatId, text, buttons) {
  var msg = { chat_id: chatId, text: String(text).slice(0, 4000), disable_web_page_preview: true };
  if (buttons && buttons.length) msg.reply_markup = { inline_keyboard: buttons };
  return tgApi_('sendMessage', msg);
}

function memberByTelegram_(tgId) {
  return readRows_('Team').filter(function (m) { return String(m.telegram_id) === String(tgId) && m.active === 'Yes'; })[0];
}

// Telegram posts updates here. HtmlService answers with a plain 200, which Telegram expects.
function handleTelegramWebhook_(e) {
  if (e.parameter.tg !== props_().getProperty('TG_SECRET')) return HtmlService.createHtmlOutput('no');
  try {
    var update = JSON.parse(e.postData.contents);
    handleUpdate_(update);
  } catch (err) { console.error('telegram update failed: ' + (err.stack || err)); }
  return HtmlService.createHtmlOutput('ok');
}

function handleUpdate_(update) {
  var cache = CacheService.getScriptCache();
  var seen = 'upd_' + update.update_id;
  if (cache.get(seen)) return; // Telegram can deliver the same update twice
  cache.put(seen, '1', 21600);
  if (update.callback_query) return handleCallback_(update.callback_query);
  var msg = update.message;
  if (!msg || !msg.text) {
    if (msg && msg.chat) tgSend_(msg.chat.id, 'I can read text messages for now. Voice notes come later.');
    return;
  }
  var text = msg.text.trim(), chatId = msg.chat.id, fromId = msg.from.id;

  if (/^\/myid/.test(text)) return tgSend_(chatId, 'Your Telegram ID is ' + fromId + '. Send it to Anurag to get access.');
  if (/^\/link\s+/.test(text)) return linkOwner_(chatId, fromId, text.split(/\s+/)[1]);

  var member = memberByTelegram_(fromId);
  if (!member) return; // unknown people get no reply
  var actor = actorFromMember_(member, { finance: member.role === 'Owner' });

  if (/^\/(start|help)/.test(text)) return tgSend_(chatId, helpText_(actor));
  if (/^\/today/.test(text)) return tgSend_(chatId, briefText_(actor));
  if (/^\/reset/.test(text)) { cache.remove('hist_' + chatId); return tgSend_(chatId, 'Conversation cleared.'); }
  runAgent_(actor, chatId, text);
}

function linkOwner_(chatId, fromId, code) {
  var want = props_().getProperty('OWNER_LINK_CODE');
  if (!want || code !== want) return tgSend_(chatId, 'That link code is not valid.');
  var owner = readRows_('Team').filter(function (m) { return m.role === 'Owner'; })[0];
  if (!owner) return tgSend_(chatId, 'No Owner row in the Team tab yet. Run setup() first.');
  var actor = actorFromMember_(owner, { finance: true });
  apiUpdate_(actor, { table: 'Team', id: owner.member_id, changes: { telegram_id: String(fromId) }, _channel: 'Telegram' });
  props_().deleteProperty('OWNER_LINK_CODE');
  tgSend_(chatId, 'Linked. Hi ' + owner.name + ', this bot now answers only you (and team members you add).\n\n' + helpText_(actor));
}

function helpText_(actor) {
  return 'Tell me what happened or ask a question, in plain words. For example:\n' +
    '- Ruheen\'s 3 reels are done\n- Add 12 posts for Brajeshwar due 2027-01-31, assign to the designer\n' +
    (isOwner_(actor) ? '- December invoice sent to Swaraj, 20000\n- What is my margin on Puja Prime this month?\n' : '') +
    '- What is overdue?\n\nCommands: /today for the brief, /reset to start a fresh conversation, /myid for your Telegram ID.';
}

function handleCallback_(q) {
  var member = memberByTelegram_(q.from.id);
  tgApi_('answerCallbackQuery', { callback_query_id: q.id });
  if (!member) return;
  var actor = actorFromMember_(member, { finance: member.role === 'Owner' });
  var chatId = q.message.chat.id, parts = String(q.data).split(':'), kind = parts[0], arg = parts[1];
  var clearButtons = function () { tgApi_('editMessageReplyMarkup', { chat_id: chatId, message_id: q.message.message_id, reply_markup: { inline_keyboard: [] } }); };
  try {
    if (kind === 'ok' || kind === 'no') {
      var cache = CacheService.getScriptCache();
      var raw = cache.get('pend_' + arg);
      clearButtons();
      if (!raw) return tgSend_(chatId, 'That request expired. Send it again.');
      cache.remove('pend_' + arg);
      if (kind === 'no') return tgSend_(chatId, 'Cancelled, nothing changed.');
      var ops = JSON.parse(raw), lines = [];
      ops.forEach(function (op) {
        try { lines.push('Done: ' + describeResult_(op.tool, runTool_(actor, op.tool, op.input, true))); }
        catch (err) { lines.push('Failed: ' + op.summary + ' (' + err.message + ')'); }
      });
      return tgSend_(chatId, lines.join('\n'));
    }
    if (kind === 'done') {
      var d = apiUpdate_(actor, { table: 'Deliverables', id: arg, changes: { status: 'Done' }, _channel: 'Telegram' });
      return tgSend_(chatId, 'Marked done: ' + d.title + ' [' + d.deliverable_id + ']');
    }
    if (kind === 'snz') {
      var table = arg.indexOf('RM-') === 0 ? 'Reminders' : 'Deliverables';
      var cur = apiGet_(actor, { table: table, id: arg });
      var changes = { due_date: addDays_(today_() > cur.due_date ? today_() : cur.due_date, 1) };
      if (table === 'Reminders') changes.status = 'Snoozed';
      apiUpdate_(actor, { table: table, id: arg, changes: changes, _channel: 'Telegram' });
      return tgSend_(chatId, 'Moved ' + arg + ' to ' + changes.due_date + '.');
    }
    if (kind === 'rdone') {
      apiUpdate_(actor, { table: 'Reminders', id: arg, changes: { status: 'Done' }, _channel: 'Telegram' });
      return tgSend_(chatId, 'Reminder ' + arg + ' closed.');
    }
  } catch (err) { tgSend_(chatId, 'Could not do that: ' + err.message); }
}

/* ---------- the agent (Claude API with tools) ---------- */

var AGENT_TOOLS = [
  { name: 'list_records', description: 'List rows of a table, optionally filtered by exact column values (a value may be a list of allowed values) or by a search word.',
    input_schema: { type: 'object', properties: { table: { type: 'string' }, filter: { type: 'object' }, search: { type: 'string' }, limit: { type: 'integer' } }, required: ['table'] } },
  { name: 'get_record', description: 'Get one row by its ID.',
    input_schema: { type: 'object', properties: { table: { type: 'string' }, id: { type: 'string' } }, required: ['table', 'id'] } },
  { name: 'create_record', description: 'Add a row. Leave the ID out: it is assigned. Use IDs for links (client_id, assigned_to).',
    input_schema: { type: 'object', properties: { table: { type: 'string' }, record: { type: 'object' } }, required: ['table', 'record'] } },
  { name: 'update_record', description: 'Change some columns of one row. Only send the columns that change.',
    input_schema: { type: 'object', properties: { table: { type: 'string' }, id: { type: 'string' }, changes: { type: 'object' } }, required: ['table', 'id', 'changes'] } },
  { name: 'archive_record', description: 'Archive a row (sets it to Ended, Archived or Cancelled). Nothing is deleted.',
    input_schema: { type: 'object', properties: { table: { type: 'string' }, id: { type: 'string' } }, required: ['table', 'id'] } },
  { name: 'delete_record', description: 'Delete a wrongly entered Deliverable or Reminder for good. Only for entries made by mistake; use archive_record for finished or cancelled work.',
    input_schema: { type: 'object', properties: { table: { type: 'string' }, id: { type: 'string' } }, required: ['table', 'id'] } },
  { name: 'record_payment', description: 'Mark a client\'s fee for a month as collected (status Paid) or billed (status Sent). Creates or updates the invoice. Amount defaults to what is still due. Owner only.',
    input_schema: { type: 'object', properties: { client_id: { type: 'string' }, month: { type: 'string' }, status: { type: 'string', enum: ['Paid', 'Sent'] }, amount_inr: { type: 'number' }, paid_date: { type: 'string' } }, required: ['client_id', 'month'] } },
  { name: 'fees_calendar', description: 'Fee potential, collected and pending per month for a year, with an optional client or service filter, and the per-client lines for one month.',
    input_schema: { type: 'object', properties: { year: { type: 'string' }, month: { type: 'string' }, client_id: { type: 'string' }, service_type: { type: 'string' } } } },
  { name: 'year_report', description: 'Year to date: fees collected, pending, most profitable client, margins per client, work done. Owner only.',
    input_schema: { type: 'object', properties: { year: { type: 'string' } } } },
  { name: 'spend_report', description: 'Where money is spent this year: cost by type, service, person or vendor, client and month. Owner only.',
    input_schema: { type: 'object', properties: { year: { type: 'string' }, client_id: { type: 'string' } } } },
  { name: 'today_summary', description: 'Overdue and upcoming deliverables, reminders, renewals and unpaid invoices.',
    input_schema: { type: 'object', properties: {} } },
  { name: 'money_summary', description: 'Fees, costs and margin per client and per service for a month (YYYY-MM). Owner only.',
    input_schema: { type: 'object', properties: { month: { type: 'string' } } } }
];

var WRITE_TOOLS = { create_record: 1, update_record: 1, archive_record: 1, delete_record: 1, record_payment: 1 };

function needsConfirm_(tool, input, writesSoFar) {
  if (!WRITE_TOOLS[tool]) return false;
  if (tool === 'archive_record' || tool === 'delete_record' || tool === 'record_payment') return true;
  try { if (isFinance_(input.table)) return true; } catch (e) { return true; }
  if (input.table === 'Team' || input.table === 'Clients' && tool === 'update_record' && input.changes && input.changes.status) return true;
  return writesSoFar >= 5;
}

function runTool_(actor, tool, input, confirmed) {
  input = input || {};
  var p = { table: input.table, id: input.id, record: input.record, changes: input.changes, filter: input.filter,
    search: input.search, limit: input.limit || 50, month: input.month, _channel: 'Telegram' };
  switch (tool) {
    case 'list_records': return apiList_(actor, p);
    case 'get_record': return apiGet_(actor, p);
    case 'create_record': return apiCreate_(actor, p);
    case 'update_record': return apiUpdate_(actor, p);
    case 'archive_record': return apiArchive_(actor, p);
    case 'delete_record': return apiDelete_(actor, p);
    case 'record_payment': return apiRecordPayment_(actor, { client_id: input.client_id, month: input.month, status: input.status, amount_inr: input.amount_inr, paid_date: input.paid_date, _channel: 'Telegram' });
    case 'fees_calendar': return apiFeesCalendar_(actor, { year: input.year, month: input.month, client_id: input.client_id, service_type: input.service_type });
    case 'year_report': return apiReports_(actor, { year: input.year });
    case 'spend_report': return apiSpend_(actor, { year: input.year, client_id: input.client_id });
    case 'today_summary': return apiSummary_(actor, p);
    case 'money_summary': return apiFinanceSummary_(actor, p);
  }
  fail_('unknown_tool', tool);
}

function describeOp_(tool, input) {
  if (tool === 'create_record') return 'Add to ' + input.table + ': ' + JSON.stringify(input.record);
  if (tool === 'update_record') return 'Change ' + input.table + ' ' + input.id + ': ' + JSON.stringify(input.changes);
  if (tool === 'archive_record') return 'Archive ' + input.table + ' ' + input.id;
  if (tool === 'delete_record') return 'DELETE ' + input.table + ' ' + input.id + ' (permanent)';
  if (tool === 'record_payment') return 'Mark ' + input.client_id + ' ' + input.month + ' as ' + (input.status === 'Sent' ? 'billed' : 'collected') + (input.amount_inr ? ' for ' + inr_(input.amount_inr) : '');
  return tool;
}

function describeResult_(tool, rec) {
  if (!rec || typeof rec !== 'object') return String(rec);
  var keys = Object.keys(rec);
  return keys.slice(0, 5).map(function (k) { return k + '=' + rec[k]; }).join(', ');
}

function agentSystem_(actor) {
  var tables = [];
  for (var book in SCHEMA.books) for (var t in SCHEMA.books[book]) {
    if (!canRead_(actor, t)) continue;
    tables.push(t + ' (' + book + '): ' + SCHEMA.books[book][t].columns.map(function (c) { return c[0] + ':' + c[1]; }).join(', '));
  }
  var lists = Object.keys(SCHEMA.lists).map(function (k) { return k + ' = ' + SCHEMA.lists[k].join(' | '); });
  var clients = readRows_('Clients').filter(function (c) { return c.status !== 'Ended'; })
    .map(function (c) { return c.client_id + ' ' + c.name + ' (' + c.status + ')'; });
  var projects = readRows_('Projects').filter(function (p) { return p.status !== 'Ended'; })
    .map(function (p) { return p.project_id + ' ' + p.name + ' -> ' + p.client_id; });
  var team = readRows_('Team').filter(function (m) { return m.active === 'Yes'; })
    .map(function (m) { return m.member_id + ' ' + m.name + ' (' + (m.job || m.role) + ')'; });
  return [
    'You are the operations assistant for Lighthouseworx Digital, a marketing agency in India run by Anurag.',
    'You talk to ' + actor.name + ' (' + actor.member_id + ', role ' + actor.role + ') on Telegram. Today is ' + today_() + ' (IST).',
    'You read and change the agency\'s records only through the tools. Never invent figures, IDs or dates; look them up.',
    'Turn what the person says into record changes. Match clients and projects by name to their IDs below. ',
    'Relative dates ("Friday", "end of month") become YYYY-MM-DD. Amounts are whole rupees. "Done" means status Done.',
    'If a name matches more than one record, or a needed detail is missing, ask one short question instead of guessing.',
    'Some changes (money, archiving, team, many changes at once) are held for a Yes tap; the tool result will say so. Tell the person briefly what is waiting.',
    'Reply in short plain text for a phone screen: what you changed (with IDs) or the answer. No markdown tables, no headings.',
    'Tables and columns you can use:', tables.join('\n'),
    'Allowed values:', lists.join('\n'),
    'Clients: ' + (clients.join('; ') || 'none yet'),
    'Projects: ' + (projects.join('; ') || 'none yet'),
    'Team: ' + (team.join('; ') || 'none yet')
  ].join('\n');
}

function claude_(system, messages) {
  var key = prop_('ANTHROPIC_API_KEY');
  if (!key) throw new Error('ANTHROPIC_API_KEY is not set in Script Properties');
  var res = UrlFetchApp.fetch('https://api.anthropic.com/v1/messages', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    payload: JSON.stringify({ model: prop_('CLAUDE_MODEL') || DEFAULT_MODEL, max_tokens: 1500, system: system, tools: AGENT_TOOLS, messages: messages })
  });
  var code = res.getResponseCode(), body = JSON.parse(res.getContentText());
  if (code !== 200) throw new Error('Claude API ' + code + ': ' + (body.error && body.error.message || res.getContentText()));
  return body;
}

function runAgent_(actor, chatId, text) {
  var cache = CacheService.getScriptCache();
  var hist = JSON.parse(cache.get('hist_' + chatId) || '[]');
  var messages = hist.concat([{ role: 'user', content: text }]);
  var system = agentSystem_(actor);
  var pending = [], writes = 0, finalText = '';
  tgApi_('sendChatAction', { chat_id: chatId, action: 'typing' });
  try {
    for (var turn = 0; turn < 8; turn++) {
      var resp = claude_(system, messages);
      messages.push({ role: 'assistant', content: resp.content });
      var uses = resp.content.filter(function (b) { return b.type === 'tool_use'; });
      finalText = resp.content.filter(function (b) { return b.type === 'text'; }).map(function (b) { return b.text; }).join('\n').trim();
      if (resp.stop_reason !== 'tool_use' || !uses.length) break;
      var results = uses.map(function (u) {
        var out;
        if (needsConfirm_(u.name, u.input, writes)) {
          pending.push({ tool: u.name, input: u.input, summary: describeOp_(u.name, u.input) });
          out = { held_for_confirmation: true, note: 'Not done yet. It runs only after ' + actor.name + ' taps Yes.' };
        } else {
          try { out = runTool_(actor, u.name, u.input); if (WRITE_TOOLS[u.name]) writes++; }
          catch (err) { out = { error: err.code || 'error', message: String(err.message || err) }; }
        }
        var s = JSON.stringify(out);
        if (s.length > 12000) s = s.slice(0, 12000) + '... (cut; narrow the filter)';
        return { type: 'tool_result', tool_use_id: u.id, content: s };
      });
      messages.push({ role: 'user', content: results });
    }
  } catch (err) {
    console.error(err.stack || err);
    return tgSend_(chatId, 'Sorry, something went wrong: ' + err.message);
  }
  if (finalText) tgSend_(chatId, finalText);
  if (pending.length) {
    var id = Utilities.getUuid().slice(0, 8);
    cache.put('pend_' + id, JSON.stringify(pending), 3600);
    tgSend_(chatId, 'Waiting for your OK:\n' + pending.map(function (p, i) { return (i + 1) + '. ' + p.summary; }).join('\n'),
      [[{ text: 'Yes, do it', callback_data: 'ok:' + id }, { text: 'No', callback_data: 'no:' + id }]]);
  }
  // keep a short text-only memory so "mark it done" works on the next message
  var keep = hist.concat([{ role: 'user', content: text }, { role: 'assistant', content: finalText || '(done)' }]).slice(-10);
  cache.put('hist_' + chatId, JSON.stringify(keep), 21600);
}

/* ---------- connecting Telegram ---------- */

// Run once after deploying the web app (and again after each new deployment URL).
function connectTelegram() {
  var url = props_().getProperty('WEBAPP_URL') || ScriptApp.getService().getUrl();
  if (!url || !/\/exec$/.test(url)) throw new Error('Set WEBAPP_URL in Script Properties to the web app address that ends in /exec');
  var secret = props_().getProperty('TG_SECRET');
  if (!secret) { secret = newKey_().slice(0, 32); props_().setProperty('TG_SECRET', secret); }
  var out = tgApi_('setWebhook', { url: url + '?tg=' + secret, allowed_updates: ['message', 'callback_query'], drop_pending_updates: true });
  console.log(JSON.stringify(out));
  console.log(JSON.stringify(tgApi_('getWebhookInfo', {})));
}

// Fallback if the webhook shows errors: check Telegram every minute instead.
function usePollingInstead() {
  tgApi_('deleteWebhook', { drop_pending_updates: false });
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'pollTelegram') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('pollTelegram').timeBased().everyMinutes(1).create();
  console.log('Polling every minute. Run connectTelegram() to go back to the webhook.');
}

function pollTelegram() {
  var offset = Number(props_().getProperty('TG_OFFSET') || 0);
  var out = tgApi_('getUpdates', { offset: offset, timeout: 0, allowed_updates: ['message', 'callback_query'] });
  (out.result || []).forEach(function (u) {
    props_().setProperty('TG_OFFSET', String(u.update_id + 1));
    try { handleUpdate_(u); } catch (err) { console.error(err.stack || err); }
  });
}
