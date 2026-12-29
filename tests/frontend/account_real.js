// 注销 / 恢复账号在真实模式（nanbanqiu.app）必须走服务器（#2051）：原来「确认注销」只改本机内存，服务器上账号照旧、下次打开还是登录状态。
//   两端：① 断网 / 500：保留登录、提示失败、不说「已注销」 ② 点一次发一次 DELETE /api/me；服务器回了才退出并提示；刷新仍是未登录
//     ③ 重新登录问「恢复账号？」：失败不说「已恢复」、弹层还在；成功发 POST /api/me/restore，刷新后正常
//     ④ 回应丢了（服务器其实已注销）再点一次 = 成功 ⑤「不恢复」真的退出 ⑥ 别的设备注销了，本机打开也问；已经去了别处就只给入口
//     ⑦ 满 30 天：退出并说明 （演示模式在 account.js）
const { chromium } = require('playwright'); const path = require('path'); const net = require('../lib/net_mock.js');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
(async () => {
  const b = await chromium.launch({ executablePath: process.env.NBQ_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const html of ['南伴球_PWA.html', '南伴球_Web.html']) {
    const W = html.includes('Web'), tag = s => `${W ? 'Web' : 'PWA'} ${s}`, view = W ? { viewport: { width: 1360, height: 860 } } : { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
    const ctx = await b.newContext(view), pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    const S = { me: net.me(), log: [], mode: null }, ago = async d => new Date(await pg.evaluate(() => Date.now()) - d * 864e5).toISOString();   // mode：net = 没连上；lost = 服务器做了但回应丢了；数字 = 这个状态码；hold = 先不回
    const acct = async c => { if (S.holdMe && c.m === 'GET' && c.p === '/api/me') { await new Promise(z => { S.relMe = z }); return } const k = c.m + ' ' + c.p; if (k !== 'DELETE /api/me' && k !== 'POST /api/me/restore') return;
      S.log.push(k); const mode = S.mode; S.mode = null;
      if (mode === 'net') return c.r.abort(); if (typeof mode === 'number') return c.J(mode, { error: 'db_unavailable' });
      if (mode === 'hold') await new Promise(z => { S.release = z });
      const del = k.startsWith('DELETE'); if (del === !!S.me.deleted_at) return c.J(409, { error: 'state_changed' });
      if (del) S.me.deleted_at = await ago(0); else delete S.me.deleted_at;
      return mode === 'lost' ? c.r.abort() : c.J(200, del ? { upcoming_left: 2, hosted_cancelled: 1 } : { ok: true }) };
    await net.install(pg, { DIR, html, state: S, handlers: [acct] });
    const st = () => pg.evaluate(() => { const s = document.querySelector('.acsh'), t = document.getElementById('toast'); return { me: !!ME, status: ME && acctSt(ME), sb: localStorage.getItem('nbq_sb') !== null, snap: localStorage.getItem('nbq_snap') !== null,
      toast: t ? t.textContent : '', sheet: s && document.querySelector('#sbg.show,#mbg.show') ? s.innerText : '', chip: (document.getElementById('lateChip') || {}).textContent || '', login: [...document.querySelectorAll('[data-a="login"]')].some(e => e.checkVisibility()) } });
    const wait = async (f, ms = 12000) => { let s; const ok = await pg.until(async () => f(s = await st()), ms); return ok ? s : { ...s, timeout: true } };
    const clear = () => pg.evaluate(() => { document.getElementById('toast').textContent = '' });
    const tap = k => pg.evaluate(k => { const e = document.querySelector(`.acsh [data-ac="${k}"]`); if (!e) throw new Error('没有按钮 ' + k); e.click() }, k);
    const evs = () => pg.evaluate(() => { if (!window.__ev) { window.__ev = []; const t = track; track = function (n, p) { window.__ev.push([n, p]); return t.apply(this, arguments) } } return window.__ev.filter(e => /^account_(delete|restore)$/.test(e[0])) });
    const openDel = async () => { await clear(); await pg.evaluate(() => acctDelOpen()); await wait(s => /注销账号/.test(s.sheet)) };
    const login = async () => { await pg.evaluate(() => { openAuth(null) }); await pg.settle(400); await pg.fill('#ph', '0412 345 678'); await pg.click('[data-a="sendCode"]');
      if (!await pg.until(() => pg.evaluate(() => !!document.querySelector('#otp')?.oninput), 20000)) throw new Error('验码框没出现'); await pg.fill('#otp', '123456'); await wait(s => s.me, 20000) };

    await net.signIn(pg); await evs();
    // ① 失败
    for (const [mode, name] of [['net', '断网'], [500, '服务器 500']]) {
      await openDel(); S.log = []; S.mode = mode; await tap('delGo'); const s = await wait(s => !!s.toast);
      T(tag(`① ${name}：发了 DELETE /api/me`), S.log.join() === 'DELETE /api/me', S.log);
      T(tag(`① ${name}：保留登录、提示失败、确认页还在`), s.me && s.sb && s.status === 'active' && !!s.toast && !/已注销/.test(s.toast) && /确认注销/.test(s.sheet), s);
    }
    T(tag('① 失败不记 account_delete'), (await evs()).length === 0, await evs());
    // ② 成功
    await openDel(); S.log = []; S.mode = 'hold'; await tap('delGo'); await tap('delGo').catch(() => { }); await pg.settle(400);
    let s = await st(); T(tag('② 服务器没回之前：仍登录、不说已注销'), s.me && s.sb && !/已注销/.test(s.toast), s);
    if (S.release) S.release(); s = await wait(s => /账号已注销/.test(s.toast) && !s.me);
    T(tag('② 连点只发一次'), S.log.filter(x => x === 'DELETE /api/me').length === 1, S.log);
    T(tag('② 成功：退出登录、提示、本机登录和快照清掉、弹层收起'), !s.me && !s.sb && !s.snap && /账号已注销，30 天内登录可以恢复/.test(s.toast) && !s.sheet && !!S.me.deleted_at, s);
    const e1 = await evs(); T(tag('② account_delete 一次，数字来自服务器'), e1.length === 1 && e1[0][1].upcoming_left === 2 && e1[0][1].hosted_cancelled === 1, e1);
    await pg.reload(); await pg.settle(1500); s = await st(); T(tag('② 刷新后仍是未登录'), !s.me && !s.sb, s); await evs();
    // ③ 恢复
    S.me.deleted_at ||= await ago(0); S.log = [];
    if (!s.me) await login(); s = await wait(s => /恢复账号？/.test(s.sheet)); T(tag('③ 重新登录：问要不要恢复'), /恢复账号？/.test(s.sheet) && s.status === 'deleted', s);
    if (/恢复账号？/.test(s.sheet)) {
      for (const mode of ['net', 500]) { await clear(); S.mode = mode; await tap('restore'); s = await wait(s => !!s.toast); T(tag(`③ 恢复失败（${mode}）：不说已恢复、弹层还在、仍登录`), !/已恢复/.test(s.toast) && /恢复账号？/.test(s.sheet) && s.me && s.status === 'deleted', s) }
      T(tag('③ 失败不记 account_restore'), (await evs()).length === 0, await evs());
      await clear(); S.log = []; await tap('restore'); s = await wait(s => /账号已恢复/.test(s.toast));
      T(tag('③ 恢复成功：发 POST、提示、状态正常、弹层收起'), S.log.join() === 'POST /api/me/restore' && !S.me.deleted_at && s.status === 'active' && !s.sheet && /账号已恢复/.test(s.toast), [s, S.log]);
      T(tag('③ account_restore 一次'), (await evs()).length === 1, await evs());
      await pg.reload(); s = await wait(s => s.me); await pg.settle(1200); s = await st(); T(tag('③ 刷新后仍正常、不再问'), s.status === 'active' && !s.sheet, s);
      // ④ 回应丢了
      await openDel(); S.mode = 'lost'; await tap('delGo'); s = await wait(s => !!s.toast); T(tag('④ 回应丢了：不说已注销、保留登录'), s.me && s.sb && !/已注销/.test(s.toast), s);
      await clear(); await tap('delGo'); s = await wait(s => !s.me && !!s.toast); T(tag('④ 再点一次：按已注销处理'), !s.me && !s.sb && /账号已注销/.test(s.toast), s);
      // ⑤ 不恢复
      await login(); await wait(s => /恢复账号？/.test(s.sheet)); S.log = []; await tap('newAcct'); s = await wait(s => !s.me);
      T(tag('⑤ 不恢复：真的退出、没发恢复请求'), !s.me && !s.sb && !s.sheet && !S.log.length, [s, S.log]);
      await pg.reload(); await pg.settle(1500); s = await st(); T(tag('⑤ 刷新后没有自动登录回来'), !s.me && !s.sb, s);
      // ⑥ 别的设备注销了，本机还留着登录
      delete S.me.deleted_at; await login(); await pg.settle(1500); await pg.evaluate(() => { nbqSnapSave() }); S.me.deleted_at = await ago(1);
      await pg.reload(); s = await wait(s => /恢复账号？/.test(s.sheet)); T(tag('⑥ 别处注销后打开：问要不要恢复'), /恢复账号？/.test(s.sheet) && s.status === 'deleted', s);
      await pg.evaluate(() => UF_CLOSE()); await pg.settle(600); await pg.evaluate(() => acctDelOpen()); s = await wait(s => !!s.sheet); T(tag('⑥ 关掉后点「注销账号」：仍是恢复弹层，不是再注销'), /恢复账号？/.test(s.sheet), s);
      await pg.evaluate(() => UF_CLOSE()); await pg.settle(600); const g = await pg.evaluate(() => acctGuard('create')); s = await wait(s => !!s.sheet, 4000);
      T(tag('⑥ 已注销的人点别的入口（发局）：拦下，给恢复弹层'), g === true && /恢复账号？/.test(s.sheet), [g, s]);
      await pg.evaluate(() => { UF_CLOSE(); ME = null; window.__nx = 0; openAuth(() => { window.__nx++ }) }); s = await wait(s => /恢复账号？/.test(s.sheet), 6000); await pg.settle(500);   // 登录还在、「我」没读进来时点登录
      T(tag('⑥ 登录还在时再点登录：先问恢复，不接着做原来的事'), /恢复账号？/.test(s.sheet) && await pg.evaluate(() => window.__nx) === 0, s);
      S.holdMe = true; await pg.evaluate(() => { UF_CLOSE(); nbqSnapSave() }); await pg.reload(); await pg.settle(800);   // 读「我」的时候先去了别的页签
      await pg.evaluate(() => { UI.tab = 'me'; render() }); S.holdMe = false; if (S.relMe) S.relMe(); s = await wait(s => !!s.chip || /恢复账号？/.test(s.sheet));
      T(tag('⑥ 等的时候去了别处：不盖住，只给入口'), /可以恢复/.test(s.chip) && !s.sheet, s);
      await pg.evaluate(() => { const c = document.getElementById('lateChip'); if (c) c.click() }); s = await wait(s => !!s.sheet); T(tag('⑥ 点入口打开恢复弹层'), /恢复账号？/.test(s.sheet), s);
      // ⑦ 满 30 天
      S.me.deleted_at = await ago(31); await pg.reload(); s = await wait(s => !s.me && /超过 30 天/.test(s.toast)); T(tag('⑦ 满 30 天：退出并说明'), !s.me && !s.sb && /超过 30 天/.test(s.toast), s);
    }
    T(tag('没有脚本错误'), !errs.length, errs); await ctx.close();
  }
  await b.close(); console.log(`account_real: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL 异常 ' + (e.stack || e)); console.log(`account_real: ${pass} 通过, ${fail + 1} 失败`); process.exit(1) });
