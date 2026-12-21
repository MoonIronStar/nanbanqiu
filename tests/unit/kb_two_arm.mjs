// 键盘两臂测试登记守卫（ADR 0030 决定 4，#951 K6）：tests/spec/kb_two_arm.json 三张表（aria / todo / js_only）。
//   A1 三张表互斥，表里每项都是 run_all 注册过的测试。
//   A2 用键盘替身的浏览器测试文件（iosKbInit / kb_page / 模拟 visualViewport / 手动加 kb 类）都在某张表里：新键盘测试不能悄悄只跑 js 一臂。
//   A3 todo 每项写原因（≥ 10 字）与期限 by（YYYY-MM-DD，不晚于 deleteBy 2027-02-28）；过了 by 就红（只许减：修好挪进 aria）。
//   A5 preload 在 aria 臂每页加载后读 NBQ_KBWHY，是「非 iOS」就打印 FAIL（#1470 独立复核：0285 改写 iOS 判断时 aria 臂会悄悄退回 js）。
//   A4 run_all 真的给 aria 表注册了 <id>@aria、带 NBQ_KBARM=aria；preload 认 NBQ_KBARM=aria 并把页面当成 iOS、开关强制开。
// 到期判断用当天日期；NBQ_TODAY=YYYY-MM-DD 可预演。自测：合成样本验每条都能变红。
import fs from 'fs'; import path from 'path';
const DIR = process.argv[2] || process.cwd();
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const rd = f => fs.readFileSync(path.join(DIR, f), 'utf8');
const KB_SIM = /iosKbInit|ios_kb_model|kb_page|visualViewport|classList\.add\('kb'/;
const DEADLINE = '2027-02-28';

export function check(spec, { runAll, preload, files, today }) {
  const out = [], reg = new Set([...runAll.matchAll(/add\('[a-z]+', '([^']+)'/g)].map(m => m[1]));
  const aria = spec.aria || [], todo = Object.keys(spec.todo || {}), js = Object.keys(spec.js_only || {}), all = [...aria, ...todo, ...js];
  const dup = all.filter((x, i) => all.indexOf(x) !== i); if (dup.length) out.push('A1 同一测试出现在两张表里：' + dup.join('、'));
  for (const id of all) if (!reg.has(id)) out.push(`A1 ${id} 在 kb_two_arm.json 里，但 run_all 没有 add('…', '${id}', …)`);
  for (const [f, src] of Object.entries(files)) { const id = 'frontend/' + f.replace(/\.js$/, ''); if (KB_SIM.test(src) && !all.includes(id)) out.push(`A2 ${f} 用了键盘替身，但不在 kb_two_arm.json 任何一张表里（两臂都绿放 aria；aria 会红放 todo 写原因；只测 js 机制放 js_only）`) }
  for (const [id, v] of Object.entries(spec.todo || {})) {
    if (!v || typeof v.why !== 'string' || v.why.length < 10) out.push(`A3 todo ${id} 缺原因（why ≥ 10 字）`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v && v.by || '') || v.by > DEADLINE) out.push(`A3 todo ${id} 的期限 by 要写成 YYYY-MM-DD 且不晚于 ${DEADLINE}`);
    else if (today > v.by) out.push(`A3 todo ${id} 过期（${v.by}）：修好挪进 aria，或在 PR 里写理由改期限`) }
  for (const [id, why] of Object.entries(spec.js_only || {})) if (typeof why !== 'string' || why.length < 6) out.push(`A1 js_only ${id} 缺理由`);
  if (!/spec', 'kb_two_arm\.json'/.test(runAll) || !/id \+ '@aria'/.test(runAll) || !/NBQ_KBARM: 'aria'/.test(runAll)) out.push('A4 run_all 没有按 kb_two_arm.json 注册 <id>@aria（NBQ_KBARM=aria）');
  // A5 三处都要锚住：读的是 NBQ_KBWHY、挂在 load 上、挂载条件是 aria 臂（#1494 独立复核建议 1：只查 kbArmCheck(p) 字样时，条件改成 js 或事件换掉仍通过，自检静悄悄失效）
  if (!/w === '非 iOS'/.test(preload) || !/page\.on\('load', \(\) => page\.evaluate\(\(\) => window\.NBQ_KBWHY\)/.test(preload) || !/if \(process\.env\.NBQ_KBARM === 'aria'\) kbArmCheck\(p\)/.test(preload)) out.push('A5 preload 没有在 aria 臂每页加载后核对 NBQ_KBWHY（页面没被当成 iOS 时会静悄悄按 js 跑）');
  if (!/process\.env\.NBQ_KBARM === 'aria'/.test(preload) || !/'-webkit-touch-callout'/.test(preload) || !/nbq_ff_kbaria', '1'/.test(preload)) out.push('A4 preload 没有在 NBQ_KBARM=aria 时把页面当成 iOS、开关强制开');
  return out }

const today = process.env.NBQ_TODAY || new Date().toISOString().slice(0, 10);
const FE = path.join(DIR, 'tests', 'frontend'); const files = Object.fromEntries(fs.readdirSync(FE).filter(f => f.endsWith('.js')).map(f => [f, fs.readFileSync(path.join(FE, f), 'utf8')]));
const real = { runAll: rd('tests/run_all.mjs'), preload: rd('tests/lib/preload.js'), files, today };
const spec = JSON.parse(rd('tests/spec/kb_two_arm.json'));
const P = check(spec, real); T('真登记表：A1–A5 全部成立', P.length === 0, P);

// ---- 自测：每条都能变红 ----
const red = (n, s, ctx) => { const r = check(s, { ...real, ...ctx }); T('自测红：' + n, r.length > 0, r) };
const cp = () => JSON.parse(JSON.stringify(spec));
// todo 表清空后自测仍要有料：从 aria 表挪一项进 todo 当合成样本（先证明合成表本身是绿的，红才有意义）
const withTodo = () => { const s = cp(); const k = s.aria.pop(); s.todo[k] = { why: '自测合成：aria 臂已知缺口的原因说明', by: '2027-01-15' }; return [s, k] };
{ const [s] = withTodo(); const r = check(s, real); T('自测底：合成 todo 表本身全部成立', r.length === 0, r) }
{ const [s, k] = withTodo(); s.aria.push(k); red('同一项在 aria 与 todo', s) }
{ const s = cp(); s.aria.push('frontend/nope_xyz'); red('表里有没注册的测试', s) }
{ const s = cp(); s.aria.pop(); red('删掉一个用键盘替身的测试（A2）', s) }
{ red('新键盘测试没登记（A2）', spec, { files: { ...files, 'zz_new_kb.js': "const { openKbPage } = require('../lib/kb_page.js')" } }) }
{ const [s, k] = withTodo(); s.todo[k].why = '待查'; red('todo 原因太短', s) }
{ const [s, k] = withTodo(); s.todo[k].by = '2027-03-31'; red('todo 期限晚于 deleteBy', s) }
{ const [s] = withTodo(); red('todo 过期', s, { today: '2027-02-01' }) }
{ red('run_all 没注册 @aria', spec, { runAll: real.runAll.replace(/NBQ_KBARM: 'aria'/g, "NBQ_KBARM: 'js'") }) }
{ red('preload 不核对实际模式', spec, { preload: real.preload.replace(/kbArmCheck\(p\)/g, 'void 0') }) }
{ red('preload 自检挂到 js 臂（A5）', spec, { preload: real.preload.replace("if (process.env.NBQ_KBARM === 'aria') kbArmCheck(p)", "if (process.env.NBQ_KBARM === 'js') kbArmCheck(p)") }) }
{ red('preload 自检换了事件（A5）', spec, { preload: real.preload.replace("page.on('load', () => page.evaluate(() => window.NBQ_KBWHY)", "page.on('close', () => page.evaluate(() => window.NBQ_KBWHY)") }) }
{ red('preload 自检读错变量（A5）', spec, { preload: real.preload.replace('window.NBQ_KBWHY)', 'window.NBQ_KBMODE)') }) }
{ red('preload 没认 NBQ_KBARM', spec, { preload: real.preload.replace(/NBQ_KBARM === 'aria'/g, "NBQ_KBARM === 'x'") }) }
console.log(`kb_two_arm: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
