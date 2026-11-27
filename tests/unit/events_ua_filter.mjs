// 埋点入口过滤自动化流量（11-27）：冒烟测试的无头浏览器、爬虫的事件不入库，真人 / 本机测试照常。
// 背景：正式站近 24 小时 271 个未登录设备里 268 个是自动化（冒烟测试每次部署都新开浏览器），上线后会淹没真实访客数。
// 这里不连数据库：用假 db 记录「有没有走到入库」。
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { handleApi } from '../../server/api/handler.mjs';
import { isAutomationUa } from '../../server/api/bot_ua.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 300) : '')) };

const UA = {
  playwright: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.6778.33 Safari/537.36',
  googlebot: 'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  bing: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm) Chrome/116.0.1938.76 Safari/537.36',
  lighthouse: 'Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/109.0.0.0 Mobile Safari/537.36 Chrome-Lighthouse',
  selenium: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 webdriver',
  crawler: 'SomeCrawler/1.0', spider: 'Baiduspider/2.0',
};
const REAL = {
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  wechat: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.50(0x18003237) NetType/WIFI Language/zh_CN',
  chrome: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  edge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
  firefox: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14.5; rv:128.0) Gecko/20100101 Firefox/128.0',
};

// 假 db：记录 asService 被调了几次（= 走到入库）；查询按语句返回最小可用结果
const mk = () => { const st = { calls: 0, inserts: 0, defs: 0 };   // calls 不当判据：接口入口自己可能先查一次开关（有缓存），与埋点无关
  const q = async sql => { if (/from event_definitions/.test(sql)) { st.defs++; return { rows: [{ event: 'page_view' }] } } if (/insert into events/.test(sql)) { st.inserts++; return { rowCount: 1, rows: [] } } return { rowCount: 0, rows: [] } };
  return { st, db: { asService: async fn => { st.calls++; return fn(q) }, asUser: async () => { throw new Error('not used') } }, verify: async () => ({ ok: false }) } };
const body = JSON.stringify({ v: 2, events: [{ ev: 'page_view', at: new Date().toISOString(), uid: null, anon: 'a_dev1', sid: 's_one1', device: 'desktop', build: 'web', props: {} }] });
const post = async (deps, ua) => { const headers = { 'Content-Type': 'application/json' }; if (ua !== undefined) headers['User-Agent'] = ua;
  const r = await handleApi(new Request('https://x.test/api/events', { method: 'POST', headers, body }), deps); return { s: r.status, j: await r.json() } };

// ① 识别函数
for (const [k, ua] of Object.entries(UA)) T(`识别为自动化：${k}`, isAutomationUa(ua) === true, ua);
for (const [k, ua] of Object.entries(REAL)) T(`不误伤真人：${k}`, isAutomationUa(ua) === false, ua);
T('空 UA / 非字符串不算自动化', isAutomationUa('') === false && isAutomationUa(null) === false && isAutomationUa(undefined) === false);

// ② 接口：开了 dropAutomation（Pages / Workers 入口）
for (const [k, ua] of Object.entries(UA)) { const m = mk(); const r = await post({ ...m, dropAutomation: true }, ua);
  T(`自动化 ${k}：200 {ok, n:0}，没走到埋点入库`, r.s === 200 && r.j.ok === true && r.j.n === 0 && m.st.defs === 0 && m.st.inserts === 0, { r, st: m.st }) }
for (const [k, ua] of Object.entries(REAL)) { const m = mk(); const r = await post({ ...m, dropAutomation: true }, ua);
  T(`真人 ${k}：照常入库（n=1）`, r.s === 200 && r.j.n === 1 && m.st.inserts === 1, { r, st: m.st }) }
{ const m = mk(); const r = await post({ ...m, dropAutomation: true }, undefined); T('没有 UA：照常入库', r.s === 200 && r.j.n === 1 && m.st.inserts === 1, { r, st: m.st }) }

// ③ 没开（本机测试服务器 / 浏览器测试）：无头浏览器也照常入库，测试才测得到埋点
{ const m = mk(); const r = await post({ ...m }, UA.playwright); T('没开 dropAutomation：HeadlessChrome 也入库（测试环境不受影响）', r.s === 200 && r.j.n === 1 && m.st.inserts === 1, { r, st: m.st }) }

// ④ 两个线上入口都开了（漏一个 = 那条部署线的统计仍被灌）
const pagesSrc = fs.readFileSync(path.join(ROOT, 'functions/api/[[path]].js'), 'utf8'), workerSrc = fs.readFileSync(path.join(ROOT, 'worker/index.mjs'), 'utf8');
T('Pages 入口设了 dropAutomation: true', /dropAutomation:\s*true/.test(pagesSrc));
T('Workers 入口设了 dropAutomation: true', /dropAutomation:\s*true/.test(workerSrc));

console.log(`events_ua_filter: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
