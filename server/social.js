// The Social media screen: how the Instagram gallery is doing, and what the signed-in person changed lately.
import { savedContent } from './content.js';

const parse = (s) => { try { return JSON.parse(s); } catch (e) { return null; } };

// Where the site's gallery gets its photos from, and how fresh the latest Instagram posts are.
export async function socialStatus(env, site, tpl) {
  if (site.kind !== 'full' || site.template !== 'club') return { gallery: false };
  const saved = await savedContent(env, site.id, tpl);
  let source = 'photos';
  let feed = '';
  for (const v of Object.values(saved)) {
    if (v && typeof v === 'object' && 'gallerySource' in v) { source = v.gallerySource === 'instagram' ? 'instagram' : 'photos'; feed = v.galleryFeed || ''; }
  }
  const rows = (await env.DB.prepare("SELECT key, value, updated_at FROM settings WHERE site_id = ? AND key IN ('instagram:feed', 'instagram:api')").bind(site.id).all()).results;
  const want = feed ? 'instagram:feed' : 'instagram:api';
  const row = rows.find((r) => r.key === want) || null;
  const kept = row && parse(row.value);
  const posts = kept && Array.isArray(kept.posts) ? kept.posts : [];
  return {
    gallery: true, source, feed, connected: posts.length > 0, count: posts.length,
    checkedAt: row ? row.updated_at : null,
    sample: posts.slice(0, 6).map((p) => ({ img: p.img, href: p.href })),
    method: feed ? 'a Behold feed' : 'the Instagram connection',
  };
}
