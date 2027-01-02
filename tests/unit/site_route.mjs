// 正式首页（server/site_route.mjs，11-03 第一轮）：nanbanqiu.app 打开不再是入口页；触屏设备（手机、iPad）横竖都是手机版，电脑按窗口宽度；
// 预览站根仍是入口页；正式站不露宣传物料；Pages 中间件、Workers 入口接上；_routes.json 覆盖要经过函数的路径（漏了 /api 整个接口 404）。
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
import { siteRoute, isProd, PREVIEW_ROOT, NARROW, TOUCH, CANONICAL_HOST, CANONICAL_ORIGIN, ALIAS_HOSTS, canonicalRedirect, SITE_ORIGIN } from '../../server/site_route.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 300) : '')) };
const req = (u, method = 'GET') => new Request(u, { method });
// 在假浏览器里跑选排版页的脚本：给定窗口宽度、是不是触屏为主（和 iOS 一样，screen.width 横屏不变），看跳到哪
async function goes(html, innerWidth, screenWidth, search = '', hash = '', touch = false, noMM = false) {
  const js = html.match(/<script>([\s\S]*?)<\/script>/)[1]; let to = null, asked = null;
  const matchMedia = q => { asked = q; return { matches: touch && q === TOUCH } };
  const win = { innerWidth, screen: { width: screenWidth }, location: { search, hash, replace: u => { to = u } }, fetch: u => { to = u; return new Promise(() => {}) } };
  if (!noMM) win.matchMedia = matchMedia; win.window = win;
  vm.runInNewContext(js, win); return to;   // 载入走 fetch(页面)，失败才 location.replace；两种都记下目标页
}

T('isProd：nanbanqiu.app 和 www，别的不算', isProd('nanbanqiu.app') && isProd('www.nanbanqiu.app') && !isProd(PREVIEW_ROOT) && !isProd('staging.nanbanqiu-preview.pages.dev') && !isProd('evilnanbanqiu.app'));
let r = await siteRoute(req('https://www.nanbanqiu.app/?source=pwa'));
T('正式站 /：302 到 /melbourne/，参数带上，不缓存', r.status === 302 && r.headers.get('location') === '/melbourne/?source=pwa' && /no-store/.test(r.headers.get('cache-control')), r.headers.get('location'));
r = await siteRoute(req('https://www.nanbanqiu.app/melbourne/')); const html = await r.text();
T('/melbourne/：200，不缓存，不是入口页（没有后台、宣传物料链接、「演示数据」）', r.status === 200 && /no-store/.test(r.headers.get('cache-control')) && !/admin|materials|演示数据|管理后台/.test(html), html.slice(0, 200));
const cases = [['iPhone 竖屏', 390, 390, true, '/pwa.html'], ['iPhone 横屏', 844, 390, true, '/pwa.html'], ['iPhone Pro Max 横屏（932 宽）', 932, 430, true, '/pwa.html'],
  ['iPad mini 竖屏', 744, 744, true, '/pwa.html'], ['iPad Pro 11 竖屏', 834, 834, true, '/pwa.html'], ['iPad Air 横屏', 1180, 820, true, '/pwa.html'], ['iPad Pro 12.9 横屏', 1366, 1024, true, '/pwa.html'],
  ['电脑', 1440, 1440, false, '/web.html'], ['电脑缩窄窗口', 600, 1440, false, '/pwa.html']];
for (const [n, w, sw, touch, want] of cases) { const to = await goes(html, w, sw, '', '', touch); T(`${touch ? '触屏' : '鼠标'}：${n}（${w}）→ ${want}`, to === want, to) }
T('转屏不换样式：同一台 iPad 竖屏、横屏都是手机版', (await goes(html, 820, 820, '', '', true)) === (await goes(html, 1180, 820, '', '', true)));
T('判断用的是「主要输入是手指」这条媒体查询', html.includes(TOUCH) && TOUCH === '(hover: none) and (pointer: coarse)');
T('老浏览器没有 matchMedia：退回只看宽度，不报错', (await goes(html, 390, 390, '', '', false, true)) === '/pwa.html' && (await goes(html, 1440, 1440, '', '', false, true)) === '/web.html');
T(`电脑分界 ${NARROW}：899 手机版、900 网页版`, (await goes(html, NARROW - 1, 1440)) === '/pwa.html' && (await goes(html, NARROW, 1440)) === '/web.html');
T('原地载入：地址栏不变（fetch 后 document.write，参数和 # 本来就在地址栏里）', /document\.write/.test(html) && /fetch\(a/.test(html));
{ const js = html.match(/<script>([\s\S]*?)<\/script>/)[1]; let to = null; const win = { innerWidth: 390, screen: { width: 390 }, matchMedia: () => ({ matches: true }), location: { search: '?n=3', hash: '#/g/W2m5', replace: u => { to = u } }, fetch: () => Promise.reject(0), document: {} }; win.window = win; vm.runInNewContext(js, win); await new Promise(r => setTimeout(r, 20));
  T('fetch 失败：退回跳转到该版本，参数和 # 带上', to === '/pwa.html?n=3#/g/W2m5', to) }
T('壳声明了网站图标（Google 搜索结果的 favicon 只认首页声明）', /<link rel="icon" href="\/favicon\.ico"/.test(html) && /<link rel="icon"[^>]*icon-192\.png/.test(html));
T('页面带主屏幕图标；安装配置由头部同步脚本写入（不写静态 link）', /document\.write\('<link rel="manifest"/.test(html) && !/<link rel="manifest"/.test(html.replace(/<script data-ho>[\s\S]*?<\/script>/, '')) && /rel="apple-touch-icon" href="\/icons\/icon-180\.png"/.test(html));
r = await siteRoute(req('https://www.nanbanqiu.app/melbourne/', 'HEAD'));
T('HEAD /melbourne/：200、没有正文', r.status === 200 && (await r.text()) === '');
T('预览站根：不管（交给静态入口页）', (await siteRoute(req(`https://${PREVIEW_ROOT}/`))) === null && (await siteRoute(req(`https://${PREVIEW_ROOT}/?x=1`))) === null);
r = await siteRoute(req('https://staging.nanbanqiu-preview.pages.dev/'));
T('分支预览根：和正式站一样进 /melbourne/（合并前真机能测）', r && r.status === 302 && r.headers.get('location') === '/melbourne/');
T('/melbourne（没斜杠）→ /melbourne/；/sydney/ 同一个壳；别的城市名不管', (await siteRoute(req('https://www.nanbanqiu.app/melbourne?a=1'))).headers.get('location') === '/melbourne/?a=1' && (await (await siteRoute(req('https://www.nanbanqiu.app/sydney/'))).text()) === html && (await siteRoute(req('https://www.nanbanqiu.app/paris/'))) === null);
const nav = { 'sec-fetch-dest': 'document' };
for (const p of ['/pwa.html', '/web.html', '/pwa', '/web']) { r = await siteRoute(new Request('https://www.nanbanqiu.app' + p + '?source=pwa', { headers: nav })); T(`旧地址 ${p} 被浏览器直接打开 → /melbourne/?source=pwa`, r && r.status === 302 && r.headers.get('location') === '/melbourne/?source=pwa', r && r.headers.get('location')) }
T('页面自己 fetch /pwa.html（不是导航）不跳，否则死循环', (await siteRoute(new Request('https://www.nanbanqiu.app/pwa.html', { headers: { 'sec-fetch-dest': 'empty' } }))) === null && (await siteRoute(req('https://www.nanbanqiu.app/web.html'))) === null);
T('预览站根的 /pwa.html 入口页直达照常', (await siteRoute(new Request(`https://${PREVIEW_ROOT}/pwa.html`, { headers: nav }))) === null);
for (const p of ['/materials.html', '/materials']) { r = await siteRoute(req('https://www.nanbanqiu.app' + p)); T(`正式站 ${p} → 回首页`, r && r.status === 302 && r.headers.get('location') === '/') }
T('预览站 /materials.html 照常（不管）', (await siteRoute(req(`https://${PREVIEW_ROOT}/materials.html`))) === null);
T('其他路径不管：/api、/g、/pwa.html、/admin、静态文件、POST /', (await Promise.all(['/api/health', '/g/abc', '/pwa.html', '/web.html', '/admin', '/sw.js'].map(p => siteRoute(req('https://www.nanbanqiu.app' + p))))).every(x => x === null) && (await siteRoute(req('https://www.nanbanqiu.app/', 'POST'))) === null);

// 收录（11-27）：正式域名城市页可收录，预览 / 测试 noindex；robots.txt / sitemap.xml 按域名出
{ const { robotsTxt, sitemapXml } = await import('../../server/site_route.mjs');
  const ci = async h => (await siteRoute(req(`https://${h}/melbourne/`))).headers.get('x-robots-tag');
  T('正式站 /melbourne/ 不带 noindex；预览站、测试站、分支预览带', (await ci('www.nanbanqiu.app')) === null && (await ci(PREVIEW_ROOT)) === 'noindex, nofollow' && (await ci('staging.nanbanqiu-preview.pages.dev')) === 'noindex, nofollow' && (await ci('seo-index.nanbanqiu-preview.pages.dev')) === 'noindex, nofollow');
  const rb = async h => { const r = await siteRoute(req(`https://${h}/robots.txt`)); return r && await r.text() };
  T('robots.txt：正式站允许抓取并指向 sitemap，禁 /api /admin、不禁 /g /p（分享卡片抓取要放行）；预览站全禁', /Allow: \//.test(await rb('www.nanbanqiu.app')) && /Sitemap: https:\/\/www\.nanbanqiu\.app\/sitemap\.xml/.test(await rb('www.nanbanqiu.app')) && ['/api/', '/admin'].every(x => robotsTxt('nanbanqiu.app').includes('Disallow: ' + x)) && !/Disallow: \/(g|p)\//.test(robotsTxt('nanbanqiu.app')) && /Disallow: \/\n/.test(await rb(PREVIEW_ROOT)) && !/Allow/.test(await rb(PREVIEW_ROOT)));
  const sm = await siteRoute(req('https://www.nanbanqiu.app/sitemap.xml')), smt = sm && await sm.text();
  T('sitemap.xml：正式站有城市页、隐私、条款；预览站没有', sm && sm.status === 200 && /<loc>https:\/\/www\.nanbanqiu\.app\/melbourne\/<\/loc>/.test(smt) && /privacy\.html/.test(smt) && /terms\.html/.test(smt) && (await siteRoute(req(`https://${PREVIEW_ROOT}/sitemap.xml`))) === null, smt); }


// 域名单一来源（11-29）：别名域名页面请求 301 到标准域名，保留路径和参数；/admin、/api、标准域名本身、预览站不动
{ const cr = async u => { const r = await siteRoute(req(u)); return r && { s: r.status, l: r.headers.get('location'), c: r.headers.get('cache-control') } };
  T('标准域名 = www；别名只有 apex；SITE_ORIGIN 就是标准域名', CANONICAL_HOST === 'www.nanbanqiu.app' && CANONICAL_ORIGIN === 'https://www.nanbanqiu.app' && SITE_ORIGIN === CANONICAL_ORIGIN && ALIAS_HOSTS.length === 1 && ALIAS_HOSTS[0] === 'nanbanqiu.app' && !ALIAS_HOSTS.includes(CANONICAL_HOST));
  let x = await cr('https://nanbanqiu.app/g/8ad0d0?s=wx&f=0002'); T('apex 的分享链接 → 301 到 www，路径和参数原样', x && x.s === 301 && x.l === 'https://www.nanbanqiu.app/g/8ad0d0?s=wx&f=0002' && /no-store/.test(x.c), x);
  x = await cr('https://nanbanqiu.app/melbourne/'); T('apex 城市页 → 301 到 www', x && x.s === 301 && x.l === 'https://www.nanbanqiu.app/melbourne/', x);
  for (const p of ['/admin', '/admin/', '/admin/api/me', '/api/health', '/api/me/utr']) T('apex ' + p + ' 不跳（后台 Access 只保护 apex；接口不是页面）', canonicalRedirect(new URL('https://nanbanqiu.app' + p)) === null, p);
  T('/administrator、/apiary 这类前缀相同的路径照常跳', canonicalRedirect(new URL('https://nanbanqiu.app/administrator')) !== null && canonicalRedirect(new URL('https://nanbanqiu.app/apiary')) !== null);
  T('标准域名自己、预览站、分支预览站、伪造域名都不跳', ['https://www.nanbanqiu.app/g/abc', `https://${PREVIEW_ROOT}/g/abc`, 'https://x.nanbanqiu-preview.pages.dev/g/abc', 'https://nanbanqiu.app.evil.com/g/abc'].every(u => canonicalRedirect(new URL(u)) === null));
  T('将来新增别名域名只需加进 ALIAS_HOSTS：任意别名都按同一规则跳', ALIAS_HOSTS.every(h => canonicalRedirect(new URL(`https://${h}/g/x?s=1`)) === `${CANONICAL_ORIGIN}/g/x?s=1`)); }

// 接线
const mw = fs.readFileSync(path.join(ROOT, 'functions', '_middleware.js'), 'utf8');
T('functions/_middleware.js 用 siteRoute，不归它管时 next()', /siteRoute/.test(mw) && /ctx\.next\(\)/.test(mw));
T('worker/index.mjs 也用 siteRoute', /siteRoute\(request\)/.test(fs.readFileSync(path.join(ROOT, 'worker', 'index.mjs'), 'utf8')));
const S = await import(path.join(ROOT, 'tools', 'site.mjs')), inc = S.ROUTES.include;
// Pages 对未知路径回落到入口页（tools/site.mjs 的 indexHTML）：正式域名回首页，预览站照旧
{ const js = S.indexHTML('x', 'y').match(/<script>([\s\S]*?)<\/script>/)[1];
  const at = (hostname, pathname, search = '', hash = '') => { let to = null; vm.runInNewContext(js, { innerWidth: 390, location: { hostname, pathname, search, hash, replace: u => { to = u } } }); return to };
  T('正式站打错网址 → 回首页，参数和 # 带上', at('www.nanbanqiu.app', '/nope-xyz') === '/' && at('nanbanqiu.app', '/a/b', '?n=1', '#x') === '/?n=1#x' && at('www.nanbanqiu.app', '/g/abc') === '/');
  T('正式站 / 不跳（防死循环）', at('www.nanbanqiu.app', '/') === null);
  T('预览站：打错网址留在入口页，/g/ /p/ 照旧转手机端', at(PREVIEW_ROOT, '/nope-xyz') === null && at('evilnanbanqiu.app', '/nope') === null && at(PREVIEW_ROOT, '/g/W2m5') === '/pwa.html#/g/W2m5' && at('staging.' + PREVIEW_ROOT, '/p/12') === '/pwa.html#/p/12'); }
T('_routes.json：/、/materials、/api/*、/g/*、/p/* 经过函数；没有 /*（静态文件不算函数调用）', ['/', '/melbourne/', '/sydney/', '/pwa.html', '/web.html', '/materials', '/materials.html', '/api/*', '/g/*', '/p/*'].every(x => inc.includes(x)) && !inc.includes('/*') && inc.length <= 100, inc);
// 地图（ADR 0033）：/melbourne/walls 回应用壳 + 地图自己的卡片，上线前不收录；/w/编号 走函数（下面目录检查覆盖）
{ const a = await siteRoute(req('https://www.nanbanqiu.app/melbourne/walls')), b = await siteRoute(req('https://www.nanbanqiu.app/melbourne/walls/')), h = a && await a.text();
  T('/melbourne/walls（带不带斜杠）：200、应用壳、地图卡片标题、noindex', a && b && a.status === 200 && b.status === 200 && /网球墙地图/.test(h) && /data-ho/.test(h) && a.headers.get('x-robots-tag') === 'noindex, nofollow', a && a.status);
  T('/a/*（一起看澳网分享链接）经过函数', inc.includes('/a/*'));
  T('/melbourne/walls 和 /w/* 经过函数', ['/melbourne/walls', '/melbourne/walls/', '/w/*'].every(x => inc.includes(x)));
  T('/sydney/walls 还没有：不归这里管', (await siteRoute(req('https://www.nanbanqiu.app/sydney/walls'))) === null)
  const c = await siteRoute(req('https://www.nanbanqiu.app/melbourne/courts/')), ch = c && await c.text();   // 第二层公共球场
  T('/melbourne/courts：200、应用壳、公共网球场地图卡片、noindex；/melbourne/courts 和 /c/* 经过函数', c && c.status === 200 && /公共网球场地图/.test(ch) && /data-ho/.test(ch) && c.headers.get('x-robots-tag') === 'noindex, nofollow'
    && ['/melbourne/courts', '/melbourne/courts/', '/c/*'].every(x => inc.includes(x))) }
// 11-05：嵌套目录也要登记（functions/admin/api/ → /admin/api/*，或更宽的 /admin/*）；只在顶层目录里找会漏掉 /admin/api
const fnDirs = []; const walk = (d, rel) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.isDirectory()) { if (rel || true) walk(path.join(d, e.name), rel + '/' + e.name) } else if (rel && !e.name.startsWith('_')) { if (!fnDirs.includes(rel)) fnDirs.push(rel) } } };
walk(path.join(ROOT, 'functions'), '');
T('functions/ 下每个放了函数的目录（含嵌套）都在 _routes.json 里，自己或某个上级目录的 /…/*（新加函数忘了登记会 404）', fnDirs.length >= 3 && fnDirs.every(rel => { const parts = rel.split('/').filter(Boolean); return parts.some((_, k) => inc.includes('/' + parts.slice(0, k + 1).join('/') + '/*')) }), fnDirs.filter(rel => { const parts = rel.split('/').filter(Boolean); return !parts.some((_, k) => inc.includes('/' + parts.slice(0, k + 1).join('/') + '/*')) }));
T('嵌套检查有效：把 /admin/api/* 拿掉就会报', !(() => { const rel = '/admin/api', parts = rel.split('/').filter(Boolean), inc2 = inc.filter(x => x !== '/admin/api/*'); return parts.some((_, k) => inc2.includes('/' + parts.slice(0, k + 1).join('/') + '/*')) })());
// #299：选排版壳一执行就把本机缓存的交接码同步写进安装配置（iOS 在页面加载时就读），和手机端页面头部是同一段
{ const { HO_EARLY, chooserHTML } = await import('../../server/site_route.mjs'), pwaHead = fs.readFileSync(path.join(ROOT, 'src/pwa/page/0010-开头.html'), 'utf8');
  T('壳和手机端页面头部用的是同一段（两处一致）', chooserHTML().includes('<script data-ho>' + HO_EARLY + '</script>') && pwaHead.includes('<script data-ho>' + HO_EARLY + '</script>') && ![pwaHead, chooserHTML()].some(x => /<link rel="manifest"/.test(x.replace(/<script data-ho>[\s\S]*?<\/script>/, ''))));
  const run = (store, now = 1_800_000_000_000) => { let out = null;
    vm.runInNewContext(HO_EARLY, { localStorage: { getItem: k => store[k] ?? null }, document: { write: h => { out = h } }, JSON, Date: { now: () => now } }); return (out.match(/^<link rel="manifest" href="([^"]*)">$/) || [])[1] };
  const code = 'C'.repeat(43), ho = exp => JSON.stringify({ code, exp, uid: 'u' }), T0 = 1_800_000_000_000;
  T('有登录 + 码没过期：同步换成带码的安装配置', run({ nbq_sb: '{}', nbq_ho: ho(T0 + 5 * 3600e3) }) === '/api/manifest?h=' + code);
  T('没登录 / 码快过期 / 码格式不对 / 没有码 / 内容坏了：都不换，也不报错', [{ nbq_ho: ho(T0 + 5 * 3600e3) }, { nbq_sb: '{}', nbq_ho: ho(T0 + 60e3) }, { nbq_sb: '{}', nbq_ho: JSON.stringify({ code: 'x&y=1', exp: T0 + 9e7 }) }, { nbq_sb: '{}' }, { nbq_sb: '{}', nbq_ho: '{oops' }].every(st => run(st) === '/manifest.webmanifest'));
  let w = null; vm.runInNewContext(HO_EARLY, { document: { write: h => { w = h } } }); T('没有 localStorage 的环境：不抛错，写默认那份', w === '<link rel="manifest" href="/manifest.webmanifest">') }
console.log(`site_route: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
