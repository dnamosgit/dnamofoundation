// What the admin home shows: this week's numbers, what needs attention, and recent activity.
import { popupTotals, totals } from './analytics.js';
import { holidaySchedule } from './holidays.js';
import { socialStatus } from './social.js';
import { templateFor } from './templates.js';
import { now } from './auth.js';
import { listAudit } from './audit.js';
import { pendingPopups } from './popups.js';
import { can } from './roles.js';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export async function homeReport(env, user, site) {
  const t = now();
  const staff = can(user.role, 'popup.publish');
  const out = { staff, attention: [], week: null, activity: [], holidays: holidaySchedule(t) };
  const todo = (level, title, note, go, cta) => out.attention.push({ level, title, note, go, cta });

  if (staff) {
    const week = 7 * 86400;
    if (site.kind === 'full') {
      const cur = await totals(env, site.id, t - week, t + 1);
      const prev = await totals(env, site.id, t - 2 * week, t - week);
      out.week = { cur, prev, popup: await popupTotals(env, site.id, t - week, t + 1), popupPrev: await popupTotals(env, site.id, t - 2 * week, t - week) };
    }
    const waiting = (await pendingPopups(env)).length;
    out.pending = waiting;
    if (waiting) todo('act', `${plural(waiting, 'pop-up')} waiting for approval`, 'Drafted by a User or Social media account. Nothing shows to visitors until you approve it.', 'approvals', 'Review');
    const failed = (await env.DB.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE category = 'Failed sign-in' AND at >= ?").bind(t - 86400).first()).n;
    if (failed) todo('act', `${plural(failed, 'failed sign-in attempt')} in the last day`, 'A wrong password or code was entered for an account. Look at the log if it was not you.', 'audit', 'See the audit log');
    const open = (await env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE role IN ('owner', 'admin') AND totp_enabled = 0 AND id <> ?").bind(user.id).first()).n;
    if (!user.twoStep && (user.role === 'owner' || user.role === 'admin')) todo('act', 'Two-step sign-in is off for your account', 'A code from an app on your phone keeps the account safe even if the password leaks.', 'account', 'Set it up');
    else if (open) todo('info', `${plural(open, 'owner or admin')} without two-step sign-in`, 'Ask them to turn it on under My account.', 'admins', 'See people');
    const invites = (await env.DB.prepare('SELECT COUNT(*) AS n FROM invites WHERE expires_at > ?').bind(t).first()).n;
    if (invites) todo('info', `${plural(invites, 'invitation or reset link')} not used yet`, 'They expire on their own. Cancel one if it was sent to the wrong person.', 'admins', 'See people');
    out.activity = await listAudit(env, { limit: 8 });
  } else {
    const mine = (await env.DB.prepare('SELECT COUNT(*) AS n FROM popups WHERE draft IS NOT NULL AND draft_by = ?').bind(user.id).first()).n;
    out.activity = await listAudit(env, { actor: user.id, limit: 8 });
    if (mine) todo('info', `${plural(mine, 'pop-up draft')} waiting for an admin`, 'They go live once an owner or admin approves them.', 'popups', 'See pop-ups');
  }

  // The Instagram gallery, when the site is set to show it
  if (staff && site.kind === 'full' && site.template === 'club') {
    const ig = await socialStatus(env, site, templateFor(site.template)).catch(() => null);
    if (ig && ig.source === 'instagram') {
      if (!ig.connected) todo('act', 'The Instagram gallery is not connected', 'The gallery is set to show Instagram posts, but none have been fetched.', 'social', 'Check connection');
      else if (ig.checkedAt && t - ig.checkedAt > 3 * 86400) todo('info', 'Instagram posts were last checked ' + Math.floor((t - ig.checkedAt) / 86400) + ' days ago', 'They refresh when people visit. If the site is quiet, check the connection.', 'social', 'Check connection');
    }
  }

  // Pop-ups of this site that start soon or end soon
  const soon = (await env.DB.prepare('SELECT data, starts_at AS startsAt, ends_at AS endsAt FROM popups WHERE site_id = ? AND enabled = 1 AND approved = 1').bind(site.id).all()).results;
  const title = (r) => { try { return JSON.parse(r.data).title || 'A pop-up'; } catch (e) { return 'A pop-up'; } };
  for (const r of soon) {
    if (r.startsAt && r.startsAt > t && r.startsAt < t + 14 * 86400) todo('info', `"${title(r)}" starts ${new Date(r.startsAt * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/Los_Angeles' })}`, 'A scheduled pop-up. Check the text and dates once more.', 'popups', 'Review');
    else if (r.endsAt && r.endsAt > t && r.endsAt < t + 7 * 86400) todo('info', `"${title(r)}" ends ${new Date(r.endsAt * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/Los_Angeles' })}`, 'It stops showing on its own after that.', 'popups', 'Review');
  }
  return out;
}
