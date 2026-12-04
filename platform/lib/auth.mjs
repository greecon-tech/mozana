import crypto from 'node:crypto';

const scrypt = (pw, salt) => new Promise((res, rej) => crypto.scrypt(pw, salt, 64, { N: 16384, r: 8, p: 1 }, (e, k) => (e ? rej(e) : res(k))));
export async function hashPassword(pw) { const salt = crypto.randomBytes(16); return salt.toString('hex') + ':' + (await scrypt(pw, salt)).toString('hex'); }
export async function verifyPassword(pw, stored) {
  const [s, h] = String(stored || '').split(':'); if (!s || !h) return false;
  const k = await scrypt(pw, Buffer.from(s, 'hex')); const b = Buffer.from(h, 'hex');
  return k.length === b.length && crypto.timingSafeEqual(k, b);
}
const b64 = (x) => Buffer.from(x).toString('base64url');
export function signSession(payload, secret) {
  const body = b64(JSON.stringify(payload));
  return body + '.' + crypto.createHmac('sha256', secret).update(body).digest('base64url');
}
export function readSession(token, secret) {
  if (!token || !secret) return null;
  const [body, sig] = token.split('.'); if (!body || !sig) return null;
  const good = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  const a = Buffer.from(sig), b = Buffer.from(good);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try { const p = JSON.parse(Buffer.from(body, 'base64url').toString()); return p.exp > Date.now() ? p : null; } catch { return null; }
}
export const newId = () => crypto.randomBytes(9).toString('base64url');
export const hashKey = (s) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 24);
export function parseCookies(h) { const o = {}; String(h || '').split(';').forEach((p) => { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); }); return o; }
