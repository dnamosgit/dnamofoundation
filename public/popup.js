/* Dnamo pop-ups. Loaded only on pages that have a live pop-up.
   A pop-up is a small card that slides in at the bottom right corner. It never
   covers the page or blocks it: visitors can keep reading and close it when they like.
   Two shapes: a tall card with the photo on top, or a low, wide card with the photo at the side.
   Self-contained: brings its own styles, so it looks the same on any page.
   All text is placed with textContent, so pop-up text can never inject markup. */
(function () {
  'use strict';

  var CSS = '' +
    '.dnp-card{position:fixed;right:76px;bottom:20px;z-index:2147483000;box-sizing:border-box;width:330px;max-width:calc(100vw - 24px);max-height:calc(100vh - 40px);max-height:calc(100dvh - 40px);overflow:auto;background:#fff;color:#111;border:1px solid #e3e3e3;border-radius:16px;box-shadow:0 16px 44px rgba(0,0,0,.2);font:400 13.5px/1.55 Inter,system-ui,-apple-system,"Segoe UI",sans-serif;text-align:left;opacity:0;transform:translateY(18px);transition:opacity .35s ease,transform .35s ease}' +
    '.dnp-card.dnp-in{opacity:1;transform:none}' +
    '.dnp-card *{box-sizing:border-box}' +
    '.dnp-img{display:block;width:100%;aspect-ratio:16/9;object-fit:cover;background:#eee}' +
    '.dnp-body{padding:14px 18px 18px;border-top:3px solid #eb2323}' +
    '.dnp-title{margin:0 26px 6px 0;font:700 21px/1.05 "Barlow Condensed","Arial Narrow",Arial,sans-serif;text-transform:uppercase;letter-spacing:.02em;color:#000}' +
    '.dnp-img + .dnp-body .dnp-title{margin-right:0}' +
    '.dnp-text{margin:0 0 6px;color:#444}' +
    '.dnp-text:last-of-type{margin-bottom:0}' +
    '.dnp-btn{display:inline-flex;align-items:center;justify-content:center;min-height:34px;margin-top:12px;padding:7px 16px;border-radius:999px;background:#eb2323;color:#fff;font:600 11.5px/1 Inter,system-ui,sans-serif;text-transform:uppercase;letter-spacing:.08em;text-decoration:none;transition:background-color .2s ease}' +
    '.dnp-btn:hover,.dnp-btn:focus-visible{background:#c81a1a;color:#fff}' +
    '.dnp-x{position:absolute;top:8px;right:8px;width:26px;height:26px;padding:0;border:0;border-radius:50%;background:rgba(255,255,255,.94);color:#444;cursor:pointer;display:flex;align-items:center;justify-content:center;box-shadow:0 1px 3px rgba(0,0,0,.18)}' +
    '.dnp-x::before{content:"";position:absolute;inset:-8px}' +
    '.dnp-x:hover{background:#000;color:#fff}' +
    '.dnp-x svg{width:10px;height:10px}' +
    '.dnp-card :focus-visible{outline:2px solid #eb2323;outline-offset:2px}' +
    '.dnp-note{margin:0;padding:6px 18px;background:#111;color:#fff;font:600 10.5px/1.4 Inter,system-ui,sans-serif;letter-spacing:.1em;text-transform:uppercase}' +
    '.dnp-label{display:flex;align-items:center;gap:8px;margin:0 26px 6px 0;font:italic 600 10.5px/1.3 Inter,system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#111}' +
    '.dnp-label::before{content:"";flex:none;width:7px;height:7px;background:#eb2323}' +
    '.dnp-label + .dnp-title{margin-right:0}' +
    '.dnp-wide{display:grid;grid-template-columns:minmax(0,1fr) 38%;width:500px;right:112px;border-radius:0}' +
    '.dnp-wide .dnp-note{grid-column:1/-1}' +
    '.dnp-wide .dnp-x{top:8px;right:8px;border-radius:0}' +
    '.dnp-main{order:1;display:flex;flex-direction:column;min-width:0;border-left:3px solid #eb2323}' +
    '.dnp-head{display:flex;align-items:center;justify-content:flex-start;gap:9px;margin:0;padding:10px 16px;background:transparent;color:#85857f;font:500 10.5px/1.2 Inter,system-ui,sans-serif;letter-spacing:.14em;text-transform:uppercase}' +
    '.dnp-wide.dnp-pinned{position:absolute;z-index:3;top:100px;right:20px;bottom:auto;width:min(500px,calc(100% - 40px))}' +
    '@media (min-width:1100px){.dnp-wide.dnp-pinned{top:auto;bottom:104px;right:104px;width:500px}}' +
    '.dnp-dot{position:relative;flex:none;width:8px;height:8px;border-radius:0;background:#ff3b30;animation:dnp-ping 1.8s ease-out infinite}' +
    '@keyframes dnp-ping{0%{box-shadow:0 0 0 0 rgba(255,59,48,.65)}70%{box-shadow:0 0 0 8px rgba(255,59,48,0)}100%{box-shadow:0 0 0 0 rgba(255,59,48,0)}}' +
    '.dnp-wide .dnp-img{order:2;width:100%;height:100%;min-height:210px;aspect-ratio:auto}' +
    '.dnp-wide .dnp-body{flex:1;display:flex;flex-direction:column;justify-content:center;align-items:stretch;text-align:left;padding:18px 18px 20px;border-top:0}' +
    '.dnp-wide .dnp-title{font-size:21px;margin-right:0;text-align:left}' +
    '.dnp-wide .dnp-text{font-size:12.5px;line-height:1.55;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:6;overflow:hidden}' +
    '.dnp-wide .dnp-btn{align-self:flex-start;width:auto;min-height:32px;margin-top:12px;padding:8px 16px;border-radius:0;background:#eb2323;color:#fff;font-size:11.5px;box-shadow:0 2px 0 #a51414;transition:background-color .2s ease,transform .1s ease,box-shadow .1s ease}' +
    '.dnp-wide .dnp-btn:hover,.dnp-wide .dnp-btn:focus-visible{background:#c81a1a;color:#fff;text-decoration:none}' +
    '.dnp-wide .dnp-btn:active{transform:translateY(2px);box-shadow:none}' +
    '.dnp-wide:not(:has(.dnp-img)){display:block;width:360px}' +
    '.dnp-strip{padding:16px 12px 6px;background:#0b0b0b}' +
    '.dnp-wide.dnp-pinned.dnp-below{position:relative;left:auto;right:auto;top:auto;bottom:auto;width:auto;max-width:640px;margin:0 auto;z-index:auto}' +
    '@media (max-width:600px){.dnp-card,.dnp-wide{left:12px;right:12px;bottom:12px;width:auto;max-width:none}.dnp-wide.dnp-pinned{left:12px;right:12px;top:92px;bottom:auto;width:auto}.dnp-wide .dnp-img{min-height:0}.dnp-wide .dnp-text{-webkit-line-clamp:3}.dnp-wide{grid-template-columns:minmax(0,1fr) 34%}.dnp-head{padding:7px 12px;font-size:9.5px}.dnp-wide .dnp-body{padding:10px 12px 10px}.dnp-wide .dnp-title{font-size:17px;margin-bottom:4px}.dnp-wide .dnp-text{font-size:11.5px;line-height:1.4}.dnp-wide .dnp-btn{min-height:28px;margin-top:8px;padding:6px 13px;font-size:10.5px}.dnp-pips{padding:0 12px 9px}.dnp-strip{padding:12px 12px 4px}}' +
    '.dnp-pips{display:flex;align-items:center;gap:8px;padding:2px 18px 14px}' +
    '.dnp-pip{position:relative;width:8px;height:8px;margin:0;padding:0;border:0;border-radius:50%;background:#c4c4c4;cursor:pointer;transition:background-color .2s ease,transform .2s ease}' +
    '.dnp-pip::before{content:"";position:absolute;inset:-7px}' +
    '.dnp-pip:hover{background:#8c8c8c}' +
    '.dnp-pip[aria-current="true"]{background:#eb2323;transform:scale(1.25)}' +
    '@keyframes dnp-fade{from{opacity:0}to{opacity:1}}' +
    '.dnp-main,.dnp-card>.dnp-img,.dnp-card>.dnp-body{animation:dnp-fade .45s ease}' +
    '@media (prefers-reduced-motion:reduce){.dnp-card{transition:none}.dnp-dot{animation:none}.dnp-main,.dnp-card>.dnp-img,.dnp-card>.dnp-body{animation:none}}';

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }

  var open = null;   // closes the pop-up that is showing

  /* Show a pop-up, or several that are live at the same time: opts.items is the whole set, all in the shape of the
     first. With more than one, small circles appear and the card moves to the next one every 5 seconds (it waits
     while the pointer is on it); with just one, nothing extra is drawn.
     opts.preview adds a "Preview" strip and keeps the button from leaving the page. */
  function show(first, opts) {
    opts = opts || {};
    var items = opts.items && opts.items.length ? opts.items : [first];
    var many = items.length > 1;
    if (open) open();
    if (!document.getElementById('dnp-css')) {
      var st = el('style');
      st.id = 'dnp-css';
      st.textContent = CSS;
      document.head.appendChild(st);
    }

    var wide = first.layout === 'wide';
    var card = el('aside', 'dnp-card' + (wide ? ' dnp-wide' : ''));
    card.setAttribute('role', 'region');
    card.setAttribute('aria-label', 'Announcement');

    /* On the Dnamo FC home page the wide card is part of the hero: it sits over the hero, scrolls away with it
       and has no close button. On every other page it floats in the corner and can be closed. */
    var pin = wide && !opts.preview ? document.querySelector('.hero2') : null;
    if (pin) card.classList.add('dnp-pinned');
    /* Where the card sits on the home page is worked out by arrange() below: on a computer it is lined up with the
       top of the headline; on a phone or tablet, or where there is no room, it sits just below the hero instead */
    var below = false, strip = null;
    if (opts.preview) card.appendChild(el('p', 'dnp-note', 'Preview'));

    var x = el('button', 'dnp-x');
    x.type = 'button';
    x.setAttribute('aria-label', 'Close announcement');
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2.2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('aria-hidden', 'true');
    var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M3 3l10 10M13 3L3 13');
    svg.appendChild(path);
    x.appendChild(svg);
    if (!pin) card.appendChild(x);

    var cur = 0, minH = 0, timer = null, hold = false;
    /* Counted by the site's own visitor counting (t.js) when it is there: how often a pop-up is shown and its button clicked. Never in a preview. */
    var counted = {};
    function track(kind, p) {
      if (opts.preview || !window.dnamoTrack) return;
      try { window.dnamoTrack({ t: 'c', l: kind, x: p.title || '', h: String(p.id || '') }); } catch (e) { /* counting must never break the pop-up */ }
    }

    /* Draw the content of one pop-up: its notification bar, photo, text, button and, for a set, the circles */
    function fill(i) {
      var p = items[i];
      [].slice.call(card.children).forEach(function (c) { if (c !== x && c.className !== 'dnp-note') c.remove(); });
      /* The bar and the text share one column; the photo runs the full height of the card beside it */
      var holder = card;
      if (wide) {
        holder = el('div', 'dnp-main');
        var head = el('div', 'dnp-head');
        head.appendChild(el('span', 'dnp-dot'));
        head.appendChild(el('span', '', p.label || 'Upcoming event'));
        holder.appendChild(head);
        card.appendChild(holder);
      }
      if (p.image) {
        var img = el('img', 'dnp-img');
        img.src = p.image;
        img.alt = '';
        card.appendChild(img);
      }
      var body = el('div', 'dnp-body');
      if (p.label && !wide) body.appendChild(el('p', 'dnp-label', p.label));
      body.appendChild(el('h2', 'dnp-title', p.title));
      String(p.text || '').split(/\n+/).forEach(function (line) {
        if (line.trim()) body.appendChild(el('p', 'dnp-text', line.trim()));
      });
      if (p.button && p.button.label) {
        var a = el('a', 'dnp-btn', p.button.label);
        a.href = p.button.href;
        if (/^https?:/i.test(p.button.href)) { a.target = '_blank'; a.rel = 'noopener'; }
        a.addEventListener('click', function () { track('popup_click', p); });
        if (opts.preview) a.addEventListener('click', function (e) { e.preventDefault(); });
        else if (!pin) a.addEventListener('click', function () { close(); });
        body.appendChild(a);
      }
      holder.appendChild(body);
      if (!counted[i]) { counted[i] = 1; track('popup_view', p); }
      if (many) {
        var pips = el('div', 'dnp-pips');
        items.forEach(function (q, k) {
          var b = el('button', 'dnp-pip');
          b.type = 'button';
          b.setAttribute('aria-label', 'Announcement ' + (k + 1) + ' of ' + items.length);
          if (k === i) b.setAttribute('aria-current', 'true');
          b.addEventListener('click', function () { go(k); schedule(); });
          pips.appendChild(b);
        });
        holder.appendChild(pips);
      }
    }
    function go(i) {
      cur = i;
      if (!pin && !opts.preview) mark(items[i]);
      fill(i);
      // The card never gets shorter than its tallest pop-up so far, so it does not jump about as it changes
      if (card.isConnected) {
        var h = card.offsetHeight;
        if (h > minH) minH = h;
        card.style.minHeight = minH + 'px';
      }
    }
    var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    function schedule() {
      clearInterval(timer);
      timer = null;
      if (!many || still) return;
      timer = setInterval(function () {
        if (hold || document.hidden) return;
        go((cur + 1) % items.length);
      }, 5000);
    }
    card.addEventListener('mouseenter', function () { hold = true; });
    card.addEventListener('mouseleave', function () { hold = false; });
    card.addEventListener('focusin', function () { hold = true; });
    card.addEventListener('focusout', function () { hold = false; });

    function close() {
      if (open !== close) return;
      open = null;
      clearInterval(timer);
      document.removeEventListener('keydown', keys);
      card.remove();
    }
    function keys(e) { if (e.key === 'Escape') close(); }
    x.addEventListener('click', close);
    if (!pin) document.addEventListener('keydown', keys);

    /* The home page card: on a computer its top edge is level with the top of the headline ("Dnamo Football Club") and
       never higher, on the right of the hero, beside the headline and not over it. It is measured from the page, so it
       holds at every window size. With no room beside the headline (narrow or short windows), or on a phone or tablet,
       it sits just below the hero. */
    function arrange() {
      if (!pin) return;
      var heroBox = pin.getBoundingClientRect();
      var wantBelow = window.matchMedia('(max-width: 1099px)').matches;
      var top = 0, right = 104, width = 500;
      if (!wantBelow) {
        var h1 = pin.querySelector('h1');
        if (!h1) {
          wantBelow = true;
        } else {
          var range = document.createRange();
          range.selectNodeContents(h1);
          var lines = range.getClientRects();
          var textRight = range.getBoundingClientRect().right - heroBox.left;
          // The top of the headline's capital letters, inside the hero. It comes from the layout (not from where the
          // headline is drawn right now, which changes for a moment while it slides in): the line's baseline, found with
          // a zero-size marker, minus the height of a capital letter in the headline's font.
          var marker = document.createElement('span');
          marker.style.cssText = 'display:inline-block;width:0;height:0';
          h1.insertBefore(marker, h1.firstChild);
          var off = 0, node = marker;
          while (node && node !== pin) { off += node.offsetTop; node = node.offsetParent; }
          h1.removeChild(marker);
          var capHeight = 0;
          try {
            var ctx = document.createElement('canvas').getContext('2d');
            ctx.font = getComputedStyle(h1).font;
            capHeight = ctx.measureText('D').actualBoundingBoxAscent || 0;
          } catch (e) { /* the top of the line is used instead */ }
          top = node === pin ? off - capHeight : (lines.length ? lines[0].top - heroBox.top : h1.getBoundingClientRect().top - heroBox.top);
          var room = function (r) { return heroBox.width - r - textRight - 28; };   // space between headline and card
          if (room(right) < width) right = 40;
          width = Math.min(500, room(right));
          var cardH = card.offsetHeight || 250;
          if (width < 400 || top + cardH > heroBox.height - 16) wantBelow = true;
        }
      }
      if (wantBelow) {
        card.style.top = card.style.right = card.style.width = card.style.bottom = '';
        if (!below) {
          below = true;
          card.classList.add('dnp-below');
          strip = strip || el('div', 'dnp-strip');
          strip.appendChild(card);
          var band = pin.closest('section') || pin;
          band.parentNode.insertBefore(strip, band.nextSibling);
        }
      } else {
        if (below) {
          below = false;
          card.classList.remove('dnp-below');
          pin.appendChild(card);
          if (strip) strip.remove();
        }
        card.style.top = Math.round(top) + 'px';
        card.style.bottom = 'auto';
        card.style.right = right + 'px';
        card.style.width = Math.round(width) + 'px';
      }
    }
    var arrangeTimer = null;
    function rearrange() { clearTimeout(arrangeTimer); arrangeTimer = setTimeout(arrange, 80); }

    open = close;
    (pin || document.body).appendChild(card);
    go(0);
    if (pin) {
      arrange();
      window.addEventListener('resize', rearrange);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(arrange);
      window.addEventListener('load', arrange);
    }
    card.offsetWidth;                 // start the slide from the hidden state
    card.classList.add('dnp-in');
    schedule();
    return close;
  }

  /* Has this visitor already seen this pop-up as often as its setting allows? */
  var KEY = 'dnamoPopup:';
  function seen(p) {
    try {
      if (p.frequency === 'always') return false;
      if (p.frequency === 'session') return !!sessionStorage.getItem(KEY + p.id);
      var at = Number(localStorage.getItem(KEY + p.id) || 0);
      if (!at) return false;
      return p.frequency === 'day' ? Date.now() - at < 86400000 : true;
    } catch (e) { return false; }
  }
  function mark(p) {
    try {
      if (p.frequency === 'session') sessionStorage.setItem(KEY + p.id, '1');
      else if (p.frequency !== 'always') localStorage.setItem(KEY + p.id, String(Date.now()));
    } catch (e) {}
  }

  window.DnamoPopup = { show: show };

  // The pop-ups come with the page, or with the script itself on a site hosted elsewhere.
  var store = document.getElementById('dn-popups');
  var list = Array.isArray(window.DnamoPopups) ? window.DnamoPopups : [];
  if (store) { try { list = JSON.parse(store.textContent) || []; } catch (e) {} }
  var begin = function () {
    // The pop-ups live at the same time form one set (they are cycled by show). On the Dnamo FC home page the wide
    // ones stay with the hero, so they show every time; elsewhere only the ones this visitor has not used up.
    var onHero = !!document.querySelector('.hero2');
    var set = onHero ? list.filter(function (p) { return p.layout === 'wide'; }) : list.filter(function (p) { return !seen(p); });
    // One shape per set: the newest pop-up decides
    if (set.length) set = set.filter(function (p) { return p.layout === set[0].layout; });
    if (!set.length) return;
    var next = set[0];
    var tries = 0, holidayTries = 0;
    (function start() {
      // On phones the site opens with a logo screen; wait for it to clear first.
      var splash = document.querySelector('.splash');
      if (splash && !splash.classList.contains('done') && getComputedStyle(splash).display !== 'none' && tries++ < 30) {
        setTimeout(start, 200);
        return;
      }
      // The holiday popup (holiday.js) goes first; this one waits until it has closed (at most about 15 seconds)
      if (window.dnamoHolidayBusy && holidayTries++ < 75) {
        setTimeout(start, 200);
        return;
      }
      setTimeout(function () {
        if (!onHero && seen(next)) return;   // shown meanwhile in another tab
        show(next, { items: set });
      }, Math.max(0, Number(next.delay) || 0) * 1000 + (tries ? 700 : 400));
    })();
  };
  if (document.body) begin(); else document.addEventListener('DOMContentLoaded', begin);
})();
