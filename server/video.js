// What the home page's background video needs to know to fill the screen: its shape.
//
// A video player shows the picture at the video's own shape. To cover the whole hero
// (like a background photo does) the player must be sized to that shape, so a
// Vimeo video's width and height are asked of Vimeo once and kept for a week.
// 0 means "unknown": the page then assumes a widescreen (16:9) video, or a tall one for phones.
import { now } from './time.js';

const KEEP = 7 * 86400;      // a known shape is kept this long
const RETRY = 600;           // after a failed look-up, wait this long before asking again

// "https://vimeo.com/123456789" or an unlisted "https://vimeo.com/123456789/abcdef1234"
export function vimeo(url) {
  const m = String(url || '').match(/^https:\/\/(?:www\.|player\.)?vimeo\.com\/(?:video\/)?(\d+)(?:\/([0-9a-f]{6,20}))?/i);
  return m ? { id: m[1], hash: m[2] || '' } : null;
}

const parse = (s) => { try { return JSON.parse(s); } catch (e) { return null; } };

// Width divided by height, or 0 when it is not known.
export async function videoRatio(env, siteId, url) {
  if (/^https:\/\/(?:www\.|m\.)?youtube\.com\/shorts\//i.test(url)) return 0.5625;
  const v = vimeo(url);
  if (!v) return 0;
  const key = 'vimeo:' + v.id + v.hash;
  const row = await env.DB.prepare('SELECT value, updated_at FROM settings WHERE site_id = ? AND key = ?').bind(siteId, key).first();
  const kept = row && parse(row.value);
  if (kept && typeof kept.r === 'number' && now() - row.updated_at < (kept.r ? KEEP : RETRY)) return kept.r;

  let r = 0;
  try {
    const page = 'https://vimeo.com/' + v.id + (v.hash ? '/' + v.hash : '');
    const res = await fetch('https://vimeo.com/api/oembed.json?url=' + encodeURIComponent(page), { headers: { Accept: 'application/json' } });
    const d = await res.json();
    if (res.ok && d.width > 0 && d.height > 0) r = Math.round((d.width / d.height) * 1000) / 1000;
    if (r < 0.2 || r > 5) r = 0;
  } catch (e) { /* unknown for now */ }
  await env.DB.prepare(
    `INSERT INTO settings (site_id, key, value, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT (site_id, key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`)
    .bind(siteId, key, JSON.stringify({ r }), now()).run();
  return r;
}
