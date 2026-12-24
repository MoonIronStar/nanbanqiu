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
  fs.rmSync(path.join(d, 'tests/spec/release_contract.d'), { recursive: true });
  T('没有 .d 目录也能读（等于主文件）', JSON.stringify(loadReleaseContract(d)) === JSON.stringify(base)); }
{ const real = loadReleaseContract(ROOT), raw = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/spec/release_contract.json'), 'utf8'));
  T('仓库里的整张表能读（没有重复登记）', real && typeof real.flags === 'object');
  T('影子比对：主文件里的每一项在合并结果里原样还在', Object.keys(raw).every(k => k === '说明' || JSON.stringify(real[k]).length >= JSON.stringify(raw[k]).length && (Array.isArray(raw[k]) ? raw[k].every(x => real[k].some(y => JSON.stringify(y) === JSON.stringify(x))) : Object.entries(raw[k] || {}).every(([kk, vv]) => JSON.stringify(real[k][kk]) === JSON.stringify(vv))))); }
for (const f of ['tests/unit/release_safety.mjs', 'tests/unit/ao_guard.mjs', 'tests/unit/prompt_scenarios.mjs', 'tools/weekly_metrics.mjs']) {
  const s = fs.readFileSync(path.join(ROOT, f), 'utf8');
  T(`${f} 走 loadReleaseContract，不直接读主文件`, /loadReleaseContract/.test(s) && !/readFileSync\([^)]*release_contract\.json/.test(s) && !/rd\('tests\/spec\/release_contract\.json'\)/.test(s));
}
{ const wf = fs.readFileSync(path.join(ROOT, '.github/workflows/metrics.yml'), 'utf8');
  T('metrics 工作流稀疏检出带上 .d 和读取入口', /tests\/spec\/release_contract\.d\//.test(wf) && /tests\/lib\/release_contract\.mjs/.test(wf)); }
console.log(`release_contract_d: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
