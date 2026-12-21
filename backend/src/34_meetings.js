/* ---------- meetings: booked by the telecaller, held by a salesperson or Admin, closed into clients ---------- */

var MEETING_MINUTES_DEFAULT = 60;

function minutesOf_(hhmm) { return Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5)); }

// A salesperson sees the meetings they hold or booked; Admin and Telecaller see the whole calendar.
function meetingVisible_(actor, r) {
  if (isAdmin_(actor) || isTele_(actor)) return true;
  return isSales_(actor) && (r.salesperson === actor.member_id || r.scheduled_by === actor.member_id);
}

function checkMeeting_(before, rec) {
  if (!rec.name) fail_('bad_value', 'Say who the meeting is with (name)');
  if (!rec.date || !rec.time) fail_('bad_value', 'A meeting needs a date and a time');
  if (!rec.salesperson) fail_('bad_value', 'Pick who takes the meeting');
  var mins = Number(rec.duration_min);
  if (!(mins >= 5 && mins <= 600)) fail_('bad_value', 'duration_min must be between 5 and 600');
  var was = before ? before.status : '';
  // closing makes a client, so it only happens through close_meeting
  if (was !== rec.status && (was === 'Closed' || rec.status === 'Closed'))
    fail_('bad_value', was === 'Closed' ? 'This meeting is closed and its client is on the dashboard' : 'Use close_meeting to close a meeting into a client');
  if (!before || before.salesperson !== rec.salesperson) {
    var m = memberById_(rec.salesperson), role = m && normRole_(m.role);
    if (!m || m.active !== 'Yes' || (role !== ROLES.ADMIN && role !== ROLES.SALES)) fail_('bad_value', 'Meetings are taken by an active Salesperson or Admin');
  }
  var moved = !before || ['date', 'time', 'duration_min', 'salesperson', 'status'].some(function (k) { return String(before[k]) !== String(rec[k]); });
  if (rec.status !== 'Scheduled' || !moved) return;
  var from = minutesOf_(rec.time), to = from + mins;
  var clash = readRows_('Meetings').filter(function (x) {
    if (x.status !== 'Scheduled' || x.meeting_id === rec.meeting_id || x.salesperson !== rec.salesperson || x.date !== rec.date) return false;
    var a = minutesOf_(x.time);
    return a < to && from < a + (Number(x.duration_min) || MEETING_MINUTES_DEFAULT);
  })[0];
  if (clash) fail_('busy_slot', memberById_(rec.salesperson).name + ' already has a meeting at ' + clash.time + ' for ' + clash.duration_min + ' min with ' + clash.name);
}

// Booking needs no approval: no money or client record is involved yet.
function createMeeting_(actor, rec, channel) {
  if (!isAdmin_(actor)) {
    if (isSales_(actor) && rec.salesperson !== actor.member_id) fail_('forbidden', 'You can book meetings for yourself only');
    if (isTele_(actor) && rec.date + ' ' + rec.time < nowIso_().slice(0, 16).replace('T', ' ')) fail_('bad_value', 'That time has already passed');
    rec.status = 'Scheduled'; rec.outcome = '';
    checkMeeting_(null, rec); // again, now that it counts as Scheduled
  }
  rec.client_id = ''; rec.scheduled_by = actor.member_id;
  return viewOf_(actor, 'Meetings', commitCreate_(actor, 'Meetings', rec, channel));
}

function checkMeetingChange_(actor, before, changed) {
  if (changed.client_id !== undefined || changed.scheduled_by !== undefined) fail_('forbidden', 'client_id and scheduled_by are set by the system');
  if (isAdmin_(actor)) return;
  if (!isSales_(actor) || before.salesperson !== actor.member_id) fail_('forbidden', 'Only the person taking the meeting or an Admin can change it');
  if (changed.salesperson !== undefined) fail_('forbidden', 'Only an Admin can hand a meeting to someone else');
}

function pingMeeting_(before, after, actor) {
  if (after.salesperson === actor.member_id || after.status !== 'Scheduled') return;
  if (before && before.date === after.date && before.time === after.time && before.salesperson === after.salesperson) return;
  try {
    var m = memberById_(after.salesperson);
    if (m && m.telegram_id && m.active === 'Yes') tgSend_(m.telegram_id, (before ? 'Meeting moved: ' : 'New meeting: ') + after.name + ', ' + after.date + ' at ' + after.time +
      (after.place ? ', ' + after.place : '') + (after.phone ? ', ' + after.phone : '') + ' [' + after.meeting_id + ']');
  } catch (e) { console.warn('meeting ping failed: ' + e); }
}

// One month of the calendar, as full weeks from Monday.
function apiMeetings_(actor, p) {
  if (!canRead_(actor, 'Meetings')) fail_('forbidden', 'Your role cannot see meetings');
  var m = p.month || curMonth_();
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(m)) fail_('bad_value', 'month must look like 2026-12');
  var first = m + '-01', dow = (new Date(first + 'T12:00:00Z').getUTCDay() + 6) % 7;
  var from = addDays_(first, -dow), to = addDays_(from, 41), team = {};
  readRows_('Team').forEach(function (x) { team[x.member_id] = x.name; });
  var rows = readRows_('Meetings').filter(function (r) { return r.date >= from && r.date <= to && meetingVisible_(actor, r); })
    .sort(function (a, b) { return (a.date + a.time).localeCompare(b.date + b.time); })
    .map(function (r) {
      var o = viewOf_(actor, 'Meetings', r);
      o.salesperson_name = team[r.salesperson] || ''; o.scheduled_by_name = team[r.scheduled_by] || '';
      return o;
    });
  return { month: m, from: from, to: to, today: today_(), rows: rows };
}

// The client said yes: adds the client (a salesperson's waits for approval, as always) and links the meeting to it.
function apiCloseMeeting_(actor, p) {
  if (!seesMoney_(actor)) fail_('forbidden', 'Your role cannot close a meeting');
  return withLock_(function () {
    var mt = findRow_('Meetings', p.meeting_id);
    if (!mt || !meetingVisible_(actor, mt)) fail_('not_found', 'Meeting ' + p.meeting_id + ' not found');
    checkMeetingChange_(actor, mt, {});
    if (mt.status === 'Closed') fail_('already_closed', p.meeting_id + ' is already closed as ' + mt.client_id);
    var rec = { name: mt.name, phone: mt.phone, contact_name: mt.contact_name, city: mt.city, salesperson: mt.salesperson };
    for (var k in (p.record || {})) rec[k] = p.record[k];
    var client = createLocked_(actor, { table: 'Clients', record: rec, _channel: p._channel });
    var ch = { status: 'Closed', client_id: client.client_id };
    if (p.outcome) ch.outcome = String(p.outcome).trim();
    updateAs_(actor, 'Meetings', mt.meeting_id, ch, p._channel);
    return client;
  });
}

// The client made from a meeting was rejected or deleted: the meeting can be closed again.
function reopenMeetings_(clientId, channel) {
  readRows_('Meetings').forEach(function (r) {
    if (r.client_id === clientId) systemUpdate_('Meetings', r.meeting_id, { status: 'Scheduled', client_id: '' }, channel);
  });
}
