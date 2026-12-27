// #195 网页新增管理员 + 首次登录强制改密码（迁移 20270123_admin_web_add）：接口层 + 库函数。
import fs from 'fs'; import path from 'path';
import { adminKit } from './admin_kit.mjs';

const K = await adminKit('admin_web_add'); const { T, call, as, q, one } = K; const PW = 'correct horse battery';
try {
  const AU = await import(path.join(K.dir, 'server/admin/auth.mjs'));
  const add = (body, ck = as.owner) => call('POST', '/admin/api/admins/add', { body, cookie: ck });
  const ok = { email: 'New@X.com', name: '新人', role: 'operator', reason: '加一个运营' };
  let r = await add(ok, as.operator); T('运营不能新增 → 403', r.s === 403, r);
  r = await add({ ...ok, reason: '' }); T('没理由 → 拒绝', r.s === 422, r);
  for (const b of [{ ...ok, email: 'x' }, { ...ok, name: ' ' }, { ...ok, role: 'root' }]) { r = await add(b); T('参数不合法 → 422 ' + JSON.stringify(b).slice(0, 50), r.s === 422, r) }
  r = await add(ok); T('新增成功：回临时密码、10 个恢复码、验证器链接', r.s === 200 && r.j.password.length >= 12 && r.j.recovery_codes.length === 10 && /^otpauth:/.test(r.j.totp_uri) && r.j.email === 'new@x.com', r.j);
  const { password, recovery_codes } = r.j;
  r = await add(ok); T('同一邮箱不能再加', r.s === 422, r);
  T('库里：标记要改密码、密码是哈希', !!(await one(`select 1 from admin_users where email='new@x.com' and must_change_pw and password_hash like 'scrypt$%'`)));
  T('留痕 admin.manage', !!(await one(`select 1 from admin_audit_log where action='admin.manage' and target='new@x.com'`)));

  const login = async (pw, rc) => { const x = await call('POST', '/admin/api/login', { body: { email: 'new@x.com', password: pw, recovery: rc } }); return { s: x.s, ck: 'nbq_admin=' + ((x.h.get('Set-Cookie') || '').match(/nbq_admin=([^;]+)/) || [])[1] } };
  const a = await login(password, recovery_codes[0]); T('临时密码 + 恢复码能登录', a.s === 200, a);
  r = await call('GET', '/admin/api/me', { cookie: a.ck }); T('/me 告诉页面要改密码', r.s === 200 && r.j.must_change === true, r.j);
  r = await call('GET', '/admin/api/reports', { cookie: a.ck }); T('没改密码前做别的 → 403 admin_must_change_password', r.s === 403 && r.j.error === 'admin_must_change_password', r);
  const b = await login(password, recovery_codes[1]);
  const pw = (body, ck = a.ck) => call('POST', '/admin/api/password', { body, cookie: ck });
  r = await pw({ old: 'wrong password!!', new: 'a new long password' }); T('旧密码不对 → 422', r.s === 422, r);
  const fw = [...password].map(c => String.fromCharCode(c.charCodeAt(0) + (c > ' ' && c <= '~' ? 0xfee0 : 0))).join('');
  r = await pw({ old: password, new: fw }); T('全角写法的临时密码不算新密码 → 422', r.s === 422, r);
  r = await pw({ old: password, new: 'short' }); T('新密码太短 → 422', r.s === 422, r);
  r = await pw({ old: password, new: password }); T('新旧一样 → 422', r.s === 422, r);
  r = await pw({ old: password, new: 'a new long password' }); T('改密码成功', r.s === 200, r);
  r = await call('GET', '/admin/api/reports', { cookie: a.ck }); T('改完能做事，当前会话还在', r.s === 200, r);
  r = await call('GET', '/admin/api/me', { cookie: b.ck }); T('别的会话被撤销', r.s === 401, r);
  T('新密码能登录、临时密码不行', (await login('a new long password', recovery_codes[2])).s === 200 && (await login(password, recovery_codes[3])).s === 401);
  T('改密码留痕', !!(await one(`select 1 from admin_audit_log where action='password.change'`)));
  r = await call('POST', '/admin/api/password', { body: { old: PW, new: 'another long password' }, cookie: as.viewer }); T('只读也能改自己的密码', r.s === 200, r);
  const guess = () => call('POST', '/admin/api/password', { body: { old: 'wrong password!!', new: 'yet another long one' }, cookie: as.viewer });
  for (let i = 0; i < 4; i++) await guess();
  r = await call('GET', '/admin/api/me', { cookie: as.viewer }); T('旧密码错 4 次：会话还在', r.s === 200, r);
  await guess(); r = await call('GET', '/admin/api/me', { cookie: as.viewer }); T('第 5 次：会话全部撤销、账号锁定', r.s === 401 && !!(await one(`select 1 from admin_users where email='view@x.com' and locked_until > now()`)), r);
  await q(fs.readFileSync(path.join(K.dir, 'server/migrations/20270123_admin_web_add.sql'), 'utf8')); T('迁移可重复运行', true);
  await K.done();
} catch (e) { await K.done(e) }
