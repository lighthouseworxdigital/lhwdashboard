/* LWX Desk v2: Lighthouseworx client, fees, costs and delivery tracker.
   Plain JavaScript, no build step. Talks only to the data link (config.js API_URL). */
(function () {
  'use strict';

  var API = (window.LWX_CONFIG || {}).API_URL || '';
  var S = { key: null, me: null, meta: null, maps: { Clients: {}, Team: {} }, route: '', pending: 0 };

  /* ---------- tiny DOM helper (text only, never HTML strings from data) ---------- */
  function h(tag, attrs) {
    var el = document.createElement(tag);
    attrs = attrs || {};
    for (var k in attrs) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.indexOf('on') === 0) el.addEventListener(k.slice(2), v);
      else if (k === 'html') el.innerHTML = v; // only fixed icon strings below
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function add(el, c) {
    if (c === null || c === undefined || c === false || c === '') return;
    if (Array.isArray(c)) { c.forEach(function (x) { add(el, x); }); return; }
    el.appendChild(c.nodeType ? c : document.createTextNode(String(c)));
  }
  function $(id) { return document.getElementById(id); }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }

  var IC = function (d, w) { return '<svg viewBox="0 0 24 24" width="' + (w || 22) + '" height="' + (w || 22) + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + d + '</svg>'; };
  var ICON = {
    home: IC('<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v10h13V10"/><path d="M10 20v-5h4v5"/>'),
    clients: IC('<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><path d="M16 5.2a3 3 0 0 1 0 5.6M17.5 14.2c1.6.6 2.7 2.2 3 4.8"/>'),
    fees: IC('<rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3 10h18M7 15h4"/>'),
    tasks: IC('<path d="M9 6h11M9 12h11M9 18h11"/><path d="m3.5 6 1.5 1.5L7.5 5M3.5 12l1.5 1.5L7.5 11M3.5 18l1.5 1.5L7.5 17"/>'),
    costs: IC('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
    calendar: IC('<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
    meetings: IC('<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M12 12.5v3l2 1"/>'),
    approvals: IC('<path d="M9 12.5 11 14.5 15.5 10"/><path d="M12 3 4.5 6v5.5c0 4.4 3.1 8 7.5 9.5 4.4-1.5 7.5-5.1 7.5-9.5V6z"/>'),
    reminders: IC('<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>'),
    team: IC('<circle cx="12" cy="8" r="3.5"/><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5"/>'),
    more: IC('<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>'),
    plus: IC('<path d="M12 5v14M5 12h14"/>', 18),
    refresh: IC('<path d="M20 11a8 8 0 1 0-2.3 5.7M20 5v6h-6"/>', 18),
    phone: IC('<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>', 16),
    chat: IC('<path d="M4 20l1.5-4.5A8 8 0 1 1 8.5 19z"/>', 16),
    doc: IC('<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>', 16),
    star: '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M12 3.5 14.6 9l6 .6-4.5 4 1.3 5.9L12 16.6l-5.4 2.9L7.9 13.6 3.4 9.6l6-.6z"/></svg>'
  };

  /* ---------- formatting ---------- */
  function inr(n) { var v = Math.round(Number(n) || 0); return (v < 0 ? '\u2212' : '') + '\u20b9' + Math.abs(v).toLocaleString('en-IN'); }
  function lakh(n) {
    var v = Math.round(Number(n) || 0), a = Math.abs(v), s = v < 0 ? '\u2212' : '';
    if (a >= 1e7) return s + '\u20b9' + (a / 1e7).toFixed(1).replace(/\.0$/, '') + 'Cr';
    if (a >= 1e5) return s + '\u20b9' + (a / 1e5).toFixed(1).replace(/\.0$/, '') + 'L';
    if (a >= 1e3) return s + '\u20b9' + Math.round(a / 1e3) + 'K';
    return s + '\u20b9' + a;
  }
  function todayIso() { return new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10); }
  function addDays(iso, n) { var d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function addMonthsIso(iso, n) {
    var y = +iso.slice(0, 4), m = +iso.slice(5, 7) - 1 + n, d = +iso.slice(8, 10);
    y += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
    var last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return y + '-' + ('0' + (m + 1)).slice(-2) + '-' + ('0' + Math.min(d, last)).slice(-2);
  }
  function monthAdd(ym, n) { var y = +ym.slice(0, 4), m = +ym.slice(5, 7) - 1 + n; y += Math.floor(m / 12); m = ((m % 12) + 12) % 12; return y + '-' + ('0' + (m + 1)).slice(-2); }
  function monthName(m, long) { return new Date(m + '-15T00:00:00Z').toLocaleDateString('en-IN', { month: long ? 'long' : 'short', timeZone: 'UTC' }) + (long ? ' ' + m.slice(0, 4) : ''); }
  function nice(iso) {
    if (!iso) return '';
    var t = todayIso();
    if (iso === t) return 'Today';
    if (iso === addDays(t, 1)) return 'Tomorrow';
    if (iso === addDays(t, -1)) return 'Yesterday';
    return new Date(iso + 'T12:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' }) + (iso.slice(0, 4) !== t.slice(0, 4) ? ' ' + iso.slice(0, 4) : '');
  }
  function pct(a, b) { if (!b) return a ? 'new' : ''; var p = Math.round((a - b) / b * 100); return (p > 0 ? '+' : p < 0 ? '\u2212' : '') + Math.abs(p) + '%'; }
  function pill(text, extra) { return h('span', { class: 'pill ' + String(text).replace(/\s+/g, '-') + (extra ? ' ' + extra : '') }, text); }
  function cname(id) { return (S.maps.Clients[id] || {}).name || id || ''; }
  function mname(id) { return (S.maps.Team[id] || {}).name || id || ''; }
  function role() { return S.me ? S.me.role : ''; }
  function isAdmin() { return role() === 'Admin'; }
  function isSales() { return role() === 'Salesperson'; }
  function isTele() { return role() === 'Telecaller'; }
  function seesMoney() { return isAdmin() || isSales(); }

  function toast(msg) {
    var t = $('toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.hidden = true; }, 2800);
  }
  function banner(msg) { var b = $('banner'); b.textContent = msg || ''; b.hidden = !msg; }
  // What to say after a write: a salesperson's change waits for an Admin.
  function saved(res, done) { toast(res && res.pending_approval ? 'Sent to an Admin for approval' : done || 'Saved'); if (res && res.pending_approval) S.pending++; }

  /* ---------- data link ---------- */
  var CACHE = 'lwx2_c_';
  var READS = { start: 1, whoami: 1, meta: 1, list: 1, get: 1, dashboard: 1, clients: 1, client: 1, fees: 1, tasks: 1, costs: 1, calendar: 1, summary: 1, meetings: 1, approvals: 1, list_keys: 1, log: 1 };
  function forgetData() { Object.keys(localStorage).forEach(function (k) { if (k.indexOf(CACHE) === 0) localStorage.removeItem(k); }); S.start = null; }
  // The last answer to this call, unless something was saved since.
  function kept(action, params) {
    try {
      var c = JSON.parse(localStorage.getItem(CACHE + action + JSON.stringify(params || {})) || 'null');
      return c && c.at > (S.lastWrite || Number(localStorage.getItem('lwx_written')) || 0) ? c.data : null;
    } catch (e) { return null; }
  }

  // Loads a screen: shows the last known data at once, then the fresh data if it differs.
  function screen(v, action, params, draw) {
    var turn = S.turn, asked = Date.now(), old = kept(action, params), shown = '';
    if (old && S.maps.ready) { shown = JSON.stringify(old); draw(old); v.classList.remove('busy'); } else loading(v);
    document.body.classList.add('syncing');
    var current = function () { return turn === S.turn; };
    Promise.all([api(action, params, { cache: true }), loadMaps()]).then(function (r) {
      if (!current()) return;
      document.body.classList.remove('syncing');
      if (shown === JSON.stringify(r[0]) && !(S.lastWrite > asked)) return;
      var put = function () {
        if (!current()) return;
        // never redraw under someone who is typing or has a form open
        var a = document.activeElement;
        if (shown && (!$('sheet').hidden || (a && v.contains(a) && /INPUT|SELECT|TEXTAREA/.test(a.tagName)))) { setTimeout(put, 1000); return; }
        if (S.lastWrite > asked) { render(); return; } // something was saved meanwhile
        draw(r[0]); v.classList.remove('busy');
      };
      put();
    }).catch(function (e) { if (!current() || !S.key) return; document.body.classList.remove('syncing'); v.classList.remove('busy'); if (shown) toast(e.message); else failed(v, e); });
  }

  function api(action, params, opts) {
    opts = opts || {};
    var cacheKey = CACHE + action + JSON.stringify(params || {}), asked = Date.now();
    return fetch(API, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, redirect: 'follow',
      body: JSON.stringify({ key: S.key, action: action, params: params || {}, channel: 'App' })
    }).then(function (r) { return r.json(); }).then(function (res) {
      if (!res.ok) {
        if (res.error === 'unauthorized') signOut(res.message);
        var e = new Error(res.message || res.error); e.code = res.error; throw e;
      }
      if (opts.cache) { try { localStorage.setItem(cacheKey, JSON.stringify({ at: asked, data: res.data })); } catch (x) { } }
      if (!READS[action]) { S.lastWrite = Date.now(); try { localStorage.setItem('lwx_written', S.lastWrite); } catch (x) { } }
      banner('');
      return res.data;
    }).catch(function (err) {
      if (err.code) throw err;
      var hit = opts.cache && localStorage.getItem(cacheKey);
      if (hit) { var c = JSON.parse(hit); banner('Offline: showing data from ' + new Date(c.at).toLocaleString('en-IN')); return c.data; }
      throw new Error('Cannot reach the data link. Check your connection.');
    });
  }

  function setMaps(clients, team) {
    S.maps.Clients = {}; clients.forEach(function (x) { S.maps.Clients[x.client_id] = x; });
    S.maps.Team = {}; team.forEach(function (x) { S.maps.Team[x.member_id] = x; });
    S.maps.ready = Date.now();
  }
  // Client and team names. Fetched again only when asked (after a change) or once they are 10 minutes old.
  function loadMaps(fresh) {
    if (!fresh && Date.now() - (S.maps.ready || 0) < 6e5) return Promise.resolve();
    return Promise.all([isTele() ? { rows: [] } : api('list', { table: 'Clients' }, { cache: true }), api('list', { table: 'Team' }, { cache: true })]).then(function (r) { setMaps(r[0].rows, r[1].rows); });
  }

  /* ---------- sign in ---------- */
  function signOut(msg) { localStorage.removeItem('lwx_key'); forgetData(); S.key = null; S.me = null; S.drawn = null; $('view').classList.remove('busy'); renderSignIn(msg); }

  function renderSignIn(msg) {
    document.body.classList.add('signed-out');
    var input = h('input', { type: 'password', placeholder: 'Paste your access key or sign-in link', autocomplete: 'off', 'aria-label': 'Access key' });
    var go2 = function () {
      var val = input.value.trim(); var m = val.match(/[?&]k=([A-Za-z0-9]+)/); if (m) val = m[1];
      if (val.length < 20) { toast('That does not look like a key'); return; }
      forgetData(); localStorage.setItem('lwx_key', val); S.key = val; boot();
    };
    input.addEventListener('keydown', function (e) { if (e.key === 'Enter') go2(); });
    clear($('view')).appendChild(h('div', { class: 'signin' },
      h('img', { src: 'logo.svg', alt: 'Lighthouse', class: 'signin-logo' }),
      h('p', { class: 'signin-sub' }, 'Clients, fees and delivery, in one place.'),
      h('div', { class: 'card signin-card' },
        h('p', { class: 'muted', style: 'margin:0 0 14px' }, msg || 'Sign in with the personal link or key Anurag sent you.'),
        h('label', { class: 'field' }, input),
        h('button', { class: 'btn primary', style: 'width:100%', onclick: go2 }, 'Sign in'))));
  }

  /* ---------- shell ---------- */
  // [route, label, on the phone bar?]
  function screens() {
    if (isAdmin()) return [['home', 'Home', 1], ['clients', 'Clients', 1], ['fees', 'Fees', 1], ['tasks', 'Tasks', 1], ['meetings', 'Meetings', 1], ['costs', 'Costs'], ['calendar', 'Calendar'], ['approvals', 'Approvals'], ['reminders', 'Reminders'], ['team', 'Team']];
    if (isSales()) return [['home', 'Home', 1], ['clients', 'Clients', 1], ['fees', 'Fees', 1], ['tasks', 'Tasks', 1], ['meetings', 'Meetings', 1], ['calendar', 'Calendar'], ['approvals', 'My requests'], ['reminders', 'Reminders']];
    if (isTele()) return [['meetings', 'Meetings', 1]];
    return [['home', 'Home', 1], ['tasks', 'Tasks', 1], ['reminders', 'Reminders', 1]];
  }

  function renderTabs() {
    var nav = clear($('tabs')), cur = S.route.split('/')[0], list = screens();
    list.forEach(function (t) {
      var badge = t[0] === 'approvals' && S.pending ? h('b', { class: 'badge' }, String(S.pending)) : '';
      nav.appendChild(h('button', { class: t[2] ? 'primary-tab' : 'side-only', 'aria-current': cur === t[0] ? 'page' : null, onclick: function () { go(t[0]); } },
        h('span', { class: 'ti', html: ICON[t[0]] }), h('span', { class: 'tl' }, t[1]), badge));
    });
    var inMore = list.some(function (t) { return !t[2] && t[0] === cur; }) || cur === 'more';
    nav.appendChild(h('button', { class: 'phone-only', 'aria-current': inMore ? 'page' : null, onclick: function () { go('more'); } },
      h('span', { class: 'ti', html: ICON.more }), h('span', { class: 'tl' }, 'More'), S.pending && isAdmin() ? h('b', { class: 'badge' }, String(S.pending)) : ''));
    $('who').textContent = S.me.name + ' \u00b7 ' + S.me.role;
    $('who').onclick = function () { go('more'); }; $('who').title = 'Your account and sign out';
  }

  function go(route) { if (location.hash !== '#' + route) location.hash = route; else render(); }

  function setTop(title, actions, sub) {
    $('title').textContent = title;
    $('subtitle').textContent = sub || '';
    var a = clear($('top-actions'));
    (actions || []).forEach(function (x) { a.appendChild(x); });
    a.appendChild(h('button', { class: 'icon-btn', 'aria-label': 'Refresh', title: 'Refresh', onclick: function () { S.lastWrite = Date.now(); S.maps.ready = 0; render(); }, html: ICON.refresh }));
    document.title = title + ' \u00b7 LWX Desk';
  }
  function addBtn(text, fn) { return h('button', { class: 'btn primary', onclick: fn }, h('span', { html: ICON.plus }), h('span', { class: 'btn-label' }, text)); }

  function loading(v) {
    if (S.drawn === S.route && v.firstChild && !v.querySelector('.skeleton')) { v.classList.add('busy'); return; }
    v.classList.remove('busy'); clear(v); v.appendChild(h('div', { class: 'tiles' }, [1, 2, 3, 4].map(function () { return h('div', { class: 'skeleton tile-sk' }); }))); for (var i = 0; i < 3; i++) v.appendChild(h('div', { class: 'skeleton' })); }
  function failed(v, err) { v.classList.remove('busy'); clear(v).appendChild(h('div', { class: 'card pad' }, h('strong', {}, 'Could not load. '), err.message)); }

  function render() {
    S.route = (location.hash || '#home').slice(1);
    var parts = S.route.split('/'), v = $('view');
    var allowed = screens().map(function (t) { return t[0]; }).concat(['more']);
    if (allowed.indexOf(parts[0]) < 0) { go(allowed[0]); return; }
    renderTabs();
    S.turn = (S.turn || 0) + 1;
    if (S.drawn !== S.route) window.scrollTo(0, 0);
    var views = { home: viewHome, clients: viewClients, fees: viewFees, tasks: viewTasks, costs: viewCosts, calendar: viewCalendar, meetings: viewMeetings,
      approvals: viewApprovals, reminders: viewReminders, team: viewTeam, more: viewMore };
    views[parts[0]](v, parts.slice(1));
    S.drawn = S.route;
  }

  /* ---------- shared pieces ---------- */
  function card(title, body, extra, cls) {
    return h('section', { class: 'card' + (cls ? ' ' + cls : '') }, title ? h('h3', {}, h('span', {}, title), extra || '') : '', body);
  }
  function list(items, empty) { return items.length ? h('ul', { class: 'list' }, items) : h('div', { class: 'empty' }, empty || 'Nothing here.'); }
  function tile(k, val, opts) {
    opts = opts || {};
    return h('div', { class: 'tile' + (opts.tone ? ' ' + opts.tone : '') + (opts.onclick ? ' tap' : ''), onclick: opts.onclick || null },
      h('div', { class: 'k' }, k), h('div', { class: 'v num' }, val), opts.sub ? h('div', { class: 'sub' }, opts.sub) : '');
  }
  function trend(a, b, label) {
    var p = pct(a, b); if (!p) return label || '';
    var up = a >= b;
    return h('span', {}, h('span', { class: up ? 'up' : 'down' }, (up ? '\u25b2 ' : '\u25bc ') + p.replace(/^[+\u2212]/, '')), ' ', label || '');
  }
  function monthPicker(m, onPick) {
    return h('div', { class: 'seg' },
      h('button', { 'aria-label': 'Previous month', onclick: function () { onPick(monthAdd(m, -1)); } }, '\u2039'),
      h('button', { 'aria-pressed': 'true', class: 'seg-label' }, monthName(m, true)),
      h('button', { 'aria-label': 'Next month', onclick: function () { onPick(monthAdd(m, 1)); } }, '\u203a'));
  }
  function yearPicker(y, onPick) {
    return h('div', { class: 'seg' },
      h('button', { 'aria-label': 'Previous year', onclick: function () { onPick(String(+y - 1)); } }, '\u2039'),
      h('button', { 'aria-pressed': 'true', class: 'seg-label' }, String(y)),
      h('button', { 'aria-label': 'Next year', onclick: function () { onPick(String(+y + 1)); } }, '\u203a'));
  }
  function progress(done, total) {
    var p = total ? Math.min(done / total * 100, 100) : 0;
    return h('div', { class: 'progress', role: 'progressbar', 'aria-valuenow': done, 'aria-valuemax': total }, h('i', { style: 'width:' + p + '%' }));
  }
  function phoneDigits(p) { var d = String(p || '').replace(/\D/g, ''); if (d.length === 10) d = '91' + d; if (d.length === 11 && d.charAt(0) === '0') d = '91' + d.slice(1); return d; }
  function waLink(phone, text) { return 'https://wa.me/' + phoneDigits(phone) + '?text=' + encodeURIComponent(text); }

  /* ---------- charts (SVG drawn from the data) ---------- */
  var NS = 'http://www.w3.org/2000/svg';
  function svgEl(svg, tag, a, text) { var e = document.createElementNS(NS, tag); for (var k in a) if (a[k] !== null && a[k] !== undefined) e.setAttribute(k, a[k]); if (text !== undefined) e.textContent = text; svg.appendChild(e); return e; }
  function niceMax(v) { if (v <= 0) return 1000; var p = Math.pow(10, Math.floor(Math.log10(v))), n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p; }

  // Grouped bars per month. series: [{key, label, color}]
  function barChart(rows, series, o) {
    o = o || {};
    var vw = window.innerWidth || 760, narrow = vw < 600;
    var W = Math.round(Math.min(820, Math.max(320, vw - (vw >= 960 ? 330 : 48)))), H = narrow ? 210 : 250;
    var pad = { l: narrow ? 40 : 50, r: 4, t: 12, b: 26 };
    var max = niceMax(Math.max.apply(null, rows.map(function (r) { return Math.max.apply(null, series.map(function (s) { return Math.max(r[s.key] || 0, 0); })); }).concat([0])));
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', o.label || 'Chart');
    var y = function (v) { return pad.t + (H - pad.t - pad.b) * (1 - v / max); };
    for (var i = 0; i <= 4; i++) {
      var v = max * i / 4;
      svgEl(svg, 'line', { x1: pad.l, x2: W - pad.r, y1: y(v), y2: y(v), stroke: 'var(--line)', 'stroke-dasharray': i ? '2 4' : null });
      svgEl(svg, 'text', { x: pad.l - 6, y: y(v) + 4, 'text-anchor': 'end', 'font-size': narrow ? 10 : 11, fill: 'var(--faint)' }, lakh(v));
    }
    var slot = (W - pad.l - pad.r) / rows.length;
    rows.forEach(function (r, i) {
      var x0 = pad.l + i * slot, g = svgEl(svg, 'g', {});
      if (o.selected === r.month) svgEl(g, 'rect', { x: x0 + 1, y: pad.t - 6, width: slot - 2, height: H - pad.t - pad.b + 6, rx: 6, fill: 'var(--surface-2)' });
      if (o.onClick) { g.style.cursor = 'pointer'; g.addEventListener('click', function () { o.onClick(r); }); }
      svgEl(g, 'rect', { x: x0, y: 0, width: slot, height: H, fill: 'transparent' });
      var n = series.length, gw = Math.min(slot * 0.8, 56), bw = gw / n, gx = x0 + (slot - gw) / 2;
      series.forEach(function (s, j) {
        var val = r[s.key] || 0, top = val >= 0 ? y(val) : y(0), hgt = Math.abs(y(0) - y(Math.max(val, 0))) || (val ? 1 : 0);
        if (val < 0) { top = y(0); hgt = 2; }
        var rect = svgEl(g, 'rect', { x: gx + j * bw + 1, y: top, width: Math.max(bw - 2, 2), height: hgt, rx: 2, fill: val < 0 ? 'var(--bad)' : s.color, 'fill-opacity': r.future ? 0.35 : 1 });
        svgEl(rect, 'title', {}, monthName(r.month) + ' ' + s.label + ': ' + inr(val));
      });
      svgEl(g, 'text', { x: x0 + slot / 2, y: H - 8, 'text-anchor': 'middle', 'font-size': narrow ? 10 : 11.5, fill: o.selected === r.month ? 'var(--text)' : 'var(--muted)', 'font-weight': o.selected === r.month ? 700 : 400 }, monthName(r.month).slice(0, narrow ? 1 : 3));
    });
    return h('div', { class: 'chart' }, svg, h('div', { class: 'legend' }, series.map(function (s) { return h('span', {}, h('i', { style: 'background:' + s.color }), s.label); })));
  }

  // Two figures side by side as bars, for "this vs previous".
  function compareBars(items) {
    var max = Math.max.apply(null, items.map(function (x) { return x.value; }).concat([1]));
    return h('ul', { class: 'hbars' }, items.map(function (x) {
      return h('li', {}, h('div', { class: 'hb-top' }, h('span', { class: 'hb-name' }, x.label), h('span', { class: 'num' }, inr(x.value))),
        h('div', { class: 'hb-track' }, h('div', { class: 'hb-fill', style: 'width:' + Math.max(x.value / max * 100, x.value ? 1 : 0) + '%;background:' + x.color })));
    }));
  }

  /* ---------- Home ---------- */
  function viewHome(v) {
    setTop('Home', [], 'Hello ' + String(S.me.name).split(' ')[0] + ', here is where things stand.');
    screen(v, 'dashboard', {}, function (d) {
      clear(v);
      if (d.attention) S.pending = d.attention.approvals_pending || 0;
      renderTabs();
      if (!d.year_tracker) return homeService(v, d);
      var yt = d.year_tracker, mt = d.month_tracker;
      var dueAmt = d.attention.overdue_fees.reduce(function (s, b) { return s + b.balance_inr; }, 0);
      v.appendChild(h('div', { class: 'tiles' },
        tile('Collected this year', inr(yt.collected), { sub: trend(yt.collected, yt.previous_year_same_period, 'vs ' + lakh(yt.previous_year_same_period) + ' by now last year'), onclick: function () { go('calendar'); } }),
        tile('Collected in ' + monthName(mt.month), inr(mt.collected), { sub: trend(mt.collected, mt.previous_month, 'vs ' + lakh(mt.previous_month) + ' in ' + monthName(mt.previous)), onclick: function () { go('fees'); } }),
        tile('Anchor clients', String(d.anchors.length), { sub: lakh(d.split.anchor.monthly_value) + ' a month', tone: 'brand' }),
        d.profit ? tile('Profit this year', inr(d.profit.year_profit), { sub: 'after ' + lakh(d.profit.year_costs) + ' costs', tone: d.profit.year_profit < 0 ? 'alert' : '', onclick: function () { go('costs'); } })
          : tile('Overdue fees', inr(dueAmt), { tone: dueAmt ? 'alert' : '', sub: d.attention.overdue_fees.length + ' period' + (d.attention.overdue_fees.length === 1 ? '' : 's'), onclick: function () { go('fees'); } })));

      var rows = yt.months.map(function (x, i) { return { month: x.month, now: x.collected, prev: yt.previous_months[i].collected, future: x.month > d.month }; });
      var y = d.year;
      v.appendChild(h('div', { class: 'grid two-wide' },
        card('Collected by month', barChart(rows, [{ key: 'now', label: y, color: 'var(--chart)' }, { key: 'prev', label: String(+y - 1), color: 'var(--chart-2)' }],
          { label: 'Collected by month, ' + y + ' vs ' + (+y - 1), selected: d.month, onClick: function (row) { sessionStorage.setItem('lwx_fm', row.month); go('fees'); } })
          ).appendChild(h('div', { class: 'muted small chart-foot' }, 'All of ' + (+y - 1) + ': ' + inr(yt.previous_year_total) + '. Tap a month to see its fees.')).parentNode,
        h('div', { class: 'stack' },
          card('This month vs last', compareBars([{ label: monthName(mt.month, true), value: mt.collected, color: 'var(--chart)' }, { label: monthName(mt.previous, true), value: mt.previous_month, color: 'var(--chart-2)' }])),
          card('Revenue split', splitBlock(d.split)))));

      var attention = [];
      d.attention.overdue_fees.slice(0, 6).forEach(function (b) {
        attention.push(h('li', { class: 'row tap', onclick: function () { go('clients/' + b.client_id); } },
          h('div', { class: 'main' }, h('div', { class: 't' }, b.client_name), h('div', { class: 's' }, b.service + (b.campaign ? ' \u00b7 ' + b.campaign : '') + ' \u00b7 due ' + nice(b.due_date))),
          h('div', { class: 'end' }, h('div', { class: 'num strong' }, inr(b.balance_inr)), pill(b.stage))));
      });
      d.attention.renewals.slice(0, 6).forEach(function (b) {
        attention.push(h('li', { class: 'row tap', onclick: function () { go('clients/' + b.client_id); } },
          h('div', { class: 'main' }, h('div', { class: 't' }, b.client_name), h('div', { class: 's' }, b.contract_ends ? b.service + ' contract ends ' + nice(b.contract_ends) : b.service + ' renews ' + nice(b.due_date))),
          h('div', { class: 'end' }, b.contract_ends ? pill('Ends', 'soon') : h('div', { class: 'num' }, inr(b.balance_inr)), b.contract_ends ? '' : pill('Renewal', 'soon'))));
      });
      d.attention.overdue_tasks.slice(0, 5).forEach(function (t) {
        attention.push(h('li', { class: 'row tap', onclick: function () { go('tasks'); } },
          h('div', { class: 'main' }, h('div', { class: 't' }, t.title), h('div', { class: 's' }, t.client_name + ' \u00b7 ' + t.pending_qty + ' of ' + t.package_qty + ' pending')),
          h('div', { class: 'end' }, pill('Delivery late', 'late'))));
      });
      if (d.attention.approvals_pending) attention.unshift(h('li', { class: 'row tap', onclick: function () { go('approvals'); } },
        h('div', { class: 'main' }, h('div', { class: 't' }, d.attention.approvals_pending + ' change request' + (d.attention.approvals_pending === 1 ? '' : 's') + (isAdmin() ? ' to approve' : ' waiting for an Admin'))),
        h('div', { class: 'end' }, pill('Approvals', 'soon'))));

      var anchors = d.anchors.map(function (c) {
        return h('li', { class: 'row tap', onclick: function () { go('clients/' + c.client_id); } },
          h('span', { class: 'star', html: ICON.star }),
          h('div', { class: 'main' }, h('div', { class: 't' }, c.name), h('div', { class: 's' }, (c.salesperson_name ? 'Held by ' + c.salesperson_name + ' \u00b7 ' : '') + inr(c.monthly_value) + ' a month')),
          h('div', { class: 'end' }, h('div', { class: 'num strong' }, inr(c.collected_ytd)), h('div', { class: 'tiny muted' }, 'this year')));
      });
      v.appendChild(h('div', { class: 'grid two' },
        card('Needs attention', list(attention, 'All clear: nothing overdue, no renewals this week.')),
        card('Anchor clients', list(anchors, 'No anchor clients yet. A client becomes an anchor at ' + inr(d.split.threshold) + ' a month.'), h('span', { class: 'muted' }, inr(d.split.threshold) + '+/month'))));

      if (d.by_salesperson && d.by_salesperson.length) {
        v.appendChild(card('By salesperson', h('div', { class: 'scroll-x' }, h('table', { class: 'data' },
          h('thead', {}, h('tr', {}, h('th', {}, 'Salesperson'), h('th', { class: 'r' }, 'Clients'), h('th', { class: 'r' }, 'Monthly value'), h('th', { class: 'r' }, 'Collected ' + y), h('th', { class: 'r' }, 'Balance due'))),
          h('tbody', {}, d.by_salesperson.map(function (s) {
            return h('tr', {}, h('td', {}, s.name), h('td', { class: 'r' }, s.clients), h('td', { class: 'r num' }, inr(s.monthly_value)), h('td', { class: 'r num' }, inr(s.collected_ytd)), h('td', { class: 'r num' + (s.balance_due ? ' bad' : '') }, inr(s.balance_due)));
          }))))));
      }
    });
  }

  function splitBlock(sp) {
    var total = sp.anchor.monthly_value + sp.regular.monthly_value || 1;
    var row = function (name, g, color) {
      return h('div', { class: 'split-row' }, h('div', { class: 'split-name' }, h('i', { style: 'background:' + color }), name, h('span', { class: 'muted' }, ' \u00b7 ' + g.count)),
        h('div', { class: 'split-nums num' }, h('span', {}, inr(g.monthly_value) + '/mo'), h('span', { class: 'muted' }, inr(g.collected_month) + ' this month'), h('span', { class: 'muted' }, inr(g.collected_ytd) + ' this year')));
    };
    return h('div', { class: 'pad' },
      h('div', { class: 'split-bar' }, h('i', { style: 'width:' + (sp.anchor.monthly_value / total * 100) + '%;background:var(--accent)' }), h('i', { style: 'width:' + (sp.regular.monthly_value / total * 100) + '%;background:var(--chart-2)' })),
      row('Anchor', sp.anchor, 'var(--accent)'), row('Regular', sp.regular, 'var(--chart-2)'));
  }

  function homeService(v, d) {
    var t = d.tasks;
    v.appendChild(h('div', { class: 'tiles' },
      tile('Open tasks', String(t.open), { onclick: function () { go('tasks'); } }),
      tile('Delivery overdue', String(t.overdue.length), { tone: t.overdue.length ? 'alert' : '' }),
      tile('Due this week', String(t.due_this_week.length)),
      tile('Units pending', String(t.pending_units), { tone: 'brand' })));
    v.appendChild(h('div', { class: 'grid two' },
      card('Delivery overdue', list(t.overdue.map(taskRow), 'Nothing overdue.')),
      card('Due this week', list(t.due_this_week.map(taskRow), 'Nothing due this week.'))));
  }

  /* ---------- Clients ---------- */
  function viewClients(v, rest) {
    if (rest[0]) return clientPage(v, rest[0]);
    setTop('Clients', [addBtn('Add client', function () { clientForm(); })]);
    var f = JSON.parse(sessionStorage.getItem('lwx_cf2') || 'null') || { q: '', kind: '', status: 'Active', sp: '', pay: '' };
    screen(v, 'clients', {}, function (d) {
      var all = d.rows;
      var draw = function (keep) {
        sessionStorage.setItem('lwx_cf2', JSON.stringify(f));
        var rows = all.filter(function (c) {
          if (f.status && c.status !== f.status) return false;
          if (f.kind === 'Anchor' && !c.anchor) return false;
          if (f.kind === 'Regular' && c.anchor) return false;
          if (f.sp && c.salesperson !== f.sp) return false;
          if (f.pay === 'due' && !c.balance_due) return false;
          if (f.pay === 'late' && !/Overdue/.test(c.payment_state)) return false;
          if (f.q && JSON.stringify(c).toLowerCase().indexOf(f.q.toLowerCase()) < 0) return false;
          return true;
        });
        if (!keep) {
          clear(v);
          var bar = h('div', { class: 'toolbar' });
          var q = h('input', { type: 'search', placeholder: 'Search clients', 'aria-label': 'Search clients', value: f.q });
          q.addEventListener('input', function () { f.q = q.value; clearTimeout(q._t); q._t = setTimeout(function () { draw(true); }, 200); });
          bar.appendChild(q);
          var sel = function (key, label, opts) {
            var s = h('select', { 'aria-label': label, class: f[key] ? 'on' : null, onchange: function () { f[key] = s.value; draw(); } }, h('option', { value: '' }, label), opts.map(function (o) { return h('option', { value: o[0] }, o[1]); }));
            s.value = f[key] || ''; bar.appendChild(s);
          };
          sel('status', 'Any status', [['Active', 'Active'], ['Paused', 'Paused'], ['Ended', 'Ended']]);
          if (seesMoney()) {
            sel('kind', 'Anchor and regular', [['Anchor', 'Anchor only'], ['Regular', 'Regular only']]);
            sel('pay', 'Any payment state', [['due', 'Balance due'], ['late', 'Overdue']]);
          }
          if (isAdmin()) sel('sp', 'Any salesperson', Object.keys(S.maps.Team).filter(function (k) { return S.maps.Team[k].role === 'Salesperson' || S.maps.Team[k].role === 'Admin'; }).map(function (k) { return [k, S.maps.Team[k].name]; }));
          v.appendChild(bar);
          v.appendChild(h('div', { id: 'csum', class: 'summary-line' }));
          v.appendChild(h('div', { id: 'cgrid', class: 'client-grid' }));
        }
        var mv = rows.reduce(function (s, c) { return s + (c.monthly_value || 0); }, 0), due = rows.reduce(function (s, c) { return s + (c.balance_due || 0); }, 0);
        add(clear($('csum')), [h('strong', {}, rows.length + (rows.length === 1 ? ' client' : ' clients')), seesMoney() ? ' \u00b7 ' + inr(mv) + ' a month' + (due ? ' \u00b7 ' : '') : '', due ? h('span', { class: 'bad' }, inr(due) + ' due') : '']);
        var grid = clear($('cgrid'));
        if (!rows.length) {
          grid.appendChild(h('div', { class: 'card empty-state' }, all.length ? 'No clients match these filters.' :
            h('div', {}, h('strong', {}, 'Add your first client.'), h('p', { class: 'muted' }, 'Name and phone, then each service they pay for. Billing, renewals and tasks follow from there.'), addBtn('Add client', function () { clientForm(); }))));
          return;
        }
        rows.forEach(function (c) {
          grid.appendChild(h('button', { class: 'client-card' + (c.anchor ? ' anchor' : ''), onclick: function () { go('clients/' + c.client_id); } },
            h('div', { class: 'cc-top' }, h('div', { class: 'cc-name' }, c.name), c.approval === 'Awaiting' ? pill('Awaiting approval', 'soon') : c.approval === 'Rejected' ? pill('Rejected', 'late') : c.anchor ? h('span', { class: 'anchor-badge' }, h('span', { html: ICON.star }), 'Anchor') : pill(c.status)),
            h('div', { class: 'cc-meta' }, [c.salesperson_name, c.city].filter(Boolean).join(' \u00b7 ') || '\u00a0'),
            seesMoney() ? h('div', { class: 'cc-fee num' }, c.monthly_value ? inr(c.monthly_value) : '\u2013', h('span', { class: 'muted' }, c.monthly_value ? ' / month' : ' no active service')) : '',
            c.services && c.services.length ? h('div', { class: 'cc-tags' }, c.services.map(function (x) { return h('span', { class: 'tag' }, x); })) : '',
            seesMoney() ? h('div', { class: 'cc-foot' },
              c.balance_due ? h('span', { class: /Overdue/.test(c.payment_state) ? 'bad' : 'warn' }, inr(c.balance_due) + ' ' + c.payment_state.toLowerCase()) : h('span', { class: 'good' }, c.payment_state),
              c.next_due_date ? h('span', { class: 'muted' }, 'next due ' + nice(c.next_due_date)) : '',
              c.open_tasks ? h('span', { class: 'muted' }, c.open_tasks + ' open task' + (c.open_tasks === 1 ? '' : 's')) : '') : ''));
        });
      };
      draw();
    });
  }

  function clientPage(v, id) {
    if (S.drawn !== S.route) setTop('Client', []);
    screen(v, 'client', { client_id: id }, function (d) {
      var c = d.client; clear(v);
      var back = h('button', { class: 'btn ghost small', onclick: function () { go('clients'); } }, '\u2190 All clients');
      setTop(c.name, [seesMoney() ? h('button', { class: 'btn', onclick: function () { editRecord('Clients', c, render); } }, 'Edit') : ''].filter(Boolean),
        [c.status && c.status !== 'Active' ? c.status : '', d.anchor ? 'Anchor client' : seesMoney() ? 'Regular client' : '', c.salesperson_name ? 'held by ' + c.salesperson_name : '', c.city].filter(Boolean).join(' \u00b7 '));
      v.appendChild(back);
      if (c.approval === 'Awaiting') v.appendChild(h('div', { class: 'notice' }, 'This client is waiting for an Admin\'s approval. It is left out of totals until then.'));
      if (c.approval === 'Rejected') v.appendChild(h('div', { class: 'notice bad' }, 'An Admin rejected this client. See My requests for the reason.'));
      if (d.requests && d.requests.length) v.appendChild(h('div', { class: 'notice' }, d.requests.length + ' change' + (d.requests.length === 1 ? '' : 's') + ' waiting for approval: ' + d.requests.map(function (x) { return x.summary; }).join('; ')));

      var contact = h('div', { class: 'contact-row' },
        c.phone ? h('a', { class: 'btn small', href: 'tel:' + c.phone }, h('span', { html: ICON.phone }), c.phone) : '',
        c.phone ? h('a', { class: 'btn small', href: waLink(c.phone, 'Hello ' + (c.contact_name || c.name) + ','), target: '_blank', rel: 'noopener' }, h('span', { html: ICON.chat }), 'WhatsApp') : '',
        c.contact_name ? h('span', { class: 'muted' }, c.contact_name) : '');
      if (!seesMoney()) { v.appendChild(card('Tasks', list(d.tasks.map(taskRow), 'No tasks.'))); return; }

      v.appendChild(h('div', { class: 'tiles' },
        tile('Monthly value', inr(d.monthly_value), { tone: d.anchor ? 'brand' : '', sub: d.anchor ? 'Anchor client' : 'Regular client' }),
        tile('Balance due', inr(d.balance_due), { tone: d.balance_due ? 'alert' : '' }),
        tile('Collected this year', inr(d.payments.filter(function (p) { return String(p.date).slice(0, 4) === todayIso().slice(0, 4); }).reduce(function (s, p) { return s + Number(p.amount_inr || 0); }, 0))),
        d.margin ? tile('Margin this year', d.margin.margin_pct === null ? '\u2013' : d.margin.margin_pct + '%', { sub: inr(d.margin.delivery_cost) + ' delivery cost' }) : tile('Open tasks', String(d.tasks.filter(function (t) { return t.status === 'Open'; }).length))));
      v.appendChild(contact);

      var svc = d.services.map(function (s) {
        return h('li', { class: 'row tap', onclick: function () { editRecord('Services', s, render); } },
          h('div', { class: 'main' }, h('div', { class: 't' }, s.service + (s.campaign ? ' \u00b7 ' + s.campaign : '')),
            h('div', { class: 's' }, inr(s.amount_inr) + ' ' + s.contract_type.toLowerCase() + (s.contract_type !== 'Monthly' ? ' (' + inr(s.monthly_value) + '/mo)' : '') + (s.included_units ? ' \u00b7 ' + s.included_units + ' ' + s.unit + (Number(s.included_units) === 1 ? '' : 's') : '') + (s.status === 'Ended' || (s.end_date && s.next_due_date > s.end_date) ? '' : ' \u00b7 next due ' + nice(s.next_due_date)) + (s.end_date ? (s.status === 'Ended' ? ' \u00b7 ended ' : ' \u00b7 ends ') + nice(s.end_date) : ''))),
          h('div', { class: 'end svc-end' }, pill(s.status),
            s.status === 'Ended' || s.end_date ? h('button', { class: 'btn small', onclick: function (e) { e.stopPropagation(); restartForm(s, c, d.billing); } }, 'Restart') : '',
            s.status === 'Ended' ? '' : h('button', { class: 'btn small', onclick: function (e) { e.stopPropagation(); endForm(s, c); } }, s.end_date ? 'Change last day' : 'End contract')));
      });
      v.appendChild(card('Services', list(svc, 'No services yet.'), h('button', { class: 'btn small', onclick: function () { serviceForm(c); } }, '+ Add service')));

      var tdy = todayIso();
      var curP = d.billing.filter(function (b) { return !isClosed(b) && b.period_start <= tdy && b.period_end >= tdy; });
      var allP = sumPeriods(d.billing);
      v.appendChild(card('Collected and pending', h('div', { class: 'psum-grid' },
        summaryBlock('Current period', sumPeriods(curP), curP.length ? curP.length + ' service' + (curP.length === 1 ? '' : 's') + ' running now' : 'nothing running today'),
        summaryBlock('All periods so far', allP, 'Pending here is the Balance due'))));
      v.appendChild(card('Billing periods', billingTable(d.billing, c, render)));
      if (d.delivery_costs) {
        var DC = d.delivery_costs, M = d.margin;
        var dlines = DC.lines.map(function (l) {
          return h('li', { class: 'row' }, h('div', { class: 'main' }, h('div', { class: 't' }, l.service + ' \u00b7 ' + monthName(l.month) + ' ' + l.month.slice(0, 4)),
            h('div', { class: 's' }, l.rate === null ? l.units + ' delivered \u00b7 no cost rate set for ' + l.service : l.units + ' ' + (l.unit || 'unit') + (l.units === 1 ? '' : 's') + ' \u00d7 ' + inr(l.rate) + (l.paid_to ? ' \u00b7 ' + l.paid_to : ''))),
            h('div', { class: 'num strong' + (l.rate === null ? ' muted' : '') }, l.rate === null ? '\u2013' : inr(l.amount)));
        });
        v.appendChild(card('Costs for this client', h('div', {},
          h('div', { class: 'psum-figs num', style: 'padding:2px 16px 12px' },
            h('div', {}, h('div', { class: 'bf-k' }, 'Delivery ' + M.year), h('div', { class: 'psum-v' }, inr(M.delivery_only))),
            h('div', {}, h('div', { class: 'bf-k' }, 'Other costs ' + M.year), h('div', { class: 'psum-v' }, inr(M.direct_costs))),
            h('div', {}, h('div', { class: 'bf-k' }, 'Margin ' + M.year), h('div', { class: 'psum-v ' + (M.margin < 0 ? 'bad' : 'good') }, inr(M.margin)))),
          list(dlines, 'Delivery costs appear here as tasks are marked delivered, priced by the cost rates on the Costs page.'))));
      }
      v.appendChild(h('div', { class: 'grid two' },
        card('Tasks', list(d.tasks.map(taskRow), 'No tasks.'), h('button', { class: 'btn small', onclick: function () { editRecord('Tasks', null, render, { client_id: c.client_id }); } }, '+ Task')),
        card('Payments', list(d.payments.map(function (p) {
          return h('li', { class: 'row' }, h('div', { class: 'main' }, h('div', { class: 't num' }, inr(p.amount_inr)), h('div', { class: 's' }, nice(p.date) + ' \u00b7 ' + p.method + (p.note ? ' \u00b7 ' + p.note : '') + ' \u00b7 ' + p.billing_id)),
            isAdmin() ? h('button', { class: 'btn ghost small danger', onclick: function () {
              if (!confirm('Delete this payment of ' + inr(p.amount_inr) + '? Use only for a wrong entry.')) return;
              api('delete', { table: 'Payments', id: p.payment_id }).then(function () { toast('Deleted'); render(); }).catch(function (e) { toast(e.message); });
            } }, 'Delete') : '');
        }), 'No payments yet.'))));
      v.appendChild(card('Reminders', list(d.reminders.map(reminderRow), 'No reminders.'), h('button', { class: 'btn small', onclick: function () { editRecord('Reminders', null, render, { client_id: c.client_id }); } }, '+ Reminder')));
    });
  }

  // Billing periods with status, payment and invoice actions.
  // Billed / Collected / Pending for one period, with a bar showing how much is in.
  function billFigures(billed, got, left) {
    billed = Number(billed) || 0; got = Number(got) || 0; left = Number(left) || 0;
    return h('div', { class: 'bill-figs num' },
      h('div', { class: 'bf' }, h('span', { class: 'bf-k' }, 'Billed'), h('span', { class: 'bf-v' }, inr(billed))),
      h('div', { class: 'bf' }, h('span', { class: 'bf-k' }, 'Collected'), h('span', { class: 'bf-v good' }, inr(got))),
      h('div', { class: 'bf' }, h('span', { class: 'bf-k' }, 'Pending'), h('span', { class: 'bf-v' + (left ? ' bad' : '') }, inr(left))),
      h('div', { class: 'bf-bar' }, progress(got, billed)));
  }
  // Totals for a set of periods: billed, collected against them, still pending.
  function sumPeriods(rows) {
    return rows.filter(function (b) { return !isClosed(b); }).reduce(function (t, b) {
      t.billed += Number(b.amount_inr) || 0; t.collected += Number(b.received_inr) || 0; t.pending += Number(b.balance_inr) || 0; t.count++; return t;
    }, { billed: 0, collected: 0, pending: 0, count: 0 });
  }
  function summaryBlock(title, t, note) {
    return h('div', { class: 'psum' },
      h('div', { class: 'psum-head' }, h('strong', {}, title), note ? h('span', { class: 'muted small' }, note) : ''),
      h('div', { class: 'psum-figs num' },
        h('div', {}, h('div', { class: 'bf-k' }, 'Billed'), h('div', { class: 'psum-v' }, inr(t.billed))),
        h('div', {}, h('div', { class: 'bf-k' }, 'Collected'), h('div', { class: 'psum-v good' }, inr(t.collected))),
        h('div', {}, h('div', { class: 'bf-k' }, 'Pending'), h('div', { class: 'psum-v' + (t.pending ? ' bad' : '') }, inr(t.pending)))),
      progress(t.collected, t.billed));
  }

  function isClosed(b) { return b.status === 'Cancelled' || b.status === 'Declined'; }

  function billingTable(rows, client, after) {
    if (!rows.length) return h('div', { class: 'empty' }, 'Billing periods appear here automatically from each service.');
    return h('ul', { class: 'list' }, rows.map(function (b) {
      return h('li', { class: 'row bill-row' },
        h('div', { class: 'main' },
          h('div', { class: 't' }, (b.client_name && !client ? b.client_name + ' \u00b7 ' : '') + b.service + (b.campaign ? ' \u00b7 ' + b.campaign : '')),
          h('div', { class: 's' }, nice(b.period_start) + ' to ' + nice(b.period_end) + ' \u00b7 due ' + nice(b.due_date) + (b.invoice_no ? ' \u00b7 ' + b.invoice_no : '')),
          b.status === 'Declined' ? h('div', { class: 's' }, 'Declined ' + nice(b.declined_on) + (b.decline_reason ? ': ' + b.decline_reason : '') + ' \u00b7 ' + inr(b.amount_inr) + ' not owed') : ''),
        isClosed(b) ? '' : billFigures(b.amount_inr, b.received_inr, b.balance_inr),
        pill(b.status),
        isClosed(b) ? '' : h('div', { class: 'bill-actions' },
          h('button', { class: 'btn small', onclick: function () { periodForm(b, after); } }, 'Edit'),
          b.can_decline ? h('button', { class: 'btn small', onclick: function () { declineForm(b, after); } }, 'Mark declined') : '',
          b.balance_inr ? h('button', { class: 'btn small primary', onclick: function () { paymentForm(b, after); } }, 'Record payment') : '',
          h('button', { class: 'btn small', title: 'Invoice PDF', onclick: function (e) { makeInvoice(b, e.currentTarget); } }, h('span', { html: ICON.doc }), 'Invoice'),
          b.balance_inr && b.phone ? h('a', { class: 'btn small', target: '_blank', rel: 'noopener', title: 'Send a WhatsApp reminder',
            href: waLink(b.phone, 'Hello, a gentle reminder from Lighthouseworx Digital: ' + inr(b.balance_inr) + ' is due for ' + b.service + (b.campaign ? ' (' + b.campaign + ')' : '') + ', ' + nice(b.period_start) + ' to ' + nice(b.period_end) + (b.invoice_no ? ', invoice ' + b.invoice_no : '') + '. Thank you!') },
            h('span', { html: ICON.chat }), 'Remind') : ''));
    }));
  }

  /* ---------- contract changes: edit a period, declined, end, restart ---------- */
  var CONTRACT_MONTHS = { Monthly: 1, Quarterly: 3, 'Six-monthly': 6, Yearly: 12 };

  function contractSave(text, action, params, done, after, cls) {
    var btn = h('button', { class: 'btn ' + (cls || 'primary'), onclick: function () {
      btn.disabled = true;
      api(action, params()).then(function (res) { closeSheet(); saved(res, done); loadMaps(true).then(function () { (after || render)(); }); })
        .catch(function (e) { btn.disabled = false; toast(e.message); });
    } }, isSales() ? 'Send for approval' : text);
    return h('div', { class: 'form-actions' }, h('button', { class: 'btn', onclick: closeSheet }, 'Cancel'), btn);
  }
  // Shown only when no other service of the client carries on.
  function endClientSelect(name, last) {
    var sel = h('select', {}, h('option', { value: 'No' }, 'No, keep the client Active'), h('option', { value: 'Yes' }, 'Yes, mark the client as Ended'));
    return { value: function () { return last ? sel.value : 'No'; },
      field: last ? fieldWrap(name + ' has no other running service. Mark the client as Ended too?', sel, 'Takes effect once the last day has passed. Their history and any money owed stay on record.') : '' };
  }

  function periodForm(b, after) {
    var start = h('input', { type: 'date', value: b.period_start }), end = h('input', { type: 'date', value: b.period_end }),
      due = h('input', { type: 'date', value: b.due_date }), deliver = h('input', { type: 'date', value: b.delivery_by || b.period_end }),
      amt = h('input', { type: 'number', inputmode: 'numeric', value: b.amount_inr }), shift = h('input', { type: 'checkbox' });
    var touched = {}, gap = Math.round((new Date(b.due_date) - new Date(b.period_start)) / 864e5), own = b.delivery_by && b.delivery_by !== b.period_end;
    due.addEventListener('input', function () { touched.due = 1; }); deliver.addEventListener('input', function () { touched.deliver = 1; });
    var followEnd = function () { if (!touched.deliver && !own) deliver.value = end.value; };
    end.addEventListener('input', function () { touched.end = 1; followEnd(); });
    start.addEventListener('input', function () {
      if (!start.value) return;
      if (!touched.end) end.value = addDays(addMonthsIso(start.value, CONTRACT_MONTHS[b.contract_type] || 1), -1);
      if (!touched.due) due.value = addDays(start.value, gap);
      followEnd();
    });
    openSheet('Edit billing period', [
      h('p', { class: 'muted' }, (b.client_name ? b.client_name + ' \u00b7 ' : '') + b.service + (b.campaign ? ' \u00b7 ' + b.campaign : '')),
      h('div', { class: 'two-col' }, fieldWrap('Period starts', start), fieldWrap('Period ends', end)),
      h('div', { class: 'two-col' }, fieldWrap('Payment due', due), fieldWrap('Deliver by', deliver, 'Deadline of the task for this period')),
      fieldWrap('Fee for this period (\u20b9)', amt, b.received_inr ? inr(b.received_inr) + ' already received' : 'Changes this period only'),
      h('label', { class: 'check-line' }, shift, h('span', {}, 'Shift the following periods too', h('small', { class: 'muted', style: 'display:block' }, 'The next period starts the day after this one ends, and so on.'))),
      b.invoice_no ? h('p', { class: 'muted small' }, 'Invoice ' + b.invoice_no + ' is already made. Press Invoice again afterwards for a PDF with the changes.') : '',
      contractSave('Save', 'edit_period', function () {
        return { billing_id: b.billing_id, period_start: start.value, period_end: end.value, due_date: due.value, amount_inr: amt.value, delivery_by: deliver.value, shift_following: shift.checked };
      }, 'Period saved', after)]);
  }

  function declineForm(b, after) {
    var date = h('input', { type: 'date', value: todayIso(), max: todayIso() }), why = h('input', { type: 'text', placeholder: 'e.g. Budget, moved in-house (optional)' });
    var ec = endClientSelect(b.client_name, b.last_service);
    openSheet('Client declined this period', [
      h('p', {}, h('strong', {}, b.client_name + ' \u00b7 ' + b.service + (b.campaign ? ' \u00b7 ' + b.campaign : '')), h('br'), nice(b.period_start) + ' to ' + nice(b.period_end) + ' \u00b7 ' + inr(b.amount_inr)),
      h('p', { class: 'muted' }, 'This fee, and any later period of this service, is no longer owed, and the tasks for them are closed. The ' + b.service + ' contract ends with the period before this one. Earlier unpaid fees stay owed.'),
      h('div', { class: 'two-col' }, fieldWrap('Declined on', date), fieldWrap('Reason', why)),
      ec.field,
      contractSave('Mark declined and end contract', 'decline_period', function () { return { billing_id: b.billing_id, date: date.value, reason: why.value, end_client: ec.value() }; }, 'Declined, contract ends', after, 'danger')]);
  }

  function endForm(s, c) {
    var date = h('input', { type: 'date', value: s.end_date || todayIso() }), why = h('input', { type: 'text', placeholder: 'Optional' });
    var ec = endClientSelect(c.name, s.last_service);
    openSheet('End contract', [
      h('p', {}, h('strong', {}, c.name + ' \u00b7 ' + s.service + (s.campaign ? ' \u00b7 ' + s.campaign : ''))),
      h('p', { class: 'muted' }, 'Work continues until the last day. Unpaid periods that start after it are dropped; everything before it stays owed.'),
      h('div', { class: 'two-col' }, fieldWrap('Last day', date), fieldWrap('Reason', why)),
      ec.field,
      contractSave('End contract', 'end_service', function () { return { service_id: s.service_id, end_date: date.value, reason: why.value, end_client: ec.value() }; }, 'Contract end saved', render, 'danger')]);
  }

  function restartForm(s, c, billing) {
    var last = billing.filter(function (b) { return b.service_id === s.service_id && !isClosed(b); }).map(function (b) { return b.period_end; }).sort().pop();
    var first = last && last >= todayIso() ? addDays(last, 1) : todayIso();
    var date = h('input', { type: 'date', value: first, min: last ? addDays(last, 1) : null });
    openSheet('Restart contract', [
      h('p', {}, h('strong', {}, c.name + ' \u00b7 ' + s.service + (s.campaign ? ' \u00b7 ' + s.campaign : ''))),
      h('p', { class: 'muted' }, 'A new ' + s.contract_type.toLowerCase() + ' cycle of ' + inr(s.amount_inr) + ' begins on this date. The history stays as it is.' + (c.status !== 'Active' ? ' The client becomes Active again.' : '')),
      fieldWrap('Restarts on', date),
      contractSave('Restart', 'restart_service', function () { return { service_id: s.service_id, start_date: date.value }; }, 'Contract restarted', render)]);
  }

  function paymentForm(b, after) {
    var amt = h('input', { type: 'number', inputmode: 'numeric', value: b.balance_inr });
    var date = h('input', { type: 'date', value: todayIso() });
    var method = h('select', {}, S.meta.lists.payment_method.map(function (m) { return h('option', { value: m }, m); }));
    var note = h('input', { type: 'text', placeholder: 'UTR or cheque number (optional)' });
    var save = h('button', { class: 'btn primary', onclick: function () {
      if (!(Number(amt.value) > 0)) { toast('Enter the amount received'); return; }
      save.disabled = true;
      api('record_payment', { billing_id: b.billing_id, amount_inr: amt.value, date: date.value, method: method.value, note: note.value })
        .then(function (res) { closeSheet(); saved(res, Number(amt.value) < b.balance_inr ? 'Part payment saved' : 'Payment saved'); (after || render)(); })
        .catch(function (e) { save.disabled = false; toast(e.message); });
    } }, 'Save payment');
    openSheet('Payment from ' + (b.client_name || ''), [
      h('p', { class: 'muted' }, b.service + (b.campaign ? ' \u00b7 ' + b.campaign : '') + ', ' + nice(b.period_start) + ' to ' + nice(b.period_end) + '. ' + inr(b.balance_inr) + ' due of ' + inr(b.amount_inr) + '.'),
      h('div', { class: 'two-col' }, fieldWrap('Amount received (\u20b9)', amt, 'Less than the balance is fine: it is saved as a part payment.'), fieldWrap('Date received', date)),
      h('div', { class: 'two-col' }, fieldWrap('Method', method), fieldWrap('Reference', note)),
      isSales() ? h('p', { class: 'muted small' }, 'An Admin approves the payment before it counts.') : '',
      h('div', { class: 'form-actions' }, h('button', { class: 'btn', onclick: closeSheet }, 'Cancel'), save)]);
  }

  function makeInvoice(b, btn) {
    var label = btn.lastChild.textContent; btn.disabled = true; btn.lastChild.textContent = 'Making\u2026';
    api('invoice', { billing_id: b.billing_id }).then(function (inv) {
      btn.disabled = false; btn.lastChild.textContent = label;
      var bytes = atob(inv.pdf_base64), arr = new Uint8Array(bytes.length);
      for (var i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
      var blob = new Blob([arr], { type: 'application/pdf' }), url = URL.createObjectURL(blob);
      var file = typeof File !== 'undefined' ? new File([blob], inv.file_name, { type: 'application/pdf' }) : null;
      openSheet('Invoice ' + inv.invoice_no, [
        h('p', {}, inv.client_name + ' \u00b7 ' + inr(inv.total_inr)),
        h('p', { class: 'muted small' }, 'Saved in Drive under Lighthouseworx Dashboard > Invoices.'),
        h('div', { class: 'form-actions' },
          inv.file_url ? h('a', { class: 'btn', href: inv.file_url, target: '_blank', rel: 'noopener' }, 'Open in Drive') : '',
          file && navigator.canShare && navigator.canShare({ files: [file] }) ? h('button', { class: 'btn', onclick: function () { navigator.share({ files: [file], title: inv.file_name }).catch(function () { }); } }, 'Share') : '',
          h('a', { class: 'btn primary', href: url, download: inv.file_name }, 'Download PDF'))]);
      render();
    }).catch(function (e) { btn.disabled = false; btn.lastChild.textContent = label; toast(e.message); });
  }

  /* ---------- the client form: client, then one block per service ---------- */
  function fieldWrap(labelText, el, hint) { return h('label', { class: 'field' }, h('span', {}, labelText), el, hint ? h('small', {}, hint) : ''); }

  function serviceBlock(n, onRemove) {
    var I = {}, name = 'svc' + n + '_' + Date.now();
    var radios = h('div', { class: 'radio-grid', role: 'radiogroup', 'aria-label': 'Service' }, S.meta.lists.service.map(function (s, i) {
      var r = h('input', { type: 'radio', name: name, value: s });
      if (i === 0 && n === 1) r.checked = false;
      return h('label', { class: 'radio' }, r, h('span', {}, s));
    }));
    I.radios = radios;
    I.campaign = h('input', { type: 'text', placeholder: 'e.g. Crown (optional)' });
    I.contract_type = h('select', {}, S.meta.lists.contract_type.map(function (x) { return h('option', { value: x }, x); }));
    I.amount_inr = h('input', { type: 'number', inputmode: 'numeric', placeholder: '20000' });
    I.included_units = h('input', { type: 'number', inputmode: 'numeric', placeholder: '12' });
    I.unit = h('select', {}, S.meta.lists.unit.map(function (x) { return h('option', { value: x }, x + 's'); }));
    I.start_date = h('input', { type: 'date', value: todayIso() });
    I.end_date = h('input', { type: 'date' });
    var amtLabel = h('span', {}, 'Fee per month (\u20b9)');
    // Fee status for the first period (handwritten spec: status, date received or date pending, renewal date).
    I.fee_status = h('select', {}, h('option', { value: 'Pending' }, 'Pending'), h('option', { value: 'Collected' }, 'Collected'));
    I.date_collected = h('input', { type: 'date', value: todayIso(), max: todayIso() });
    I.amount_collected = h('input', { type: 'number', inputmode: 'numeric', placeholder: 'Full fee' });
    I.method = h('select', {}, S.meta.lists.payment_method.map(function (x) { return h('option', { value: x }, x); }));
    I.date_pending = h('input', { type: 'date', value: todayIso() });
    var renews = h('div', { class: 'renews num' });
    var pendingTouched = false;
    I.date_pending.addEventListener('input', function () { pendingTouched = true; });
    var sync = function () {
      var col = I.fee_status.value === 'Collected';
      [I.date_collected, I.amount_collected, I.method].forEach(function (x) { x.disabled = !col; });
      I.date_pending.disabled = col;
      if (!pendingTouched) I.date_pending.value = I.start_date.value;
      I.amount_collected.placeholder = I.amount_inr.value ? 'Full fee: ' + inr(I.amount_inr.value) : 'Full fee';
      var months = { Monthly: 1, Quarterly: 3, 'Six-monthly': 6, Yearly: 12 }[I.contract_type.value];
      renews.textContent = I.start_date.value ? nice(addMonthsIso(I.start_date.value, months)) : '\u2013';
      amtLabel.textContent = 'Fee per ' + ({ Monthly: 'month', Quarterly: 'quarter', 'Six-monthly': 'six months', Yearly: 'year' })[I.contract_type.value] + ' (\u20b9)';
    };
    [I.fee_status, I.contract_type, I.start_date, I.amount_inr].forEach(function (x) { x.addEventListener('change', sync); x.addEventListener('input', sync); });
    var el = h('div', { class: 'svc-block' },
      h('div', { class: 'svc-head' }, h('strong', {}, 'Service ' + n), onRemove ? h('button', { class: 'btn ghost small danger', onclick: function () { el.remove(); onRemove(); } }, 'Remove') : ''),
      h('div', { class: 'field' }, h('span', {}, 'Service (pick one)'), radios),
      h('div', { class: 'two-col' }, fieldWrap('Campaign or property', I.campaign), fieldWrap('Contract', I.contract_type, 'Paid upfront each period')),
      h('div', { class: 'two-col' }, h('label', { class: 'field' }, amtLabel, I.amount_inr), h('div', { class: 'two-col tight' }, fieldWrap('Units each period', I.included_units, 'Tasks to deliver; 1 if blank'), fieldWrap('Unit', I.unit))),
      h('div', { class: 'two-col' }, fieldWrap('Start date', I.start_date, 'The first period starts and falls due here'), h('div', { class: 'field' }, h('span', {}, 'Renews on'), renews, h('small', {}, 'Worked out from the contract'))),
      h('div', { class: 'fee-status' },
        h('div', { class: 'two-col' }, fieldWrap('Fee status (first period)', I.fee_status), fieldWrap('Date pending', I.date_pending, 'Only when pending: the date it fell due')),
        h('div', { class: 'two-col' }, fieldWrap('Date collected', I.date_collected, 'Only when collected'), h('div', { class: 'two-col tight' }, fieldWrap('Amount collected', I.amount_collected, 'Less = part payment'), fieldWrap('Method', I.method)))),
      fieldWrap('Contract ends', I.end_date, 'Optional'));
    sync();
    return { el: el, read: function () {
      var picked = radios.querySelector('input:checked');
      var col = I.fee_status.value === 'Collected';
      return { service: picked ? picked.value : '', campaign: I.campaign.value.trim(), contract_type: I.contract_type.value, amount_inr: I.amount_inr.value,
        included_units: I.included_units.value, unit: I.included_units.value ? I.unit.value : '', start_date: I.start_date.value, end_date: I.end_date.value,
        opening: col ? { status: 'Collected', date_collected: I.date_collected.value, amount_collected: I.amount_collected.value, method: I.method.value }
          : { status: 'Pending', date_pending: I.date_pending.value } };
    } };
  }

  // from: { meeting, outcome } when a meeting is being closed into this client
  function clientForm(from) {
    var I = {}, mt = from && from.meeting, made = null;
    I.name = h('input', { type: 'text', placeholder: 'e.g. Ruheen Developers' });
    I.phone = h('input', { type: 'tel', inputmode: 'tel', placeholder: '98xxxxxxxx' });
    I.contact_name = h('input', { type: 'text' });
    I.city = h('input', { type: 'text', placeholder: 'Jaipur' });
    I.industry = h('input', { type: 'text', placeholder: 'Real estate' });
    // shown once the data link knows the column
    if (S.meta.tables.Clients.columns.some(function (c) { return c[0] === 'ad_account_ids'; })) I.ad_account_ids = h('input', { type: 'text', placeholder: 'e.g. 1234567890123456' });
    var pick = ('contacts' in navigator && 'ContactsManager' in window) ? h('button', { class: 'btn small', type: 'button', onclick: function () {
      navigator.contacts.select(['name', 'tel'], { multiple: false }).then(function (r) {
        if (!r || !r[0]) return;
        if (r[0].tel && r[0].tel[0]) I.phone.value = r[0].tel[0].replace(/\s+/g, '');
        if (r[0].name && r[0].name[0]) { if (!I.contact_name.value) I.contact_name.value = r[0].name[0]; if (!I.name.value) I.name.value = r[0].name[0]; }
      }).catch(function () { });
    } }, 'Pick from contacts') : '';
    if (isAdmin()) I.salesperson = h('select', {}, h('option', { value: '' }, 'Choose'), Object.keys(S.maps.Team).filter(function (k) { return S.maps.Team[k].role === 'Admin' || S.maps.Team[k].role === 'Salesperson'; }).map(function (k) { return h('option', { value: k }, S.maps.Team[k].name); }));
    if (mt) ['name', 'phone', 'contact_name', 'city', 'salesperson'].forEach(function (k) { if (I[k]) I[k].value = mt[k] || ''; });
    var blocks = [], wrap = h('div', {});
    var addBlock = function () { var b = serviceBlock(blocks.length + 1, blocks.length ? function () { blocks.splice(blocks.indexOf(b), 1); } : null); blocks.push(b); wrap.appendChild(b.el); };
    addBlock();
    var save = h('button', { class: 'btn primary', onclick: function () {
      if (!I.name.value.trim()) { toast('Add the client name'); I.name.focus(); return; }
      var svcs = blocks.map(function (b) { var s = b.read(); s._block = b; return s; }).filter(function (s) { return s.service || s.amount_inr; });
      for (var i = 0; i < svcs.length; i++) if (!svcs[i].service || !(Number(svcs[i].amount_inr) > 0)) { toast('Each service needs a service picked and a fee'); return; }
      for (var j = 0; j < svcs.length; j++) { var o = svcs[j].opening; if (o.status === 'Collected' && Number(o.amount_collected) > Number(svcs[j].amount_inr)) { toast('Amount collected is more than the fee for ' + svcs[j].service); return; } }
      if (!svcs.length && !confirm('Save ' + I.name.value.trim() + ' without a service?\n\nNo billing, payments or tasks are created until a service is added. Pick a service and fee in the form to set them up now.')) return;
      var rec = { name: I.name.value.trim(), phone: I.phone.value.trim(), contact_name: I.contact_name.value.trim(), city: I.city.value.trim(), industry: I.industry.value.trim() };
      if (I.salesperson && I.salesperson.value) rec.salesperson = I.salesperson.value;
      if (I.ad_account_ids && I.ad_account_ids.value.trim()) rec.ad_account_ids = I.ad_account_ids.value.trim();
      save.disabled = true; save.textContent = 'Saving\u2026';
      // if a service fails to save, trying again must not add the client twice
      (made ? Promise.resolve(made) : mt ? api('close_meeting', { meeting_id: mt.meeting_id, record: rec, outcome: from.outcome }) : api('create', { table: 'Clients', record: rec })).then(function (c) {
        made = c;
        return svcs.reduce(function (p, s) { s.client_id = c.client_id; return p.then(function () { var op = s.opening, blk = s._block; delete s.opening; delete s._block; return api('create', { table: 'Services', record: s, opening: op }).then(function () { blocks.splice(blocks.indexOf(blk), 1); blk.el.remove(); }); }); }, Promise.resolve()).then(function () { return c; });
      }).then(function (c) {
        closeSheet(); toast(c.pending_approval ? 'Sent to an Admin for approval' : 'Added ' + c.name);
        loadMaps(true).then(function () { go('clients/' + c.client_id); });
      }).catch(function (e) { save.disabled = false; save.textContent = 'Save client'; toast(e.message); });
    } }, 'Save client');
    openSheet(mt ? 'New client from meeting' : 'New client', [
      mt ? h('p', { class: 'muted small' }, 'Check the details and add the services they agreed to. The meeting is marked Closed when you save.') : '',
      h('div', { class: 'form-step' }, 'Client'),
      fieldWrap('Client or brand name', I.name),
      h('div', { class: 'two-col' }, h('div', { class: 'field' }, h('span', {}, 'Phone'), h('div', { class: 'with-btn' }, I.phone, pick)), fieldWrap('Contact person', I.contact_name)),
      h('div', { class: 'two-col' }, fieldWrap('City', I.city), fieldWrap('Industry', I.industry)),
      I.ad_account_ids ? fieldWrap('Meta ad account ID', I.ad_account_ids, 'If you run their Meta ads. Use the ad account ID, not the Business Manager ID') : '',
      I.salesperson ? fieldWrap('Salesperson who holds this client', I.salesperson) : '',
      h('div', { class: 'form-step' }, 'Services and billing'),
      wrap,
      h('button', { class: 'btn add-svc', type: 'button', onclick: addBlock }, '+ Add another service'),
      isSales() ? h('p', { class: 'muted small' }, 'The client and its services go to an Admin for approval.') : '',
      h('div', { class: 'form-actions' }, h('button', { class: 'btn', onclick: closeSheet }, 'Cancel'), save)]);
  }

  function serviceForm(c) {
    var b = serviceBlock(1, null);
    var save = h('button', { class: 'btn primary', onclick: function () {
      var s = b.read(); s.client_id = c.client_id;
      if (!s.service || !(Number(s.amount_inr) > 0)) { toast('Pick the service and give its fee'); return; }
      save.disabled = true;
      var op = s.opening; delete s.opening;
      api('create', { table: 'Services', record: s, opening: op }).then(function (res) { closeSheet(); saved(res, 'Service added'); render(); }).catch(function (e) { save.disabled = false; toast(e.message); });
    } }, 'Save service');
    openSheet('New service for ' + c.name, [b.el, h('div', { class: 'form-actions' }, h('button', { class: 'btn', onclick: closeSheet }, 'Cancel'), save)]);
  }

  /* ---------- Fees ---------- */
  function viewFees(v) {
    var m = sessionStorage.getItem('lwx_fm') || todayIso().slice(0, 7);
    var pickM = function (x) { sessionStorage.setItem('lwx_fm', x); render(); };
    setTop('Fees', [monthPicker(m, pickM)]);
    var f = { q: '', status: '' };
    screen(v, 'fees', { month: m }, function (d) {
      var T = d.totals; clear(v);
      v.appendChild(h('div', { class: 'tiles five' },
        tile('Collected', inr(T.collected), { tone: 'good', sub: 'payments in ' + monthName(m) }),
        tile('In grace', inr(T.pending), { sub: 'due this month, under ' + d.grace_days + ' days late' }),
        tile('Overdue', inr(T.overdue), { tone: T.overdue ? 'alert' : '', sub: 'over ' + d.grace_days + ' days late' }),
        tile('Past overdue', inr(T.past_overdue), { tone: T.past_overdue ? 'alert' : '', sub: 'carried from earlier months' }),
        tile('Collected in ' + m.slice(0, 4), inr(T.collected_year), { tone: 'brand' })));
      var curRows = d.rows.filter(function (b) { return b.group === 'This month'; }), oldRows = d.rows.filter(function (b) { return b.group !== 'This month'; });
      var ct = sumPeriods(curRows), ot = sumPeriods(oldRows);
      v.appendChild(card('Collected and pending', h('div', { class: 'psum-grid' },
        summaryBlock('Bills due in ' + monthName(m, true), ct, ct.count + ' period' + (ct.count === 1 ? '' : 's')),
        summaryBlock('Carried forward', ot, 'unpaid from earlier months'),
        summaryBlock('Total still to collect', { billed: ct.billed + ot.billed, collected: ct.collected + ot.collected, pending: ct.pending + ot.pending }, 'this month plus carried forward'))));
      var bar = h('div', { class: 'toolbar' });
      var q = h('input', { type: 'search', placeholder: 'Search client or service', 'aria-label': 'Search' });
      var st = h('select', { 'aria-label': 'Status' }, h('option', { value: '' }, 'Any status'), ['Past overdue', 'Overdue', 'Partly paid', 'Pending', 'Upcoming', 'Received'].map(function (x) { return h('option', { value: x }, x); }));
      bar.appendChild(q); bar.appendChild(st);
      v.appendChild(bar);
      var holder = h('div', {}); v.appendChild(holder);
      var draw = function () {
        clear(holder);
        var rows = d.rows.filter(function (b) {
          if (f.status && b.status !== f.status) return false;
          return !f.q || (b.client_name + ' ' + b.service + ' ' + b.campaign).toLowerCase().indexOf(f.q) >= 0;
        });
        var cur = rows.filter(function (b) { return b.group === 'This month'; }), old = rows.filter(function (b) { return b.group !== 'This month'; });
        holder.appendChild(card('Due in ' + monthName(m, true), billingTable(cur, null, render), h('span', { class: 'muted num' }, inr(T.billed) + ' billed')));
        if (old.length) holder.appendChild(card('Carried forward, unpaid from earlier months', billingTable(old, null, render), h('span', { class: 'bad num' }, inr(T.past_overdue))));
      };
      q.addEventListener('input', function () { f.q = q.value.toLowerCase(); draw(); });
      st.addEventListener('change', function () { f.status = st.value; draw(); });
      draw();
      if (d.payments.length) v.appendChild(card('Payments received in ' + monthName(m, true), list(d.payments.map(function (p) {
        return h('li', { class: 'row tap', onclick: function () { go('clients/' + p.client_id); } }, h('div', { class: 'main' }, h('div', { class: 't' }, p.client_name), h('div', { class: 's' }, nice(p.date) + ' \u00b7 ' + p.method + (p.note ? ' \u00b7 ' + p.note : ''))), h('div', { class: 'num strong' }, inr(p.amount_inr)));
      }))));
    });
  }

  /* ---------- Tasks ---------- */
  function taskRow(t) {
    var canDeliver = t.status === 'Open';
    var plus = canDeliver ? h('button', { class: 'btn small deliver', 'aria-label': 'One more delivered', onclick: function (e) {
      e.stopPropagation(); plus.disabled = true;
      api('deliver', { task_id: t.task_id, add: 1 }).then(function (res) { saved(res, res.status === 'Done' ? 'All delivered \u2713' : (res.delivered_qty + ' of ' + res.package_qty + ' delivered')); render(); })
        .catch(function (err) { plus.disabled = false; toast(err.message); });
    } }, '+1') : '';
    return h('li', { class: 'row tap task-row', onclick: function () { taskSheet(t); } },
      h('div', { class: 'main' },
        h('div', { class: 't' }, t.title),
        h('div', { class: 's' }, [t.client_name, t.type, t.assigned_name].filter(Boolean).join(' \u00b7 ')),
        h('div', { class: 'task-progress' }, progress(t.delivered_qty, t.package_qty), h('span', { class: 'tiny num' }, t.delivered_qty + '/' + t.package_qty + (t.pending_qty ? ' \u00b7 ' + t.pending_qty + ' pending' : '')))),
      h('div', { class: 'end' }, t.status === 'Done' ? pill('Done') : t.overdue ? pill('Late ' + nice(t.end_date), 'late') : t.end_date ? pill('By ' + nice(t.end_date), t.end_date <= addDays(todayIso(), 3) ? 'soon' : '') : ''),
      plus);
  }

  function taskSheet(t) {
    var n = h('input', { type: 'number', inputmode: 'numeric', min: 0, max: t.package_qty, value: t.delivered_qty });
    var link = h('input', { type: 'url', value: t.link || '', placeholder: 'Drive or post link' });
    var save = h('button', { class: 'btn primary', onclick: function () {
      save.disabled = true;
      var ch = { delivered_qty: n.value }; if ((link.value || '') !== (t.link || '')) ch.link = link.value;
      api('update', { table: 'Tasks', id: t.task_id, changes: ch }).then(function (res) { closeSheet(); saved(res); render(); }).catch(function (e) { save.disabled = false; toast(e.message); });
    } }, 'Save');
    openSheet(t.title, [
      h('p', { class: 'muted' }, [t.client_name, t.type, t.start_date ? nice(t.start_date) + ' to ' + nice(t.end_date) : '', t.assigned_name ? 'with ' + t.assigned_name : ''].filter(Boolean).join(' \u00b7 ')),
      h('div', { class: 'big-progress' }, progress(t.delivered_qty, t.package_qty), h('div', { class: 'num' }, t.delivered_qty + ' of ' + t.package_qty + ' delivered, ' + t.pending_qty + ' pending')),
      h('div', { class: 'two-col' }, fieldWrap('Delivered so far', n, 'Package: ' + t.package_qty), fieldWrap('Link', link)),
      h('div', { class: 'form-actions' },
        seesMoney() ? h('button', { class: 'btn', style: 'margin-right:auto', onclick: function () { closeSheet(); editRecord('Tasks', t, render); } }, 'Edit all fields') : '',
        h('button', { class: 'btn', onclick: closeSheet }, 'Cancel'), save)]);
  }

  function viewTasks(v) {
    setTop('Tasks', seesMoney() ? [addBtn('Task', function () { editRecord('Tasks', null, render); })] : []);
    var f = JSON.parse(sessionStorage.getItem('lwx_tf') || 'null') || { show: 'open', type: '', who: '', q: '' };
    screen(v, 'tasks', { include_done: f.show === 'all' }, function (d) {
      clear(v);
      var t = todayIso(), week = addDays(t, 7);
      var bar = h('div', { class: 'toolbar' });
      var seg = h('div', { class: 'seg' }, [['open', 'Open'], ['late', 'Overdue'], ['week', 'This week'], ['all', 'All']].map(function (o) {
        return h('button', { 'aria-pressed': f.show === o[0] ? 'true' : 'false', onclick: function () { var reload = (o[0] === 'all') !== (f.show === 'all'); f.show = o[0]; sessionStorage.setItem('lwx_tf', JSON.stringify(f)); if (reload) render(); else draw(); seg.querySelectorAll('button').forEach(function (b, i) { b.setAttribute('aria-pressed', i === ['open', 'late', 'week', 'all'].indexOf(f.show) ? 'true' : 'false'); }); } }, o[1]);
      }));
      bar.appendChild(seg);
      var q = h('input', { type: 'search', placeholder: 'Search', value: f.q, 'aria-label': 'Search tasks' });
      var ty = h('select', { 'aria-label': 'Type' }, h('option', { value: '' }, 'Any type'), S.meta.lists.service.map(function (x) { return h('option', { value: x }, x); }));
      var who = h('select', { 'aria-label': 'Team member' }, h('option', { value: '' }, 'Anyone'), h('option', { value: 'me' }, 'Mine'), d.team.map(function (m) { return h('option', { value: m.member_id }, m.name); }));
      var cmap = {}; d.rows.forEach(function (x) { if (x.client_id) cmap[x.client_id] = x.client_name; });
      var cl = h('select', { 'aria-label': 'Client' }, h('option', { value: '' }, 'All clients'), Object.keys(cmap).sort(function (a, b) { return String(cmap[a]).localeCompare(String(cmap[b])); }).map(function (k) { return h('option', { value: k }, cmap[k]); }));
      ty.value = f.type; who.value = f.who; cl.value = f.client || '';
      [q, cl, ty, who].forEach(function (el) { bar.appendChild(el); el.addEventListener(el === q ? 'input' : 'change', function () { f.q = q.value.toLowerCase(); f.type = ty.value; f.who = who.value; f.client = cl.value; sessionStorage.setItem('lwx_tf', JSON.stringify(f)); draw(); }); });
      v.appendChild(bar);
      var holder = h('div', {}); v.appendChild(holder);
      var draw = function () {
        var rows = d.rows.filter(function (x) {
          if (f.show === 'late' && !x.overdue) return false;
          if (f.show === 'week' && !(x.status === 'Open' && x.end_date && x.end_date <= week)) return false;
          if (f.type && x.type !== f.type) return false;
          if (f.client && x.client_id !== f.client) return false;
          if (f.who === 'me' ? x.assigned_to !== S.me.member_id : f.who && x.assigned_to !== f.who) return false;
          return !f.q || (x.title + ' ' + x.client_name + ' ' + x.type).toLowerCase().indexOf(f.q) >= 0;
        });
        clear(holder);
        var pend = rows.reduce(function (s, x) { return s + x.pending_qty; }, 0);
        holder.appendChild(h('div', { class: 'summary-line' }, h('strong', {}, rows.length + ' task' + (rows.length === 1 ? '' : 's')), ' \u00b7 ' + pend + ' units pending', rows.filter(function (x) { return x.overdue; }).length ? h('span', { class: 'bad' }, ' \u00b7 ' + rows.filter(function (x) { return x.overdue; }).length + ' overdue') : ''));
        // Billed units against delivered and pending, per service type.
        var byType = {}, tOrder = [];
        rows.forEach(function (x) { var k = x.type || 'Other'; if (!byType[k]) { byType[k] = { billed: 0, done: 0, pending: 0, tasks: 0 }; tOrder.push(k); } var g = byType[k]; g.billed += Number(x.package_qty) || 0; g.done += Number(x.delivered_qty) || 0; g.pending += Number(x.pending_qty) || 0; g.tasks++; });
        if (tOrder.length) holder.appendChild(card('By service type', h('div', { class: 'scroll-x' }, h('table', { class: 'data' },
          h('thead', {}, h('tr', {}, h('th', {}, 'Service'), h('th', { class: 'r' }, 'Tasks'), h('th', { class: 'r' }, 'Billed units'), h('th', { class: 'r' }, 'Delivered'), h('th', { class: 'r' }, 'Pending'), h('th', {}, ''))),
          h('tbody', {}, tOrder.map(function (k) { var g = byType[k];
            return h('tr', { style: 'cursor:pointer', onclick: function () { f.type = f.type === k ? '' : k; ty.value = f.type; sessionStorage.setItem('lwx_tf', JSON.stringify(f)); draw(); } },
              h('td', {}, k), h('td', { class: 'r num' }, g.tasks), h('td', { class: 'r num' }, g.billed), h('td', { class: 'r num good' }, g.done), h('td', { class: 'r num' + (g.pending ? ' bad' : '') }, g.pending),
              h('td', { style: 'width:30%;min-width:90px' }, progress(g.done, g.billed))); })))),
          h('span', { class: 'muted' }, f.show === 'all' ? 'all tasks' : 'tasks shown')));
        var groups = {}, order = [];
        rows.forEach(function (x) { var k = x.client_name || 'No client'; if (!groups[k]) { groups[k] = []; order.push(k); } groups[k].push(x); });
        if (!rows.length) holder.appendChild(card('', h('div', { class: 'empty pad' }, 'No tasks here.')));
        order.forEach(function (k) { holder.appendChild(card(k, list(groups[k].map(taskRow)), h('span', { class: 'muted' }, groups[k].reduce(function (s, x) { return s + x.pending_qty; }, 0) + ' pending'))); });
      };
      draw();
    });
  }

  /* ---------- Costs (Admin) ---------- */
  function viewCosts(v) {
    var m = sessionStorage.getItem('lwx_cm') || todayIso().slice(0, 7);
    setTop('Costs', [monthPicker(m, function (x) { sessionStorage.setItem('lwx_cm', x); render(); }), addBtn('Cost', costForm)]);
    screen(v, 'costs', { month: m }, function (d) {
      var T = d.totals; clear(v);
      v.appendChild(h('div', { class: 'tiles' },
        tile('Costs in ' + monthName(m), inr(T.month_costs), { sub: inr(T.month_delivery || 0) + ' delivery' }),
        tile('Costs this year', inr(T.year_costs), { sub: inr(T.year_delivery || 0) + ' delivery, to ' + monthName(d.through) }),
        tile('Profit in ' + monthName(m), inr(T.month_profit), { tone: T.month_profit < 0 ? 'alert' : 'good', sub: inr(T.month_collected) + ' collected' }),
        tile('Profit this year', inr(T.year_profit), { tone: T.year_profit < 0 ? 'alert' : 'brand', sub: inr(T.year_collected) + ' collected' })));
      var maxCat = Math.max.apply(null, d.by_category.map(function (x) { return x.amount; }).concat([1]));
      var cats = h('ul', { class: 'hbars' }, d.by_category.map(function (x) {
        return h('li', {}, h('div', { class: 'hb-top' }, h('span', { class: 'hb-name' }, x.category), h('span', { class: 'num' }, inr(x.amount))), h('div', { class: 'hb-track' }, h('div', { class: 'hb-fill', style: 'width:' + (x.amount / maxCat * 100) + '%;background:var(--chart)' })));
      }));
      var rows = d.rows.map(function (c) {
        var cyc = c.billing_cycle === 'Yearly' ? 'Yearly \u00b7 ' + inr(c.monthly_share) + '/mo' : c.billing_cycle + (c.repeat === 'Yes' && c.billing_cycle !== 'One-time' ? ', repeats' : '');
        return h('li', { class: 'row tap', onclick: function () { editRecord('Costs', c, render); } },
          h('div', { class: 'main' }, h('div', { class: 't' }, c.particular), h('div', { class: 's' }, [c.category, cyc, 'billed ' + nice(c.bill_date), c.client_name, c.paid_to, c.end_date ? 'ends ' + nice(c.end_date) : ''].filter(Boolean).join(' \u00b7 '))),
          h('div', { class: 'end' }, h('div', { class: 'num strong' }, c.this_month ? inr(c.this_month) : '\u2013'), h('div', { class: 'tiny muted' }, 'this month')));
      });
      var dl = (d.delivery || []).map(function (g) {
        return h('li', { class: 'row tap', onclick: function () { go('clients/' + g.client_id); } },
          h('div', { class: 'main' }, h('div', { class: 't' }, g.client_name + ' \u00b7 ' + g.service),
            h('div', { class: 's' }, g.rate === null ? g.units + ' delivered \u00b7 no cost rate for ' + g.service : g.units + ' ' + (g.unit || 'unit') + (g.units === 1 ? '' : 's') + ' \u00d7 ' + inr(g.rate) + (g.paid_to ? ' \u00b7 ' + g.paid_to : ''))),
          h('div', { class: 'num strong' + (g.rate === null ? ' muted' : '') }, g.rate === null ? '\u2013' : inr(g.amount)));
      });
      var miss = (d.missing_rates || []).length ? h('p', { class: 'muted small', style: 'margin:10px 0 0' }, 'No cost rate yet for ' + d.missing_rates.join(', ') + '. Add one below to count it.') : '';
      v.appendChild(h('div', { class: 'grid two-wide' },
        h('div', { class: 'stack' },
          card('Delivery costs in ' + monthName(m), h('div', {}, list(dl, 'Delivered units \u00d7 your cost rates show here, per client. Mark tasks delivered to count them.'), miss),
            h('span', { class: 'num strong' }, inr(T.month_delivery || 0))),
          card('Other costs', list(rows, 'No costs yet. Add rent, software, salaries and freelancer bills.'))),
        h('div', { class: 'stack' },
          card('This month by category', d.by_category.length ? cats : h('div', { class: 'empty' }, 'Nothing this month.')),
          card('Delivery cost rates', list(d.rates.map(function (x) {
            return h('li', { class: 'row tap', onclick: function () { editRecord('Cost rates', x, render); } }, h('div', { class: 'main' }, h('div', { class: 't' }, x.service), h('div', { class: 's' }, 'per ' + x.unit + (x.paid_to ? ' \u00b7 ' + x.paid_to : '') + ' \u00b7 from ' + nice(x.effective_from))), h('div', { class: 'num strong' }, inr(x.cost_inr)));
          }), 'Add what you pay per post, reel or shoot. Delivered units are then costed automatically, per client and overall.'), h('button', { class: 'btn small', onclick: function () { editRecord('Cost rates', null, render); } }, '+ Rate')))));
    });
  }

  function costForm() {
    var I = {};
    I.particular = h('input', { type: 'text', placeholder: 'e.g. Canva Pro, office rent' });
    I.category = h('select', {}, S.meta.lists.cost_category.map(function (x) { return h('option', { value: x }, x); }));
    I.amount_inr = h('input', { type: 'number', inputmode: 'numeric' });
    I.billing_cycle = h('select', {}, S.meta.lists.cost_cycle.map(function (x) { return h('option', { value: x }, x); }));
    I.bill_date = h('input', { type: 'date', value: todayIso() });
    I.repeat = h('input', { type: 'checkbox', checked: true });
    I.end_date = h('input', { type: 'date' });
    I.client_id = h('select', {}, h('option', { value: '' }, 'Not for one client'), Object.keys(S.maps.Clients).map(function (k) { return h('option', { value: k }, S.maps.Clients[k].name); }));
    I.paid_to = h('input', { type: 'text' });
    var hint = h('small', {}, '');
    var upd = function () {
      var c = I.billing_cycle.value, a = Number(I.amount_inr.value) || 0;
      I.repeat.disabled = c === 'One-time'; if (c === 'One-time') I.repeat.checked = false;
      hint.textContent = c === 'Yearly' ? 'Counted as ' + inr(a / 12) + ' a month for 12 months' + (I.repeat.checked ? ', every year' : '') : c === 'Monthly' && I.repeat.checked ? 'Added every month automatically' : '';
    };
    [I.billing_cycle, I.amount_inr, I.repeat].forEach(function (x) { x.addEventListener('input', upd); x.addEventListener('change', upd); });
    I.billing_cycle.value = 'Monthly'; upd();
    var save = h('button', { class: 'btn primary', onclick: function () {
      if (!I.particular.value.trim() || !(Number(I.amount_inr.value) > 0)) { toast('Give the particular and the amount'); return; }
      save.disabled = true;
      api('create', { table: 'Costs', record: { particular: I.particular.value.trim(), category: I.category.value, amount_inr: I.amount_inr.value, billing_cycle: I.billing_cycle.value,
        bill_date: I.bill_date.value, repeat: I.repeat.checked ? 'Yes' : 'No', end_date: I.end_date.value, client_id: I.client_id.value, paid_to: I.paid_to.value } })
        .then(function () { closeSheet(); toast('Cost added'); render(); }).catch(function (e) { save.disabled = false; toast(e.message); });
    } }, 'Save cost');
    openSheet('New cost', [
      h('div', { class: 'two-col' }, fieldWrap('Particular', I.particular), fieldWrap('Category', I.category)),
      h('div', { class: 'two-col' }, fieldWrap('Amount per bill (\u20b9)', I.amount_inr), h('label', { class: 'field' }, h('span', {}, 'Type'), I.billing_cycle, hint)),
      h('div', { class: 'two-col' }, fieldWrap('Bill date', I.bill_date), fieldWrap('Stop after (optional)', I.end_date)),
      h('label', { class: 'check-line' }, I.repeat, h('span', {}, 'Repeat and add to monthly expenses automatically')),
      h('div', { class: 'two-col' }, fieldWrap('For a client', I.client_id), fieldWrap('Paid to', I.paid_to)),
      h('div', { class: 'form-actions' }, h('button', { class: 'btn', onclick: closeSheet }, 'Cancel'), save)]);
  }

  /* ---------- Calendar ---------- */
  function viewCalendar(v) {
    var y = sessionStorage.getItem('lwx_cy') || todayIso().slice(0, 4);
    setTop('Calendar', [yearPicker(y, function (x) { sessionStorage.setItem('lwx_cy', x); render(); })], isAdmin() ? 'Revenue and profit, month by month' : 'Your clients\' revenue, month by month');
    screen(v, 'calendar', { year: y }, function (d) {
      clear(v);
      var T = d.totals, cur = d.current_month;
      v.appendChild(h('div', { class: 'tiles' },
        tile('Collected ' + y, inr(T.collected), { tone: 'brand' }), tile('Billed ' + y, inr(T.billed)),
        isAdmin() ? tile('Costs ' + y, inr(T.costs)) : '', isAdmin() ? tile('Profit ' + y, inr(T.profit), { tone: T.profit < 0 ? 'alert' : 'good' }) : ''));
      var rows = d.months.map(function (x) { var o = Object.assign({}, x); o.future = x.month > cur; return o; });
      var series = isAdmin() ? [{ key: 'collected', label: 'Collected', color: 'var(--chart)' }, { key: 'costs', label: 'Costs', color: 'var(--chart-2)' }, { key: 'profit', label: 'Profit', color: 'var(--accent)' }]
        : [{ key: 'collected', label: 'Collected', color: 'var(--chart)' }, { key: 'billed', label: 'Billed', color: 'var(--chart-2)' }];
      v.appendChild(card('Month by month', barChart(rows, series, { label: 'Month by month ' + y, selected: cur, onClick: function (r) { sessionStorage.setItem('lwx_fm', r.month); go('fees'); } })));
      v.appendChild(h('div', { class: 'cal-grid' }, d.months.map(function (x) {
        return h('button', { class: 'cal-cell' + (x.month === cur ? ' now' : '') + (x.month > cur ? ' future' : ''), onclick: function () { sessionStorage.setItem('lwx_fm', x.month); go('fees'); } },
          h('div', { class: 'cal-m' }, monthName(x.month)),
          h('div', { class: 'cal-v num' }, lakh(x.collected)), h('div', { class: 'tiny muted' }, 'collected'),
          isAdmin() ? h('div', { class: 'cal-p num ' + (x.profit < 0 ? 'bad' : 'good') }, (x.profit < 0 ? '' : '+') + lakh(x.profit) + ' profit') : h('div', { class: 'tiny muted' }, lakh(x.billed) + ' billed'));
      })));
    });
  }

  /* ---------- Meetings: the booking calendar ---------- */
  function clock(t) { if (!t) return ''; var hr = +t.slice(0, 2); return (hr % 12 || 12) + ':' + t.slice(3, 5) + (hr < 12 ? ' am' : ' pm'); }
  function endTime(t, mins) { var n = Math.min(+t.slice(0, 2) * 60 + +t.slice(3, 5) + (Number(mins) || 0), 1439); return ('0' + Math.floor(n / 60)).slice(-2) + ':' + ('0' + n % 60).slice(-2); }
  function fullDay(iso) { return new Date(iso + 'T12:00:00Z').toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }); }
  function takers() { return (S.meta.team || []).filter(function (m) { return m.role === 'Admin' || m.role === 'Salesperson'; }); }
  function runsMeeting(m) { return isAdmin() || (isSales() && m.salesperson === S.me.member_id); }

  function viewMeetings(v) {
    var m = sessionStorage.getItem('lwx_mm') || todayIso().slice(0, 7);
    var pick = function (day) { sessionStorage.setItem('lwx_md', day); sessionStorage.setItem('lwx_mm', day.slice(0, 7)); };
    setTop('Meetings', [addBtn('Book meeting', function () { meetingForm({ date: chosen() < todayIso() ? todayIso() : chosen() }); })],
      isTele() ? 'Book a meeting, or check who is free.' : isAdmin() ? 'Everyone\'s meetings. Close one to add the client.' : 'Your meetings. Close one to add the client.');
    var chosen = function () {
      var d = sessionStorage.getItem('lwx_md') || todayIso();
      return d.slice(0, 7) === m ? d : m === todayIso().slice(0, 7) ? todayIso() : m + '-01';
    };
    screen(v, 'meetings', { month: m }, function (d) {
      clear(v);
      var who = isSales() ? '' : sessionStorage.getItem('lwx_mw') || '', people = takers(), t = todayIso(), sel = chosen();
      if (who && !people.some(function (p) { return p.member_id === who; })) who = '';
      var rows = d.rows.filter(function (x) { return !who || x.salesperson === who; }), byDay = {};
      rows.forEach(function (x) { (byDay[x.date] = byDay[x.date] || []).push(x); });
      var move = function (x) { sessionStorage.setItem('lwx_mm', x); render(); };
      var bar = h('div', { class: 'toolbar' }, monthPicker(m, move), h('button', { class: 'btn small', onclick: function () { pick(todayIso()); render(); } }, 'Today'));
      if (!isSales() && people.length > 1) {
        var ws = h('select', { 'aria-label': 'Whose meetings', class: who ? 'on' : null, onchange: function () { sessionStorage.setItem('lwx_mw', ws.value); render(); } },
          h('option', { value: '' }, 'Everyone'), people.map(function (p) { return h('option', { value: p.member_id }, p.name); }));
        ws.value = who; bar.appendChild(ws);
      }
      v.appendChild(bar);

      var grid = h('div', { class: 'mt-grid' }, ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(function (x) { return h('div', { class: 'mt-dow' }, x); }));
      var agenda = h('div', { id: 'agenda' });
      var last = addMonthsIso(m + '-01', 1);
      for (var i = 0; i < 42; i++) (function (day) {
        if (i % 7 === 0 && day >= last) { i = 42; return; }
        var items = byDay[day] || [], on = items.filter(function (x) { return x.status === 'Scheduled'; }).length;
        grid.appendChild(h('button', { class: 'mt-day' + (day.slice(0, 7) !== m ? ' out' : '') + (day === t ? ' today' : ''), 'data-day': day, 'aria-pressed': day === sel ? 'true' : 'false',
          'aria-label': fullDay(day) + ', ' + items.length + ' meeting' + (items.length === 1 ? '' : 's'), onclick: function () {
            if (day.slice(0, 7) !== m) { pick(day); render(); return; }
            pick(day); sel = day;
            grid.querySelectorAll('.mt-day').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.day === day ? 'true' : 'false'); });
            drawDay();
          } },
          h('span', { class: 'mt-num' }, String(+day.slice(8))),
          items.length ? h('span', { class: 'mt-count' + (on ? '' : ' past') }, String(items.length)) : '',
          h('span', { class: 'mt-chips' }, items.slice(0, 3).map(function (x) { return h('span', { class: 'mt-chip ' + x.status.replace(/\s+/g, '-') }, h('b', {}, clock(x.time).replace(/:00| [ap]m/g, '')), ' ' + x.name); }),
            items.length > 3 ? h('span', { class: 'mt-more' }, '+' + (items.length - 3) + ' more') : '')));
      })(addDays(d.from, i));
      var drawDay = function () {
        var items = byDay[sel] || [];
        clear(agenda).appendChild(card(sel === t ? 'Today, ' + nice2(sel) : fullDay(sel), list(items.map(function (x) { return meetingRow(x, !isSales() && people.length > 1); }), 'No meetings.'),
          sel >= t || !isTele() ? h('button', { class: 'btn small', onclick: function () { meetingForm({ date: sel }); } }, '+ Book') : ''));
      };
      v.appendChild(h('div', { class: 'mt-layout' }, h('div', { class: 'card mt-card' }, grid), agenda));
      drawDay();
    });
  }
  function nice2(iso) { return new Date(iso + 'T12:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'long', timeZone: 'UTC' }); }

  function meetingRow(x, showWho) {
    return h('li', { class: 'row tap mt-row', onclick: function () { meetingSheet(x); } },
      h('div', { class: 'mt-time num' }, clock(x.time), h('span', { class: 'muted tiny' }, 'to ' + clock(endTime(x.time, x.duration_min)))),
      h('div', { class: 'main' }, h('div', { class: 't' }, x.name), h('div', { class: 's' }, [showWho ? x.salesperson_name : '', x.interest, x.place || x.mode].filter(Boolean).join(' \u00b7 '))),
      pill(x.status, x.status === 'Closed' ? 'Done' : ''));
  }

  function meetingSheet(x) {
    var line = function (k, val) { return val ? h('tr', {}, h('th', {}, k), h('td', {}, val)) : ''; };
    var link = /^https?:\/\//.test(x.place || '') ? h('a', { href: x.place, target: '_blank', rel: 'noopener' }, x.place) : x.place;
    var runs = runsMeeting(x), open = x.status !== 'Closed', note = h('textarea', { placeholder: 'What came out of it (optional)' });
    note.value = x.outcome || '';
    var buttons = [];
    var set = function (status, done, then) {
      buttons.forEach(function (b) { b.disabled = true; });
      var ch = { status: status }; if (note.value.trim() !== (x.outcome || '')) ch.outcome = note.value.trim();
      api('update', { table: 'Meetings', id: x.meeting_id, changes: ch }).then(function () { closeSheet(); toast(done); render(); if (then) then(); })
        .catch(function (e) { buttons.forEach(function (b) { b.disabled = false; }); toast(e.message); });
    };
    var btn = function (text, fn, cls) { var b = h('button', { class: 'btn ' + (cls || ''), onclick: fn }, text); buttons.push(b); return b; };
    var next = function () { meetingForm({ name: x.name, contact_name: x.contact_name, phone: x.phone, city: x.city, interest: x.interest, mode: x.mode, place: x.place, duration_min: x.duration_min, salesperson: x.salesperson, notes: x.outcome || x.notes }, null, 'Next meeting with ' + x.name); };
    openSheet(x.name, [
      h('p', { class: 'mt-when' }, h('strong', {}, fullDay(x.date)), h('br'), clock(x.time) + ' to ' + clock(endTime(x.time, x.duration_min)) + ' ', pill(x.status, x.status === 'Closed' ? 'Done' : '')),
      x.phone ? h('div', { class: 'contact-row' }, h('a', { class: 'btn small', href: 'tel:' + x.phone }, h('span', { html: ICON.phone }), x.phone),
        h('a', { class: 'btn small', href: waLink(x.phone, 'Hello' + (x.contact_name ? ' ' + x.contact_name : '') + ', this is ' + S.me.name + ' from Lighthouseworx Digital about our meeting on ' + nice2(x.date) + ' at ' + clock(x.time) + '.'), target: '_blank', rel: 'noopener' }, h('span', { html: ICON.chat }), 'WhatsApp')) : '',
      h('table', { class: 'diff' }, h('tbody', {}, line('With', x.salesperson_name), line('Contact', x.contact_name), line('Interested in', x.interest), line('How', x.mode), line('Where', link), line('City', x.city),
        line('Notes', x.notes), line('Booked by', x.scheduled_by_name), !runs || !open ? line('Outcome', x.outcome) : '')),
      !open && x.client_id && (isAdmin() || S.maps.Clients[x.client_id]) ? h('div', { class: 'form-actions' }, h('button', { class: 'btn primary', onclick: function () { closeSheet(); go('clients/' + x.client_id); } }, 'Open client')) : '',
      runs && open ? [fieldWrap('Outcome', note),
        btn('Client closed: add to dashboard', function () { clientForm({ meeting: x, outcome: note.value.trim() }); }, 'primary mt-close'),
        x.status === 'Scheduled' ? h('div', { class: 'mt-outcomes' },
          btn('Follow-up', function () { x.outcome = note.value.trim(); set('Follow-up', 'Marked for follow-up', next); }), btn('Not interested', function () { set('Not interested', 'Saved'); }),
          btn('No-show', function () { set('No-show', 'Saved'); }), btn('Cancel meeting', function () { set('Cancelled', 'Meeting cancelled'); }, 'danger'))
          : h('div', { class: 'mt-outcomes' }, btn('Book next meeting', next), btn('Back to scheduled', function () { set('Scheduled', 'Back to scheduled'); })),
        x.status === 'Scheduled' ? h('div', { class: 'form-actions' }, btn('Edit or reschedule', function () { meetingForm(x, x); }, 'ghost')) : ''] : '']);
  }

  // rec: the meeting being edited; without it a new one is booked, starting from preset.
  function meetingForm(preset, rec, title) {
    var I = {}, people = takers(), L = S.meta.lists, val = function (k, d) { return preset[k] === undefined || preset[k] === null || preset[k] === '' ? (d || '') : preset[k]; };
    var text = function (k, ph, type) { I[k] = h('input', { type: type || 'text', placeholder: ph || '' }); I[k].value = val(k); };
    text('name', 'e.g. Pink City Dental'); text('contact_name'); text('phone', '98xxxxxxxx', 'tel'); text('city', 'Jaipur'); text('interest', 'e.g. Meta ads'); text('place', 'Address or video link');
    I.date = h('input', { type: 'date', min: isTele() ? todayIso() : null }); I.date.value = val('date', todayIso());
    I.time = h('input', { type: 'time', step: '300' }); I.time.value = val('time');
    I.duration_min = h('select', {}, [15, 30, 45, 60, 90, 120, 180].concat([15, 30, 45, 60, 90, 120, 180].indexOf(+val('duration_min', 60)) < 0 ? [+val('duration_min')] : []).map(function (n) { return h('option', { value: n }, n < 60 ? n + ' min' : n / 60 + (n === 60 ? ' hour' : ' hours')); })); I.duration_min.value = val('duration_min', 60);
    I.mode = h('select', {}, (L.meeting_mode || []).map(function (x) { return h('option', { value: x }, x); })); I.mode.value = val('mode', 'In person');
    I.notes = h('textarea', { placeholder: 'What they said on the call, budget, best way to reach them' }); I.notes.value = val('notes');
    I.salesperson = h('select', {}, people.length === 1 ? '' : h('option', { value: '' }, 'Choose'), people.map(function (p) { return h('option', { value: p.member_id }, p.name); }));
    I.salesperson.value = val('salesperson', sessionStorage.getItem('lwx_mw') || (seesMoney() ? S.me.member_id : people.length === 1 ? people[0].member_id : ''));
    var busy = h('div', { class: 'mt-busy' }), months = {};
    // what that person already has on the chosen day
    var showBusy = function () {
      var day = I.date.value, sp = isSales() ? S.me.member_id : I.salesperson.value; clear(busy);
      if (!day || !sp) return;
      var mm = day.slice(0, 7); months[mm] = months[mm] || api('meetings', { month: mm }, { cache: true });
      months[mm].then(function (d) {
        if (day !== I.date.value || (!isSales() && sp !== I.salesperson.value)) return;
        var taken = d.rows.filter(function (x) { return x.date === day && x.salesperson === sp && x.status === 'Scheduled' && !(rec && x.meeting_id === rec.meeting_id); });
        add(clear(busy), taken.length ? [h('strong', {}, 'Already booked: '), taken.map(function (x) { return clock(x.time) + ' to ' + clock(endTime(x.time, x.duration_min)); }).join(', ')] : 'Free all day so far.');
      }).catch(function () { delete months[mm]; });
    };
    [I.date, I.salesperson].forEach(function (x) { x.addEventListener('change', showBusy); }); showBusy();
    var save = h('button', { class: 'btn primary', onclick: function () {
      if (!I.name.value.trim()) { toast('Who is the meeting with?'); I.name.focus(); return; }
      if (!I.date.value || !I.time.value) { toast('Pick the date and time'); return; }
      if (!isSales() && !I.salesperson.value) { toast('Pick who takes the meeting'); return; }
      var out = {};
      Object.keys(I).forEach(function (k) {
        if (k === 'salesperson' && isSales()) return;
        var x = String(I[k].value).trim(); if (rec ? x !== String(rec[k] === null || rec[k] === undefined ? '' : rec[k]) : x) out[k] = x;
      });
      if (rec && !Object.keys(out).length) { closeSheet(); return; }
      save.disabled = true; save.textContent = 'Saving\u2026';
      api(rec ? 'update' : 'create', rec ? { table: 'Meetings', id: rec.meeting_id, changes: out } : { table: 'Meetings', record: out }).then(function (r) {
        closeSheet(); toast((rec ? 'Saved: ' : 'Booked: ') + nice(r.date) + ', ' + clock(r.time));
        sessionStorage.setItem('lwx_md', r.date); sessionStorage.setItem('lwx_mm', r.date.slice(0, 7)); go('meetings');
      }).catch(function (e) { save.disabled = false; save.textContent = rec ? 'Save' : 'Book meeting'; months = {}; showBusy(); toast(e.message); });
    } }, rec ? 'Save' : 'Book meeting');
    openSheet(title || (rec ? 'Edit meeting' : 'Book a meeting'), [
      fieldWrap('Business or person', I.name),
      h('div', { class: 'two-col' }, fieldWrap('Phone', I.phone), fieldWrap('Contact person', I.contact_name)),
      isSales() ? '' : fieldWrap('Who takes the meeting', I.salesperson),
      h('div', { class: 'two-col' }, fieldWrap('Date', I.date), h('div', { class: 'two-col tight' }, fieldWrap('Time', I.time), fieldWrap('Length', I.duration_min))),
      busy,
      h('div', { class: 'two-col' }, fieldWrap('How', I.mode), fieldWrap('Where', I.place)),
      h('div', { class: 'two-col' }, fieldWrap('Interested in', I.interest), fieldWrap('City', I.city)),
      fieldWrap('Notes', I.notes),
      h('div', { class: 'form-actions' }, h('button', { class: 'btn', onclick: closeSheet }, 'Cancel'), save)]);
  }

  /* ---------- Approvals ---------- */
  function viewApprovals(v) {
    setTop(isAdmin() ? 'Approvals' : 'My requests', [], isAdmin() ? 'Changes from salespeople wait here for you.' : 'Your changes, and what an Admin decided.');
    screen(v, 'approvals', {}, function (rows) {
      clear(v);
      var pend = rows.filter(function (r) { return r.status === 'Pending'; }), done = rows.filter(function (r) { return r.status !== 'Pending'; });
      S.pending = pend.length; renderTabs();
      var item = function (r) {
        var skip = { approval: 1, status: 1, next_due_date: 1 }; skip[S.meta.tables[r.table] ? S.meta.tables[r.table].id : ''] = 1;
        var fmt = function (k, val) {
          if (val === '' || val === undefined || val === null) return '\u2013';
          if (/_inr$/.test(k)) return inr(val);
          if (k === 'client_id') return cname(val);
          if (k === 'salesperson' || k === 'assigned_to' || k === 'owner') return mname(val);
          if (/date$|^period_|_by$|_on$/.test(k)) return nice(String(val));
          return String(val);
        };
        var fields = Object.keys(r.proposed).filter(function (k) { return r.proposed[k] !== '' && !skip[k] && k.charAt(0) !== '_'; });
        var diff = h('table', { class: 'diff' }, h('tbody', {}, fields.slice(0, 14).map(function (k) {
          var was = r.current ? r.current[k] : '';
          return h('tr', {}, h('th', {}, label(k)), r.action === 'Update' ? h('td', { class: 'was' }, fmt(k, was)) : '', h('td', {}, fmt(k, r.proposed[k])));
        })));
        return h('li', { class: 'approval' },
          h('div', { class: 'ap-head' }, h('div', {}, h('div', { class: 't' }, r.summary), h('div', { class: 's muted' }, r.requested_by_name + ' \u00b7 ' + nice(String(r.requested_at).slice(0, 10)) + ' \u00b7 ' + r.cr_id)), pill(r.status, r.status === 'Pending' ? 'soon' : r.status === 'Rejected' ? 'late' : '')),
          r.status === 'Pending' ? diff : r.reason ? h('div', { class: 'muted small' }, 'Reason: ' + r.reason) : '',
          r.status === 'Pending' && isAdmin() ? h('div', { class: 'ap-actions' },
            h('button', { class: 'btn danger', onclick: function () { var why = prompt('Why reject it? The salesperson sees this.'); if (why === null) return; api('decide', { cr_id: r.cr_id, approve: false, reason: why }).then(function () { toast('Rejected'); render(); }).catch(function (e) { toast(e.message); }); } }, 'Reject'),
            h('button', { class: 'btn primary', onclick: function () { api('decide', { cr_id: r.cr_id, approve: true }).then(function () { toast('Approved'); render(); }).catch(function (e) { toast(e.message); }); } }, 'Approve')) : '');
      };
      v.appendChild(card('Waiting (' + pend.length + ')', pend.length ? h('ul', { class: 'list' }, pend.map(item)) : h('div', { class: 'empty' }, 'Nothing waiting.')));
      if (done.length) v.appendChild(card('Decided', h('ul', { class: 'list' }, done.slice(0, 40).map(item))));
    });
  }

  /* ---------- Reminders ---------- */
  function reminderRow(r) {
    var t = todayIso();
    var chk = h('button', { class: 'check', 'aria-label': 'Mark done', html: IC('<path d="m5 12.5 4.5 4.5L19 7.5"/>', 18), onclick: function (e) {
      e.stopPropagation(); chk.classList.add('on');
      api('update', { table: 'Reminders', id: r.reminder_id, changes: { status: 'Done' } }).then(function () { toast('Done \u2713'); render(); }).catch(function (err) { chk.classList.remove('on'); toast(err.message); });
    } });
    return h('li', { class: 'row tap', onclick: function () { editRecord('Reminders', r, render); } }, chk,
      h('div', { class: 'main' }, h('div', { class: 't' }, r.text), h('div', { class: 's' }, [cname(r.client_id), mname(r.owner)].filter(Boolean).join(' \u00b7 '))),
      h('div', { class: 'end' }, pill(nice(r.due_date), r.due_date < t ? 'late' : r.due_date <= addDays(t, 2) ? 'soon' : '')));
  }

  function viewReminders(v) {
    setTop('Reminders', [addBtn('Reminder', function () { editRecord('Reminders', null, render); })]);
    screen(v, 'list', { table: 'Reminders', filter: { status: ['Open', 'Snoozed'] } }, function (d) {
      clear(v);
      var rows = d.rows.sort(function (a, b) { return String(a.due_date).localeCompare(String(b.due_date)); });
      v.appendChild(card('Open', list(rows.map(reminderRow), 'No open reminders.')));
    });
  }

  /* ---------- Team and access (Admin) ---------- */
  function viewTeam(v) {
    setTop('Team and access', [addBtn('Person', function () { editRecord('Team', null, function () { loadMaps(true).then(render); }); })]);
    loading(v);
    var turn = S.turn;
    Promise.all([loadMaps(), api('list_keys', {})]).then(function (r) {
      if (turn !== S.turn) return;
      v.classList.remove('busy');
      var keys = r[1]; clear(v);
      var members = Object.keys(S.maps.Team).map(function (k) { return S.maps.Team[k]; });
      var roleNote = { Admin: 'Sees and changes everything', Salesperson: 'Own clients and meetings; client changes need approval', Telecaller: 'Books meetings and sees the meeting calendar only', 'Service Team': 'Tasks only, no money; marks delivered' };
      v.appendChild(h('div', { class: 'grid two' },
        card('People', list(members.map(function (m) {
          var n = keys.filter(function (k) { return k.member_id === m.member_id; }).length;
          return h('li', { class: 'row' },
            h('div', { class: 'main' }, h('div', { class: 't' }, m.name, ' ', pill(m.role)), h('div', { class: 's' }, [roleNote[m.role], m.job, m.telegram_id ? 'Telegram linked' : '', m.active === 'No' ? 'inactive' : '', n ? n + ' key' + (n > 1 ? 's' : '') : 'no key yet'].filter(Boolean).join(' \u00b7 '))),
            h('button', { class: 'btn small', onclick: function () { editRecord('Team', m, function () { loadMaps(true).then(render); }); } }, 'Edit'),
            m.active === 'Yes' ? h('button', { class: 'btn primary small', onclick: function () { makeKey(m); } }, 'Sign-in link') : '');
        }))),
        card('Active keys', list(keys.map(function (k) {
          return h('li', { class: 'row' },
            h('div', { class: 'main' }, h('div', { class: 't' }, k.label), h('div', { class: 's' }, mname(k.member_id) + ' \u00b7 ends \u2026' + k.ends_with + ' \u00b7 ' + (k.created || '').slice(0, 10))),
            h('button', { class: 'btn small danger', onclick: function () {
              if (!confirm('Revoke this key? Whoever uses it loses access at once.')) return;
              api('revoke_key', { key_id: k.key_id }).then(function () { toast('Revoked'); render(); }).catch(function (e) { toast(e.message); });
            } }, 'Revoke'));
        }), 'No keys.'))));
      v.appendChild(card('All records', list(Object.keys(S.meta.tables).map(function (t) {
        return h('li', { class: 'row tap', onclick: function () { go('more/table/' + encodeURIComponent(t)); } }, h('div', { class: 'main' }, h('div', { class: 't' }, t)), h('span', { class: 'muted' }, '\u203a'));
      }))));
    }).catch(function (e) { failed(v, e); });
  }

  function makeKey(m) {
    api('create_key', { member_id: m.member_id, label: m.name }).then(function (k) {
      var link = location.origin + location.pathname + '?k=' + k.key;
      var box = h('textarea', { readonly: true, rows: 3 }); box.value = link;
      openSheet('Shown once: copy it now', [
        h('p', { class: 'muted' }, 'Send this link to ' + m.name + ' privately (WhatsApp or Telegram). Anyone with it can sign in as them, with the ' + m.role + ' role.'),
        h('label', { class: 'field' }, box),
        h('div', { class: 'form-actions' },
          navigator.share ? h('button', { class: 'btn', onclick: function () { navigator.share({ text: link }).catch(function () { }); } }, 'Share') : '',
          h('button', { class: 'btn primary', onclick: function () { box.select(); navigator.clipboard.writeText(link).then(function () { toast('Copied'); }); } }, 'Copy'))]);
    }).catch(function (e) { toast(e.message); });
  }

  /* ---------- More (phone) and the raw table view ---------- */
  function viewMore(v, rest) {
    if (rest[0] === 'table') return viewTable(v, decodeURIComponent(rest[1] || ''));
    setTop('More');
    clear(v);
    var items = screens().filter(function (t) { return !t[2]; }).map(function (t) {
      return h('li', { class: 'row tap', onclick: function () { go(t[0]); } }, h('span', { class: 'ti', html: ICON[t[0]] }), h('div', { class: 'main' }, h('div', { class: 't' }, t[1])),
        t[0] === 'approvals' && S.pending ? h('b', { class: 'badge static' }, String(S.pending)) : '', h('span', { class: 'muted' }, '\u203a'));
    });
    if (items.length) v.appendChild(card('', list(items)));
    v.appendChild(card('You', list([h('li', { class: 'row' },
      h('div', { class: 'main' }, h('div', { class: 't' }, S.me.name), h('div', { class: 's' }, S.me.role + ' \u00b7 ' + S.me.member_id)),
      h('button', { class: 'btn small', onclick: function () { if (confirm('Sign out on this device?')) signOut(); } }, 'Sign out'))])));
  }

  function viewTable(v, table) {
    var spec = S.meta.tables[table];
    if (!spec || !isAdmin()) { go('more'); return; }
    setTop(table, spec.system || table === 'Billing periods' ? [] : [addBtn('Add', function () { editRecord(table, null, render); })]);
    loading(v);
    var turn = S.turn;
    Promise.all([api('list', { table: table, limit: 2000 }), loadMaps()]).then(function (r) {
      if (turn !== S.turn) return;
      v.classList.remove('busy');
      var rows = r[0].rows, cols = spec.columns.map(function (c) { return c[0]; }).slice(0, 9), q = '';
      var body = h('tbody');
      var fill = function () {
        clear(body);
        rows.filter(function (x) { return !q || JSON.stringify(x).toLowerCase().indexOf(q) >= 0; }).slice(0, 500).forEach(function (x) {
          body.appendChild(h('tr', { style: spec.system ? null : 'cursor:pointer', onclick: spec.system ? null : function () { editRecord(table, x, render); } }, cols.map(function (c) {
            var val = x[c];
            if (c === 'client_id' && val) val = cname(val);
            if ((c === 'assigned_to' || c === 'owner' || c === 'salesperson' || c === 'requested_by' || c === 'actor_id') && S.maps.Team[val]) val = mname(val);
            return /_inr$/.test(c) ? h('td', { class: 'r num' }, inr(val)) : h('td', {}, val === null || val === undefined ? '' : String(val).slice(0, 80));
          })));
        });
      };
      var search = h('input', { type: 'search', placeholder: 'Search ' + table, 'aria-label': 'Search', oninput: function () { q = search.value.toLowerCase(); fill(); } });
      fill();
      clear(v).appendChild(h('div', { class: 'toolbar' }, h('button', { class: 'btn small', onclick: function () { go('team'); } }, '\u2190 Team'), search, h('span', { class: 'muted', style: 'align-self:center' }, rows.length + ' rows')));
      v.appendChild(h('div', { class: 'card scroll-x' }, h('table', { class: 'data' }, h('thead', {}, h('tr', {}, cols.map(function (c) { return h('th', { class: /_inr$/.test(c) ? 'r' : null }, c.replace(/_/g, ' ')); }))), body)));
    }).catch(function (e) { failed(v, e); });
  }

  /* ---------- sheet and the generic record form ---------- */
  function openSheet(title, children) {
    $('sheet-title').textContent = title;
    var b = clear($('sheet-body')); add(b, children);
    $('sheet').hidden = false; document.body.classList.add('sheet-open');
    var first = b.querySelector('input:not([type=radio]):not([type=checkbox]),select,textarea'); if (first && window.innerWidth > 700) first.focus();
  }
  function closeSheet() { $('sheet').hidden = true; document.body.classList.remove('sheet-open'); }

  function label(name) {
    if (name === 'ad_account_ids') return 'Meta ad account ID';
    var t = name.replace(/_id$/, '').replace(/_inr$/, ' (\u20b9)').replace(/_qty$/, '').replace(/_/g, ' ');
    return t.charAt(0).toUpperCase() + t.slice(1);
  }
  var HIDE_FIELDS = { scheduled_by: 1, approval: 1, billing_id: 1, received_inr: 1 };
  var DELETABLE = { Clients: 1, Services: 1, Payments: 1, Tasks: 1, Reminders: 1, Costs: 1, 'Cost rates': 1, 'Billing periods': 1, Meetings: 1 };
  var ARCHIVABLE = { Clients: 1, Meetings: 1, Tasks: 1, Reminders: 1, Team: 1, 'Billing periods': 1 };

  function editRecord(table, rec, after, preset) {
    var spec = S.meta.tables[table];
    var idCol = spec.id, isNew = !rec, inputs = {};
    var data = rec ? Object.assign({}, rec) : Object.assign({}, preset || {});
    if (isNew && table === 'Reminders' && !data.owner) data.owner = S.me.member_id;
    var fields = spec.columns.filter(function (c) {
      if (c[0] === idCol || HIDE_FIELDS[c[0]]) return false;
      if (table === 'Clients' && c[0] === 'salesperson' && !isAdmin()) return false;
      if (table === 'Meetings' && c[0] === 'client_id') return false;
      // ending and restarting have their own buttons, which also settle the billing periods
      if (table === 'Services' && !isNew && (c[0] === 'end_date' || (c[0] === 'status' && rec.status === 'Ended'))) return false;
      return true;
    }).map(function (c) {
      var name = c[0], typ = c[1], el;
      if (typ.indexOf('list:') === 0) el = h('select', {}, h('option', { value: '' }, '\u2013'), S.meta.lists[typ.slice(5)].filter(function (o) { return !(name === 'status' && (table === 'Services' && o === 'Ended' || table === 'Meetings' && o === 'Closed' && data.status !== 'Closed')); }).map(function (o) { return h('option', { value: o }, o); }));
      else if (typ === 'ref:Clients' || typ === 'ref:Team') {
        var map = S.maps[typ.slice(4)];
        el = h('select', {}, h('option', { value: '' }, '\u2013'), Object.keys(map).map(function (k) { return [k, map[k].name]; }).sort(function (a, b) { return String(a[1]).localeCompare(String(b[1])); }).map(function (o) { return h('option', { value: o[0] }, o[1]); }));
      } else if (typ === 'date') el = h('input', { type: 'date' });
      else if (typ === 'time') el = h('input', { type: 'time' });
      else if (typ === 'number') el = h('input', { type: 'number', inputmode: 'numeric', step: '1' });
      else if (name === 'notes' || name === 'text') el = h('textarea', {});
      else el = h('input', { type: name === 'phone' ? 'tel' : name === 'email' ? 'email' : name === 'link' ? 'url' : 'text' });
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
          closeSheet(); saved(res, isNew ? 'Added' : 'Saved');
          if (table === 'Clients' || table === 'Team') loadMaps(true).then(function () { (after || render)(); }); else (after || render)();
        })
        .catch(function (e) { save.disabled = false; save.textContent = 'Save'; toast(e.message); });
    } }, isSales() && table !== 'Reminders' ? 'Send for approval' : 'Save');
    var archive = !isNew && ARCHIVABLE[table] && isAdmin() ? h('button', { class: 'btn danger', style: 'margin-right:auto', onclick: function () {
      if (!confirm('Archive ' + rec[idCol] + '? It is kept, and stops counting from now on.')) return;
      api('archive', { table: table, id: rec[idCol] }).then(function () { closeSheet(); toast('Archived'); (after || render)(); }).catch(function (e) { toast(e.message); });
    } }, table === 'Billing periods' ? 'Cancel period' : 'Archive') : '';
    var del = !isNew && DELETABLE[table] && isAdmin() ? h('button', { class: 'btn danger', onclick: function () {
      if (!confirm('Delete ' + rec[idCol] + '?\n\nOnly for something entered by mistake. A copy stays in the Change log.')) return;
      api('delete', { table: table, id: rec[idCol] }).then(function () { closeSheet(); toast('Deleted ' + rec[idCol]); (after || render)(); }).catch(function (e) { toast(e.message); });
    } }, 'Delete') : '';
    var title = (isNew ? 'New ' : 'Edit ') + table.replace(/ies$/, 'y').replace(/s$/, '').toLowerCase();
    openSheet(title.charAt(0).toUpperCase() + title.slice(1) + (isNew ? '' : ' ' + rec[idCol]), [
      isSales() && table !== 'Reminders' ? h('p', { class: 'muted small' }, 'An Admin approves this change before it is saved.') : '',
      fields, h('div', { class: 'form-actions', style: 'flex-wrap:wrap' }, archive, del, h('button', { class: 'btn', onclick: closeSheet }, 'Cancel'), save)]);
  }

  /* ---------- boot ---------- */
  function boot() {
    $('sheet').addEventListener('click', function (e) { if (e.target.hasAttribute('data-close')) closeSheet(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSheet(); });
    if (!API || API.indexOf('http') !== 0) {
      clear($('view')).appendChild(h('div', { class: 'card pad' }, h('h2', {}, 'Almost there'), h('p', { class: 'muted' }, 'Put the data link address (the web app URL ending in /exec) into config.js.')));
      return;
    }
    var m = location.search.match(/[?&]k=([A-Za-z0-9]+)/);
    if (m) { if (localStorage.getItem('lwx_key') !== m[1]) forgetData(); localStorage.setItem('lwx_key', m[1]); history.replaceState(null, '', location.pathname + location.hash); }
    S.key = localStorage.getItem('lwx_key');
    if (!S.key) return renderSignIn();
    document.body.classList.remove('signed-out');
    // Open from the last visit's copy at once, and check it in the background.
    var open = function (d) {
      S.start = JSON.stringify([d.me, d.meta]); S.me = d.me; S.meta = d.meta; setMaps(d.clients, d.team);
      document.body.dataset.role = S.me.role;
      window.onhashchange = render;
      render();
    };
    var old = null; try { old = (JSON.parse(localStorage.getItem(CACHE + 'start{}') || 'null') || {}).data; } catch (e) { }
    if (old) open(old); else loading($('view'));
    api('start', {}, { cache: true }).then(function (d) {
      if (!old || S.start !== JSON.stringify([d.me, d.meta])) open(d); else setMaps(d.clients, d.team);
    }).catch(function (e) { if (S.key && !old) failed($('view'), e); });
  }

  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(function () { });
  boot();
})();
