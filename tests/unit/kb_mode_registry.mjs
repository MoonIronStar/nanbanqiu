// 键盘实验模式登记守卫（ADR 0026 决定 4，Issue #951 G3）。
//   M1 代码里认的每个非默认 ?kbmode= 值都登记在 tests/spec/kb_modes.json；登记了而代码里没有 = 陈旧条目，也红。
//   M2 同时存在的非默认模式 ≤ max（≤3）。
//   M3 每条写齐 创建日 / 毕业条件 / 删除计划 / deleteBy；过了 deleteBy 就红（到期前 21 天起只提醒）。
// 解析只认两种写法：km=m=>m==='a'||m==='b'?m:'js' 与 km=m=>['a','b'].includes(m)?m:'js'。
//   换成别的写法（正则等）= 看不全有哪些值 = 红：改回可枚举的写法，或在同一个 PR 里扩这个解析器并加自测。
// 到期判断用当天日期；环境变量 NBQ_TODAY=YYYY-MM-DD 可在本机预演。
import fs from 'fs'; import path from 'path';
const DIR = process.argv[2] || process.cwd();
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };

const blank = t => t.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[ \t])\/\/[^\n]*/g, '$1');
// → { defs: km 定义个数, bad: 看不懂的定义, modes: 代码里出现过的非默认模式名 }
export function parse(texts) {
  const modes = new Set(), bad = []; let defs = 0;
  const Q = `['"]([\\w-]+)['"]`;
  for (const raw of texts) { const t = blank(raw);
    for (const m of t.matchAll(/\bkm\s*=\s*\(?\s*m\s*\)?\s*=>\s*([^;]*);/g)) { defs++;
      const body = m[1].replace(/\s+/g, '');
      const chain = new RegExp(`^(?:m===${Q}\\|\\|)*m===${Q}\\?m:['"]js['"]$`), list = new RegExp(`^\\[(?:${Q},?)+\\]\\.includes\\(m\\)\\?m:['"]js['"]$`);
      if (!chain.test(body) && !list.test(body)) { bad.push(body.slice(0, 160)); continue }
      for (const v of body.split('?')[0].matchAll(new RegExp(Q, 'g'))) modes.add(v[1]) }
    for (const m of t.matchAll(new RegExp(`\\bKBM\\s*[!=]==?\\s*${Q}`, 'g'))) modes.add(m[1]) }
  modes.delete('js');
  return { defs, bad, modes: [...modes].sort() } }
// → 问题列表（空 = 通过）
export function check(found, reg, today) {
  const out = [], names = reg.modes.map(x => x.name);
  if (found.defs !== 1) out.push(`M1 应当恰好有 1 处 km 定义，找到 ${found.defs}（解析器看不见模式清单）`);
  for (const b of found.bad) out.push('M1 看不懂的 km 写法：' + b);
  for (const n of found.modes) if (!names.includes(n)) out.push(`M1 模式 ${n} 没登记到 tests/spec/kb_modes.json`);
  if (!found.bad.length) for (const n of names) if (!found.modes.includes(n)) out.push(`M1 登记了 ${n}，代码里已经没有：删掉这条`);
  if (new Set(names).size !== names.length) out.push('M1 登记表里有重名');
  if (!(reg.max <= 3)) out.push('M2 max 不能超过 3（ADR 0026）');
  if (names.length > reg.max) out.push(`M2 非默认模式 ${names.length} 个，超过上限 ${reg.max}`);
  const date = s => /^\d{4}-\d\d-\d\d$/.test(s || '') && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;
  for (const x of reg.modes) {
    if (!date(x.created) || !date(x.deleteBy) || !(x.graduate || '').trim() || !(x.remove || '').trim()) { out.push(`M3 ${x.name} 缺字段或日期格式不对（created / graduate / remove / deleteBy）`); continue }
    if (today > x.deleteBy) out.push(`M3 模式 ${x.name} 已过删除期限 ${x.deleteBy}：删掉这个模式；确实要延期就在 PR 里写理由并改 kb_modes.json 的 deleteBy`) }
  return out }

// ---- 自测 ----
const ok = { max: 3, modes: [{ name: 'a', created: '2026-01-01', graduate: 'g', remove: 'r', deleteBy: '2026-06-30' }] };
const code = "const km=m=>m==='a'?m:'js';";
const run = (src, reg = ok, today = '2026-03-01') => check(parse([].concat(src)), reg, today);
T('自测 绿：登记齐、没过期', run(code).length === 0, run(code));
T('自测 绿：数组 includes 写法', run("const km=m=>['a'].includes(m)?m:'js';").length === 0);
T('自测 绿：到期当天不算过期', run(code, ok, '2026-06-30').length === 0);
T('自测 红：过期', run(code, ok, '2026-07-01').some(s => s.startsWith('M3')));
T('自测 红：代码新增模式没登记', run("const km=m=>m==='a'||m==='b'?m:'js';").some(s => s.includes('模式 b 没登记')));
T('自测 红：别处直接比较了没登记的模式', run([code, "if(KBM==='zz')go()"]).some(s => s.includes('zz')));
T('自测 红：陈旧条目', run("const km=m=>m==='c'?m:'js';").some(s => s.includes('登记了 a')));
T('自测 红：正则写法看不全', run("const km=m=>/^(a|b[1-4]?)$/.test(m)?m:'js';").some(s => s.includes('看不懂')));
T('自测 红：链里混进别的条件', run("const km=m=>m==='a'||m.startsWith('x')?m:'js';").some(s => s.includes('看不懂')));
T('自测 红：找不到定义', run('const x=1;').some(s => s.includes('恰好有 1 处')));
T('自测 红：超过上限', run(code, { ...ok, max: 0 }).some(s => s.startsWith('M2')));
T('自测 红：max 被调到 4', run(code, { ...ok, max: 4 }).some(s => s.startsWith('M2')));
T('自测 红：缺删除计划', run(code, { max: 3, modes: [{ ...ok.modes[0], remove: ' ' }] }).some(s => s.startsWith('M3')));
T('自测 红：假日期 2026-02-31', run(code, { max: 3, modes: [{ ...ok.modes[0], deleteBy: '2026-02-31' }] }).some(s => s.startsWith('M3')));
T('自测 绿：注释里的模式不算', run([code, "// KBM==='zz'\n/* km=m=>m==='q'?m:'js'; */"]).length === 0);

// ---- 真源码 ----
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const texts = walk(path.join(DIR, 'src')).filter(f => f.endsWith('.js')).map(f => fs.readFileSync(f, 'utf8'));
const reg = JSON.parse(fs.readFileSync(path.join(DIR, 'tests/spec/kb_modes.json'), 'utf8'));
const today = process.env.NBQ_TODAY || new Date().toISOString().slice(0, 10);
const problems = check(parse(texts), reg, today);
T('键盘模式与登记表一致、数量与期限在预算内', problems.length === 0, problems);
for (const x of reg.modes) { const d = Math.round((Date.parse(x.deleteBy) - Date.parse(today)) / 864e5); if (d >= 0 && d <= 21) console.log(`提醒：键盘模式 ${x.name} 还有 ${d} 天到删除期限 ${x.deleteBy}（到期这条守卫会红）`) }
console.log(`\nkb_mode_registry: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
