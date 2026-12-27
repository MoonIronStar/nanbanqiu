// 测试失败按原因归类（复盘 12-24 §11 T7）：环境 / 偶发 / 真红；三类样例各一份 + 断言名不算环境 + CLI 注解 + 周报汇总
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { classify, summarize, noticeLine, parseNotice, envSign } from '../../tools/lib/fail_class.mjs';
import { failClasses, ledger } from '../../tools/weekly_metrics.mjs';
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + JSON.stringify(x).slice(0, 300) : '')) };
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), LIB = path.join(ROOT, 'tools/lib/fail_class.mjs');
// 三类样例（取自真实运行的失败形态）
const envR = { id: 'frontend/buddies', ok: false, env: '', why: ['退出码 1'], fails: ["browserType.launch: Executable doesn't exist at /opt/pw-browsers/chromium"] };
const flakyR = { id: 'pg/watch_member', ok: true, note: '偶发：首跑失败、重跑通过（首跑：缺少 /watch_member: \\d+ passed/）' };
const realR = { id: 'unit/collab_board', ok: false, env: '', why: ['缺少 /\\d+ passed, 0 failed/', '出现 "FAIL"'], fails: ['FAIL 要复核 + CI 在跑 → 球在复核'] };
T('样例：缺浏览器 → 环境', classify(envR) === 'env');
T('样例：首跑红重跑绿 → 偶发', classify(flakyR) === 'flaky');
T('样例：断言没过 → 真红', classify(realR) === 'real');
T('通过且不是偶发 → 不归类', classify({ id: 'x', ok: true }) === null);
T('run_all 已判出资源耗尽（env 字段）→ 环境', classify({ id: 'x', ok: false, env: 'ENFILE', why: [], fails: [] }) === 'env');
for (const [s, want] of [['connect ECONNREFUSED 127.0.0.1:5432', 'ECONNREFUSED'], ['HTTP 403 from preview', 'HTTP 403'], ['net::ERR_NAME_NOT_RESOLVED', 'net::ERR_NAME_NOT_RESOLVED'], ['503 Service Unavailable', '503 Service Unavailable'], ['Error: EMFILE: too many', 'EMFILE']])
  T(`环境特征：${want}`, envSign(s) === want, envSign(s));
T('断言名里带环境字样（FAIL 网络断开时提示 ECONNREFUSED）→ 仍是真红', classify({ id: 'x', ok: false, why: ['出现 "FAIL"'], fails: ['FAIL 网络断开时提示 ECONNREFUSED'] }) === 'real');
T('日志尾巴里的环境报错也认（why / fails 没写）', classify({ id: 'x', ok: false, why: ['退出码 1'], fails: [] }, 'Error: socket hang up\n    at …') === 'env');
T('日志尾巴里 PASS 行带环境字样不算', classify({ id: 'x', ok: false, why: ['退出码 1'], fails: [] }, 'PASS 403 时显示登录提示') === 'real');
const s = summarize([envR, flakyR, realR, { id: 'ok', ok: true }]);
T('汇总：三类各一', s.env.length === 1 && s.flaky.length === 1 && s.real.length === 1, s);
const line = noticeLine(s);
T('注解一行：先三类次数，再各类的测试名', /^环境 1 · 偶发 1 · 真红 1｜环境：frontend\/buddies｜偶发：pg\/watch_member｜真红：unit\/collab_board$/.test(line), line);
T('周报能读回注解的三类次数', JSON.stringify(parseNotice(line)) === '{"env":1,"flaky":1,"real":1}');
{ const d = fs.mkdtempSync(path.join(os.tmpdir(), 'fc_')); fs.mkdirSync(path.join(d, 'logs'));
  fs.writeFileSync(path.join(d, 'results.json'), JSON.stringify({ results: [realR, { id: 'pg/api', ok: false, env: '', why: ['退出码 1'], fails: [] }] }));
  fs.writeFileSync(path.join(d, 'logs', 'pg__api.log'), 'starting\nError: could not connect to server: Connection refused\n');
  const r = spawnSync(process.execPath, [LIB, d], { encoding: 'utf8' });
  T('CLI：读报告目录和日志，打印一条「失败分类」注解', r.status === 0 && /^::notice title=失败分类::环境 1 · 偶发 0 · 真红 1/.test(r.stdout.trim()), r.stdout + r.stderr);
  fs.writeFileSync(path.join(d, 'results.json'), JSON.stringify({ results: [{ id: 'a', ok: true }] }));
  T('CLI：全绿 → 不打印', spawnSync(process.execPath, [LIB, d], { encoding: 'utf8' }).stdout === '');
  T('CLI：没有报告 → 静默退出 0', spawnSync(process.execPath, [LIB, path.join(d, 'nope')], { encoding: 'utf8' }).status === 0); }
for (const f of ['tests.yml', 'tests-fast.yml', 'local-tests.yml'])
  T(`${f} 的结果注解步骤调用 fail_class（失败不挡）`, /node tools\/lib\/fail_class\.mjs "\$R" \|\| true/.test(fs.readFileSync(path.join(ROOT, '.github/workflows', f), 'utf8')));
T('metrics 工作流稀疏检出带上 fail_class', /tools\/lib\/fail_class\.mjs/.test(fs.readFileSync(path.join(ROOT, '.github/workflows/metrics.yml'), 'utf8')));
// 周报
const annots = [{ run_id: 1, wf: 'local-tests', level: 'notice', title: '失败分类', message: '环境 2 · 偶发 0 · 真红 1｜…' }, { run_id: 2, wf: 'tests', level: 'warning', title: '偶发失败（重跑通过）', message: 'x' },
  { run_id: 2, wf: 'tests', level: 'failure', title: 'unit/a', message: 'm' }, { run_id: 3, wf: 'local-tests', level: 'failure', title: 'unit/b', message: 'm' }];
const fc = failClasses(annots);
T('周报：三类合计、按工作流分', fc.env === 2 && fc.flaky === 1 && fc.real === 1 && fc.runs === 2 && fc.byWf['local-tests'].env === 2 && fc.byWf.tests.flaky === 1, fc);
T('周报：没有注解数据 → null（显示「—」）', failClasses(null) === null);
T('影子捕获账只记 tests 的红（本机测试代跑的不混进来）', (L => L.rows.some(r => r.id === 'unit/a') && !L.rows.some(r => r.id === 'unit/b'))(ledger(annots, 1)));
console.log(`fail_class: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
