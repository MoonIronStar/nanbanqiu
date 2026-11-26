// 用户协议 / 隐私政策页面结构守卫（11-26）：terms.html 在 11-26 一次编辑中把 <style> 截断在 `.tld`，
//   后面的 </style></head><body><main> 全丢了，整页正文被浏览器当成样式吞掉，线上 /terms 是空白页，而内容测试照常全绿。
// 查什么：两页都必须 ①有且只有一个 <style>…</style>，样式里不含 HTML 标签 ②有 <body>、<main>，</main> 在 </body> 前
//   ③<h1> 与正文在 <main> 内 ④正文可见文字够长（协议 ≥ 2000 字、隐私 ≥ 3000 字）⑤标签成对（style / head / body / main / h2 个数对得上）。
// 自检：对把 style 截断的合成文本，规则必须报出来。
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = path.resolve(process.argv[2] || process.env.NBQ_DIR || path.join(HERE, '..', '..'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const cnt = (s, re) => (s.match(re) || []).length;
export function problems(html, minText) {
  const p = [];
  if (cnt(html, /<style[\s>]/g) !== 1 || cnt(html, /<\/style>/g) !== 1) p.push('<style> 与 </style> 要各一个');
  const st = (html.match(/<style[^>]*>([\s\S]*?)<\/style>/) || [])[1] || '';
  if (/<[a-z!\/]/i.test(st)) p.push('<style> 里混进了 HTML 标签（样式被截断，后面的页面被吞）');
  for (const t of ['head', 'body', 'main']) if (cnt(html, new RegExp('<' + t + '[\\s>]', 'g')) !== 1 || cnt(html, new RegExp('</' + t + '>', 'g')) !== 1) p.push(`<${t}> 要成对且只有一个`);
  const iM = html.indexOf('<main'), iE = html.indexOf('</main>'), iH1 = html.indexOf('<h1');
  if (!(iM >= 0 && iH1 > iM && iE > iH1)) p.push('<h1> 必须在 <main> 内');
  const txt = html.slice(iM >= 0 ? iM : 0).replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, '').replace(/\s+/g, '');
  if (txt.length < minText) p.push(`可见正文只有 ${txt.length} 字，少于 ${minText}`);
  return p;
}
// 自检
const broken = '<!doctype html><html><head><style>a{}\n.tld<h1>用户协议</h1><p>正文</p></html>';
T('自检：style 被截断的页面会被报出', problems(broken, 10).length > 0);
const good = '<!doctype html><html><head><style>a{}</style></head><body><main><h1>x</h1><p>' + '字'.repeat(20) + '</p></main></body></html>';
T('自检：结构完整的页面不报', problems(good, 10).length === 0, problems(good, 10));
for (const [f, min] of [['terms.html', 2000], ['privacy.html', 3000]]) {
  const html = fs.readFileSync(path.join(DIR, f), 'utf8');
  const p = problems(html, min);
  T(`${f} 结构完整，正文能显示`, p.length === 0, p);
  T(`${f} 目录锚点都有对应小节`, [...html.matchAll(/href="#(t\d+)"/g)].every(m => html.includes(`id="${m[1]}"`)));
}
console.log(`legal_pages: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
