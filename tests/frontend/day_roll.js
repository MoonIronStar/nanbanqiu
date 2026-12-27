// nbq-allow: demo-mode #1339（演示模式旧测试：迁到真实模式后删这行）
// 跨天刷新（#997 / 时间显示方案 §6 第 5 项）：页面开着过了零点再回前台，「今天」、日期条、开着的发局表单、邀约都跟着走，指向的日期不变。
const { chromium } = require('playwright'); const path = require('path');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox'] });
  for (const F of ['南伴球_PWA.html', '南伴球_Web.html']) {
    const W = F.includes('Web'), p = await b.newPage({ viewport: W ? { width: 1360, height: 900 } : { width: 390, height: 844 } }); const errs = []; p.on('pageerror', e => errs.push(e.message));
    const tag = s => `${F} ${s}`;
    await p.goto('file://' + path.join(DIR, F)); await p.settle(500);
    // preload 时钟 = 墨尔本 10/14 15:10
    await p.evaluate(w => { setWho('jason'); if (w) UI.landing = null; LOC.asked = true; if (w) UI.mapDay = 2; else UI.day = 2; render();
      INVITES.push({ id: 999, from: 'han', to: 'jason', o: 2, t: '09:00', e: '10:30', status: 'counter', at: Date.now(), counter: { o: 3, t: '09:00', e: '10:30' } });
      openCreate(); NG.o = 2; NG.t = '19:00'; NG.per = perOf('19:00'); drawCreate() }, W);
    await p.settle(500);
    const read = () => p.evaluate(() => { const i = INVITES.find(i => i.id === 999), on = document.querySelector('[data-ng="day"].on');
      return { t0: cwOf(T0).getDate(), now: cwOf(NOW).getDate(), ng: [NG.o, cwOf(dayAt(NG.o)).getDate()], on: on && [on.dataset.v, on.querySelector('b').textContent], inv: [i.o, i.counter.o], day: UI.day, map: UI.mapDay } });
    // 过 9 小时 = 10/15 00:10，模拟从后台回来
    const jump = h => p.evaluate(ms => { const D = Date; window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + ms) } static now() { return D.now() + ms } }; document.dispatchEvent(new Event('visibilitychange')) }, h * 36e5);
    await jump(9); await p.settle(500);
    const r = await read();
    T(tag('T0 / NOW 到 15 号'), r.t0 === 15 && r.now === 15, r);
    T(tag('发局表单仍指向 16 号，按钮跟着重画'), r.ng[0] === 1 && r.ng[1] === 16 && r.on && r.on[0] === '1' && r.on[1] === '16', r);
    T(tag('邀约的偏移一起挪'), r.inv[0] === 1 && r.inv[1] === 2, r);
    T(tag('选中的日子仍是 16 号'), W ? r.map === 1 : r.day === 1, r);
    // 再过两天：选的 16 号已过去 → 提交时提示，不能悄悄改到别的日子
    await jump(48); await p.settle(500);
    const q = await p.evaluate(() => ({ o: NG.o, past: dayAt(NG.o, NG.t) <= NOW, d: cwOf(dayAt(NG.o)).getDate() }));
    T(tag('过期的选择保持原日期并判为已过'), q.o === -1 && q.past && q.d === 16, q);
    // 正在输入时过零点：偏移和按钮都先不动（点哪天就是哪天），离开输入框后一起挪
    const f = await p.evaluate(() => { NG.o = 2; NG.search = true; drawCreate(); document.querySelector('#ngQ').focus(); return +T0 });
    await jump(24); await p.settle(300);
    const k = await p.evaluate(() => ({ t0: +T0, o: NG.o, focus: document.activeElement.id }));
    T(tag('输入中：T0 和偏移不动'), k.focus === 'ngQ' && k.t0 === f && k.o === 2, k);
    await p.evaluate(() => { document.activeElement.blur(); nbqDayRoll() }); await p.settle(300);
    const m = await p.evaluate(() => ({ t0: +T0, o: NG.o, on: document.querySelector('[data-ng="day"].on')?.dataset.v }));
    T(tag('离开输入框后一起挪'), m.t0 > f && m.o === 1 && m.on === '1', m);
    if (W) for (const [md, want] of [[0, [0, 1]], [2, [2, 1]]]) {   // 后一页：选中的日子 = page + mapDay
      await p.evaluate(md => { UI.page = 2; UI.mapDay = md; render() }, md); await jump(24); await p.settle(300);
      const g = await p.evaluate(() => [UI.page, UI.mapDay]);
      T(tag('后一页 mapDay=' + md + '：地图日期不换天'), g[0] === want[0] && g[1] === want[1], g);
    }
    T(tag('没有页面错误'), !errs.length, errs);
    await p.close();
  }
  await b.close(); console.log(`day_roll: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})();
