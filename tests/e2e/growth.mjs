// 我的网球手帐 端到端（ADR 0025 D9 测试表「端到端」一行，只这一条；D10 赛后卡片接手帐）：
//   真实前台 ↔ 真实 server/api/handler.mjs ↔ 真实 PostgreSQL（schema.sql），登录只把 Supabase 换成假的（同 fullstack.mjs）。
//   打完一场 → 赛后卡片「好了」→ 第二步书写区写一条、记下 → 库里 growth_logs 有这场（带 game_id 与笔记）
//   → 刷新重读后：手帐顶部卡不再出这场、球局详情行变「已记入网球手帐 · 查看」。
//   前台细节（开关关着不变、已记 / 已 skip 不出第二步、读失败照旧关卡……）归 tests/frontend/growth.js，这里不重复。
import fs from 'fs'; import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
import { startCluster, loadSchema } from '../pg/cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg'), { chromium } = require('playwright');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
const { handleApi } = await import(path.join(DIR, 'server/api/handler.mjs')), { makeVerifier } = await import(path.join(DIR, 'server/api/jwt.mjs')), { makeDb } = await import(path.join(DIR, 'server/api/db.mjs'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const SB = 'https://xosrdkrkfxkdrwldfhac.supabase.co';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, n = 40) => { for (let i = 0; i < n; i++) { try { if (await fn()) return true } catch (_) { } await sleep(250) } return false };

const c = startCluster(); let admin, br;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  admin = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 2 });
  await admin.query(`create role nbq_api login in role nbq_user, nbq_service`);
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = { ...(await crypto.subtle.exportKey('jwk', kp.publicKey)), alg: 'ES256', kid: 'k1' }, ISS = SB + '/auth/v1', b64 = x => Buffer.from(x).toString('base64url');
  const token = async sub => { const h = b64(JSON.stringify({ alg: 'ES256', kid: 'k1' })), p = b64(JSON.stringify({ iss: ISS, aud: 'authenticated', sub, exp: Math.floor(Date.now() / 1000) + 3000 }));
    return h + '.' + p + '.' + b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, kp.privateKey, new TextEncoder().encode(h + '.' + p))) };
  const deps = { verify: makeVerifier({ url: SB, fetch: async () => ({ ok: true, json: async () => ({ keys: [jwk] }) }) }),
    db: makeDb(async () => { const cl = new pg.Client({ host: c.host, port: c.port, user: 'nbq_api', database: 'nbq' }); await cl.connect(); return cl }) };

  // ---- 数据：我（H）和球友 Pat（P）5 小时前在 Glen Iris 打了一场单打（90 分钟，已结束 3.5 小时：过了赛后卡片的 1 小时、在 7 天窗口内）----
  const AH = '11111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa', AP = '22222222-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  await admin.query(`insert into users(auth_id, phone_e164, nickname, last_initial, utr, pact_accepted_at) values ($1,'+61412345678','Sam','L',5.5, now()), ($2,'+61400000002','Pat','W',5.5, now())`, [AH, AP]);
  const H = (await admin.query('select id from users where auth_id=$1', [AH])).rows[0].id, P = (await admin.query('select id from users where auth_id=$1', [AP])).rows[0].id;
  await admin.query(`insert into suburbs(name, postcode, centroid) values ('Glen Iris','3146','POINT(145.05 -37.86)')`);
  const V = (await admin.query(`insert into venues(name, short_name, suburb, postcode, location, surfaces, status) values ('Glen Iris Tennis Club','Glen Iris','Glen Iris','3146', st_makepoint(145.05, -37.86)::geography, '{hard}', 'active') returning id`)).rows[0].id;
  const GF = (await admin.query(`insert into games(share_code, host_id, venue_id, starts_at, duration_min, game_type, capacity, utr_min, utr_max, join_mode, visibility) values ('e2eg01',$1,$2, now()-interval '5 hours', 90,'singles',2,3,8,'approve','public') returning id`, [P, V])).rows[0].id;
  await admin.query(`insert into game_participants(game_id, user_id, status, approved_at, created_at) values ($1,$2,'approved', now()-interval '1 day', now()-interval '2 days')`, [GF, H]);
  const logsOf = async () => (await admin.query(`select l.game_id, l.fmt, l.place, l.opponents, array(select n.body from growth_notes n where n.log_id = l.id order by n.pos) notes from growth_logs l where l.user_id = $1`, [H])).rows;

  const exe = [process.env.NBQ_CHROMIUM, '/opt/pw-browsers/chromium'].find(x => x && fs.existsSync(x));
  br = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox'] });
  for (const f of ['南伴球_PWA.html', '南伴球_Web.html']) {
    for (const t of ['growth_logs', 'growth_skips', 'game_feel', 'impressions', 'player_prefs']) await admin.query(`delete from ${t}`);   // 两个文件各自从「没反馈、没记」开始（growth_notes 随 growth_logs 级联删）
    const W = f.includes('Web'), tag = s => `${W ? 'Web' : 'PWA'} ${s}`;
    const ctx = await br.newContext({ viewport: W ? { width: 1360, height: 860 } : { width: 390, height: 844 } });
    await ctx.addInitScript(() => { try { localStorage.setItem('nbq_ff_growth', '1') } catch (_) { } });   // 手帐开关（正式站默认关，ADR 0025）
    const page = await ctx.newPage(), perr = []; page.on('pageerror', e => perr.push(e.message));
    const AT = await token(AH);
    await page.route('https://nanbanqiu.app/**', async r => { const rq = r.request(), u = new URL(rq.url());
      if (u.pathname.startsWith('/vendor/')) return r.abort();
      if (!u.pathname.startsWith('/api/')) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, f)) });
      const init = { method: rq.method(), headers: rq.headers() }; const pd = rq.postData(); if (pd) init.body = pd;
      const res = await handleApi(new Request(u.toString(), init), deps), body = Buffer.from(await res.arrayBuffer());
      if (process.env.E2E_DEBUG && rq.method() !== 'GET') console.log('API', rq.method(), u.pathname, pd || '', '→', res.status, body.toString().slice(0, 160));
      r.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body }) });
    await page.route(SB + '/**', r => { const v = r.request().url().includes('/verify');
      r.fulfill({ status: v ? 200 : 204, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: v ? JSON.stringify({ access_token: AT, refresh_token: 'RT', expires_in: 3000, user: { id: AH, phone: '61412345678' } }) : '' }) });
    await page.route(url => !/^https:\/\/(nanbanqiu\.app|xosrdkrkfxkdrwldfhac\.supabase\.co)\//.test(url.toString()), r => r.abort());
    const ready = () => page.evaluate(() => !!ME && !(typeof NBQ_STALE !== 'undefined' && NBQ_STALE) && Object.keys(VEN).length > 0 && GROWTH.ok && GAMES.length > 0);
    const tap = sel => page.evaluate(s => { const e = document.querySelector(s); if (!e) return false; e.click(); return true }, sel);
    const shut = () => page.evaluate(() => { try { closeSheet() } catch (_) { } try { closeModal() } catch (_) { } });
    const layer = () => page.evaluate(() => { const l = document.querySelector('#sheet.show,#mbg.show'); return l ? (l.querySelector('.rc2') ? 'rc2|' : l.querySelector('.rc') ? 'rc|' : '?|') + (l.querySelector('.rc2,.rc') || l).innerText.replace(/\s+/g, ' ').trim() : '' });
    const row = () => page.evaluate(g => { const o = document.getElementById('rowT'); if (o) o.remove(); const d = document.createElement('div'); d.id = 'rowT'; d.innerHTML = rcEntryHTML(V(GAMES.find(x => x.id === g))); document.body.appendChild(d); return d.innerText.replace(/\s+/g, ' ').trim() }, GF);   // 挂进页面再取 innerText（不挂时没有排版，行内两段会粘在一起）   // 球局详情的那一行（与 frontend/growth.js 同一取法）
    const topCard = async () => { await shut(); if (W) await tap('#tabs [data-tab="growth"]'); else { await page.evaluate(() => go('me')); await sleep(200); await tap('[data-a="szGo"]') } await sleep(300); return page.evaluate(() => SZ.pg ? SZ.pg.id : null) };   // 打开手帐页，顶部「打完没写」卡是哪场

    // 登录（同 fullstack.mjs：登录框重画会把元素换掉，整段重来，最多 10 次）
    await page.goto('https://nanbanqiu.app/'); await page.waitForFunction(() => typeof openAuth === 'function' && typeof nbqApply === 'function', null, { timeout: 30000 });
    let otpOk = false;
    for (let i = 0; i < 10 && !otpOk; i++) {
      try { await page.evaluate(() => { openAuth(null) }); await page.fill('#ph', '0412 345 678', { timeout: 3000 }); await page.click('[data-a="sendCode"]', { timeout: 3000 }); await page.waitForFunction(() => { const o = document.getElementById('otp'); return !!o && typeof o.oninput === 'function' }, null, { timeout: 5000 }); await page.fill('#otp', '123456', { timeout: 3000 }); otpOk = true } catch (_) { await sleep(300) }
    }
    T(tag('登录（真实接口读入，含手帐）'), otpOk && await until(ready, 160), await page.evaluate(() => ({ me: !!ME, growth: typeof GROWTH !== 'undefined' && GROWTH.ok, games: GAMES.length })));

    // 做之前：详情行请填反馈、手帐顶部卡是这场
    T(tag('做之前：详情行「第 N 场打完啦 · 顺手记一下」、手帐顶部卡是这场'), await until(async () => /打完啦/.test(await row()) && (await topCard()) === GF), [await row(), await topCard()]);   // 手帐页第一次打开要现画，固定等 300ms 本机偶发读到空

    // 打完一场 → 赛后卡片「好了」→ 第二步
    await shut(); await page.evaluate(g => rcOpen(g), GF); await page.waitForSelector('.rc [data-rc="done"]', { state: 'attached', timeout: 15000 }); await tap('.rc [data-rc="done"]');
    T(tag('「好了」后同卡翻到第二步「趁热复盘一下？」'), await until(async () => /^rc2\|✓ ?反馈已保存 趁热复盘一下？/.test(await layer()), 40), await layer());
    // 第二步书写区写一条（回车成条）→ 记下
    await page.evaluate(t => { const ta = document.querySelector('.rc2 .sz-ci'); ta.focus(); ta.value = t; ta.dispatchEvent(new Event('input', { bubbles: true })); ta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, keyCode: 13 })) }, '网前站远一点');
    await tap('.rc2 [data-z2="save"]');
    T(tag('记下后卡里回「✓ 已记入网球手帐」再收起'), await until(async () => /^rc2\|✓ ?已记入网球手帐$/.test(await layer()), 40) && await until(async () => (await layer()) === '', 40), await layer());
    const lg = await logsOf();
    T(tag('库里有这场：growth_logs 带 game_id、单打、球场、球友，笔记一条'), lg.length === 1 && lg[0].game_id === GF && lg[0].fmt === 'single' && /Glen Iris/.test(lg[0].place || '') && JSON.stringify(lg[0].opponents) === '["Pat"]' && JSON.stringify(lg[0].notes) === '["网前站远一点"]', lg);
    T(tag('赛后反馈也存了（第一步照旧）'), (await admin.query(`select 1 from game_feel where game_id = $1 and user_id = $2 and closed_at is not null`, [GF, H])).rowCount === 1);

    // 刷新（重新读入）后：顶部卡不再出这场、详情行变「已记入网球手帐 · 查看」
    await page.reload(); T(tag('刷新后重新读入'), await until(ready, 160));
    T(tag('刷新后：详情行「已记入网球手帐 · 查看」'), await until(async () => (await row()) === '已记入网球手帐 查看'), await row());
    T(tag('刷新后：手帐顶部卡不再出这场'), (await topCard()) !== GF, await topCard());
    T(tag('无脚本错误'), perr.length === 0, perr); await ctx.close();
  }
} catch (e) { fail++; console.log('FAIL 异常 ' + String((e && (e.stack || e.message)) || JSON.stringify(e)).slice(0, 1500)) } finally { try { await br?.close() } catch (_) { } try { await admin?.end() } catch (_) { } c.stop() }
console.log(`\ngrowth_e2e: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
