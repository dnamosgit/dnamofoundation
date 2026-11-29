// The admin center: its page, its files and its API, all under the secret path.
import { asset, notFound } from './assets.js';
import {
  checkPassword, clearFailures, createSession, currentUser, endSession, hashPassword,
  isLockedOut, now, recordFailure, sameSecret, sessionCookie, sha256,
} from './auth.js';
import { MIN_PASSWORD, accountRoutes, checkNewPassword, cleanEmail, joinRoutes, validEmail } from './accounts.js';
import { saveContent, saveMedia, savedContent } from './content.js';
import { templateFor } from './templates.js';
import { BEHOLD_FEED, refreshInstagram } from './instagram.js';
import { SITE_COLUMNS, siteRoutes } from './sites.js';
import {
  FREQUENCIES, LAYOUTS, approvePopup, createPopup, deletePopup, getPopupById, listPopups, pendingPopups, rejectPopup, updatePopup,
} from './popups.js';
import { CATEGORIES, anonymous, audit, auditCsv, auditEntry, auditStats, listAudit, verifyAudit } from './audit.js';
import { MATRIX, ROLES, can, permissionsFor, roleLabel } from './roles.js';
import { RANGES, report, reportCsv } from './analytics.js';
import { homeReport } from './overview.js';
import { socialStatus } from './social.js';
import { checkCode, useRecoveryCode } from './totp.js';

const FILES = { '/admin.css': '/_adm/admin.css', '/admin.js': '/_adm/admin.js' };

const SECURITY = {
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};

function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status, headers: { 'Content-Type': 'application/json; charset=utf-8', ...SECURITY, ...extra },
  });
}
const fail = (status, error) => json({ error }, status);

async function file(env, url, path) {
  const res = await asset(env, url, path);
  if (!res.ok) return notFound(env, url);
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(SECURITY)) headers.set(k, v);
  return new Response(res.body, { status: 200, headers });
}

export async function handleAdmin(context, base, sub) {
  const { request, env } = context;
  const url = new URL(request.url);
  const method = request.method;

  if (!env.DB) return fail(500, 'The database is not connected.');

  // Pages and files
  if (method === 'GET' || method === 'HEAD') {
    if (sub === '') return Response.redirect(url.origin + base + '/', 302);
    if (sub === '/') return file(env, url, '/_adm/index.html');
    if (FILES[sub]) return file(env, url, FILES[sub]);
  }

  if (!sub.startsWith('/api/')) return notFound(env, url);
  const route = method + ' ' + sub.slice(4);

  // Changes must come from the admin page itself, as JSON.
  // (Photo uploads are the one exception: they send the image file itself.)
  const upload = method === 'POST' && sub.match(/^\/api\/sites\/(\d+)\/media$/);
  let body = {};
  if (method !== 'GET' && request.headers.get('Origin') !== url.origin) return fail(403, 'Request blocked.');
  if (method !== 'GET' && !upload) {
    if (!(request.headers.get('Content-Type') || '').startsWith('application/json')) return fail(415, 'Send JSON.');
    try { body = await request.json(); } catch (e) { return fail(400, 'Invalid request.'); }
    if (!body || typeof body !== 'object') return fail(400, 'Invalid request.');
  }

  const secure = url.protocol === 'https:';
  const ip = request.headers.get('CF-Connecting-IP') || 'local';
  const userCount = (await env.DB.prepare('SELECT COUNT(*) AS n FROM users').first()).n;
  const user = await currentUser(env, request);

  // What the admin page should show: first-time setup, sign-in, or the app.
  if (route === 'GET /state') {
    if (!userCount) return json({ view: 'setup', minPassword: MIN_PASSWORD });
    if (!user) return json({ view: 'login' });
    const sites = (await env.DB.prepare(`SELECT ${SITE_COLUMNS} FROM sites ORDER BY id`).all()).results;
    return json({ view: 'app', user, sites, can: permissionsFor(user.role), roles: ROLES, matrix: MATRIX });
  }

  // First-time setup: creates the owner account. Works only while there are no accounts.
  if (route === 'POST /setup') {
    if (userCount) return fail(409, 'Setup is already complete.');
    if (!env.SETUP_TOKEN || String(env.SETUP_TOKEN).length < 16) return fail(500, 'SETUP_TOKEN is not configured.');
    if (await isLockedOut(env, 'setup', ip)) return fail(429, 'Too many attempts. Try again in 15 minutes.');
    if (!(await sameSecret(body.token || '', env.SETUP_TOKEN))) {
      await recordFailure(env, 'setup', ip);
      return fail(403, 'That setup code is not right.');
    }
    const email = cleanEmail(body.email);
    const name = String(body.name || '').trim().slice(0, 100);
    const password = String(body.password || '');
    if (!name) return fail(400, 'Enter your name.');
    if (!validEmail(email)) return fail(400, 'Enter a valid email address.');
    try { checkNewPassword(password); } catch (e) { return fail(400, e.message); }
    const p = await hashPassword(password);
    const made = await env.DB.prepare(
      `INSERT INTO users (email, name, role, pass_hash, pass_salt, pass_iter, created_at)
       SELECT ?, ?, 'owner', ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM users)`)
      .bind(email, name, p.hash, p.salt, p.iter, now()).run();
    if (!made.meta.changes) return fail(409, 'Setup is already complete.');
    await audit(env, { id: made.meta.last_row_id, name, email, role: 'owner' }, ip,
      { action: 'owner.created', category: 'Create', target: email, summary: 'Created the owner account' });
    const token = await createSession(env, made.meta.last_row_id);
    return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie(token, base, secure) });
  }

  if (route === 'POST /login') {
    const email = cleanEmail(body.email);
    const password = String(body.password || '').slice(0, 200);
    if (await isLockedOut(env, email, ip)) return fail(429, 'Too many attempts. Try again in 15 minutes.');
    const row = await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(email).first();
    if (!(await checkPassword(password, row))) {
      await recordFailure(env, email, ip);
      // Only a wrong password for a real account is logged; guesses at made-up addresses are not.
      if (row) await audit(env, { id: row.id, name: row.name, email: row.email, role: row.role }, ip,
        { action: 'auth.failed', category: 'Failed sign-in', target: row.email, summary: 'Wrong password' });
      return fail(401, 'Email or password is not right.');
    }
    await clearFailures(env, email, ip);
    // With two-step sign-in on, the password alone is not enough: the code comes next.
    if (row.totp_enabled) {
      const ticket = [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, '0')).join('');
      await env.DB.batch([
        env.DB.prepare('DELETE FROM mfa_pending WHERE expires_at <= ? OR user_id = ?').bind(now(), row.id),
        env.DB.prepare('INSERT INTO mfa_pending (token_hash, user_id, expires_at) VALUES (?, ?, ?)').bind(await sha256(ticket), row.id, now() + 300),
      ]);
      return json({ ticket });
    }
    await audit(env, { id: row.id, name: row.name, email: row.email, role: row.role }, ip,
      { action: 'auth.login', category: 'Sign-in', target: row.email, summary: 'Signed in' });
    const token = await createSession(env, row.id);
    return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie(token, base, secure) });
  }

  // The second step: a code from the authenticator app, or a one-time recovery code
  if (route === 'POST /login/2fa') {
    const pend = await env.DB.prepare('SELECT user_id FROM mfa_pending WHERE token_hash = ? AND expires_at > ?').bind(await sha256(String(body.ticket || '')), now()).first();
    if (!pend) return fail(401, 'That sign-in took too long. Start again.');
    const who = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(pend.user_id).first();
    const key = 'mfa:' + pend.user_id;
    if (!who) return fail(401, 'Start again.');
    if (await isLockedOut(env, key, ip)) return fail(429, 'Too many attempts. Try again in 15 minutes.');
    const actor = { id: who.id, name: who.name, email: who.email, role: who.role };
    const typed = String(body.code || '').trim();
    let method = '';
    const step = await checkCode(who.totp_secret, typed, who.totp_last);
    if (step) {
      await env.DB.prepare('UPDATE users SET totp_last = ? WHERE id = ?').bind(step, who.id).run();
      method = 'authenticator app';
    } else {
      const left = await useRecoveryCode(who.recovery, typed);
      if (left) {
        await env.DB.prepare('UPDATE users SET recovery = ? WHERE id = ?').bind(JSON.stringify(left), who.id).run();
        method = 'recovery code';
      }
    }
    if (!method) {
      await recordFailure(env, key, ip);
      await audit(env, actor, ip, { action: 'auth.failed', category: 'Failed sign-in', target: who.email, summary: 'Wrong two-step code' });
      return fail(401, 'That code is not right.');
    }
    await clearFailures(env, key, ip);
    await env.DB.prepare('DELETE FROM mfa_pending WHERE user_id = ?').bind(who.id).run();
    await audit(env, actor, ip, { action: 'auth.login', category: 'Sign-in', target: who.email, summary: 'Signed in with two-step (' + method + ')' });
    const token = await createSession(env, who.id);
    return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie(token, base, secure) });
  }

  if (route === 'POST /logout') {
    if (user) await audit(env, user, ip, { action: 'auth.logout', category: 'Sign-in', target: user.email, summary: 'Signed out' });
    await endSession(env, request);
    return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie('', base, secure, 0) });
  }

  const c = { env, route, method, sub, body, user, ip, base, secure, json, fail };
  try {
    // Using a one-time invitation or password link (no sign-in needed)
    if (userCount) {
      const joined = await joinRoutes(c);
      if (joined) return joined;
    }

    // Everything below needs a signed-in admin.
    if (!user) return fail(401, 'Sign in first.');

    const other = (await accountRoutes(c)) || (await siteRoutes(c));
    if (other) return other;

    // The audit log and the approvals list: owner and admins only
    if (sub === '/api/audit' || sub.startsWith('/api/audit/')) {
      if (!can(user.role, 'audit.view')) return fail(403, 'Only the owner and admins can see the audit log.');
      const q = url.searchParams;
      if (route === 'GET /audit') {
        const rows = await listAudit(env, { before: q.get('before'), category: q.get('category'), actor: q.get('actor'), q: q.get('q'), since: q.get('since'), limit: q.get('limit') });
        return json({ entries: rows, categories: CATEGORIES, stats: await auditStats(env), people: (await env.DB.prepare('SELECT id, name, email, role FROM users ORDER BY name').all()).results });
      }
      if (route === 'GET /audit/verify') return json(await verifyAudit(env));
      if (route === 'GET /audit/export') {
        await audit(env, user, ip, { action: 'audit.export', category: 'Export', summary: 'Downloaded the audit log' });
        return new Response(await auditCsv(env), { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="dnamo-audit-log.csv"', ...SECURITY } });
      }
      const one = sub.match(/^\/api\/audit\/(\d+)$/);
      if (one && method === 'GET') {
        const entry = await auditEntry(env, Number(one[1]));
        return entry ? json({ entry }) : fail(404, 'That entry does not exist.');
      }
      // Put a page section back as it was before a change
      const back = sub.match(/^\/api\/audit\/(\d+)\/restore$/);
      if (back && method === 'POST') {
        const entry = await auditEntry(env, Number(back[1]));
        const d = entry && entry.detail;
        if (!entry || !['content.update', 'content.reset'].includes(entry.action) || !entry.siteId || !d || d.before === undefined) return fail(400, 'That change cannot be undone from here.');
        if (d.before && d.before.truncated) return fail(400, 'That version was too large to keep.');
        const s = await env.DB.prepare('SELECT id, name, template FROM sites WHERE id = ?').bind(entry.siteId).first();
        if (!s) return fail(404, 'That site no longer exists.');
        const tpl = templateFor(s.template);
        if (!tpl.KEYS.includes(entry.target)) return fail(400, 'That section no longer exists.');
        const current = (await savedContent(env, s.id, tpl))[entry.target] ?? tpl.DEFAULTS[entry.target];
        const isOriginal = JSON.stringify(d.before) === JSON.stringify(tpl.DEFAULTS[entry.target]);
        const value = await saveContent(env, s.id, entry.target, isOriginal ? null : d.before, user.id, tpl);
        await audit(env, user, ip, { action: 'content.restore', category: 'Update', siteId: s.id, target: entry.target,
          summary: 'Restored the earlier version of ' + entry.target + ' on ' + s.name + ' (change #' + entry.id + ')', before: current, after: value });
        return json({ ok: true });
      }
      return fail(404, 'Not found.');
    }
    // What the signed-in person changed lately (everyone can see their own)
    if (route === 'GET /activity') return json({ entries: await listAudit(env, { actor: user.id, limit: 8 }) });
    if (route === 'GET /analytics/export') {
      if (!can(user.role, 'analytics.view')) return fail(403, 'Only the owner and admins can see analytics.');
      const asked = Number(url.searchParams.get('days'));
      const sid = Number(url.searchParams.get('site'));
      if (!(await env.DB.prepare("SELECT 1 FROM sites WHERE id = ? AND kind = 'full'").bind(sid).first())) return fail(404, 'That site does not exist.');
      await audit(env, user, ip, { action: 'analytics.export', category: 'Export', siteId: sid, summary: 'Downloaded the analytics report' });
      return new Response(await reportCsv(env, sid, RANGES.includes(asked) ? asked : 30), { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="dnamo-analytics.csv"', ...SECURITY } });
    }
    if (route === 'GET /analytics') {
      if (!can(user.role, 'analytics.view')) return fail(403, 'Only the owner and admins can see analytics.');
      const asked = Number(url.searchParams.get('days'));
      const days = RANGES.includes(asked) ? asked : 30;
      const s = await env.DB.prepare('SELECT id, name, kind FROM sites WHERE id = ?').bind(Number(url.searchParams.get('site'))).first();
      if (!s) return fail(404, 'That site does not exist.');
      if (s.kind !== 'full') return json({ site: s.name, untracked: true });
      return json({ site: s.name, ...(await report(env, s.id, days)) });
    }
    if (route === 'GET /overview') {
      const s = await env.DB.prepare('SELECT id, name, kind, template FROM sites WHERE id = ?').bind(Number(url.searchParams.get('site'))).first();
      if (!s) return fail(404, 'That site does not exist.');
      return json(await homeReport(env, user, s));
    }
    if (route === 'GET /approvals') {
      if (!can(user.role, 'popup.publish')) return fail(403, 'Only the owner and admins can approve.');
      return json({ popups: await pendingPopups(env) });
    }

    // Per-site routes: /api/sites/<id>/...
    const m = sub.match(/^\/api\/sites\/(\d+)\/(content|media|popups|instagram)(?:\/([a-z0-9]+))?(?:\/(approve|reject))?$/);
    if (!m) return fail(404, 'Not found.');
    const site = await env.DB.prepare('SELECT id, name, kind, template FROM sites WHERE id = ?').bind(Number(m[1])).first();
    if (!site) return fail(404, 'That site does not exist.');
    // A site hosted elsewhere has pop-ups (and their photos) only, shown on all its pages.
    const full = site.kind === 'full';
    const tpl = templateFor(site.template);
    if (!full && m[2] === 'content') return fail(400, 'This site is hosted elsewhere, so only its pop-ups are managed here.');
    const popup = full || !body.popup || typeof body.popup !== 'object' ? body.popup : { ...body.popup, pages: 'all' };

    if (method === 'GET' && m[2] === 'instagram' && !m[3]) return json(await socialStatus(env, { ...site }, tpl));

    // Everything the editing screens need: current values, which are customised, and the photo slots
    if (method === 'GET' && m[2] === 'content' && !m[3]) {
      const saved = await savedContent(env, site.id, tpl);
      return json({ content: { ...tpl.DEFAULTS, ...saved }, customised: Object.keys(saved), slots: tpl.SLOTS, pages: tpl.PAGES, pageList: tpl.PAGE_LIST });
    }
    // Save one section. A value of null puts the section back to the original.
    if (method === 'PUT' && m[2] === 'content' && tpl.KEYS.includes(m[3])) {
      if (!('value' in body)) return fail(400, 'Invalid request.');
      // Photos can be changed by more people than text can
      if (!can(user.role, m[3] === 'photos' ? 'content.photos' : 'content.edit')) return fail(403, 'Your role cannot change this. Ask an admin.');
      const before = (await savedContent(env, site.id, tpl))[m[3]] ?? tpl.DEFAULTS[m[3]];
      const value = await saveContent(env, site.id, m[3], body.value, user.id, tpl);
      await audit(env, user, ip, { action: body.value === null ? 'content.reset' : 'content.update', category: 'Update', siteId: site.id, target: m[3],
        summary: (body.value === null ? 'Put back to the original: ' : 'Changed: ') + m[3] + ' on ' + site.name, before, after: value });
      return json({ value });
    }
    if (upload && m[2] === 'media' && !m[3]) {
      if (!can(user.role, 'media.upload')) return fail(403, 'Your role cannot upload photos.');
      const saved = await saveMedia(env, site.id, request, user.id);
      await audit(env, user, ip, { action: 'media.upload', category: 'Create', siteId: site.id, target: saved.url, summary: 'Uploaded a photo to ' + site.name, extra: { size: saved.size, type: saved.type } });
      return json(saved);
    }
    // Ask Instagram for the latest posts now, and say how it went
    if (method === 'POST' && m[2] === 'instagram' && !m[3] && full) {
      const feed = String(body.feed || '').trim();
      if (!can(user.role, 'instagram.refresh') || (feed && !can(user.role, 'content.edit'))) return fail(403, 'Your role cannot do this. Ask an admin.');
      if (feed && !BEHOLD_FEED.test(feed)) return fail(400, 'The Behold feed address should look like https://feeds.behold.so/ followed by its code.');
      const r = await refreshInstagram(env, site.id, feed);
      return json({ connected: r.connected, count: r.posts.length, error: r.error, sample: r.posts.slice(0, 6) });
    }
    // Pop-ups: list, add, change, delete
    if (m[2] === 'popups') {
      const pid = /^\d+$/.test(m[3] || '') ? Number(m[3]) : null;
      const publish = can(user.role, 'popup.publish');   // owner and admins go live; everyone else saves a draft
      const title = (p) => (p && p.title) || 'Untitled';
      if (method === 'GET' && !m[3]) {
        return json({ popups: await listPopups(env, site.id), pages: tpl.POPUP_PAGES, frequencies: FREQUENCIES, layouts: LAYOUTS, layout: tpl.dark ? 'wide' : 'card', now: now(), canPublish: publish });
      }
      if (method === 'POST' && !m[3]) {
        const made = await createPopup(env, site.id, popup, user.id, tpl.POPUP_PAGES, publish);
        await audit(env, user, ip, { action: publish ? 'popup.create' : 'popup.draft', category: 'Create', siteId: site.id, target: 'popup ' + made.id,
          summary: (publish ? 'Created the pop-up "' : 'Drafted the pop-up "') + title(made) + '" on ' + site.name + (publish ? '' : ' (waiting for approval)'), after: made.draft || made });
        return json({ popup: made });
      }
      if (method === 'PUT' && pid && !m[4]) {
        const old = await getPopupById(env, site.id, pid);
        const changed = await updatePopup(env, site.id, pid, popup, user.id, tpl.POPUP_PAGES, publish);
        if (!changed) return fail(404, 'That pop-up no longer exists.');
        await audit(env, user, ip, { action: publish ? 'popup.update' : 'popup.draft', category: 'Update', siteId: site.id, target: 'popup ' + pid,
          summary: (publish ? 'Changed the pop-up "' : 'Drafted changes to the pop-up "') + title(changed) + '" on ' + site.name + (publish ? '' : ' (waiting for approval)'),
          before: old, after: changed.draft || changed });
        return json({ popup: changed });
      }
      if (method === 'DELETE' && pid) {
        const old = await getPopupById(env, site.id, pid);
        if (!(await deletePopup(env, site.id, pid, publish, user.id))) {
          return fail(old && !publish ? 403 : 404, old && !publish ? 'Your role cannot delete a pop-up that is already approved. Ask an admin.' : 'That pop-up no longer exists.');
        }
        await audit(env, user, ip, { action: 'popup.delete', category: 'Delete', siteId: site.id, target: 'popup ' + pid, summary: 'Deleted the pop-up "' + title(old) + '" on ' + site.name, before: old });
        return json({ ok: true });
      }
      // An owner or admin decides on a waiting draft
      if (method === 'POST' && pid && (m[4] === 'approve' || m[4] === 'reject')) {
        if (!publish) return fail(403, 'Only the owner and admins can approve.');
        const old = await getPopupById(env, site.id, pid);
        if (m[4] === 'approve') {
          const live = await approvePopup(env, site.id, pid, user.id);
          if (!live) return fail(404, 'There is nothing waiting for approval on that pop-up.');
          await audit(env, user, ip, { action: 'popup.approve', category: 'Update', siteId: site.id, target: 'popup ' + pid,
            summary: 'Approved the pop-up "' + title(live) + '" on ' + site.name + (old && old.draftBy ? ', drafted by ' + old.draftBy : ''), before: old, after: live });
          return json({ popup: live });
        }
        const out = await rejectPopup(env, site.id, pid);
        if (!out) return fail(404, 'There is nothing waiting for approval on that pop-up.');
        await audit(env, user, ip, { action: 'popup.reject', category: 'Update', siteId: site.id, target: 'popup ' + pid,
          summary: 'Rejected the draft of the pop-up "' + title(old) + '" on ' + site.name + (old && old.draftBy ? ', drafted by ' + old.draftBy : ''), before: old });
        return json({ ok: true, removed: out === 'removed' });
      }
    }
    return fail(404, 'Not found.');
  } catch (e) {
    // Validation messages are written for the admin; anything else is a real fault.
    if (e instanceof Error && !(e instanceof TypeError) && !/D1_|SQLITE/.test(e.message)) return fail(400, e.message);
    console.error(e);
    return fail(500, 'Could not save. Try again.');
  }
}
