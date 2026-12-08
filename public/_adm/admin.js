/* Dnamo admin center: first-time setup, sign-in, and the editing screens.
   All page content is built with DOM calls (never innerHTML), so saved text can't inject markup. */
(function () {
  'use strict';

  var app = document.getElementById('app');

  /* Small element builder: h('p', {class: 'x'}, 'text', childNode) */
  function h(tag, attrs) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else if (k === 'value') el.value = v;
      else if (v === true) el.setAttribute(k, '');
      else if (v !== false && v != null) el.setAttribute(k, v);
    });
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function add(el, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) c.forEach(function (x) { add(el, x); });
    else el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  function show() {
    app.textContent = '';
    for (var i = 0; i < arguments.length; i++) app.appendChild(arguments[i]);
  }

  /* API calls are relative to the secret admin address this page was opened at.
     body is sent as JSON, or as-is when it is a file. */
  function api(method, path, body, headers) {
    var isFile = body instanceof Blob;
    return fetch('api' + path, {
      method: method,
      credentials: 'same-origin',
      headers: Object.assign(body && !isFile ? { 'Content-Type': 'application/json' } : {}, headers || {}),
      body: body ? (isFile ? body : JSON.stringify(body)) : undefined
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (res.status === 401 && path !== '/login') { load(); throw new Error('Your session ended. Sign in again.'); }
        if (!res.ok) throw new Error(data.error || 'Something went wrong. Try again.');
        return data;
      });
    });
  }

  function field(label, name, type, extra, hint) {
    var input = h('input', Object.assign({ name: name, type: type, required: true }, extra || {}));
    return h('label', { class: 'field' }, h('span', {}, label), input, hint ? h('small', {}, hint) : null);
  }

  /* ---------- Sign-in and first-time setup ---------- */

  function gateForm(title, sub, fields, buttonText, send) {
    var msg = h('p', { class: 'msg', role: 'alert', hidden: true });
    var btn = h('button', { class: 'btn', type: 'submit' }, buttonText);
    var form = h('form', { novalidate: true, onsubmit: function (e) {
      e.preventDefault();
      var data = {};
      Array.prototype.forEach.call(form.elements, function (el) { if (el.name) data[el.name] = el.value; });
      msg.hidden = true;
      btn.disabled = true;
      send(data).then(function (r) { if (!(r && r.stay)) load(); }).catch(function (err) {
        msg.textContent = err.message;
        msg.hidden = false;
        btn.disabled = false;
      });
    } }, msg, fields, btn);
    show(h('main', { class: 'gate' }, h('div', { class: 'gate-card' },
      h('img', { src: '/logo.png', alt: '', width: 72, height: 72 }),
      h('h1', {}, title), h('p', { class: 'sub' }, sub), form)));
    var first = form.querySelector('input');
    if (first) first.focus();
  }

  function viewSetup(state) {
    gateForm('Create the owner account', 'First-time setup. This screen appears only once.', [
      field('Setup code', 'token', 'password', { autocomplete: 'off' }, 'The one-time code stored with the site settings.'),
      field('Your name', 'name', 'text', { autocomplete: 'name' }),
      field('Email', 'email', 'email', { autocomplete: 'username' }),
      field('Password', 'password', 'password', { autocomplete: 'new-password', minlength: state.minPassword },
        'At least ' + state.minPassword + ' characters.')
    ], 'Create account', function (data) { return api('POST', '/setup', data); });
  }

  function viewLogin() {
    gateForm('Sign in', 'Dnamo admin center', [
      field('Email', 'email', 'email', { autocomplete: 'username' }),
      field('Password', 'password', 'password', { autocomplete: 'current-password' })
    ], 'Sign in', function (data) {
      return api('POST', '/login', data).then(function (res) {
        if (res && res.ticket) { viewCode(res.ticket); return { stay: true }; }
        return res;
      });
    });
  }

  /* The second step, for accounts with two-step sign-in on */
  function viewCode(ticket) {
    gateForm('Enter your code', 'Open your authenticator app and type the 6-digit code for Dnamo Admin. Lost your phone? Use one of your recovery codes instead.', [
      field('Code', 'code', 'text', { autocomplete: 'one-time-code', inputmode: 'text', maxlength: 12 })
    ], 'Sign in', function (data) { return api('POST', '/login/2fa', { ticket: ticket, code: data.code }); });
  }

  /* ---------- The app ---------- */

  /* Menu icons (24-grid line drawings) */
  var ICONS = {
    home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
    chart: 'M4 20V5M4 20h16M8 16v-4M12 16V8M16 16v-6',
    page: 'M6 3h8l5 5v13H6zM14 3v5h5M9 13h7M9 17h7',
    person: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM5 21c0-4 3-6 7-6s7 2 7 6',
    image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01',
    mega: 'M3 11v3h4l8 4V7L7 11zM18 9a4 4 0 0 1 0 6',
    cam: 'M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM12 16a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM17 8.5h.01',
    check: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12l3 3 5-6',
    layout: 'M4 5h16v14H4zM4 10h16M10 10v9',
    gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
    users: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-3 3-5 6-5s6 2 6 5M17 8a3 3 0 0 1 0 6M21 20c0-2-1.5-3.6-4-4.4',
    log: 'M12 7v5l3 2M4 12a8 8 0 1 0 2.5-5.8M4 4v4h4',
    globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9S14.5 18.5 12 21c-2.5-2.5-3.5-5.5-3.5-9S9.5 5.5 12 3z',
    grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
    shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z'
  };
  var GROUP_ICONS = { Workspace: 'grid', Administration: 'shield' };
  function icon(name) {
    return svg('svg', { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' },
      svg('path', { d: ICONS[name] || ICONS.grid }));
  }

  var SECTIONS = [
    { id: 'overview', icon: 'home', label: 'Home', group: 'Workspace' },
    { id: 'analytics', icon: 'chart', label: 'Analytics', group: 'Workspace', perm: 'analytics.view', full: true },
    { id: 'pages', icon: 'page', label: 'Page content', full: true, group: 'Workspace', perm: 'content.edit' },
    { id: 'coaches', icon: 'person', label: 'Coaches', club: true, group: 'Workspace', perm: 'content.edit' },
    { id: 'photos', icon: 'image', label: 'Photos and banners', full: true, group: 'Workspace', perm: 'content.photos' },
    { id: 'popups', icon: 'mega', label: 'Pop-ups', group: 'Workspace' },
    { id: 'social', icon: 'cam', label: 'Social media', group: 'Workspace' },
    { id: 'approvals', icon: 'check', label: 'Approvals', group: 'Workspace', perm: 'popup.publish' },
    { id: 'chrome', icon: 'layout', label: 'Header & footer', full: true, group: 'Workspace', perm: 'content.edit' },
    { id: 'identity', icon: 'gear', label: 'Site settings', full: true, group: 'Workspace', perm: 'content.edit' },
    { id: 'admins', icon: 'users', label: 'Users and roles', perm: 'users.manage', group: 'Administration' },
    { id: 'audit', icon: 'log', label: 'Audit log', perm: 'audit.view', group: 'Administration' },
    { id: 'sites', icon: 'globe', label: 'Sites and domains', perm: 'sites.manage', group: 'Administration' },
    { id: 'account', icon: 'person', label: 'My account', group: 'Administration' }
  ];
  /* A site hosted here can be edited in full; one hosted elsewhere has pop-ups only. What each person sees follows their role (the server checks it again on every request). */
  var isFull = function () { return site.kind === 'full'; };
  /* The Dnamo Football Club site, reached at /fc/ until it has its own address */
  var isClub = function () { return isFull() && site.template === 'club'; };
  /* Where a site can be looked at. The Dnamo FC site is its own website, at the web address set under Sites. */
  var siteBase = function (s) {
    if (s.template !== 'club') return '/';
    var host = String(s.hostnames || '').split(',')[0].trim();
    return host ? 'https://' + host + '/' : '';
  };
  var allowed = function (s) { return (!s.full || isFull()) && (!s.club || isClub()) && (!s.perm || !!(session.can && session.can[s.perm])); };
  var roleName = function (id) {
    var r = ((session && session.roles) || []).filter(function (x) { return x.id === id; })[0];
    return r ? r.label : id;
  };
  var can = function (perm) { return !!(session && session.can && session.can[perm]); };

  var session = null;   // { user, sites }
  var site = null;      // the site being edited
  var data = null;      // { content, customised, slots, pages } for that site
  var section = 'overview';
  var mainEl = null;

  function viewApp(state) {
    session = state;
    if (/^#audit=\d+$/.test(location.hash) && state.can && state.can['audit.view']) section = 'audit';
    var saved = null;
    try { saved = localStorage.getItem('dnamoAdminSite'); } catch (e) {}
    site = state.sites.filter(function (s) { return String(s.id) === saved; })[0] || state.sites[0];

    var select = h('select', { 'aria-label': 'Site', onchange: function () {
      try { localStorage.setItem('dnamoAdminSite', select.value); } catch (e) {}
      viewApp(state);
    } });
    state.sites.forEach(function (s) {
      select.appendChild(h('option', { value: s.id, selected: s.id === site.id }, s.name));
    });

    var top = h('header', { class: 'top' },
      h('div', { class: 'brand' }, h('img', { src: '/logo.png', alt: '', width: 24, height: 24 }), h('span', {}, 'Dnamo ', h('b', {}, 'Admin'))),
      h('label', { class: 'pick' }, 'Site', select),
      (isFull() ? siteBase(site) : 'https://' + site.hostnames.split(',')[0]) ? h('a', { class: 'btn ghost small', href: isFull() ? siteBase(site) : 'https://' + site.hostnames.split(',')[0], target: '_blank', rel: 'noopener' }, 'View site') : null,
      h('span', { class: 'who' }, state.user.name),
      h('span', { class: 'role role-' + state.user.role }, roleName(state.user.role)),
      h('button', { class: 'btn ghost small', type: 'button', onclick: function () {
        api('POST', '/logout', {}).then(load, load);
      } }, 'Sign out'));

    var side = h('nav', { class: 'side', 'aria-label': 'Admin sections' });
    var group = '';
    SECTIONS.filter(allowed).forEach(function (s) {
      if (s.group && s.group !== group) side.appendChild(h('p', { class: 'side-label' }, icon(GROUP_ICONS[s.group]), s.group));
      group = s.group || '';
      side.appendChild(h('button', { type: 'button', 'data-section': s.id, onclick: function () { go(s.id); } }, icon(s.icon), h('span', {}, s.label)));
    });

    mainEl = h('main', { class: 'main' });
    show(h('div', { class: 'frame' }, top, side, mainEl));
    datalist();
    data = null;
    paint(h('p', { class: 'lead' }, 'Loading...'));
    if (!isFull()) {          // nothing to load: this site has pop-ups only
      data = { content: {}, customised: [], slots: [], pages: [] };
      go(section);
      return;
    }
    api('GET', '/sites/' + site.id + '/content').then(function (d) {
      data = d;
      datalist();
      go(section);
    }).catch(function (err) { paint(h('p', { class: 'msg' }, err.message)); });
  }

  /* Suggestions for link fields: the site's own pages */
  function datalist() {
    var old = document.getElementById('pages');
    if (old) old.remove();
    var dl = h('datalist', { id: 'pages' });
    ((data && data.pages) || []).forEach(function (p) { dl.appendChild(h('option', { value: p })); });
    document.body.appendChild(dl);
  }

  function paint() {
    mainEl.textContent = '';
    for (var i = 0; i < arguments.length; i++) add(mainEl, arguments[i]);
  }

  function go(id) {
    if (!SECTIONS.some(function (s) { return s.id === id && allowed(s); })) id = 'overview';
    section = id;
    popNotice = '';
    Array.prototype.forEach.call(document.querySelectorAll('.side button'), function (b) {
      if (b.getAttribute('data-section') === id) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    if (!data) return;
    ({ overview: overview, identity: identity, chrome: chrome, photos: photos, pages: pages, coaches: coaches, popups: popups, approvals: approvals, social: social, analytics: analytics, sites: sites, admins: admins, audit: auditLog, account: account }[id] || overview)();
    mainEl.scrollTop = 0;
    window.scrollTo(0, 0);
  }

  var isCustom = function (key) { return data.customised.indexOf(key) > -1; };
  /* Keep the "changed" dots on the Page content tabs in step with what is saved */
  function marks() {
    Array.prototype.forEach.call(document.querySelectorAll('.tabs button[data-tab]'), function (b) {
      var dot = b.querySelector('.dot');
      var on = isCustom(b.getAttribute('data-tab'));
      if (on && !dot) b.appendChild(h('span', { class: 'dot', title: 'Customised' }));
      if (!on && dot) dot.remove();
    });
  }

  /* Save one section; value null puts it back to the original. Shows the result next to the button. */
  function save(key, value, status, btn) {
    status.className = 'status';
    status.textContent = 'Saving...';
    if (btn) btn.disabled = true;
    return api('PUT', '/sites/' + site.id + '/content/' + key, { value: value }).then(function (res) {
      data.content[key] = res.value;
      data.customised = data.customised.filter(function (k) { return k !== key; });
      if (value !== null) data.customised.push(key);
      status.className = 'status ok';
      status.textContent = value === null ? 'Back to the original.' : 'Saved. It is live on the site now.';
      if (btn) btn.disabled = false;
      return res.value;
    }).catch(function (err) {
      status.className = 'status bad';
      status.textContent = err.message;
      if (btn) btn.disabled = false;
      throw err;
    });
  }

  /* Save + "Reset to original" buttons with a status line. read() returns the value to save. */
  function actions(key, read, redraw) {
    var status = h('span', { class: 'status', role: 'status' });
    var saveBtn = h('button', { class: 'btn', type: 'button', onclick: function () {
      // Once a section is saved it can be reset, and its tab gets the dot
      save(key, read(), status, saveBtn).then(function () { reset.hidden = false; marks(); }, function () {});
    } }, 'Save changes');
    var reset = h('button', { class: 'btn ghost', type: 'button', hidden: !isCustom(key), onclick: function () {
      if (!window.confirm('Put this section back to the original? Your changes to it will be removed.')) return;
      save(key, null, status, reset).then(redraw, function () {});
    } }, 'Reset to original');
    return h('div', { class: 'actions' }, saveBtn, reset, status);
  }

  function input(label, value, extra, hint) {
    var el = h('input', Object.assign({ type: 'text', value: value || '' }, extra || {}));
    var wrap = h('label', { class: 'field' }, h('span', {}, label), el, hint ? h('small', {}, hint) : null);
    wrap.input = el;
    return wrap;
  }

  /* ---------- Overview ---------- */

  /* "12 minutes ago", "Yesterday", or a date */
  function ago(sec) {
    var d = Math.floor(Date.now() / 1000) - sec;
    if (d < 60) return 'just now';
    if (d < 3600) return Math.floor(d / 60) + ' min ago';
    if (d < 86400) return Math.floor(d / 3600) + ' hr ago';
    if (d < 172800) return 'Yesterday';
    return new Date(sec * 1000).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }
  var initials = function (name) { return String(name || '?').split(/\s+/).slice(0, 2).map(function (w) { return w.charAt(0).toUpperCase(); }).join(''); };

  function overview() {
    var hour = new Date().getHours();
    var greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    var body = h('div', null, h('p', { class: 'muted' }, 'Loading...'));
    var head = h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, greet + ', ' + session.user.name.split(' ')[0]),
      h('p', { class: 'lead' }, 'You are managing ' + site.name + '. ' + roleName(session.user.role) + ' account.')));
    paint(head, body);
    api('GET', '/overview?site=' + site.id).then(function (r) {
      if (section !== 'overview') return;
      body.textContent = '';
      var tile = function (label, value, note) { return h('section', { class: 'card kpi' }, h('p', { class: 'muted small' }, label), h('p', { class: 'kpi-n' }, value), note); };
      var tiles = null;
      if (r.week) {
        var c = r.week.cur, p = r.week.prev, pu = r.week.popup, pp = r.week.popupPrev;
        var rate = pu.shown ? Math.round(pu.clicks / pu.shown * 1000) / 10 : 0;
        tiles = h('div', { class: 'cards kpis' },
          tile('Visitors, last 7 days', fmt(c.visitors), delta(c.visitors, p.visitors, true)),
          tile('Page views', fmt(c.views), delta(c.views, p.views, true)),
          tile('Register clicks', fmt(c.registerClicks), delta(c.registerClicks, p.registerClicks, true)),
          tile('Pop-up clicks', fmt(pu.clicks), pu.shown ? h('span', { class: 'delta' }, rate + '% click rate (' + fmt(pu.shown) + ' shown)') : h('span', { class: 'muted small' }, 'No pop-up shown yet')));
      }
      var attention = h('section', { class: 'card' }, h('h2', {}, 'Needs your attention'),
        r.attention.length ? h('div', { class: 'attn' }, r.attention.map(function (a) {
          return h('div', { class: 'attn-row' },
            h('span', { class: 'attn-dot ' + a.level, 'aria-hidden': 'true' }),
            h('div', { class: 'attn-body' }, h('strong', {}, a.title), h('span', { class: 'muted small' }, a.note)),
            h('button', { class: 'btn ghost small', type: 'button', onclick: function () { go(a.go); } }, a.cta));
        })) : h('p', { class: 'muted' }, 'All clear. Nothing needs your attention right now.'));
      var quick = isFull() ? h('section', { class: 'card' }, h('h2', {}, 'Quick actions'),
        h('div', { class: 'quick' }, [['Edit a page', 'pages'], ['Upload photos', 'photos'], ['Add a coach', 'coaches'], ['New pop-up', 'popups'], ['Invite someone', 'admins'], ['Site settings', 'identity']].map(function (q) { return jump(q[0], q[1]); })))
        : h('section', { class: 'card' }, h('h2', {}, 'Pop-ups for this site'),
          h('p', { class: 'muted' }, 'This site is hosted elsewhere. Pop-ups you make here show on it once this line is on its pages:'),
          copyBox(embedCode(site), 2),
          h('div', { class: 'stack' }, h('button', { class: 'btn small', type: 'button', onclick: function () { go('popups'); } }, 'Manage pop-ups')));

      /* The holiday artwork schedule: what the Dnamo FC site shows on its loading screen and pop-up, by date */
      var club = session.sites.filter(function (x) { return x.template === 'club'; })[0];
      var host = club ? String(club.hostnames || '').split(',')[0].trim() : '';
      var hol = r.holidays;
      var holiday = h('section', { class: 'card', id: 'holiday-card' }, h('h2', {}, 'Holiday schedule'),
        h('p', { class: 'muted small' }, 'The Dnamo FC loading screen (phones and tablets) and holiday pop-up (computers) change by date on their own. Today is ' + hol.today + '.'),
        h('div', { class: 'holidays' }, hol.all.map(function (x, idx) {
          return h('div', { class: 'holiday' + (x.active ? ' now' : '') + (idx >= 4 ? ' more' : ''), hidden: idx >= 4 },
            host ? h('img', { src: 'https://' + host + '/images/holiday/ring_' + x.id + '.png', alt: '', loading: 'lazy', width: 36, height: 36 }) : h('span', { class: 'ring' }),
            h('div', { class: 'holiday-body' }, h('strong', {}, x.name), h('span', { class: 'muted small' }, x.from + ' to ' + x.to)),
            h('span', { class: 'chip' + (x.active ? ' live' : '') }, x.active ? 'Showing now' : x.inDays === 1 ? 'Tomorrow' : 'In ' + x.inDays + ' days'));
        })),
        h('button', { class: 'btn ghost small', type: 'button', onclick: function (e) {
          var open = e.target.getAttribute('data-open') !== '1';
          e.target.setAttribute('data-open', open ? '1' : '0');
          e.target.textContent = open ? 'Show fewer' : 'Show all ' + hol.all.length;
          [].forEach.call(holiday.querySelectorAll('.holiday.more'), function (el) { el.hidden = !open; });
        } }, 'Show all ' + hol.all.length),
        h('p', { class: 'muted small' }, 'To see one on the site, add ?dnamo_holiday=christmas (or another name) to any page address.'));

      var feed = h('section', { class: 'card' }, h('h2', {}, r.staff ? 'Recent activity' : 'Your recent changes'),
        r.activity.length ? h('div', { class: 'feed' }, r.activity.map(function (e) {
          return h('div', { class: 'feed-row' }, h('span', { class: 'avatar' }, initials(e.actorName || e.actorEmail)),
            h('div', { class: 'feed-body' }, h('span', {}, h('strong', {}, e.actorName || e.actorEmail || 'Someone'), ' ' + (e.summary || e.action)),
              h('span', { class: 'muted small' }, (e.actorRole ? roleName(e.actorRole) + ' \u00b7 ' : '') + ago(e.at))));
        })) : h('p', { class: 'muted' }, 'Nothing yet. Changes made in the admin appear here.'),
        jump('Open the audit log', 'audit'));
      add(body, [tiles, h('div', { class: 'home-grid' }, attention, quick), h('div', { class: 'home-grid even' }, feed, holiday)]);
      /* Buttons in the page header */
      if (!head.querySelector('.stack')) add(head, h('div', { class: 'stack', style: 'margin-top:0' },
        h('button', { class: 'btn ghost', type: 'button', onclick: function () { holiday.scrollIntoView({ behavior: 'smooth', block: 'center' }); } }, 'See holiday schedule'),
        h('button', { class: 'btn', type: 'button', onclick: function () { go('popups'); } }, 'New pop-up')));
    }).catch(function (err) { body.textContent = ''; add(body, h('p', { class: 'msg' }, err.message)); });
  }

  /* A button to another screen, only when this role may open it */
  function jump(label, id) {
    var sec = SECTIONS.filter(function (x) { return x.id === id; })[0];
    if (!sec || !allowed(sec)) return null;
    return h('button', { class: 'btn ghost small', type: 'button', onclick: function () { go(id); } }, label);
  }

  /* ---------- Site settings: name and logo ---------- */

  function identity() {
    var v = data.content.identity;
    var a = input('First part (shown in red)', v.nameA, { maxlength: 40 });
    var b = input('Second part', v.nameB, { maxlength: 60 });
    var preview = h('div', { class: 'wordmark', 'aria-label': 'Preview' });
    var draw = function () {
      preview.textContent = '';
      add(preview, [h('b', {}, a.input.value), ' ' + b.input.value]);
    };
    a.input.addEventListener('input', draw);
    b.input.addEventListener('input', draw);
    draw();
    var logo = data.slots.filter(function (s) { return s.id === 'logo'; })[0];
    paint(
      h('h1', {}, 'Site settings'),
      h('p', { class: 'lead' }, 'The name in the top bar and browser tab, and the logo.'),
      h('section', { class: 'card' },
        h('h2', {}, 'Site name'),
        h('div', { class: 'two' }, a, b),
        h('p', { class: 'muted small' }, 'Preview'), preview,
        actions('identity', function () { return { nameA: a.input.value, nameB: b.input.value }; }, identity)),
      h('section', { class: 'card' },
        h('h2', {}, 'Logo'),
        h('p', { class: 'muted' }, 'Used as the browser tab icon, the phone home-screen icon and the loading screen on phones. A square image works best.'),
        h('div', { class: 'photos' }, photoCard(logo, identity))));
  }

  /* ---------- Header & footer ---------- */

  /* An editable list of links. opts.nested adds a dropdown list under each link. */
  function linkList(items, opts) {
    var rows = [];
    var box = h('div', { class: 'links' });
    function row(item) {
      var label = h('input', { type: 'text', value: item.label || '', placeholder: 'Label', 'aria-label': 'Label', maxlength: 60 });
      var href = h('input', { type: 'text', value: item.href || '', placeholder: 'Link, e.g. board.html', 'aria-label': 'Link', list: 'pages' });
      var kids = opts.nested ? linkList(item.children || [], { addLabel: 'Add dropdown link', max: 10 }) : null;
      var r = { read: function () {
        var out = { label: label.value, href: href.value };
        if (kids) out.children = kids.read();
        return out;
      } };
      var move = function (d) {
        var i = rows.indexOf(r), j = i + d;
        if (j < 0 || j >= rows.length) return;
        rows.splice(i, 1); rows.splice(j, 0, r);
        if (d < 0) box.insertBefore(r.el, rows[j + 1].el); else box.insertBefore(rows[i].el, r.el);
      };
      r.el = h('div', { class: 'link' + (opts.nested ? ' top-link' : '') },
        h('div', { class: 'link-row' }, label, href,
          h('button', { class: 'icon', type: 'button', title: 'Move up', 'aria-label': 'Move up', onclick: function () { move(-1); } }, '↑'),
          h('button', { class: 'icon', type: 'button', title: 'Move down', 'aria-label': 'Move down', onclick: function () { move(1); } }, '↓'),
          h('button', { class: 'icon del', type: 'button', title: 'Remove', 'aria-label': 'Remove', onclick: function () {
            rows.splice(rows.indexOf(r), 1); r.el.remove();
          } }, '×')),
        kids ? h('div', { class: 'kids' }, h('p', { class: 'muted small' }, 'Dropdown links (optional)'), kids.el) : null);
      rows.push(r);
      box.appendChild(r.el);
    }
    items.forEach(row);
    var el = h('div', {}, box, h('button', { class: 'btn ghost small', type: 'button', onclick: function () {
      if (rows.length >= opts.max) return;
      row({ label: '', href: '', children: [] });
      rows[rows.length - 1].el.querySelector('input').focus();
    } }, opts.addLabel));
    return { el: el, read: function () { return rows.map(function (r) { return r.read(); }); } };
  }

  function chrome() {
    var hd = data.content.header, ft = data.content.footer;
    var menu = linkList(hd.items, { nested: true, addLabel: 'Add menu link', max: 8 });
    var btnLabel = input('Button label', hd.button.label, { maxlength: 30 }, 'Leave empty to hide the button.');
    var btnHref = input('Button link', hd.button.href, { list: 'pages' });
    var links = linkList(ft.links, { addLabel: 'Add footer link', max: 10 });
    var legal = h('textarea', { rows: 3, maxlength: 400 });
    legal.value = ft.legal;
    var copy = input('Copyright line', ft.copyright, { maxlength: 120 });
    var li = input('LinkedIn address', ft.linkedin, { placeholder: 'https://' }, 'Leave empty to hide the icon.');
    var ig = input('Instagram address', ft.instagram, { placeholder: 'https://' }, 'Leave empty to hide the icon.');
    paint(
      h('h1', {}, 'Header & footer'),
      h('p', { class: 'lead' }, 'The menu at the top of every page and the links at the bottom.'),
      h('section', { class: 'card' },
        h('h2', {}, 'Top menu'),
        h('p', { class: 'muted' }, 'A link can be a page on this site (pick from the suggestions) or a full address starting with https://.'),
        menu.el,
        h('h3', {}, 'Button'),
        h('div', { class: 'two' }, btnLabel, btnHref),
        actions('header', function () {
          return { items: menu.read(), button: { label: btnLabel.input.value, href: btnHref.input.value } };
        }, chrome)),
      h('section', { class: 'card' },
        h('h2', {}, 'Footer'),
        h('h3', {}, 'Links'),
        links.el,
        h('h3', {}, 'Text'),
        h('label', { class: 'field' }, h('span', {}, 'Legal line'), legal),
        copy,
        h('h3', {}, 'Social icons'),
        h('div', { class: 'two' }, li, ig),
        actions('footer', function () {
          return { links: links.read(), legal: legal.value, copyright: copy.input.value, linkedin: li.input.value, instagram: ig.input.value };
        }, chrome)));
  }

  /* ---------- Page content ---------- */

  function area(label, value, rows, hint) {
    var el = h('textarea', { rows: rows || 3 });
    el.value = value || '';
    var wrap = h('label', { class: 'field' }, h('span', {}, label), el, hint ? h('small', {}, hint) : null);
    wrap.input = el;
    return wrap;
  }
  /* Paragraphs are edited in one box, separated by an empty line */
  function paras(label, arr, rows, hint) {
    var f = area(label, (arr || []).join('\n\n'), rows, hint || 'Leave an empty line between paragraphs. Put **two stars** around words to make them bold.');
    f.read = function () {
      return f.input.value.split(/\n\s*\n/).map(function (x) { return x.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
    };
    return f;
  }
  /* One item per line */
  function lines(label, arr, rows, hint) {
    var f = area(label, (arr || []).join('\n'), rows, hint || 'One per line.');
    f.read = function () { return f.input.value.split('\n').map(function (x) { return x.trim(); }).filter(Boolean); };
    return f;
  }
  var amountsText = function (arr) { return (arr || []).join(', '); };
  var amountsRead = function (str) {
    return String(str).split(/[,;\s]+/).map(function (x) { return x.replace(/[$]/g, ''); }).filter(Boolean).map(Number);
  };

  /* An editable list of items with several fields each.
     spec: { fields: [{ key, label, type: 'text' | 'area' | 'photo' | 'amounts', hint }], addLabel, max, blank, fixed }
     fixed lists cannot be added to, removed from or reordered. */
  function itemList(items, spec) {
    var rows = [];
    var box = h('div', { class: 'items' });
    function row(item) {
      var readers = {};
      var body = h('div', { class: 'item-body' });
      spec.fields.forEach(function (f) {
        var v = item[f.key];
        if (f.type === 'photo') {
          var value = v || '';
          var ft = null;
          var img = h('img', { alt: '', src: value ? (value.charAt(0) === '/' ? value : '/' + value) : '/person.svg' });
          var st = h('span', { class: 'status', role: 'status' });
          var file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: function () {
            var chosen = file.files[0];
            if (!chosen) return;
            st.className = 'status'; st.textContent = 'Uploading...';
            prepare(chosen, f.size || 600).then(function (blob) {
              return api('POST', '/sites/' + site.id + '/media', blob, { 'X-File-Name': encodeURIComponent(chosen.name) });
            }).then(function (m) {
              value = m.url; img.src = m.url; clear.hidden = false; if (ft) ft.refresh();
              st.className = 'status ok'; st.textContent = 'Uploaded. Save to publish.';
            }).catch(function (err) { st.className = 'status bad'; st.textContent = err.message; file.value = ''; });
          } });
          var clear = h('button', { class: 'btn ghost small', type: 'button', hidden: !value, onclick: function () {
            value = ''; img.src = '/person.svg'; clear.hidden = true; st.className = 'status'; st.textContent = 'Removed. Save to publish.'; if (ft) ft.refresh();
          } }, 'Remove photo');
          body.appendChild(h('div', { class: 'item-photo' + (f.wide ? ' wide' : '') }, img,
            h('div', {}, f.label ? h('span', { class: 'muted small' }, f.label) : null,
              h('div', { class: 'stack' }, h('button', { class: 'btn ghost small', type: 'button', onclick: function () { file.click(); } }, value ? 'Change photo' : 'Add photo'), clear), st, file)));
          readers[f.key] = function () { return value; };
          if (f.focus) {
            ft = focusTool({ pos: item[f.key + 'Pos'], ratio: f.focus, url: function () { return value; } });
            body.appendChild(ft.el);
            readers[f.key + 'Pos'] = ft.read;
          }
        } else if (f.type === 'area') {
          var a = area(f.label, v, f.rows || 4, f.hint);
          body.appendChild(a);
          readers[f.key] = function () { return a.input.value; };
        } else if (f.type === 'check') {
          var tick = h('input', { type: 'checkbox', checked: !!v });
          body.appendChild(h('label', { class: 'check' }, tick, f.label));
          readers[f.key] = function () { return tick.checked; };
        } else if (f.type === 'amounts') {
          var am = input(f.label, amountsText(v), { inputmode: 'numeric' }, f.hint || 'Whole dollars, separated by commas.');
          body.appendChild(am);
          readers[f.key] = function () { return amountsRead(am.input.value); };
        } else {
          var t = input(f.label, v, {}, f.hint);
          body.appendChild(t);
          readers[f.key] = function () { return t.input.value; };
        }
      });
      var r = { read: function () {
        var out = {};
        if (item.id) out.id = item.id;
        Object.keys(readers).forEach(function (k) { out[k] = readers[k](); });
        return out;
      } };
      var move = function (d) {
        var i = rows.indexOf(r), j = i + d;
        if (j < 0 || j >= rows.length) return;
        rows.splice(i, 1); rows.splice(j, 0, r);
        if (d < 0) box.insertBefore(r.el, rows[j + 1].el); else box.insertBefore(rows[i].el, r.el);
      };
      r.el = h('div', { class: 'item' }, body, spec.fixed ? null : h('div', { class: 'item-tools' },
        h('button', { class: 'icon', type: 'button', title: 'Move up', 'aria-label': 'Move up', onclick: function () { move(-1); } }, '\u2191'),
        h('button', { class: 'icon', type: 'button', title: 'Move down', 'aria-label': 'Move down', onclick: function () { move(1); } }, '\u2193'),
        h('button', { class: 'icon del', type: 'button', title: 'Remove', 'aria-label': 'Remove', onclick: function () {
          if (!window.confirm('Remove this item?')) return;
          rows.splice(rows.indexOf(r), 1); r.el.remove();
        } }, '\u00d7')));
      rows.push(r);
      box.appendChild(r.el);
    }
    items.forEach(row);
    var el = h('div', {}, box, spec.fixed ? null : h('button', { class: 'btn ghost small', type: 'button', onclick: function () {
      if (rows.length >= spec.max) return;
      row(spec.blank || {});
      var first = rows[rows.length - 1].el.querySelector('input:not([type=file]), textarea');
      if (first) first.focus();
    } }, spec.addLabel));
    return { el: el, read: function () { return rows.map(function (r) { return r.read(); }); } };
  }

  var PAGE_TABS = [
    { id: 'home', label: 'Home' },
    { id: 'board', label: 'Board' },
    { id: 'inits', label: 'Initiatives' },
    { id: 'giving', label: 'Giving options' },
    { id: 'testimonials', label: 'Testimonials' }
  ];
  var pageTab = 'home';

  function pages() {
    if (isClub()) {
      var list = data.pageList || [];
      if (clubPage !== 'home' && !list.some(function (x) { return x.key === clubPage; })) clubPage = 'home';
      var mark = function (key) { return isCustom(key) ? ' \u2022' : ''; };
      var pick = h('select', { 'aria-label': 'Page', onchange: function () { clubPage = pick.value; pages(); } },
        h('option', { value: 'home', selected: clubPage === 'home' }, 'Home' + mark('home')));
      var groups = {};
      list.forEach(function (x) {
        var opt = h('option', { value: x.key, selected: x.key === clubPage }, x.label + mark(x.key));
        if (!x.group) { pick.appendChild(opt); return; }
        if (!groups[x.group]) {
          groups[x.group] = h('optgroup', { label: { about: 'About Us', programs: 'Programs', camps: 'Camps' }[x.group] || x.group });
          pick.appendChild(groups[x.group]);
        }
        groups[x.group].appendChild(opt);
      });
      var current = list.filter(function (x) { return x.key === clubPage; })[0];
      paint(h('h1', {}, 'Page content'),
        h('p', { class: 'lead' }, 'Choose a page of ' + site.name + ', then change what it says. A dot marks a page you have changed.'),
        h('section', { class: 'card pagepick' },
          h('label', { class: 'field' }, h('span', {}, 'Page'), pick),
          siteBase(site) ? h('a', { class: 'btn ghost small', href: siteBase(site) + (current ? current.slug : ''), target: '_blank', rel: 'noopener' }, 'View this page') : null),
        clubPage === 'home' ? pageClub() : pageAny(clubPage));
      return;
    }
    var tabs = h('div', { class: 'tabs', role: 'tablist' }, PAGE_TABS.map(function (t) {
      return h('button', { type: 'button', role: 'tab', 'data-tab': t.id, 'aria-selected': String(t.id === pageTab), onclick: function () {
        pageTab = t.id; pages();
      } }, t.label, isCustom(t.id) ? h('span', { class: 'dot', title: 'Customised' }) : null);
    }));
    var body = ({ home: pageHome, board: pageBoard, inits: pageInits, giving: pageGiving, testimonials: pageTestimonials })[pageTab]();
    paint(h('h1', {}, 'Page content'),
      h('p', { class: 'lead' }, 'The words on each page. A blue dot marks a page you have changed.'),
      tabs, body);
  }

  function pageHome() {
    var v = data.content.home;
    var kicker = input('Small line above the headline', v.kicker);
    var headline = input('Headline', v.headline);
    var intro = area('Text under the headline', v.intro, 2);
    var video = input('Background video link (optional)', v.video, { placeholder: 'https://' },
      'Paste a YouTube or Vimeo link, or a link to an .mp4 file. It plays silently on a loop behind the headline, in place of the photo slideshow. Leave empty to show the photos.');
    var b1l = input('First button label', v.button1.label), b1h = input('First button link', v.button1.href, { list: 'pages' });
    var b2l = input('Second button label', v.button2.label), b2h = input('Second button link', v.button2.href, { list: 'pages' });
    var values = lines('Scrolling words', v.values, 8, 'One per line. They scroll across the page under the photo.');
    var mEye = input('Small label', v.missionEyebrow), mTitle = input('Heading', v.missionTitle);
    var mission = paras('Text', v.mission, 14);
    var iEye = input('Small label', v.initsEyebrow), iTitle = input('Heading', v.initsTitle);
    return [
      h('section', { class: 'card' }, h('h2', {}, 'Top of the page'), kicker, headline, intro,
        h('div', { class: 'two' }, b1l, b1h), h('div', { class: 'two' }, b2l, b2h), video,
        h('p', { class: 'muted small' }, 'The slideshow photos and the photo beside the mission text are changed under Photos.')),
      h('section', { class: 'card' }, h('h2', {}, 'Scrolling words'), values),
      h('section', { class: 'card' }, h('h2', {}, 'Mission'), h('div', { class: 'two' }, mEye, mTitle), mission),
      h('section', { class: 'card' }, h('h2', {}, 'Initiatives heading'), h('div', { class: 'two' }, iEye, iTitle),
        h('p', { class: 'muted small' }, 'The three initiative cards are edited under Initiatives.'),
        actions('home', function () {
          return { kicker: kicker.input.value, headline: headline.input.value, intro: intro.input.value, video: video.input.value,
            button1: { label: b1l.input.value, href: b1h.input.value }, button2: { label: b2l.input.value, href: b2h.input.value },
            values: values.read(), missionEyebrow: mEye.input.value, missionTitle: mTitle.input.value, mission: mission.read(),
            initsEyebrow: iEye.input.value, initsTitle: iTitle.input.value };
        }, pages))
    ];
  }

  /* ---------- Coaches (Dnamo Football Club) ---------- */

  /* The profiles on the Who We Are page, as a compact list: each coach can be edited,
     moved up or down, or removed, and new ones added. Saved as part of that page. */
  function coaches() {
    var page = data.content.about;
    var list = page.people.map(function (m) { return Object.assign({ license: '' }, m); });
    var open = null;          // the coach whose details are showing
    var dirty = false;
    var box = h('div', { class: 'crew' });
    var status = statusLine();
    var order = h('select', {},
      h('option', { value: 'title', selected: page.peopleOrder !== 'manual' }, 'By title, then name (directors first)'),
      h('option', { value: 'manual', selected: page.peopleOrder === 'manual' }, 'In the order of this list'));
    var changed = function () { dirty = true; status.className = 'status'; status.textContent = 'Not saved yet.'; };
    order.addEventListener('change', function () { changed(); draw(); });

    function editor(m, summary) {
      var img = h('img', { alt: '', src: m.photo || '/person.svg' });
      var st = statusLine();
      var clear = h('button', { class: 'btn ghost small', type: 'button', hidden: !m.photo, onclick: function () {
        m.photo = ''; img.src = '/person.svg'; clear.hidden = true; changed(); summary();
      } }, 'Remove photo');
      var file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: function () {
        var chosen = file.files[0];
        if (!chosen) return;
        st.className = 'status'; st.textContent = 'Uploading...';
        prepare(chosen, 900).then(function (blob) {
          return api('POST', '/sites/' + site.id + '/media', blob, { 'X-File-Name': encodeURIComponent(chosen.name) });
        }).then(function (up) {
          m.photo = up.url; img.src = up.url; clear.hidden = false;
          st.className = 'status ok'; st.textContent = 'Uploaded. Save to publish.';
          changed(); summary();
        }).catch(function (err) { st.className = 'status bad'; st.textContent = err.message; }).then(function () { file.value = ''; });
      } });
      var name = input('Name', m.name, { maxlength: 80 });
      var role = input('Title', m.role, { maxlength: 80 }, 'For example: Coach, or Director of Goalkeepers.');
      var license = input('License (optional)', m.license, { maxlength: 80 }, 'For example: USSF C License.');
      var bio = area('Profile', m.bio, 6, 'Shown when a visitor selects this coach. Leave an empty line between paragraphs.');
      [[name, 'name'], [role, 'role'], [license, 'license'], [bio, 'bio']].forEach(function (pair) {
        pair[0].input.addEventListener('input', function () { m[pair[1]] = pair[0].input.value; changed(); summary(); });
      });
      return h('div', { class: 'crew-edit' },
        h('div', { class: 'item-photo wide tall' }, img,
          h('div', {}, h('span', { class: 'muted small' }, 'Photo. An upright photo works best.'),
            h('div', { class: 'stack' }, h('button', { class: 'btn ghost small', type: 'button', onclick: function () { file.click(); } }, 'Choose photo'), clear), st, file)),
        h('div', { class: 'two' }, name, role), license, bio);
    }

    function draw() {
      box.textContent = '';
      var manual = order.value === 'manual';
      list.forEach(function (m, i) {
        var thumb = h('img', { alt: '', src: m.photo || '/person.svg' });
        var who = h('strong', {}), what = h('span', { class: 'muted small' });
        var summary = function () {
          thumb.src = m.photo || '/person.svg';
          who.textContent = m.name || 'New coach';
          what.textContent = [m.role, m.license].filter(Boolean).join(' \u00b7 ') || 'No title yet';
        };
        summary();
        var move = function (d) {
          var j = i + d;
          if (j < 0 || j >= list.length) return;
          list.splice(i, 1); list.splice(j, 0, m);
          changed(); draw();
        };
        var row = h('div', { class: 'crew-row' + (open === m ? ' open' : '') },
          h('div', { class: 'crew-top' }, thumb,
            h('div', { class: 'crew-id' }, who, what),
            h('div', { class: 'crew-tools' },
              manual ? h('button', { class: 'icon', type: 'button', title: 'Move up', 'aria-label': 'Move ' + m.name + ' up', disabled: i === 0, onclick: function () { move(-1); } }, '\u2191') : null,
              manual ? h('button', { class: 'icon', type: 'button', title: 'Move down', 'aria-label': 'Move ' + m.name + ' down', disabled: i === list.length - 1, onclick: function () { move(1); } }, '\u2193') : null,
              h('button', { class: 'btn ghost small', type: 'button', onclick: function () { open = open === m ? null : m; draw(); } }, open === m ? 'Close' : 'Edit'),
              h('button', { class: 'btn ghost small', type: 'button', onclick: function () {
                if (!window.confirm('Remove ' + (m.name || 'this coach') + ' from the page?')) return;
                list.splice(i, 1); if (open === m) open = null;
                changed(); draw();
              } }, 'Remove'))),
          open === m ? editor(m, summary) : null);
        box.appendChild(row);
      });
      if (!list.length) box.appendChild(h('p', { class: 'muted' }, 'No coaches yet.'));
      count.textContent = list.length + (list.length === 1 ? ' coach' : ' coaches');
    }

    var count = h('span', { class: 'muted small' });
    var addBtn = h('button', { class: 'btn ghost', type: 'button', onclick: function () {
      if (list.length >= 40) { status.className = 'status bad'; status.textContent = 'There is room for 40 coaches.'; return; }
      var m = { name: '', role: 'Coach', license: '', photo: '', bio: '' };
      list.push(m); open = m;
      changed(); draw();
      var first = box.querySelector('.crew-row.open input[type=text]');
      if (first) first.focus();
    } }, 'Add a coach');
    var saveBtn = h('button', { class: 'btn', type: 'button', onclick: function () {
      var missing = list.filter(function (m) { return !String(m.name).trim(); })[0];
      if (missing) { open = missing; draw(); status.className = 'status bad'; status.textContent = 'Every coach needs a name.'; return; }
      save('about', Object.assign({}, data.content.about, { people: list, peopleOrder: order.value }), status, saveBtn).then(function () { dirty = false; }, function () {});
    } }, 'Save changes');

    draw();
    paint(
      h('h1', {}, 'Coaches'),
      h('p', { class: 'lead' }, 'The coach profiles on the Who We Are page of ' + site.name + '. Edit a profile, change its photo, remove it, or add a new one.'),
      h('section', { class: 'card' },
        h('label', { class: 'field' }, h('span', {}, 'Order on the page'), order,
          h('small', {}, 'Choose "In the order of this list" to arrange the coaches yourself with the arrows.')),
        h('div', { class: 'pop-head' }, h('h2', {}, 'Profiles'), count),
        box,
        h('div', { class: 'actions' }, saveBtn, addBtn, status,
          siteBase(site) ? h('a', { class: 'btn ghost small', href: siteBase(site) + 'about#team', target: '_blank', rel: 'noopener' }, 'View on the site') : null)));
  }

  var clubPage = 'home';

  /* Lists typed one per line, with the parts of a line separated by " | " */
  function pipes(label, items, keys, rows, hint) {
    var f = area(label, (items || []).map(function (it) {
      return keys.map(function (k) { return it[k] || ''; }).join(' | ').replace(/( \| )+$/, '');
    }).join('\n'), rows, hint);
    f.read = function () { return pipesRead(f.input.value, keys); };
    return f;
  }
  function pipesRead(str, keys) {
    return String(str || '').split('\n').map(function (line) { return line.trim(); }).filter(Boolean).map(function (line) {
      var parts = line.split('|').map(function (x) { return x.trim(); });
      var out = {};
      keys.forEach(function (k, i) { out[k] = parts[i] || ''; });
      return out;
    });
  }
  var pipesText = function (items, keys) {
    return (items || []).map(function (it) { return keys.map(function (k) { return it[k] || ''; }).join(' | ').replace(/( \| )+$/, ''); }).join('\n');
  };
  var linesRead = function (str) { return String(str || '').split('\n').map(function (x) { return x.trim(); }).filter(Boolean); };
  var parasRead = function (str) { return String(str || '').split(/\n\s*\n/).map(function (x) { return x.replace(/\s+/g, ' ').trim(); }).filter(Boolean); };

  /* Choose which part of a photo stays in view when it is cropped to fit (so heads are not cut off).
     Click or drag on the photo to the spot that matters; the strip under it shows the crop visitors see.
     o: { pos: 'x% y%', ratio: width / height of the frame, or a function giving it, url: function returning the photo } */
  function focusTool(o) {
    var x = 50, y = 50;
    var m = /^(\d+)% (\d+)%$/.exec(o.pos || '');
    if (m) { x = Number(m[1]); y = Number(m[2]); }
    var img = h('img', { alt: '', draggable: 'false' });
    var dot = h('span', { class: 'focus-dot', 'aria-hidden': 'true' });
    var stage = h('div', { class: 'focus-stage', title: 'Click or drag to the part that must stay in view' }, img, dot);
    var cropImg = h('img', { alt: '' });
    var crop = h('div', { class: 'focus-crop' }, cropImg);
    var ratioOf = function () { return typeof o.ratio === 'function' ? o.ratio() : o.ratio; };
    function paintIt() {
      dot.style.left = x + '%'; dot.style.top = y + '%';
      cropImg.style.objectPosition = x + '% ' + y + '%';
      crop.style.aspectRatio = String(ratioOf());
      crop.style.maxWidth = ratioOf() < 1 ? '170px' : '100%';
    }
    var dragging = false;
    function set(e) {
      var r = img.getBoundingClientRect();
      if (!r.width || !r.height) return;
      x = Math.max(0, Math.min(100, Math.round(((e.clientX - r.left) / r.width) * 100)));
      y = Math.max(0, Math.min(100, Math.round(((e.clientY - r.top) / r.height) * 100)));
      paintIt();
    }
    stage.addEventListener('pointerdown', function (e) { dragging = true; try { stage.setPointerCapture(e.pointerId); } catch (err) { /* fine */ } set(e); e.preventDefault(); });
    stage.addEventListener('pointermove', function (e) { if (dragging) set(e); });
    stage.addEventListener('pointerup', function () { dragging = false; });
    stage.addEventListener('pointercancel', function () { dragging = false; });
    var reset = h('button', { class: 'btn ghost small', type: 'button', onclick: function () { x = 50; y = 50; paintIt(); } }, 'Center');
    var el = h('details', { class: 'focus' },
      h('summary', {}, 'Adjust how this photo is cropped'),
      h('p', { class: 'muted small' }, 'Click or drag on the photo to the part that must stay in view, such as the faces. The strip below shows what visitors will see.'),
      stage, h('span', { class: 'muted small' }, 'What visitors see'), crop, h('div', { class: 'stack' }, reset));
    var tool = {
      el: el,
      refresh: function () {
        var u = o.url();
        el.hidden = !u;
        if (u) { var src = u.charAt(0) === '/' ? u : '/' + u; img.src = src; cropImg.src = src; }
        paintIt();
      },
      read: function () { return x === 50 && y === 50 ? '' : x + '% ' + y + '%'; }
    };
    tool.refresh();
    return tool;
  }

  /* A row of photos that can be added to and removed from. max 1 makes it a single photo. */
  function photoList(urls, max, size) {
    var list = (urls || []).slice();
    var listeners = [];
    var box = h('div', { class: 'photos mini' });
    var status = h('span', { class: 'status', role: 'status' });
    var file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: function () {
      var chosen = file.files[0];
      if (!chosen) return;
      status.className = 'status'; status.textContent = 'Uploading...';
      prepare(chosen, size || 1600).then(function (blob) {
        return api('POST', '/sites/' + site.id + '/media', blob, { 'X-File-Name': encodeURIComponent(chosen.name) });
      }).then(function (m) {
        if (max === 1) list = [m.url]; else list.push(m.url);
        status.className = 'status ok'; status.textContent = 'Uploaded. Save to publish.';
        draw();
      }).catch(function (err) { status.className = 'status bad'; status.textContent = err.message; }).then(function () { file.value = ''; });
    } });
    function draw() {
      box.textContent = '';
      list.forEach(function (url, i) {
        box.appendChild(h('div', { class: 'photo' },
          h('div', { class: 'thumb' }, h('img', { src: url, alt: '', loading: 'lazy' })),
          h('div', { class: 'photo-body' }, h('button', { class: 'btn ghost small', type: 'button', onclick: function () { list.splice(i, 1); draw(); } }, 'Remove'))));
      });
      if (list.length < max || max === 1) {
        box.appendChild(h('div', { class: 'photo add' },
          h('button', { class: 'add-photo', type: 'button', onclick: function () { file.click(); } },
            h('span', { class: 'plus', 'aria-hidden': 'true' }, '+'), max === 1 && list.length ? 'Replace photo' : 'Add a photo')));
      }
      listeners.forEach(function (fn) { fn(); });
    }
    draw();
    return { el: h('div', {}, box, status, file), read: function () { return list.slice(); }, on: function (fn) { listeners.push(fn); } };
  }

  /* Any inner page of the Dnamo Football Club site: title, introduction, sections, team and gallery */
  function pageAny(key) {
    var v = data.content[key];
    var BTN = 'One per line: the label, then " | ", then the link. For example: Register now | https://...  (up to 3)';
    var eyebrow = input('Small label above the title', v.eyebrow, {}, 'On program, camp and About pages the group name is shown here in its place.');
    var title = input('Title', v.title), lead = input('Line under the title', v.lead);
    var body = paras('Introduction', v.body, 7);
    var facts = pipes('Quick facts', v.facts, ['label', 'value'], 4, 'Up to 4, one per line: the label, then " | ", then the figure. For example: Ages | U9 - U18');
    var btns = pipes('Buttons', v.buttons, ['label', 'href'], 3, BTN);
    var photo = photoList(v.photo ? [v.photo] : [], 1, 2000);
    var side = photoList(v.sidePhoto ? [v.sidePhoto] : [], 1, 1600);
    var BANNER_RATIO = { '': 3, compact: 5.8, tall: 2.2, xl: 1.7 };
    var bannerH = h('select', {}, [['', 'Standard'], ['compact', 'Compact (slim strip)'], ['tall', 'Tall'], ['xl', 'Extra tall']].map(function (o) {
      return h('option', { value: o[0], selected: (v.bannerHeight || '') === o[0] }, o[1]);
    }));
    var photoFocus = focusTool({ pos: v.photoPos, ratio: function () { return BANNER_RATIO[bannerH.value] || 3; }, url: function () { return photo.read()[0] || ''; } });
    var bannerVideo = input('Banner video link (optional)', v.bannerVideo || '', { placeholder: 'https://' },
      'Paste a YouTube or Vimeo link, or a link to an .mp4 file. It plays silently on a loop behind the title, in place of the photo. The photo above is still used while the video loads, and for visitors who prefer less motion. Leave empty to show just the photo.');
    var sideFocus = focusTool({ pos: v.sidePhotoPos, ratio: 1.4, url: function () { return side.read()[0] || ''; } });
    photo.on(photoFocus.refresh); side.on(sideFocus.refresh);
    bannerH.addEventListener('change', function () { photoFocus.refresh(); });
    var sections = itemList(v.sections.map(function (x) {
      return { title: x.title, text: x.text.join('\n\n'), points: x.points.join('\n'), rows: pipesText(x.rows, ['label', 'value', 'note']), buttons: pipesText(x.buttons, ['label', 'href']), photo: x.photo || '', photoPos: x.photoPos || '', highlight: !!x.highlight };
    }), { addLabel: 'Add a section', max: 12, blank: { title: '', text: '', points: '', rows: '', buttons: '', photo: '', photoPos: '', highlight: false }, fields: [
      { key: 'title', label: 'Heading' },
      { key: 'text', label: 'Text', type: 'area', rows: 4, hint: 'Leave an empty line between paragraphs. Put **two stars** around words to make them bold.' },
      { key: 'points', label: 'Bullet points', type: 'area', rows: 4, hint: 'One per line.' },
      { key: 'rows', label: 'Table', type: 'area', rows: 4, hint: 'One row per line: the name, then " | ", the figure, then " | ", the small print. For example: Training | $561 per season | 1 training per week' },
      { key: 'buttons', label: 'Buttons', type: 'area', rows: 2, hint: BTN },
      { key: 'photo', type: 'photo', size: 1600, wide: true, focus: 1.4, label: 'Photo beside this section (optional)' },
      { key: 'highlight', type: 'check', label: 'Show as a call to action (large and centred, on a dark band)' }
    ] });
    var pTitle = input('Heading', v.peopleTitle), pIntro = area('Introduction', v.peopleIntro, 3);
    var people = itemList(v.people, { addLabel: 'Add a profile', max: 40, blank: { name: '', role: 'Coach', license: '', photo: '', bio: '' }, fields: [
      { key: 'photo', type: 'photo', focus: 0.8 },
      { key: 'name', label: 'Name' },
      { key: 'role', label: 'Title', hint: 'For example: Coach, or Director of Goalkeepers.' },
      { key: 'license', label: 'License (optional)', hint: 'For example: USSF C License.' },
      { key: 'bio', label: 'Profile', type: 'area', rows: 5, hint: 'Shown when a visitor selects this person.' }
    ] });
    var pOrder = h('select', {},
      h('option', { value: 'title', selected: v.peopleOrder !== 'manual' }, 'By title, then name (directors first)'),
      h('option', { value: 'manual', selected: v.peopleOrder === 'manual' }, 'In the order of the list below'));
    var gTitle = input('Heading', v.galleryTitle), gIntro = input('Introduction', v.galleryIntro);
    var gallery = photoList(v.gallery, 30, 1600);

    /* The gallery can show the latest Instagram posts in place of uploaded photos */
    var gSource = h('select', {},
      h('option', { value: 'photos', selected: v.gallerySource !== 'instagram' }, 'Photos I upload here'),
      h('option', { value: 'instagram', selected: v.gallerySource === 'instagram' }, 'Latest posts from Instagram'));
    var gCount = input('How many posts to show', String(v.galleryCount || 12), { type: 'number', min: 3, max: 24, step: 1 });
    var gFeed = input('Behold feed address (only if you connect through Behold)', v.galleryFeed, { placeholder: 'https://feeds.behold.so/...' },
      'Leave empty when the Instagram account is connected directly.');
    var gStatus = h('span', { class: 'status', role: 'status' });
    var gSample = h('div', { class: 'photos mini' });
    var gCheck = h('button', { class: 'btn ghost small', type: 'button', onclick: function () {
      gStatus.className = 'status'; gStatus.textContent = 'Asking Instagram...';
      gSample.textContent = '';
      api('POST', '/sites/' + site.id + '/instagram', { feed: gFeed.input.value.trim() }).then(function (r) {
        if (!r.connected) { gStatus.className = 'status bad'; gStatus.textContent = 'No Instagram account is connected yet. Until one is, the uploaded photos are shown.'; return; }
        if (r.error) { gStatus.className = 'status bad'; gStatus.textContent = 'Instagram could not be reached: ' + r.error; return; }
        gStatus.className = 'status ok'; gStatus.textContent = 'Connected. ' + r.count + ' posts found.';
        r.sample.forEach(function (m) {
          gSample.appendChild(h('div', { class: 'photo' }, h('div', { class: 'thumb' }, h('img', { src: m.img, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }))));
        });
      }).catch(function (err) { gStatus.className = 'status bad'; gStatus.textContent = err.message; });
    } }, 'Check the Instagram connection');
    var gInsta = h('div', {}, h('div', { class: 'two' }, gCount, gFeed),
      h('div', { class: 'stack' }, gCheck), gStatus, gSample,
      h('p', { class: 'muted small' }, 'New posts appear on the page within half an hour. If Instagram cannot be reached, the photos below are shown.'));
    var syncSource = function () { gInsta.hidden = gSource.value !== 'instagram'; };
    gSource.addEventListener('change', syncSource);
    syncSource();
    var read = function () {
      return {
        eyebrow: eyebrow.input.value, title: title.input.value, lead: lead.input.value, photo: photo.read()[0] || '', photoPos: photoFocus.read(), bannerVideo: bannerVideo.input.value, bannerHeight: bannerH.value, sidePhoto: side.read()[0] || '', sidePhotoPos: sideFocus.read(),
        facts: facts.read(), body: body.read(), buttons: btns.read(),
        sections: sections.read().map(function (x) {
          return { title: x.title, text: parasRead(x.text), points: linesRead(x.points), rows: pipesRead(x.rows, ['label', 'value', 'note']), buttons: pipesRead(x.buttons, ['label', 'href']), photo: x.photo || '', photoPos: x.photoPos || '', highlight: !!x.highlight };
        }),
        peopleTitle: pTitle.input.value, peopleIntro: pIntro.input.value, peopleOrder: pOrder.value, people: people.read(),
        galleryTitle: gTitle.input.value, galleryIntro: gIntro.input.value, gallerySource: gSource.value,
        galleryCount: Number(gCount.input.value || 12), galleryFeed: gFeed.input.value.trim(), gallery: gallery.read()
      };
    };
    return [
      h('section', { class: 'card' }, h('h2', {}, 'Banner'),
        h('p', { class: 'muted' }, 'The wide photo across the top of the page, with the title over it. A wide photo works best.'),
        eyebrow, title, lead, h('h3', {}, 'Banner photo'), photo.el,
        h('label', { class: 'field' }, h('span', {}, 'Banner height'), bannerH), photoFocus.el, bannerVideo),
      h('section', { class: 'card' }, h('h2', {}, 'Introduction'), facts, body, btns,
        h('h3', {}, 'Photo beside the introduction'), side.el, sideFocus.el),
      h('section', { class: 'card' }, h('h2', {}, 'Sections'),
        h('p', { class: 'muted' }, 'The blocks down the page, in this order. Leave any part of a section empty to leave it out. Each section can have a photo beside it.'), sections.el),
      h('section', { class: 'card' }, h('h2', {}, 'People'),
        h('p', { class: 'muted' }, 'Profiles shown on this page. The club\'s coaches are easier to manage under Coaches in the menu on the left. Leave the list empty on pages without profiles.'),
        pTitle, pIntro,
        h('label', { class: 'field' }, h('span', {}, 'Order on the page'), pOrder,
          h('small', {}, 'To arrange them yourself, choose "In the order of the list below" and use the arrows beside each profile.')),
        h('h3', {}, 'Profiles'), people.el),
      h('section', { class: 'card' }, h('h2', {}, 'Photo gallery'),
        h('p', { class: 'muted' }, 'Leave empty for no gallery.'), h('div', { class: 'two' }, gTitle, gIntro),
        h('label', { class: 'field' }, h('span', {}, 'Where the photos come from'), gSource), gInsta,
        h('h3', {}, 'Uploaded photos'), gallery.el,
        actions(key, read, pages))
    ];
  }

  /* The Dnamo Football Club home page */
  function pageClub() {
    var v = data.content.home;
    var pair = function (label, b) {
      var l = input(label + ' label', b.label), r = input(label + ' link', b.href, { list: 'pages', placeholder: 'https://' });
      return { el: h('div', { class: 'two' }, l, r), read: function () { return { label: l.input.value, href: r.input.value }; } };
    };
    var kicker = input('Small line above the headline', v.kicker);
    var headline = input('Headline', v.headline);
    var intro = area('Text under the headline', v.intro, 2);
    var b1 = pair('First button', v.button1), b2 = pair('Second button', v.button2);
    var video = input('Background video link (optional)', v.video, { placeholder: 'https://' },
      'Paste a YouTube or Vimeo link, or a link to an .mp4 file. It plays silently on a loop behind the headline, in place of the photo slideshow. Leave empty to show the photos.');
    var videoPhone = input('Phone video link (optional)', v.videoPhone || '', { placeholder: 'https://' },
      'A tall (vertical) video for phones, from Vimeo, YouTube or an .mp4 link. Phones play this one; tablets and computers play the background video above. Leave empty to use the same video everywhere.');
    var posterPhone = photoList(v.posterPhone ? [v.posterPhone] : [], 1, 1600);
    var ticker = lines('Scrolling words', v.ticker, 12, 'One per line. They scroll across the page under the photo.');
    var lEye = input('Small label', v.levelsEyebrow), lTitle = input('Heading', v.levelsTitle);
    var lIntro = paras('Text under the heading', v.levelsIntro, 5);
    var levels = itemList(v.levels, { addLabel: 'Add a level', max: 8, blank: { title: '', age: '', text: '', expect: '', href: 'programs.html' }, fields: [
      { key: 'title', label: 'Name' },
      { key: 'age', label: 'Ages', hint: 'Shown as a small tag on the card, for example Pre-K \u2013 1st grade.' },
      { key: 'text', label: 'Text', type: 'area', rows: 3 },
      { key: 'expect', label: 'What to expect', hint: 'A short line under the text, for example 2–3 trainings a week · regional travel. Leave empty to hide it.' },
      { key: 'href', label: 'Link', hint: 'Where "Explore more" goes.' }
    ] });
    var jTitle = input('Heading', v.joinTitle);
    var jText = area('Text', v.joinText, 3);
    var jBtn = pair('Button', v.joinButton);
    return [
      h('section', { class: 'card' }, h('h2', {}, 'Top of the page'), kicker, headline, intro, b1.el, b2.el, video, videoPhone,
        h('h3', {}, 'Phone video: first picture'),
        h('p', { class: 'muted' }, 'A screenshot of the very first moment of the phone video. Phones show it while the video loads, so it blends in. Change it whenever you change the phone video. Computers and tablets use the first photo of the home page slideshow.'),
        posterPhone.el,
        h('p', { class: 'muted small' }, 'The slideshow photos are changed under Photos. Leave a button label empty to hide that button.')),
      h('section', { class: 'card' }, h('h2', {}, 'Scrolling words'), ticker),
      h('section', { class: 'card' }, h('h2', {}, 'Upcoming event'),
        h('p', { class: 'muted' }, 'The upcoming event card in the corner of the home page is a pop-up. Change it, switch it off or add the next one under Pop-ups.'),
        h('div', { class: 'stack' }, h('button', { class: 'btn ghost small', type: 'button', onclick: function () { go('popups'); } }, 'Open Pop-ups'))),
      h('section', { class: 'card' }, h('h2', {}, 'Club levels'), h('div', { class: 'two' }, lEye, lTitle), lIntro,
        h('h3', {}, 'Levels'), levels.el),
      h('section', { class: 'card' }, h('h2', {}, 'Closing section'),
        h('p', { class: 'muted' }, 'Shown at the bottom of every page of the site.'), jTitle, jText, jBtn.el,
        actions('home', function () {
          return { kicker: kicker.input.value, headline: headline.input.value, intro: intro.input.value, video: video.input.value, videoPhone: videoPhone.input.value, posterPhone: posterPhone.read()[0] || '',
            button1: b1.read(), button2: b2.read(), ticker: ticker.read(),
            levelsEyebrow: lEye.input.value, levelsTitle: lTitle.input.value, levelsIntro: lIntro.read(), levels: levels.read(),
            joinTitle: jTitle.input.value, joinText: jText.input.value, joinButton: jBtn.read() };
        }, pages))
    ];
  }

  function pageBoard() {
    var v = data.content.board;
    var intro = area('Introduction', v.intro, 4);
    var members = itemList(v.members, { addLabel: 'Add board member', max: 24, blank: { name: '', role: 'Director', photo: '', bio: '' }, fields: [
      { key: 'photo', type: 'photo' },
      { key: 'name', label: 'Name' },
      { key: 'role', label: 'Role' },
      { key: 'bio', label: 'Profile', type: 'area', rows: 6, hint: 'Shown when a visitor selects this person.' }
    ] });
    var cta = input('Closing line (next to the Contact button)', v.cta);
    return [
      h('section', { class: 'card' }, h('h2', {}, 'Introduction'), intro),
      h('section', { class: 'card' }, h('h2', {}, 'Board members'), members.el,
        h('h3', {}, 'Closing line'), cta,
        actions('board', function () { return { intro: intro.input.value, members: members.read(), cta: cta.input.value }; }, pages))
    ];
  }

  function pageInits() {
    var v = data.content.inits;
    var oTitle = input('Heading', v.overviewTitle), oLead = input('Introduction', v.overviewLead);
    var statFields = [{ key: 'amount', label: 'Amount' }, { key: 'label', label: 'Title' }, { key: 'note', label: 'Note' }];
    var one = function (key, name) {
      var x = v[key];
      var f = { title: input('Title', x.title, {}, 'Also used on the home page cards, the tabs and the Donate page.'), lead: input('One-line summary', x.lead), intro: paras('Page text', x.intro, 8) };
      f.card = h('section', { class: 'card' }, h('h2', {}, name), f.title, f.lead, f.intro);
      f.read = function () { return { title: f.title.input.value, lead: f.lead.input.value, intro: f.intro.read() }; };
      return f;
    };
    var schol = one('schol', 'Scholarships page'), coach = one('coach', 'Coach page'), club = one('club', 'Club House page');
    var goals = lines('Bullet points', v.club.goals, 4);
    var raised = input('Amount raised so far ($)', String(v.club.raised), { inputmode: 'numeric' });
    var goal = input('Fundraising goal ($)', String(v.club.goal), { inputmode: 'numeric' }, 'The tracker fills in once the goal is above 0.');
    var match = input('Gift-matching line', v.club.matchText);
    add(club.card, [goals, h('h3', {}, 'Fund tracker'), h('div', { class: 'two' }, raised, goal), match]);
    var contribLead = area('Introduction', v.contribLead, 2);
    var contrib = itemList(v.contrib, { addLabel: 'Add total', max: 8, blank: { amount: '', label: '', note: '' }, fields: statFields });
    add(schol.card, [h('h3', {}, 'What Dnamo has contributed'), contribLead, contrib.el]);
    var kitLead = area('Introduction', v.kitLead, 3);
    var kit = itemList(v.kit, { addLabel: 'Add sponsorship', max: 8, blank: { amount: '', label: '', note: '' }, fields: statFields });
    return [
      h('section', { class: 'card' }, h('h2', {}, 'Overview page'), oTitle, oLead),
      schol.card, coach.card, club.card,
      h('section', { class: 'card' }, h('h2', {}, 'Kit sponsorship'), kitLead, kit.el,
        h('p', { class: 'muted small' }, 'The names in the top menu dropdown are edited under Header & footer.'),
        actions('inits', function () {
          var c = club.read();
          c.goals = goals.read(); c.raised = raised.input.value; c.goal = goal.input.value; c.matchText = match.input.value;
          return { overviewTitle: oTitle.input.value, overviewLead: oLead.input.value, schol: schol.read(), coach: coach.read(), club: c,
            contribLead: contribLead.input.value, contrib: contrib.read(), kitLead: kitLead.input.value, kit: kit.read() };
        }, pages))
    ];
  }

  function pageGiving() {
    var v = data.content.giving;
    var fund = function (x) {
      var f = { amounts: input('Amounts', amountsText(x.amounts), { inputmode: 'numeric' }, 'Whole dollars, separated by commas.'),
        def: input('Amount selected to start with', String(x.def), { inputmode: 'numeric' }) };
      f.el = h('div', { class: 'two' }, f.amounts, f.def);
      f.read = function () { return { amounts: amountsRead(f.amounts.input.value), def: Number(f.def.input.value) }; };
      return f;
    };
    var general = fund(v.general), club = fund(v.club);
    var payUrl = input('Donation form address', v.payUrl, { placeholder: 'https://' }, 'For example your Zeffy donation form.');
    var giftFields = [
      { key: 'title', label: 'Title' },
      { key: 'desc', label: 'Description' },
      { key: 'amounts', label: 'Amounts', type: 'amounts', hint: 'One amount is shown as a fixed price. Several are shown as choices.' },
      { key: 'short', label: 'Short name (button on the Donate page)' },
      { key: 'tag', label: 'Label shown in place of a price when there are several amounts' }
    ];
    var schol = itemList(v.schol, { fixed: true, fields: giftFields });
    var coach = itemList(v.coach, { fixed: true, fields: giftFields });
    return [
      h('section', { class: 'card' }, h('h2', {}, 'Payment page'),
        h('p', { class: 'muted' }, 'Where the "Continue to payment" button on the Donate page takes people. It opens in a new tab.'), payUrl),
      h('section', { class: 'card' }, h('h2', {}, 'Where it is needed most'), general.el),
      h('section', { class: 'card' }, h('h2', {}, 'Club House & Field fund'), club.el),
      h('section', { class: 'card' }, h('h2', {}, 'Scholarship gifts'),
        h('p', { class: 'muted' }, 'Shown on the Scholarships page and on the Donate page.'), schol.el),
      h('section', { class: 'card' }, h('h2', {}, 'Coach gifts'),
        h('p', { class: 'muted' }, 'Shown on the Coach page and on the Donate page. Visitors can also enter another amount.'), coach.el,
        actions('giving', function () { return { payUrl: payUrl.input.value, general: general.read(), club: club.read(), schol: schol.read(), coach: coach.read() }; }, pages))
    ];
  }

  function pageTestimonials() {
    var v = data.content.testimonials;
    var title = input('Heading', v.title), intro = input('Introduction', v.intro);
    var items = itemList(v.items, { addLabel: 'Add testimonial', max: 30, blank: { quote: '', name: '', role: '' }, fields: [
      { key: 'quote', label: 'What they said', type: 'area', rows: 3 },
      { key: 'name', label: 'Name' },
      { key: 'role', label: 'Who they are (player, parent, coach, partner)' }
    ] });
    return [
      h('section', { class: 'card' }, h('h2', {}, 'Heading'), title, intro),
      h('section', { class: 'card' }, h('h2', {}, 'Testimonials'), items.el,
        actions('testimonials', function () { return { title: title.input.value, intro: intro.input.value, items: items.read() }; }, pages))
    ];
  }

  /* ---------- Pop-ups ---------- */

  var pop = null;   // { popups, pages, frequencies } for the site being edited

  function popups() {
    paint(h('h1', {}, 'Pop-ups'), h('p', { class: 'lead' }, 'Loading...'));
    api('GET', '/sites/' + site.id + '/popups').then(function (d) {
      pop = d;
      if (section === 'popups') popupList();
    }).catch(function (err) { paint(h('h1', {}, 'Pop-ups'), h('p', { class: 'msg' }, err.message)); });
  }

  /* ---------- Analytics (owner and admins) ---------- */

  var statsDays = 30;
  var fmt = function (n) { return Number(n || 0).toLocaleString(); };
  var mins = function (s) { s = Math.round(s || 0); return s >= 60 ? Math.floor(s / 60) + 'm ' + two(s % 60) + 's' : s + 's'; };
  var SRC = { direct: 'Direct', google: 'Google', bing: 'Bing', duckduckgo: 'DuckDuckGo', yahoo: 'Yahoo', instagram: 'Instagram', facebook: 'Facebook', youtube: 'YouTube', tiktok: 'TikTok', x: 'X', whatsapp: 'WhatsApp' };
  var srcName = function (s) { return SRC[s] || s; };
  var DEV = { phone: 'Phone', tablet: 'Tablet', desktop: 'Computer' };

  /* A change against the previous period, as words */
  function delta(now, before, higherIsGood) {
    if (!before) return h('span', { class: 'muted small' }, 'No earlier data to compare');
    var p = Math.round((now - before) / before * 100);
    var good = p === 0 ? null : (p > 0) === higherIsGood;
    return h('span', { class: 'delta' + (good === null ? '' : good ? ' up' : ' down') }, (p > 0 ? '+' : '') + p + '% vs the period before');
  }

  /* One row of a horizontal bar list: a label, a bar sized against the largest, and a number */
  function barRows(rows, label, value, total) {
    var max = Math.max.apply(null, rows.map(value).concat([1]));
    return h('div', { class: 'hbars' }, rows.map(function (r) {
      var v = value(r);
      return h('div', { class: 'hbar' },
        h('span', { class: 'hbar-label', title: label(r) }, label(r)),
        h('span', { class: 'hbar-track' }, h('span', { class: 'hbar-fill', style: 'width:' + Math.max(2, Math.round(v / max * 100)) + '%' })),
        h('span', { class: 'hbar-n' }, fmt(v) + (total ? ' · ' + Math.round(v / total * 100) + '%' : '')));
    }));
  }

  function dailyChart(d) {
    /* Fill days with no visits so gaps show as gaps */
    var byDay = {};
    d.daily.forEach(function (x) { byDay[x.day] = x; });
    var days = [];
    for (var i = d.days - 1; i >= 0; i--) {
      var key = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
      days.push(byDay[key] || { day: key, views: 0, visitors: 0 });
    }
    var max = Math.max.apply(null, days.map(function (x) { return x.views; }).concat([1]));
    return h('div', null,
      h('div', { class: 'bars', role: 'img', 'aria-label': 'Page views per day' }, days.map(function (x) {
        return h('span', { class: 'bar', style: 'height:' + Math.max(x.views ? 4 : 1, Math.round(x.views / max * 100)) + '%', title: x.day + ': ' + x.views + ' page views, ' + x.visitors + ' visitors' });
      })),
      h('div', { class: 'bars-axis muted small' }, h('span', {}, days[0].day), h('span', {}, 'Page views per day (days are UTC)'), h('span', {}, days[days.length - 1].day)));
  }

  var NS = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs) {
    var el = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  var clock = function (sec) { sec = Math.round(sec || 0); return Math.floor(sec / 60) + ':' + two(sec % 60); };
  var pageName = function (p) {
    if (p === '/') return 'Home';
    var n = p.replace(/^\//, '').replace(/\.html$/, '').replace(/[-_]/g, ' ');
    return n.charAt(0).toUpperCase() + n.slice(1);
  };

  /* Visitors per day: this period as a red line, the one before as a grey dashed line */
  function lineChart(d) {
    var W = 760, H = 250, L = 44, R = 12, T = 14, B = 30, n = d.days;
    var iso = function (ms) { return new Date(ms).toISOString().slice(0, 10); };
    var cur = [], prev = [], labels = [];
    var byDay = {}, byPrev = {};
    d.daily.forEach(function (x) { byDay[x.day] = x.visitors; });
    d.dailyPrev.forEach(function (x) { byPrev[x.day] = x.visitors; });
    var i;
    for (i = n - 1; i >= 0; i--) { var k = iso(Date.now() - i * 86400000); cur.push(byDay[k] || 0); labels.push(k); }
    for (i = 2 * n - 1; i >= n; i--) prev.push(byPrev[iso(Date.now() - i * 86400000)] || 0);
    var max = Math.max.apply(null, cur.concat(prev).concat([1]));
    var step = Math.pow(10, Math.floor(Math.log(max) / Math.LN10));
    var top = Math.max(4, Math.ceil(max / step) * step);
    if (top / step < 4) top = step * 4;
    var x = function (j) { return L + (W - L - R) * (n === 1 ? 0 : j / (n - 1)); };
    var y = function (v) { return T + (H - T - B) * (1 - v / top); };
    var line = function (arr) { return arr.map(function (v, j) { return (j ? 'L' : 'M') + x(j).toFixed(1) + ' ' + y(v).toFixed(1); }).join(' '); };
    var empty = max === 1 && !cur.some(function (v) { return v; }) && !prev.some(function (v) { return v; });
    var grid = [];
    for (i = 0; i <= 4; i++) {
      var gv = top / 4 * i;
      grid.push(svg('line', { x1: L, x2: W - R, y1: y(gv), y2: y(gv), stroke: '#e5e5ea', 'stroke-width': 1 }));
      grid.push(svg('text', { x: L - 8, y: y(gv) + 4, 'text-anchor': 'end', 'font-size': 11, fill: '#6e6e73' }, fmt(Math.round(gv))));
    }
    var ticks = [0, Math.floor((n - 1) / 2), n - 1].map(function (j, idx) {
      return svg('text', { x: x(j), y: H - 8, 'text-anchor': idx === 0 ? 'start' : idx === 2 ? 'end' : 'middle', 'font-size': 11, fill: '#6e6e73' }, labels[j].slice(5).replace('-', '/'));
    });
    var hits = cur.map(function (v, j) {
      return svg('rect', { x: x(j) - (W - L - R) / n / 2, y: T, width: (W - L - R) / n, height: H - T - B, fill: 'transparent' }, svg('title', {}, labels[j] + ': ' + v + ' visitors (before: ' + prev[j] + ')'));
    });
    var chart = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'linechart', role: 'img', 'aria-label': 'Visitors per day, this period against the one before' },
      grid, ticks,
      empty ? null : svg('path', { d: line(prev), fill: 'none', stroke: '#b0b0b8', 'stroke-width': 2, 'stroke-dasharray': '5 4' }),
      empty ? null : svg('path', { d: line(cur) + ' L' + x(n - 1) + ' ' + y(0) + ' L' + x(0) + ' ' + y(0) + ' Z', fill: 'rgba(207,71,67,.10)', stroke: 'none' }),
      empty ? null : svg('path', { d: line(cur), fill: 'none', stroke: '#cf4743', 'stroke-width': 2.4, 'stroke-linejoin': 'round' }),
      empty ? svg('text', { x: W / 2, y: H / 2, 'text-anchor': 'middle', 'font-size': 14, fill: '#6e6e73' }, 'No visits recorded yet') : null,
      hits);
    return h('div', null, h('div', { class: 'legend' },
      h('span', {}, h('i', { class: 'sw', style: 'background:#cf4743' }), 'This period'),
      h('span', {}, h('i', { class: 'sw dash' }), 'Previous period')), chart);
  }

  var SRC_COLORS = ['#cf4743', '#e89a96', '#3a3a3f', '#8e8e93', '#c7c7cc', '#b0b0b8', '#d2d2d7', '#6e6e73'];
  function donut(rows) {
    var total = rows.reduce(function (s0, r) { return s0 + r.n; }, 0);
    var acc = 0;
    var stops = rows.map(function (r, i) { var p = r.n / total * 100; var o = SRC_COLORS[i % 8] + ' ' + acc.toFixed(2) + '% ' + (acc + p).toFixed(2) + '%'; acc += p; return o; });
    return h('div', { class: 'donut-wrap' },
      h('div', { class: 'donut', style: 'background:' + (total ? 'conic-gradient(' + stops.join(',') + ')' : '#e8e8ed') },
        h('div', { class: 'donut-hole' }, h('strong', {}, fmt(total)), h('span', { class: 'muted small' }, 'Visits'))),
      h('div', { class: 'legend-col' }, total ? rows.map(function (r, i) {
        return h('div', { class: 'legend-row' }, h('i', { class: 'sw', style: 'background:' + SRC_COLORS[i % 8] }), h('span', { class: 'hbar-label' }, srcName(r.src)), h('b', {}, Math.round(r.n / total * 100) + '%'));
      }) : h('p', { class: 'muted small' }, 'Sources appear here once visits are recorded: Google, Instagram, direct and others.')));
  }

  function analytics() {
    paint(h('h1', {}, 'Analytics'), h('p', { class: 'lead' }, 'Loading...'));
    var days = statsDays;
    api('GET', '/analytics?site=' + site.id + '&days=' + days).then(function (d) {
      if (section !== 'analytics') return;
      var t = d.totals, pv = d.previous;
      var tabs = h('div', { class: 'tabs', role: 'tablist' }, [7, 30, 90].map(function (n) {
        return h('button', { type: 'button', role: 'tab', 'aria-selected': String(n === days), onclick: function () { statsDays = n; analytics(); } }, n + ' days');
      }));
      var since = d.storage.since ? new Date(d.storage.since * 1000).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : null;
      var settings = h('section', { class: 'card', hidden: true }, h('h2', {}, 'Tracking settings'),
        h('ul', { class: 'roles-help' },
          h('li', {}, 'Counted by this site itself. No cookies, no IP addresses, nothing sent to anyone else.'),
          h('li', {}, 'A visitor is one person for one day. Someone who returns on another day counts again.'),
          h('li', {}, 'Robots, and browsers that send Do Not Track or Global Privacy Control, are not counted.'),
          h('li', {}, 'City comes from Cloudflare and is never more exact than the city. Data is kept for about 26 months.'),
          h('li', {}, 'To keep your own visits out, add ?dn-notrack=1 to the end of any page address once in each browser (?dn-notrack=0 turns it back on).')),
        h('p', { class: 'muted small' }, d.storage.events ? fmt(d.storage.events) + ' events stored since ' + since + '.' : 'Nothing stored yet. Counting is on and starts with the next visit.'));
      var ctr = function (c) { return c.visitors ? Math.round(c.registerPeople / c.visitors * 1000) / 10 : 0; };
      var tile = function (label, value, note, hot) { return h('section', { class: 'card kpi' + (hot ? ' hot' : '') }, h('p', { class: 'muted small' }, label), h('p', { class: 'kpi-n' }, value), note); };
      var devTotal = d.devices.reduce(function (s0, x) { return s0 + x.n; }, 0);
      var topDev = d.devices[0];
      var seen = d.places.reduce(function (s0, x) { return s0 + x.n; }, 0);
      var placeRows = d.places.map(function (x) { return { name: x.city, n: x.n }; });
      if (t.visitors > seen && seen) placeRows.push({ name: 'Everywhere else', n: t.visitors - seen });
      var shares = function (rows, total) {
        return rows.length ? h('div', { class: 'hbars' }, rows.map(function (r) {
          var p = total ? Math.round(r.n / total * 100) : 0;
          return h('div', { class: 'hbar' }, h('span', { class: 'hbar-label', title: r.name }, r.name), h('span', { class: 'hbar-track' }, h('span', { class: 'hbar-fill', style: 'width:' + Math.max(2, p) + '%' })), h('span', { class: 'hbar-n' }, p + '%'));
        })) : h('p', { class: 'muted small' }, 'Nothing yet.');
      };
      var top = d.funnel[0].n || 1;
      var tips = d.tips.length ? d.tips : [{ tag: 'Data', text: 'Suggestions appear here once there are enough visits (about 30 page views).' }];

      paint(
        h('div', { class: 'page-head' }, h('div', {},
          h('div', { class: 'title-row' }, h('h1', {}, 'Analytics'), h('span', { class: 'chip bad' }, 'Admin and owner only')),
          h('p', { class: 'lead' }, 'How people find, read and act on ' + site.name + '. No cookies, and no IP addresses are stored.')),
          h('div', { class: 'stack', style: 'margin-top:0' }, tabs,
            h('a', { class: 'btn ghost small', href: 'api/analytics/export?site=' + site.id + '&days=' + days, download: 'dnamo-analytics.csv' }, 'Export CSV'),
            h('button', { class: 'btn ghost small', type: 'button', onclick: function () { settings.hidden = !settings.hidden; } }, 'Tracking settings'))),
        settings,
        h('div', { class: 'cards kpis' },
          tile('Visitors', fmt(t.visitors), delta(t.visitors, pv.visitors, true)),
          tile('Page views', fmt(t.views), delta(t.views, pv.views, true)),
          tile('Time on a page', t.readSeconds ? clock(t.readSeconds) : '\u2013', h('span', { class: 'muted small' }, 'Average while the page was open')),
          tile('Register clicks', fmt(t.registerClicks), delta(t.registerClicks, pv.registerClicks, true), true),
          tile('Click-through rate', ctr(t) + '%', h('span', { class: 'muted small' }, 'Visitors who click Register'))),
        h('div', { class: 'grid2' },
          h('section', { class: 'card' }, h('h2', {}, 'Visitors per day'), lineChart(d)),
          h('section', { class: 'card' }, h('h2', {}, 'Where visitors come from'), donut(d.sources))),
        h('div', { class: 'grid2' },
          h('section', { class: 'card' }, h('h2', {}, 'Top pages'),
            h('div', { class: 'table', role: 'table' },
              h('div', { class: 'row head p4', role: 'row' }, h('span', {}, 'Page'), h('span', {}, 'Views'), h('span', {}, 'Avg. time'), h('span', {}, 'Left here')),
              d.pages.length ? d.pages.map(function (p) {
                return h('div', { class: 'row p4', role: 'row' }, h('span', { class: 'cut', title: p.path }, pageName(p.path)), h('span', {}, fmt(p.views)),
                  h('span', {}, p.secs == null ? '\u2013' : clock(p.secs)), h('span', {}, p.exitRate + '%'));
              }) : h('p', { class: 'muted small empty-row' }, 'No pages viewed yet. The most visited pages appear here.')),
            h('p', { class: 'muted small' }, 'Avg. time is how long a page was open. Left here is the share of visits that ended on that page.')),
          h('div', { class: 'col' },
            h('section', { class: 'card' }, h('h2', {}, 'Where they are'), shares(placeRows, t.visitors)),
            h('section', { class: 'card' }, h('h2', {}, 'Devices'),
              topDev ? h('p', { class: 'muted small' }, 'Most visitors are on a ' + (topDev.device === 'desktop' ? 'computer' : topDev.device) + (topDev.device === 'phone' ? ', so the mobile layout matters most.' : '.')) : null,
              shares(d.devices.map(function (x) { return { name: DEV[x.device] || x.device, n: x.n }; }), devTotal)))),
        h('div', { class: 'grid2 even' },
          h('section', { class: 'card' }, h('h2', {}, 'From first visit to Register'),
            h('p', { class: 'muted small' }, 'Share of visitors who reach each step. Register is a click on a Register, Sign up or Tryouts link.'),
            h('div', { class: 'funnel' }, d.funnel.map(function (f) {
              return h('div', { class: 'funnel-row' }, h('span', {}, f.step),
                h('span', { class: 'hbar-track' }, h('span', { class: 'hbar-fill', style: 'width:' + (f.n ? Math.max(2, Math.round(f.n / top * 100)) : 0) + '%' })),
                h('b', {}, fmt(f.n)));
            }))),
          h('section', { class: 'card' }, h('h2', {}, 'Pop-up performance'),
            h('div', { class: 'table', role: 'table' },
              h('div', { class: 'row head p4', role: 'row' }, h('span', {}, 'Pop-up'), h('span', {}, 'Shown'), h('span', {}, 'Clicks'), h('span', {}, 'Click rate')),
              d.popups.length ? d.popups.map(function (p) {
                return h('div', { class: 'row p4', role: 'row' }, h('span', { class: 'cut', title: p.name }, p.name || 'Untitled'), h('span', {}, fmt(p.shown)), h('span', {}, fmt(p.clicks)),
                  h('span', {}, p.shown ? (Math.round(p.clicks / p.shown * 1000) / 10) + '%' : '\u2013'));
              }) : h('p', { class: 'muted small empty-row' }, 'No pop-up has been shown yet. Each live pop-up appears here with how often it was shown and its button clicked.')))),
        h('section', { class: 'card' }, h('h2', {}, 'Suggestions to improve'),
          h('div', { class: 'tips' }, tips.map(function (x) { return h('div', { class: 'tip' }, h('span', { class: 'chip' + (x.tag === 'Conversion' ? ' bad' : '') }, x.tag), h('p', {}, x.text)); }))),
        h('section', { class: 'card' }, h('h2', {}, 'Links people clicked'),
          d.clicks.filter(function (c) { return c.label.indexOf('popup') !== 0; }).length ? h('div', { class: 'table', role: 'table' },
            h('div', { class: 'row head clicks', role: 'row' }, h('span', {}, 'Link'), h('span', {}, 'Kind'), h('span', {}, 'Clicks')),
            d.clicks.filter(function (c) { return c.label.indexOf('popup') !== 0; }).map(function (c) {
              return h('div', { class: 'row clicks', role: 'row' }, h('span', { class: 'cut', title: c.target }, (c.text || c.target || '(no text)')),
                h('span', {}, h('span', { class: 'chip' + (c.label === 'register' ? ' bad' : '') }, c.label)), h('span', {}, fmt(c.n)));
            })) : h('p', { class: 'muted small' }, 'No clicks on Register, outbound, phone or email links yet.')));
    }).catch(function (err) { paint(h('h1', {}, 'Analytics'), h('p', { class: 'msg' }, err.message)); });
  }

  /* ---------- Social media ---------- */

  function social() {
    paint(h('h1', {}, 'Social media'), h('p', { class: 'lead' }, 'Loading...'));
    var siteId = site.id;
    Promise.all([api('GET', '/sites/' + siteId + '/instagram'), api('GET', '/sites/' + siteId + '/popups'), api('GET', '/activity')]).then(function (res) {
      if (section !== 'social') return;
      var ig = res[0], pops = res[1], mine = res[2].entries;
      var idx = ['owner', 'admin', 'user', 'social'].indexOf(session.user.role);
      var can_ = (session.matrix || []).filter(function (m) { return m.cells[idx] === 'yes' || m.cells[idx] === 'draft' || m.cells[idx] === 'limited'; }).map(function (m) {
        return m.label + (m.cells[idx] === 'draft' ? ' (an admin approves it first)' : m.cells[idx] === 'limited' ? ' (Users and Social media only)' : '');
      });
      var status = statusLine();
      var gallery = null;
      if (ig.gallery) {
        var thumbs = ig.sample.length ? h('div', { class: 'thumbs' }, ig.sample.map(function (p) { return h('a', { href: p.href, target: '_blank', rel: 'noopener' }, h('img', { src: p.img, alt: '', loading: 'lazy' })); })) : null;
        gallery = h('section', { class: 'card' },
          h('div', { class: 'pop-head' }, h('h2', {}, 'Instagram gallery'), h('span', { class: 'chip ' + (ig.connected ? 'live' : 'wait') }, ig.connected ? 'Connected' : 'Not connected')),
          h('p', { class: 'muted' }, ig.connected
            ? 'Showing the latest ' + ig.count + ' post' + (ig.count === 1 ? '' : 's') + ' through ' + ig.method + '. Last checked ' + (ig.checkedAt ? ago(ig.checkedAt) : 'never') + '. New posts appear on the site within half an hour.'
            : 'No posts have been fetched yet. Check the connection, or ask an admin to connect the account.'),
          ig.source !== 'instagram' ? h('p', { class: 'muted small' }, 'The gallery on the site currently shows photos uploaded here, not Instagram. ' + (can('content.edit') ? 'Switch it under Page content, About.' : 'Ask an admin if it should show Instagram.')) : null,
          thumbs,
          h('div', { class: 'actions' }, h('button', { class: 'btn ghost small', type: 'button', onclick: function () {
            status.className = 'status'; status.textContent = 'Checking...';
            api('POST', '/sites/' + siteId + '/instagram', { feed: ig.feed || '' }).then(function (r) {
              if (r.error) { status.className = 'status bad'; status.textContent = r.error; }
              else { status.className = 'status ok'; status.textContent = r.connected ? 'Connected. Found ' + r.count + ' posts.' : 'Not connected yet.'; social(); }
            }, bad(status));
          } }, 'Check connection'), status));
      }
      var popRows = pops.popups.slice(0, 6).map(function (p) {
        var st = popupState(p);
        return h('div', { class: 'person' }, h('div', { class: 'person-body' }, h('strong', {}, p.approved ? p.title : (p.draft || p).title), h('span', { class: 'muted small' }, p.pending ? 'Waiting for approval' : st.label)),
          h('button', { class: 'btn ghost small', type: 'button', onclick: function () { go('popups'); } }, 'Edit'));
      });
      paint(
        h('div', { class: 'page-head' }, h('div', {},
          h('h1', {}, 'Social media'),
          h('p', { class: 'lead' }, 'Keep the Instagram gallery and the announcements on the site fresh.')),
          h('div', { class: 'stack', style: 'margin-top:0' }, jump('Upload photos', 'photos'),
            h('button', { class: 'btn', type: 'button', onclick: function () { go('popups'); } }, 'New pop-up'))),
        gallery,
        h('section', { class: 'card' },
          h('h2', {}, 'Pop-ups and announcements'),
          h('p', { class: 'muted small' }, 'Up to 5 can run together and rotate every 5 seconds.'),
          popRows.length ? h('div', { class: 'people' }, popRows) : h('p', { class: 'muted' }, 'No pop-ups yet.')),
        h('div', { class: 'cards' },
          h('section', { class: 'card' }, h('h2', {}, 'What you can do'), h('ul', { class: 'roles-help' }, can_.map(function (t) { return h('li', {}, t); }))),
          h('section', { class: 'card' }, h('h2', {}, 'Your recent changes'),
            mine.length ? h('div', { class: 'feed' }, mine.map(function (e) {
              return h('div', { class: 'feed-row' }, h('div', { class: 'feed-body' }, h('span', {}, e.summary || e.action), h('span', { class: 'muted small' }, ago(e.at))));
            })) : h('p', { class: 'muted' }, 'Nothing yet.'),
            h('p', { class: 'muted small' }, 'Everything you change is recorded so the team can see who did what.'))));
    }).catch(function (err) { paint(h('h1', {}, 'Social media'), h('p', { class: 'msg' }, err.message)); });
  }

  /* ---------- Approvals (owner and admins) ---------- */

  function approvals() {
    paint(h('h1', {}, 'Approvals'), h('p', { class: 'lead' }, 'Loading...'));
    api('GET', '/approvals').then(function (d) {
      var status = statusLine();
      var rows = d.popups.map(function (p) {
        var v = p.draft || p;
        var decide = function (what) {
          api('POST', '/sites/' + p.siteId + '/popups/' + p.id + '/' + what, {}).then(approvals, bad(status));
        };
        return h('div', { class: 'pop' },
          v.image ? h('img', { class: 'pop-img', src: v.image, alt: '' }) : h('div', { class: 'pop-img none', 'aria-hidden': 'true' }, 'No photo'),
          h('div', { class: 'pop-body' },
            h('div', { class: 'pop-head' }, h('strong', {}, v.title), h('span', { class: 'chip wait' }, p.approved ? 'Changes to a live pop-up' : 'New pop-up')),
            h('p', { class: 'muted small' }, p.siteName + ' · drafted by ' + (p.draftBy || 'someone') + ', ' + niceDate(p.draftAt)),
            h('p', { class: 'muted small' }, v.enabled ? 'They want it turned on.' : 'They left it turned off.'),
            h('div', { class: 'stack' },
              h('button', { class: 'btn small', type: 'button', onclick: function () { decide('approve'); } }, 'Approve'),
              h('button', { class: 'btn ghost small', type: 'button', onclick: function () { window.DnamoPopup.show(v, { preview: true }); } }, 'Preview'),
              h('button', { class: 'btn ghost small', type: 'button', onclick: function () {
                if (window.confirm('Reject this draft? ' + (p.approved ? 'The live pop-up stays as it is.' : 'The draft is deleted.'))) decide('reject');
              } }, 'Reject'))));
      });
      paint(h('h1', {}, 'Approvals'),
        h('p', { class: 'lead' }, 'Pop-ups that Users and Social media accounts have drafted. Nothing here is visible to visitors until you approve it.'),
        rows.length ? h('div', { class: 'pops' }, rows) : h('section', { class: 'card' }, h('p', { class: 'muted' }, 'Nothing is waiting for approval.')), status);
    }).catch(function (err) { paint(h('h1', {}, 'Approvals'), h('p', { class: 'msg' }, err.message)); });
  }

  /* Where a pop-up stands right now: off, waiting for its start date, finished, or live */
  function popupState(p) {
    var t = Date.now() / 1000;
    if (!p.enabled) return { id: 'off', label: 'Off' };
    if (p.startsAt && p.startsAt > t) return { id: 'wait', label: 'Scheduled' };
    if (p.endsAt && p.endsAt <= t) return { id: 'done', label: 'Ended' };
    return { id: 'live', label: 'Live now' };
  }

  var two = function (n) { return (n < 10 ? '0' : '') + n; };
  /* Dates are stored as seconds; the date-and-time boxes work in the admin's own time zone */
  function toLocal(sec) {
    if (!sec) return '';
    var d = new Date(sec * 1000);
    return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()) + 'T' + two(d.getHours()) + ':' + two(d.getMinutes());
  }
  function fromLocal(str) {
    if (!str) return null;
    var ms = new Date(str).getTime();
    return isNaN(ms) ? null : Math.floor(ms / 1000);
  }
  function niceDate(sec) {
    return new Date(sec * 1000).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  }

  function popupSummary(p) {
    var where = p.pages === 'all' ? 'All pages' : pop.pages.filter(function (x) { return p.pages.indexOf(x.file) > -1; })
      .map(function (x) { return x.label; }).join(', ');
    var freq = (pop.frequencies.filter(function (f) { return f.id === p.frequency; })[0] || {}).label || '';
    var dates = p.startsAt && p.endsAt ? niceDate(p.startsAt) + ' to ' + niceDate(p.endsAt)
      : p.startsAt ? 'From ' + niceDate(p.startsAt)
      : p.endsAt ? 'Until ' + niceDate(p.endsAt) : 'No end date';
    return [where, freq, dates];
  }

  var popNotice = '';
  function popupList() {
    var status = h('span', { class: 'status', role: 'status' });
    var fail = function (err) { status.className = 'status bad'; status.textContent = err.message; };
    var rows = pop.popups.map(function (p) {
      var st = popupState(p);
      var wait = p.pending ? h('span', { class: 'chip wait' }, p.approved ? 'Changes waiting' : 'Waiting for approval') : null;
      var eff = p.pending ? Object.assign({}, p.draft, { id: p.id }) : p;
      return h('div', { class: 'pop' },
        p.image ? h('img', { class: 'pop-img', src: p.image, alt: '' }) : h('div', { class: 'pop-img none', 'aria-hidden': 'true' }, 'No photo'),
        h('div', { class: 'pop-body' },
          h('div', { class: 'pop-head' }, h('strong', {}, p.approved ? p.title : eff.title), p.approved ? h('span', { class: 'chip ' + st.id }, st.label) : null, wait),
          h('p', { class: 'muted small' }, popupSummary(eff).join(' · ')),
          p.pending ? h('p', { class: 'muted small' }, 'Drafted by ' + (p.draftBy || 'someone') + ', ' + niceDate(p.draftAt) + '. ' + (pop.canPublish ? 'Review it under Approvals.' : 'An admin will review it.')) : null,
          h('div', { class: 'stack' },
            h('button', { class: 'btn small', type: 'button', onclick: function () { popupEdit(eff); } }, p.pending && pop.canPublish ? 'Edit draft' : 'Edit'),
            h('button', { class: 'btn ghost small', type: 'button', onclick: function () { window.DnamoPopup.show(eff, { preview: true }); } }, 'Preview'),
            pop.canPublish && !p.pending ? h('button', { class: 'btn ghost small', type: 'button', onclick: function () {
              var next = Object.assign({}, p, { enabled: !p.enabled });
              api('PUT', '/sites/' + site.id + '/popups/' + p.id, { popup: next }).then(popups, fail);
            } }, p.enabled ? 'Turn off' : 'Turn on') : null,
            pop.canPublish || !p.approved ? h('button', { class: 'btn ghost small', type: 'button', onclick: function () {
              if (!window.confirm((pop.canPublish ? 'Delete' : 'Withdraw') + ' the pop-up "' + eff.title + '"? This cannot be undone.')) return;
              api('DELETE', '/sites/' + site.id + '/popups/' + p.id, {}).then(popups, fail);
            } }, pop.canPublish ? 'Delete' : 'Withdraw') : null)));
    });
    paint(
      h('h1', {}, 'Pop-ups'),
      h('p', { class: 'lead' }, 'Small announcements that slide in at the bottom corner of a page, so visitors see what is coming without being interrupted. A visitor sees one at a time: the newest that is live. Use the wide shape for an upcoming event.' + (pop.canPublish ? '' : ' What you save here is sent to an admin, who approves it before it goes live.')),
      popNotice ? h('p', { class: 'msg ok', role: 'status' }, popNotice) : null,
      h('div', { class: 'actions flat' },
        h('button', { class: 'btn', type: 'button', onclick: function () { popupEdit(null); } }, 'New pop-up'), status),
      rows.length ? h('div', { class: 'pops' }, rows)
        : h('section', { class: 'card' }, h('p', { class: 'muted' }, 'No pop-ups yet. Create one to announce an event, a tryout date or a fundraiser.')));
  }

  function popupEdit(p) {
    var isNew = !p;
    p = p || { title: '', text: '', image: '', label: '', layout: pop.layout || 'card', button: { label: '', href: '' }, pages: 'all', frequency: 'once', delay: 2, startsAt: null, endsAt: null, enabled: true };

    var title = input('Title', p.title, { maxlength: 80 });
    var text = area('Text', p.text, 4, 'Keep it short. Each new line starts a new paragraph.');
    var label = input('Small label above the title (optional)', p.label, { maxlength: 40, placeholder: 'Upcoming event' });
    var layout = h('select', {}, (pop.layouts || []).map(function (l) {
      return h('option', { value: l.id, selected: l.id === (p.layout || 'card') }, l.label);
    }));
    text.input.setAttribute('maxlength', '600');

    var image = p.image || '';
    var thumb = h('div', { class: 'pop-photo' });
    var imgStatus = h('span', { class: 'status', role: 'status' });
    var drawThumb = function () {
      thumb.textContent = '';
      add(thumb, image ? h('img', { src: image, alt: '' }) : h('span', { class: 'muted small' }, 'No photo'));
      removeBtn.hidden = !image;
    };
    var file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: function () {
      var chosen = file.files[0];
      if (!chosen) return;
      imgStatus.className = 'status'; imgStatus.textContent = 'Uploading...';
      prepare(chosen, 1200).then(function (blob) {
        return api('POST', '/sites/' + site.id + '/media', blob, { 'X-File-Name': encodeURIComponent(chosen.name) });
      }).then(function (m) {
        image = m.url; drawThumb();
        imgStatus.className = 'status ok'; imgStatus.textContent = 'Uploaded. Save to keep it.';
      }).catch(function (err) { imgStatus.className = 'status bad'; imgStatus.textContent = err.message; }).then(function () { file.value = ''; });
    } });
    var removeBtn = h('button', { class: 'btn ghost small', type: 'button', onclick: function () {
      image = ''; imgStatus.textContent = ''; drawThumb();
    } }, 'Remove photo');
    drawThumb();

    var bLabel = input('Button label', p.button.label, { maxlength: 40 }, 'Leave empty for no button.');
    var bHref = input('Button link', p.button.href, { list: 'pages' }, isFull() ? 'A page on this site or a full https:// address.' : 'A full https:// address, or a page on that site.');

    var all = h('input', { type: 'radio', name: 'where', checked: p.pages === 'all' });
    var some = h('input', { type: 'radio', name: 'where', checked: p.pages !== 'all' });
    var boxes = pop.pages.map(function (x) {
      var box = h('input', { type: 'checkbox', value: x.file, checked: p.pages !== 'all' && p.pages.indexOf(x.file) > -1 });
      return { box: box, el: h('label', { class: 'check' }, box, x.label) };
    });
    var pageBox = h('div', { class: 'checks' }, boxes.map(function (b) { return b.el; }));
    var syncWhere = function () { pageBox.hidden = all.checked; };
    all.addEventListener('change', syncWhere);
    some.addEventListener('change', syncWhere);
    syncWhere();

    var freq = h('select', {}, pop.frequencies.map(function (f) {
      return h('option', { value: f.id, selected: f.id === p.frequency }, f.label);
    }));
    var delay = input('Wait before showing (seconds)', String(p.delay), { type: 'number', min: 0, max: 60, step: 1 });
    var start = input('Start showing', toLocal(p.startsAt), { type: 'datetime-local' }, 'Leave empty to start right away.');
    var end = input('Stop showing', toLocal(p.endsAt), { type: 'datetime-local' }, 'Leave empty to keep it until you turn it off.');
    var enabled = h('input', { type: 'checkbox', checked: !!p.enabled });

    var read = function () {
      return {
        title: title.input.value, text: text.input.value, image: image, label: label.input.value, layout: layout.value,
        button: { label: bLabel.input.value, href: bHref.input.value },
        pages: all.checked || !isFull() ? 'all' : boxes.filter(function (b) { return b.box.checked; }).map(function (b) { return b.box.value; }),
        frequency: freq.value, delay: Number(delay.input.value || 0),
        startsAt: fromLocal(start.input.value), endsAt: fromLocal(end.input.value), enabled: enabled.checked
      };
    };

    var status = h('span', { class: 'status', role: 'status' });
    var saveBtn = h('button', { class: 'btn', type: 'button', onclick: function () {
      status.className = 'status'; status.textContent = 'Saving...';
      saveBtn.disabled = true;
      (isNew ? api('POST', '/sites/' + site.id + '/popups', { popup: read() })
        : api('PUT', '/sites/' + site.id + '/popups/' + p.id, { popup: read() })).then(function () {
        popNotice = pop.canPublish ? '' : 'Saved. It is waiting for an admin to approve it.';
        popups();
      }, function (err) {
        status.className = 'status bad'; status.textContent = err.message;
        saveBtn.disabled = false;
      });
    } }, pop.canPublish ? (isNew ? 'Create pop-up' : 'Save changes') : 'Send for approval');

    paint(
      h('h1', {}, isNew ? 'New pop-up' : 'Edit pop-up'),
      h('p', { class: 'lead' }, 'Use Preview to see it exactly as visitors will.'),
      h('section', { class: 'card' },
        h('h2', {}, 'What it says'),
        label, title, text,
        h('label', { class: 'field' }, h('span', {}, 'Shape'), layout),
        h('h3', {}, 'Photo (optional)'),
        h('div', { class: 'pop-photo-row' }, thumb,
          h('div', { class: 'stack' },
            h('button', { class: 'btn ghost small', type: 'button', onclick: function () { file.click(); } }, 'Choose photo'),
            removeBtn),
          imgStatus, file),
        h('h3', {}, 'Button (optional)'),
        h('div', { class: 'two' }, bLabel, bHref)),
      h('section', { class: 'card' },
        h('h2', {}, 'Where and how often'),
        isFull() ? [h('div', { class: 'checks' },
          h('label', { class: 'check' }, all, 'All pages'),
          h('label', { class: 'check' }, some, 'Only the pages I choose')),
        pageBox] : h('p', { class: 'muted' }, 'Shows on every page of ' + site.name + ' that has the pop-up line.'),
        h('div', { class: 'two', style: 'margin-top:16px' },
          h('label', { class: 'field' }, h('span', {}, 'How often a visitor sees it'), freq),
          delay)),
      h('section', { class: 'card' },
        h('h2', {}, 'When'),
        h('div', { class: 'two' }, start, end),
        h('p', { class: 'muted small' }, 'Times are in your own time zone.'),
        h('label', { class: 'check switch' }, enabled, pop.canPublish ? 'Turned on' : 'Turn on once approved'),
        h('div', { class: 'actions' },
          saveBtn,
          h('button', { class: 'btn ghost', type: 'button', onclick: function () {
            var v = read();
            if (!v.title.trim()) { status.className = 'status bad'; status.textContent = 'Add a title first.'; return; }
            window.DnamoPopup.show(v, { preview: true });
          } }, 'Preview'),
          h('button', { class: 'btn ghost', type: 'button', onclick: popupList }, 'Cancel'),
          status)));
    title.input.focus();
  }

  /* ---------- Shared: a box of text with a Copy button ---------- */

  function copyBox(value, rows) {
    var box = h('textarea', { class: 'copy-text', readonly: true, rows: rows || 2, spellcheck: 'false', 'aria-label': 'Text to copy' });
    box.value = value;
    box.addEventListener('focus', function () { box.select(); });
    var btn = h('button', { class: 'btn ghost small', type: 'button', onclick: function () {
      var done = function () { btn.textContent = 'Copied'; setTimeout(function () { btn.textContent = 'Copy'; }, 1600); };
      var manual = function () { box.focus(); box.select(); try { document.execCommand('copy'); done(); } catch (e) {} };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(value).then(done, manual);
      else manual();
    } }, 'Copy');
    return h('div', { class: 'copy' }, box, btn);
  }

  var embedCode = function (s) {
    return '<script src="' + location.origin + '/embed/' + s.embedKey + '.js" async></scr' + 'ipt>';
  };
  /* A button that reports a failure next to itself */
  function statusLine() { return h('span', { class: 'status', role: 'status' }); }
  function bad(status) { return function (err) { status.className = 'status bad'; status.textContent = err.message; }; }

  /* ---------- Sites (owner) ---------- */

  function sites() {
    var cards = session.sites.map(function (s) {
      var full = s.kind === 'full';
      var name = input('Name in this admin', s.name, { maxlength: 80 });
      var address = input(full ? 'Web address (optional)' : 'Web address', s.hostnames.split(',').join(', '), { placeholder: 'www.example.org' },
        full ? (s.template === 'club' ? 'Where the Dnamo FC website lives, for example dnamofc.pages.dev (later dnamofc.com). The "View" links use it, and old /fc/ links are forwarded to it.' : 'The address this site is reached at, once it has its own domain.') : 'Where the site lives.');
      var status = statusLine();
      var saveBtn = h('button', { class: 'btn small', type: 'button', onclick: function () {
        status.className = 'status'; status.textContent = 'Saving...';
        api('PUT', '/sites/' + s.id, { name: name.input.value, address: address.input.value }).then(load, bad(status));
      } }, 'Save');
      var del = full ? null : h('button', { class: 'btn ghost small', type: 'button', onclick: function () {
        if (!window.confirm('Remove "' + s.name + '" from this admin? Its pop-ups and their photos are deleted. This cannot be undone.')) return;
        api('DELETE', '/sites/' + s.id, {}).then(load, bad(status));
      } }, 'Remove site');
      return h('section', { class: 'card' },
        h('div', { class: 'pop-head' }, h('h2', {}, s.name), h('span', { class: 'chip ' + (full ? 'live' : 'wait') }, full ? 'Hosted here' : 'Pop-ups only')),
        h('p', { class: 'muted' }, full ? 'Everything on this site can be edited: name, logo, menus, photos, page content and pop-ups.' + (s.template === 'club' ? ' It is its own website, kept in its own project; what you save here appears on it straight away.' : '')
          : 'This site is hosted elsewhere. Pop-ups you make here show on it once the line below is added to its pages.'),
        h('div', { class: 'two' }, name, address),
        full ? null : [h('h3', {}, 'Line to add to the site'),
          h('p', { class: 'muted small' }, 'Paste it just before </body> on every page (or in the site builder’s "custom code" box). It only needs doing once.'),
          copyBox(embedCode(s), 2)],
        h('div', { class: 'actions' }, saveBtn, del, status));
    });

    var newName = input('Name', '', { maxlength: 80, placeholder: 'Dnamo Football Club' });
    var newAddress = input('Web address', '', { placeholder: 'www.example.org' });
    var addStatus = statusLine();
    paint(
      h('h1', {}, 'Sites'),
      h('p', { class: 'lead' }, 'The websites managed from this admin. Choose which one you are working on with the Site menu at the top.'),
      cards,
      h('section', { class: 'card' },
        h('h2', {}, 'Add a site'),
        h('p', { class: 'muted' }, 'For a website hosted somewhere else. You will get one line to add to it; after that, its pop-ups are made here.'),
        h('div', { class: 'two' }, newName, newAddress),
        h('div', { class: 'actions' },
          h('button', { class: 'btn', type: 'button', onclick: function () {
            addStatus.className = 'status'; addStatus.textContent = 'Adding...';
            api('POST', '/sites', { name: newName.input.value, address: newAddress.input.value }).then(function (res) {
              try { localStorage.setItem('dnamoAdminSite', String(res.site.id)); } catch (e) {}
              return load();
            }).catch(bad(addStatus));
          } }, 'Add site'), addStatus)));
  }

  /* ---------- People: owner and admins ---------- */

  var people = null;      // { users, invites, max }
  var freshLink = null;   // { text, link }: a one-time link just made, shown until the screen is left

  var joinLink = function (token) { return location.origin + location.pathname + '#join=' + token; };

  function admins() {
    paint(h('h1', {}, 'People'), h('p', { class: 'lead' }, 'Loading...'));
    api('GET', '/users').then(function (d) {
      people = d;
      if (section === 'admins') adminList();
    }).catch(function (err) { paint(h('h1', {}, 'People'), h('p', { class: 'msg' }, err.message)); });
  }

  /* Change someone's role from a menu */
  function roleSelect(u, status) {
    var sel = h('select', { 'aria-label': 'Role of ' + u.name, onchange: function () {
      var next = sel.value;
      if (!window.confirm('Change ' + u.name + ' to ' + roleName(next) + '?')) { sel.value = u.role; return; }
      api('PUT', '/users/' + u.id, { role: next }).then(admins, function (err) { sel.value = u.role; bad(status)(err); });
    } }, (people.assignable || []).map(function (r) { return h('option', { value: r.id, selected: r.id === u.role }, r.label); }));
    return sel;
  }

  var ACCESS = { owner: 'Everything', admin: 'Everything except managing admins', user: 'Pages, photos, coaches; pop-up drafts', social: 'Photos; pop-up drafts' };
  var CELL = { yes: 'Yes', no: '\u2013', draft: 'Drafts only', limited: 'Lower roles only' };

  function adminList() {
    var status = statusLine();
    var seats = people.users.length + people.invites.filter(function (i) { return i.kind === 'invite'; }).length;
    var rows = people.users.map(function (u) {
      var me = u.id === session.user.id;
      var actions = u.role === 'owner' ? h('span', { class: 'muted small' }, 'Protected: cannot be removed or changed')
        : !u.manageable ? h('span', { class: 'muted small' }, me ? 'This is you' : 'Managed by the owner')
        : h('div', { class: 'stack' },
          roleSelect(u, status),
          u.twoStep ? h('button', { class: 'btn ghost small', type: 'button', onclick: function () {
            if (!window.confirm('Turn off two-step sign-in for ' + u.name + '? Use this when they lost their phone. They are signed out and can set it up again.')) return;
            api('POST', '/users/' + u.id + '/2fa-reset', {}).then(admins, bad(status));
          } }, 'Reset 2-step') : null,
          h('button', { class: 'btn ghost small', type: 'button', onclick: function () {
            if (!window.confirm('Make a link that lets ' + u.name + ' choose a new password? Any earlier link stops working.')) return;
            api('POST', '/users/' + u.id + '/reset', {}).then(function (res) {
              freshLink = { text: 'Send this link to ' + u.name + '. It works once, for 24 hours.', link: joinLink(res.token) };
              admins();
            }, bad(status));
          } }, 'Reset password'),
          h('button', { class: 'btn ghost small', type: 'button', onclick: function () {
            if (!window.confirm('Remove ' + u.name + '? They are signed out at once and can no longer sign in.')) return;
            api('DELETE', '/users/' + u.id, {}).then(admins, bad(status));
          } }, 'Remove'));
      return h('div', { class: 'urow' },
        h('div', { class: 'ucell name' }, h('span', { class: 'avatar' }, initials(u.name)),
          h('div', { class: 'person-body' }, h('strong', {}, u.name + (me ? ' (you)' : '')), h('span', { class: 'muted small' }, u.email))),
        h('div', { class: 'ucell', 'data-label': 'Role' }, h('span', { class: 'role role-' + u.role }, roleName(u.role))),
        h('div', { class: 'ucell muted small', 'data-label': 'Access to' }, ACCESS[u.role] || ''),
        h('div', { class: 'ucell small', 'data-label': 'Last active' }, u.lastActive ? ago(u.lastActive) : 'Not yet'),
        h('div', { class: 'ucell', 'data-label': 'Two-step' }, h('span', { class: 'chip' + (u.twoStep ? ' live' : '') }, u.twoStep ? 'On' : 'Off')),
        h('div', { class: 'ucell', 'data-label': 'Actions' }, actions));
    });
    var waiting = people.invites.map(function (i) {
      return h('div', { class: 'urow' },
        h('div', { class: 'ucell name' }, h('span', { class: 'avatar' }, '+'),
          h('div', { class: 'person-body' }, h('strong', {}, i.email),
            h('span', { class: 'muted small' }, (i.kind === 'invite' ? 'Invitation' : 'Password link') + ', works until ' + niceDate(i.expiresAt)))),
        h('div', { class: 'ucell', 'data-label': 'Role' }, i.kind === 'invite' ? h('span', { class: 'role role-' + i.role }, roleName(i.role)) : ''),
        h('div', { class: 'ucell muted small', 'data-label': 'Access to' }, ''),
        h('div', { class: 'ucell small', 'data-label': 'Last active' }, ''),
        h('div', { class: 'ucell', 'data-label': 'Two-step' }, h('span', { class: 'chip wait' }, 'Waiting')),
        h('div', { class: 'ucell', 'data-label': 'Actions' }, !i.manageable ? null : h('button', { class: 'btn ghost small', type: 'button', onclick: function () {
          api('DELETE', '/invites/' + i.id, {}).then(admins, bad(status));
        } }, 'Cancel link')));
    });

    var email = input('Their email', '', { type: 'email', autocomplete: 'off', placeholder: 'name@example.org' });
    var roleBox = h('select', { 'aria-label': 'Role' }, (people.assignable || []).map(function (r) { return h('option', { value: r.id }, r.label); }));
    var inviteStatus = statusLine();
    var link = freshLink;
    var inviteCard = h('section', { class: 'card' },
      h('h2', {}, 'Invite someone'),
      h('p', { class: 'muted' }, 'You get a one-time link to send them. They open it, choose their own name and password, and are in. You never see their password.'),
      h('div', { class: 'two' }, email, h('label', { class: 'field' }, h('span', {}, 'Role'), roleBox)),
      h('div', { class: 'actions' },
        h('button', { class: 'btn', type: 'button', onclick: function () {
          inviteStatus.className = 'status'; inviteStatus.textContent = 'Making the link...';
          api('POST', '/users/invite', { email: email.input.value, role: roleBox.value }).then(function (res) {
            freshLink = { text: 'Send this link to ' + res.email + '. It works once, for 7 days.', link: joinLink(res.token) };
            admins();
          }, bad(inviteStatus));
        } }, 'Make invitation link'), inviteStatus));

    var matrix = (session.matrix || []).map(function (m) {
      return h('div', { class: 'mrow' }, h('span', { class: 'mlabel' }, m.label), m.cells.map(function (c, i) {
        return h('span', { class: 'mcell ' + c, 'data-label': ['Owner', 'Admin', 'User', 'Social media'][i] }, CELL[c]);
      }));
    });
    var RULES = [
      'The owner cannot be removed or demoted, and there is only one owner. The database itself refuses it.',
      'Admins can manage Users and Social media accounts. Only the owner manages admins.',
      'Pop-ups from Users and Social media accounts go live only after an owner or admin approves them.',
      'Every sign-in, change, invitation and role change is written to the audit log, which no one can edit or delete.',
      'Owners and admins are encouraged to use two-step sign-in; a lost phone is fixed by resetting it here.',
      'Every request is checked on the server. Hiding a menu item is never the only protection.'
    ];
    paint(
      h('div', { class: 'page-head' }, h('div', {},
        h('h1', {}, 'Users and roles'),
        h('p', { class: 'lead' }, 'Decide who can sign in and what each person can change. Every change here is recorded in the audit log.')),
        h('button', { class: 'btn', type: 'button', onclick: function () { inviteCard.scrollIntoView({ block: 'center' }); email.input.focus(); } }, 'Invite user')),
      link ? h('section', { class: 'card note' },
        h('h2', {}, 'Link ready'),
        h('p', {}, link.text),
        copyBox(link.link, 3),
        h('p', { class: 'muted small' }, 'It is shown only now. Send it privately (a text or email to that person); anyone who has it can use it.')) : null,
      h('section', { class: 'card' },
        h('div', { class: 'pop-head' }, h('h2', {}, 'People'), h('span', { class: 'muted small' }, seats + ' of ' + people.max + ' seats used')),
        h('div', { class: 'utable' },
          h('div', { class: 'urow head' }, h('span', {}, 'Name'), h('span', {}, 'Role'), h('span', {}, 'Access to'), h('span', {}, 'Last active'), h('span', {}, 'Two-step'), h('span', {}, 'Actions')),
          rows, waiting), status),
      inviteCard,
      h('section', { class: 'card' },
        h('h2', {}, 'What each role can do'),
        h('div', { class: 'matrix' },
          h('div', { class: 'mrow head' }, h('span', {}, 'Capability'), h('span', {}, 'Owner'), h('span', {}, 'Admin'), h('span', {}, 'User'), h('span', {}, 'Social media')),
          matrix)),
      h('section', { class: 'card' }, h('h2', {}, 'Rules the server enforces'),
        h('ul', { class: 'roles-help' }, RULES.map(function (r) { return h('li', {}, r); }))));
    freshLink = null;
  }

  /* ---------- Audit log (owner and admins) ---------- */

  var auditState = { category: '', actor: '', q: '' };
  var RESTORABLE = { 'content.update': 1, 'content.reset': 1 };

  function auditLog() {
    paint(h('h1', {}, 'Audit log'), h('p', { class: 'lead' }, 'Loading...'));
    var list = h('div', { class: 'atable' });
    var more = h('button', { class: 'btn ghost small', type: 'button' }, 'Show older');
    var detail = h('section', { class: 'card', hidden: true });
    var chain = h('p', { class: 'integrity' }, 'Checking the log...');
    var note = statusLine();
    var last = 0;
    var query = function (before) {
      var q = ['limit=50'];
      if (auditState.category) q.push('category=' + encodeURIComponent(auditState.category));
      if (auditState.actor) q.push('actor=' + encodeURIComponent(auditState.actor));
      if (auditState.q) q.push('q=' + encodeURIComponent(auditState.q));
      if (before) q.push('before=' + before);
      return api('GET', '/audit?' + q.join('&'));
    };
    var cat = h('select', { 'aria-label': 'Type' });
    var who = h('select', { 'aria-label': 'Person' });
    var search = h('input', { type: 'search', placeholder: 'Search what happened', 'aria-label': 'Search', value: auditState.q });
    var verify = function () {
      chain.className = 'integrity'; chain.textContent = 'Checking the log...';
      api('GET', '/audit/verify').then(function (v) {
        if (v.ok) { chain.className = 'integrity ok'; chain.textContent = 'Log integrity verified. ' + fmt(v.checked) + ' entries checked, none altered or missing.'; }
        else { chain.className = 'integrity bad'; chain.textContent = 'Entry ' + v.brokenAt + ' does not match. The log has been altered.'; }
      }, function (err) { chain.className = 'integrity bad'; chain.textContent = err.message; });
    };
    var draw = function (rows, append) {
      if (!append) list.textContent = '';
      rows.forEach(function (e) {
        list.appendChild(h('button', { class: 'arow', type: 'button', onclick: function () {
          api('GET', '/audit/' + e.id).then(function (r) { showDetail(r.entry); }, bad(note));
        } },
          h('span', { class: 'when small' }, niceDate(e.at)),
          h('span', {}, h('span', { class: 'chip' + (e.category === 'Failed sign-in' || e.category === 'Delete' ? ' bad' : e.category === 'Permission' || e.category === 'Technical' ? ' wait' : '') }, e.category)),
          h('span', { class: 'abody' }, h('strong', {}, e.summary || e.action),
            h('span', { class: 'muted small' }, 'Entry ' + fmt(e.id) + ' \u00b7 ' + (e.actorName || e.actorEmail || 'Someone') + (e.actorRole ? ' (' + roleName(e.actorRole) + ')' : '')))));
        last = e.id;
      });
      if (!append && !rows.length) list.appendChild(h('p', { class: 'muted' }, 'Nothing matches.'));
      more.hidden = rows.length < 50;
    };
    var showDetail = function (e) {
      var d = e.detail || {};
      var dump = function (v) { return v === undefined || v === null ? 'Nothing recorded.' : JSON.stringify(v, null, 2); };
      var canRestore = RESTORABLE[e.action] && d.before !== undefined && !(d.before && d.before.truncated) && can('content.edit');
      var st = statusLine();
      detail.hidden = false;
      detail.textContent = '';
      add(detail, [
        h('div', { class: 'pop-head' }, h('span', { class: 'chip' }, e.category), h('span', { class: 'muted small' }, 'Entry ' + fmt(e.id) + ' \u00b7 ' + niceDate(e.at))),
        h('h2', { style: 'margin-top:8px' }, e.summary || e.action),
        h('p', { class: 'muted small' }, e.actorEmail + ' \u00b7 ' + e.action + (e.ip ? ' \u00b7 from ' + e.ip : '')),
        d.before !== undefined || d.after !== undefined ? [h('h3', {}, 'What changed'),
          h('div', { class: 'two' }, h('div', {}, h('p', { class: 'muted small' }, 'Before'), h('pre', { class: 'diff' }, dump(d.before))),
            h('div', {}, h('p', { class: 'muted small' }, 'After'), h('pre', { class: 'diff' }, dump(d.after))))]
          : h('p', { class: 'muted' }, 'No before and after values were needed for this entry.'),
        h('div', { class: 'actions' },
          canRestore ? h('button', { class: 'btn small', type: 'button', onclick: function () {
            if (!window.confirm('Put this section back to how it was before this change? The change you undo stays in the log.')) return;
            st.className = 'status'; st.textContent = 'Restoring...';
            api('POST', '/audit/' + e.id + '/restore', {}).then(function () { st.className = 'status ok'; st.textContent = 'Restored. It is live on the site now.'; reload(); }, bad(st));
          } }, 'Restore previous version') : null,
          h('button', { class: 'btn ghost small', type: 'button', onclick: function () {
            var url = location.origin + location.pathname + '#audit=' + e.id;
            (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(function () { st.className = 'status ok'; st.textContent = 'Link copied.'; }, function () { st.className = 'status'; st.textContent = url; });
          } }, 'Copy link'),
          h('button', { class: 'btn ghost small', type: 'button', onclick: function () {
            detail.hidden = true;
            try { history.replaceState(null, '', location.pathname); } catch (err) { /* ignore */ }
          } }, 'Close'), st)]);
      detail.scrollIntoView({ block: 'nearest' });
    };
    var reload = function () {
      auditState = { category: cat.value, actor: who.value, q: search.value.trim() };
      query().then(function (r) { draw(r.entries, false); }, bad(note));
    };
    cat.addEventListener('change', reload);
    who.addEventListener('change', reload);
    search.addEventListener('change', reload);
    more.addEventListener('click', function () { query(last).then(function (r) { draw(r.entries, true); }, bad(note)); });

    query().then(function (r) {
      cat.appendChild(h('option', { value: '' }, 'All types'));
      r.categories.forEach(function (c) { cat.appendChild(h('option', { value: c, selected: c === auditState.category }, c)); });
      who.appendChild(h('option', { value: '' }, 'Everyone'));
      r.people.forEach(function (p) { who.appendChild(h('option', { value: String(p.id), selected: String(p.id) === auditState.actor }, p.name + ' (' + roleName(p.role) + ')')); });
      var by = r.stats.byCategory;
      var tile = function (label, value, bad_) { return h('section', { class: 'card kpi' }, h('p', { class: 'muted small' }, label), h('p', { class: 'kpi-n' + (bad_ && value ? ' red' : '') }, fmt(value))); };
      draw(r.entries, false);
      paint(
        h('div', { class: 'page-head' }, h('div', {},
          h('h1', {}, 'Audit log'),
          h('p', { class: 'lead' }, 'A permanent record of who did what and when. Entries cannot be edited or deleted by anyone.')),
          h('a', { class: 'btn ghost', href: 'api/audit/export', download: 'dnamo-audit-log.csv' }, 'Export CSV')),
        h('div', { class: 'cards kpis' }, tile('Events, last 24 hours', r.stats.total), tile('Sign-ins', by['Sign-in'] || 0),
          tile('Failed sign-ins', by['Failed sign-in'] || 0, true), tile('Permission and technical changes', (by.Permission || 0) + (by.Technical || 0))),
        chain,
        h('section', { class: 'card' },
          h('div', { class: 'two' }, h('label', { class: 'field' }, h('span', {}, 'Type'), cat), h('label', { class: 'field' }, h('span', {}, 'Person'), who)),
          h('label', { class: 'field' }, h('span', {}, 'Search'), search),
          h('div', { class: 'arow head' }, h('span', {}, 'When'), h('span', {}, 'Action'), h('span', {}, 'What happened')),
          list, h('div', { class: 'actions' }, more, note)),
        detail);
      verify();
      var m = location.hash.match(/^#audit=(\d+)$/);
      if (m) api('GET', '/audit/' + m[1]).then(function (x) { showDetail(x.entry); }, function () {});
    }).catch(function (err) { paint(h('h1', {}, 'Audit log'), h('p', { class: 'msg' }, err.message)); });
  }

  /* ---------- My account ---------- */

  function account() {
    var current = input('Current password', '', { type: 'password', autocomplete: 'current-password' });
    var next = input('New password', '', { type: 'password', autocomplete: 'new-password' }, 'At least 12 characters.');
    var again = input('New password again', '', { type: 'password', autocomplete: 'new-password' });
    var status = statusLine();
    var btn = h('button', { class: 'btn', type: 'submit' }, 'Change password');
    var form = h('form', { novalidate: true, onsubmit: function (e) {
      e.preventDefault();
      if (next.input.value !== again.input.value) { bad(status)(new Error('The two new passwords do not match.')); return; }
      status.className = 'status'; status.textContent = 'Saving...';
      btn.disabled = true;
      api('POST', '/account/password', { current: current.input.value, password: next.input.value }).then(function () {
        form.reset();
        status.className = 'status ok'; status.textContent = 'Password changed. Other devices have been signed out.';
        btn.disabled = false;
      }, function (err) { bad(status)(err); btn.disabled = false; });
    } }, current, h('div', { class: 'two' }, next, again), h('div', { class: 'actions' }, btn, status));
    paint(
      h('h1', {}, 'My account'),
      h('p', { class: 'lead' }, session.user.name + ' · ' + session.user.email + ' · ' + roleName(session.user.role)),
      twoStepCard(),
      h('section', { class: 'card' }, h('h2', {}, 'Change password'), form));
  }

  /* Two-step sign-in: set up, recovery codes, turn off */
  function twoStepCard() {
    var box = h('section', { class: 'card' });
    var status = statusLine();
    function draw(parts) { box.textContent = ''; add(box, [h('h2', {}, 'Two-step sign-in')].concat(parts, [status])); status.textContent = ''; status.className = 'status'; }
    function load() {
      draw([h('p', { class: 'muted' }, 'Loading...')]);
      api('GET', '/account/2fa').then(function (info) { return info.enabled ? on(info) : off(); }, bad(status));
    }
    function off() {
      var pw = input('Your password', '', { type: 'password', autocomplete: 'current-password' });
      draw([h('p', { class: 'muted' }, 'Off. When on, you type a 6-digit code from an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password, Authy) after your password.'), pw,
        h('div', { class: 'actions' }, h('button', { class: 'btn', type: 'button', onclick: function () {
          status.className = 'status'; status.textContent = 'Working...';
          api('POST', '/account/2fa/start', { password: pw.input.value }).then(setup, bad(status));
        } }, 'Set up'))]);
    }
    function setup(res) {
      var code = input('Code from the app', '', { inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 8 }, 'The 6 digits it shows now.');
      draw([h('p', {}, 'In your authenticator app choose to add an account and enter this key by hand (set to time-based):'), copyBox(res.secret, 2),
        h('p', { class: 'muted small' }, 'On the phone with the app, you can also ', h('a', { href: res.uri }, 'open this link'), ' to add it.'),
        code,
        h('div', { class: 'actions' }, h('button', { class: 'btn', type: 'button', onclick: function () {
          status.className = 'status'; status.textContent = 'Checking...';
          api('POST', '/account/2fa/enable', { code: code.input.value }).then(function (r) { session.user.twoStep = 1; saved(r.codes); }, bad(status));
        } }, 'Turn on'), h('button', { class: 'btn ghost', type: 'button', onclick: load }, 'Cancel'))]);
    }
    function saved(codes) {
      draw([h('p', {}, 'Two-step sign-in is on. Save these recovery codes somewhere safe, such as a password manager. Each works once if you lose your phone. They are shown only now.'),
        copyBox(codes.join('\n'), 8),
        h('div', { class: 'actions' }, h('button', { class: 'btn', type: 'button', onclick: load }, 'I have saved them'))]);
    }
    function on(info) {
      var pw = input('Your password', '', { type: 'password', autocomplete: 'current-password' });
      var code = input('Current code', '', { inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 8 });
      draw([h('p', {}, 'On. ' + info.recoveryLeft + ' recovery code' + (info.recoveryLeft === 1 ? '' : 's') + ' left.'),
        h('p', { class: 'muted small' }, 'To turn it off, confirm with your password and a current code.'),
        h('div', { class: 'two' }, pw, code),
        h('div', { class: 'actions' }, h('button', { class: 'btn ghost', type: 'button', onclick: function () {
          api('POST', '/account/2fa/disable', { password: pw.input.value, code: code.input.value }).then(function () { session.user.twoStep = 0; load(); }, bad(status));
        } }, 'Turn off'))]);
    }
    load();
    return box;
  }

  /* ---------- Opening a one-time link: a new admin joins, or a password is chosen again ---------- */

  function viewJoin(token) {
    var leave = function () {
      try { history.replaceState(null, '', location.pathname); } catch (e) { location.hash = ''; }
    };
    api('POST', '/join/check', { token: token }).then(function (info) {
      var reset = info.kind === 'reset';
      var hint = 'At least ' + info.minPassword + ' characters.';
      gateForm(reset ? 'Choose a new password' : 'Create your account', (reset ? 'For ' : 'You were invited as ') + info.email + (reset ? '' : ' (' + (info.role === 'user' ? 'User' : info.role === 'social' ? 'Social media' : 'Admin') + ')'), [
        reset ? null : field('Your name', 'name', 'text', { autocomplete: 'name' }),
        field('Password', 'password', 'password', { autocomplete: 'new-password', minlength: info.minPassword }, hint)
      ], reset ? 'Save password' : 'Create account', function (data) {
        data.token = token;
        return api('POST', '/join', data).then(leave);
      });
    }).catch(function (err) {
      leave();
      show(h('main', { class: 'gate' }, h('div', { class: 'gate-card' },
        h('h1', {}, 'Link not valid'), h('p', { class: 'sub' }, err.message),
        h('button', { class: 'btn', type: 'button', onclick: load }, 'Go to sign in'))));
    });
  }

  /* ---------- Photos ---------- */

  var TARGET = 1200000;   // bytes; the server accepts up to 1.5 MB

  function toBlob(canvas, type, q) {
    return new Promise(function (resolve) { canvas.toBlob(resolve, type, q); });
  }

  /* Shrink a photo in the browser so uploads are quick and pages stay fast.
     Small images in a web format are sent untouched. */
  function prepare(file, maxDim) {
    if (!/^image\//.test(file.type)) return Promise.reject(new Error('Choose an image file (JPG, PNG or WebP).'));
    return createImageBitmap(file).catch(function () {
      throw new Error('That image could not be read. Try a JPG or PNG.');
    }).then(function (bmp) {
      var scale = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
      var webType = /^image\/(jpeg|png|webp|gif)$/.test(file.type);
      if (webType && scale === 1 && file.size <= TARGET) return file;
      if (file.type === 'image/gif' && file.size <= TARGET) return file;
      var type = file.type === 'image/png' || file.type === 'image/webp' ? 'image/webp' : 'image/jpeg';
      var tries = [[1, 0.86], [1, 0.76], [1, 0.66], [0.8, 0.76], [0.65, 0.72], [0.5, 0.7]];
      var attempt = function (i) {
        var w = Math.max(1, Math.round(bmp.width * scale * tries[i][0]));
        var hgt = Math.max(1, Math.round(bmp.height * scale * tries[i][0]));
        var canvas = h('canvas', { width: w, height: hgt });
        canvas.getContext('2d').drawImage(bmp, 0, 0, w, hgt);
        return toBlob(canvas, type, tries[i][1]).then(function (blob) {
          if (!blob) throw new Error('That image could not be processed.');
          if (blob.size <= TARGET || i === tries.length - 1) return blob;
          return attempt(i + 1);
        });
      };
      return attempt(0);
    });
  }

  function photoCard(slot, redraw) {
    var current = data.content.photos[slot.id];
    var status = h('span', { class: 'status', role: 'status' });
    var file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: function () {
      var f = file.files[0];
      if (!f) return;
      status.className = 'status';
      status.textContent = 'Uploading...';
      prepare(f, slot.max).then(function (blob) {
        return api('POST', '/sites/' + site.id + '/media', blob, { 'X-File-Name': encodeURIComponent(f.name) });
      }).then(function (m) {
        var next = Object.assign({}, data.content.photos);
        next[slot.id] = m.url;
        return save('photos', next, status);
      }).then(redraw).catch(function (err) {
        status.className = 'status bad';
        status.textContent = err.message;
        file.value = '';
      });
    } });
    return h('div', { class: 'photo' },
      h('div', { class: 'thumb' + (slot.id === 'logo' ? ' contain' : '') }, h('img', { src: current || '/' + slot.src, alt: '', loading: 'lazy' })),
      h('div', { class: 'photo-body' },
        h('strong', {}, slot.label),
        h('span', { class: 'muted small' }, current ? 'Replaced' : 'Original'),
        h('div', { class: 'stack' },
          h('button', { class: 'btn small', type: 'button', onclick: function () { file.click(); } }, 'Replace'),
          current ? h('button', { class: 'btn ghost small', type: 'button', onclick: function () {
            var next = Object.assign({}, data.content.photos);
            delete next[slot.id];
            save('photos', next, status).then(redraw, function () {});
          } }, 'Use original') : null),
        status, file));
  }

  function photos() {
    var groups = [];
    data.slots.forEach(function (s) {
      if (s.group === 'Logo') return;
      var g = groups.filter(function (x) { return x.name === s.group; })[0];
      if (!g) groups.push(g = { name: s.group, slots: [] });
      g.slots.push(s);
    });
    paint(
      h('h1', {}, 'Photos'),
      h('p', { class: 'lead' }, 'Replace any photo on the site. Large photos are shrunk automatically; a change is live as soon as it uploads.'),
      groups.map(function (g) {
        var show = g.name === 'Home slideshow';
        return h('section', { class: 'card' }, h('h2', {}, g.name),
          show ? h('p', { class: 'muted' }, 'The photos behind the headline on the home page. They fade from one to the next, in this order.') : null,
          h('div', { class: 'photos' }, g.slots.map(function (s) { return photoCard(s, photos); }), show ? extraSlides() : null));
      }));
  }

  /* Photos added to the home slideshow, after the built-in four: each can be removed, and one more can be added */
  var MAX_EXTRA = 8;
  function extraSlides() {
    var extra = data.content.photos.extra || [];
    var saveExtra = function (list, status) {
      var next = Object.assign({}, data.content.photos);
      if (list.length) next.extra = list; else delete next.extra;
      return save('photos', next, status).then(photos);
    };
    var cards = extra.map(function (url, i) {
      var status = h('span', { class: 'status', role: 'status' });
      return h('div', { class: 'photo' },
        h('div', { class: 'thumb' }, h('img', { src: url, alt: '', loading: 'lazy' })),
        h('div', { class: 'photo-body' },
          h('strong', {}, 'Slide ' + (i + 5)),
          h('span', { class: 'muted small' }, 'Added'),
          h('div', { class: 'stack' },
            h('button', { class: 'btn ghost small', type: 'button', onclick: function () {
              if (!window.confirm('Remove this photo from the slideshow?')) return;
              saveExtra(extra.filter(function (u, j) { return j !== i; }), status).catch(function () {});
            } }, 'Remove')),
          status));
    });
    if (extra.length < MAX_EXTRA) {
      var addStatus = h('span', { class: 'status', role: 'status' });
      var file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: function () {
        var f = file.files[0];
        if (!f) return;
        addStatus.className = 'status';
        addStatus.textContent = 'Uploading...';
        prepare(f, 2000).then(function (blob) {
          return api('POST', '/sites/' + site.id + '/media', blob, { 'X-File-Name': encodeURIComponent(f.name) });
        }).then(function (m) {
          return saveExtra(extra.concat([m.url]), addStatus);
        }).catch(function (err) {
          addStatus.className = 'status bad';
          addStatus.textContent = err.message;
          file.value = '';
        });
      } });
      cards.push(h('div', { class: 'photo add' },
        h('button', { class: 'add-photo', type: 'button', onclick: function () { file.click(); } },
          h('span', { class: 'plus', 'aria-hidden': 'true' }, '+'), 'Add a photo'),
        h('div', { class: 'photo-body' },
          h('span', { class: 'muted small' }, extra.length ? (MAX_EXTRA - extra.length) + ' more can be added.' : 'Up to ' + MAX_EXTRA + ' extra photos. A wide photo works best.'),
          addStatus, file)));
    }
    return cards;
  }

  /* ---------- Start ---------- */

  function load() {
    return api('GET', '/state').then(function (state) {
      var join = /^#join=([0-9a-f]{64})$/.exec(location.hash);
      if (join && state.view === 'login') { viewJoin(join[1]); return; }
      if (state.view === 'setup') viewSetup(state);
      else if (state.view === 'login') viewLogin();
      else viewApp(state);
    }).catch(function (err) {
      show(h('main', { class: 'gate' }, h('div', { class: 'gate-card' },
        h('h1', {}, 'Cannot load'), h('p', { class: 'sub' }, err.message),
        h('button', { class: 'btn', type: 'button', onclick: load }, 'Try again'))));
    });
  }

  load();
})();
