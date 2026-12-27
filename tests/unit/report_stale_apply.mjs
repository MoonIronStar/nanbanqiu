// e2e 偶发红（main 12-27 定时完整测试等）：点举报成功后，一次更早发出的读取结果回来，把「已举报」抹掉。
// 守：刚在本机提交成功的举报，15 秒内不被不含它的服务器列表抹掉；更早的仍以服务器为准（后台处理后可重新举报）。
import fs from 'fs'; import path from 'path'; import vm from 'vm';
const DIR = process.argv[2] || process.cwd();
const src = fs.readFileSync(path.join(DIR, 'src/shared/script/0495-接口调用.js'), 'utf8');
const fn = src.slice(src.indexOf('function nbqApplyReports('), src.indexOf('// 向服务器重读「我的举报」'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x) : '')) };
const run = (local, list) => { const c = { REPORTS: local, nbqMs: Date.parse, Date }; vm.createContext(c); vm.runInContext(fn + `;nbqApplyReports(${JSON.stringify(list)},'me')`, c); return c.REPORTS.map(r => r.target_id) };
const rec = (id, target, age) => ({ id, reporter_id: 'me', target_type: 'user', target_id: target, status: 'open', created_at: Date.now() - age });
T('刚提交的不被较早的空列表抹掉', JSON.stringify(run([rec('rabc0', 'p', 1000)], [])) === '["p"]');
T('超过 15 秒：以服务器为准', run([rec('rabc0', 'p', 20000)], []).length === 0);
T('上次从服务器读来的：以服务器为准', run([rec('srvuserp', 'p', 1000)], []).length === 0);
T('服务器列表已含它：只留一条', run([rec('rabc0', 'p', 1000)], [{ target_type: 'user', target_id: 'p', reason: 'harass', created_at: new Date().toISOString() }]).length === 1);
T('重复提示补记的（dup…）同样保住', run([rec('dupuserp', 'p', 1000)], []).length === 1);
console.log(`report_stale_apply: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
