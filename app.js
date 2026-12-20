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
    clients: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 20V8l8-4 8 4v12"/><path d="M9 20v-6h6v6"/></svg>',
    tasks: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M9 6h11M9 12h11M9 18h11"/><path d="m3.5 6 1.5 1.5L7.5 5M3.5 12l1.5 1.5L7.5 11M3.5 18l1.5 1.5L7.5 17"/></svg>',
    fees: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4M8 17v-3M12 17v-5M16 17v-2"/></svg>',
    reports: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 20V11M10 20V6M16 20v-8M22 20H2"/></svg>',
    spend: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 3.5V12l6 6"/></svg>',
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
    if (canMoney()) return [['clients', 'Clients'], ['tasks', 'Tasks'], ['fees', 'Fees'], ['reports', 'Reports'], ['spend', 'Spend']];
    return [['clients', 'Clients'], ['tasks', 'Tasks'], ['more', 'More']];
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
    if (!tabsFor().some(function (t) { return t[0] === 'more'; })) a.appendChild(h('button', { class: 'icon-btn' + (S.route.indexOf('more') === 0 ? ' on' : ''), 'aria-label': 'Records, team and settings', onclick: function () { go('more'); }, html: ICON.more }));
    document.title = title + ' \u00b7 LWX Desk';
  }

  function loading(v) { clear(v); for (var i = 0; i < 4; i++) v.appendChild(h('div', { class: 'skeleton' })); }
  function failed(v, err) { clear(v).appendChild(h('div', { class: 'card', style: 'padding:16px' }, h('strong', {}, 'Could not load. '), err.message)); }

  function render() {
    S.route = (location.hash || '#clients').slice(1);
    var parts = S.route.split('/'), v = $('view');
    renderTabs();
    window.scrollTo(0, 0);
    var views = { clients: viewClients, tasks: viewTasks, fees: viewFees, reports: viewReports, spend: viewSpend, more: viewMore };
    (views[parts[0]] || viewClients)(v, parts.slice(1));
  }

  /* ---------- shared pieces ---------- */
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
  function tile(k, val, alert, sub) {
    return h('div', { class: 'tile' + (alert ? ' alert' : '') }, h('div', { class: 'k' }, k), h('div', { class: 'v' }, val), sub ? h('div', { class: 'sub' }, sub) : '');
  }
  function lakh(n) {
    var v = Math.round(Number(n) || 0), a = Math.abs(v), s = v < 0 ? '\u2212' : '';
    if (a >= 1e7) return s + '\u20b9' + (a / 1e7).toFixed(a >= 1e8 ? 0 : 1).replace(/\.0$/, '') + 'Cr';
    if (a >= 1e5) return s + '\u20b9' + (a / 1e5).toFixed(a >= 1e6 ? 0 : 1).replace(/\.0$/, '') + 'L';
    if (a >= 1e3) return s + '\u20b9' + Math.round(a / 1e3) + 'K';
    return s + '\u20b9' + a;
  }
  function monthName(m, long) { return new Date(m + '-15T00:00:00Z').toLocaleDateString('en-IN', { month: long ? 'long' : 'short', timeZone: 'UTC' }); }

  // A filter bar: each item is [key, label, options] (options: [[value, text]]), plus optional search box and a Clear button.
  function filterBar(state, items, onChange, opts) {
    opts = opts || {};
    var active = Object.keys(state).some(function (k) { return state[k] && !(opts.defaults && opts.defaults[k] === state[k]); });
    var bar = h('div', { class: 'toolbar filters' });
    if (opts.search) {
      var s = h('input', { type: 'search', placeholder: opts.search, 'aria-label': opts.search, value: state.q || '' });
      s.addEventListener('input', function () { state.q = s.value; clearTimeout(s._t); s._t = setTimeout(function () { onChange(true); }, 250); });
      bar.appendChild(s);
    }
    items.forEach(function (it) {
      var sel = h('select', { 'aria-label': it[1], class: state[it[0]] ? 'on' : null, onchange: function () { state[it[0]] = sel.value; onChange(); } },
        h('option', { value: '' }, it[1]), it[2].map(function (o) { return h('option', { value: o[0] }, o[1]); }));
      sel.value = state[it[0]] || '';
      bar.appendChild(sel);
    });
    if (opts.extra) add(bar, opts.extra);
    if (active) bar.appendChild(h('button', { class: 'btn ghost small clear', onclick: function () {
      Object.keys(state).forEach(function (k) { state[k] = opts.defaults && opts.defaults[k] !== undefined ? opts.defaults[k] : ''; }); onChange();
    } }, '\u2715 Clear filters'));
    return bar;
  }
  function clientOptions() {
    return Object.keys(S.maps.Clients).map(function (k) { return [k, S.maps.Clients[k].name]; }).sort(function (a, b) { return a[1].localeCompare(b[1]); });
  }
  function serviceOptions() { return S.meta.lists.service_type.map(function (x) { return [x, x]; }); }
  function yearPicker(year, key) {
    var y = Number(year);
    var step = function (d) { sessionStorage.setItem(key, String(y + d)); render(); };
    return h('div', { class: 'seg year' },
      h('button', { 'aria-label': 'Previous year', onclick: function () { step(-1); } }, '\u2039'),
      h('button', { 'aria-pressed': 'true' }, String(y)),
      h('button', { 'aria-label': 'Next year', onclick: function () { step(1); } }, '\u203a'));
  }

  /* ---------- charts (SVG, drawn from the data) ---------- */
  var NS = 'http://www.w3.org/2000/svg';
  function svgEl(svg, tag, a, text) { var e = document.createElementNS(NS, tag); for (var k in a) if (a[k] !== null && a[k] !== undefined) e.setAttribute(k, a[k]); if (text !== undefined) e.textContent = text; svg.appendChild(e); return e; }
  function niceMax(v) { if (v <= 0) return 1000; var p = Math.pow(10, Math.floor(Math.log10(v))), n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p; }

  // Bars per month. series: [{key, label, color, outline}]. stacked: bars stack into one column.
  function barChart(rows, series, o) {
    o = o || {};
    var vw = window.innerWidth || 760, narrow = vw < 600;
    var W = o.width || Math.round(Math.min(760, Math.max(320, vw - (vw >= 900 ? 300 : 56)))), H = o.height ? (narrow ? Math.round(o.height * 0.9) : o.height) : (narrow ? 220 : 260);
    var pad = { l: narrow ? 42 : 54, r: 6, t: 14, b: 28 };
    var tot = function (r) { return o.stacked ? series.reduce(function (s, x) { return s + Math.max(r[x.key] || 0, 0); }, 0) : Math.max.apply(null, series.map(function (x) { return r[x.key] || 0; })); };
    var max = niceMax(Math.max.apply(null, rows.map(tot).concat([0])));
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', o.label || 'Chart');
    var y = function (v) { return pad.t + (H - pad.t - pad.b) * (1 - v / max); };
    var m1 = max / 4 / Math.pow(10, Math.floor(Math.log10(max / 4))), steps = [1, 2, 2.5, 5, 10].indexOf(Math.round(m1 * 100) / 100) >= 0 ? 4 : 5;
    for (var i = 0; i <= steps; i++) {
      var v = max * i / steps;
      svgEl(svg, 'line', { x1: pad.l, x2: W - pad.r, y1: y(v), y2: y(v), stroke: 'var(--line)', 'stroke-dasharray': i ? '3 4' : null });
      svgEl(svg, 'text', { x: pad.l - 6, y: y(v) + 4, 'text-anchor': 'end', 'font-size': narrow ? 10 : 11, fill: 'var(--faint)' }, lakh(v));
    }
    var slot = (W - pad.l - pad.r) / rows.length;
    rows.forEach(function (r, i) {
      var x0 = pad.l + i * slot, g = svgEl(svg, 'g', { class: o.onClick ? 'bar-slot' : null });
      if (o.selected === r.month) svgEl(g, 'rect', { x: x0 + 2, y: pad.t - 6, width: slot - 4, height: H - pad.t - pad.b + 6, rx: 6, fill: 'var(--surface-2)' });
      if (o.onClick) { g.style.cursor = 'pointer'; g.addEventListener('click', function () { o.onClick(r); }); svgEl(g, 'rect', { x: x0, y: 0, width: slot, height: H, fill: 'transparent' }); }
      if (o.stacked) {
        var base = 0, bw = Math.min(slot * 0.56, 34), bx = x0 + (slot - bw) / 2;
        series.forEach(function (s) {
          var val = Math.max(r[s.key] || 0, 0); if (!val) return;
          svgEl(g, 'rect', { x: bx, y: y(base + val), width: bw, height: y(base) - y(base + val), fill: s.color }).appendChild(document.createElementNS(NS, 'title')).textContent = monthName(r.month) + ' ' + s.label + ' ' + inr(val);
          base += val;
        });
      } else {
        var n = series.length, gw = Math.min(slot * 0.78, 60), bw2 = gw / n, gx = x0 + (slot - gw) / 2;
        series.forEach(function (s, j) {
          var val = Math.max(r[s.key] || 0, 0), bx2 = gx + j * bw2 + 1, w = bw2 - 2;
          var a = { x: bx2, y: y(val), width: w, height: Math.max(y(0) - y(val), val ? 1 : 0), rx: 2, fill: s.outline ? 'none' : s.color };
          if (s.outline) { a.stroke = s.color; a['stroke-width'] = 1.5; a['stroke-dasharray'] = r.future ? '3 3' : null; }
          if (r.future && !s.outline) a['fill-opacity'] = 0.35;
          svgEl(g, 'rect', a).appendChild(document.createElementNS(NS, 'title')).textContent = monthName(r.month) + ' ' + s.label + ' ' + inr(val);
        });
      }
      svgEl(g, 'text', { x: x0 + slot / 2, y: H - 10, 'text-anchor': 'middle', 'font-size': narrow ? 10.5 : 12, fill: o.selected === r.month ? 'var(--text)' : 'var(--muted)', 'font-weight': o.selected === r.month ? 700 : 400 }, monthName(r.month));
    });
    var legend = h('div', { class: 'legend' }, series.map(function (s) {
      return h('span', {}, h('i', { style: s.outline ? 'border:1.5px solid ' + s.color + ';background:none' : 'background:' + s.color }), s.label);
    }));
    return h('div', { class: 'chart' }, svg, legend, o.note ? h('div', { class: 'muted chart-note' }, o.note) : '');
  }

  // Ranked horizontal bars, for cost centres and similar lists.
  function hbars(items, o) {
    o = o || {};
    var max = Math.max.apply(null, items.map(function (x) { return x.amount; }).concat([1]));
    var total = items.reduce(function (s, x) { return s + x.amount; }, 0);
    return h('ul', { class: 'hbars' }, items.slice(0, o.limit || 12).map(function (x) {
      return h('li', { onclick: o.onClick ? function () { o.onClick(x); } : null, style: o.onClick ? 'cursor:pointer' : null },
        h('div', { class: 'hb-top' }, h('span', { class: 'hb-name' }, x.name), h('span', { class: 'num' }, (o.fmt || inr)(x.amount), h('span', { class: 'muted' }, total ? '  ' + Math.round(x.amount / total * 100) + '%' : ''))),
        h('div', { class: 'hb-track' }, h('div', { class: 'hb-fill', style: 'width:' + Math.max(x.amount / max * 100, 1) + '%;background:' + (o.color || 'var(--accent)') })));
    }));
  }

  /* ---------- Clients (first screen) ---------- */
  function viewClients(v, rest) {
    setTop('Clients', rank() >= 3 ? [h('button', { class: 'btn primary', onclick: function () { addClient(); } }, h('span', { html: ICON.plus }), 'Add client')] : []);
    if (rest[0]) return clientPage(v, rest[0]);
    loading(v);
    var f = JSON.parse(sessionStorage.getItem('lwx_cf') || 'null') || { q: '', status: 'Active', industry: '', city: '', service: '' };
    var reqs = [loadMaps(), api('list', { table: 'Deliverables' }, { cache: true })];
    if (canMoney()) reqs.push(api('list', { table: 'Contracts' }, { cache: true }));
    Promise.all(reqs).then(function (r) {
      var dels = r[1].rows, contracts = canMoney() ? r[2].rows : [];
      var clients = Object.keys(S.maps.Clients).map(function (k) { return S.maps.Clients[k]; });
      var uniq = function (k) { var s = {}; clients.forEach(function (c) { if (c[k]) s[c[k]] = 1; }); return Object.keys(s).sort().map(function (x) { return [x, x]; }); };
      var t = todayIso();
      var stats = {};
      clients.forEach(function (c) { stats[c.client_id] = { fee: 0, services: [], open: 0, late: 0, renewal: '' }; });
      contracts.forEach(function (k) {
        var s = stats[k.client_id]; if (!s || k.status !== 'Active') return;
        s.fee += Number(k.monthly_fee_inr) || 0; if (s.services.indexOf(k.service_type) < 0) s.services.push(k.service_type);
        if (k.renewal_date && k.renewal_date >= t && (!s.renewal || k.renewal_date < s.renewal)) s.renewal = k.renewal_date;
      });
      dels.forEach(function (d) { var s = stats[d.client_id]; if (!s || CLOSED[d.status]) return; s.open++; if (d.due_date && d.due_date < t) s.late++; });
      var draw = function (keepFocus) {
        sessionStorage.setItem('lwx_cf', JSON.stringify(f));
        var list = clients.filter(function (c) {
          if (f.status && c.status !== f.status) return false;
          if (f.industry && c.industry !== f.industry) return false;
          if (f.city && c.city !== f.city) return false;
          if (f.service && stats[c.client_id].services.indexOf(f.service) < 0) return false;
          if (f.q && JSON.stringify(c).toLowerCase().indexOf(f.q.toLowerCase()) < 0) return false;
          return true;
        }).sort(function (a, b) { return (stats[b.client_id].fee - stats[a.client_id].fee) || a.name.localeCompare(b.name); });
        if (keepFocus) { fill(list); return; }
        clear(v);
        var items = [['status', 'Any status', S.meta.lists.client_status.map(function (x) { return [x, x]; })], ['industry', 'Any industry', uniq('industry')], ['city', 'Any city', uniq('city')]];
        if (canMoney()) items.push(['service', 'Any service', serviceOptions()]);
        v.appendChild(filterBar(f, items, draw, { search: 'Search clients', defaults: { status: 'Active' } }));
        v.appendChild(h('div', { id: 'client-summary', class: 'summary-line' }));
        v.appendChild(h('div', { id: 'client-grid', class: 'client-grid' }));
        fill(list);
      };
      var fill = function (list) {
        var total = list.reduce(function (s, c) { return s + stats[c.client_id].fee; }, 0);
        var sum = clear($('client-summary'));
        add(sum, [h('strong', {}, list.length + (list.length === 1 ? ' client' : ' clients')), canMoney() ? ' \u00b7 ' + inr(total) + ' a month in active fees' : '']);
        var grid = clear($('client-grid'));
        if (!list.length) { grid.appendChild(h('div', { class: 'card empty-state' }, clients.length ? 'No clients match these filters.' : h('div', {}, h('strong', {}, 'Start by adding your first client.'), h('p', { class: 'muted' }, 'Add their name, then the service and fee they pay. Tasks and fees follow from there.'), rank() >= 3 ? h('button', { class: 'btn primary', onclick: function () { addClient(); } }, 'Add client') : ''))); return; }
        list.forEach(function (c) {
          var s = stats[c.client_id];
          grid.appendChild(h('button', { class: 'client-card', onclick: function () { go('clients/' + c.client_id); } },
            h('div', { class: 'cc-top' }, h('div', { class: 'cc-name' }, c.name), pill(c.status)),
            h('div', { class: 'cc-meta' }, [c.industry, c.city].filter(Boolean).join(' \u00b7 ') || '\u00a0'),
            canMoney() ? h('div', { class: 'cc-fee num' }, s.fee ? inr(s.fee) : '\u2013', h('span', { class: 'muted' }, s.fee ? ' / month' : ' no active fee')) : '',
            s.services.length ? h('div', { class: 'cc-tags' }, s.services.map(function (x) { return h('span', { class: 'tag' }, x); })) : '',
            h('div', { class: 'cc-foot' },
              h('span', {}, s.open + ' open task' + (s.open === 1 ? '' : 's')),
              s.late ? h('span', { class: 'bad' }, s.late + ' overdue') : '',
              s.renewal ? h('span', { class: 'muted' }, 'renews ' + nice(s.renewal)) : '')));
        });
      };
      draw();
    }).catch(function (e) { failed(v, e); });
  }

  // Add a client and, optionally, the first service they pay for, in one form.
  function addClient() {
    var I = {};
    var fld = function (name, labelText, el, hint) { I[name] = el; return h('label', { class: 'field' }, h('span', {}, labelText), el, hint ? h('small', {}, hint) : ''); };
    var sel = function (list, val) { var s = h('select', {}, list.map(function (o) { return h('option', { value: o }, o); })); if (val) s.value = val; return s; };
    var parts = [
      h('div', { class: 'form-step' }, '1. Client'),
      fld('name', 'Client or brand name', h('input', { type: 'text', required: true, placeholder: 'e.g. Ruheen Developers' })),
      h('div', { class: 'two-col' },
        fld('industry', 'Industry', h('input', { type: 'text', placeholder: 'Real estate', list: 'dl-industry' })),
        fld('city', 'City', h('input', { type: 'text', placeholder: 'Jaipur' }))),
      h('div', { class: 'two-col' },
        fld('contact_name', 'Contact person', h('input', { type: 'text' })),
        fld('contact_phone', 'Phone', h('input', { type: 'tel', inputmode: 'tel' }))),
      h('div', { class: 'two-col' },
        fld('status', 'Status', sel(S.meta.lists.client_status, 'Active')),
        fld('start_date', 'Working since', h('input', { type: 'date', value: todayIso() })))
    ];
    if (canMoney()) parts.push(
      h('div', { class: 'form-step' }, '2. What they pay for ', h('span', { class: 'muted' }, '(optional, add more later)')),
      h('div', { class: 'two-col' },
        fld('service_type', 'Service', sel([''].concat(S.meta.lists.service_type))),
        fld('monthly_fee_inr', 'Monthly fee (\u20b9)', h('input', { type: 'number', inputmode: 'numeric', placeholder: '20000' }))),
      h('div', { class: 'two-col' },
        fld('billing_cycle', 'Billing', sel(S.meta.lists.billing_cycle, 'Monthly')),
        fld('renewal_date', 'Renewal date', h('input', { type: 'date' }))),
      fld('included_units', 'What the fee covers', h('input', { type: 'text', placeholder: '12 posts, 4 reels' })));
    parts.push(fld('notes', 'Notes', h('textarea', {})));
    var save = h('button', { class: 'btn primary', onclick: function () {
      var val = function (k) { return I[k] ? I[k].value.trim() : ''; };
      if (!val('name')) { toast('Add the client name'); I.name.focus(); return; }
      var rec = {}; ['name', 'industry', 'city', 'contact_name', 'contact_phone', 'status', 'start_date', 'notes'].forEach(function (k) { if (val(k)) rec[k] = val(k); });
      var fee = val('monthly_fee_inr'), svc = val('service_type');
      if ((fee && !svc) || (svc && !fee)) { toast('Give both the service and its monthly fee, or neither'); return; }
      save.disabled = true; save.textContent = 'Saving\u2026';
      api('create', { table: 'Clients', record: rec }).then(function (c) {
        if (!svc) return c;
        return api('create', { table: 'Contracts', record: { client_id: c.client_id, service_type: svc, monthly_fee_inr: fee, billing_cycle: val('billing_cycle'),
          start_date: rec.start_date || todayIso(), renewal_date: val('renewal_date'), included_units: val('included_units') } }).then(function () { return c; });
      }).then(function (c) {
        closeSheet(); toast('Added ' + c.name);
        loadMaps().then(function () { go('clients/' + c.client_id); });
      }).catch(function (e) { save.disabled = false; save.textContent = 'Save client'; toast(e.message); });
    } }, 'Save client');
    openSheet('New client', [parts, h('div', { class: 'form-actions' }, h('button', { class: 'btn', onclick: closeSheet }, 'Cancel'), save)]);
  }

  function clientPage(v, id) {
    loading(v);
    loadMaps().then(function () { clear(v); var d = h('div', {}); v.appendChild(d); clientDetail(d, id); }).catch(function (e) { failed(v, e); });
  }

  function clientDetail(el, id) {
    var c = S.maps.Clients[id];
    if (!c) { el.appendChild(h('div', { class: 'card empty' }, 'Client not found.')); return; }
    loading(el);
    var y = todayIso().slice(0, 4);
    var reqs = [api('list', { table: 'Deliverables', filter: { client_id: id } }), api('list', { table: 'Projects', filter: { client_id: id } })];
    if (canMoney()) reqs.push(api('list', { table: 'Contracts', filter: { client_id: id } }), api('list', { table: 'Invoices', filter: { client_id: id } }), api('fees_calendar', { year: y, client_id: id }));
    Promise.all(reqs).then(function (r) {
      clear(el);
      var refresh = function () { clear(el); clientDetail(el, id); };
      var open = r[0].rows.filter(function (d) { return !CLOSED[d.status]; }).sort(function (a, b) { return String(a.due_date || '9').localeCompare(String(b.due_date || '9')); });
      var recent = r[0].rows.filter(function (d) { return d.status === 'Done'; }).sort(function (a, b) { return String(b.done_date).localeCompare(String(a.done_date)); }).slice(0, 5);
      var head = h('div', { class: 'card', style: 'padding:16px' },
        h('button', { class: 'btn ghost small', style: 'padding:0;margin-bottom:6px', onclick: function () { go('clients'); } }, '\u2190 All clients'),
        h('div', { style: 'display:flex;justify-content:space-between;gap:12px;align-items:flex-start' },
          h('div', {}, h('h2', { style: 'margin:0' }, c.name),
            h('div', { class: 'muted' }, [c.industry, c.city, c.start_date ? 'since ' + nice(c.start_date) : ''].filter(Boolean).join(' \u00b7 '))),
          pill(c.status)),
        c.contact_name || c.contact_phone ? h('p', { style: 'margin:10px 0 0' }, c.contact_name || '', ' ', c.contact_phone ? h('a', { href: 'tel:' + c.contact_phone }, c.contact_phone) : '') : '',
        c.notes ? h('p', { class: 'muted', style: 'margin:8px 0 0' }, c.notes) : '',
        h('div', { class: 'toolbar', style: 'margin:12px 0 0' },
          h('button', { class: 'btn primary small', onclick: function () { editRecord('Deliverables', null, refresh, { client_id: id }); } }, '+ Task'),
          canMoney() ? h('button', { class: 'btn small', onclick: function () { editRecord('Contracts', null, refresh, { client_id: id, start_date: todayIso() }); } }, '+ Service and fee') : '',
          rank() >= 3 ? h('button', { class: 'btn small', onclick: function () { editRecord('Clients', c, function () { loadMaps().then(refresh); }); } }, 'Edit client') : '',
          rank() >= 3 ? h('button', { class: 'btn small', onclick: function () { editRecord('Projects', null, refresh, { client_id: id }); } }, '+ Project') : ''));
      var parts = [head];
      if (canMoney()) {
        var cal = r[4], T = cal.totals;
        parts.push(h('div', { class: 'tiles', style: 'margin:0' }, tile('Fees ' + y, lakh(T.potential)), tile('Collected', lakh(T.collected)), tile('Pending', lakh(T.pending), T.pending > 0), tile('Still to come', lakh(T.upcoming))));
        parts.push(h('div', { class: 'card' }, h('h3', {}, h('span', {}, 'Fees by month, ' + y)), barChart(cal.months.map(function (m) { m.future = m.month > cal.current_month; return m; }), FEE_SERIES, { height: 200, label: 'Fees by month' })));
        parts.push(card('Services and fees', r[2].rows.map(function (k) {
          return h('li', { class: 'row tap', onclick: function () { editRecord('Contracts', k, refresh); } },
            h('div', { class: 'main' }, h('div', { class: 't' }, k.service_type + ' \u00b7 ' + inr(k.monthly_fee_inr) + '/mo'), h('div', { class: 's' }, (k.included_units || '') + (k.renewal_date ? ' \u00b7 renews ' + nice(k.renewal_date) : ''))),
            h('div', { class: 'end' }, pill(k.status)));
        }), 'No services yet. Add what they pay for to track fees.'));
      }
      parts.push(card('Open tasks', open.map(function (d) { return deliverableRow(d, refresh); }), 'Nothing open.', h('button', { class: 'btn ghost small', onclick: function () { editRecord('Deliverables', null, refresh, { client_id: id }); } }, '+ Task')));
      if (r[1].rows.length) parts.push(card('Projects', r[1].rows.map(function (p) {
        return h('li', { class: 'row tap', onclick: function () { editRecord('Projects', p, function () { loadMaps().then(refresh); }); } },
          h('div', { class: 'main' }, h('div', { class: 't' }, p.name), h('div', { class: 's' }, p.location || '')), h('div', { class: 'end' }, pill(p.status)));
      }), ''));
      if (canMoney()) parts.push(card('Invoices', r[3].rows.slice().reverse().slice(0, 8).map(function (i) {
        return h('li', { class: 'row tap', onclick: function () { editRecord('Invoices', i, refresh); } },
          h('div', { class: 'main' }, h('div', { class: 't' }, monthName(i.period, true) + ' ' + i.period.slice(0, 4)), h('div', { class: 's' }, i.status === 'Paid' && i.paid_date ? 'paid ' + nice(i.paid_date) : i.due_date ? 'due ' + nice(i.due_date) : '')),
          h('div', { class: 'end num' }, h('div', {}, inr(i.amount_inr)), pill(i.status)));
      }), 'No invoices yet. Mark fees billed or collected on the Fees screen.'));
      parts.push(card('Recently done', recent.map(function (d) { return deliverableRow(d, refresh); }), 'Nothing done yet.'));
      el.appendChild(h('div', { class: 'grid two-wide' }, h('div', { class: 'grid' }, parts.slice(0, Math.ceil(parts.length / 2) + 1)), h('div', { class: 'grid' }, parts.slice(Math.ceil(parts.length / 2) + 1))));
    }).catch(function (e) { failed(el, e); });
  }

  /* ---------- Tasks ---------- */
  function viewTasks(v) {
    setTop('Tasks', [h('button', { class: 'btn primary', onclick: function () { editRecord('Deliverables', null, function () { render(); }); } }, h('span', { html: ICON.plus }), 'Add task')]);
    loading(v);
    var mineDefault = rank() === 2 ? S.me.member_id : '';
    var f = JSON.parse(sessionStorage.getItem('lwx_tf') || 'null') || { q: '', state: 'open', due: '', client: '', service: '', person: mineDefault };
    Promise.all([api('list', { table: 'Deliverables' }, { cache: true }), loadMaps()]).then(function (r) {
      var all = r[0].rows, t = todayIso(), wk = addDays(t, 7), mo = t.slice(0, 7);
      var draw = function (keepFocus) {
        sessionStorage.setItem('lwx_tf', JSON.stringify(f));
        var rows = all.filter(function (d) {
          if (d.status === 'Archived' && f.state !== 'all') return false;
          if (f.state === 'open' && d.status === 'Done') return false;
          if (f.state === 'done' && d.status !== 'Done') return false;
          if (f.client && d.client_id !== f.client) return false;
          if (f.service && d.service_type !== f.service) return false;
          if (f.person && d.assigned_to !== f.person) return false;
          if (f.due === 'overdue' && !(d.due_date && d.due_date < t && d.status !== 'Done')) return false;
          if (f.due === 'week' && !(d.due_date && d.due_date >= t && d.due_date <= wk)) return false;
          if (f.due === 'month' && !(d.due_date && d.due_date.slice(0, 7) === mo)) return false;
          if (f.due === 'none' && d.due_date) return false;
          if (f.q && (d.title + ' ' + cname(d.client_id) + ' ' + d.service_type).toLowerCase().indexOf(f.q.toLowerCase()) < 0) return false;
          return true;
        });
        if (keepFocus) { list(rows); return; }
        clear(v);
        var openAll = all.filter(function (d) { return !CLOSED[d.status] && (!mineDefault || d.assigned_to === mineDefault); });
        v.appendChild(h('div', { class: 'tiles' },
          tileBtn('Overdue', openAll.filter(function (d) { return d.due_date && d.due_date < t; }).length, { state: 'open', due: 'overdue' }, true),
          tileBtn('Due this week', openAll.filter(function (d) { return d.due_date && d.due_date >= t && d.due_date <= wk; }).length, { state: 'open', due: 'week' }),
          tileBtn('Open', openAll.length, { state: 'open', due: '' }),
          tileBtn('Done this month', all.filter(function (d) { return d.status === 'Done' && String(d.done_date).slice(0, 7) === mo; }).length, { state: 'done', due: '' })));
        var seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Show' }, [['open', 'Open'], ['done', 'Done'], ['all', 'All']].map(function (o) {
          return h('button', { 'aria-pressed': f.state === o[0] ? 'true' : 'false', onclick: function () { f.state = o[0]; draw(); } }, o[1]);
        }));
        v.appendChild(filterBar(f, [
          ['due', 'Any due date', [['overdue', 'Overdue'], ['week', 'Next 7 days'], ['month', 'This month'], ['none', 'No due date']]],
          ['client', 'All clients', clientOptions()],
          ['service', 'All services', serviceOptions()],
          ['person', 'Everyone', Object.keys(S.maps.Team).map(function (k) { return [k, S.maps.Team[k].name]; })]
        ], draw, { search: 'Search tasks', extra: seg, defaults: { state: 'open', person: mineDefault } }));
        v.appendChild(h('div', { id: 'task-list' }));
        list(rows);
      };
      var tileBtn = function (k, n, set, alert) {
        var el = tile(k, n, alert && n > 0); el.classList.add('tap'); el.setAttribute('role', 'button'); el.tabIndex = 0;
        el.addEventListener('click', function () { for (var x in set) f[x] = set[x]; draw(); });
        return el;
      };
      var list = function (rows) {
        var box = clear($('task-list'));
        if (f.state === 'done') rows.sort(function (a, b) { return String(b.done_date).localeCompare(String(a.done_date)); });
        else rows.sort(function (a, b) { return String(a.due_date || '9999').localeCompare(String(b.due_date || '9999')); });
        var groups = {}, order = f.state === 'done' ? ['Done'] : ['Overdue', 'Next 7 days', 'Later', 'No due date', 'Done'];
        rows.forEach(function (d) {
          var g = d.status === 'Done' ? 'Done' : !d.due_date ? 'No due date' : d.due_date < t ? 'Overdue' : d.due_date <= wk ? 'Next 7 days' : 'Later';
          (groups[g] = groups[g] || []).push(d);
        });
        var cards = order.filter(function (g) { return groups[g]; }).map(function (g) {
          return card(g + ' (' + groups[g].length + ')', groups[g].slice(0, 300).map(function (d) { return deliverableRow(d, function () { render(); }); }), '');
        });
        box.appendChild(cards.length ? h('div', { class: 'grid' }, cards) : h('div', { class: 'card empty-state' }, all.length ? 'No tasks match these filters.' : 'No tasks yet. Add the first one with "Add task".'));
      };
      draw();
    }).catch(function (e) { failed(v, e); });
  }

  /* ---------- Fees calendar ---------- */
  var FEE_SERIES = [
    { key: 'collected', label: 'Collected', color: 'var(--good)' },
    { key: 'pending', label: 'Pending', color: 'var(--accent)' },
    { key: 'potential', label: 'Fee potential', color: 'var(--muted)', outline: true }
  ];

  function viewFees(v) {
    if (!canMoney()) { go('clients'); return; }
    var year = sessionStorage.getItem('lwx_fy') || todayIso().slice(0, 4);
    var f = JSON.parse(sessionStorage.getItem('lwx_ff') || 'null') || { client: '', service: '' };
    var month = sessionStorage.getItem('lwx_fm') || '';
    setTop('Fees', [yearPicker(year, 'lwx_fy')]);
    loading(v);
    Promise.all([api('fees_calendar', { year: year, month: month, client_id: f.client, service_type: f.service }, { cache: true }), loadMaps()]).then(function (r) {
      var cal = r[0], T = cal.totals, sel = cal.detail.month; clear(v);
      var refresh = function () { render(); };
      v.appendChild(filterBar(f, [['client', 'All clients', clientOptions()], ['service', 'All services', serviceOptions()]], function () { sessionStorage.setItem('lwx_ff', JSON.stringify(f)); render(); }));
      var dueSoFar = T.collected + T.pending;
      v.appendChild(h('div', { class: 'tiles five' },
        tile('Fee potential ' + cal.year, lakh(T.potential), false, 'all 12 months'),
        tile('Collected', lakh(T.collected), false, dueSoFar ? Math.round(T.collected / dueSoFar * 100) + '% of fees due so far' : ''),
        tile('Pending', lakh(T.pending), T.pending > 0, 'due, not yet collected'),
        tile('Still to come', lakh(T.upcoming), false, 'future months')));
      var months = cal.months.map(function (m) { m.future = m.month > cal.current_month; return m; });
      v.appendChild(h('div', { class: 'card' }, h('h3', {}, h('span', {}, 'Collected vs pending vs fee potential'), h('span', { class: 'muted', style: 'text-transform:none;letter-spacing:0' }, 'tap a month')),
        barChart(months, FEE_SERIES, { selected: sel, label: 'Fees by month', onClick: function (m) { sessionStorage.setItem('lwx_fm', m.month); render(); },
          note: 'Fee potential comes from each client\'s active services. Pending counts months up to now; future months show potential only.' })));
      // calendar of months
      var rmap = {}; cal.renewals.forEach(function (x) { var m = x.renewal_date.slice(0, 7); (rmap[m] = rmap[m] || []).push(x); });
      v.appendChild(h('div', { class: 'cal-grid' }, months.map(function (m) {
        var pct = m.potential ? Math.min(m.collected / m.potential * 100, 100) : 0;
        return h('button', { class: 'cal-month' + (m.month === sel ? ' on' : '') + (m.month === cal.current_month ? ' now' : ''), onclick: function () { sessionStorage.setItem('lwx_fm', m.month); render(); } },
          h('div', { class: 'cm-name' }, monthName(m.month, true), m.month === cal.current_month ? h('span', { class: 'tag' }, 'now') : ''),
          h('div', { class: 'cm-amt num' }, lakh(m.collected), h('span', { class: 'muted' }, ' / ' + lakh(m.potential))),
          h('div', { class: 'cm-track' }, h('div', { class: 'cm-fill', style: 'width:' + pct + '%' })),
          h('div', { class: 'cm-foot' }, m.pending ? h('span', { class: 'bad' }, lakh(m.pending) + ' pending') : m.future ? h('span', { class: 'muted' }, 'upcoming') : m.potential ? h('span', { class: 'good' }, 'all collected') : h('span', { class: 'muted' }, '\u2013'),
            rmap[m.month] ? h('span', { class: 'muted' }, rmap[m.month].length + ' renewal' + (rmap[m.month].length > 1 ? 's' : '')) : ''));
      })));
      // the selected month
      var D = cal.detail;
      var lines = D.lines.map(function (l) {
        var left = Math.max(l.expected - l.collected, 0);
        return h('li', { class: 'row' },
          h('div', { class: 'main' },
            h('div', { class: 't tap-text', onclick: function () { go('clients/' + l.client_id); } }, l.client_name),
            h('div', { class: 's' }, (l.services.join(', ') || 'no active service') + ' \u00b7 ' + inr(l.collected) + ' of ' + inr(l.expected))),
          h('div', { class: 'end row-actions' }, pill(l.status, l.status === 'Not billed' && sel <= cal.current_month ? 'late' : ''),
            left > 0 && l.status !== 'Billed' && !f.service ? h('button', { class: 'btn small', onclick: function () { pay(l, 'Sent'); } }, 'Mark billed') : '',
            left > 0 && !f.service ? h('button', { class: 'btn primary small', onclick: function () { pay(l, 'Paid'); } }, 'Mark collected') : ''));
      });
      var pay = function (l, status) {
        var left = Math.max(l.expected - l.collected, 0);
        var amt = h('input', { type: 'number', inputmode: 'numeric', value: String(left) });
        var date = h('input', { type: 'date', value: todayIso() });
        openSheet((status === 'Paid' ? 'Collected from ' : 'Billed to ') + l.client_name, [
          h('p', { class: 'muted' }, monthName(D.month, true) + ' ' + D.month.slice(0, 4) + ' fee. ' + (status === 'Paid' ? 'Records the payment as received.' : 'Records an invoice as sent, due in 7 days.')),
          h('label', { class: 'field' }, h('span', {}, 'Amount (\u20b9)'), amt),
          status === 'Paid' ? h('label', { class: 'field' }, h('span', {}, 'Received on'), date) : '',
          h('div', { class: 'form-actions' }, h('button', { class: 'btn', onclick: closeSheet }, 'Cancel'), h('button', { class: 'btn primary', onclick: function (e) {
            e.target.disabled = true;
            api('record_payment', { client_id: l.client_id, month: D.month, status: status, amount_inr: amt.value, paid_date: date.value })
              .then(function () { closeSheet(); toast(status === 'Paid' ? 'Marked collected' : 'Marked billed'); refresh(); })
              .catch(function (er) { e.target.disabled = false; toast(er.message); });
          } }, 'Save'))]);
      };
      var right = [card(monthName(D.month, true) + ' ' + D.month.slice(0, 4) + ': ' + inr(D.collected) + ' of ' + inr(D.potential), lines, 'No fees expected this month.')];
      if (f.service) right.push(h('p', { class: 'muted' }, 'With a service filter, a client\'s payments are split across services in proportion to their fees. Clear the filter to mark fees.'));
      var ren = cal.renewals.filter(function (x) { return x.renewal_date >= todayIso(); }).slice(0, 12);
      var left2 = card('Renewals in ' + cal.year, ren.map(function (x) {
        var days = Math.round((new Date(x.renewal_date) - new Date(todayIso())) / 864e5);
        return h('li', { class: 'row tap', onclick: function () { go('clients/' + x.client_id); } },
          h('div', { class: 'main' }, h('div', { class: 't' }, x.client_name), h('div', { class: 's' }, x.service_type + ' \u00b7 ' + inr(x.monthly_fee_inr) + '/mo')),
          h('div', { class: 'end' }, pill(nice(x.renewal_date), days <= 7 ? 'late' : days <= 30 ? 'soon' : '')));
      }), 'No more renewals this year.');
      v.appendChild(h('div', { class: 'grid two-wide' }, h('div', { class: 'grid' }, right), h('div', { class: 'grid' }, left2)));
    }).catch(function (e) { failed(v, e); });
  }

  /* ---------- Reports ---------- */
  function viewReports(v) {
    if (!canMoney()) { go('clients'); return; }
    var year = sessionStorage.getItem('lwx_ry') || todayIso().slice(0, 4);
    setTop('Reports', [yearPicker(year, 'lwx_ry')]);
    loading(v);
    Promise.all([api('reports', { year: year }, { cache: true }), loadMaps()]).then(function (r) {
      var R = r[0], T = R.totals; clear(v);
      v.appendChild(h('p', { class: 'muted', style: 'margin:0 0 10px' }, R.year + (R.months_counted < 12 ? ', January to ' + monthName(R.through, true) : ', full year')));
      v.appendChild(h('div', { class: 'tiles five' },
        tile('Fees collected', lakh(T.collected), false, T.collection_rate !== null ? T.collection_rate + '% of fees due' : ''),
        tile('Pending', lakh(T.pending), T.pending > 0),
        tile('Fee potential', lakh(T.potential)),
        tile('Profit after all costs', lakh(T.profit_on_collections), T.profit_on_collections < 0, 'collected \u2212 delivery \u2212 fixed'),
        tile('Active clients', R.active_clients, false, R.clients_won.length + ' new this year')));
      var hl = function (k, c, val, sub, warn) {
        return h('button', { class: 'highlight', disabled: !c, onclick: c ? function () { go('clients/' + c.client_id); } : null },
          h('div', { class: 'k' }, k), h('div', { class: 'hl-name' }, c ? c.client_name : '\u2013'), h('div', { class: 'hl-val num', style: warn ? 'color:var(--warn)' : null }, c ? val : ''), h('div', { class: 'muted' }, c ? sub : 'Not enough data yet'));
      };
      var mp = R.most_profitable, bm = R.best_margin_pct, tc = R.top_collected, pe = R.most_pending;
      v.appendChild(h('div', { class: 'highlights' },
        hl('Most profitable client', mp, mp && inr(mp.margin), mp && (mp.margin_pct !== null ? mp.margin_pct + '% margin on ' : 'on ') + inr(mp.potential) + ' fees'),
        hl('Best margin', bm, bm && bm.margin_pct + '%', bm && inr(bm.margin) + ' profit'),
        hl('Paid you the most', tc, tc && inr(tc.collected), 'collected this year'),
        hl('Owes you the most', pe, pe && inr(pe.pending), 'pending', true)));
      v.appendChild(h('div', { class: 'card' }, h('h3', {}, h('span', {}, 'Month by month')),
        barChart(R.monthly, [
          { key: 'collected', label: 'Collected', color: 'var(--good)' },
          { key: 'cost', label: 'Delivery cost', color: 'var(--bad)' },
          { key: 'potential', label: 'Fee potential', color: 'var(--muted)', outline: true }], { label: 'Collected, cost and potential by month' })));
      v.appendChild(h('div', { class: 'grid two-wide' },
        tableCard('Clients by profit', R.clients, [['client_name', 'Client'], ['potential', 'Fees', 1], ['collected', 'Collected', 1], ['pending', 'Pending', 1], ['cost', 'Cost', 1], ['margin', 'Profit', 1], ['margin_pct', '%', 2]], function (row) { go('clients/' + row.client_id); }, 'margin'),
        h('div', { class: 'grid' },
          h('div', { class: 'card' }, h('h3', {}, h('span', {}, 'Work done this year')), R.work_done.length ? hbars(R.work_done.map(function (x) { return { name: x.name, amount: x.amount }; }), { color: 'var(--info)', fmt: function (n) { return n + ' units'; } }) : h('div', { class: 'empty' }, 'No finished tasks yet.')),
          card('New clients this year', R.clients_won.map(function (c) {
            return h('li', { class: 'row tap', onclick: function () { go('clients/' + c.client_id); } }, h('div', { class: 'main' }, h('div', { class: 't' }, c.name)), h('div', { class: 'end muted' }, nice(c.start_date)));
          }), 'None yet.'))));
    }).catch(function (e) { failed(v, e); });
  }

  /* ---------- Spend ---------- */
  function viewSpend(v) {
    if (!canMoney()) { go('clients'); return; }
    var year = sessionStorage.getItem('lwx_sy') || todayIso().slice(0, 4);
    var f = JSON.parse(sessionStorage.getItem('lwx_sf') || 'null') || { client: '' };
    setTop('Spend', [h('button', { class: 'btn', onclick: function () { editRecord('Expenses', null, function () { render(); }, { date: todayIso() }); } }, h('span', { html: ICON.plus }), 'Expense'), yearPicker(year, 'lwx_sy')]);
    loading(v);
    Promise.all([api('spend', { year: year, client_id: f.client }, { cache: true }), loadMaps()]).then(function (r) {
      var S2 = r[0]; clear(v);
      v.appendChild(filterBar(f, [['client', 'All clients', clientOptions()]], function () { sessionStorage.setItem('lwx_sf', JSON.stringify(f)); render(); }));
      var kind = function (k) { return (S2.by_kind.filter(function (x) { return x.name === k; })[0] || { amount: 0 }).amount; };
      v.appendChild(h('div', { class: 'tiles five' },
        tile('Total spend', lakh(S2.total), false, S2.year + (S2.through ? ' to ' + monthName(S2.through) : '')),
        tile('Delivery work', lakh(kind('Delivery')), false, 'tasks done \u00d7 cost rates'),
        tile('Expenses', lakh(kind('Expense'))),
        tile('Fixed costs', lakh(kind('Fixed')), false, f.client ? 'not split by client' : 'salaries, tools'),
        tile('Cost vs fees', S2.cost_share_of_fees === null ? '\u2013' : S2.cost_share_of_fees + '%', S2.cost_share_of_fees > 60, 'of fee potential')));
      v.appendChild(h('div', { class: 'card' }, h('h3', {}, h('span', {}, 'Spend by month')),
        barChart(S2.monthly, [
          { key: 'delivery', label: 'Delivery work', color: 'var(--info)' },
          { key: 'expenses', label: 'Expenses', color: 'var(--accent)' },
          { key: 'fixed', label: 'Fixed costs', color: 'var(--muted)' }], { stacked: true, label: 'Spend by month' })));
      var box = function (title, items, color, empty) { return h('div', { class: 'card' }, h('h3', {}, h('span', {}, title)), items.length ? hbars(items, { color: color }) : h('div', { class: 'empty' }, empty)); };
      v.appendChild(h('div', { class: 'grid three' },
        box('Cost centres: who gets paid', S2.by_payee, 'var(--accent)', 'No costs yet. Add cost rates (More > Cost rates) and expenses.'),
        box('By type of work', S2.by_service, 'var(--info)', 'No finished tasks with a cost rate yet.'),
        box('By client', S2.by_client, 'var(--good)', 'No client costs yet.')));
      v.appendChild(tableCard('Largest items', S2.largest, [['month', 'Month'], ['label', 'What'], ['who', 'Paid to'], ['client_name', 'Client'], ['amount', 'Amount', 1]], null, 'amount'));
    }).catch(function (e) { failed(v, e); });
  }

  function tableCard(title, rows, cols, onRow, sortCol) {
    var key = title, st = S.sort[key] || { col: sortCol || cols[1][0], dir: -1 };
    var body = h('tbody');
    var fill = function () {
      clear(body);
      rows.slice().sort(function (a, b) { var x = a[st.col], y = b[st.col]; return (typeof x === 'number' ? x - y : String(x).localeCompare(String(y))) * st.dir; })
        .forEach(function (r) {
          body.appendChild(h('tr', { style: onRow ? 'cursor:pointer' : null, onclick: onRow ? function () { onRow(r); } : null },
            cols.map(function (c) {
              var val = r[c[0]];
              return h('td', { class: c[2] ? 'r' : null, style: (c[0] === 'margin' || c[0] === 'margin_pct') && val < 0 ? 'color:var(--bad)' : null },
                c[2] === 1 ? inr(val) : c[2] === 2 ? (val === null || val === undefined ? '\u2013' : val) : val);
            })));
        });
    };
    var head = h('tr', {}, cols.map(function (c) {
      return h('th', { class: c[2] ? 'r' : null, onclick: function () { st = { col: c[0], dir: st.col === c[0] ? -st.dir : -1 }; S.sort[key] = st; fill(); } }, c[1]);
    }));
    fill();
    return h('div', { class: 'card' }, h('h3', {}, h('span', {}, title)),
      rows.length ? h('div', { class: 'scroll-x' }, h('table', { class: 'data' }, h('thead', {}, head), body)) : h('div', { class: 'empty' }, 'Nothing yet.'));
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
