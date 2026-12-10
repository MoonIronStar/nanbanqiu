// 胶囊左右留白守卫（12-09 复盘 F）：圆角胶囊（浮层、提示条）的左右内边距不相等，文字就不在正中——「已发布」偏右就是 .undo 为右侧「撤回」按钮留了 16 / 5，真实模式没有按钮时没改。
// 规则：src 里 CSS（含场边包的 CSS 字符串）出现 border-radius ≥ 12px 且 padding 为四值、左右不等的规则，选择器必须登记在 tests/spec/pill_padding_allow.json（写原因）。
// 同时守一条输入框上限：回复框用 reply_max_len、帖子框用 post_max_len、话题搜索框用 name_max（12-09：回复框曾误读 post_max_len，放宽帖子上限后会让用户写出服务器拒收的回复）。
// 已知局限（文本扫描）：只看单条规则里的 padding 简写；padding-left / padding-right 分开写、变量、媒体查询里的覆盖看不见。
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const DIR = process.argv.slice(2).find(a => !a.startsWith('--')) || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };

export function pills(css) {
  const s = css.replace(/\\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, ' '), out = [];
  for (const m of s.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sel = m[1].trim(), b = m[2], r = /(?<![-\w])border-radius:\s*([0-9.]+)px/.exec(b), p = /(?<![-\w])padding:\s*([^;}]+)/.exec(b);
    if (!r || !p || +r[1] < 12) continue;
    const v = p[1].trim().split(/\s+/); if (v.length !== 4 || v[1] === v[3]) continue;
    for (const one of sel.split(',')) out.push({ sel: one.trim().split(/\s+/).pop(), padding: p[1].trim() });
  }
  return out;
}
export const limitMisuse = text => [...text.matchAll(/<(?:input|textarea)\b[^>]*?>/g)].map(m => m[0]).flatMap(tag => {
  const want = /data-rin/.test(tag) ? 'reply_max_len' : /data-(?:in|cin|ctext)\b/.test(tag) ? 'post_max_len' : /data-tq/.test(tag) ? 'name_max' : null;
  const got = (/maxlength="\$\{CFG\.settings\.(\w+)\}"/.exec(tag) || [])[1];
  return want && got && got !== want ? [{ tag: tag.slice(0, 120), want, got }] : [];
});

// ---- 自测：会红、不误伤 ----
T('自测 红：左 16 右 5 的胶囊', pills('.x{padding:0 5px 0 16px;border-radius:20px}').length === 1);
T('自测 红：选择器取最后一段', pills('.a .b.c{border-radius:999px;padding:1px 2px 1px 9px}')[0]?.sel === '.b.c');
T('自测 绿：左右相等', pills('.x{padding:0 16px;border-radius:20px}').length === 0 && pills('.x{padding:0 8px 0 8px;border-radius:20px}').length === 0);
T('自测 绿：不是胶囊（圆角 8）', pills('.x{padding:0 5px 0 16px;border-radius:8px}').length === 0);
T('自测 绿：注释里的规则不算', pills('/* .x{padding:0 5px 0 16px;border-radius:20px} */').length === 0);
T('自测 红：回复框读了帖子上限', limitMisuse('<input maxlength="${CFG.settings.post_max_len}" data-rin>').length === 1);
T('自测 绿：回复框读回复上限', limitMisuse('<input maxlength="${CFG.settings.reply_max_len}" data-rin>').length === 0);
T('自测 红：话题搜索框读了帖子上限', limitMisuse('<input data-tq maxlength="${CFG.settings.post_max_len}">').length === 1);

// ---- 真源码 ----
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const files = walk(path.join(DIR, 'src')).filter(f => /\.(css|js)$/.test(f) && !f.includes(path.sep + 'admin' + path.sep));
const allow = JSON.parse(fs.readFileSync(path.join(DIR, 'tests/spec/pill_padding_allow.json'), 'utf8')).allow;
const found = [], bad = []; for (const f of files) { const t = fs.readFileSync(f, 'utf8'), rel = path.relative(DIR, f);
  for (const p of pills(t)) found.push({ file: rel, ...p }); for (const x of limitMisuse(t)) bad.push({ file: rel, ...x }) }
if (process.argv.includes('--list')) { console.log(JSON.stringify(Object.fromEntries(found.map(x => [x.sel, x.file + ' ' + x.padding])), null, 1)); process.exit(0) }
T('扫描器自检：真源码里看得见登记过的胶囊（扫描器没瞎）', Object.keys(allow).every(k => found.some(x => x.sel === k)), Object.keys(allow).filter(k => !found.some(x => x.sel === k)));
const extra = found.filter(x => !(x.sel in allow)); T('没有新增「左右留白不等」的圆角胶囊：改成左右相等，或在 tests/spec/pill_padding_allow.json 登记并写原因', extra.length === 0, extra);
T('登记表里没有已经不存在的条目（只许减：改好了就删掉）', Object.keys(allow).every(k => found.some(x => x.sel === k)), Object.keys(allow).filter(k => !found.some(x => x.sel === k)));
T('输入框的 maxlength 读对了设置项', bad.length === 0, bad);
console.log(`\npill_padding_guard: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
