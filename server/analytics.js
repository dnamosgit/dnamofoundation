// The numbers behind the Analytics screen, worked out from the events server/track.js stores.
// A "visitor" is one person on one day (the daily hash), so someone who returns on another day counts again.
import { now } from './auth.js';

export const RANGES = [7, 30, 90];

const one = async (env, sql, ...args) => (await env.DB.prepare(sql).bind(...args).first()) || {};
const many = async (env, sql, ...args) => (await env.DB.prepare(sql).bind(...args).all()).results;

// Totals for one stretch of time
export async function totals(env, siteId, from, to) {
  const v = await one(env, `SELECT COUNT(*) AS views, COUNT(DISTINCT vid) AS visitors FROM analytics_events WHERE site_id = ? AND type = 'view' AND at >= ? AND at < ?`, siteId, from, to);
  const c = await one(env, `SELECT COUNT(*) AS clicks, COUNT(DISTINCT vid) AS people FROM analytics_events WHERE site_id = ? AND type = 'click' AND label = 'register' AND at >= ? AND at < ?`, siteId, from, to);
  const d = await one(env, `SELECT AVG(d) AS avg FROM (SELECT MAX(dur) AS d FROM analytics_events WHERE site_id = ? AND type = 'leave' AND at >= ? AND at < ? GROUP BY pid)`, siteId, from, to);
  return { views: v.views || 0, visitors: v.visitors || 0, registerClicks: c.clicks || 0, registerPeople: c.people || 0, readSeconds: Math.round(d.avg || 0) };
}

// How often pop-ups were shown and their button clicked, in one stretch of time
export async function popupTotals(env, siteId, from, to) {
  const r = await one(env, `SELECT COALESCE(SUM(label = 'popup_view'), 0) AS shown, COALESCE(SUM(label = 'popup_click'), 0) AS clicks FROM analytics_events
    WHERE site_id = ? AND type = 'click' AND label IN ('popup_view', 'popup_click') AND at >= ? AND at < ?`, siteId, from, to);
  return { shown: r.shown || 0, clicks: r.clicks || 0 };
}

export async function report(env, siteId, days) {
  const t = now();
  const since = t - days * 86400;
  const before = since - days * 86400;
  const cur = await totals(env, siteId, since, t + 1);
  const prev = await totals(env, siteId, before, since);

  const daily = await many(env, `SELECT strftime('%Y-%m-%d', at, 'unixepoch') AS day, COUNT(*) AS views, COUNT(DISTINCT vid) AS visitors
    FROM analytics_events WHERE site_id = ? AND type = 'view' AND at >= ? GROUP BY day ORDER BY day`, siteId, since);

  const dailyPrev = await many(env, `SELECT strftime('%Y-%m-%d', at, 'unixepoch') AS day, COUNT(DISTINCT vid) AS visitors
    FROM analytics_events WHERE site_id = ? AND type = 'view' AND at >= ? AND at < ? GROUP BY day ORDER BY day`, siteId, before, since);
  const exits = await many(env, `SELECT path, COUNT(*) AS n FROM analytics_events WHERE id IN
    (SELECT MAX(id) FROM analytics_events WHERE site_id = ? AND type = 'view' AND at >= ? GROUP BY vid) GROUP BY path`, siteId, since);
  const pages = await many(env, `SELECT v.path, v.views, v.visitors, r.secs, r.depth FROM
      (SELECT path, COUNT(*) AS views, COUNT(DISTINCT vid) AS visitors FROM analytics_events WHERE site_id = ? AND type = 'view' AND at >= ? GROUP BY path) v
    LEFT JOIN (SELECT path, AVG(d) AS secs, AVG(s) AS depth FROM (SELECT path, MAX(dur) AS d, MAX(scroll) AS s FROM analytics_events WHERE site_id = ? AND type = 'leave' AND at >= ? GROUP BY pid) GROUP BY path) r
      ON r.path = v.path ORDER BY v.views DESC LIMIT 12`, siteId, since, siteId, since);

  for (const p of pages) { const e = exits.find((x) => x.path === p.path); p.exitRate = p.views ? Math.round(((e ? e.n : 0) / p.views) * 100) : 0; }
  const popups = await many(env, `SELECT text AS name, COALESCE(SUM(label = 'popup_view'), 0) AS shown, COALESCE(SUM(label = 'popup_click'), 0) AS clicks
    FROM analytics_events WHERE site_id = ? AND type = 'click' AND label IN ('popup_view', 'popup_click') AND at >= ? GROUP BY text ORDER BY shown DESC LIMIT 10`, siteId, since);
  const stored = await one(env, 'SELECT COUNT(*) AS n, MIN(at) AS since FROM analytics_events WHERE site_id = ?', siteId);
  const tryouts = (await one(env, `SELECT COUNT(DISTINCT vid) AS n FROM analytics_events WHERE site_id = ? AND type = 'view' AND at >= ? AND path LIKE '%tryout%'`, siteId, since)).n || 0;
  const sources = await many(env, `SELECT src, COUNT(*) AS n FROM analytics_events WHERE site_id = ? AND type = 'view' AND at >= ? AND src IS NOT NULL AND src <> 'internal'
    GROUP BY src ORDER BY n DESC LIMIT 8`, siteId, since);
  const devices = await many(env, `SELECT device, COUNT(*) AS n FROM analytics_events WHERE site_id = ? AND type = 'view' AND at >= ? AND device IS NOT NULL GROUP BY device ORDER BY n DESC`, siteId, since);
  const places = await many(env, `SELECT country, region, city, COUNT(DISTINCT vid) AS n FROM analytics_events WHERE site_id = ? AND type = 'view' AND at >= ? AND city <> ''
    GROUP BY country, region, city ORDER BY n DESC LIMIT 8`, siteId, since);
  const clicks = await many(env, `SELECT label, text, target, COUNT(*) AS n FROM analytics_events WHERE site_id = ? AND type = 'click' AND at >= ?
    GROUP BY label, text, target ORDER BY n DESC LIMIT 10`, siteId, since);
  const phoneRead = await one(env, `SELECT AVG(d) AS avg FROM (SELECT MAX(l.dur) AS d FROM analytics_events l JOIN analytics_events v ON v.pid = l.pid AND v.type = 'view'
    WHERE l.site_id = ? AND l.type = 'leave' AND l.at >= ? AND v.device = 'phone' GROUP BY l.pid)`, siteId, since);
  const deskRead = await one(env, `SELECT AVG(d) AS avg FROM (SELECT MAX(l.dur) AS d FROM analytics_events l JOIN analytics_events v ON v.pid = l.pid AND v.type = 'view'
    WHERE l.site_id = ? AND l.type = 'leave' AND l.at >= ? AND v.device = 'desktop' GROUP BY l.pid)`, siteId, since);

  // The steps from arriving to clicking Register
  const engaged = (await one(env, `SELECT COUNT(*) AS n FROM (SELECT vid FROM analytics_events WHERE site_id = ? AND at >= ? AND type IN ('view', 'leave')
    GROUP BY vid HAVING SUM(type = 'view') >= 2 OR MAX(CASE WHEN type = 'leave' THEN dur END) >= 30)`, siteId, since)).n || 0;
  const funnel = [
    { step: 'Visited the site', n: cur.visitors },
    { step: 'Looked around (2 pages or 30 seconds)', n: Math.min(engaged, cur.visitors) },
    { step: 'Opened the Tryouts page', n: Math.min(tryouts, cur.visitors) },
    { step: 'Clicked Register', n: Math.min(cur.registerPeople, cur.visitors) },
  ];

  const data = { days, since, totals: cur, previous: prev, daily, dailyPrev, popups, storage: { events: stored.n || 0, since: stored.since || null }, pages, sources, devices, places, clicks, funnel,
    phoneSeconds: Math.round(phoneRead.avg || 0), desktopSeconds: Math.round(deskRead.avg || 0) };
  data.tips = suggestions(data);
  return data;
}

const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);

// Plain-language things worth acting on. Each says what was seen and what to try.
export function suggestions(d) {
  const tips = [];
  const t = d.totals;
  if (t.views < 30) {
    tips.push({ tag: 'Data', text: 'There is not much data yet, so the numbers below can swing a lot. Suggestions get more useful after a few weeks of visits.' });
    return tips;
  }
  const rate = pct(t.registerPeople, t.visitors);
  if (t.registerClicks === 0) {
    tips.push({ tag: 'Conversion', text: 'Nobody has clicked a Register link in this period. Check that the main Register button is easy to see at the top of the Tryouts page, and that its link works.' });
  } else if (rate < 4) {
    tips.push({ tag: 'Conversion', text: `Only ${rate}% of visitors click Register. Try moving the button higher, shortening the intro on the Tryouts page, and repeating the button after the fees.` });
  }
  const slow = d.pages.filter((p) => p.views >= 15 && p.secs != null && p.secs < 12 && p.path !== '/')[0];
  if (slow) tips.push({ tag: 'Content', text: `People leave ${slow.path} after about ${Math.round(slow.secs)} seconds. Put the most important line and a button at the very top, and cut the rest.` });
  const shallow = d.pages.filter((p) => p.views >= 15 && p.depth != null && p.depth < 40)[0];
  if (shallow) tips.push({ tag: 'Content', text: `Most readers of ${shallow.path} never scroll past the top (on average ${Math.round(shallow.depth)}% of the page is seen). Move what matters most higher up.` });
  const phones = d.devices.find((x) => x.device === 'phone');
  const deviceTotal = d.devices.reduce((s, x) => s + x.n, 0);
  if (phones && pct(phones.n, deviceTotal) >= 55) {
    const worse = d.phoneSeconds && d.desktopSeconds && d.phoneSeconds < d.desktopSeconds * 0.6;
    tips.push({ tag: 'Mobile', text: `${pct(phones.n, deviceTotal)}% of visits are on phones` + (worse ? ', and they read for much less time than on a computer. Check the long pages (fees, tryouts) on a phone and split them into short sections.' : '. Check your busiest pages on a phone before anything else.') });
  }
  const srcTotal = d.sources.reduce((s, x) => s + x.n, 0);
  const top = d.sources[0];
  if (top && srcTotal >= 30 && pct(top.n, srcTotal) >= 70) tips.push({ tag: 'Sources', text: `${pct(top.n, srcTotal)}% of visits come from one place (${top.src}). Share the site in a second place too, such as the club Instagram bio and team group chats.` });
  const search = d.sources.filter((x) => ['google', 'bing', 'duckduckgo', 'yahoo', 'ecosia', 'brave'].includes(x.src)).reduce((s, x) => s + x.n, 0);
  if (srcTotal >= 60 && pct(search, srcTotal) < 10) tips.push({ tag: 'Search', text: 'Very few visits come from search engines. Connect Google Search Console to see what people search for, and add the club to your Google Business Profile.' });
  const direct = d.sources.find((x) => x.src === 'direct');
  if (direct && srcTotal >= 60 && pct(direct.n, srcTotal) >= 50) tips.push({ tag: 'Sources', text: 'Half of visits have no known source. Add ?utm_source=instagram (or the place name) to links you post, so you can see which posts bring people.' });
  if (prevDrop(t.visitors, d.previous.visitors)) tips.push({ tag: 'Trend', text: `Visitors are down ${prevDrop(t.visitors, d.previous.visitors)}% compared with the previous ${d.days} days. Think about what changed: a campaign that ended, or a page that moved.` });
  return tips;
}

function prevDrop(now_, before) {
  if (before < 30 || now_ >= before) return 0;
  const drop = Math.round(((before - now_) / before) * 100);
  return drop >= 20 ? drop : 0;
}

// The report as a spreadsheet file
export async function reportCsv(env, siteId, days) {
  const d = await report(env, siteId, days);
  const cell = (v) => {
    let x = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(x)) x = "'" + x;
    return '"' + x.replace(/"/g, '""') + '"';
  };
  const lines = [];
  const add = (...row) => lines.push(row.map(cell).join(','));
  add('Dnamo analytics', `Last ${days} days`);
  add();
  add('Visitors', d.totals.visitors); add('Page views', d.totals.views); add('Register clicks', d.totals.registerClicks); add('Average seconds on a page', d.totals.readSeconds);
  add(); add('Day (UTC)', 'Page views', 'Visitors'); for (const r of d.daily) add(r.day, r.views, r.visitors);
  add(); add('Page', 'Views', 'Visitors', 'Average seconds', 'Percent who left here'); for (const p of d.pages) add(p.path, p.views, p.visitors, Math.round(p.secs || 0), p.exitRate);
  add(); add('Source', 'Views'); for (const r of d.sources) add(r.src, r.n);
  add(); add('Pop-up', 'Shown', 'Clicks'); for (const r of d.popups) add(r.name, r.shown, r.clicks);
  add(); add('Link', 'Kind', 'Clicks'); for (const r of d.clicks) add(r.text || r.target, r.label, r.n);
  return lines.join('\r\n') + '\r\n';
}
