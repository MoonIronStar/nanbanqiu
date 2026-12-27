// 南伴球 · 后台通行密钥校验（#46）。只收 ES256（alg -7）；公钥用浏览器 getPublicKey() 给的 SPKI，不解析 attestation（注册者是已登录的本人）。
//   只用 Node 的 crypto（Cloudflare 上已验证），不加依赖。
import crypto from 'crypto';

const b64u = s => Buffer.from(String(s || ''), 'base64url');
const sha = b => crypto.createHash('sha256').update(b).digest();
export const newChallenge = () => crypto.randomBytes(32).toString('base64url');
export const challengeHash = c => sha(String(c)).toString('hex');
const esKey = spki => { const k = crypto.createPublicKey({ key: b64u(spki), format: 'der', type: 'spki' }); if (k.asymmetricKeyType !== 'ec' || k.asymmetricKeyDetails.namedCurve !== 'prime256v1') throw new Error('bad_key'); return k };

// clientDataJSON：类型、挑战、来源都要对上。返回挑战原文（由调用方拿去库里核销）或 null
function clientData(b64, type, origin) {
  try { const c = JSON.parse(b64u(b64).toString('utf8')); return c && c.type === type && c.origin === origin && c.crossOrigin !== true && typeof c.challenge === 'string' && c.challenge.length <= 100 ? c.challenge : null }
  catch (_) { return null }
}
// authenticatorData：rpIdHash(32) · flags(1) · signCount(4)。要求在场（UP）且验证过本人（UV = Touch ID / Face ID / 密码）
function authData(b64, rpId) {
  const d = b64u(b64);
  if (d.length < 37 || !crypto.timingSafeEqual(d.subarray(0, 32), sha(rpId)) || (d[32] & 0x05) !== 0x05) return null;
  return { raw: d, count: d.readUInt32BE(33) };
}
export function checkRegistration(r, { origin, rpId }) {
  const challenge = clientData(r?.clientData, 'webauthn.create', origin);
  if (!challenge || !authData(r.authData, rpId) || !/^[A-Za-z0-9_-]{16,400}$/.test(r.id || '')) return null;
  try { esKey(r.publicKey) } catch (_) { return null }
  return { challenge, credId: r.id, publicKey: b64u(r.publicKey).toString('base64url') };
}
export function checkAssertion(r, key, { origin, rpId }) {
  const challenge = clientData(r?.clientData, 'webauthn.get', origin), a = challenge && authData(r.authData, rpId);
  if (!a) return null;
  try { if (!crypto.verify('sha256', Buffer.concat([a.raw, sha(b64u(r.clientData))]), esKey(key.public_key), b64u(r.signature))) return null }
  catch (_) { return null }
  return { challenge, count: a.count };
}
