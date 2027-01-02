#!/usr/bin/env node
/**
 * 生成预览网站 site/（10-27，Cloudflare Pages 每次推送自动部署：构建命令 `node tools/site.mjs`，输出目录 `site`）。
 *
 *   node tools/site.mjs            生成 site/（先清空 site/ 里上次生成的文件——只删 site/ 之内、本脚本建的）
 *
 * 只放可以公开的文件（白名单 FILES）；进度记录、数据库、测试、服务端代码一律不进。
 * 入口页 index.html：手机端 / 网页端 / 后台 / 宣传物料四个链接 + 这次部署对应的提交。只在预览站根 nanbanqiu-preview.pages.dev 出现；
 *   正式站和分支预览打开 / 按屏幕宽度进应用（_routes.json + functions/_middleware.js → server/site_route.mjs，11-03）。
 * 宣传物料页 materials.html（10-29）：由 marketing/posters.json + marketing/img、thumb 里的 webp 生成；
 *   海报源文件和出图流程见 .claude/skills/nanbanqiu-poster/SKILL.md，新增海报不用改本文件。
 * _headers：不让搜索引擎收录；页面不缓存（每次打开都是最新部署）。
 * static/site 测试核对：只有白名单里的文件、页面引用的本地文件都在。
 */
import fs from 'node:fs';
import path from 'node:path';
import { execSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { load as competeLoad, validate as competeCheck, publish as competePublish } from '../server/compete/data.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// 发布路径 ← 仓库里的文件
export const FILES = {
  'pwa.html': '南伴球_PWA.html',
  'web.html': '南伴球_Web.html',
  'admin.html': '南伴球_后台.html',
  'privacy.html': 'privacy.html',
  'terms.html': 'terms.html',
  // Service Worker（推送订阅要用；根路径 /sw.js，范围整个网站）
  'sw.js': 'sw.js',
  // 主屏幕图标（页面里写的是 /icons/…；没有这些文件时 iOS 会拿页面标题的第一个字「南」生成图标）
  // 浏览器标签 / 搜索结果的网站图标：Google 只认首页（/melbourne/ 的壳）声明的 favicon，根路径 /favicon.ico 也要有文件
  'favicon.ico': 'icons/favicon.ico',
  'icons/icon-180.png': 'icons/icon-180.png',
  'icons/icon-192.png': 'icons/icon-192.png',
  'icons/icon-512.png': 'icons/icon-512.png',
  'icons/icon-maskable-512.png': 'icons/icon-maskable-512.png',
  // 推送通知的状态栏徽章（sw.js 的 badge；Android 只认透明度，所以是透明底的白色剪影；11-17 补，之前一直 404）
  'icons/badge-72.png': 'icons/badge-72.png',
  // 链接卡片缩略图（og:image；300×300、7KB：微信对缩略图有体积限制）
  'icons/og-share.jpg': 'icons/og-share.jpg',
};
// 第三方库（L5，11-11）：leaflet / qrcodejs / html2canvas 放在仓库 vendor/，随站点发布（不再从 cdnjs 加载，CSP 也不再放行它）
const vend = d => fs.readdirSync(path.join(ROOT, 'vendor', d), { withFileTypes: true }).forEach(e => e.isDirectory() ? vend(path.join(d, e.name)) : (FILES[`vendor/${path.join(d, e.name)}`] = `vendor/${path.join(d, e.name)}`));
vend('');
// 宣传物料：清单来自 marketing/posters.json（build.py 登记），图在 marketing/img、thumb（webp，已入库）
export const posterName = p => `${String(p.id).padStart(2, '0')}-${p.slug}`;
export function posters() { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'marketing', 'posters.json'), 'utf8')) } catch { return [] } }
for (const p of posters()) {
  FILES[`materials/img/${posterName(p)}.webp`] = `marketing/img/${posterName(p)}.webp`;
  FILES[`materials/thumb/${posterName(p)}.webp`] = `marketing/thumb/${posterName(p)}.webp`;
}
// 空状态图标（marketing/icons/*.svg，表格在该目录 README.md）：和海报同页浏览，编号从 1001 起
export function iconItems() {
  try {
    const rd = path.join(ROOT, 'marketing', 'icons', 'README.md');
    return fs.readFileSync(rd, 'utf8').split('\n').map(l => l.split('|').map(x => x.trim())).filter(c => /^mao-[\w-]+$/.test(c[1] || '') && fs.existsSync(path.join(ROOT, 'marketing', 'icons', c[1] + '.svg')))
      .map((c, i) => ({ id: 1001 + i, f: c[1], icon: true, title: c[3].replace(/。$/, ''), lines: [c[3], c[4]], style: ['空状态图标'], tone: '小毛', demo: false, concept: c[2], use: '现有位置：' + c[5] }));
  } catch { return [] }
}
for (const p of iconItems()) FILES[`materials/icons/${p.f}.svg`] = `marketing/icons/${p.f}.svg`;
// 专题设计（marketing/topics/<专题名>/topic.json + 同目录图片）：成套的设计图单独成一个 tab，编号从 2001 起
// topic.json：{ "title": "专题名", "desc": "一句话", "items": [{ "f": "文件名.webp", "title": "", "concept": "", "use": "" }] }
export function topicItems() {
  const out = [], root = path.join(ROOT, 'marketing', 'topics');
  try {
    for (const d of fs.readdirSync(root, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => e.name).sort()) {
      let t; try { t = JSON.parse(fs.readFileSync(path.join(root, d, 'topic.json'), 'utf8')) } catch { continue }
      for (const it of t.items || []) {
        if (!fs.existsSync(path.join(root, d, it.f))) continue;
        out.push({ id: 2001 + out.length, topic: t.title || d, tdesc: t.desc || '', src: `materials/topics/${d}/${it.f}`, from: `marketing/topics/${d}/${it.f}`, ...(fs.existsSync(path.join(root, d, 'thumb', it.f)) ? { th: `materials/topics/${d}/thumb/${it.f}`, thFrom: `marketing/topics/${d}/thumb/${it.f}` } : {}), title: it.title || it.f, lines: [it.lines || ''], style: [t.title || d], tone: '专题', demo: !!it.demo, concept: it.concept || '', use: it.use || '', size: it.size });
      }
    }
  } catch {}
  return out;
}
for (const p of topicItems()) { FILES[p.src] = p.from; if (p.th) FILES[p.th] = p.thFrom }
// 资产库（marketing/assets/*.py 里 @layer 登记的函数）：名字 / 参数 / 说明 / 被几张海报用过；「待做方向」取品味手册 §八
const ASSET_KIND = { scenes: '场景', characters: '角色', props: '道具', text: '文字层' };
export function assetItems() {
  try {
    const dir = path.join(ROOT, 'marketing', 'assets'), pdir = path.join(ROOT, 'marketing', 'posters');
    const src = fs.readdirSync(pdir).filter(f => /^p\d+_.*\.py$/.test(f)).map(f => fs.readFileSync(path.join(pdir, f), 'utf8')).join('\n');
    const out = [];
    for (const [f, kind] of Object.entries(ASSET_KIND)) {
      const t = fs.readFileSync(path.join(dir, f + '.py'), 'utf8');
      for (const m of t.matchAll(/@layer\s*\ndef (\w+)\((.*)\):\s*\n(?:\s*"""([^]*?)""")?/g))
        out.push({ name: m[1], kind, args: m[2].replace(/\s+/g, ' ').trim(), doc: (m[3] || '').trim(), uses: (src.match(new RegExp(`a=['"]${m[1]}['"]`, 'g')) || []).length });
    }
    return out;
  } catch { return [] }
}
export function ideaLines() {
  try {
    const t = fs.readFileSync(path.join(ROOT, '.claude', 'skills', 'nanbanqiu-poster', '品味手册.md'), 'utf8');
    const sec = t.split(/^## 八/m)[1].split(/^## 九/m)[0].split('\n').slice(1);
    return sec.map(l => l.trim()).filter(l => l && !/^\d+ /.test(l));   // 去掉「85 输的请…」这类单张记录，只留方向清单
  } catch { return [] }
}
export function posterStatus() { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'marketing', 'status.json'), 'utf8')) } catch { return {} } }
// 元素库：marketing/elements/README.md 的表（el.py 同读）；预览图：svg / webp 元素用本身；其余用 elements/<编号>.webp，或整组样张 elements/<字母>-*.webp
export function elementItems() {
  try {
    const dir = path.join(ROOT, 'marketing', 'elements'), sheets = fs.readdirSync(dir).filter(f => f.endsWith('.webp'));
    return [...fs.readFileSync(path.join(dir, 'README.md'), 'utf8').matchAll(/^\| \*\*([A-Z]-\d\d(?:-v\d+)?)\*\* \| (.+?) \| `(.+?)` \| (.+?) \| .+? \|$/gm)].map(([, id, name, ref, rule]) => {
      const sheet = sheets.includes(`${id}.webp`) ? `${id}.webp` : sheets.find(f => f.startsWith(id[0] + '-') && !/^[A-Z]-\d\d/.test(f));
      const from = /\.(svg|webp)$/.test(ref) ? `marketing/${ref}` : sheet && `marketing/elements/${sheet}`;
      return { id, name, ref, rule: rule.replace(/`/g, ''), from, img: from ? `materials/elements/${id}${path.extname(from)}` : '' };
    });
  } catch { return [] }
}
for (const e of elementItems()) if (e.img) FILES[e.img] = e.from;
// 代码里最新的数据库迁移（文件名去掉 .sql）；线上库执行到的版本要等于它（/api/version 的 schema.latest）
export function migrations() { try { return fs.readdirSync(path.join(ROOT, 'server', 'migrations')).filter(f => f.endsWith('.sql') && !f.startsWith('_')).sort().map(f => f.replace(/\.sql$/, '')) } catch { return [] } }
export const latestMigration = () => migrations().pop() || null;
export function competeJson() { const d = competeLoad(path.join(ROOT, 'data', 'compete')), e = competeCheck(d); if (e.length) throw new Error('比赛数据有错：\n' + e.join('\n')); return JSON.stringify(competePublish(d)) }
export const GENERATED = ['index.html', 'materials.html', '_headers', 'manifest.webmanifest', 'version.json', '_routes.json', 'build.json', 'compete.json'];
// Pages Functions 只在这些路径上运行（其余静态文件直接给，不算函数调用次数）：
//   /（跳城市网址）· /melbourne/ 等（按宽度载入手机版 / 网页版）· 旧 /pwa.html /web.html（导航请求跳城市网址）· server/site_route.mjs · 正式站 /materials 回首页 · /api · 分享短链接 /g、/p
export const ROUTES = { version: 1, include: ['/', '/melbourne', '/melbourne/', '/sydney', '/sydney/', '/pwa', '/pwa.html', '/web', '/web.html', '/materials', '/materials.html', '/api/*', '/admin/api/*', '/g/*', '/p/*', '/w/*', '/c/*', '/a/*', '/b/*', '/melbourne/walls', '/melbourne/walls/', '/melbourne/courts', '/melbourne/courts/', '/robots.txt', '/sitemap.xml'], exclude: [] };

// 预览站的 manifest：仓库里的 manifest 是给正式站用的（根网址 / 就是应用）；预览站的根是入口页，
// 应用在 /pwa.html，所以「添加到主屏幕」后要从 /pwa.html 打开（不然会打开入口页）
export function previewManifest(src) {
  const m = JSON.parse(src);
  m.id = '/pwa.html'; m.start_url = '/pwa.html?source=pwa';
  m.shortcuts = (m.shortcuts || []).map(x => ({ ...x, url: x.url.replace(/^\/melbourne\/\?/, '/pwa.html?') }));
  return JSON.stringify(m, null, 2) + '\n';
}

function commit() {
  const env = process.env.CF_PAGES_COMMIT_SHA || process.env.GITHUB_SHA;
  if (env) return env.slice(0, 7);
  try { return execSync('git rev-parse --short HEAD', { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() } catch { return '' }
}

// 构建号（#63 第 3 件，ADR 0013）：提交时间（秒）+ 短提交号，如 1763017920-a9356c8；按前面的数字比大小（最低前端版本用）。
//   写进手机版 / 网页版页面的 <meta name="nbq-build">，并生成 /build.json；页面回到前台时比较两者，不一样 = 有新版本。
//   拿不到提交时间（不在 git 里）就不生成构建号：页面不检查、不带 X-NBQ-Build。
export function buildId() {
  const sha = commit(); if (!sha) return '';
  for (const ref of [process.env.CF_PAGES_COMMIT_SHA || process.env.GITHUB_SHA, 'HEAD'].filter(Boolean)) {
    try { const t = execFileSync('git', ['log', '-1', '--format=%ct', ref], { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); if (/^\d+$/.test(t)) return `${t}-${sha}` } catch { /* 下一个 */ }
  }
  return '';
}
export const BUILD_PAGES = ['pwa.html', 'web.html'];
export const stampBuild = (html, id) => id ? html.replace(/<head>/i, `<head><meta name="nbq-build" content="${id}">`) : html;

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function indexHTML(sha, when) {
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>南伴球 预览</title>
<script>/* 正式站打错网址：Pages 回落到本页，直接回首页（参数和 # 带上；/ 本身不跳，防死循环）。
分享短链接 /g/码、/p/编号：预览站没有后端，落到入口页后按屏幕宽度转到手机端 / 网页端，用 #/g/码 的写法交给页面 */
(function(){var l=location;if(/^(www[.])?nanbanqiu[.]app$/.test(l.hostname)&&l.pathname!=='/'){l.replace('/'+l.search+l.hash);return}
var m=location.pathname.match(/^[/]([gp])[/]([A-Za-z0-9]+)/);if(m)location.replace((innerWidth<=820?'/pwa.html':'/web.html')+location.search+'#/'+m[1]+'/'+m[2])})()</script>
<style>
:root{--bg:#F2F4F2;--ink:#1B2620;--mut:#5F6D66;--g:#176B4D;--line:#E5E8E5}
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--bg);color:var(--ink);font:15px/1.5 -apple-system,BlinkMacSystemFont,"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif}
main{width:100%;max-width:420px;padding:32px 16px}
h1{margin:0 0 4px;font-size:22px;color:var(--g)}p{margin:0 0 22px;color:var(--mut);font-size:13px}
a{display:flex;justify-content:space-between;align-items:center;padding:16px 18px;margin-bottom:10px;background:#fff;border:1px solid var(--line);border-radius:14px;color:inherit;text-decoration:none;font-weight:600}
a small{color:var(--mut);font-weight:400}a:hover{border-color:var(--g)}
</style></head><body><main>
<h1>南伴球 预览</h1><p>演示数据 · 每次推送自动更新${sha ? ` · 提交 ${esc(sha)}` : ''}${when ? ` · ${esc(when)}` : ''}</p>
<a href="pwa.html">手机端<small>PWA</small></a>
<a href="web.html">电脑网页端<small>Web</small></a>
<a href="admin.html">管理后台<small>Admin</small></a>
<a href="materials.html">宣传物料<small>Marketing</small></a>
<a href="https://claude.ai/artifact/PqaPYrbPm4WwK77ziWdseu" target="_blank" rel="noopener">物料总览<small>总入口 · 需登录</small></a>
</main></body></html>
`;
}
export function materialsHTML(list, sha, when, icons = iconItems(), status = posterStatus(), assets = assetItems(), ideas = ideaLines(), topics = topicItems(), elements = elementItems()) {
  const data = [...list.map(p => ({ id: p.id, f: posterName(p), st: status[p.id] || '', size: p.size, title: p.title, lines: p.lines, style: p.style, tone: p.tone, demo: !!p.demo, concept: p.concept, use: p.use })), ...icons.map(p => ({ ...p, size: '1:1' })), ...topics.map(({ from, thFrom, ...p }) => p)];
  const json = JSON.stringify(data).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>南伴球 宣传物料</title>
<style>
:root{--bg:#F2F4F2;--ink:#1B2620;--mut:#5F6D66;--g:#176B4D;--lime:#C6EA3D;--line:#E5E8E5}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 -apple-system,BlinkMacSystemFont,"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif}
header,main{max-width:1100px;margin:0 auto;padding:0 16px}header{padding-top:20px}
.back{display:inline-block;color:var(--mut);font-size:13px;text-decoration:none;margin-bottom:10px}
h1{margin:0 0 4px;font-size:22px;color:var(--g)}.note{margin:0 0 14px;color:var(--mut);font-size:13px}
.chips{display:flex;gap:8px;overflow-x:auto;padding:2px 0 14px;scrollbar-width:none}.chips::-webkit-scrollbar{display:none}
.chips button{flex:none;border:1px solid var(--line);background:#fff;color:var(--ink);border-radius:999px;padding:6px 14px;font:inherit;font-size:13px;cursor:pointer}
.chips button[aria-pressed=true]{background:var(--g);border-color:var(--g);color:#fff}
.grid{display:grid;grid-template-columns:repeat(2,1fr);gap:12px;padding-bottom:40px}
@media(min-width:720px){.grid{grid-template-columns:repeat(4,1fr);gap:16px}}
.card{display:block;width:100%;padding:0;border:0;background:none;text-align:left;font:inherit;color:inherit;cursor:pointer}
.card .im{position:relative;aspect-ratio:4/5;border-radius:14px;overflow:hidden;background:#dfe5e0;box-shadow:0 1px 3px rgba(16,24,40,.12)}
.card img{width:100%;height:100%;object-fit:cover;display:block}
.alist{display:grid;gap:10px;padding-bottom:40px}.ai{background:#fff;border:1px solid var(--line);border-radius:12px;padding:12px 14px}.ai b{font-size:14px}.ai .k,.ai .u{margin-left:8px;font-size:11px;color:var(--mut);background:var(--bg);border-radius:999px;padding:1px 8px}.ai .u{color:var(--g)}.ai p{margin:6px 0 0;font-size:13px}.ai code{display:block;margin-top:6px;font-size:11px;color:var(--mut);word-break:break-all}[hidden]{display:none!important}
.card .bd.st{right:auto;left:8px;background:rgba(11,59,42,.88);color:#C6EA3D}.card .im.ic{background:#fff}.card .bd{position:absolute;right:8px;top:8px;background:rgba(255,255,255,.92);color:#8A5A00;font-size:11px;border-radius:999px;padding:1px 8px}
#elements img{display:block;width:100%;max-height:220px;object-fit:contain;background:#0B3B2A;border-radius:10px;padding:14px;margin-top:8px}#elements button{margin-top:8px;border:1px solid var(--g);background:#fff;color:var(--g);border-radius:999px;padding:6px 14px;font:inherit;font-size:13px;cursor:pointer}
.card b{display:block;margin-top:8px;font-size:14px}.card small{color:var(--mut);font-size:12px}
#lb{position:fixed;inset:0;z-index:10;background:rgba(8,18,14,.96);color:#fff;display:none;flex-direction:column}
#lb.on{display:flex}#lb .stage{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;padding:12px 12px 4px}
#lb .stage img{max-width:100%;max-height:100%;object-fit:contain;border-radius:10px}
#lb .info{padding:6px 18px 10px;max-width:640px;width:100%;margin:0 auto;max-height:34vh;overflow:auto}
#lb h2{margin:0 0 2px;font-size:17px}#lb p{margin:2px 0;font-size:13px;color:#cfd8d3}#lb .dm{color:#F2B134}
#lb .bar{display:flex;gap:10px;padding:8px 16px calc(12px + env(safe-area-inset-bottom));max-width:640px;width:100%;margin:0 auto}
#lb .bar button,#lb .bar a{flex:1;text-align:center;border:1px solid rgba(255,255,255,.25);background:rgba(255,255,255,.08);color:#fff;border-radius:12px;padding:10px 0;font:inherit;font-size:14px;text-decoration:none;cursor:pointer}
#lb .bar a{background:var(--lime);border-color:var(--lime);color:#0B3B2A;font-weight:600;flex:1.4}
</style></head><body>
<header><a class="back" href="index.html">← 预览首页</a><h1>宣传物料与素材索引</h1>
<p class="note">${list.length} 张海报 + ${icons.length} 个空状态图标${topics.length ? ` + ${topics.length} 张专题设计` : ''} · 按标签筛选 · 点开看大图，长按或「保存大图」存到手机 · 带「示意」的海报里，时间、人数、位置只是排版示例${sha ? ` · 提交 ${esc(sha)}` : ''}${when ? ` · ${esc(when)}` : ''}</p>
<div class="chips tabs" id="tabs"><button type="button" aria-pressed="true" data-t="g">素材</button><button type="button" aria-pressed="false" data-t="t">专题 ${topics.length}</button><button type="button" aria-pressed="false" data-t="a">资产库 ${assets.length}</button><button type="button" aria-pressed="false" data-t="e">元素库 ${elements.length}</button><button type="button" aria-pressed="false" data-t="i">待做方向</button></div>
<input id="q" type="search" placeholder="搜文字、标题、风格、专题" aria-label="搜索海报" style="width:100%;max-width:420px;font:inherit;font-size:16px;padding:8px 12px;border:1px solid var(--line);border-radius:10px;margin:0 0 10px">
<div class="chips" id="chips"></div></header>
<main><div class="grid" id="grid"></div>
<section id="assets" hidden><p class="note">做新海报时直接引用这些图层（配置里写 a='名字'）；定稿即冻结，要改另起 _v2。「用过」= 被几张现有海报引用。</p><div class="alist">${assets.map(a => `<div class="ai"><b>${esc(a.name)}</b><span class="k">${esc(a.kind)}</span><span class="u">${a.uses ? '用过 ' + a.uses + ' 张' : '未被海报用过'}</span><p>${esc(a.doc || '（无说明）')}</p><code>${esc(a.args)}</code></div>`).join('')}</div></section>
<section id="elements" hidden><p class="note">点图看大图；点「复制指令」，把那句话发给 AI，补上海报编号和要改什么即可。</p><div class="alist">${elements.map(e => `<div class="ai"><b>${esc(e.id)} ${esc(e.name)}</b>${e.img ? `<a href="${esc(e.img)}" target="_blank"><img src="${esc(e.img)}" alt="${esc(e.name)}" loading="lazy"></a>` : ''}<p>${esc(e.rule)}</p><code>${esc(e.ref)}</code><button type="button" data-say="${esc(`海报：<编号> ｜ 元素：${e.id} ${e.name}（位置、大小）｜ 改什么：… ｜ 出什么：小红书高清`)}">复制指令</button></div>`).join('')}</div></section>
<section id="ideas" hidden><p class="note">还没做、可以挑着做的方向（来自 品味手册 §八）。</p><div class="alist">${ideas.map(l => `<div class="ai"><p>${esc(l.replace(/^- /, '')).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')}</p></div>`).join('')}</div></section></main>
<div id="lb" role="dialog" aria-modal="true" aria-label="海报大图"><div class="stage"><img id="lbimg" alt=""></div>
<div class="info"><h2 id="lbt"></h2><p id="lbl"></p><p id="lbc"></p><p id="lbu"></p><p class="dm" id="lbd"></p></div>
<div class="bar"><button id="prev" type="button">上一张</button><a id="dl" download>保存大图</a><button id="next" type="button">下一张</button><button id="close" type="button">关闭</button></div></div>
<script>
const D=${json};
const $=id=>document.getElementById(id);
const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!==undefined)e.textContent=x;return e};
let flt='全部',cur=-1;
let mode='g';
const P=D.filter(p=>!p.topic),T=D.filter(p=>p.topic),topics=[...new Set(T.map(p=>p.topic))];
function chipsFor(list){$('chips').textContent='';list.forEach(t=>{const b=el('button','',t);b.type='button';b.setAttribute('aria-pressed',t===flt);b.onclick=()=>{flt=t;[...$('chips').children].forEach(c=>c.setAttribute('aria-pressed',c.textContent===t));draw()};$('chips').append(b)})}
chipsFor(['全部',...[...new Set(P.flatMap(p=>[p.tone,...p.style]))]]);
const words=()=>$('q').value.toLowerCase().split(/\\s+/).filter(Boolean);
const hay=p=>[p.id,p.title,p.lines,p.style,p.tone,p.concept,p.use,p.topic,p.st].join(' ').toLowerCase();
const vis=()=>words().length?D.filter(p=>words().every(w=>hay(p).includes(w))):mode==='t'?T.filter(p=>p.topic===flt):P.filter(p=>flt==='全部'||p.tone===flt||p.style.includes(flt));
const src=(p,k)=>p.icon?'materials/icons/'+p.f+'.svg':(k==='thumb'&&p.th)||p.src||'materials/'+k+'/'+p.f+'.webp';
function draw(){const g=$('grid');g.textContent='';vis().forEach(p=>{const c=el('button','card');c.type='button';const im=el('div','im'),i=new Image();if(p.size){const z=p.size.split(':');im.style.aspectRatio=z[0]+'/'+z[1]}if(p.icon){im.classList.add('ic');i.style.objectFit='contain'}i.src=src(p,'thumb');i.alt=p.title;i.loading='lazy';im.append(i);if(p.demo)im.append(el('span','bd','示意'));if(p.st)im.append(el('span','bd st',p.st));c.append(im,el('b','',p.title),el('small','',p.tone+' · '+p.style.join(' / ')));c.onclick=()=>open(p.id);g.append(c)})}
function open(id){const v=vis();cur=v.findIndex(p=>p.id===id);if(cur<0)return;show();$('lb').classList.add('on');document.body.style.overflow='hidden'}
function show(){const p=vis()[cur];$('lbimg').src=src(p,'img');$('lbimg').alt=p.title;$('lbt').textContent=String(p.id).padStart(2,'0')+' · '+p.title;$('lbl').textContent='文案：'+p.lines.join('');$('lbc').textContent='创意：'+p.concept;$('lbu').textContent='用途：'+p.use;$('lbd').textContent=p.demo?'示意内容：图里的时间、人数、位置只是排版示例，不是真实数据':'';$('dl').href=src(p,'img');$('dl').setAttribute('download','南伴球-'+p.title+(p.icon?'.svg':/\\.(\\w+)$/.test(src(p,'img'))?src(p,'img').match(/\\.\\w+$/)[0]:'.webp'));history.replaceState(null,'','#'+String(p.id).padStart(2,'0'))}
function step(d){const n=vis().length;cur=(cur+d+n)%n;show()}
function shut(){$('lb').classList.remove('on');document.body.style.overflow='';history.replaceState(null,'',location.pathname+location.search)}
$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);$('close').onclick=shut;
addEventListener('keydown',e=>{if(!$('lb').classList.contains('on'))return;if(e.key==='Escape')shut();if(e.key==='ArrowLeft')step(-1);if(e.key==='ArrowRight')step(1)});
let x0=null;$('lb').addEventListener('touchstart',e=>{x0=e.touches[0].clientX},{passive:true});$('lb').addEventListener('touchend',e=>{if(x0===null)return;const dx=e.changedTouches[0].clientX-x0;x0=null;if(Math.abs(dx)>60)step(dx<0?1:-1)});
function fromHash(){const h=location.hash.match(/^#(\\d+)$/);if(!h)return;const q=D.find(p=>p.id===+h[1]);if(q&&q.topic){if(mode!=='t')$('tabs').querySelector('[data-t=t]').click();flt=q.topic;chipsFor(topics);draw()}open(+h[1])}
$('tabs').onclick=e=>{const t=e.target.dataset&&e.target.dataset.t;if(!t)return;[...$('tabs').children].forEach(b=>b.setAttribute('aria-pressed',b.dataset.t===t));if(t==='g'||t==='t'){mode=t;flt=t==='t'?topics[0]||'':'全部';chipsFor(t==='t'?topics:['全部',...[...new Set(P.flatMap(p=>[p.tone,...p.style]))]]);draw()}$('chips').hidden=$('grid').hidden=t!=='g'&&t!=='t';$('assets').hidden=t!=='a';$('elements').hidden=t!=='e';$('ideas').hidden=t!=='i'};
$('elements').onclick=e=>{const b=e.target.closest('button[data-say]');if(!b)return;const s=b.dataset.say;(navigator.clipboard?navigator.clipboard.writeText(s):Promise.reject()).then(()=>{b.textContent='已复制'},()=>{b.textContent=s});setTimeout(()=>{if(b.textContent==='已复制')b.textContent='复制指令'},1500)};
$('q').oninput=()=>{if(!$('assets').hidden||!$('elements').hidden||!$('ideas').hidden)$('tabs').firstElementChild.click();draw()};
draw();fromHash();addEventListener('hashchange',fromHash);
</script></body></html>
`;
}
// 收录（11-27）：*.pages.dev（预览 / 测试 / 分支预览）全站 noindex；正式域名只让城市页（server/site_route.mjs 出）、隐私、条款可收录，
//   其余入口 / 开发用文件各自 noindex。robots.txt、sitemap.xml 也由 site_route.mjs 按域名出，不是静态文件。
const NOINDEX = '  X-Robots-Tag: noindex, nofollow\n';
export const HEADERS = `/*
  Cache-Control: no-cache

https://*.pages.dev/*
${NOINDEX}
${['/pwa.html', '/web.html', '/admin.html', '/materials.html', '/materials/*', '/vendor/*', '/version.json', '/build.json'].map(x => x + '\n' + NOINDEX).join('\n')}
/sw.js
  Cache-Control: no-cache
  Service-Worker-Allowed: /

/vendor/*
  Cache-Control: public, max-age=86400
`;

export function build(out = path.join(ROOT, 'site')) {
  // ADR 0011：页面 HTML 不入库，部署构建（构建命令就是 node tools/site.mjs）先从 src/ 现拼；拼不出来就停，不发布旧的
  execFileSync(process.execPath, [path.join(ROOT, 'tools', 'build.mjs')], { stdio: 'inherit' });
  // 只清本脚本建的文件，且只在 site/ 之内
  if (fs.existsSync(out)) {
    if (fs.lstatSync(out).isSymbolicLink()) throw new Error('site/ 是链接，停止');
    for (const f of [...Object.keys(FILES), ...GENERATED]) { const p = path.join(out, f); if (fs.existsSync(p)) fs.unlinkSync(p) }
  } else fs.mkdirSync(out);
  for (const [to, from] of Object.entries(FILES)) { fs.mkdirSync(path.dirname(path.join(out, to)), { recursive: true }); fs.copyFileSync(path.join(ROOT, from), path.join(out, to)) }
  const bid = buildId();
  for (const f of BUILD_PAGES) fs.writeFileSync(path.join(out, f), stampBuild(fs.readFileSync(path.join(out, f), 'utf8'), bid));
  fs.writeFileSync(path.join(out, 'build.json'), JSON.stringify({ build: bid }) + '\n');
  fs.writeFileSync(path.join(out, 'manifest.webmanifest'), previewManifest(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8')));
  const when = new Date().toLocaleString('zh-CN', { timeZone: 'Australia/Melbourne', hour12: false }).slice(0, -3);
  fs.writeFileSync(path.join(out, 'index.html'), indexHTML(commit(), when + ' 墨尔本'));   // 只有预览站根用得到；正式站 / 由中间件给选排版页
  fs.writeFileSync(path.join(out, '_routes.json'), JSON.stringify(ROUTES, null, 2) + '\n');
  fs.writeFileSync(path.join(out, 'materials.html'), materialsHTML(posters(), commit(), when + ' 墨尔本'));
  fs.writeFileSync(path.join(out, '_headers'), HEADERS);
  fs.writeFileSync(path.join(out, 'compete.json'), competeJson());   // 比赛页数据（ADR 0041）：只含可发布的值，校验不过就不让发布
  // 这次部署对应哪次提交（线上核对用：https://…/version.json 的 sha 要等于仓库 HEAD）
  fs.writeFileSync(path.join(out, 'version.json'), JSON.stringify({ sha: commit(), schema: latestMigration(), migrations: migrations(), built: new Date().toISOString() }) + '\n');
  return out;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const out = build();
  console.log(`site/：${fs.readdirSync(out).length} 个文件`);
}
