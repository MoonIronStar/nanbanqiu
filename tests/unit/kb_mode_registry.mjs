// 键盘实验模式登记守卫（ADR 0026 决定 4，Issue #951 G3）。
//   M1 代码里认的每个非默认 ?kbmode= 值都登记在 tests/spec/kb_modes.json；登记了而代码里没有 = 陈旧条目，也红。
//   M2 同时存在的非默认模式 ≤ max（≤3）。
//   M3 每条写齐 创建日 / 毕业条件 / 删除计划 / deleteBy；过了 deleteBy 就红（到期前 21 天起只提醒）。
// 解析只认两种写法：km=m=>m==='a'||m==='b'?m:'js' 与 km=m=>['a','b'].includes(m)?m:'js'。
//   换成别的写法（正则等）= 看不全有哪些值 = 红：改回可枚举的写法，或在同一个 PR 里扩这个解析器并加自测。
// 累加档（Issue #1090）：另认一种 kv=m=>/^<模式>[<字符类>]$/.test(m||'')?m:km(m)，字符类只许单字符与 a-b 区间，枚举出全部档位；
//   <模式> 必须是已登记模式，档位必须与该条目的 levels 逐个一致（多一档 / 少一档都红），KBM==='<档位>' 直接比较也按 levels 核对；
//   累加档不占 max 名额。别的正则写法（\d+、量词、分组等）= 看不懂 = 红。
// 档位正则（Issue #1090 交接）：kv 以外的正则里，紧跟 ^ / | / ( 写的 <模式>[<字符类>]（如 AL 的 /^aria[1-4]$/、catch 兜底的 (…|aria[1-4]?)），
//   <模式> 有 levels 时字符类展开必须与 levels 逐个一致：某处漏认一档（如没认 aria4）= 红；字符类看不懂也红。
// 到期判断用当天日期；环境变量 NBQ_TODAY=YYYY-MM-DD 可在本机预演。
import fs from 'fs'; import path from 'path';
const DIR = process.argv[2] || process.cwd();
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };

const blank = t => t.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[ \t])\/\/[^\n]*/g, '$1');
// 字符类展开：只认单字符与 a-b 区间（同为数字 / 同为字母、从小到大），其余 → null
const expand = cls => { const out = [];
  for (const m of cls.matchAll(/([0-9A-Za-z])-([0-9A-Za-z])|([0-9A-Za-z_])|(.)/g)) {
    if (m[4] !== undefined) return null;
    if (m[3] !== undefined) { out.push(m[3]); continue }
    const a = m[1].charCodeAt(0), b = m[2].charCodeAt(0), kind = c => /\d/.test(c) ? 0 : /[a-z]/.test(c) ? 1 : 2;
    if (kind(m[1]) !== kind(m[2]) || a > b) return null;
    for (let c = a; c <= b; c++) out.push(String.fromCharCode(c)) }
  return out.length && new Set(out).size === out.length ? out : null };
// → { defs: km 定义个数, bad: 看不懂的定义, modes: 代码里出现过的非默认模式名（含 KBM 直接比较的档位）,
//     kvDefs: kv 定义个数, levels: { 模式: [档位…] } }
export function parse(texts) {
  const modes = new Set(), bad = [], levels = {}, refs = []; let defs = 0, kvDefs = 0;
  const Q = `['"]([\\w-]+)['"]`;
  for (const raw of texts) { const t = blank(raw);
    for (const m of t.matchAll(/\bkm\s*=\s*\(?\s*m\s*\)?\s*=>\s*([^;]*);/g)) { defs++;
      const body = m[1].replace(/\s+/g, '');
      const chain = new RegExp(`^(?:m===${Q}\\|\\|)*m===${Q}\\?m:['"]js['"]$`), list = new RegExp(`^\\[(?:${Q},?)+\\]\\.includes\\(m\\)\\?m:['"]js['"]$`);
      if (!chain.test(body) && !list.test(body)) { bad.push(body.slice(0, 160)); continue }
      for (const v of body.split('?')[0].matchAll(new RegExp(Q, 'g'))) modes.add(v[1]) }
    for (const m of t.matchAll(/\bkv\s*=\s*\(?\s*m\s*\)?\s*=>\s*([^;]*);/g)) { kvDefs++;
      const body = m[1].replace(/\s+/g, ''), k = body.match(/^\/\^([A-Za-z][\w-]*)\[([^\]]+)\]\$\/\.test\(m(?:\|\|(?:''|""))?\)\?m:km\(m\)$/), xs = k && expand(k[2]);
      if (!xs) { bad.push('kv ' + body.slice(0, 160)); continue }
      levels[k[1]] = [...new Set([...(levels[k[1]] || []), ...xs.map(x => k[1] + x)])].sort() }
    for (const m of t.matchAll(new RegExp(`\\bKBM\\s*[!=]==?\\s*${Q}`, 'g'))) modes.add(m[1]);
    for (const m of t.matchAll(/(?<=[\^|(])([A-Za-z][\w-]*)\[([^\]]+)\]/g)) { const xs = expand(m[2]); refs.push({ mode: m[1], src: m[0], levels: xs && xs.map(x => m[1] + x).sort() }) } }
  modes.delete('js');
  return { defs, bad, modes: [...modes].sort(), kvDefs, levels, refs } }
// → 问题列表（空 = 通过）
export function check(found, reg, today) {
  const out = [], names = reg.modes.map(x => x.name), lv = found.levels || {};
  const declared = Object.fromEntries(reg.modes.filter(x => x.levels !== undefined).map(x => [x.name, x.levels])), allLv = Object.values(declared).flat();
  if (found.defs !== 1) out.push(`M1 应当恰好有 1 处 km 定义，找到 ${found.defs}（解析器看不见模式清单）`);
  if ((found.kvDefs || 0) > 1) out.push(`M1 kv 定义最多 1 处，找到 ${found.kvDefs}`);
  for (const b of found.bad) out.push('M1 看不懂的 km / kv 写法：' + b);
  for (const n of found.modes) if (!names.includes(n) && !allLv.includes(n)) out.push(`M1 模式 ${n} 没登记到 tests/spec/kb_modes.json`);
  if (!found.bad.length) for (const n of names) if (!found.modes.includes(n)) out.push(`M1 登记了 ${n}，代码里已经没有：删掉这条`);
  for (const [b, xs] of Object.entries(lv)) {
    if (!names.includes(b) || !found.modes.includes(b)) { out.push(`M1 kv 的累加档 ${xs.join('|')} 挂在 ${b} 上，但 ${b} 不是 km 里的已登记模式`); continue }
    const d = declared[b] || [];
    for (const x of xs) if (!d.includes(x)) out.push(`M1 累加档 ${x} 没登记到 ${b} 条目的 levels`) }
  if (!found.bad.length) for (const [b, d] of Object.entries(declared)) {
    if (!Array.isArray(d) || !d.length || d.some(x => typeof x !== 'string')) { out.push(`M1 ${b} 的 levels 应当是非空字符串数组`); continue }
    if (new Set(d).size !== d.length) out.push(`M1 ${b} 的 levels 有重名`);
    for (const x of d) if (!(lv[b] || []).includes(x)) out.push(`M1 ${b} 登记了累加档 ${x}，代码 kv 里没有：从 levels 删掉`) }
  for (const r of found.refs || []) { const d = declared[r.mode]; if (!Array.isArray(d)) continue;
    if (!r.levels) { out.push(`M1 档位正则 ${r.src} 的字符类看不懂（只许单字符与 a-b 区间）`); continue }
    if (r.levels.join() !== [...d].sort().join()) out.push(`M1 档位正则 ${r.src} 认的是 ${r.levels.join('|')}，与 ${r.mode} 条目的 levels ${d.join('|')} 不一致（漏档或多档）`) }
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
// 累加档（kv，Issue #1090）
const okL = { max: 3, modes: [{ ...ok.modes[0], levels: ['a1', 'a2', 'a3'] }] };
const kv3 = "const kv=m=>/^a[123]$/.test(m||'')?m:km(m);";
T('自测 绿：kv 档位与 levels 一致', run([code, kv3], okL).length === 0, run([code, kv3], okL));
T('自测 绿：[1-3] 与 [123] 同样解析', run([code, kv3.replace('[123]', '[1-3]')], okL).length === 0);
T('自测 绿：[1-4] 与 [1234] 都展开成 4 档', ['[1-4]', '[1234]'].every(c => JSON.stringify(parse([code, kv3.replace('[123]', c)]).levels) === '{"a":["a1","a2","a3","a4"]}'));
T('自测 红：代码加一档没登记', run([code, kv3.replace('[123]', '[1-4]')], okL).some(s => s.includes('a4 没登记')));
T('自测 红：登记了代码里没有的档', run([code, kv3.replace('[123]', '[12]')], okL).some(s => s.includes('累加档 a3，代码 kv 里没有')));
T('自测 红：有 kv 但条目没写 levels', run([code, kv3]).some(s => s.includes('没登记到 a 条目的 levels')));
T('自测 红：写了 levels 但代码没有 kv', run(code, okL).some(s => s.includes('代码 kv 里没有')));
T('自测 红：kv 用任意正则 \\d+', run([code, "const kv=m=>/^a\\d+$/.test(m||'')?m:km(m);"], okL).some(s => s.includes('看不懂')));
T('自测 红：kv 字符类带量词 / 否定', ['[1-4]+', '[^0]'].every(c => run([code, kv3.replace('[123]', c)], okL).some(s => s.includes('看不懂'))));
T('自测 红：kv 区间倒着写 [4-1]', run([code, kv3.replace('[123]', '[4-1]')], okL).some(s => s.includes('看不懂')));
T('自测 红：kv 不回落 km', run([code, "const kv=m=>/^a[123]$/.test(m||'')?m:'js';"], okL).some(s => s.includes('看不懂')));
T('自测 红：kv 挂在没登记的模式上', run([code, kv3.replace('/^a[', '/^zz[')], okL).some(s => s.includes('不是 km 里的已登记模式')));
T('自测 红：两处 kv', run([code, kv3, kv3], okL).some(s => s.includes('kv 定义最多 1 处')));
T('自测 绿：KBM 直接比较已登记的档', run([code, kv3, "if(KBM==='a2')go()"], okL).length === 0);
T('自测 红：KBM 直接比较没登记的档', run([code, kv3, "if(KBM==='a4')go()"], okL).some(s => s.includes('a4 没登记')));
T('自测 绿：累加档不占 max 名额', run([code, kv3], { ...okL, max: 1 }).length === 0);
T('自测 红：levels 不是数组', run([code, kv3], { max: 3, modes: [{ ...ok.modes[0], levels: 'a1' }] }).some(s => s.includes('非空字符串数组')));
T('自测 绿：档位正则与 levels 一致', run([code, kv3, "const AL=/^a[1-3]$/.test(KBM)?1:0;const q=s.match(/(a|a[123]?)/);"], okL).length === 0);
T('自测 红：档位正则漏一档', run([code, kv3, "const AL=/^a[12]$/.test(KBM)?1:0;"], okL).some(s => s.includes('a[12]') && s.includes('不一致')));
T('自测 红：兜底正则多一档', run([code, kv3, "const q=s.match(/(x|a[1-4]?)/);"], okL).some(s => s.includes('a[1-4]') && s.includes('不一致')));
T('自测 红：档位正则字符类看不懂', run([code, kv3, "const AL=/^a[^0]$/.test(KBM);"], okL).some(s => s.includes('字符类看不懂')));
T('自测 绿：没登记 levels 的名字不管', run([code, "const z=/^q[12]$/.test(x);x=y[i];"]).length === 0);
T('自测 绿：注释里的模式不算', run([code, "// KBM==='zz'\n/* km=m=>m==='q'?m:'js'; */"]).length === 0);

// ---- 真源码 ----
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const texts = walk(path.join(DIR, 'src')).filter(f => f.endsWith('.js')).map(f => fs.readFileSync(f, 'utf8'));
const reg = JSON.parse(fs.readFileSync(path.join(DIR, 'tests/spec/kb_modes.json'), 'utf8'));
const today = process.env.NBQ_TODAY || new Date().toISOString().slice(0, 10);
// 真源码变异（每条先确认恰好 1 处，免得空转成绿）：kv 字符类多一档 / 换成 \d / 照 levels 逐个列出
const P0 = 'src/pwa/script/0285-视口.js', s0 = fs.readFileSync(path.join(DIR, P0), 'utf8'), KV = /(\bkv\s*=\s*m\s*=>\s*\/\^aria)\[([^\]]+)\]/g;
const others = texts.filter(x => x !== s0), aria = reg.modes.find(x => x.name === 'aria');
const mutKv = (name, cls, expectOk) => { const n = [...s0.matchAll(KV)].length;
  if (n !== 1 || others.length !== texts.length - 1) { T(`自测 真源码 ${name}：kv 变异点应当恰好 1 处`, false, { n }); return }
  const p = check(parse([...others, s0.replace(KV, `$1[${cls}]`)]), reg, today);
  T(`自测 真源码 ${name}`, (p.length === 0) === expectOk, p) };
if (aria && Array.isArray(aria.levels)) {
  mutKv('绿：kv 照 levels 逐个列出', aria.levels.map(x => x.slice(4)).join(''), true);
  mutKv('红：kv 多一档（未登记）', aria.levels.map(x => x.slice(4)).join('') + '9', false);
  mutKv('红：kv 换成 \\d', '\\d', false);
  // kv 以外的档位正则（AL、catch 兜底）：逐处删掉最后一档都要红；至少要有 2 处，免得正则改写后空转成绿
  const RX = /(?<=[\^|(])aria\[([^\]]+)\]/g, at = [...s0.matchAll(RX)].map(m => m.index).filter(i => !/\bkv\s*=\s*m\s*=>\s*\/$/.test(s0.slice(Math.max(0, i - 20), i - 1)));
  T('自测 真源码：kv 以外的 aria 档位正则至少 2 处（AL、catch 兜底）', at.length >= 2, { n: at.length });
  const drop = aria.levels.map(x => x.slice(4)).slice(0, -1).join('');
  for (const i of at) { const j = s0.indexOf(']', i), p = check(parse([...others, s0.slice(0, i) + 'aria[' + drop + s0.slice(j)]), reg, today);
    T(`自测 真源码 红：第 ${s0.slice(0, i).split('\n').length} 行档位正则少认一档`, p.some(s => s.includes('不一致')), p) } }
const problems = check(parse(texts), reg, today);
T('键盘模式与登记表一致、数量与期限在预算内', problems.length === 0, problems);
for (const x of reg.modes) { const d = Math.round((Date.parse(x.deleteBy) - Date.parse(today)) / 864e5); if (d >= 0 && d <= 21) console.log(`提醒：键盘模式 ${x.name} 还有 ${d} 天到删除期限 ${x.deleteBy}（到期这条守卫会红）`) }
// R002：记住实验模式必须同时记写入时刻（否则过期无从判断，12-03 那样的残留又回来了）。每处 setItem('nbq_kbmode', …) 紧跟着写 nbq_kbmode_at。
const bare = srcs => srcs.reduce((n, s) => n + (s.match(/setItem\(\s*['"]nbq_kbmode['"]/g) || []).length - (s.match(/setItem\(\s*['"]nbq_kbmode['"]\s*,[^()]*\)\s*,\s*localStorage\.setItem\(\s*['"]nbq_kbmode_at['"]/g) || []).length, 0);
const AT = "localStorage.setItem('nbq_kbmode_at',Date.now())";
T('自测 红：写 nbq_kbmode 不带写入时刻', bare([s0.replace(',' + AT, '')]) === 1, bare([s0.replace(',' + AT, '')]));
T('写 nbq_kbmode 必须带 nbq_kbmode_at（过期时间）', bare(texts) === 0, bare(texts));
console.log(`\nkb_mode_registry: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
