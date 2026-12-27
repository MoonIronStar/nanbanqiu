// 5g-3 前台接入第 6 轮（6c）：屏蔽 / 举报在真实模式（nanbanqiu.app）走接口（两端，假 Supabase + 有状态的假 /api）：
//   屏蔽名单登录时读入（刷新不丢）· 屏蔽 / 解除屏蔽调接口 · 举报（点原因即提交；选「其他」必须写说明；重复举报的提示）。
//   流程：先调接口 → 成功后重新读入 → 页面以服务器为准；点击走真实的 data-a 事件处理，不是直接调函数
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const net = require('../lib/net_mock.js'); const { U, card } = net;
const ME = U('a'), HOST = U('b'), OLD = U('d');
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const f of ['南伴球_PWA.html', '南伴球_Web.html']) {
    const W = f.includes('Web'), ctx = await b.newContext({ viewport: W ? { width: 1360, height: 860 } : { width: 390, height: 844 } });
    await ctx.addInitScript(() => { try { localStorage.setItem('nbq_ff_avail', '0'); localStorage.setItem('nbq_ff_pn_bar', '0') } catch (_) { } });   // 本文件验原有流程；「留个时间」和底部提示条另有 avail.js / pn_bar.js（两者 12-27 起默认开）
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message + ' @ ' + String(e.stack).split('\n').slice(1, 3).join('|')));
    const tag = s => `${f} ${s}`;
    const S = { blocks: [OLD], reports: [], fail: null, log: [], bodies: {}, blockGets: 0 };
    // 只写本测试关心的接口（屏蔽 / 举报 / 名片）；登录、球场、通知等通用接口由 net_mock 给
    await net.install(pg, { DIR, html: f, state: S, handlers: [c => {
      const { m, p, J } = c;
      if (m !== 'GET' && p !== '/api/events') { const k = m + ' ' + p.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, x => ({ [HOST]: 'HOST', [OLD]: 'OLD' })[x] || x); S.log.push(k); S.bodies[m + ' ' + p] = c.body }   // 埋点由定时器批量发，不是写操作，不进日志（unit/reqlog_events_guard 守着）
      if (m === 'GET') {
        if (p === '/api/games/mine') return J(200, { games: [], participants: [], profiles: { [HOST]: card(HOST, 'Host', 1200) } });
        if (p === '/api/threads') return J(200, { threads: [] });
        if (p === '/api/profiles') return J(200, { profiles: { [HOST]: card(HOST, 'Host', 1200) } });
        if (p === '/api/reports/mine') return J(200, { reports: S.reports });
        if (p === '/api/blocks') { S.blockGets++; return J(200, { blocks: S.blocks.map(id => ({ user_id: id, created_at: new Date().toISOString() })), profiles: { [OLD]: card(OLD, 'Olga', 1100) } }) }
        return }
      if (p === '/api/blocks') { if (S.fail) return J(500, { error: 'server_error' }); S.blocks.push(c.body.user_id); return J(200, { ok: true }) }
      if (p === `/api/blocks/${OLD}` && m === 'DELETE') { S.blocks = S.blocks.filter(x => x !== OLD); return J(200, { ok: true }) }
      if (p === '/api/reports') { if (S.fail) return J(409, { error: S.fail }); S.reports.push({ target_type: c.body.target_type, target_id: c.body.target_id, reason: c.body.reason, created_at: new Date().toISOString() }); return J(200, { ok: true }) }
    }] });
    const toasts = () => pg.evaluate(() => document.querySelector('#toast') && document.querySelector('#toast').textContent);
    const until = fn => pg.until(fn, 20 * 300);   // 按真实时间等（pg.until，tests/lib/preload 第 9 条）
    const bl = () => pg.evaluate(() => [...ME.blocked].join());
    const click = async (attrs) => { await pg.evaluate(a => { const el = document.createElement('button'); Object.entries(a).forEach(([k, v]) => el.setAttribute(k, v)); (typeof DEV !== 'undefined' ? DEV : document.body).appendChild(el); el.click(); el.remove() }, attrs); await pg.settle(700) };

    await net.signIn(pg);
    await until(() => pg.evaluate(() => ME && ME.blocked.size === 1));
    T(tag('登录后读入屏蔽名单（刷新不丢），名片读到的显示名字'), (await bl()) === OLD && (await pg.evaluate(o => U(o).name, OLD)) === 'Olga', await bl());
    await pg.evaluate(() => openBlocklist()); await pg.settle(400);
    T(tag('屏蔽名单里有这个人'), await pg.evaluate(() => /Olga/.test(document.body.innerText)));
    await pg.evaluate(() => { try { closeSheet() } catch (e) { } try { closeModal() } catch (e) { } }); await pg.settle(500);

    // 解除屏蔽
    S.log.length = 0; await click({ 'data-a': 'unblock', 'data-u': OLD }); await until(async () => (await bl()) === '');
    T(tag('解除屏蔽：DELETE，读入后名单为空'), S.log.includes('DELETE /api/blocks/OLD') && (await bl()) === '', [S.log, await bl()]);
    // 屏蔽
    S.log.length = 0; await click({ 'data-a': 'doBlock', 'data-u': HOST }); await until(async () => (await bl()) === HOST);
    T(tag('屏蔽：POST，带对方 id，读入后名单里有 TA'), S.log.join() === 'POST /api/blocks' && S.bodies['POST /api/blocks'].user_id === HOST && (await bl()) === HOST, [S.log, await bl()]);
    // 屏蔽失败：名单不变
    S.fail = 'x'; S.log.length = 0; await click({ 'data-a': 'doBlock', 'data-u': OLD }); S.fail = null;
    T(tag('屏蔽失败：名单不变（没有假装成功）'), (await bl()) === HOST, await bl());

    // 举报
    await pg.evaluate(h => { repOpen('user', h, 'card') }, HOST); await pg.settle(400);
    S.log.length = 0; await pg.click('[data-rp="other"]'); await pg.settle(500);
    T(tag('举报：选「其他」没写说明 → 不发请求'), S.log.length === 0, S.log);
    await pg.fill('#repNote', '半夜一直发消息'); await pg.click('[data-rp="other"]'); await pg.settle(700);
    const rb = S.bodies['POST /api/reports'];
    T(tag('举报：POST，对象 / 原因 / 说明 / 来源都带上'), S.log.join() === 'POST /api/reports' && rb.target_type === 'user' && rb.target_id === HOST && rb.reason === 'other' && rb.note === '半夜一直发消息' && rb.via === 'card', [S.log, rb]);
    const shown = () => pg.evaluate(() => { const e = document.querySelector('[data-rp]'); const host = e && e.closest('#sheet,#modal,.modal,.mback'); return !!(e && host && (host.classList.contains('show') || host.closest('.show'))) });   // 面板留在页面里，只是去掉 show 类
    await pg.settle(600);
    T(tag('举报成功：面板关闭并提示'), /24 小时/.test(await toasts()) && !(await shown()), [await toasts(), await shown()]);
    // 别的设备已经举报过、这台设备不知道：提交时服务器回 409 → 提示原因、关掉面板、向服务器读回后本机认得出「已举报」（11-05；原先面板留着、不记）
    S.fail = 'report_duplicate'; await pg.evaluate(h => { REPORTS.length = 0; repOpen('user', h, 'card') }, HOST); await pg.settle(400); await pg.click('[data-rp="harass"]'); const dupTxt = await pg.evaluate(() => apiErrText('report_duplicate')); await until(async () => (await toasts()) === dupTxt && !(await shown()));   // 等条件成立（CI 慢时固定等待会在提示出来前就比较）
    T(tag('重复举报（别的设备已举报）：提示服务器的原因'), (await toasts()) === (await pg.evaluate(() => apiErrText('report_duplicate'))), await toasts());
    T(tag('重复举报：面板关闭，本机读回后认得出「已举报」'), !(await shown()) && (await pg.evaluate(h => !!repOpenOf('user', h), HOST)), [await shown(), await pg.evaluate(() => REPORTS.length)]);
    // 刷新后「已举报」还在（11-05）：清空内存 → 重新读入 → 还能识别出我举报过 HOST，再点举报直接提示「已经举报过」、不弹面板；没举报过的人不受影响
    S.fail = null; S.log.length = 0;
    await pg.evaluate(async () => { UF_CLOSE(); REPORTS.length = 0; const r = await nbqLoadAll(NBQ_NET); nbqApply(r) }); await pg.settle(500);   // 先关掉上一步（重复举报）故意留着的面板
    T(tag('刷新后：举报过的对象仍是「已举报」'), await pg.evaluate(h => !!repOpenOf('user', h), HOST), S.reports);
    T(tag('刷新后：没举报过的人不显示已举报'), await pg.evaluate(o => !repOpenOf('user', o), OLD));
    // 先清掉上一步「重复举报」留下的同一句提示，否则下面的等待立刻成立、没等到服务器回应就往下走，迟到的回应会盖到下一步（#1223，12-11）
    await pg.evaluate(h => { document.querySelector('#toast').textContent = ''; repOpen('user', h, 'card') }, HOST); await until(async () => /已经举报过/.test((await toasts()) || ''));
    T(tag('刷新后再点举报：提示已举报过，不再弹原因面板'), /已经举报过/.test(await toasts()) && !(await shown()), [await toasts(), await shown()]);
    // 后台已处理完（驳回 / 采取措施），这个页面一直开着没刷新：服务器上已没有「处理中」，再点举报应先问服务器、允许重新举报，不能还提示「正在处理」
    S.reports.length = 0; await pg.evaluate(() => { UF_CLOSE(); document.querySelector('#toast').textContent = '' }); await pg.settle(300);
    await pg.evaluate(h => { repOpen('user', h, 'card') }, HOST); await until(shown);
    T(tag('后台处理后（页面没刷新）再点举报：弹原因面板、可以重新举报'), (await shown()) && !/已经举报过/.test((await toasts()) || '') && (await pg.evaluate(h => !repOpenOf('user', h), HOST)), [await shown(), await toasts()]);
    S.log.length = 0; await pg.click('[data-rp="harass"]'); await until(() => pg.evaluate(h => !!repOpenOf('user', h), HOST));
    T(tag('重新举报：POST 成功，本机又记为「已举报」'), S.log.join() === 'POST /api/reports' && (await pg.evaluate(h => !!repOpenOf('user', h), HOST)), [S.log]);
    T(tag('全程没有页面报错'), errs.length === 0, errs);
    await ctx.close();
  }
  await b.close(); console.log(`\nreal_safety: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})();
