// Admin accounts: invitations, password changes and removing people.
// There is no email sending: the person who invites gets a one-time link and passes it on.
import {
  checkPassword, clearFailures, createSession, hashPassword, isLockedOut, now, recordFailure, sessionCookie, sha256,
} from './auth.js';
import { text } from './valid.js';
import { audit } from './audit.js';
import { MATRIX, assignable, can, canManage, roleLabel } from './roles.js';
import { checkCode, newRecoveryCodes, newSecret, otpauth } from './totp.js';

export const MIN_PASSWORD = 12;
const MAX_USERS = 25;
const INVITE_SECONDS = 7 * 86400;
const RESET_SECONDS = 86400;

export const cleanEmail = (v) => String(v || '').trim().toLowerCase();
export const validEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) && v.length <= 200;

export function checkNewPassword(password) {
  if (password.length < MIN_PASSWORD) throw new Error(`Use a password of at least ${MIN_PASSWORD} characters.`);
  if (password.length > 200) throw new Error('That password is too long.');
  return password;
}

const newToken = () => [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, '0')).join('');

async function findInvite(env, token) {
  if (!/^[0-9a-f]{64}$/.test(token)) return null;
  return env.DB.prepare('SELECT * FROM invites WHERE token_hash = ? AND expires_at > ?').bind(await sha256(token), now()).first();
}

async function makeLink(env, kind, email, userId, by, seconds, role = 'admin') {
  const token = newToken();
  const t = now();
  await env.DB.batch([
    env.DB.prepare('DELETE FROM invites WHERE expires_at <= ? OR (kind = ? AND email = ?)').bind(t, kind, email),
    env.DB.prepare('INSERT INTO invites (token_hash, kind, email, user_id, created_by, created_at, expires_at, role) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(await sha256(token), kind, email, userId, by, t, t + seconds, role),
  ]);
  return { token, email, role, expiresAt: t + seconds };
}

// Open to people who are not signed in: using a one-time link.
// Returns a Response, or null when the request is for something else.
export async function joinRoutes(c) {
  const { env, route, body, ip } = c;
  if (route !== 'POST /join/check' && route !== 'POST /join') return null;
  if (await isLockedOut(env, 'join', ip)) return c.fail(429, 'Too many attempts. Try again in 15 minutes.');
  const inv = await findInvite(env, String(body.token || ''));
  if (!inv) {
    await recordFailure(env, 'join', ip);
    return c.fail(404, 'This link is no longer valid. Ask the site owner for a new one.');
  }
  if (route === 'POST /join/check') return c.json({ kind: inv.kind, email: inv.email, role: inv.role, minPassword: MIN_PASSWORD });

  const p = await hashPassword(checkNewPassword(String(body.password || '')));
  let userId = inv.user_id;
  let who = null;
  if (inv.kind === 'reset') {
    who = await env.DB.prepare('SELECT id, name, email, role FROM users WHERE id = ?').bind(userId).first();
    await env.DB.batch([
      env.DB.prepare('UPDATE users SET pass_hash = ?, pass_salt = ?, pass_iter = ? WHERE id = ?').bind(p.hash, p.salt, p.iter, userId),
      env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(userId),
      env.DB.prepare('DELETE FROM invites WHERE id = ?').bind(inv.id),
    ]);
  } else {
    const name = text(body.name, 100, 'Your name');
    // The link is used up first, so it can never create two accounts.
    const used = await env.DB.prepare('DELETE FROM invites WHERE id = ?').bind(inv.id).run();
    if (!used.meta.changes) return c.fail(404, 'This link is no longer valid. Ask the site owner for a new one.');
    const made = await env.DB.prepare(
      `INSERT INTO users (email, name, role, pass_hash, pass_salt, pass_iter, created_at)
       SELECT ?, ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM users WHERE email = ?)`)
      .bind(inv.email, name, inv.role, p.hash, p.salt, p.iter, now(), inv.email).run();
    if (!made.meta.changes) return c.fail(409, 'There is already an account for this email. Sign in instead.');
    userId = made.meta.last_row_id;
    who = { id: userId, name, email: inv.email, role: inv.role };
  }
  if (who) {
    await audit(env, who, ip, inv.kind === 'reset'
      ? { action: 'user.reset_done', category: 'Sign-in', target: who.email, summary: 'Chose a new password from a reset link' }
      : { action: 'user.joined', category: 'Create', target: who.email, summary: `Created an account (${roleLabel(who.role)}) from an invitation` });
  }
  // Someone with two-step sign-in on signs in normally afterwards, so the reset link cannot skip the second step.
  if (who && inv.kind === 'reset' && (await env.DB.prepare('SELECT totp_enabled FROM users WHERE id = ?').bind(userId).first()).totp_enabled) {
    return c.json({ ok: true, signin: true });
  }
  const token = await createSession(env, userId);
  return c.json({ ok: true }, 200, { 'Set-Cookie': sessionCookie(token, c.base, c.secure) });
}

// For signed-in admins. Returns a Response, or null when the request is for something else.
export async function accountRoutes(c) {
  const { env, route, method, sub, body, user, ip } = c;

  // Anyone can change their own password. Every other device is signed out.
  if (route === 'POST /account/password') {
    if (await isLockedOut(env, user.email, ip)) return c.fail(429, 'Too many attempts. Try again in 15 minutes.');
    const row = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(user.id).first();
    if (!(await checkPassword(String(body.current || '').slice(0, 200), row))) {
      await recordFailure(env, user.email, ip);
      return c.fail(400, 'Your current password is not right.');
    }
    await clearFailures(env, user.email, ip);
    const p = await hashPassword(checkNewPassword(String(body.password || '')));
    await env.DB.batch([
      env.DB.prepare('UPDATE users SET pass_hash = ?, pass_salt = ?, pass_iter = ? WHERE id = ?').bind(p.hash, p.salt, p.iter, user.id),
      env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(user.id),
    ]);
    await audit(env, user, ip, { action: 'auth.password_change', category: 'Sign-in', target: user.email, summary: 'Changed their own password' });
    const token = await createSession(env, user.id);
    return c.json({ ok: true }, 200, { 'Set-Cookie': sessionCookie(token, c.base, c.secure) });
  }

  // Two-step sign-in for the signed-in person's own account
  if (sub.startsWith('/api/account/2fa')) {
    const row = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(user.id).first();
    const passwordOk = async () => {
      if (await isLockedOut(env, user.email, ip)) { c.locked = true; return false; }
      const ok = await checkPassword(String(body.password || '').slice(0, 200), row);
      if (ok) await clearFailures(env, user.email, ip); else await recordFailure(env, user.email, ip);
      return ok;
    };
    if (route === 'GET /account/2fa') {
      let left = 0;
      try { left = JSON.parse(row.recovery || '[]').length; } catch (e) { /* none */ }
      return c.json({ enabled: !!row.totp_enabled, recoveryLeft: left });
    }
    if (route === 'POST /account/2fa/start') {
      if (row.totp_enabled) return c.fail(400, 'Two-step sign-in is already on.');
      if (!(await passwordOk())) return c.locked ? c.fail(429, 'Too many attempts. Try again in 15 minutes.') : c.fail(400, 'Your password is not right.');
      const secret = newSecret();
      await env.DB.prepare('UPDATE users SET totp_pending = ? WHERE id = ?').bind(secret, user.id).run();
      return c.json({ secret: secret.match(/.{1,4}/g).join(' '), uri: otpauth(secret, user.email) });
    }
    if (route === 'POST /account/2fa/enable') {
      if (row.totp_enabled || !row.totp_pending) return c.fail(400, 'Start the setup first.');
      if (await isLockedOut(env, 'mfa:' + user.id, ip)) return c.fail(429, 'Too many attempts. Try again in 15 minutes.');
      const step = await checkCode(row.totp_pending, body.code, 0);
      if (!step) { await recordFailure(env, 'mfa:' + user.id, ip); return c.fail(400, 'That code is not right. Check the app and try the new one.'); }
      const rec = await newRecoveryCodes();
      await env.DB.prepare('UPDATE users SET totp_secret = totp_pending, totp_pending = NULL, totp_enabled = 1, totp_last = ?, recovery = ? WHERE id = ?')
        .bind(step, JSON.stringify(rec.hashes), user.id).run();
      await audit(env, user, ip, { action: '2fa.enable', category: 'Permission', target: user.email, summary: 'Turned on two-step sign-in' });
      return c.json({ ok: true, codes: rec.codes });
    }
    if (route === 'POST /account/2fa/disable') {
      if (!row.totp_enabled) return c.fail(400, 'Two-step sign-in is not on.');
      if (!(await passwordOk())) return c.locked ? c.fail(429, 'Too many attempts. Try again in 15 minutes.') : c.fail(400, 'Your password is not right.');
      if (!(await checkCode(row.totp_secret, body.code, row.totp_last))) { await recordFailure(env, 'mfa:' + user.id, ip); return c.fail(400, 'That code is not right.'); }
      await env.DB.prepare('UPDATE users SET totp_secret = NULL, totp_pending = NULL, totp_enabled = 0, totp_last = 0, recovery = NULL WHERE id = ?').bind(user.id).run();
      await audit(env, user, ip, { action: '2fa.disable', category: 'Permission', target: user.email, summary: 'Turned off two-step sign-in' });
      return c.json({ ok: true });
    }
    return null;
  }

  const m = sub.match(/^\/api\/(users|invites)(?:\/(\d+|invite))?(?:\/(reset|2fa-reset))?$/);
  if (!m) return null;
  if (!can(user.role, 'users.manage')) return c.fail(403, 'Only the owner and admins can manage people.');
  const id = /^\d+$/.test(m[2] || '') ? Number(m[2]) : null;

  if (route === 'GET /users') {
    const users = (await env.DB.prepare('SELECT id, email, name, role, created_at AS createdAt, totp_enabled AS twoStep, (SELECT MAX(at) FROM audit_log WHERE actor_id = users.id) AS lastActive FROM users ORDER BY id').all()).results
      .map((u) => ({ ...u, manageable: u.id !== user.id && canManage(user.role, u.role) }));
    const invites = (await env.DB.prepare(
      'SELECT id, kind, email, role, expires_at AS expiresAt FROM invites WHERE expires_at > ? ORDER BY id').bind(now()).all()).results
      .map((i) => ({ ...i, manageable: canManage(user.role, i.kind === 'reset' ? 'user' : i.role) }));
    return c.json({ users, invites, matrix: MATRIX, max: MAX_USERS, assignable: assignable(user.role).map((rid) => ({ id: rid, label: roleLabel(rid) })) });
  }

  if (route === 'POST /users/invite') {
    const email = cleanEmail(body.email);
    const role = String(body.role || '');
    if (!validEmail(email)) return c.fail(400, 'Enter a valid email address.');
    if (!assignable(user.role).includes(role)) return c.fail(403, 'You cannot give that role.');
    if (await env.DB.prepare('SELECT 1 FROM users WHERE email = ?').bind(email).first()) return c.fail(400, 'That person already has an account.');
    const count = (await env.DB.prepare(
      `SELECT (SELECT COUNT(*) FROM users) + (SELECT COUNT(*) FROM invites WHERE kind = 'invite' AND expires_at > ? AND email <> ?) AS n`)
      .bind(now(), email).first()).n;
    if (count >= MAX_USERS) return c.fail(400, `There can be up to ${MAX_USERS} people, counting open invitations.`);
    const link = await makeLink(env, 'invite', email, null, user.id, INVITE_SECONDS, role);
    await audit(env, user, ip, { action: 'user.invite', category: 'Permission', target: email, summary: `Invited ${email} as ${roleLabel(role)}`, extra: { role } });
    return c.json(link);
  }

  if (method === 'POST' && m[1] === 'users' && id && m[3] === 'reset') {
    if (id === user.id) return c.fail(400, 'Change your own password under My account.');
    const target = await env.DB.prepare('SELECT id, email, role FROM users WHERE id = ?').bind(id).first();
    if (!target) return c.fail(404, 'That account no longer exists.');
    if (!canManage(user.role, target.role)) return c.fail(403, 'You cannot manage that account.');
    await audit(env, user, ip, { action: 'user.reset_link', category: 'Permission', target: target.email, summary: `Made a password reset link for ${target.email}` });
    return c.json(await makeLink(env, 'reset', target.email, target.id, user.id, RESET_SECONDS, 'admin'));
  }

  // Lost phone: turn off someone else's two-step sign-in so they can set it up again
  if (method === 'POST' && m[1] === 'users' && id && m[3] === '2fa-reset') {
    const target = await env.DB.prepare('SELECT id, email, name, role FROM users WHERE id = ?').bind(id).first();
    if (!target) return c.fail(404, 'That account no longer exists.');
    if (target.id === user.id || !canManage(user.role, target.role)) return c.fail(403, 'You cannot manage that account.');
    await env.DB.batch([
      env.DB.prepare('UPDATE users SET totp_secret = NULL, totp_pending = NULL, totp_enabled = 0, totp_last = 0, recovery = NULL WHERE id = ?').bind(id),
      env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id),
    ]);
    await audit(env, user, ip, { action: '2fa.reset', category: 'Permission', target: target.email, summary: `Turned off two-step sign-in for ${target.name || target.email}` });
    return c.json({ ok: true });
  }

  // Change someone's role. The owner's role never changes, and no one can become owner.
  if (method === 'PUT' && m[1] === 'users' && id && !m[3]) {
    if (id === user.id) return c.fail(400, 'You cannot change your own role.');
    const role = String(body.role || '');
    const target = await env.DB.prepare('SELECT id, email, name, role FROM users WHERE id = ?').bind(id).first();
    if (!target) return c.fail(404, 'That account no longer exists.');
    if (!canManage(user.role, target.role)) return c.fail(403, 'You cannot manage that account.');
    if (!assignable(user.role).includes(role)) return c.fail(403, 'You cannot give that role.');
    if (role !== target.role) {
      await env.DB.prepare('UPDATE users SET role = ? WHERE id = ?').bind(role, id).run();
      await audit(env, user, ip, { action: 'user.role', category: 'Permission', target: target.email,
        summary: `Changed ${target.name || target.email} from ${roleLabel(target.role)} to ${roleLabel(role)}`, before: { role: target.role }, after: { role } });
    }
    return c.json({ ok: true, role });
  }

  if (method === 'DELETE' && m[1] === 'users' && id && !m[3]) {
    if (id === user.id) return c.fail(400, 'You cannot remove your own account.');
    const target = await env.DB.prepare('SELECT id, email, name, role FROM users WHERE id = ?').bind(id).first();
    if (!target) return c.fail(404, 'That account no longer exists.');
    if (!canManage(user.role, target.role)) return c.fail(403, target.role === 'owner' ? 'The owner cannot be removed.' : 'You cannot manage that account.');
    const done = await env.DB.batch([
      env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id),
      env.DB.prepare('DELETE FROM invites WHERE user_id = ?').bind(id),
      env.DB.prepare("DELETE FROM users WHERE id = ? AND role <> 'owner'").bind(id),
    ]);
    if (!done[2].meta.changes) return c.fail(404, 'That account no longer exists.');
    await audit(env, user, ip, { action: 'user.remove', category: 'Delete', target: target.email, summary: `Removed ${target.name || target.email} (${roleLabel(target.role)})`, before: { role: target.role } });
    return c.json({ ok: true });
  }

  if (method === 'DELETE' && m[1] === 'invites' && id && !m[3]) {
    const inv = await env.DB.prepare('SELECT email, role, kind FROM invites WHERE id = ?').bind(id).first();
    if (!inv) return c.fail(404, 'That link no longer exists.');
    if (!canManage(user.role, inv.kind === 'reset' ? 'user' : inv.role)) return c.fail(403, 'You cannot manage that link.');
    await env.DB.prepare('DELETE FROM invites WHERE id = ?').bind(id).run();
    await audit(env, user, ip, { action: 'invite.revoke', category: 'Permission', target: inv.email, summary: `Cancelled the ${inv.kind === 'reset' ? 'reset' : 'invitation'} link for ${inv.email}` });
    return c.json({ ok: true });
  }
  return null;
}
