// The audit log: a record of what each person did, kept in a chain.
// Every row stores a hash of the row before it, and the database refuses to change or
// delete rows, so an edit or a gap shows up when the chain is checked.
import { now, sha256 } from './auth.js';

export const CATEGORIES = ['Sign-in', 'Failed sign-in', 'Create', 'Update', 'Delete', 'Permission', 'Technical', 'Export'];
const MAX_DETAIL = 100000;     // characters kept of one before/after value

// What goes into a row's hash, in a fixed order
const payload = (r) => JSON.stringify([r.at, r.actor_id, r.actor_name, r.actor_email, r.actor_role, r.ip,
  r.site_id, r.category, r.action, r.target, r.summary, r.detail]);

const trim = (v) => {
  if (v === undefined) return undefined;
  const s = JSON.stringify(v);
  return s.length > MAX_DETAIL ? { truncated: true, size: s.length } : v;
};

// Record one event. actor is { id, name, email, role }; e describes what happened:
//   { action, category, siteId?, target?, summary, before?, after?, extra? }
// Never throws: a problem writing the log is reported but must not undo the work itself.
export async function audit(env, actor, ip, e) {
  try {
    const detail = (e.before !== undefined || e.after !== undefined || e.extra !== undefined)
      ? JSON.stringify({ before: trim(e.before), after: trim(e.after), ...(e.extra || {}) }) : null;
    const row = {
      at: now(), actor_id: actor.id ?? null, actor_name: actor.name || '', actor_email: actor.email || '',
      actor_role: actor.role || '', ip: ip || '', site_id: e.siteId ?? null, category: e.category,
      action: e.action, target: String(e.target || '').slice(0, 200), summary: String(e.summary || '').slice(0, 400), detail,
    };
    // The new row is added only if no one else added one in the meantime; otherwise try again.
    for (let attempt = 0; attempt < 6; attempt++) {
      const last = await env.DB.prepare('SELECT id, hash FROM audit_log ORDER BY id DESC LIMIT 1').first();
      const prev = last ? last.hash : '';
      const hash = await sha256(prev + payload(row));
      const done = await env.DB.prepare(
        `INSERT INTO audit_log (at, actor_id, actor_name, actor_email, actor_role, ip, site_id, category, action, target, summary, detail, prev_hash, hash)
         SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
         WHERE COALESCE((SELECT MAX(id) FROM audit_log), 0) = ?`)
        .bind(row.at, row.actor_id, row.actor_name, row.actor_email, row.actor_role, row.ip, row.site_id, row.category,
          row.action, row.target, row.summary, row.detail, prev, hash, last ? last.id : 0).run();
      if (done.meta.changes) return true;
    }
    console.error('audit: could not add to the log', e.action);
  } catch (err) {
    console.error('audit: failed', err);
  }
  return false;
}

// Someone who is not signed in, such as a failed sign-in
export const anonymous = (email) => ({ id: null, name: '', email: email || '', role: '' });

const LIST_COLUMNS = 'id, at, actor_id AS actorId, actor_name AS actorName, actor_email AS actorEmail, actor_role AS actorRole, ip, site_id AS siteId, category, action, target, summary';

// Newest first. filter: { before, category, actor, q, since, limit }
export async function listAudit(env, f = {}) {
  const where = [];
  const args = [];
  if (f.before) { where.push('id < ?'); args.push(Number(f.before)); }
  if (f.category && CATEGORIES.includes(f.category)) { where.push('category = ?'); args.push(f.category); }
  if (f.actor) { where.push('actor_id = ?'); args.push(Number(f.actor)); }
  if (f.since) { where.push('at >= ?'); args.push(Number(f.since)); }
  if (f.q) {
    const like = '%' + String(f.q).replace(/[%_\\]/g, (c) => '\\' + c) + '%';
    where.push("(summary LIKE ? ESCAPE '\\' OR target LIKE ? ESCAPE '\\' OR actor_name LIKE ? ESCAPE '\\' OR actor_email LIKE ? ESCAPE '\\')");
    args.push(like, like, like, like);
  }
  const limit = Math.min(Math.max(Number(f.limit) || 50, 1), 200);
  const sql = `SELECT ${LIST_COLUMNS} FROM audit_log ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id DESC LIMIT ?`;
  return (await env.DB.prepare(sql).bind(...args, limit).all()).results;
}

// One row with its before/after detail
export async function auditEntry(env, id) {
  const r = await env.DB.prepare(`SELECT ${LIST_COLUMNS}, detail FROM audit_log WHERE id = ?`).bind(id).first();
  if (!r) return null;
  let detail = null;
  try { detail = r.detail ? JSON.parse(r.detail) : null; } catch (e) { /* shown without detail */ }
  return { ...r, detail };
}

// Today's numbers for the top of the log
export async function auditStats(env) {
  const since = now() - 86400;
  const rows = (await env.DB.prepare('SELECT category, COUNT(*) AS n FROM audit_log WHERE at >= ? GROUP BY category').bind(since).all()).results;
  const by = Object.fromEntries(rows.map((r) => [r.category, r.n]));
  const total = rows.reduce((s, r) => s + r.n, 0);
  return { total, byCategory: by };
}

// Walk the whole chain and say whether it is intact.
export async function verifyAudit(env) {
  let prev = '';
  let checked = 0;
  let after = 0;
  for (;;) {
    const rows = (await env.DB.prepare('SELECT * FROM audit_log WHERE id > ? ORDER BY id LIMIT 500').bind(after).all()).results;
    if (!rows.length) break;
    for (const r of rows) {
      if (r.prev_hash !== prev || r.hash !== (await sha256(prev + payload(r)))) return { ok: false, checked, brokenAt: r.id };
      prev = r.hash;
      checked++;
      after = r.id;
    }
  }
  return { ok: true, checked };
}

// The log as a spreadsheet file (newest first, up to 5000 rows)
export async function auditCsv(env) {
  const rows = (await env.DB.prepare(`SELECT ${LIST_COLUMNS} FROM audit_log ORDER BY id DESC LIMIT 5000`).all()).results;
  // Cells that start with = + - @ would run as formulas in a spreadsheet, so they get a leading '
  const cell = (v) => {
    let s = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  };
  const head = ['Time (UTC)', 'Person', 'Email', 'Role', 'Category', 'Action', 'Target', 'Summary', 'Network address'];
  const lines = rows.map((r) => [new Date(r.at * 1000).toISOString(), r.actorName, r.actorEmail, r.actorRole, r.category, r.action, r.target, r.summary, r.ip].map(cell).join(','));
  return [head.map(cell).join(','), ...lines].join('\r\n') + '\r\n';
}
