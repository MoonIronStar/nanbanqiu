// 体验优化（Issue #1676）各开关的前台测试共用：开页面、预置 localStorage 开关、计数。不是测试文件（在 helpers/ 下，run_all 不自动收）。
const { chromium } = require('playwright');
async function openApp({ flags = {}, web = false, width, height, who = 'jason', storage = {}, sideDemo = false } = {}) {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const vp = { width: width || (web ? 1440 : 390), height: height || (web ? 900 : 844) };
  const ctx = await b.newContext({ viewport: vp, hasTouch: !web, isMobile: !web });
  const kv = { ...storage }; for (const [k, v] of Object.entries(flags)) kv['nbq_ff_' + k] = v ? '1' : '0';
  await ctx.addInitScript(kv => { if (!sessionStorage.getItem('ux_seeded')) { sessionStorage.setItem('ux_seeded', '1'); for (const [k, v] of Object.entries(kv)) localStorage.setItem(k, v) } }, kv);
  if (sideDemo) await ctx.addInitScript(require('../../lib/side_fixture.js').SB_FIXTURE_JS);
  const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file:///mnt/user-data/outputs/' + (web ? '南伴球_Web.html' : '南伴球_PWA.html')); await pg.settle(800);
  if (who !== null) await pg.evaluate(w => { typeof closeSheet === 'function' && closeSheet(); setWho(w, true); typeof closeSheet === 'function' && closeSheet() }, who);
  await pg.settle(300);
  return { b, pg, errs };
}
function counter(name) {
  let pass = 0, fail = 0;
  const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
  const done = () => { console.log(`${name}: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0) };
  return { T, done };
}
module.exports = { openApp, counter };
