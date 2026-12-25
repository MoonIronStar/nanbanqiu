// nbq-allow: demo-mode #1339（演示模式旧测试：迁到真实模式后删这行）
// 场景筛选的「推断」规则（11-26 所有者拍板的产品设计；网页 + 手机端各走一遍）：
//   原则：筛选按「这局适不适合我」算，不按「发起人有没有打标签」算——标签靠发起人自觉，漏标是常态，只认标签会让多数筛选变空。
//   ① 新手友好：打了标签的算；没打的、UTR 下限 ≤ UTR_NEWBIE 的也算；但标了「认真比赛」的不算（低水平也可能是认真打分的局）。
//   ② 轻松随意：标了的算；没标节奏的算「都可以」；只排除标了「认真比赛」的。
//   ③ 认真比赛：标了的算；没标节奏的算「都可以」；只排除标了「轻松随意」的。
//   ④ 轻松随意 + 认真比赛同时选 = 风格类取「或」，等于两种都能接受。
//   ⑤ 没选任何场景 = 全部。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0;
const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
(async () => {
  const b = await chromium.launch({}); const errs = [];
  for (const f of ['PWA', 'Web']) {
    const HTML = fs.readFileSync(path.join(DIR, '南伴球_' + f + '.html'));
    const ctx = await b.newContext({ viewport: f === 'Web' ? { width: 1360, height: 860 } : { width: 390, height: 844 } });
    const p = await ctx.newPage(); p.on('pageerror', x => errs.push(f + ' ' + x.message));
    await p.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: HTML }));
    await p.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await p.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await p.goto('https://nanbanqiu.test/'); await p.settle(900);
    const r = await p.evaluate(() => {
      const lo = UTR_NEWBIE, hi = UTR_NEWBIE + 2;
      const G = (n, tags, mn) => ({ n, tags, ntrp_min: mn, ntrp_max: mn + 1 });
      const gs = [G('低-无标签', [], lo), G('低-新手标', ['newbie'], hi), G('低-认真', ['match'], lo), G('低-轻松', ['relax'], lo), G('高-无标签', [], hi), G('高-认真', ['match'], hi), G('高-轻松', ['relax'], hi)];
      const run = tags => { F.tags = new Set(tags); const o = gs.filter(tagFilter).map(g => g.n); F.tags = new Set(); return o };
      return { none: run([]), newbie: run(['newbie']), relax: run(['relax']), match: run(['match']), both: run(['relax', 'match']) };
    });
    const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    T(f + ' 没选场景 = 全部', r.none.length === 7, r);
    T(f + ' 新手友好：标了的 + 低水平没标的算；低水平但标认真比赛的不算；高水平没标的不算', eq(r.newbie, ['低-无标签', '低-新手标', '低-轻松']), r.newbie);
    T(f + ' 轻松随意：标了的 + 没标节奏的算；标认真比赛的不算', eq(r.relax, ['低-无标签', '低-新手标', '低-轻松', '高-无标签', '高-轻松']), r.relax);
    T(f + ' 认真比赛：标了的 + 没标节奏的算；标轻松随意的不算', eq(r.match, ['低-无标签', '低-新手标', '低-认真', '高-无标签', '高-认真']), r.match);
    T(f + ' 轻松 + 认真同时选 = 都能接受（全部）', r.both.length === 7, r.both);
    await ctx.close();
  }
  T('没有页面报错', errs.length === 0, errs);
  console.log(`tag_filter: ${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})();
