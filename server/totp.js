// Two-step sign-in with an authenticator app (time-based one-time codes, RFC 6238),
// plus one-time recovery codes for a lost phone.
import { sha256 } from './auth.js';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const STEP = 30;          // seconds a code is valid for
const DIGITS = 6;

export function newSecret() {
  const bytes = crypto.getRandomValues(new Uint8Array(20));
  let bits = '';
  for (const b of bytes) bits += b.toString(2).padStart(8, '0');
  let out = '';
  for (let i = 0; i < bits.length; i += 5) out += ALPHABET[parseInt(bits.slice(i, i + 5), 2)];
  return out;
}

function decode(secret) {
  let bits = '';
  for (const ch of secret.replace(/[\s=-]/g, '').toUpperCase()) {
    const v = ALPHABET.indexOf(ch);
    if (v < 0) throw new Error('Bad secret');
    bits += v.toString(2).padStart(5, '0');
  }
  const out = new Uint8Array(Math.floor(bits.length / 8));
  for (let i = 0; i < out.length; i++) out[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2);
  return out;
}

async function codeAt(secret, counter) {
  const key = await crypto.subtle.importKey('raw', decode(secret), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const msg = new Uint8Array(8);
  new DataView(msg.buffer).setUint32(4, counter);
  const h = new Uint8Array(await crypto.subtle.sign('HMAC', key, msg));
  const o = h[19] & 15;
  const n = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 10 ** DIGITS).padStart(DIGITS, '0');
}

// Checks a typed code, allowing one step either side for clock drift. A code that was already
// used (or an older one) is refused. Returns the step it matched, or 0.
export async function checkCode(secret, typed, lastStep = 0, at = Date.now()) {
  const code = String(typed || '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(code)) return 0;
  const now = Math.floor(at / 1000 / STEP);
  for (const step of [now, now - 1, now + 1]) {
    if (step > Number(lastStep || 0) && (await codeAt(secret, step)) === code) return step;
  }
  return 0;
}

export const otpauth = (secret, email) =>
  `otpauth://totp/${encodeURIComponent('Dnamo Admin')}:${encodeURIComponent(email)}?secret=${secret}&issuer=${encodeURIComponent('Dnamo Admin')}&digits=${DIGITS}&period=${STEP}`;

// Eight codes shown once; only their hashes are kept. Each works one time.
export async function newRecoveryCodes() {
  const codes = [];
  for (let i = 0; i < 8; i++) {
    const b = crypto.getRandomValues(new Uint8Array(8));
    const s = [...b].map((x) => ALPHABET[x % 32]).join('').toLowerCase();
    codes.push(s.slice(0, 4) + '-' + s.slice(4));
  }
  return { codes, hashes: await Promise.all(codes.map((c) => sha256(c))) };
}

// Returns the remaining hashes when the typed recovery code was valid, or null.
export async function useRecoveryCode(stored, typed) {
  const code = String(typed || '').trim().toLowerCase();
  if (!/^[a-z2-7]{4}-[a-z2-7]{4}$/.test(code)) return null;
  let list;
  try { list = JSON.parse(stored || '[]'); } catch (e) { return null; }
  const h = await sha256(code);
  return list.includes(h) ? list.filter((x) => x !== h) : null;
}
