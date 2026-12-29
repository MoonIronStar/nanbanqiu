// 删过注释的发布页（ADR 0040）跑一遍启动和核心流程，和没删的页面逐步对照：每一步看到的字完全一样，没有脚本错误。两端都走。
const { chromium } = require('playwright'); const fs = require('fs'), os = require('os'), path = require('path');
const ROOT = process.env.NBQ_DIR || path.join(__dirname, '..', '..'), SLIM = fs.mkdtempSync(path.join(os.tmpdir(), 'nbq-slim-'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x).slice(0, 300))) };
(async () => {
  const { loadAcorn, stripHtml } = await import(require('url').pathToFileURL(path.join(ROOT, 'tools/lib/strip_comments.mjs')).href), A = loadAcorn();
  for (const f of ['南伴球_PWA.html', '南伴球_Web.html']) fs.writeFileSync(path.join(SLIM, f), stripHtml(fs.readFileSync(path.join(ROOT, f), 'utf8'), A));
  fs.symlinkSync(path.join(ROOT, 'vendor'), path.join(SLIM, 'vendor'));
  const seeded = dir => { process.env.NBQ_DIR = dir; const k = require.resolve('../lib/real_seeded.js'); delete require.cache[k]; return require(k).openSeeded };
  const shut = 'typeof closeSheet === "function" ? closeSheet() : closeModal()', tab = k => `${shut}; UI.detail = null; UI.sel = null; typeof go === 'function' ? go('${k}') : (UI.tab = '${k}', render())`;
  const STEPS = [['启动首页', '0'], ['球局详情', '{ const id = api.list().find(c => !c.past).id; typeof openDetail === "function" ? openDetail(id) : select(id) }'], ['发起球局', 'openCreate()'],
    ['我的球局', tab('mine')], ['个人页', tab('me')], ['分享浮层', "void saveCard('han')"], ['回到发现', tab('disc')]];
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const run = async (dir, web) => { const ctx = await b.newContext(web ? { viewport: { width: 1360, height: 900 } } : { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), pg = await ctx.newPage(), errs = [], seen = [];
    pg.on('pageerror', e => errs.push(e.message)); await seeded(dir)(pg, web); await pg.evaluate(() => { LOC.asked = true });
    for (const [n, f] of STEPS) { try { await pg.evaluate(f) } catch (e) { errs.push(n + '：' + e.message.slice(0, 120)) } await pg.settle(900); seen.push(await pg.evaluate(() => document.body.innerText)) }
    await ctx.close(); return { errs, seen } };
  for (const web of [false, true]) { const F = web ? 'Web' : 'PWA', [a, z] = [await run(ROOT, web), await run(SLIM, web)];
    STEPS.forEach(([n], i) => T(`${F} ${n}：和没删注释的页面一样`, z.seen[i].length > 40 && z.seen[i] === a.seen[i], [a.seen[i].slice(0, 80), z.seen[i].slice(0, 80)]));
    T(`${F} 每一步画面都换过（没有空跑）`, new Set(z.seen).size >= 5, new Set(z.seen).size); T(`${F} 没有脚本错误`, !z.errs.length && !a.errs.length, [a.errs, z.errs]) }
  await b.close(); console.log(`site_slim: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
