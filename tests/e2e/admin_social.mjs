// #1621 后台「俱乐部活动待核对」：上线的能撤回（真页面 ↔ 真 server/admin/api.mjs ↔ 真 PostgreSQL）。夹具同 admin_ops.mjs。
import fs from 'fs'; import { createRequire } from 'module'; import http from 'http'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
import { startCluster, loadSchema } from '../pg/cluster.mjs';
const require = createRequire(import.meta.url), pg = require('pg'), { chromium } = require('playwright');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
const AU = await import(pathToFileURL(path.join(DIR, 'server/admin/auth.mjs'))), API = await import(pathToFileURL(path.join(DIR, 'server/admin/api.mjs')));
const HTML = fs.readFileSync(path.join(DIR, '南伴球_后台.html'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 6000) => { const end = Date.now() + ms; while (Date.now() < end) { try { if (await fn()) return true } catch (_) { } await sleep(80) } return false };

const c = startCluster(); let su, br, srv;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  c.psql('nbq', `-c "alter role nbq_admin_api login"`);
  su = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 3 });
  const q = (s, p) => su.query(s, p), one = async (s, p) => (await q(s, p)).rows[0];
  const PW = 'correct horse battery', SEC = AU.newTotpSecret(), PH = AU.hashPassword(PW);
  for (const [e, n, r] of [['han@x.com', 'Han', 'owner'], ['ops@x.com', 'Amy', 'operator'], ['view@x.com', 'Leo', 'viewer']])
    await q(`insert into admin_users(email,name,role,password_hash,totp_secret,recovery_hashes) values ($1,$2,$3,$4,$5,'{}')`, [e, n, r, PH, SEC]);
  let un = 0; const user = async (nick, o = {}) => one(`insert into users(phone_e164,nickname,utr,gender,pact_accepted_at,home_city) values ($1,$2,5,$3,now(),'melb') returning id, member_no::int as no`, ['+6142' + String(++un).padStart(7, '0'), nick, o.gender ?? 'm']);

  let clock = 1_800_000_000_000;
  const connect = async () => { const cl = new pg.Client({ host: c.host, port: c.port, user: 'nbq_admin_api', database: 'nbq' }); await cl.connect(); return cl };
  srv = http.createServer(async (req, res) => {
    const chunks = []; for await (const b of req) chunks.push(b);
    if (!req.url.startsWith('/admin/api')) { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(HTML) }
    const h = new Headers(); for (const [k, v] of Object.entries(req.headers)) h.set(k, String(v)); h.set('CF-Connecting-IP', '203.0.113.9');
    const r = await API.handleAdmin(new Request('http://' + req.headers.host + req.url, { method: req.method, headers: h, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) }), { connect, hosts: ['127.0.0.1'], now: () => clock });
    const out = {}; r.headers.forEach((v, k) => { out[k] = v }); res.writeHead(r.status, out); res.end(await r.text());
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const URL0 = `http://127.0.0.1:${srv.address().port}/admin`;
  const exe = [process.env.NBQ_CHROMIUM, '/opt/pw-browsers/chromium'].find(x => x && fs.existsSync(x));
  br = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox'] });
  const vis = (p, s) => p.evaluate(s => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0 }, s);
  const txt = (p, s) => p.evaluate(s => document.querySelector(s)?.innerText || '', s);
  // 登录一个角色，返回 {p, pe}：pe 收集页面错误和未处理的异步错误（await 里抛的错不算 pageerror）
  const session = async email => {
    const ctx = await br.newContext({ viewport: { width: 1360, height: 900 }, acceptDownloads: true }), p = await ctx.newPage(), pe = [];
    p.on('pageerror', e => pe.push(e.message)); await p.addInitScript(() => addEventListener('unhandledrejection', e => console.error('UNHANDLED ' + (e.reason && e.reason.message))));
    p.on('console', m => { if (m.text().startsWith('UNHANDLED')) pe.push(m.text()) });
    await p.goto(URL0); await until(() => vis(p, '#lgEmail'));
    clock += 30e3; await p.fill('#lgEmail', email); await p.fill('#lgPw', PW); await p.fill('#lgCode', AU.totp(SEC, clock)); await p.click('.go');
    T(`${email} 登录进后台`, await until(() => vis(p, '#app')));
    return { p, pe, ctx };
  };
  const goPage = async (p, k) => { await p.click(`#nav [data-pg="${k}"]`); await until(async () => (await txt(p, '#pt')).length > 0) };
  const reload = async p => { await p.reload(); await until(() => vis(p, '#app')) };

  const V = (await one(`insert into venues(name, short_name, suburb, location, status, city) values ('Undo Test TC','Undo TC','Kew', st_setsrid(st_makepoint(145.03, -37.80), 4326)::geography, 'active', 'melb') returning id`)).id;
  const S = await one(`insert into venue_sessions(venue_id, title, kind, access, visitors) values ($1, 'Friday Night Social', 'social', 'drop_in', 'yes') returning id, no::int as no`, [V]);
  await q(`insert into venue_session_times(session_id, repeat, dow, start_time) values ($1, 'weekly', '{5}', '19:00')`, [S.id]);
  const st = async () => (await one(`select status from venue_sessions where id=$1`, [S.id])).status;
  const { p, pe, ctx } = await session('ops@x.com');
  let ask = '', yes = true; p.on('dialog', d => { ask = d.message(); return yes ? d.accept() : d.dismiss() });
  const btn = k => `[data-svr="${k}"][data-no="${S.no}"]`, has = s => p.evaluate(s => !!document.querySelector(s), s);
  const tab = async k => { await p.click(`[data-svr="tab"][data-st="${k}"]`); return until(() => has(`[data-no="${S.no}"]`)) };
  await goPage(p, 'review');
  T('草稿页列出来', await until(() => has(btn('active'))));
  await p.click(btn('active'));
  T('上线后从草稿页消失', await until(async () => !(await has(btn('ended'))) && await st() === 'active'));
  T('「上线」页找得到，有改回草稿 / 暂停 / 结束', await tab('active') && await has(btn('draft')) && await has(btn('paused')) && await has(btn('ended')));
  yes = false; await p.click(btn('draft')); await sleep(400);
  T('撤回要确认，点取消不改', /看不到/.test(ask) && await st() === 'active', ask);
  yes = true; await p.click(btn('paused'));
  T('暂停 → 库里 paused', await until(async () => await st() === 'paused'));
  T('「暂停」页能恢复上线', await tab('paused') && await has(btn('active')));
  await p.click(btn('draft'));
  T('改回草稿 → 库里 draft', await until(async () => await st() === 'draft'));
  await reload(p); await goPage(p, 'review');
  T('刷新页面后回到草稿页、它还在', await until(() => has(btn('active'))));
  await p.click(btn('ended')); await until(async () => await st() === 'ended');
  T('「已结束」页能改回草稿', await tab('ended') && await has(btn('draft')));
  // 保鲜（ADR 0036）：该复核了、停一次、改电话、指标行、机器提醒
  const answers = []; p.removeAllListeners('dialog'); p.on('dialog', d => { ask = d.message(); return d.accept(d.type() === 'prompt' ? answers.shift() ?? '' : undefined) });
  await p.click(btn('draft')); await until(async () => await st() === 'draft');
  await reload(p); await goPage(p, 'review'); await until(() => has(btn('active'))); await p.click(btn('active')); await until(async () => await st() === 'active');
  await q(`update venue_sessions set next_check_at = mel_today() + 3 where id=$1`, [S.id]);
  T('「该复核了」列出快到期的', await tab('due') && await has(btn('active')));
  T('指标行在', await until(async () => /14 天内要复核 1/.test(await txt(p, '#page'))), (await txt(p, '#page')).slice(0, 300));
  const today = (await one(`select mel_today()::text d`)).d;
  answers.push(today, ''); await p.click(btn('date'));
  T('停一次 → 库里记了取消、页面写出来', await until(async () => +(await one(`select count(*)::int n from venue_session_dates where change='cancel'`)).n === 1) && await until(async () => new RegExp(today + ' 停办').test(await txt(p, '#page'))));
  answers.push('03 9123 4567'); await p.click(btn('phone'));
  T('补电话 → 球场有了、行里显示', await until(async () => (await one(`select contact_phone from venues where id=$1`, [V])).contact_phone === '03 9123 4567') && await until(async () => /电话：03 9123 4567/.test(await txt(p, '#page'))));
  await p.click(btn('active'));
  T('复核过：离开「该复核了」', await until(async () => !(await has(btn('active')))));
  await q(`insert into venue_suggestions(venue_id, payload, origin, target, target_id, op, changes, evidence) values ($1, '{"v":2}', 'machine', 'venue', $1, 'flag', '{}', '{"url":"https://a.example.org","note":"页面有变化：周五 7pm"}')`, [V]);
  await reload(p); await goPage(p, 'review');
  T('机器提醒在待审核里，标「页面有变化」并带读到的字', await until(async () => /页面有变化[\s\S]*周五 7pm/.test(await txt(p, '#page'))));
  T('全程没有页面错误', !pe.length, pe); await ctx.close();
} catch (e) { fail++; console.log('FAIL 异常 ' + (e.stack || e).toString().slice(0, 800)) }
finally { try { await br?.close() } catch (_) { } try { srv?.close() } catch (_) { } try { await su?.end() } catch (_) { } c.stop() }
console.log(`admin_social: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
