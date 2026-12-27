// release_contract.d（12-25，复盘 12-24 §11 T4）：主文件 + 小文件合并读；重复登记报错不覆盖；四个读的地方都走同一个入口
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { fileURLToPath } from 'node:url';
import { mergeContract, loadReleaseContract } from '../lib/release_contract.mjs';
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + JSON.stringify(x).slice(0, 300) : '')) };
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const base = { 说明: 'x', flags: { A_ON: true }, flag_meta: { A_ON: { owner: 'o' } }, switches: ['off_a'], api_routes: [] };
const m = mergeContract(base, [['b.json', { flags: { B_ON: false }, flag_meta: { B_ON: { owner: 'p' } }, switches: ['off_b'] }]]);
T('对象按键合并', m.flags.A_ON === true && m.flags.B_ON === false && m.flag_meta.B_ON.owner === 'p');
T('数组拼接', JSON.stringify(m.switches) === '["off_a","off_b"]');
T('不改主文件对象', !('B_ON' in base.flags));
const thr = f => { try { f(); return '' } catch (e) { return e.message } };
T('同一开关在主文件和小文件都登记 → 报错', /flags\.A_ON 重复登记/.test(thr(() => mergeContract(base, [['x.json', { flags: { A_ON: false } }]]))));
T('两个小文件登记同一个 → 报错', /B_ON 重复登记/.test(thr(() => mergeContract(base, [['x.json', { flags: { B_ON: true } }], ['y.json', { flags: { B_ON: true } }]]))));
T('数组重复 → 报错', /off_a/.test(thr(() => mergeContract(base, [['x.json', { switches: ['off_a'] }]]))));
T('类型不对 → 报错', /不是数组/.test(thr(() => mergeContract(base, [['x.json', { flags: ['A'] }]]))));
T('小文件里的说明不并进去', mergeContract(base, [['x.json', { 说明: 'y' }]]).说明 === 'x');
{ const d = fs.mkdtempSync(path.join(os.tmpdir(), 'rc_')); fs.mkdirSync(path.join(d, 'tests/spec/release_contract.d'), { recursive: true });
  fs.writeFileSync(path.join(d, 'tests/spec/release_contract.json'), JSON.stringify(base));
  fs.writeFileSync(path.join(d, 'tests/spec/release_contract.d/NBQ_Z_ON.json'), JSON.stringify({ flags: { Z_ON: true } }));
  fs.writeFileSync(path.join(d, 'tests/spec/release_contract.d/README.md'), '# x');
  T('目录读取：只读 .json，README 不算', loadReleaseContract(d).flags.Z_ON === true);
  // 12-25（#1885 复核 ①）：小文件 JSON 写坏 / 顶层不是对象 → 报错要带文件名，不然一长串 JSON 报错找不到是哪个文件
  for (const [f, body, why] of [['BAD.json', '{"flags":{', 'JSON 格式错'], ['ARR.json', '[1]', '顶层不是对象'], ['NUL.json', 'null', '顶层不是对象'], ['STR.json', '"x"', '顶层不是对象']]) {
    const p = path.join(d, 'tests/spec/release_contract.d', f); fs.writeFileSync(p, body);
    const msg = thr(() => loadReleaseContract(d)); fs.rmSync(p);
    T(`小文件 ${f}（${why}）→ 报错带文件名`, msg.includes('release_contract.d/' + f) && msg.includes(why), msg); }
  fs.rmSync(path.join(d, 'tests/spec/release_contract.d'), { recursive: true });
  T('没有 .d 目录也能读（等于主文件）', JSON.stringify(loadReleaseContract(d)) === JSON.stringify(base)); }
{ const real = loadReleaseContract(ROOT), raw = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/spec/release_contract.json'), 'utf8'));
  T('仓库里的整张表能读（没有重复登记）', real && typeof real.flags === 'object');
  T('影子比对：主文件里的每一项在合并结果里原样还在', Object.keys(raw).every(k => k === '说明' || JSON.stringify(real[k]).length >= JSON.stringify(raw[k]).length && (Array.isArray(raw[k]) ? raw[k].every(x => real[k].some(y => JSON.stringify(y) === JSON.stringify(x))) : Object.entries(raw[k] || {}).every(([kk, vv]) => JSON.stringify(real[k][kk]) === JSON.stringify(vv))))); }
// 12-25（#1885 复核 ③）：「不直接读主文件」不靠括号正则（变量拼路径、调用里套括号、import json 都会漏），改成按文件名字串搜：
//   代码里出现以 release_contract.json 结尾的字符串字面量（后面紧跟引号）就算直接读；注释和提示文字里提到文件名不算
const readsMainDirectly = src => ["'", '"', '`'].some(q => src.includes('release_contract.json' + q));
for (const [n, src, want] of [
  ['变量拼路径再读', "const P = path.join(ROOT, 'tests/spec/release_contract.json'); JSON.parse(fs.readFileSync(P, 'utf8'))", true],
  ['调用里套括号', "fs.readFileSync(path.join(dir(), 'release_contract.json'), 'utf8')", true],
  ['import json', 'import C from "../spec/release_contract.json" with { type: "json" }', true],
  ['模板字符串', 'rd(`tests/spec/release_contract.json`)', true],
  ['注释提到文件名', '// 登记表 tests/spec/release_contract.json 是棘轮', false],
  ['提示文字提到文件名', 'warn.push(`改 release_contract.json 的 review_by`)', false],
  ['读小文件目录', "path.join(spec, 'release_contract.d')", false]]) T(`主文件检查：${n}`, readsMainDirectly(src) === want, src);
for (const f of ['tests/unit/release_safety.mjs', 'tests/unit/ao_guard.mjs', 'tests/unit/prompt_scenarios.mjs', 'tools/weekly_metrics.mjs']) {
  const s = fs.readFileSync(path.join(ROOT, f), 'utf8');
  T(`${f} 走 loadReleaseContract，不直接读主文件`, /loadReleaseContract/.test(s) && !readsMainDirectly(s));
}
{ const wf = fs.readFileSync(path.join(ROOT, '.github/workflows/metrics.yml'), 'utf8');
  T('metrics 工作流稀疏检出带上 .d 和读取入口', /tests\/spec\/release_contract\.d\//.test(wf) && /tests\/lib\/release_contract\.mjs/.test(wf)); }
console.log(`release_contract_d: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
