// 自毁 Service Worker 实测（#509 应急预案，docs/应急/sw_selfdestruct.js；演练记录 11-26）
//   场景：线上 sw.js 自己出 bug → 应急做法是把 /sw.js 整个换成自毁版。这里在真 Chromium 里复现整条链：
//   ① 先装上「当前真实的 sw.js」并让它缓存东西、页面被它控制；② 服务器把 /sw.js 换成自毁版，浏览器做更新检查；
//   ③ 断言：缓存全清、Service Worker 已注销、页面恰好自动刷新一次、localStorage（登录态所在）原样保留；
//   ④ 再打开一次页面（页面还会再次注册 /sw.js）：不能再刷新（不死循环）、仍无缓存、仍无注册。
//   变异验证（11-26）：去掉「注销」→ 红；不清缓存 → 红；去掉脚本里「没缓存就不刷新」的保护 → 仍绿，因为注销后页面不受任何 SW 控制，
//   浏览器自己就拒绝 WindowClient.navigate()，死循环本来就走不通——那行是多一道保险，不是这个测试的漏洞。
//   覆盖不到（只有真机能回答，见 docs/演练记录.md）：iOS 主屏幕 PWA 的行为、推送订阅是否随注销作废。
import fs from 'fs'; import http from 'http'; import path from 'path'; import { createRequire } from 'module'; import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url), { chromium } = require('playwright');
const DIR = process.env.NBQ_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const REAL = fs.readFileSync(path.join(DIR, 'sw.js')), KILL = fs.readFileSync(path.join(DIR, 'docs', '应急', 'sw_selfdestruct.js'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, n = 80) => { for (let i = 0; i < n; i++) { try { if (await fn()) return true } catch (_) { } await sleep(150) } return false };

let swBody = REAL, pageHits = 0;
const PAGE = `<!doctype html><meta charset=utf-8><title>sw drill</title><script>try{localStorage.setItem('nbq_login','kept')}catch(_){}
if('serviceWorker'in navigator)navigator.serviceWorker.register('/sw.js').catch(e=>{window.__regErr=String(e)})</script>`;
const srv = http.createServer((req, res) => {
  const u = req.url.split('?')[0];
  if (u === '/sw.js') { res.writeHead(200, { 'content-type': 'text/javascript', 'cache-control': 'no-store' }); return res.end(swBody) }
  if (u === '/melbourne/') { pageHits++; res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); return res.end(PAGE) }
  if (u === '/icons/icon-192.png') { res.writeHead(200, { 'content-type': 'image/png' }); return res.end(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')) }
  res.writeHead(404); res.end('no')
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const BASE = 'http://localhost:' + srv.address().port;
const exe = [process.env.NBQ_CHROMIUM, '/opt/pw-browsers/chromium'].find(x => x && fs.existsSync(x));
let br;
try {
  br = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox'] });
  const ctx = await br.newContext(), pg = await ctx.newPage(), perr = []; pg.on('pageerror', e => perr.push(e.message));
  const state = () => pg.evaluate(async () => ({ regs: (await navigator.serviceWorker.getRegistrations()).length, caches: (await caches.keys()).length, ctl: !!navigator.serviceWorker.controller, ls: localStorage.getItem('nbq_login') }));

  // ① 装真实 sw.js
  await pg.goto(BASE + '/melbourne/');
  T('真实 sw.js 注册并激活', await until(async () => (await pg.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return !!(r && r.active) }))));
  await pg.reload(); T('刷新后页面被 Service Worker 控制', await until(async () => (await state()).ctl));
  await pg.evaluate(async () => { const c = await caches.open('drill-extra'); await c.put('/x', new Response('x')) });   // 保证至少有缓存可清（真实 sw.js 缓存什么随版本变）
  const s1 = await state(); T('自毁前：有注册、有缓存、登录态在', s1.regs === 1 && s1.caches >= 1 && s1.ls === 'kept', s1);

  // ② 换成自毁版，做更新检查
  const before = pageHits; swBody = KILL;
  const navs = []; pg.on('framenavigated', f => { if (f === pg.mainFrame()) navs.push(f.url()) });
  await pg.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); r.update().catch(() => { }) });
  T('自毁后：Service Worker 已注销', await until(async () => { try { return (await pg.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length)) === 0 } catch (_) { return false } }, 120));
  T('页面恰好自动刷新一次', await until(() => pageHits === before + 1, 60), { before, now: pageHits });
  await pg.waitForLoadState('load'); await sleep(1500);
  await pg.waitForFunction(() => true);
  const s2 = await state();
  // 刷新后页面又注册了 /sw.js（此刻服务器给的就是自毁版）：它会再次启动、发现没缓存可清、只注销
  T('自毁后：缓存全清', s2.caches === 0, s2);
  T('自毁后：登录态（localStorage）原样保留', s2.ls === 'kept', s2);

  // ④ 不死循环：再等一会儿、再手动打开一次，刷新次数不再增加
  await sleep(2500); const settled = pageHits;
  T('不死循环：等 2.5 秒后没有再自动刷新', settled === before + 1, { before, settled });
  await pg.goto(BASE + '/melbourne/'); await sleep(2500);
  const s3 = await state();
  T('再次打开：只多一次手动打开，不再被自动刷新', pageHits === settled + 1, { settled, now: pageHits });
  T('再次打开：仍无缓存、无注册（自毁版只注销，不复活）', s3.caches === 0 && s3.regs === 0 && s3.ls === 'kept', s3);
  T('无脚本错误', perr.length === 0, perr);
} catch (e) { fail++; console.log('FAIL 异常 ' + String((e && (e.stack || e.message)) || e).slice(0, 800)) } finally { try { await br?.close() } catch (_) { } srv.close() }
console.log(`\nsw_selfdestruct: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
