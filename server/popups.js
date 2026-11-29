// Pop-ups: announcements shown over a page to visitors.
import { now } from './auth.js';
import { href, image, list, multiline, obj, text } from './valid.js';

const MAX_PER_SITE = 20;
const MAX_SHOWN = 5;          // at most this many are sent to a page; the visitor sees one

// Pages a pop-up can be limited to on the Foundation site (other sites bring their own list)
export const POPUP_PAGES = [
  { file: 'index.html', label: 'Home' },
  { file: 'board.html', label: 'Board' },
  { file: 'initiatives.html', label: 'Our Initiatives' },
  { file: 'scholarships.html', label: 'Scholarships' },
  { file: 'coaches.html', label: 'Coach Recruitment' },
  { file: 'clubhouse.html', label: 'Club House & Field' },
  { file: 'testimonials.html', label: 'Testimonials' },
  { file: 'contact.html', label: 'Contact' },
  { file: 'donate.html', label: 'Donate' },
];

// The shape of the card: a tall card with the photo on top, or a low, wide one with the photo at the side
export const LAYOUTS = [
  { id: 'card', label: 'Tall card (photo on top)' },
  { id: 'wide', label: 'Wide card (photo at the side)' },
];

// How often one visitor sees the same pop-up
export const FREQUENCIES = [
  { id: 'once', label: 'Once only' },
  { id: 'day', label: 'Once a day' },
  { id: 'session', label: 'Once per visit' },
  { id: 'always', label: 'Every page view' },
];

// A date arrives as seconds since 1970, or empty for "none"
function when(v, what) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0 || n > 4102444800) throw new Error(`${what} is not a date we can use.`);
  return n;
}

// Returns a tidy pop-up or throws an Error whose message is shown to the admin.
export function cleanPopup(v, pageList = POPUP_PAGES) {
  const FILES = pageList.map((p) => p.file);
  const o = obj(v);
  const title = text(o.title, 80, 'The title');
  const body = multiline(o.text, 600, 'The text', false);
  const photo = image(o.image, 'That photo');
  const label = text(o.label, 40, 'The small label', false);
  const layout = LAYOUTS.some((l) => l.id === o.layout) ? o.layout : 'card';
  const b = obj(o.button);
  const bLabel = text(b.label, 40, 'The button label', false);
  const button = bLabel ? { label: bLabel, href: href(b.href, 'The button') } : { label: '', href: '' };

  let pages = 'all';
  if (o.pages !== 'all') {
    pages = [...new Set(list(o.pages, FILES.length, 'The list of pages'))].filter((p) => FILES.includes(p));
    if (!pages.length) throw new Error('Choose at least one page, or all pages.');
  }
  const frequency = FREQUENCIES.some((f) => f.id === o.frequency) ? o.frequency : 'once';
  const delay = Number(o.delay || 0);
  if (!Number.isInteger(delay) || delay < 0 || delay > 60) throw new Error('The delay must be between 0 and 60 seconds.');

  const startsAt = when(o.startsAt, 'The start date');
  const endsAt = when(o.endsAt, 'The end date');
  if (startsAt !== null && endsAt !== null && endsAt <= startsAt) throw new Error('The end date must be after the start date.');

  return { enabled: !!o.enabled, startsAt, endsAt, data: { title, text: body, image: photo, label, layout, button, pages, frequency, delay } };
}

const shape = (id, enabled, startsAt, endsAt, updatedAt, data) => ({ id, enabled: !!enabled, startsAt, endsAt, updatedAt, ...data });

function parse(text) {
  try { return JSON.parse(text); } catch (e) { return null; }
}

// A pop-up as the admin sees it: the live version, plus a waiting draft when there is one.
function fromRow(r) {
  const live = shape(r.id, r.enabled, r.starts_at, r.ends_at, r.updated_at, parse(r.data) || {});
  const d = r.draft ? parse(r.draft) : null;
  live.approved = !!r.approved;
  live.pending = !!d;
  if (d) {
    live.draft = shape(r.id, d.enabled, d.startsAt, d.endsAt, r.draft_at, d.data || {});
    live.draftBy = r.draft_by_name || '';
    live.draftAt = r.draft_at;
  }
  return live;
}

const SELECT = `SELECT p.*, u.name AS draft_by_name FROM popups p LEFT JOIN users u ON u.id = p.draft_by`;

export async function listPopups(env, siteId) {
  const rows = (await env.DB.prepare(`${SELECT} WHERE p.site_id = ? ORDER BY p.id DESC`).bind(siteId).all()).results;
  return rows.map(fromRow);
}

async function getPopup(env, siteId, id) {
  const r = await env.DB.prepare(`${SELECT} WHERE p.id = ? AND p.site_id = ?`).bind(id, siteId).first();
  return r ? fromRow(r) : null;
}

// Pop-ups waiting for approval, on every site (for the approvals list)
export async function pendingPopups(env) {
  const rows = (await env.DB.prepare(
    `SELECT p.*, u.name AS draft_by_name, s.name AS site_name FROM popups p
       JOIN sites s ON s.id = p.site_id LEFT JOIN users u ON u.id = p.draft_by
     WHERE p.draft IS NOT NULL ORDER BY p.draft_at DESC`).all()).results;
  return rows.map((r) => ({ ...fromRow(r), siteId: r.site_id, siteName: r.site_name }));
}

// publish: true for an owner or admin, whose changes go live. Anyone else saves a draft that waits for approval.
export async function createPopup(env, siteId, value, userId, pageList, publish = true) {
  const p = cleanPopup(value, pageList);
  const count = (await env.DB.prepare('SELECT COUNT(*) AS n FROM popups WHERE site_id = ?').bind(siteId).first()).n;
  if (count >= MAX_PER_SITE) throw new Error(`A site can have up to ${MAX_PER_SITE} pop-ups. Delete an old one first.`);
  const t = now();
  const made = publish
    ? await env.DB.prepare(
      'INSERT INTO popups (site_id, enabled, starts_at, ends_at, data, created_at, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(siteId, p.enabled ? 1 : 0, p.startsAt, p.endsAt, JSON.stringify(p.data), t, t, userId).run()
    // Never shown until approved: switched off, and marked as not yet approved.
    : await env.DB.prepare(
      `INSERT INTO popups (site_id, enabled, starts_at, ends_at, data, created_at, updated_at, updated_by, approved, draft, draft_by, draft_at)
       VALUES (?, 0, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`)
      .bind(siteId, p.startsAt, p.endsAt, JSON.stringify(p.data), t, t, userId, JSON.stringify(p), userId, t).run();
  return getPopup(env, siteId, made.meta.last_row_id);
}

// Returns the saved pop-up, or null when it does not exist on this site.
export async function updatePopup(env, siteId, id, value, userId, pageList, publish = true) {
  const p = cleanPopup(value, pageList);
  const t = now();
  const done = publish
    ? await env.DB.prepare(
      `UPDATE popups SET enabled = ?, starts_at = ?, ends_at = ?, data = ?, updated_at = ?, updated_by = ?,
         draft = NULL, draft_by = NULL, draft_at = NULL, approved = 1 WHERE id = ? AND site_id = ?`)
      .bind(p.enabled ? 1 : 0, p.startsAt, p.endsAt, JSON.stringify(p.data), t, userId, id, siteId).run()
    : await env.DB.prepare('UPDATE popups SET draft = ?, draft_by = ?, draft_at = ? WHERE id = ? AND site_id = ?')
      .bind(JSON.stringify(p), userId, t, id, siteId).run();
  if (!done.meta.changes) return null;
  return getPopup(env, siteId, id);
}

// An owner or admin may delete any pop-up. Anyone else may only withdraw their own pop-up that was never approved.
export async function deletePopup(env, siteId, id, publish = true, userId = null) {
  const done = publish
    ? await env.DB.prepare('DELETE FROM popups WHERE id = ? AND site_id = ?').bind(id, siteId).run()
    : await env.DB.prepare('DELETE FROM popups WHERE id = ? AND site_id = ? AND approved = 0 AND draft_by = ?').bind(id, siteId, userId).run();
  return !!done.meta.changes;
}

// Approve: the waiting draft becomes the live pop-up. Returns it, or null when there is nothing waiting.
export async function approvePopup(env, siteId, id, userId) {
  const row = await env.DB.prepare('SELECT draft FROM popups WHERE id = ? AND site_id = ? AND draft IS NOT NULL').bind(id, siteId).first();
  const d = row && parse(row.draft);
  if (!d || !d.data) return null;
  const done = await env.DB.prepare(
    `UPDATE popups SET enabled = ?, starts_at = ?, ends_at = ?, data = ?, updated_at = ?, updated_by = ?,
       draft = NULL, draft_by = NULL, draft_at = NULL, approved = 1 WHERE id = ? AND site_id = ? AND draft IS NOT NULL`)
    .bind(d.enabled ? 1 : 0, d.startsAt ?? null, d.endsAt ?? null, JSON.stringify(d.data), now(), userId, id, siteId).run();
  return done.meta.changes ? getPopup(env, siteId, id) : null;
}

// Reject: the draft is thrown away. A pop-up that was never approved goes with it.
// Returns 'removed', 'kept', or null when there was nothing waiting.
export async function rejectPopup(env, siteId, id) {
  const row = await env.DB.prepare('SELECT approved FROM popups WHERE id = ? AND site_id = ? AND draft IS NOT NULL').bind(id, siteId).first();
  if (!row) return null;
  if (!row.approved) {
    await env.DB.prepare('DELETE FROM popups WHERE id = ? AND site_id = ? AND approved = 0').bind(id, siteId).run();
    return 'removed';
  }
  await env.DB.prepare('UPDATE popups SET draft = NULL, draft_by = NULL, draft_at = NULL WHERE id = ? AND site_id = ?').bind(id, siteId).run();
  return 'kept';
}

export const getPopupById = getPopup;

// Public: the pop-ups that are on, inside their dates and meant for this page.
// Only what a visitor's browser needs is returned.
export async function activePopups(env, siteId, page) {
  const t = now();
  const rows = (await env.DB.prepare(
    `SELECT id, data FROM popups WHERE site_id = ? AND enabled = 1 AND approved = 1
       AND (starts_at IS NULL OR starts_at <= ?) AND (ends_at IS NULL OR ends_at > ?)
     ORDER BY id DESC`).bind(siteId, t, t).all()).results;
  const out = [];
  for (const r of rows) {
    let d;
    try { d = JSON.parse(r.data); } catch (e) { continue; }
    if (d.pages !== 'all' && !(Array.isArray(d.pages) && d.pages.includes(page))) continue;
    out.push({ id: r.id, title: d.title, text: d.text, image: d.image, label: d.label || '', layout: d.layout || 'card', button: d.button, frequency: d.frequency, delay: d.delay });
    if (out.length >= MAX_SHOWN) break;
  }
  return out;
}
