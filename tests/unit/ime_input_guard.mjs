// 输入法「输入过程」守卫（ADR 0023，11-27）。回车另有 ime_guard。起因：球拍搜索框真机卡顿，查出全站同一类写法错误。
//   G1 不许对「非事件对象」读 .isComposing（q.isComposing 读的是 input 元素，恒 undefined = 等于没判断）。接收者只能是 e / ev / evt / event。
//   G2 不许只用 e.isComposing 过滤 input 事件而没有 compositionend / nbqText 兜底（Chromium 最后一次 input 仍带 isComposing，先于 compositionend：只过滤会丢提交那一次）。
//   G3 不许新增「input 监听里直接 innerHTML 重画」的写法：要走 nbqText + nbqPaint（0156：拼写中不重画、值没变不重画）。
//   G4 手机 / 电脑两个页面都必须引用 0156（后台 list 只许 admin/ 文件，static/build 守着，所以后台不引用；它自己的三处搜索已另有 compositionend 兜底）。
// G2、G3 的历史遗留登记在下面的 BASELINE（文件 → 条数）：只许减、不许增；改好一个就把数字改小（数字偏大也红，免得名额被占着）。
import fs from 'fs'; import path from 'path';
const DIR = process.argv[2] || process.cwd();
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x) : '')) };
const BASELINE_G2 = {};   // 后台三处（data-upq / data-gpq / data-scf）11-27 查过：都另有 compositionend 监听兜底，行为是对的，只是各写各的
const BASELINE_G3 = { 'src/pwa/script/0260-分享球员卡.js': 2, 'src/web/script/0260-分享球员卡.js': 1, 'src/shared/script/0150-约_TA_打球.js': 1,
  'src/shared/script/0180-固定球局_双打缺几人_常一起打_女生局_新手友好.js': 1, 'src/shared/script/0270-墨尔本区域.js': 1, 'src/shared/side/0070-一个_App_实例.js': 1 };   // PR-2 迁
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const g1 = [], g2 = {}, g3 = {};
for (const f of walk(path.join(DIR, 'src')).filter(f => f.endsWith('.js'))) {
  const rel = path.relative(DIR, f).split(path.sep).join('/'); if (rel.includes('0156-输入法统一层')) continue;
  const txt = fs.readFileSync(f, 'utf8'), hasEnd = /compositionend|nbqText/.test(txt);
  txt.split('\n').forEach((l, i) => {
    if (/^\s*(\/\/|\/\*|\*)/.test(l) || /ime-ok/.test(l)) return;
    for (const m of l.matchAll(/([A-Za-z_$][\w$]*)\.isComposing/g)) if (!['e', 'ev', 'evt', 'event'].includes(m[1])) g1.push(`${rel}:${i + 1} ${m[0]}`);
    if (/isComposing/.test(l) && !/Enter|keyCode|229|nbqImeEnter|\bkey\b/.test(l) && !hasEnd) g2[rel] = (g2[rel] || 0) + 1;
    if (/(addEventListener\(\s*['"]input['"]|\.oninput\s*=|\[\s*['"]input['"]\s*,\s*['"]change['"]\s*\])/.test(l) && /innerHTML/.test(l) && !/nbqText/.test(l)) g3[rel] = (g3[rel] || 0) + 1;
  });
}
T('G1 没有对非事件对象读 .isComposing', g1.length === 0, g1);
const cmp = (name, got, base, hint) => { const keys = new Set([...Object.keys(got), ...Object.keys(base)]);
  for (const k of keys) { const a = got[k] || 0, b = base[k] || 0; T(`${name} ${k}：${a} 处（登记 ${b}）`, a === b, a > b ? `新增了写法：${hint}` : '已经改好了，把 BASELINE 的数字改小 / 删掉这一行') } };
cmp('G2 只过滤 isComposing 没有兜底', g2, BASELINE_G2, '用 nbqText.bind / onDoc（0156），或同文件监听 compositionend');
cmp('G3 input 监听里直接 innerHTML 重画', g3, BASELINE_G3, '改用 nbqText.bind / onDoc + nbqPaint（0156）');
for (const l of ['pwa', 'web']) T(`G4 ${l}.list 引用了 0156`, /shared\/script\/0156-输入法统一层\.js/.test(fs.readFileSync(path.join(DIR, 'src', l + '.list'), 'utf8')));
console.log(`\nime_input_guard: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
