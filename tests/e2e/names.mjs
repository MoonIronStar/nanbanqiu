// 写个名字就加入端到端（#2181）：浏览器里的真实前台 ↔ 真实 handler ↔ 真实 PostgreSQL，cookie 由浏览器自己存。
//   发起人拿链接 → 不登录写名字加入 → 重开还认得 → 退出 → 再加入 → 发起人移出 → 同一手机写名字 / 登录后用账号都进不来；反过来账号被移出后写名字也进不来。只把 Supabase 换成假的。
import fs from 'fs'; import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
import { startCluster, loadSchema } from '../pg/cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg'), { chromium } = require('playwright');
const DIR = process.env.NBQ_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { handleApi } = await import(path.join(DIR, 'server/api/handler.mjs')), { makeVerifier } = await import(path.join(DIR, 'server/api/jwt.mjs')), { makeDb } = await import(path.join(DIR, 'server/api/db.mjs'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const SB = 'https://xosrdkrkfxkdrwldfhac.supabase.co', sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, n = 60) => { for (let i = 0; i < n; i++) { try { if (await fn()) return true } catch (_) { } await sleep(250) } return false };
const c = startCluster(); let admin, br;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  admin = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 2 });
  const q = async (s, p) => (await admin.query(s, p)).rows;
  await q(`create role nbq_api login in role nbq_user, nbq_service`);
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = { ...(await crypto.subtle.exportKey('jwk', kp.publicKey)), alg: 'ES256', kid: 'k1' };
  const b64 = x => Buffer.from(x).toString('base64url');
  const token = async sub => { const h = b64(JSON.stringify({ alg: 'ES256', kid: 'k1' })), p = b64(JSON.stringify({ iss: SB + '/auth/v1', aud: 'authenticated', sub, exp: Math.floor(Date.now() / 1000) + 3000 }));
    return h + '.' + p + '.' + b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, kp.privateKey, new TextEncoder().encode(h + '.' + p))) };
  const deps = { verify: makeVerifier({ url: SB, fetch: async () => ({ ok: true, json: async () => ({ keys: [jwk] }) }) }), switchesTtlMs: 0,
    db: makeDb(async () => { const cl = new pg.Client({ host: c.host, port: c.port, user: 'nbq_api', database: 'nbq' }); await cl.connect(); return cl }) };
  const AH = '11111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa', AP = '22222222-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  await q(`insert into users(auth_id, phone_e164, nickname, last_initial, utr, pact_accepted_at) values ($1,'+61412345678','Han','L',5.5, now()), ($2,'+61400000002','Pat','W',5.5, now())`, [AH, AP]);
  const uid = async a => (await q('select id from users where auth_id=$1', [a]))[0].id, H = await uid(AH), P = await uid(AP);
  await q(`insert into suburbs(name, postcode, centroid) values ('Glen Iris','3146','POINT(145.05 -37.86)')`);
  const V = (await q(`insert into venues(name, short_name, suburb, postcode, location, surfaces, status) values ('Glen Iris Tennis Club','Glen Iris','Glen Iris','3146', st_makepoint(145.05, -37.86)::geography, '{hard}', 'active') returning id`))[0].id;

  const exe = process.env.NBQ_CHROMIUM || (fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : null);
  br = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox'] });
  for (const f of ['南伴球_PWA.html', '南伴球_Web.html']) {
    const W = f.includes('Web'), errs = []; await q('delete from game_names'); await q('delete from game_participants'); await q('delete from games'); await q('delete from rate_hits');
    const open = async (sub, phone) => { const ctx = await br.newContext({ viewport: W ? { width: 1360, height: 860 } : { width: 390, height: 844 } }), AT = await token(sub);
      await ctx.addInitScript(() => { try { localStorage.setItem('nbq_ff_names', '1'); localStorage.setItem('nbq_ff_avail', '0'); localStorage.setItem('nbq_ff_pn_bar', '0') } catch (_) { } });
      const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message));
      await pg.route(url => !/^https:\/\/(nanbanqiu\.app|xosrdkrkfxkdrwldfhac\.supabase\.co)\//.test(url.toString()), r => r.abort());
      await pg.route('https://nanbanqiu.app/**', async r => { const rq = r.request(), u = new URL(rq.url());
        if (u.pathname.startsWith('/vendor/')) return r.abort();
        if (!u.pathname.startsWith('/api/')) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, f)) });
        // 拦截到的请求头不一定带 Cookie：从浏览器自己存的里取（发没发、范围对不对仍由浏览器判断）
        const ck = (await ctx.cookies(rq.url())).map(x => x.name + '=' + x.value).join('; '), init = { method: rq.method(), headers: { ...rq.headers(), ...(ck ? { cookie: ck } : {}) } }; if (rq.postData()) init.body = rq.postData();
        const res = await handleApi(new Request(u.toString(), init), deps), body = Buffer.from(await res.arrayBuffer());
        if (process.env.E2E_DEBUG && rq.method() !== 'GET') console.log('API', rq.method(), u.pathname, '→', res.status, body.toString().slice(0, 160));
        r.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body }) });
      await pg.route(SB + '/**', r => { const v = r.request().url().includes('/verify');
        r.fulfill({ status: v ? 200 : 204, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: v ? JSON.stringify({ access_token: AT, refresh_token: 'RT', expires_in: 3000, user: { id: sub, phone } }) : '' }) });
      return { ctx, pg } };
    const ready = pg => pg.waitForFunction(() => typeof openAuth === 'function' && typeof nbqApply === 'function', null, { timeout: 30000 });
    // 和 board.mjs 一样按条件重试：启动读入会把登录框重画一次
    const login = async pg => { let ok = false; for (let i = 0; i < 5 && !ok; i++) { try { await pg.evaluate(() => openAuth(null)); await pg.fill('#ph', '0412 345 678', { timeout: 3000 }); await pg.click('[data-a="sendCode"]', { timeout: 3000 }); await pg.waitForFunction(() => typeof document.getElementById('otp')?.oninput === 'function', null, { timeout: 5000 }); await pg.fill('#otp', '123456', { timeout: 3000 }); ok = true } catch (_) { } }
      await pg.waitForFunction(() => typeof ME !== 'undefined' && ME && ME.name, null, { timeout: 20000 }) };
    const text = pg => pg.evaluate(() => document.querySelector('#names')?.innerText || ''), toast = pg => pg.evaluate(() => document.querySelector('#toast')?.textContent || '');
    const mine = (pg, n) => until(() => pg.evaluate(n => document.querySelectorAll('#names .nm-g').length === 1 && document.querySelectorAll('#names .nm-s.me').length === n, n));
    const yes = (pg, t) => pg.locator('[id^="nbqask"]').getByRole('button', { name: t, exact: true }).click({ timeout: 5000 });
    const visit = async (pg, code) => { await pg.goto('https://nanbanqiu.app/b/' + code); await until(async () => /Glen Iris/.test(await text(pg))) };
    const write = async (pg, name) => { await pg.click('#names .go'); await pg.fill('#nmName', name); await pg.click('[data-nm="ok"]') };
    const inGame = async () => (await q('select name from game_names where left_at is null and removed_at is null')).map(x => x.name), filled = async () => (await q('select filled::int from games'))[0].filled;

    const G = (await q(`insert into games(share_code, host_id, venue_id, starts_at, duration_min, game_type, capacity, utr_min, utr_max, visibility, status) values ('NmE2eAb1', $1, $2, now() + interval '2 days', 90, 'doubles', 4, 4, 7, 'public', 'open') returning id`, [H, V]))[0].id;
    // 发起人：登录 → 我的球局 → 名单页 → 发到微信群
    const h = await open(AH, '61412345678'); await h.pg.goto('https://nanbanqiu.app/'); await ready(h.pg); await login(h.pg);
    await until(() => h.pg.evaluate(() => !!nmHosted().length));
    await h.pg.evaluate(() => { if (typeof closeSheet === 'function') closeSheet(); else closeModal(); if (typeof go === 'function') go('mine', true); else { UI.tab = 'mine'; render() } });
    await h.pg.click('[data-nm="own"]'); await until(async () => /Glen Iris/.test(await text(h.pg)));
    const url = await h.pg.evaluate(async () => { const o = []; Object.defineProperty(navigator, 'share', { configurable: true, value: async d => o.push(d) }); document.querySelector('#names [data-nm="send"]').click(); await new Promise(r => setTimeout(r, 900)); return o[0]?.url || '' });
    const code = (await q('select code from host_boards where host_id=$1', [H]))[0]?.code;
    T(f + ' 发起人「发到微信群」发出的是自己的链接', !!code && url.includes('/b/' + code), { url, code });

    // 没登录的人：写名字加入 → 重开还认得 → 退出 → 再加入
    const p = await open(AP, '61400000002'); await visit(p.pg, code); await write(p.pg, '小林');
    T(f + ' 不登录写名字就加入，库里占一个位', await mine(p.pg, 1) && (await inGame()).join() === '小林' && await filled() === 1, await inGame());
    await visit(p.pg, code); T(f + ' 关掉再打开还认得', await mine(p.pg, 1), await text(p.pg));
    await p.pg.click('#names .nm-h button'); await yes(p.pg, '取消参加');
    T(f + ' 退出：空出位来', await mine(p.pg, 0) && !(await inGame()).length && await filled() === 0);
    await until(async () => !await p.pg.evaluate(() => NM.busy)); await p.pg.click('#names .go');
    T(f + ' 再加入不再问名字', await mine(p.pg, 1) && (await inGame()).join() === '小林');

    // 发起人移出写名字的人 → 同一手机写名字、登录后用账号都进不来
    const kick = async () => { await h.pg.evaluate(() => nmLoad()); await h.pg.click('#names [data-nm="kick"]'); await yes(h.pg, '移出') };
    await kick(); T(f + ' 发起人移出：名单空了', await until(async () => !(await inGame()).length && await filled() === 0));
    await visit(p.pg, code); T(f + ' 被移出后打开：座位上没有我', await mine(p.pg, 0));
    await p.pg.click('#names .go'); T(f + ' 被移出后再写名字：提示已被移出', await until(async () => /移出/.test(await toast(p.pg))) && !(await inGame()).length, await toast(p.pg));
    await login(p.pg); await visit(p.pg, code); await mine(p.pg, 0); await p.pg.click('#names .go');
    T(f + ' 登录后从名单页再进：还是进不来', await until(async () => /移出/.test(await toast(p.pg))) && !(await inGame()).length, await toast(p.pg));
    const byAcc = async pg => pg.evaluate(async id => { const r = await NBQ_NET.post('/api/games/' + id + '/requests', { message: null }); return [r.code, apiErrText(r.code)] }, G);
    const a1 = await byAcc(p.pg); T(f + ' 登录后用账号申请：同样被拦，文案说得清', a1[0] === 'removed_from_game' && /移出/.test(a1[1]) && !(await q('select 1 from game_participants where user_id=$1', [P])).length, a1);
    await p.ctx.close();

    // 反过来：账号加入 → 发起人移出 → 同一手机登录着写名字也进不来
    const s = await open(AP, '61400000002'); await s.pg.goto('https://nanbanqiu.app/'); await ready(s.pg); await login(s.pg);
    const j = await s.pg.evaluate(async id => (await NBQ_NET.post('/api/games/' + id + '/requests', { message: null })).code || 'ok', G); await q(`update game_participants set status='approved', approved_at=now() where user_id=$1`, [P]);
    await visit(s.pg, code); T(f + ' 用账号加入的人在名单页认得自己', j === 'ok' && await mine(s.pg, 1), { j, t: await text(s.pg) });
    await kick(); await until(async () => !(await q(`select 1 from game_participants where status='approved'`)).length); await visit(s.pg, code); await mine(s.pg, 0); await s.pg.click('#names .go');
    T(f + ' 账号被移出后写名字：进不来', await until(async () => /移出/.test(await toast(s.pg))) && !(await inGame()).length, await toast(s.pg));
    T(f + ' 页面没有报错', !errs.length, errs.slice(0, 3));
    await h.ctx.close(); await s.ctx.close();
  }
} finally { try { await br?.close() } catch (_) { } try { await admin?.end() } catch (_) { } c.stop() }
console.log(`names_e2e: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
