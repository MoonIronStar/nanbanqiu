// 一月看球守卫（#1006 §9 #6 补项 ⑤）：①体积预算 ②CSS 选择器 / 脚本全局名都带 ao 前缀（别污染全站）③缓存键带格式版本并登记 ④页面写明「非官方」。
// 只读源文件，不需要浏览器。预算与前缀只许减不许增：要放宽先在 #1006 说。
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url'; import { loadReleaseContract } from '../lib/release_contract.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : (fail++, console.log('✗ ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : ''))) };
const SD = path.join(ROOT, 'src/shared/script'), CSS = path.join(ROOT, 'src/shared/style/0380-看球.css');
const js = fs.readdirSync(SD).filter(f => /^06\d\d-看球_.*\.js$/.test(f)).sort();
const read = f => fs.readFileSync(f, 'utf8');
const BUDGET = 120 * 1024;   // 2026-12-17 所有者会话拍板 90 → 110（对原型 v36 补齐高项）；12-18 入口改版（倒计时 + 阶段文案）110 → 113；12-27 分享链接 /a/ + 约看邀朋友（澳网梳理 E5，main 上只剩 6 字节）113 → 115，已在 #1006 说明；12-27 体验增量 B2 / E1 / E2（登录说明、加到日历、看完约一场，#1853）115 → 119（#1006 留言）；12-28 关注球员上场推送的消息文字与点开（澳网梳理 E4，#1945，超 0.4KB）119 → 120（#1006 留言）

// ① 体积：看球脚本 + 样式（源码字节）≤ 120KB
const WALL = /看球_墙/, WCSS = path.join(ROOT, 'src/shared/style/0382-看球_墙.css');   // 现场墙（ADR 0035）单独记一笔预算（12-22，说明见 #1006）
const size = l => l.reduce((n, f) => n + Buffer.byteLength(read(f)), 0);
const TK = /看球_票根/, TCSS = path.join(ROOT, 'src/shared/style/0383-看球_票根.css');   // 我的票根（澳网梳理 E6，开关默认关）单独记一笔 ≤ 6KB（12-27），不和界面抢 115KB
const EV = /看球_埋点/;   // 埋点（#1646）不画界面，单独记一笔 ≤ 4KB（12-24），免得和界面抢 115KB
const total = size([...js.filter(f => !WALL.test(f) && !EV.test(f) && !TK.test(f)).map(f => path.join(SD, f)), CSS]);
const tk = size([...js.filter(f => TK.test(f)).map(f => path.join(SD, f)), TCSS]);
T('体积：我的票根脚本 + 样式 ≤ 6KB（现 ' + (tk / 1024).toFixed(1) + 'KB）', tk > 0 && tk <= 6 * 1024, tk);
const wall = size([...js.filter(f => WALL.test(f)).map(f => path.join(SD, f)), WCSS]), ev = size(js.filter(f => EV.test(f)).map(f => path.join(SD, f)));
T('体积：现场墙脚本 + 样式 ≤ 40KB（现 ' + (wall / 1024).toFixed(1) + 'KB）', wall <= 40 * 1024, wall);
T('体积：看球埋点脚本 ≤ 4KB（现 ' + (ev / 1024).toFixed(1) + 'KB）', ev > 0 && ev <= 4 * 1024, ev);
T('体积：看球脚本 + 样式 ≤ 120KB（现 ' + (total / 1024).toFixed(1) + 'KB）', total <= BUDGET, total);
T('体积：脚本文件找得到（防正则失效）', js.length >= 7, js);

// ② CSS：每个选择器都以 .ao- / #ao 开头（@media 里面的也查）
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '');
const css = strip(read(CSS)).replace(/@media[^{]*\{/g, ''), bad = [];   // @media 头不是选择器，里面的规则照查
for (const m of css.matchAll(/([^{}@;]+)\{/g)) { const sel = m[1].trim(); if (!sel || /^\d+%$|^(from|to)$/.test(sel)) continue;
  for (const one of sel.split(',')) { const s = one.trim(); if (s && !/^(\.ao-|#ao)/.test(s)) bad.push(s) } }
for (const m of strip(read(WCSS)).replace(/@media[^{]*\{/g, '').matchAll(/([^{}@;]+)\{/g)) { const sel = m[1].trim(); if (!sel || /^\d+%$|^(from|to)$/.test(sel)) continue;
  for (const one of sel.split(/,(?![^()]*\))/)) { const s = one.trim(); if (s && !/^(\.ao|#ao|keyframes aow)/.test(s)) bad.push(s) } }
for (const m of strip(read(TCSS)).replace(/@media[^{]*\{/g, '').matchAll(/([^{}@;]+)\{/g)) { const sel = m[1].trim(); if (!sel) continue;
  for (const one of sel.split(',')) { const s = one.trim(); if (s && !/^(\.ao-|#ao)/.test(s)) bad.push(s) } }
T('CSS：选择器全部以 .ao- / .aow / #ao 开头（裸标签会污染全站）', bad.length === 0, bad);
T('CSS：不往 :root 加变量', !/:root/.test(css));
// 自测：规则能抓到坏选择器
{ const b2 = []; for (const m of 'h2{x:1} .ao-a, header{y:2}'.matchAll(/([^{}@;]+)\{/g)) for (const one of m[1].split(',')) { const s = one.trim(); if (s && !/^(\.ao-|#ao)/.test(s)) b2.push(s) } T('自测：裸 h2 / header 被抓到', b2.join() === 'h2,header', b2) }

// ③ 脚本：顶层 function / const / let / var 的名字以 ao / AO 开头
const gl = [];
for (const f of js) for (const l of strip(read(path.join(SD, f))).split('\n')) { const m = l.match(/^(?:async\s+)?(?:function\s*\*?\s*|const\s+|let\s+|var\s+)([A-Za-z_$][\w$]*)/); if (m && !/^(ao|AO|NBQ_AO_)/.test(m[1])) gl.push(f.slice(0, 4) + ':' + m[1]) }
T('脚本：顶层名字都以 ao / AO 开头（别和全站撞名）', gl.length === 0, gl);

// ④ 缓存键：带格式版本 sv、读到别的 sv 当没有；键已登记
const data = read(path.join(SD, js.find(f => /数据/.test(f))));
T('缓存：写入带 sv', /JSON\.stringify\(\{sv:AO_SV,/.test(data));
T('缓存：读取要求 sv 一致', /o\.sv===AO_SV/.test(data));
const C = loadReleaseContract(ROOT);   // 12-25（T4）：主文件 + release_contract.d/
T('缓存键 nbq_ao_doc 登记在 storage_known', C.storage_known.includes('nbq_ao_doc'));
T('缓存键名没有改过（改名 = 老缓存悬空）', /AO_LS='nbq_ao_doc'/.test(data));

// ⑤ 非官方：页面顶部和页脚都写明
const page = read(path.join(SD, js.find(f => /页面/.test(f)))), guide = read(path.join(SD, js.find(f => /赛程指南/.test(f))));
T('非官方：页面顶部写明', /非赛事官方/.test(page));
T('非官方：页脚写明', /非赛事官方/.test(guide));
console.log(`ao_guard: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
