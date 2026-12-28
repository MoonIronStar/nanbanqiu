// 模板里用到的类名必须在 CSS 里出现（2026-11-24 经验：弹层里 rk-act 没写样式，桌面和测试都看不出，只有手机截图才暴露）。
//   规则：拼好的 HTML 里，所有 class="…" 里写死的类名（${…} 插值部分不算），必须满足其一：
//     ① 在 <style> 里作为 .类名 出现；② 在脚本里被当选择器 / classList 用（.类名、'类名'）——说明它是行为钩子，不需要样式。
//   都不满足 = 写了类名却没样式，多半是漏写 CSS。已有的历史遗留登记在 BASELINE（写清为什么可以没有）；
//   新增的一律拦；BASELINE 里的名字将来补了样式 / 删了，也要同步从名单里删（防名单只增不减）。
//   正反例自检在前，防止规则本身失效。
import path from 'path'; import { fileURLToPath } from 'url';
import { assemble, TARGETS } from '../../tools/build.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = path.resolve(process.argv[2] || process.env.NBQ_DIR || path.join(HERE, '..', '..'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };

// 历史遗留：写了类名但没有 CSS、也不是脚本钩子。逐个核实过的原因见右侧；补样式或删类名后要从这里删掉。
export const BASELINE = {
  'mt-sec': '', 'vp-map': '', 'cxbtn': '', 'pactsh': '', 'ibell': '', 'nrw': '', 'nrl': '', 'ch-h': '',
  'rk-acts': '外层容器标记，样式挂在 .ut-opts / .ut-opt 上', 'rk-act': '同上，样式挂在 .ut-opt 上', 'bd-ls': '', 'bd-wait': '与 .invbtn.wait 并用的状态标记',
  'pnudge': '', 'pc-ic': '', 'pdsteps': '', 'a2v': '', 'a2v-t': '', 'a2v-s': '', 'pn-ban': '手机端专有（样式在 pwa 的 0165），电脑端不走通知引导', 'pn-b1': '同上', 'pd2': '同上', 'pd-tg': '同上', 
  'sz-wh': '手机端专有（书写页样式在 pwa 的 0372；网页端没有 .device，书写页不会打开）', 'sz-wok': '同上', 'sz-wx': '同上',
  'm-b': '共用脚本里电脑端 openModal 的正文容器，样式在 web 的 0170；手机端走 openSheet，不会渲染',
  'role-sel': '后台演示身份下拉，沿用 select 默认样式', 'tbl': '',
};

const CLS = /^-?[_a-zA-Z][\w-]*$/;
/** 返回 { used:Set（写死在 class="…" 里的类名）, css:Set（<style> 里的 .类名）, hooks:Set（脚本里当选择器 / 字符串用的名字） } */
export function scan(html) {
  const css = new Set(), used = new Set(), hooks = new Set();
  const styles = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n');
  for (const m of styles.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) css.add(m[1]);
  const rest = html.replace(/<style[^>]*>[\s\S]*?<\/style>/g, '');
  for (const m of rest.matchAll(/\bclass\s*=\s*\\?["'`]?([^"'`>]*)/g)) {
    const v = m[1].replace(/\$\{[^}]*\}/g, " ").replace(/\\/g, " ");
    for (const c of v.split(/\s+/)) if (CLS.test(c) && !c.endsWith('-')) used.add(c);   // 以 - 结尾的是 `t-${T}` 这类拼接前缀，不查
  }
  for (const m of rest.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) hooks.add(m[1]);
  for (const m of rest.matchAll(/classList\.\w+\(([^)]*)\)/g)) for (const s of m[1].matchAll(/['"`]([\w-]+)['"`]/g)) hooks.add(s[1]);
  return { used, css, hooks };
}
export const missing = html => { const s = scan(html); return [...s.used].filter(c => !s.css.has(c) && !s.hooks.has(c)).sort(); };

// —— 规则自检 ——
T('反例：模板里的类名没有 CSS → 报出', missing('<style>.a{}</style><script>x=`<div class="a nostyle">`</script>').join() === 'nostyle');
T('正例：有 CSS 的类名不报', missing('<style>.a{}.b:hover{}</style><div class="a b"></div>').length === 0);
T('正例：脚本里当选择器用的钩子不报', missing('<style>.a{}</style><div class="a hook"></div><script>q(".hook")</script>').length === 0);
T('正例：classList 里用的钩子不报', missing('<div class="hk"></div><script>e.classList.add("hk")</script>').length === 0);
T('正例：${} 插值不当类名，t- 前缀不查', missing('<style>.a{}</style><script>x=`<i class="a t-${T} ${y}">`</script>').length === 0);
T('反例：转义引号 class=\\"x\\" 也能查到', missing('<script>s="<i class=\\"zz\\">"</script>').join() === 'zz');

// —— 真实页面 ——
const all = new Set();
for (const t of Object.keys(TARGETS)) {
  const { text } = assemble(t, DIR);
  const miss = missing(text);
  for (const c of miss) all.add(c);
  const fresh = miss.filter(c => !(c in BASELINE));
  T(`${t}：模板里用到的类名都有 CSS（或是脚本钩子 / 已登记）`, fresh.length === 0, fresh.length ? { 新增缺样式的类名: fresh, 处理: '补 CSS，或确实只是标记就登记进 tests/static/class_css.mjs 的 BASELINE 并写原因' } : undefined);
}
const stale = Object.keys(BASELINE).filter(c => !all.has(c));
T('BASELINE 里没有已经补了样式 / 删掉的名字', stale.length === 0, { 请从名单删除: stale });

// —— 右上角铃铛红点只有一份位置（12-28：场边手抄了一组早被盖掉的数值，切页时红点跳 1px）——
//   .tbell .badge（发现 / 球局 / 我的）和 .bell b（场边 Shadow DOM）的位置、行高只能引用 --bdg-*，变量只在 :root 定一次。
export const bellHard = css => [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]*\.t?bell\s*>?\s*(?:\.(?:badge|nb-m)|b|\[data-bn\])(?![\w-])[^{}]*)\{([^}]*)\}/g)].flatMap(m => m[2].split(';').map(d => d.trim())
  .filter(d => /^(top|right|bottom|left|inset|margin[\w-]*|transform|translate|line-height)\s*:/.test(d) ? !/:\s*(auto|var\(--bdg-\w+\))\s*(!important)?$/.test(d) : /^font\s*:.*\/\s*(?!\s|var\(--bdg-)/.test(d))
  .map(d => m[1].trim().slice(-40) + '{' + d + '}'));
T('反例：红点另写位置 / 行高 → 报出', bellHard('.tbell .badge{top:3px;right:1px}.hd .bell b{font:700 10px/13px a}').length === 3);
T('正例：引用变量、其他属性不报', bellHard('.tbell .badge{top:var(--bdg-t);left:auto;line-height:var(--bdg-lh)!important;height:16px}.hd .bell b{font:700 10px/var(--bdg-lh) a}.tbell{margin-right:-8px}').length === 0);
{ const { text } = assemble('pwa', DIR), hard = bellHard(text);
  T('手机端：铃铛红点的位置和行高都引用 --bdg-*（要改就改 pwa/style/0010 里那一处）', hard.length === 0, hard);
  T('--bdg-t / --bdg-r / --bdg-lh 各只定义一次，场边和其他页都在用', ['t', 'r', 'lh'].every(k => text.split(`--bdg-${k}:`).length === 2 && text.split(`var(--bdg-${k})`).length === 3)); }
console.log(`class_css: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
