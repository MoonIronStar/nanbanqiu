// 举报刚提交成功，却被「提交之前就发出去的读取」盖掉（12-28，main 上 e2e_fullstack 偶发红：提示已收到、本机记录是空的）。
// 规则：读取发出之后本机记下的举报，这次读到的清单里没有也要留着；读取发出之前的，仍以服务器为准。
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const DIR = process.env.NBQ_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let pass = 0, fail = 0; const eq = (n, got, want) => { JSON.stringify(got) === JSON.stringify(want) ? pass++ : (fail++, console.log('FAIL ' + n, JSON.stringify({ got, want }))) };
const src = fs.readFileSync(path.join(DIR, 'src/shared/script/0495-接口调用.js'), 'utf8');
const from = src.indexOf('function nbqApplyReports('), to = src.indexOf('// 赛后记录（第 6 轮 6d）', from);
const load = () => { const g = { REPORTS: [], ME: { id: 'me' }, nbqMs: x => +new Date(x), Date: { now: () => g.now }, now: 0, NBQ_NET: null }; vm.createContext(g); vm.runInContext(src.slice(from, to), g); return g };
const local = (id, at) => ({ id, reporter_id: 'me', target_type: 'user', target_id: 'p', status: 'open', created_at: at });
const srv = [{ target_type: 'user', target_id: 'p', reason: 'harass', created_at: 0 }];
const ids = g => g.REPORTS.map(r => r.id);

let g = load(); g.REPORTS = [local('r1', 200)]; g.nbqApplyReports([], 'me', 100);
eq('读取发出后才提交的举报，旧清单盖不掉', ids(g), ['r1']);
g = load(); g.REPORTS = [local('r1', 50)]; g.nbqApplyReports([], 'me', 100);
eq('读取发出前的本机记录，以服务器为准（后台处理完就消失）', ids(g), []);
g = load(); g.REPORTS = [local('r1', 200)]; g.nbqApplyReports(srv, 'me', 100);
eq('服务器清单里已有同一对象：只留服务器那条，不重复', ids(g), ['srvuserp']);
g = load(); g.REPORTS = [local('srvuserp', 200)]; g.nbqApplyReports([], 'me', 100);
eq('上一次读来的记录不算本机新记的', ids(g), []);

(async () => {
  g = load(); g.now = 100;
  g.NBQ_NET = { get: async () => { g.REPORTS.unshift(local('r2', 150)); return { ok: true, data: { reports: [] } } } };
  await g.nbqReportsPull();
  eq('单独重读「我的举报」期间提交的，也留着', ids(g), ['r2']);
  console.log(`report_race: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
