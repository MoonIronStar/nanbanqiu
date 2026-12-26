// #46 通行密钥：接口层 + 库函数（迁移 20270122_admin_passkeys）。用 Node 生成的 P-256 密钥假扮认证器，按 WebAuthn 的字节格式签名。
import crypto from 'crypto'; import fs from 'fs'; import path from 'path';
import { adminKit } from './admin_kit.mjs';

const K = await adminKit('admin_passkey'); const { T, call, as, q, one } = K; const PW = 'correct horse battery';
const ORIGIN = 'https://admin.test', sha = b => crypto.createHash('sha256').update(b).digest();
try {
  const host = (await call('POST', '/admin/api/passkeys/challenge', { body: {}, cookie: as.operator })).j;
  const origin = 'https://' + host.rpId, rpId = host.rpId;
  const dev = () => { const k = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' }); return { ...k, id: crypto.randomBytes(24).toString('base64url'), count: 0 } };
  const cd = (type, challenge, o = origin) => Buffer.from(JSON.stringify({ type, challenge, origin: o, crossOrigin: false }));
  const ad = (rp, count, flags = 0x05) => { const c = Buffer.alloc(4); c.writeUInt32BE(count); return Buffer.concat([sha(rp), Buffer.from([flags]), c]) };
  const reg = (d, challenge, o = {}) => ({ id: d.id, clientData: cd('webauthn.create', challenge, o.origin).toString('base64url'), authData: ad(o.rpId || rpId, 0, o.flags).toString('base64url'), publicKey: d.publicKey.export({ type: 'spki', format: 'der' }).toString('base64url') });
  const sign = (d, challenge, o = {}) => { const c = cd('webauthn.get', challenge, o.origin), a = ad(o.rpId || rpId, o.count ?? d.count, o.flags);
    return { id: d.id, clientData: c.toString('base64url'), authData: a.toString('base64url'), signature: crypto.sign('sha256', Buffer.concat([a, sha(c)]), o.key || d.privateKey).toString('base64url') } };
  const challengeFor = async ck => (await call('POST', '/admin/api/passkeys/challenge', { body: {}, cookie: ck })).j.challenge;
  const add = (d, ch, ck = as.operator, o) => call('POST', '/admin/api/passkeys/add', { body: { name: 'Mac', passkey: reg(d, ch, o) }, cookie: ck });

  const M = dev();
  let r = await add(M, await challengeFor(as.operator), as.operator, { origin: 'https://evil.example' }); T('注册：来源不对 → 422', r.s === 422, r);
  r = await add(M, await challengeFor(as.operator), as.operator, { flags: 0x01 }); T('注册：没验证本人（无 UV）→ 422', r.s === 422, r);
  r = await add(M, await challengeFor(as.operator), as.viewer); T('注册：别人的挑战 → 422', r.s === 422, r);
  const ch = await challengeFor(as.operator);
  r = await add(M, ch); T('注册成功', r.s === 200 && r.j.id, r);
  r = await add(dev(), ch); T('注册：挑战只能用一次', r.s === 422, r);
  r = await add(M, await challengeFor(as.operator)); T('同一个凭据不能再注册', r.s === 422, r);
  r = await call('GET', '/admin/api/passkeys', { cookie: as.operator }); T('列表：看得到自己的', r.s === 200 && r.j.passkeys.length === 1 && r.j.passkeys[0].name === 'Mac' && !('public_key' in r.j.passkeys[0]), r.j);
  r = await call('GET', '/admin/api/passkeys', { cookie: as.viewer }); T('别人看不到', r.s === 200 && r.j.passkeys.length === 0, r.j);
  T('注册留痕', !!(await one(`select 1 from admin_audit_log where action='passkey.add'`)));

  const email = 'ops@x.com';
  const start = async (password = PW) => call('POST', '/admin/api/login/passkey', { body: { email, password } });
  const finish = (p, password = PW) => call('POST', '/admin/api/login', { body: { email, password, passkey: p } });
  r = await start('wrong password!!'); T('第一步：密码错 → 401，不给挑战', r.s === 401 && !r.j.challenge, r);
  T('密码错记进失败次数', (await one(`select failed_logins n from admin_users where email=$1`, [email])).n === 1);
  r = await start(); T('第一步：密码对 → 挑战 + 凭据编号', r.s === 200 && r.j.challenge && r.j.ids[0] === M.id, r);
  const c1 = r.j.challenge;
  T('密码验证通过记审计', !!(await one(`select 1 from admin_audit_log where action='login.password' and admin_id=(select id from admin_users where email=$1)`, [email])));
  M.count = 5; r = await finish(sign(M, c1)); T('签名正确 → 登录成功，发 Cookie', r.s === 200 && /nbq_admin=/.test(r.h.get('Set-Cookie') || ''), r);
  r = await finish(sign(M, c1)); T('同一个挑战重放 → 401', r.s === 401, r);
  const bad = async (name, o) => { const s = await start(); const x = await finish(sign(M, s.j.challenge, o)); T(name + ' → 401', x.s === 401, x); await q(`update admin_users set failed_logins=0, locked_until=null`); await q('delete from admin_login_attempts') };
  await bad('别的来源', { origin: 'https://evil.example' });
  await bad('别的域名（rpId）', { rpId: 'evil.example' });
  await bad('计数倒退（疑似复制）', { count: 4 });
  await bad('别的私钥签的', { count: 9, key: dev().privateKey });
  await bad('没验证本人', { count: 9, flags: 0x01 });
  r = await call('POST', '/admin/api/login', { body: { email, password: PW, passkey: { id: 'x' } } }); T('参数不全 → 422', r.s === 422, r);

  const id = (await call('GET', '/admin/api/passkeys', { cookie: as.operator })).j.passkeys[0].id;
  r = await call('POST', '/admin/api/passkeys/delete', { body: { id }, cookie: as.viewer }); T('删别人的 → 404', r.s === 404, r);
  r = await call('POST', '/admin/api/passkeys/delete', { body: { id }, cookie: as.operator }); T('删自己的 → 200', r.s === 200, r);
  r = await start(); T('删完：没有挑战、编号为空', r.s === 200 && r.j.challenge === null && r.j.ids.length === 0, r);

  await add(dev(), await challengeFor(as.operator));
  const count = async () => (await one(`select (select count(*) from admin_passkeys where admin_id=u.id)::int k, (select count(*) from admin_challenges where admin_id=u.id)::int c from admin_users u where email=$1`, [email]));
  await start(); let n = await count(); T('停用前：有密钥和挑战', n.k === 1 && n.c >= 1, n);
  const opsId = (await one(`select id from admin_users where email=$1`, [email])).id;
  r = await call('POST', '/admin/api/admins/update', { body: { id: opsId, disable: true, reason: '设备丢了' }, cookie: as.owner });
  n = await count(); T('停用账号：通行密钥和挑战一起删', r.s === 200 && n.k === 0 && n.c === 0, { r, n });

  const AU = await import(path.join(K.dir, 'server/admin/auth.mjs'));
  T('恢复码宽容：少横线、多空格、大写都算同一个', new Set(['ab12-cd34', 'AB12CD34', ' ab12 cd34 ', 'ab12–cd34'].map(AU.recoveryHash)).size === 1);
  const mig = fs.readFileSync(path.join(K.dir, 'server/migrations/20270122_admin_passkeys.sql'), 'utf8');
  await q(mig); T('迁移可重复运行', true);
  await K.done();
} catch (e) { await K.done(e) }
