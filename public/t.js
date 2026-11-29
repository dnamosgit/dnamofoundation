/* Counts visits to this site without cookies: which pages are read, where visitors come from,
   and clicks on links that matter. It stores nothing in the browser and sends no address or name.
   Do Not Track and Global Privacy Control are respected. Add ?dn-notrack=1 to any page of the site to
   stop counting your own visits in this browser (?dn-notrack=0 turns counting back on). */
(function () {
  'use strict';
  var n = navigator;
  try {
    if (/[?&]dn-notrack=1\b/.test(location.search)) localStorage.setItem('dn-notrack', '1');
    if (/[?&]dn-notrack=0\b/.test(location.search)) localStorage.removeItem('dn-notrack');
    if (localStorage.getItem('dn-notrack')) return;
  } catch (e) { /* storage blocked: count as usual */ }
  if (n.doNotTrack === '1' || window.doNotTrack === '1' || n.globalPrivacyControl) return;

  var id = Math.random().toString(36).slice(2, 12) + Date.now().toString(36).slice(-4);
  var path = location.pathname;
  var q = new URLSearchParams(location.search);

  function send(data) {
    data.i = id;
    data.p = path;
    var body = JSON.stringify(data);
    try {
      if (n.sendBeacon && n.sendBeacon('/_t', body)) return;
    } catch (e) { /* fall through */ }
    try { fetch('/_t', { method: 'POST', body: body, keepalive: true, credentials: 'omit' }); } catch (e) { /* ignore */ }
  }

  /* Lets other scripts on the page (the pop-up) report an event; absent when counting is off */
  window.dnamoTrack = function (data) { send(data); };

  send({ t: 'v', r: document.referrer || '', u: q.get('utm_source') || '', k: q.get('utm_campaign') || '', w: window.innerWidth || 0 });

  /* How long the page was actually in view, and how far down it was read */
  var shown = document.visibilityState !== 'hidden' ? Date.now() : 0;
  var active = 0;
  var deepest = 0;
  var sent = false;
  function depth() {
    var doc = document.documentElement;
    var total = Math.max(doc.scrollHeight, 1);
    var pct = Math.round(((window.pageYOffset || doc.scrollTop || 0) + window.innerHeight) / total * 100);
    if (pct > deepest) deepest = Math.min(pct, 100);
  }
  window.addEventListener('scroll', depth, { passive: true });
  depth();
  function leave() {
    if (shown) { active += Date.now() - shown; shown = 0; }
    if (sent || active < 500) return;
    sent = true;
    send({ t: 'l', d: Math.round(active / 1000), s: deepest });
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') leave();
    else { shown = Date.now(); sent = false; }   /* time keeps adding up; the latest report wins */
  });
  window.addEventListener('pagehide', leave);

  /* Clicks on links that matter. Ordinary links between pages are not reported. */
  var REGISTER = /regist|sign.?up|tryout|apply|enrol|donat|join|zeffy|ticket|waiver/i;
  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a) return;
    var href = a.getAttribute('href') || '';
    var text = (a.getAttribute('aria-label') || a.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    var label = '';
    var target = '';
    if (/^tel:/i.test(href)) { label = 'phone'; target = href.slice(4, 24); }
    else if (/^mailto:/i.test(href)) { label = 'email'; target = href.slice(7).split('?')[0].slice(0, 60); }
    else {
      var u;
      try { u = new URL(a.href, location.href); } catch (err) { return; }
      var external = u.hostname !== location.hostname;
      target = u.hostname + (external ? u.pathname : u.pathname + u.hash).slice(0, 120);
      if (REGISTER.test(text) || REGISTER.test(u.href)) label = 'register';
      else if (external) label = 'outbound';
      else if (/\.(pdf|docx?|xlsx?)$/i.test(u.pathname)) label = 'download';
    }
    if (label) send({ t: 'c', l: label, x: text, h: target });
  }, true);
})();
