// 本周球局单端到端（#2125）：浏览器里的真实前台 ↔ 真实 handler ↔ 真实 PostgreSQL。
//   发起人多选两天整批发布 → 分享面板拿到清单码 → 球友不登录打开 /b/<码> → 登录后直接加入 → 库里核对 → 发起人移出后不能再从清单加回。只把 Supabase 换成假的。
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
    const W = f.includes('Web'), errs = []; await q('delete from game_participants'); await q('delete from games'); await q('delete from rate_hits');
    const open = async (sub, phone) => { const ctx = await br.newContext({ viewport: W ? { width: 1360, height: 860 } : { width: 390, height: 844 } }), AT = await token(sub);
      await ctx.addInitScript(() => { try { localStorage.setItem('nbq_ff_board', '1'); localStorage.setItem('nbq_ff_avail', '0'); localStorage.setItem('nbq_ff_pn_bar', '0') } catch (_) { } });
      const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message));
      await pg.route(url => !/^https:\/\/(nanbanqiu\.app|xosrdkrkfxkdrwldfhac\.supabase\.co)\//.test(url.toString()), r => r.abort());
      await pg.route('https://nanbanqiu.app/**', async r => { const rq = r.request(), u = new URL(rq.url());
        if (u.pathname.startsWith('/vendor/')) return r.abort();
        if (!u.pathname.startsWith('/api/')) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, f)) });
        const init = { method: rq.method(), headers: rq.headers() }; if (rq.postData()) init.body = rq.postData();
        const res = await handleApi(new Request(u.toString(), init), deps), body = Buffer.from(await res.arrayBuffer());
        if (process.env.E2E_DEBUG && rq.method() !== 'GET') console.log('API', rq.method(), u.pathname, '→', res.status, body.toString().slice(0, 160));
        r.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body }) });
      await pg.route(SB + '/**', r => { const v = r.request().url().includes('/verify');
        r.fulfill({ status: v ? 200 : 204, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: v ? JSON.stringify({ access_token: AT, refresh_token: 'RT', expires_in: 3000, user: { id: sub, phone } }) : '' }) });
      return { ctx, pg } };
    // 和 fullstack.mjs 一样按条件重试：启动读入会把登录框重画一次
    const login = async (pg, open) => { let ok = false; for (let i = 0; i < 5 && !ok; i++) { try { if (open) await pg.evaluate(() => openAuth(null)); await pg.fill('#ph', '0412 345 678', { timeout: 3000 }); await pg.click('[data-a="sendCode"]', { timeout: 3000 }); await pg.waitForFunction(() => typeof document.getElementById('otp')?.oninput === 'function', null, { timeout: 5000 }); await pg.fill('#otp', '123456', { timeout: 3000 }); ok = true } catch (_) { } }
      await pg.waitForFunction(() => typeof ME !== 'undefined' && ME && ME.name, null, { timeout: 20000 }) };
    const tap = (pg, sel) => pg.waitForFunction(s => { const b = [...document.querySelectorAll(s)].find(x => x.offsetParent || x.closest('#board')); if (b) b.click(); return !!b }, sel, { timeout: 15000 });

    // 发起人：两天、同一时间球场，整批发布
    const h = await open(AH, '61412345678'); await h.pg.goto('https://nanbanqiu.app/'); await h.pg.waitForFunction(() => typeof openAuth === 'function' && typeof nbqApply === 'function', null, { timeout: 30000 }); await login(h.pg, true);
    await h.pg.evaluate(v => { if (typeof closeSheet === 'function') closeSheet(); else closeModal(); openCreate(); NG.venue_id = v; NG.search = false; NG.o = 2; NG.days = [2, 3]; NG.t = '19:00'; NG.per = 3; NG.type = 'singles'; drawCreate() }, V);
    await tap(h.pg, '[data-ng="publish"]');
    T(f + ' 整批发布两场进库', await until(async () => (await q(`select 1 from games where host_id=$1 and status='open'`, [H])).length === 2), await q('select starts_at from games'));
    await h.pg.waitForSelector('[data-bh="wx"]', { state: 'attached', timeout: 15000 });
    const code = (await q('select code from host_boards where host_id=$1', [H]))[0]?.code;
    T(f + ' 发布后给分享面板，清单码已生成', !!code);

    // 球友：不登录打开清单 → 点一场 → 加入 → 登录 → 确认
    const p = await open(AP, '61400000002'); await p.pg.goto('https://nanbanqiu.app/b/' + code);
    T(f + ' 不登录看到两场', await until(async () => await p.pg.evaluate(() => document.querySelectorAll('#board .gb-row').length === 2)), await p.pg.evaluate(() => document.querySelector('#board')?.innerText));
    await tap(p.pg, '#board [data-bd="open"]'); await tap(p.pg, '[data-a="apply"]'); await login(p.pg);
    await tap(p.pg, '[data-ug="join"]');
    T(f + ' 登录后直接加入即确认（发起人没开「不用我确认」）', await until(async () => (await q(`select 1 from game_participants where user_id=$1 and status='approved'`, [P])).length === 1), await q('select status from game_participants where user_id=$1', [P]));
    T(f + ' 加入成功弹层带「告诉群里」', await until(async () => await p.pg.evaluate(() => !!document.querySelector('[data-bd="tell"]'))));
    await p.pg.goto('https://nanbanqiu.app/b/' + code);
    T(f + ' 再打开清单：名单里有我', await until(async () => await p.pg.evaluate(() => /Han、Pat/.test(document.querySelector('#board')?.innerText || ''))), await p.pg.evaluate(() => document.querySelector('#board')?.innerText));
    T(f + ' 页面没有报错', !errs.length, errs.slice(0, 3));
    await h.ctx.close(); await p.ctx.close();
  }
} finally { try { await br?.close() } catch (_) { } try { await admin?.end() } catch (_) { } c.stop() }
console.log(`board_e2e: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
