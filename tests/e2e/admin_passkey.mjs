// #46 通行密钥端到端：真实后台页面 ↔ 真实 server/admin/api.mjs ↔ 真实 PostgreSQL；认证器用 Chrome 的虚拟认证器（CDP WebAuthn）。
//   rpId 不能是 IP，所以页面挂在 localhost 上。覆盖：没注册时的提示 → 验证码登录 → 我的账号注册 → 退出 → 用通行密钥登录 → 删除。
import fs from 'fs'; import { createRequire } from 'module'; import http from 'http'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
import { startCluster, loadSchema } from '../pg/cluster.mjs';
const require = createRequire(import.meta.url), pg = require('pg'), { chromium } = require('playwright');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
const AU = await import(pathToFileURL(path.join(DIR, 'server/admin/auth.mjs'))), API = await import(pathToFileURL(path.join(DIR, 'server/admin/api.mjs')));
const HTML = fs.readFileSync(path.join(DIR, '南伴球_后台.html'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, n = 60) => { for (let i = 0; i < n; i++) { try { if (await fn()) return true } catch (_) { } await sleep(100) } return false };

const c = startCluster(); let su, br, srv;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  c.psql('nbq', `-c "alter role nbq_admin_api login"`);
  su = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 3 });
  const PW = 'correct horse battery', SEC = AU.newTotpSecret();
  await su.query(`insert into admin_users(email,name,role,password_hash,totp_secret,recovery_hashes) values ('han@x.com','Han','owner',$1,$2,'{}')`, [AU.hashPassword(PW), SEC]);
  let clock = 1_800_000_000_000;
  const connect = async () => { const cl = new pg.Client({ host: c.host, port: c.port, user: 'nbq_admin_api', database: 'nbq' }); await cl.connect(); return cl };
  srv = http.createServer(async (req, res) => {
    const chunks = []; for await (const b of req) chunks.push(b);
    if (!req.url.startsWith('/admin/api')) { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(HTML) }
    const h = new Headers(); for (const [k, v] of Object.entries(req.headers)) h.set(k, String(v));
    const r = await API.handleAdmin(new Request('http://' + req.headers.host + req.url, { method: req.method, headers: h, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) }), { connect, hosts: ['localhost'], now: () => clock });
    const out = {}; r.headers.forEach((v, k) => { out[k] = v }); res.writeHead(r.status, out); res.end(await r.text());
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const exe = [process.env.NBQ_CHROMIUM, '/opt/pw-browsers/chromium'].find(x => x && fs.existsSync(x));
  br = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox'] });
  const ctx = await br.newContext({ viewport: { width: 1360, height: 900 } }), p = await ctx.newPage(); const pe = []; p.on('pageerror', e => pe.push(e.message));
  p.on('dialog', d => d.accept());
  const cdp = await ctx.newCDPSession(p); await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  await p.goto(`http://localhost:${srv.address().port}/admin`);
  const vis = s => p.evaluate(s => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' }, s);
  const err = () => p.evaluate(() => { const e = document.getElementById('lgErr'); return e.hidden ? '' : e.textContent });
  const text = () => p.evaluate(() => document.getElementById('page').innerText);
  await until(() => vis('#lgKey'));
  await p.fill('#lgEmail', 'han@x.com'); await p.fill('#lgPw', PW); await p.click('#lgKey');
  T('没注册过：提示先用验证码登录', await until(async () => /还没注册通行密钥/.test(await err())), await err());
  clock += 30e3; await p.fill('#lgPw', PW); await p.fill('#lgCode', AU.totp(SEC, clock)); await p.click('.go');
  T('验证码登录照旧', await until(() => vis('#app')));
  T('我的账号有通行密钥卡片', await until(async () => /通行密钥/.test(await text()) && /还没有/.test(await text())), await text());
  await p.click('[data-pk="add"]');
  T('注册成功，列表出现一条', await until(async () => (await su.query('select count(*)::int n from admin_passkeys')).rows[0].n === 1 && await vis('[data-pk="del"]')), await text());
  await p.evaluate(() => logout()); await until(() => vis('#lgKey'));
  await p.fill('#lgEmail', 'han@x.com'); await p.fill('#lgPw', PW); await p.click('#lgKey');
  T('用通行密钥登录进后台（不用验证码）', await until(() => vis('#app')), await err());
  T('用过的时间记下了', !!(await su.query('select last_used_at from admin_passkeys')).rows[0].last_used_at);
  await until(() => vis('[data-pk="del"]')); await p.click('[data-pk="del"]');
  T('删除后列表清空', await until(async () => (await su.query('select count(*)::int n from admin_passkeys')).rows[0].n === 0 && /还没有。/.test(await text())), await text());
  // ---- #195 网页新增管理员 → 新人首次登录被要求改密码 ----
  await p.evaluate(() => { S.page = 'admin'; render() }); await until(() => vis('#adEmail'));
  await p.fill('#adEmail', 'amy@x.com'); await p.fill('#adName', 'Amy'); await p.fill('#adWhy', '加一个运营'); await p.click('[data-ad="add"]');
  T('新增后一次性显示临时密码和恢复码', await until(async () => /临时密码：/.test(await text())), await text());
  const got = await text(), temp = got.match(/临时密码：(\S+)/)[1], rc = got.match(/[0-9a-f]{4}-[0-9a-f]{4}/)[0];
  await p.click('[data-ad="done"]'); T('收起后页面上没有临时密码了', await until(async () => !(await text()).includes(temp)));
  await p.evaluate(() => logout()); await until(() => vis('#lgKey'));
  await p.fill('#lgEmail', 'amy@x.com'); await p.fill('#lgPw', temp); await p.click('#lgAlt'); await p.fill('#lgCode', rc); await p.click('.go');
  T('新人用临时密码 + 恢复码进后台，只看到改密码', await until(async () => /改掉之后才能做别的/.test(await text()) && !/通行密钥/.test(await text())), await text());
  await p.fill('#pwOld', temp); await p.fill('#pwNew', 'a brand new password'); await p.fill('#pwNew2', 'a brand new password'); await p.click('[data-ad="pw"]');
  T('改完密码恢复正常的账号页', await until(async () => !/改掉之后才能做别的/.test(await text()) && /通行密钥/.test(await text())), await text());
  T('没有页面报错', !pe.length, pe);
} catch (e) { fail++; console.log('FAIL 异常 ' + (e.stack || e).toString().slice(0, 800)) }
finally { try { await br?.close() } catch (_) { } try { srv?.close() } catch (_) { } try { await su?.end() } catch (_) { } c.stop() }
console.log(`admin_passkey_e2e: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
