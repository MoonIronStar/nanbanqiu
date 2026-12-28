// 提醒系统 v2 开关关时，界面要和上开关前一字不差（方案 §6）。基准 tests/fixtures/journey_off.json 从改动前的 main 构建生成：
//   NBQ_DIR=<main 检出目录> NBQ_WRITE=1 node tests/run_all.mjs --only=frontend --grep=journey_off
// 故意改这些界面的文字时同样重生成；开关正式打开、旧界面删掉时本测试连同基准一起删。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const J = require('../lib/journey_mock.js');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..'), FIX = path.join(__dirname, '..', 'fixtures', 'journey_off.json'), WRITE = !!process.env.NBQ_WRITE;
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 300) : '')) };
const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ';
const AND = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) ';
const UA = { ios: IOS + 'Version/18.0 Mobile/15E148 Safari/604.1', wx: IOS + 'Mobile/15E148 MicroMessenger/8.0', xhs: IOS + 'Mobile/15E148 XiaoHongShu', and: AND + 'Chrome/130.0 Mobile Safari/537.36', andwx: AND + 'Mobile Safari/537.36 MicroMessenger/8.0', iosold: IOS.replace('18_0', '15_0') + 'Version/15.0 Mobile/15E148 Safari/604.1' };
// 每一项：在页面里跑一段，返回容器的标签 + class + 文字骨架（不含时间、数字这类会变的属性）
const SURFACES = {
  wxbar: `document.querySelector('.wxtip')`, loc: `(openLocSheet(), '#sheet')`, geoDenied: `(openGeoDenied(), '#sheet')`, pushDenied: `(openPushDenied(), '#sheet')`,
  a2hs: `(openA2HS(), document.querySelector('#wxg').hidden ? '#sheet' : '#wxg')`, a2hsEv: `(A2HS_EV = { prompt() { }, userChoice: new Promise(() => { }) }, openA2HS(), '#sheet')`, go: `(a2hsScreen('go'), '#sheet')`,
  bookmark: `(a2hsBookmark(), '#sheet')`, wxGuide: `(openWxGuide(), '#wxg')`, wxShare: `(openWxShareGuide(), '#wxg')`,
  nudge: `(pushNudgeHTML('game') + pushNudgeHTML('invite'))`, nudgeCard: `(pushNudgeHTML('game') + pushNudgeHTML('invite'))`,   // nudge = 默认（底部提示条，这里只有占位）；nudgeCard = 提示条关掉时嵌在页面里的卡
  pushCard: `(pushCardHTML())`,
  applied: `(openApplied(GAMES.find(g => g.host_id !== ME.id).id), '#sheet')`,
  table: `JSON.stringify(NBQ_NOTIF_UI)`, linkToast: `(openA2HS(), document.querySelector('[data-a="a2hsLink"]') ? (document.querySelector('[data-a="a2hsLink"]').click(), document.querySelector('.toast')) : '')` };
(async () => {
  const b = await chromium.launch({ executablePath: process.env.NBQ_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const got = {}, NEED_ME = new Set(['nudge', 'nudgeCard', 'pushCard', 'applied']);
  for (const [env, ua] of Object.entries(UA)) for (const v2 of ['1', '0']) {
    if (v2 === '0' && !['ios', 'wx', 'and'].includes(env)) continue;
    for (const [name, code] of Object.entries(SURFACES)) {
      const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, userAgent: ua, hasTouch: true, isMobile: true });
      await ctx.addInitScript(([a, noBar]) => { if (noBar) localStorage.setItem('nbq_ff_pn_bar', '0'); localStorage.setItem('nbq_ff_journey', '0'); localStorage.setItem('nbq_ff_a2hs2', a); localStorage.setItem('nbq_ff_intro', '0'); localStorage.setItem('nbq_intro', JSON.stringify({ off: 1 })); localStorage.setItem('nbq_loc', JSON.stringify({ city: 'melbourne', lat: -37.81, lng: 144.96, label: 'CBD', source: 'manual', t: Date.now() })) }, [v2, name === 'nudgeCard']);
      const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
      await J.install(pg, DIR, NEED_ME.has(name)); await pg.goto('https://nanbanqiu.app/'); if (NEED_ME.has(name)) await J.ready(pg); await pg.settle(500);
      const out = await pg.evaluate(async code => { if (typeof closeSheet === 'function') closeSheet(); let r = eval(code); await new Promise(s => setTimeout(s, 60));
        if (typeof r === 'string' && /^#(sheet|wxg)$/.test(r)) r = document.querySelector(r);
        if (typeof r === 'string') { if (r[0] !== '<') return r; const d = document.createElement('div'); d.innerHTML = r; r = d }
        const walk = e => [...e.childNodes].map(n => n.nodeType === 3 ? n.textContent.replace(/\s+/g, ' ').trim() : n.nodeType !== 1 || n.tagName.toLowerCase() === 'svg' ? '' : `<${n.tagName.toLowerCase()}${n.getAttribute('class') ? '.' + n.getAttribute('class').trim().split(/\s+/).join('.') : ''}>${walk(n)}</>`).join('');
        return r ? walk(r) : '' }, code).catch(e => 'ERR ' + e.message.split('\n')[0]);
      got[`${env}${v2 === '0' ? '·旧引导' : ''}·${name}`] = String(out).replace(/\d{1,2}[:月]\d{1,2}日?/g, '#');
      await ctx.close(); } }
  await b.close();
  if (WRITE) { fs.mkdirSync(path.dirname(FIX), { recursive: true }); fs.writeFileSync(FIX, JSON.stringify(got, null, 1) + '\n'); console.log('已写基准 ' + Object.keys(got).length + ' 项'); console.log('journey_off: 1 passed, 0 failed'); return }
  const base = JSON.parse(fs.readFileSync(FIX, 'utf8'));
  T('项数一致', Object.keys(base).join() === Object.keys(got).join(), [Object.keys(base).length, Object.keys(got).length]);
  T('基准不是空的 / 没跑成的', Object.values(base).filter(x => x && !x.startsWith('ERR')).length > 60);
  for (const k of Object.keys(base)) { const i = [...base[k]].findIndex((c, j) => c !== got[k]?.[j]); T(k, base[k] === got[k], i < 0 ? [base[k].length, got[k]?.length] : { 基准: base[k].slice(i - 30, i + 60), 现在: got[k]?.slice(i - 30, i + 60) }) }
  console.log(`journey_off: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
