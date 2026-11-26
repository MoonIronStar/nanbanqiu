// NbqFlow 版面契约的静态守卫（ADR 0021，11-26）：这些写法一旦进来，键盘 / 旋转 / 地址栏收放时整页会跳，只有真机才发现（弹层键盘 §九 第 1、8、10 条）。
//   ① 样式里不许用 vh / dvh / lvh（只许 svh，且只用于顶部留白 clamp）；不许 position:fixed（根节点除外）；不许 100vh 类固定高度
//   ② 脚本里不许用 visualViewport 算位置；法律 / 同意类文字不许放进 foot（页脚会被键盘盖住）
//   ③ 每个 NbqFlow.open 调用必须有 name（事件 / 漏斗按它分）
// 用法：node tests/unit/nbqflow_contract.mjs [仓库根目录]
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const ROOT = process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const css = rd('src/pwa/style/0305-NbqFlow.css').replace(/\/\*[\s\S]*?\*\//g, ''), js = rd('src/pwa/script/0261-NbqFlow.js');
const code = js.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
// 自检：该拦的拦、不该拦的放
const badVh = c => [...c.matchAll(/\d(vh|dvh|lvh)\b/g)].length, badFixed = c => [...c.matchAll(/([^{}]+)\{[^}]*position:\s*fixed/g)].map(m => m[1].trim()).filter(x => x !== '.nbqflow');
T('自检：100vh → 拦', badVh('.a{height:100vh}') === 1); T('自检：dvh → 拦', badVh('.a{padding-top:5dvh}') === 1); T('自检：svh → 放', badVh('.a{padding-top:clamp(24px,6svh,64px)}') === 0);
T('自检：非根节点 fixed → 拦', badFixed('.nf-cta{position:fixed;bottom:0}').length === 1); T('自检：根节点 fixed → 放', badFixed('.nbqflow{position:fixed;inset:0}').length === 0);
// 真检查
T('样式：不用 vh / dvh / lvh（只许 svh）', badVh(css) === 0, css.match(/.{20}\d(vh|dvh|lvh)\b.{10}/g));
T('样式：只有 .nbqflow 根节点 fixed（主按钮 / 页脚不做固定浮层）', badFixed(css).length === 0, badFixed(css));
T('脚本：不用 visualViewport 算位置', !/visualViewport/.test(code));
const opens = c => [...c.matchAll(/NbqFlow\.open\(\{([^]{0,120})/g)].map(m => /\bname\s*:/.test(m[1])), footLines = c => [...c.matchAll(/\bfoot\s*:([^\n]*)/g)].map(m => m[1]), badFoot = ls => ls.filter(f => /同意|协议|隐私|legalLinks/.test(f));
T('自检：open 没带 name → 拦', opens("NbqFlow.open({steps:[]})").includes(false)); T('自检：open 带 name → 放', !opens("NbqFlow.open({name:'login',steps:[]})").includes(false));
T('自检：foot 里放同意文字 → 拦', badFoot(footLines("foot:'继续即表示同意'+legalLinks(),")).length === 1); T('自检：foot 放辅助说明 → 放', badFoot(footLines("foot:'没收到？重发。',")).length === 0);
T('脚本：每个 NbqFlow.open 都带 name（事件 / 漏斗按它分）', opens(code).length >= 1 && !opens(code).includes(false), code.match(/NbqFlow\.open\(.{0,60}/g));
T('页脚 foot 里不放法律 / 同意类文字（键盘会盖住；同意文字必须紧跟主按钮，用 note）', footLines(code).length >= 1 && badFoot(footLines(code)).length === 0, footLines(code));
T('脚本：用户点 ✕ 关闭走 closeSheet（登录漏斗 login_abandon 的埋点包装在它上面，直接调 NbqFlow.close 会漏记）', /a===.close.\)\s*closeSheet\(\)/.test(code));
// ④ 图标（ADR 0021 11-27 修订）：只允许 NbqFlow 里的内联 SVG 方块（nf-ic，带 aria-hidden），不引图标库 / 图片 / logo；进度点只在步数 ≥3 时渲染
const icOK = c => /class=\\?"nf-ic\\?"[^>]*aria-hidden=\\?"true\\?"/.test(c) || /class="nf-ic" aria-hidden="true"/.test(c), badImg = c => /<img\b|<use\b|\.png|\.jpg|\.svg\b/.test(c);
T('自检：带 aria-hidden 的 nf-ic → 放；img / use / 图片地址 → 拦', icOK('<div class="nf-ic" aria-hidden="true">') && badImg('<img src=x>') && badImg('<use href=#logo>') && !badImg('<svg viewBox="0 0 24 24"><path d="M1 1"/></svg>'));
T('脚本：图标方块带 aria-hidden，且不用 img / use / 图片地址（不放 logo）', icOK(code) && !badImg(code), code.match(/.{30}nf-ic.{40}/g));
T('脚本：进度点只在步数 ≥3 时渲染', /F\.steps\.length>2\?`<span class=\\?"nf-dots/.test(code) || /F\.steps\.length>2\?/.test(code));
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
