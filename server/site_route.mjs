// 正式首页（11-03 第一轮）：nanbanqiu.app 不再是开发用的入口页（手机端 / 网页端 / 后台 / 宣传物料四个链接 + 「演示数据」），
// 打开就进应用，按主要输入方式选排版（11-03 你定的）：触屏设备（手机、iPad）横竖都是手机版——转屏不换样式；
//   用鼠标 / 触控板的电脑看窗口宽度：宽 → 网页版，缩窄 → 手机版。不按设备型号（新 iPad 的 Safari 自称 Mac，按型号会认错）。
//   /                  → 跳到城市网址 /melbourne/
//                        例外：预览站根 nanbanqiu-preview.pages.dev 仍是入口页（后台、宣传物料从这里进）
//   正式站 /materials  → 回首页（宣传物料只在预览站）
// 第二轮（11-04）统一网址：/ → 302 /melbourne/（参数和 # 带上）；/melbourne/（和 /sydney/）= 同一个地址，页面里按上面的规则把手机版或网页版原地载入，地址栏不变；
//   旧地址 /pwa.html /web.html（含去掉 .html 的写法）被浏览器直接打开（导航请求）时跳到 /melbourne/，页面自己 fetch 它们不受影响；预览站根仍留着直达。
//   其余路径不管，交给下一层（静态文件、/api、/g、/p）。
// Pages：functions/_middleware.js 调用（只在 tools/site.mjs 写的 _routes.json 里列出的路径上运行）；Workers：worker/index.mjs 调用。
import { cardFor, rewriteHead } from './og/card.mjs';
export const PREVIEW_ROOT = 'nanbanqiu-preview.pages.dev';
export const NARROW = 900;   // 电脑窗口窄于 900 用手机版
export const TOUCH = '(hover: none) and (pointer: coarse)';   // 主要输入是手指：手机、iPad（接了键盘触控板也还是手指为主）
export const isProd = h => /^(www\.)?nanbanqiu\.app$/.test(String(h || ''));
// 收录（11-27）：只有正式域名的城市页可以被搜索引擎收录；预览 / 测试站一律 noindex。/g /p 分享页、/admin、/api 自带 noindex，不在这里。
const htmlHeaders = host => ({ 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', ...(isProd(host) ? {} : { 'x-robots-tag': 'noindex, nofollow' }) });
// 域名单一来源（11-29，微信分享标题闪回的根因：分享链接是 apex、上午新加了 apex→www 的 301，微信分享扩展不跟跳转）：
//   标准域名只有一个 = CANONICAL_HOST；所有对外发出去的链接（分享、二维码、邮件、推送、sitemap、og:url）都用它。
//   别名域名（现在只有 apex；将来新增的域名只加进 ALIAS_HOSTS）上的页面请求 301 到标准域名，保留路径和参数。
//   前台常量 NBQ_CANON（src/shared/script/0210-埋点_v2_核心.js）必须与这里一致，tests/static/domain_origin 核对。
export const CANONICAL_HOST = 'www.nanbanqiu.app';
export const CANONICAL_ORIGIN = 'https://' + CANONICAL_HOST;
export const ALIAS_HOSTS = ['nanbanqiu.app'];
export const SITE_ORIGIN = CANONICAL_ORIGIN;
// 不跳的路径：/admin（Access 只保护 apex 的 /admin*，ADMIN_HOSTS 也只登记 apex，跳走 = 绕开保护，11-29 smoke 红过）、/api（不是页面；POST 经 301 会丢请求体）
export const NO_CANONICAL_REDIRECT = /^\/(admin|api)(\/|$)/;
export function canonicalRedirect(url) {
  if (!ALIAS_HOSTS.includes(url.hostname) || NO_CANONICAL_REDIRECT.test(url.pathname)) return null;
  return CANONICAL_ORIGIN + url.pathname + url.search;
}
export const SITEMAP_PATHS = ['/melbourne/', '/privacy.html', '/terms.html'];
// 不要在 robots.txt 里禁 /g/ /p/：微信 / 链接预览抓取方遵守它，抓不到分享页就退回通用卡片标题（11-29 真机）；分享页靠响应头 noindex 不被收录。
export const robotsTxt = host => isProd(host) ? `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /admin\n\nSitemap: ${SITE_ORIGIN}/sitemap.xml\n` : 'User-agent: *\nDisallow: /\n';
export const sitemapXml = () => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${SITEMAP_PATHS.map(x => `<url><loc>${SITE_ORIGIN}${x}</loc></url>`).join('\n')}\n</urlset>\n`;

export const CITY_PATH = '/melbourne/';
const SLUGS = ['melbourne', 'sydney'];
// 选排版并原地载入：fetch 手机版 / 网页版整页，document.write 进来，地址栏不变（应用按网址第一段认城市、按 /g/码 认分享）。失败退回跳转。
// 判断规则的唯一来源；/g /p 的分享页（server/og/page.mjs）也用这个壳，只是头部换成这条链接自己的卡片信息。
// 登录交接（#299）：iOS 在页面加载时就读安装配置，link 一出现浏览器就去取了，事后改 href 来不及（真机实测，11-15）。
//   所以页面里不写静态 <link rel="manifest">，由这段同步脚本在原地 document.write 出来：本机有登录（nbq_sb）且缓存的交接码还没过期就直接写带码的那份，否则写默认那份。不发请求、不探测。
//   壳里写一次，整页载进来后页面头部再写一次（src/pwa/page/0010-开头.html 里是同一段，unit/site_route 核对两处一致；城市页把默认地址换成 /城市/manifest.webmanifest，见 server/routes.mjs）
export const HO_EARLY = `(function(){var h='/manifest.webmanifest';try{var c=JSON.parse(localStorage.getItem('nbq_ho')||'null');if(c&&/^[A-Za-z0-9_-]{40,64}$/.test(c.code)&&c.exp-Date.now()>36e5&&localStorage.getItem('nbq_sb'))h='/api/manifest?h='+c.code}catch(e){}document.write('<link rel="manifest" href="'+h+'">')})()`;
// 分享页（头部带这条链接自己的 og:title）：整页 document.write 之后应用会把标题改回通用的「南伴球 · 墨尔本网球约局」、og 标签换回通用那套，
//   会执行脚本的抓取方（iOS 分享面板 / 微信）先看到球局标题、随后被覆盖（11-16 真机）。所以载入后把壳里的标题和 og / description 写回去。
export const chooserScript = () => `var t=!!(window.matchMedia&&matchMedia('${TOUCH}').matches),a=(t||(innerWidth||screen.width)<${NARROW})?'/pwa.html':'/web.html';
fetch(a,{credentials:'same-origin'}).then(function(r){if(!r.ok)throw 0;return r.text()}).then(function(h){window.__nbqS=document.querySelector('meta[property="og:title"]')&&{t:document.title,m:[].map.call(document.querySelectorAll('meta[property^="og:"],meta[name="description"]'),function(e){return e.outerHTML})};document.open();document.write(h);document.close();if(window.__nbqS){var fx=function(){document.title=window.__nbqS.t;window.__nbqS.m.forEach(function(x){var d=document.createElement('div');d.innerHTML=x;var n=d.firstChild,k=n.getAttribute('property')?'property':'name',o=document.querySelector('meta['+k+'="'+n.getAttribute(k)+'"]');o?o.replaceWith(n):document.head.appendChild(n)})};fx();[50,500,1500].forEach(function(ms){setTimeout(fx,ms)})}}).catch(function(){location.replace(a+location.search+location.hash)})`;
export const chooserHTML = () => `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#176B4D"><title>南伴球</title><link rel="icon" href="/favicon.ico" sizes="any"><link rel="icon" type="image/png" sizes="192x192" href="/icons/icon-192.png"><link rel="apple-touch-icon" href="/icons/icon-180.png">
<script data-ho>${HO_EARLY}</script>
<script>${chooserScript()}</script>
<style>html,body{margin:0;height:100%;background:#F2F4F2}</style></head><body>
<noscript><p style="font:15px sans-serif;padding:24px">南伴球需要开启 JavaScript。<a href="/pwa.html">手机版</a> · <a href="/web.html">电脑版</a></p></noscript>
</body></html>
`;
const OLD = /^\/(pwa|web)(\.html)?$/;

// 返回 Response，或 null（不归这里管，交给下一层）
export async function siteRoute(request) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return null;
  const url = new URL(request.url), p = url.pathname, head = request.method === 'HEAD';
  const canon = canonicalRedirect(url);   // 别名域名 → 标准域名（现在 Cloudflare 控制台那条规则先生效；它删掉后由这里接手，行为一致）
  if (canon) return new Response(null, { status: 301, headers: { location: canon, 'cache-control': 'no-store' } });
  if (p === '/') {
    if (url.hostname === PREVIEW_ROOT) return null;
    return new Response(null, { status: 302, headers: { location: CITY_PATH + url.search, 'cache-control': 'no-store' } });
  }
  // 地图整页（ADR 0033）：同一个应用壳 + 地图自己的卡片；应用载入后换成 /<城市>/#/map/wall。上线前不让搜索引擎收录（上线时再进 sitemap）
  const w = p.match(/^\/(melbourne)\/(walls|courts)\/?$/);   // 第二层公共球场 /melbourne/courts 同一个做法
  if (w) return new Response(head ? null : rewriteHead(chooserHTML(), cardFor(w[2], '', {}, url.origin, p)), { status: 200, headers: { ...htmlHeaders(url.hostname), 'x-robots-tag': 'noindex, nofollow' } });
  const m = p.match(/^\/([a-z]+)\/?$/);
  if (m && SLUGS.includes(m[1])) {
    if (p === '/' + m[1]) return new Response(null, { status: 302, headers: { location: p + '/' + url.search, 'cache-control': 'no-store' } });
    return new Response(head ? null : chooserHTML(), { status: 200, headers: htmlHeaders(url.hostname) });
  }
  if (p === '/robots.txt') return new Response(head ? null : robotsTxt(url.hostname), { status: 200, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
  if (p === '/sitemap.xml' && isProd(url.hostname)) return new Response(head ? null : sitemapXml(), { status: 200, headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
  if (OLD.test(p) && url.hostname !== PREVIEW_ROOT && request.headers.get('sec-fetch-dest') === 'document')
    return new Response(null, { status: 302, headers: { location: CITY_PATH + url.search, 'cache-control': 'no-store' } });
  if (isProd(url.hostname) && /^\/materials(\.html)?\/?$/.test(p)) return new Response(null, { status: 302, headers: { location: '/', 'cache-control': 'no-store' } });
  return null;
}
