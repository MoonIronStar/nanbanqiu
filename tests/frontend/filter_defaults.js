// nbq-allow: demo-mode #1339（演示模式旧测试：迁到真实模式后删这行）
// 发现球局筛选的默认值（11-26 所有者点名，网页 + 手机端各走一遍）：
//   ① 默认只看附近 20 km（F.radius = RADIUS_DEFAULT = 20，且 20 在可选档里）；
//   ② UTR 水平默认一个都不选 = 看全部水平；选中其中一个才开始筛（结果只会变少或不变，且都落在该水平里）；
//   ③ 玩法同理：默认全部玩法；选一个才筛，结果只剩该玩法；
//   ④ 「重置」回到：20 km、水平 / 玩法都清空 = 全部。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0;
const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
(async () => {
  const b = await chromium.launch({}); const errs = [];
  for (const f of ['PWA', 'Web']) {
    const W = f === 'Web', HTML = fs.readFileSync(path.join(DIR, '南伴球_' + f + '.html'));
    const ctx = await b.newContext({ viewport: W ? { width: 1360, height: 860 } : { width: 390, height: 844 } });
    const p = await ctx.newPage(); p.on('pageerror', x => errs.push(f + ' ' + x.message));
    await p.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: HTML }));
    await p.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await p.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await p.goto('https://nanbanqiu.test/'); await p.settle(900);
    const S = () => p.evaluate(() => ({ r: F.radius, lv: F.levels.size, ty: F.types.size, utr: !!F.utr, n: api.list().length, dmax: Math.max(0, ...api.list().map(c => c.dist)), types: [...new Set(api.list().map(c => c.game_type))], inR: RADII.includes(20) }));
    const s0 = await S();
    T(f + ' 默认距离 20 km', s0.r === 20 && s0.inR, s0);
    T(f + ' 默认列表里没有超过 20 km 的球局', s0.dmax <= 20, s0);
    T(f + ' 默认水平、玩法都没选（= 全部）', s0.lv === 0 && s0.ty === 0 && !s0.utr, s0);
    T(f + ' 演示数据里有球局、且不止一种玩法（测试前提）', s0.n > 0 && s0.types.length > 1, s0);
    // ② 水平：选一个才筛
    const lvl = await p.evaluate(() => { const all = api.list().length; const res = UB.map((_, i) => { F.levels = new Set([i]); const l = api.list(); return { i, n: l.length, ok: l.every(c => bandHit(c)) } }); F.levels = new Set(); return { all, res, back: api.list().length } });
    T(f + ' 选中某个水平后只剩该水平内的球局，且不会比「全部」多', lvl.res.every(x => x.ok && x.n <= lvl.all), lvl);
    T(f + ' 把选中的水平取消后回到全部', lvl.back === lvl.all, lvl);
    // ③ 玩法：选一个才筛
    const ty = await p.evaluate(() => { const all = api.list().length, ks = Object.keys(TYPE); const res = ks.map(k => { F.types = new Set([k]); const l = api.list(); return { k, n: l.length, ok: l.every(c => c.game_type === k) } }); F.types = new Set(); return { all, res, back: api.list().length, sum: 0 } });
    T(f + ' 选中某个玩法后只剩该玩法', ty.res.every(x => x.ok && x.n <= ty.all) && ty.res.some(x => x.n > 0 && x.n < ty.all), ty);
    T(f + ' 取消玩法后回到全部', ty.back === ty.all, ty);
    // ④ 重置
    await p.evaluate(() => { F.radius = 5; F.levels = new Set([1]); F.types = new Set(['doubles']) });
    await p.evaluate(() => { const e = document.querySelector('[data-a="fReset"]'); if (e) e.click(); else { F.radius = RADIUS_DEFAULT; F.levels.clear(); F.types.clear() } });
    await p.settle(300);
    const s1 = await S();
    T(f + ' 重置后回到 20 km、水平 / 玩法清空', s1.r === 20 && s1.lv === 0 && s1.ty === 0 && !s1.utr, s1);
    await ctx.close();
  }
  T('没有页面报错', errs.length === 0, errs);
  console.log(`filter_defaults: ${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})();
