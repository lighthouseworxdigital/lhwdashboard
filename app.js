/* LWX Desk: frontend for the Lighthouseworx Dashboard data link.
   Plain JavaScript, no build step. Talks only to the data link (config.js API_URL). */
(function () {
  'use strict';

  var API = (window.LWX_CONFIG || {}).API_URL || '';
  var S = { key: null, me: null, meta: null, maps: { Clients: {}, Team: {}, Projects: {} }, route: '', sort: {} };
  var CLOSED = { Done: 1, Archived: 1 };

  /* ---------- tiny DOM helper (text only, never HTML strings from data) ---------- */
  function h(tag, attrs) {
    var el = document.createElement(tag);
    attrs = attrs || {};
    for (var k in attrs) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.indexOf('on') === 0) el.addEventListener(k.slice(2), v);
      else if (k === 'html') el.innerHTML = v; // only used with fixed icon strings below
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function add(el, c) {
    if (c === null || c === undefined || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { add(el, x); }); return; }
    el.appendChild(c.nodeType ? c : document.createTextNode(String(c)));
  }
  function $(id) { return document.getElementById(id); }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }

  var ICON = {
    today: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
    clients: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 20V8l8-4 8 4v12"/><path d="M9 20v-6h6v6"/></svg>',
    work: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M9 6h11M9 12h11M9 18h11"/><path d="m3.5 6 1.5 1.5L7.5 5M3.5 12l1.5 1.5L7.5 11M3.5 18l1.5 1.5L7.5 17"/></svg>',
    money: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 20V11M10 20V6M16 20v-8M22 20H2"/></svg>',
    more: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/></svg>',
    tick: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
    plus: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    refresh: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6"/></svg>'
  };

  /* ---------- formatting ---------- */
  function inr(n) { var v = Math.round(Number(n) || 0); return (v < 0 ? '\u2212' : '') + '\u20b9' + Math.abs(v).toLocaleString('en-IN'); }
  function todayIso() { var d = new Date(Date.now() + 5.5 * 3600e3); return d.toISOString().slice(0, 10); }
  function addDays(iso, n) { var d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function nice(iso) {
    if (!iso) return '';
    var t = todayIso();
    if (iso === t) return 'Today';
    if (iso === addDays(t, 1)) return 'Tomorrow';
    if (iso === addDays(t, -1)) return 'Yesterday';
    var d = new Date(iso + 'T12:00:00Z');
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' }) + (iso.slice(0, 4) !== t.slice(0, 4) ? ' ' + iso.slice(0, 4) : '');
  }
  function pill(text, extra) { return h('span', { class: 'pill ' + String(text).replace(/\s+/g, '-') + (extra ? ' ' + extra : '') }, text); }
  function cname(id) { return (S.maps.Clients[id] || {}).name || id || ''; }
  function mname(id) { return (S.maps.Team[id] || {}).name || id || ''; }
  function isOwner() { return S.me && S.me.role === 'Owner'; }
  function rank() { return { Viewer: 1, Contributor: 2, Admin: 3, Owner: 4 }[S.me && S.me.role] || 0; }
  function canMoney() { return isOwner() || (S.me && S.me.finance); }

  function toast(msg) {
    var t = $('toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.hidden = true; }, 2600);
  }
  function banner(msg) { var b = $('banner'); b.textContent = msg || ''; b.hidden = !msg; }

  /* ---------- data link ---------- */
  function api(action, params, opts) {
    opts = opts || {};
    var cacheKey = 'lwx_c_' + action + JSON.stringify(params || {});
    return fetch(API, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, redirect: 'follow',
      body: JSON.stringify({ key: S.key, action: action, params: params || {}, channel: 'App' })
    }).then(function (r) { return r.json(); }).then(function (res) {
      if (!res.ok) {
        if (res.error === 'unauthorized') { signOut(res.message); }
        var e = new Error(res.message || res.error); e.code = res.error; throw e;
      }
      if (opts.cache) { try { localStorage.setItem(cacheKey, JSON.stringify({ at: Date.now(), data: res.data })); } catch (x) { } }
      banner('');
      return res.data;
    }).catch(function (err) {
      if (err.code) throw err;
      var hit = opts.cache && localStorage.getItem(cacheKey);
      if (hit) {
        var c = JSON.parse(hit);
        banner('Offline: showing data from ' + new Date(c.at).toLocaleString('en-IN'));
        return c.data;
      }
      throw new Error('Cannot reach the data link. Check your connection.');
    });
  }

  function loadMaps() {
    return Promise.all([
      api('list', { table: 'Clients' }, { cache: true }),
      api('list', { table: 'Team' }, { cache: true }),
      api('list', { table: 'Projects' }, { cache: true })
    ]).then(function (r) {
      ['Clients', 'Team', 'Projects'].forEach(function (t, i) {
        S.maps[t] = {}; var idc = { Clients: 'client_id', Team: 'member_id', Projects: 'project_id' }[t];
        r[i].rows.forEach(function (x) { S.maps[t][x[idc]] = x; });
      });
    });
  }

  /* ---------- sign in ---------- */
  function signOut(msg) {
    localStorage.removeItem('lwx_key'); S.key = null; S.me = null;
    renderSignIn(msg);
  }

  function renderSignIn(msg) {
    $('nav').hidden = true; $('top').hidden = true;
    var input = h('input', { type: 'password', placeholder: 'Paste your access key or sign-in link', autocomplete: 'off', 'aria-label': 'Access key' });
    var v = clear($('view'));
    v.appendChild(h('div', { class: 'signin card', style: 'padding:28px' },
      h('div', { class: 'mark' }, 'L'),
      h('h2', { style: 'margin:0 0 6px' }, 'LWX Desk'),
      h('p', { class: 'muted', style: 'margin:0 0 18px' }, msg || 'Sign in with the personal link or key Anurag sent you.'),
      h('label', { class: 'field', style: 'text-align:left' }, input),
      h('button', { class: 'btn primary', style: 'width:100%', onclick: function () {
        var val = input.value.trim(); var m = val.match(/[?&]k=([A-Za-z0-9]+)/); if (m) val = m[1];
        if (val.length < 20) { toast('That does not look like a key'); return; }
        localStorage.setItem('lwx_key', val); S.key = val; boot();
      } }, 'Sign in')));
  }

  /* ---------- shell ---------- */
  function tabsFor() {
    var t = [['today', 'Today'], ['clients', 'Clients'], ['work', 'Work']];
    if (canMoney()) t.push(['money', 'Money']);
    t.push(['more', 'More']);
    return t;
  }

  function renderTabs() {
    var nav = clear($('tabs')), cur = S.route.split('/')[0];
    tabsFor().forEach(function (t) {
      nav.appendChild(h('button', { 'aria-current': cur === t[0] ? 'page' : null, onclick: function () { go(t[0]); } },
        h('span', { html: ICON[t[0]] }), t[1]));
    });
  }

  function go(route) { if (location.hash !== '#' + route) location.hash = route; else render(); }

  function setTop(title, actions) {
    $('title').textContent = title;
    var a = clear($('top-actions'));
    (actions || []).forEach(function (x) { a.appendChild(x); });
    a.appendChild(h('button', { class: 'icon-btn', 'aria-label': 'Refresh', onclick: function () { render(); }, html: ICON.refresh }));
    document.title = title + ' \u00b7 LWX Desk';
  }

  function loading(v) { clear(v); for (var i = 0; i < 4; i++) v.appendChild(h('div', { class: 'skeleton' })); }
  function failed(v, err) { clear(v).appendChild(h('div', { class: 'card', style: 'padding:16px' }, h('strong', {}, 'Could not load. '), err.message)); }

  function render() {
    S.route = (location.hash || '#today').slice(1);
    var parts = S.route.split('/'), v = $('view');
    renderTabs();
    window.scrollTo(0, 0);
    var views = { today: viewToday, clients: viewClients, work: viewWork, money: viewMoney, more: viewMore };
    (views[parts[0]] || viewToday)(v, parts.slice(1));
  }

  /* ---------- Today ---------- */
  function deliverableRow(d, after) {
    var done = d.status === 'Done';
    var late = !done && d.due_date && d.due_date < todayIso();
    var chk = h('button', { class: 'check' + (done ? ' on' : ''), 'aria-label': done ? 'Mark not done' : 'Mark done', html: ICON.tick });
    var canEdit = rank() >= 3 || (rank() === 2 && d.assigned_to === S.me.member_id);
    chk.disabled = !canEdit;
    chk.addEventListener('click', function (e) {
      e.stopPropagation();
      chk.classList.toggle('on');
      api('update', { table: 'Deliverables', id: d.deliverable_id, changes: { status: done ? 'In progress' : 'Done' } })
        .then(function () { toast(done ? 'Reopened' : 'Done \u2713'); (after || render)(); })
        .catch(function (err) { chk.classList.toggle('on'); toast(err.message); });
    });
    return h('li', { class: 'row tap', onclick: function () { editRecord('Deliverables', d, after); } },
      chk,
      h('div', { class: 'main' },
        h('div', { class: 't' }, d.title || d.service_type),
        h('div', { class: 's' }, [cname(d.client_id), d.service_type, d.quantity > 1 ? d.quantity + ' units' : '', d.assigned_to ? mname(d.assigned_to) : ''].filter(Boolean).join(' \u00b7 '))),
      h('div', { class: 'end' }, d.due_date ? pill(nice(d.due_date), late ? 'late' : (d.due_date <= addDays(todayIso(), 2) && !done ? 'soon' : '')) : pill(d.status)));
  }

  function card(title, items, empty, extra) {
    return h('div', { class: 'card' }, h('h3', {}, h('span', {}, title), extra || ''),
      items.length ? h('ul', { class: 'list' }, items) : h('div', { class: 'empty' }, empty));
  }

  function viewToday(v) {
    setTop('Today', [h('button', { class: 'btn primary', onclick: function () { editRecord('Deliverables', null); } }, h('span', { html: ICON.plus }), 'Add')]);
    loading(v);
    Promise.all([api('summary', {}, { cache: true }), loadMaps()]).then(function (r) {
      var s = r[0]; clear(v);
      var tiles = [
        tile('Overdue', s.overdue.length, s.overdue.length > 0),
        tile('Due this week', s.due_this_week.length),
        tile('Active clients', s.active_clients)
      ];
      if (s.unpaid) tiles.push(tile('Unpaid', inr(s.unpaid.reduce(function (t, i) { return t + (Number(i.amount_inr) || 0); }, 0)), s.unpaid.some(function (i) { return i.late; })));
      else tiles.push(tile('Reminders', s.reminders.length));
      v.appendChild(h('div', { class: 'tiles' }, tiles));
      var left = [
        card('Overdue', s.overdue.map(function (d) { return deliverableRow(d); }), 'Nothing overdue.'),
        card('Due in the next 7 days', s.due_this_week.map(function (d) { return deliverableRow(d); }), 'Nothing due this week.')
      ];
      var right = [card('Reminders', s.reminders.map(function (r) {
        return h('li', { class: 'row tap', onclick: function () { editRecord('Reminders', r); } },
          h('div', { class: 'main' }, h('div', { class: 't' }, r.text), h('div', { class: 's' }, r.client_name || '')),
          h('div', { class: 'end' }, pill(nice(r.due_date), r.due_date < todayIso() ? 'late' : '')));
      }), 'No reminders this week.', h('button', { class: 'btn ghost small', onclick: function () { editRecord('Reminders', null); } }, '+ Add'))];
      if (s.renewals) right.push(card('Renewals in 30 days', s.renewals.map(function (c) {
        return h('li', { class: 'row tap', onclick: function () { go('clients/' + c.client_id); } },
          h('div', { class: 'main' }, h('div', { class: 't' }, c.client_name), h('div', { class: 's' }, c.service_type + ' \u00b7 ' + inr(c.monthly_fee_inr) + '/mo')),
          h('div', { class: 'end' }, pill(c.days_left <= 0 ? 'Today' : c.days_left + ' days', c.days_left <= 7 ? 'late' : 'soon')));
      }), 'No renewals in the next 30 days.'));
      if (s.unpaid) right.push(card('Unpaid invoices', s.unpaid.map(function (i) {
        return h('li', { class: 'row tap', onclick: function () { editRecord('Invoices', i); } },
          h('div', { class: 'main' }, h('div', { class: 't' }, i.client_name), h('div', { class: 's' }, i.period + ' \u00b7 due ' + nice(i.due_date))),
          h('div', { class: 'end num' }, h('div', {}, inr(i.amount_inr)), pill(i.status)));
      }), 'All invoices paid.'));
      v.appendChild(h('div', { class: 'grid two-wide' }, h('div', { class: 'grid' }, left), h('div', { class: 'grid' }, right)));
      if (s.no_due_date) v.appendChild(h('p', { class: 'muted' }, s.no_due_date + ' open deliverables have no due date. ', h('a', { href: '#work' }, 'Open Work')));
    }).catch(function (e) { failed(v, e); });
  }

  function tile(k, val, alert) { return h('div', { class: 'tile' + (alert ? ' alert' : '') }, h('div', { class: 'k' }, k), h('div', { class: 'v' }, val)); }

  /* ---------- Clients ---------- */
  function viewClients(v, rest) {
    setTop('Clients', rank() >= 3 ? [h('button', { class: 'btn primary', onclick: function () { editRecord('Clients', null); } }, h('span', { html: ICON.plus }), 'Client')] : []);
    loading(v);
    var showAll = sessionStorage.getItem('lwx_all_clients') === '1';
    loadMaps().then(function () {
      clear(v);
      var detail = h('div', { class: 'detail' });
      var list = Object.keys(S.maps.Clients).map(function (k) { return S.maps.Clients[k]; })
        .filter(function (c) { return showAll || c.status === 'Active' || c.status === 'Lead'; })
        .sort(function (a, b) { return a.name.localeCompare(b.name); });
      var master = h('div', { class: 'master card' },
        h('h3', {}, h('span', {}, list.length + ' clients'),
          h('button', { class: 'btn ghost small', onclick: function () { sessionStorage.setItem('lwx_all_clients', showAll ? '0' : '1'); render(); } }, showAll ? 'Hide ended' : 'Show all')),
        list.length ? h('ul', { class: 'list' }, list.map(function (c) {
          return h('li', { class: 'row tap', 'aria-current': rest[0] === c.client_id ? 'true' : null, onclick: function () { go('clients/' + c.client_id); } },
            h('div', { class: 'main' }, h('div', { class: 't' }, c.name), h('div', { class: 's' }, [c.industry, c.city].filter(Boolean).join(' \u00b7 '))),
            h('div', { class: 'end' }, pill(c.status)));
        })) : h('div', { class: 'empty' }, 'No clients yet.'));
      var wrap = h('div', { class: 'split' + (rest[0] ? ' has-detail' : '') }, master, detail);
      v.appendChild(wrap);
      if (rest[0]) clientDetail(detail, rest[0]);
    }).catch(function (e) { failed(v, e); });
  }

  function clientDetail(el, id) {
    var c = S.maps.Clients[id];
    if (!c) { el.appendChild(h('div', { class: 'card empty' }, 'Client not found.')); return; }
    loading(el);
    var reqs = [api('list', { table: 'Deliverables', filter: { client_id: id } }), api('list', { table: 'Projects', filter: { client_id: id } })];
    if (canMoney()) reqs.push(api('list', { table: 'Contracts', filter: { client_id: id } }), api('list', { table: 'Invoices', filter: { client_id: id } }), api('finance_summary', {}));
    Promise.all(reqs).then(function (r) {
      clear(el);
      var refresh = function () { clear(el); clientDetail(el, id); };
      var open = r[0].rows.filter(function (d) { return !CLOSED[d.status]; }).sort(function (a, b) { return String(a.due_date || '9').localeCompare(String(b.due_date || '9')); });
      var recent = r[0].rows.filter(function (d) { return d.status === 'Done'; }).sort(function (a, b) { return String(b.done_date).localeCompare(String(a.done_date)); }).slice(0, 5);
      var head = h('div', { class: 'card', style: 'padding:16px' },
        h('div', { style: 'display:flex;justify-content:space-between;gap:12px;align-items:flex-start' },
          h('div', {},
            h('button', { class: 'btn ghost small', style: 'padding:0;margin-bottom:6px', onclick: function () { go('clients'); } }, '\u2190 All clients'),
            h('h2', { style: 'margin:0' }, c.name),
            h('div', { class: 'muted' }, [c.industry, c.city, c.start_date ? 'since ' + nice(c.start_date) : ''].filter(Boolean).join(' \u00b7 '))),
          pill(c.status)),
        c.contact_name || c.contact_phone ? h('p', { style: 'margin:10px 0 0' }, c.contact_name || '', ' ', c.contact_phone ? h('a', { href: 'tel:' + c.contact_phone }, c.contact_phone) : '') : '',
        c.notes ? h('p', { class: 'muted', style: 'margin:8px 0 0' }, c.notes) : '',
        h('div', { class: 'toolbar', style: 'margin:12px 0 0' },
          h('button', { class: 'btn primary small', onclick: function () { editRecord('Deliverables', null, refresh, { client_id: id }); } }, '+ Deliverable'),
          rank() >= 3 ? h('button', { class: 'btn small', onclick: function () { editRecord('Clients', c, function () { loadMaps().then(render); }); } }, 'Edit client') : '',
          rank() >= 3 ? h('button', { class: 'btn small', onclick: function () { editRecord('Projects', null, refresh, { client_id: id }); } }, '+ Project') : '',
          canMoney() ? h('button', { class: 'btn small', onclick: function () { editRecord('Contracts', null, refresh, { client_id: id }); } }, '+ Contract') : '',
          canMoney() ? h('button', { class: 'btn small', onclick: function () { editRecord('Invoices', null, refresh, { client_id: id, period: todayIso().slice(0, 7) }); } }, '+ Invoice') : ''));
      var parts = [head];
      if (canMoney()) {
        var m = (r[4].clients || []).filter(function (x) { return x.client_id === id; })[0] || { fees: 0, cost: 0, margin: 0 };
        parts.push(h('div', { class: 'tiles', style: 'margin:0' }, tile('Fees this month', inr(m.fees)), tile('Delivery cost', inr(m.cost)),
          tile('Margin', inr(m.margin) + (m.margin_pct !== null && m.margin_pct !== undefined ? ' \u00b7 ' + m.margin_pct + '%' : ''), m.margin < 0), tile('Unpaid', inr(m.unpaid), m.unpaid > 0)));
        parts.push(card('Contracts', r[2].rows.map(function (k) {
          return h('li', { class: 'row tap', onclick: function () { editRecord('Contracts', k, refresh); } },
            h('div', { class: 'main' }, h('div', { class: 't' }, k.service_type + ' \u00b7 ' + inr(k.monthly_fee_inr) + '/mo'), h('div', { class: 's' }, (k.included_units || '') + (k.renewal_date ? ' \u00b7 renews ' + nice(k.renewal_date) : ''))),
            h('div', { class: 'end' }, pill(k.status)));
        }), 'No contracts yet.'));
      }
      parts.push(card('Open deliverables', open.map(function (d) { return deliverableRow(d, refresh); }), 'Nothing open.'));
      if (r[1].rows.length) parts.push(card('Projects', r[1].rows.map(function (p) {
        return h('li', { class: 'row tap', onclick: function () { editRecord('Projects', p, function () { loadMaps().then(refresh); }); } },
          h('div', { class: 'main' }, h('div', { class: 't' }, p.name), h('div', { class: 's' }, p.location || '')), h('div', { class: 'end' }, pill(p.status)));
      }), ''));
      if (canMoney()) parts.push(card('Invoices', r[3].rows.slice().reverse().slice(0, 8).map(function (i) {
        return h('li', { class: 'row tap', onclick: function () { editRecord('Invoices', i, refresh); } },
          h('div', { class: 'main' }, h('div', { class: 't' }, i.period), h('div', { class: 's' }, i.due_date ? 'due ' + nice(i.due_date) : '')),
          h('div', { class: 'end num' }, h('div', {}, inr(i.amount_inr)), pill(i.status)));
      }), 'No invoices yet.'));
      parts.push(card('Recently done', recent.map(function (d) { return deliverableRow(d, refresh); }), 'Nothing done yet.'));
      el.appendChild(h('div', { class: 'grid' }, parts));
    }).catch(function (e) { failed(el, e); });
  }

  /* ---------- Work ---------- */
  function viewWork(v) {
    setTop('Work', [h('button', { class: 'btn primary', onclick: function () { editRecord('Deliverables', null, function () { render(); }); } }, h('span', { html: ICON.plus }), 'Add')]);
    loading(v);
    var f = JSON.parse(sessionStorage.getItem('lwx_work') || 'null') || { state: 'open', client: '', service: '', person: rank() === 2 ? S.me.member_id : '' };
    Promise.all([api('list', { table: 'Deliverables' }, { cache: true }), loadMaps()]).then(function (r) {
      var all = r[0].rows;
      var draw = function () {
        sessionStorage.setItem('lwx_work', JSON.stringify(f));
        clear(v);
        var seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Show' }, [['open', 'Open'], ['done', 'Done'], ['all', 'All']].map(function (o) {
          return h('button', { 'aria-pressed': f.state === o[0] ? 'true' : 'false', onclick: function () { f.state = o[0]; draw(); } }, o[1]);
        }));
        var sel = function (key, label, opts) {
          var s = h('select', { 'aria-label': label, onchange: function () { f[key] = s.value; draw(); } }, h('option', { value: '' }, label), opts.map(function (o) { return h('option', { value: o[0] }, o[1]); }));
          s.value = f[key]; return s;
        };
        v.appendChild(h('div', { class: 'toolbar' }, seg,
          sel('client', 'All clients', Object.keys(S.maps.Clients).map(function (k) { return [k, S.maps.Clients[k].name]; }).sort(function (a, b) { return a[1].localeCompare(b[1]); })),
          sel('service', 'All services', S.meta.lists.service_type.map(function (x) { return [x, x]; })),
          sel('person', 'Everyone', Object.keys(S.maps.Team).map(function (k) { return [k, S.maps.Team[k].name]; }))));
        var rows = all.filter(function (d) {
          if (d.status === 'Archived' && f.state !== 'all') return false;
          if (f.state === 'open' && d.status === 'Done') return false;
          if (f.state === 'done' && d.status !== 'Done') return false;
          return (!f.client || d.client_id === f.client) && (!f.service || d.service_type === f.service) && (!f.person || d.assigned_to === f.person);
        });
        if (f.state === 'done') rows.sort(function (a, b) { return String(b.done_date).localeCompare(String(a.done_date)); });
        else rows.sort(function (a, b) { return String(a.due_date || '9999').localeCompare(String(b.due_date || '9999')); });
        var t = todayIso(), groups = {};
        var order = f.state === 'done' ? ['Done'] : ['Overdue', 'This week', 'Later', 'No due date', 'Done'];
        rows.forEach(function (d) {
          var g = d.status === 'Done' ? 'Done' : !d.due_date ? 'No due date' : d.due_date < t ? 'Overdue' : d.due_date <= addDays(t, 7) ? 'This week' : 'Later';
          (groups[g] = groups[g] || []).push(d);
        });
        var cards = order.filter(function (g) { return groups[g]; }).map(function (g) {
          return card(g + ' (' + groups[g].length + ')', groups[g].slice(0, 200).map(function (d) { return deliverableRow(d, function () { render(); }); }), '');
        });
        v.appendChild(cards.length ? h('div', { class: 'grid' }, cards) : h('div', { class: 'card empty', style: 'padding:16px' }, 'Nothing matches these filters.'));
      };
      draw();
    }).catch(function (e) { failed(v, e); });
  }

  /* ---------- Money ---------- */
  function viewMoney(v) {
    if (!canMoney()) { go('today'); return; }
    var month = sessionStorage.getItem('lwx_month') || todayIso().slice(0, 7);
    var picker = h('input', { type: 'month', value: month, 'aria-label': 'Month', class: 'btn', onchange: function () { sessionStorage.setItem('lwx_month', picker.value); render(); } });
    setTop('Money', [picker]);
    loading(v);
    Promise.all([api('finance_summary', { month: month }, { cache: true }), api('finance_trend', { months: 6 }, { cache: true }), loadMaps()]).then(function (r) {
      var f = r[0], trend = r[1], T = f.totals; clear(v);
      v.appendChild(h('div', { class: 'tiles' },
        tile('Fees', inr(T.fees)), tile('Delivery cost', inr(T.cost)),
        tile('Margin', inr(T.direct_margin) + (T.fees ? ' \u00b7 ' + Math.round(T.direct_margin / T.fees * 100) + '%' : ''), T.direct_margin < 0),
        tile(T.monthly_overhead ? 'After fixed costs' : 'Unpaid', T.monthly_overhead ? inr(T.net) : inr(T.unpaid), T.monthly_overhead ? T.net < 0 : T.unpaid > 0)));
      v.appendChild(h('div', { class: 'grid two-wide' },
        h('div', { class: 'grid' },
          tableCard('By client', f.clients, [['client_name', 'Client'], ['fees', 'Fees', 1], ['cost', 'Cost', 1], ['margin', 'Margin', 1], ['margin_pct', '%', 2], ['unpaid', 'Unpaid', 1]], function (row) { go('clients/' + row.client_id); }),
          tableCard('By service', f.services, [['service_type', 'Service'], ['fees', 'Fees billed', 1], ['units', 'Units done', 2], ['cost', 'Delivery cost', 1]])),
        h('div', { class: 'grid' },
          h('div', { class: 'card' }, h('h3', {}, h('span', {}, 'Last 6 months')), trendChart(trend)),
          f.notes.length ? card('Check these', f.notes.map(function (n) { return h('li', { class: 'row' }, h('div', { class: 'main s' }, n)); }), '') : '',
          h('div', { class: 'card', style: 'padding:14px 16px' }, h('div', { class: 'muted', style: 'font-size:13px' },
            'Fees come from active contracts. Cost is done deliverables \u00d7 your cost rates, plus expenses. Fixed monthly costs (rates with unit "month") are taken off only in "After fixed costs".')))));
    }).catch(function (e) { failed(v, e); });
  }

  function tableCard(title, rows, cols, onRow) {
    var key = title, st = S.sort[key] || { col: cols[1][0], dir: -1 };
    var body = h('tbody');
    var fill = function () {
      clear(body);
      rows.slice().sort(function (a, b) { var x = a[st.col], y = b[st.col]; return (typeof x === 'number' ? x - y : String(x).localeCompare(String(y))) * st.dir; })
        .forEach(function (r) {
          body.appendChild(h('tr', { class: onRow ? 'row-link' : null, style: onRow ? 'cursor:pointer' : null, onclick: onRow ? function () { onRow(r); } : null },
            cols.map(function (c) {
              var val = r[c[0]];
              return h('td', { class: c[2] ? 'r' : null, style: c[0] === 'margin' && val < 0 ? 'color:var(--bad)' : null },
                c[2] === 1 ? inr(val) : c[2] === 2 ? (val === null || val === undefined ? '\u2013' : val) : val);
            })));
        });
    };
    var head = h('tr', {}, cols.map(function (c) {
      return h('th', { class: c[2] ? 'r' : null, onclick: function () { st = { col: c[0], dir: st.col === c[0] ? -st.dir : -1 }; S.sort[key] = st; fill(); } }, c[1]);
    }));
    fill();
    return h('div', { class: 'card' }, h('h3', {}, h('span', {}, title)),
      rows.length ? h('div', { class: 'scroll-x' }, h('table', { class: 'data' }, h('thead', {}, head), body)) : h('div', { class: 'empty' }, 'Nothing for this month.'));
  }

  // Fees and margin per month as paired bars, drawn as SVG.
  function trendChart(data) {
    var W = 420, H = 190, pad = { l: 8, r: 8, t: 16, b: 30 };
    var max = Math.max.apply(null, data.map(function (d) { return Math.max(d.fees, d.margin, 1); }));
    var bw = (W - pad.l - pad.r) / data.length, ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Fees and margin by month');
    var el = function (tag, a, text) { var e = document.createElementNS(ns, tag); for (var k in a) e.setAttribute(k, a[k]); if (text !== undefined) e.textContent = text; svg.appendChild(e); return e; };
    var y = function (v) { return pad.t + (H - pad.t - pad.b) * (1 - Math.max(v, 0) / max); };
    el('line', { x1: pad.l, x2: W - pad.r, y1: H - pad.b, y2: H - pad.b, stroke: 'var(--line)' });
    data.forEach(function (d, i) {
      var x = pad.l + i * bw + bw * 0.18, w = bw * 0.3;
      el('rect', { x: x, y: y(d.fees), width: w, height: H - pad.b - y(d.fees), rx: 3, fill: 'var(--faint)', 'fill-opacity': 0.35 }).appendChild(document.createElementNS(ns, 'title')).textContent = d.month + ' fees ' + inr(d.fees);
      el('rect', { x: x + w + 2, y: y(d.margin), width: w, height: H - pad.b - y(d.margin), rx: 3, fill: d.margin < 0 ? 'var(--bad)' : 'var(--accent)' }).appendChild(document.createElementNS(ns, 'title')).textContent = d.month + ' margin ' + inr(d.margin);
      var mo = new Date(d.month + '-15T00:00:00Z').toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' });
      el('text', { x: x + w + 1, y: H - 10, 'text-anchor': 'middle', 'font-size': 12, fill: 'var(--muted)' }, mo);
    });
    var legend = h('div', { class: 'muted', style: 'font-size:12px;display:flex;gap:14px;padding:0 16px 12px' },
      h('span', { style: 'color:var(--faint)' }, '\u25a0 ', h('span', { class: 'muted' }, 'Fees')), h('span', { style: 'color:var(--accent)' }, '\u25a0 ', h('span', { class: 'muted' }, 'Margin')));
    return h('div', { class: 'bars' }, svg, legend);
  }

  /* ---------- More: every table, team and access ---------- */
  function readable(t) {
    var fin = !!S.meta.tables.Finance[t];
    if (fin) return canMoney();
    if (t === 'Change log') return rank() >= 3;
    return true;
  }

  function viewMore(v, rest) {
    if (rest[0] === 'access') return viewAccess(v);
    if (rest[0]) return viewTable(v, decodeURIComponent(rest[0]));
    setTop('More');
    clear(v);
    var items = [];
    ['Operations', 'Finance'].forEach(function (b) {
      Object.keys(S.meta.tables[b]).filter(readable).forEach(function (t) {
        items.push(h('li', { class: 'row tap', onclick: function () { go('more/' + encodeURIComponent(t)); } },
          h('div', { class: 'main' }, h('div', { class: 't' }, t), h('div', { class: 's' }, b === 'Finance' ? 'Finance sheet (private)' : 'Operations sheet')), h('span', { class: 'muted' }, '\u203a')));
      });
    });
    var cards = [card('All records', items, '')];
    if (isOwner()) cards.push(card('Team and access', [h('li', { class: 'row tap', onclick: function () { go('more/access'); } },
      h('div', { class: 'main' }, h('div', { class: 't' }, 'Sign-in links and agent keys'), h('div', { class: 's' }, 'Give people and AI agents their own access')), h('span', { class: 'muted' }, '\u203a'))], ''));
    cards.push(card('You', [h('li', { class: 'row' },
      h('div', { class: 'main' }, h('div', { class: 't' }, S.me.name), h('div', { class: 's' }, S.me.role + ' \u00b7 ' + S.me.member_id)),
      h('button', { class: 'btn small', onclick: function () { if (confirm('Sign out on this device?')) signOut(); } }, 'Sign out'))], ''));
    v.appendChild(h('div', { class: 'grid two' }, cards));
  }

  function viewTable(v, table) {
    var spec = S.meta.tables.Operations[table] || S.meta.tables.Finance[table];
    if (!spec || !readable(table)) { go('more'); return; }
    var canAdd = !spec.system && (S.meta.tables.Finance[table] ? canMoney() : rank() >= 3 || (rank() === 2 && (table === 'Deliverables' || table === 'Reminders')));
    setTop(table, canAdd ? [h('button', { class: 'btn primary', onclick: function () { editRecord(table, null, function () { render(); }); } }, h('span', { html: ICON.plus }), 'Add')] : []);
    loading(v);
    var q = '';
    Promise.all([api(table === 'Change log' ? 'log' : 'list', table === 'Change log' ? { limit: 300 } : { table: table }, { cache: true }), loadMaps()]).then(function (r) {
      var rows = r[0].rows, cols = spec.columns.map(function (c) { return c[0]; }).slice(0, table === 'Change log' ? 7 : 8);
      var body = h('tbody');
      var fill = function () {
        clear(body);
        rows.filter(function (x) { return !q || JSON.stringify(x).toLowerCase().indexOf(q) >= 0; }).forEach(function (x) {
          body.appendChild(h('tr', { style: spec.system ? null : 'cursor:pointer', onclick: spec.system ? null : function () { editRecord(table, x, function () { render(); }); } },
            cols.map(function (c) {
              var val = x[c];
              if (c === 'client_id' && val) val = cname(val);
              if ((c === 'assigned_to' || c === 'owner' || c === 'paid_to' || c === 'actor_id') && S.maps.Team[val]) val = mname(val);
              if (/_inr$/.test(c)) return h('td', { class: 'r' }, inr(val));
              return h('td', {}, val === null || val === undefined ? '' : String(val).slice(0, 80));
            })));
        });
      };
      var search = h('input', { type: 'search', placeholder: 'Search ' + table, 'aria-label': 'Search', oninput: function () { q = search.value.toLowerCase(); fill(); } });
      fill();
      clear(v).appendChild(h('div', { class: 'toolbar' }, h('button', { class: 'btn small', onclick: function () { go('more'); } }, '\u2190 More'), search, h('span', { class: 'muted', style: 'align-self:center' }, rows.length + ' rows')));
      v.appendChild(h('div', { class: 'card scroll-x' }, h('table', { class: 'data' }, h('thead', {}, h('tr', {}, cols.map(function (c) { return h('th', { class: /_inr$/.test(c) ? 'r' : null }, c.replace(/_/g, ' ')); }))), body)));
    }).catch(function (e) { failed(v, e); });
  }

  function viewAccess(v) {
    if (!isOwner()) { go('more'); return; }
    setTop('Team and access', [h('button', { class: 'btn primary', onclick: function () { editRecord('Team', null, function () { loadMaps().then(render); }); } }, h('span', { html: ICON.plus }), 'Person or agent')]);
    loading(v);
    Promise.all([loadMaps(), api('list_keys', {})]).then(function (r) {
      var keys = r[1]; clear(v);
      var members = Object.keys(S.maps.Team).map(function (k) { return S.maps.Team[k]; });
      v.appendChild(h('div', { class: 'grid two' },
        card('People and agents', members.map(function (m) {
          var n = keys.filter(function (k) { return k.member_id === m.member_id; }).length;
          return h('li', { class: 'row' },
            h('div', { class: 'main' }, h('div', { class: 't' }, m.name), h('div', { class: 's' }, [m.role, m.job, m.kind, m.active === 'No' ? 'inactive' : '', n ? n + ' key' + (n > 1 ? 's' : '') : 'no key yet'].filter(Boolean).join(' \u00b7 '))),
            h('button', { class: 'btn small', onclick: function () { editRecord('Team', m, function () { loadMaps().then(render); }); } }, 'Edit'),
            m.active === 'Yes' ? h('button', { class: 'btn primary small', onclick: function () { makeKey(m); } }, m.kind === 'Agent' ? 'New key' : 'Sign-in link') : '');
        }), 'Nobody yet.'),
        card('Active keys', keys.map(function (k) {
          return h('li', { class: 'row' },
            h('div', { class: 'main' }, h('div', { class: 't' }, k.label + (k.finance ? ' \u00b7 money access' : '')), h('div', { class: 's' }, mname(k.member_id) + ' \u00b7 ends \u2026' + k.ends_with + ' \u00b7 ' + (k.created || '').slice(0, 10))),
            h('button', { class: 'btn small danger', onclick: function () {
              if (!confirm('Revoke this key? Whoever uses it loses access at once.')) return;
              api('revoke_key', { key_id: k.key_id }).then(function () { toast('Revoked'); render(); }).catch(function (e) { toast(e.message); });
            } }, 'Revoke'));
        }), 'No keys.')));
    }).catch(function (e) { failed(v, e); });
  }

  function makeKey(m) {
    var fin = h('input', { type: 'checkbox' });
    openSheet('Access for ' + m.name, [
      h('p', { class: 'muted' }, m.kind === 'Agent'
        ? 'Creates an API key for this agent. It acts with the role set on its Team row (' + m.role + ').'
        : 'Creates a personal sign-in link. ' + m.name + ' opens it once on each device. Role: ' + m.role + '.'),
      m.role !== 'Viewer' ? h('label', { class: 'field', style: 'display:flex;gap:10px;align-items:center' }, fin, h('span', { style: 'margin:0' }, 'Also allow money (Finance sheet). Leave off unless you are sure.')) : '',
      h('div', { class: 'form-actions' }, h('button', { class: 'btn primary', onclick: function () {
        api('create_key', { member_id: m.member_id, label: m.name, finance: fin.checked }).then(function (k) {
          var link = location.origin + location.pathname + '?k=' + k.key;
          var shown = m.kind === 'Agent' ? k.key : link;
          var box = h('textarea', { readonly: true, rows: 3 }); box.value = shown;
          openSheet('Shown once: copy it now', [
            h('p', { class: 'muted' }, m.kind === 'Agent' ? 'Put this key in the agent\'s settings. The data link address is in config.js.' : 'Send this link to ' + m.name + ' privately (WhatsApp or Telegram). Anyone with it can sign in as them.'),
            h('label', { class: 'field' }, box),
            h('div', { class: 'form-actions' },
              navigator.share ? h('button', { class: 'btn', onclick: function () { navigator.share({ text: shown }).catch(function () { }); } }, 'Share') : '',
              h('button', { class: 'btn primary', onclick: function () { box.select(); navigator.clipboard.writeText(shown).then(function () { toast('Copied'); }); } }, 'Copy'))]);
        }).catch(function (e) { toast(e.message); });
      } }, 'Create'))]);
  }

  /* ---------- record form (works for every table) ---------- */
  function label(name) {
    var t = name.replace(/_id$/, '').replace(/_inr$/, ' (\u20b9)').replace(/_/g, ' ');
    return t.charAt(0).toUpperCase() + t.slice(1);
  }

  function openSheet(title, children) {
    $('sheet-title').textContent = title;
    var b = clear($('sheet-body')); add(b, children);
    $('sheet').hidden = false;
    var first = b.querySelector('input,select,textarea'); if (first && window.innerWidth > 700) first.focus();
  }
  function closeSheet() { $('sheet').hidden = true; }

  function refOptions(target) {
    if (S.maps[target]) {
      return Object.keys(S.maps[target]).map(function (k) { var x = S.maps[target][k]; return [k, x.name || k]; })
        .sort(function (a, b) { return a[1].localeCompare(b[1]); });
    }
    return null;
  }

  function editRecord(table, rec, after, preset) {
    var spec = S.meta.tables.Operations[table] || S.meta.tables.Finance[table];
    var idCol = spec.id, isNew = !rec, inputs = {};
    var data = rec ? Object.assign({}, rec) : Object.assign({}, preset || {});
    if (isNew && table === 'Deliverables') { data.quantity = data.quantity || 1; if (!data.assigned_to) data.assigned_to = S.me.member_id; }
    if (isNew && table === 'Reminders' && !data.owner) data.owner = S.me.member_id;
    var fields = spec.columns.filter(function (c) { return c[0] !== idCol; }).map(function (c) {
      var name = c[0], typ = c[1], el;
      if (typ.indexOf('list:') === 0) {
        el = h('select', {}, h('option', { value: '' }, '\u2013'), S.meta.lists[typ.slice(5)].map(function (o) { return h('option', { value: o }, o); }));
      } else if (typ.indexOf('ref:') === 0 && refOptions(typ.slice(4))) {
        el = h('select', {}, h('option', { value: '' }, '\u2013'), refOptions(typ.slice(4)).map(function (o) { return h('option', { value: o[0] }, o[1]); }));
      } else if (typ === 'date') {
        el = h('input', { type: 'date' });
      } else if (typ === 'number') {
        el = h('input', { type: 'number', inputmode: 'numeric', step: '1' });
      } else if (name === 'notes' || name === 'text' || name === 'description') {
        el = h('textarea', {});
      } else {
        el = h('input', { type: name === 'contact_phone' ? 'tel' : name === 'email' ? 'email' : name === 'link' ? 'url' : 'text', placeholder: name === 'period' ? 'YYYY-MM' : '' });
      }
      el.value = data[name] === undefined || data[name] === null ? '' : data[name];
      inputs[name] = el;
      return h('label', { class: 'field' }, h('span', {}, label(name)), el, h('small', {}, c[2]));
    });
    var save = h('button', { class: 'btn primary', onclick: function () {
      var out = {};
      Object.keys(inputs).forEach(function (k) {
        var val = inputs[k].value;
        if (isNew ? val !== '' : String(val) !== String(rec[k] === null || rec[k] === undefined ? '' : rec[k])) out[k] = val;
      });
      if (!Object.keys(out).length) { closeSheet(); return; }
      save.disabled = true; save.textContent = 'Saving\u2026';
      api(isNew ? 'create' : 'update', isNew ? { table: table, record: out } : { table: table, id: rec[idCol], changes: out })
        .then(function (res) {
          closeSheet(); toast(isNew ? 'Added ' + res[idCol] : 'Saved');
          if (table === 'Clients' || table === 'Team' || table === 'Projects') loadMaps().then(function () { (after || render)(); });
          else (after || render)();
        })
        .catch(function (e) { save.disabled = false; save.textContent = 'Save'; toast(e.message); });
    } }, 'Save');
    var archive = !isNew && ['Clients', 'Projects', 'Deliverables', 'Reminders', 'Team', 'Contracts', 'Invoices'].indexOf(table) >= 0 && rank() >= 3
      ? h('button', { class: 'btn danger', style: 'margin-right:auto', onclick: function () {
        if (!confirm('Archive ' + rec[idCol] + '? It is kept, just hidden from open lists.')) return;
        api('archive', { table: table, id: rec[idCol] }).then(function () { closeSheet(); toast('Archived'); (after || render)(); }).catch(function (e) { toast(e.message); });
      } }, 'Archive') : '';
    var del = !isNew && (table === 'Deliverables' || table === 'Reminders') && rank() >= 3
      ? h('button', { class: 'btn danger', onclick: function () {
        if (!confirm('Delete ' + rec[idCol] + (rec.title ? ' "' + rec.title + '"' : '') + '?\n\nUse this only for something entered by mistake. It disappears from the sheet; a copy stays in the Change log.')) return;
        api('delete', { table: table, id: rec[idCol] }).then(function () { closeSheet(); toast('Deleted ' + rec[idCol]); (after || render)(); }).catch(function (e) { toast(e.message); });
      } }, 'Delete') : '';
    openSheet((isNew ? 'New ' : '') + table.replace(/s$/, '') + (isNew ? '' : ' ' + rec[idCol]), [fields, h('div', { class: 'form-actions', style: 'flex-wrap:wrap' }, archive, del, h('button', { class: 'btn', onclick: closeSheet }, 'Cancel'), save)]);
  }

  /* ---------- boot ---------- */
  function boot() {
    $('sheet').addEventListener('click', function (e) { if (e.target.hasAttribute('data-close')) closeSheet(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSheet(); });
    if (!API || API.indexOf('http') !== 0) {
      clear($('view')).appendChild(h('div', { class: 'signin card', style: 'padding:24px' }, h('h2', {}, 'Almost there'), h('p', { class: 'muted' }, 'Put the data link address (the web app URL ending in /exec) into config.js.')));
      $('nav').hidden = true; return;
    }
    var m = location.search.match(/[?&]k=([A-Za-z0-9]+)/);
    if (m) { localStorage.setItem('lwx_key', m[1]); history.replaceState(null, '', location.pathname + location.hash); }
    S.key = localStorage.getItem('lwx_key');
    if (!S.key) return renderSignIn();
    $('nav').hidden = false; $('top').hidden = false;
    loading($('view'));
    Promise.all([api('whoami', {}, { cache: true }), api('meta', {}, { cache: true })]).then(function (r) {
      S.me = r[0]; S.meta = r[1];
      window.onhashchange = render;
      render();
    }).catch(function (e) { if (S.key) failed($('view'), e); });
  }

  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(function () { });
  boot();
})();
