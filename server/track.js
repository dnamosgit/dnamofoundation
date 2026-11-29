// Visitor activity for the sites, collected by ourselves (no cookies, no third party).
//  - /t.js is a small script every public page loads. It reports page views, clicks on
//    links that matter (Register, outbound, phone, email) and how long a page was read.
//  - POST /_t receives those reports and stores them in the shared database.
//
// What is and is not kept:
//  - No IP address and no cookie is stored. To count a visitor once a day, a hash of
//    (today's random salt + address + browser) is kept. The salt is thrown away after
//    a day, so yesterday's hashes can never be matched to anyone again.
//  - The city comes from Cloudflare's own location lookup, at city level only.
//  - Browsers that send Do Not Track or Global Privacy Control are not counted, and
//    neither are known robots.
// This file is shared by both projects and must be identical in both (FC is the master).
import { now } from './time.js';

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const BOTS = /bot|crawl|spider|slurp|preview|headless|lighthouse|monitor|uptime|curl|wget|python|axios|java\/|go-http|facebookexternalhit|embedly|pingdom/i;
const SEARCH = { 'google': 'google', 'bing': 'bing', 'duckduckgo': 'duckduckgo', 'yahoo': 'yahoo', 'ecosia': 'ecosia', 'brave': 'brave' };
const SOCIAL = { 'facebook': 'facebook', 'instagram': 'instagram', 'youtube': 'youtube', 'tiktok': 'tiktok', 'linkedin': 'linkedin', 'reddit': 'reddit', 't.co': 'x', 'twitter': 'x', 'x.com': 'x', 'whatsapp': 'whatsapp', 'l.messenger': 'facebook' };
const MAX_BODY = 2000;
const MAX_PER_MINUTE = 40;          // events from one visitor, to keep a misbehaving script from filling the database
const KEEP_DAYS = 800;              // events older than this are deleted

const day = (t) => new Date(t * 1000).toISOString().slice(0, 10);
const str = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f]/g, '').trim().slice(0, n) : '');

function hostOf(value) {
  try { return new URL(value).hostname.replace(/^www\./, '').toLowerCase().slice(0, 100); } catch (e) { return ''; }
}

// Where a visit came from: a campaign tag on the link, else the referring site, else direct.
function sourceOf(ref, utm, ownHost) {
  if (utm) return utm.toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 40) || 'campaign';
  const host = hostOf(ref);
  if (!host) return 'direct';
  if (host === ownHost.replace(/^www\./, '')) return 'internal';
  for (const [k, v] of Object.entries(SEARCH)) if (host.includes(k)) return v;
  for (const [k, v] of Object.entries(SOCIAL)) if (host === k || host.includes(k)) return v;
  return host;
}

const browserOf = (ua) => (/edg\//i.test(ua) ? 'edge' : /opr\/|opera/i.test(ua) ? 'opera' : /firefox|fxios/i.test(ua) ? 'firefox'
  : /chrome|crios/i.test(ua) ? 'chrome' : /safari/i.test(ua) ? 'safari' : 'other');
const deviceOf = (w) => (w > 0 && w < 768 ? 'phone' : w > 0 && w < 1100 ? 'tablet' : 'desktop');

// Today's random salt, made on first use. Older salts are deleted.
async function saltFor(env, t) {
  const d = day(t);
  let row = await env.DB.prepare('SELECT salt FROM analytics_salt WHERE day = ?').bind(d).first();
  if (!row) {
    const salt = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
    await env.DB.batch([
      env.DB.prepare('INSERT OR IGNORE INTO analytics_salt (day, salt) VALUES (?, ?)').bind(d, salt),
      env.DB.prepare('DELETE FROM analytics_salt WHERE day < ?').bind(d),
    ]);
    row = await env.DB.prepare('SELECT salt FROM analytics_salt WHERE day = ?').bind(d).first();
  }
  return row.salt;
}

// POST /_t. Always answers 204: the page never needs to know how it went.
export async function handleTrack(context, siteId) {
  const { request, env } = context;
  const quiet = new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  try {
    if (!env.DB || !siteId) return quiet;
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');
    if (origin && hostOf(origin) !== url.hostname.replace(/^www\./, '')) return quiet;
    if (Number(request.headers.get('Content-Length') || 0) > MAX_BODY) return quiet;
    const ua = request.headers.get('User-Agent') || '';
    if (!ua || BOTS.test(ua)) return quiet;
    if (request.headers.get('DNT') === '1' || request.headers.get('Sec-GPC') === '1') return quiet;
    const raw = (await request.text()).slice(0, MAX_BODY);
    let b;
    try { b = JSON.parse(raw); } catch (e) { return quiet; }
    if (!b || typeof b !== 'object') return quiet;
    const type = { v: 'view', c: 'click', l: 'leave' }[b.t];
    if (!type) return quiet;
    const path = str(b.p, 200);
    if (!path.startsWith('/')) return quiet;

    context.waitUntil(store(env, request, url, siteId, ua, type, path, b).catch((e) => console.error('track', e)));
  } catch (e) {
    console.error('track', e);
  }
  return quiet;
}

async function store(env, request, url, siteId, ua, type, path, b) {
  const t = now();
  const ip = request.headers.get('CF-Connecting-IP') || '';
  const vid = (await sha256((await saltFor(env, t)) + '|' + ip + '|' + ua)).slice(0, 16);
  const recent = (await env.DB.prepare('SELECT COUNT(*) AS n FROM analytics_events WHERE vid = ? AND at > ?').bind(vid, t - 60).first()).n;
  if (recent >= MAX_PER_MINUTE) return;

  const cf = request.cf || {};
  const pid = str(b.i, 24).replace(/[^a-z0-9]/gi, '');
  const row = { at: t, site: siteId, type, pid, vid, path };
  if (type === 'view') {
    Object.assign(row, {
      src: sourceOf(str(b.r, 300), str(b.u, 60), url.hostname), ref: hostOf(str(b.r, 300)), campaign: str(b.k, 60),
      device: deviceOf(Number(b.w) || 0), browser: browserOf(ua),
      country: str(cf.country, 2), region: str(cf.region, 60), city: str(cf.city, 60),
    });
  } else if (type === 'click') {
    row.label = str(b.l, 20);
    row.text = str(b.x, 80);
    row.target = str(b.h, 160);
  } else {
    row.dur = Math.max(0, Math.min(Math.round(Number(b.d) || 0), 3600));
    row.scroll = Math.max(0, Math.min(Math.round(Number(b.s) || 0), 100));
  }
  await env.DB.prepare(
    `INSERT INTO analytics_events (at, site_id, type, pid, vid, path, src, ref, campaign, device, browser, country, region, city, label, text, target, dur, scroll)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(row.at, row.site, row.type, row.pid || null, row.vid, row.path, row.src ?? null, row.ref ?? null, row.campaign ?? null, row.device ?? null,
      row.browser ?? null, row.country ?? null, row.region ?? null, row.city ?? null, row.label ?? null, row.text ?? null, row.target ?? null,
      row.dur ?? null, row.scroll ?? null).run();
  // Now and then, remove what is too old (about one write in 200)
  if (Math.random() < 0.005) await env.DB.prepare('DELETE FROM analytics_events WHERE at < ?').bind(t - KEEP_DAYS * 86400).run();
}

// Adds the tracking script to a page that is about to be sent (full pages only)
export function withTracker(response) {
  if (response.status !== 200 || !(response.headers.get('Content-Type') || '').includes('text/html')) return response;
  return new HTMLRewriter().on('body', { element(el) { el.append('<script src="/t.js" defer></script>', { html: true }); } }).transform(response);
}
