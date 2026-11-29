// tools/lib/actions_usage.mjs 的守卫（11-29，Actions 分钟治理 P0）：计费口径写错会让「省了多少分钟」的结论全错，所以单独测。
import { jobMinutes, summarize, budgetLevel, wfName, MAX_JOB_MIN, categorizeRuns, summarizeByCategory } from '../../tools/lib/actions_usage.mjs';
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (!ok && x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const J = (a, b, name = 'j') => ({ name, started_at: a, completed_at: b });

// ① 每个 job 向上取整到整分钟
T('61 秒 = 2 分钟', jobMinutes(J('2026-11-01T00:00:00Z', '2026-11-01T00:01:01Z')) === 2);
T('恰好 60 秒 = 1 分钟', jobMinutes(J('2026-11-01T00:00:00Z', '2026-11-01T00:01:00Z')) === 1);
T('0 秒 = 0 分钟', jobMinutes(J('2026-11-01T00:00:00Z', '2026-11-01T00:00:00Z')) === 0);
T('缺开始 / 缺结束 / 倒挂 = 0', jobMinutes({}) === 0 && jobMinutes(J(null, '2026-11-01T00:00:00Z')) === 0 && jobMinutes(J('2026-11-01T00:05:00Z', '2026-11-01T00:00:00Z')) === 0);
T('workflow 名取路径最后一段', wfName({ path: '.github/workflows/tests.yml' }) === 'tests.yml' && wfName({ name: 'x' }) === 'x' && wfName({}) === '?');

// ② 汇总：跳过的运行不计、取消的计入次数、同一提交号跑多次算重跑、超长 job（等审批）单列不进合计
const runs = [
  { id: 1, path: '.github/workflows/tests.yml', event: 'pull_request', conclusion: 'success', head_sha: 'a' },
  { id: 2, path: '.github/workflows/tests.yml', event: 'pull_request', conclusion: 'cancelled', head_sha: 'a' },
  { id: 3, path: '.github/workflows/tests.yml', event: 'push', conclusion: 'skipped', head_sha: 'b' },
  { id: 4, path: '.github/workflows/staging-migrate.yml', event: 'workflow_dispatch', conclusion: 'success', head_sha: 'c' },
];
const jobs = { 1: [J('2026-11-01T00:00:00Z', '2026-11-01T00:04:10Z'), J('2026-11-01T00:00:00Z', '2026-11-01T00:03:00Z')], 2: [J('2026-11-01T00:00:00Z', '2026-11-01T00:01:00Z')], 4: [J('2026-11-01T00:00:00Z', '2026-11-04T16:44:00Z', 'migrate')] };
const s = summarize(runs, jobs), t = s.rows.find(r => r.wf === 'tests.yml'), m = s.rows.find(r => r.wf === 'staging-migrate.yml');
T('tests.yml：跳过的不算运行，2 次（成功 + 取消）', t.runs === 2 && t.skipped === 1 && t.cancelled === 1, t);
T('tests.yml 分钟 = 5 + 3 + 1 = 9', t.minutes === 9 && t.estMinutes === 9, t);
T('同一提交号跑 2 次 → 重跑提交号 1 / 提交号 1 个', t.rerunShas === 1 && t.shas === 1, t);
T('等审批的超长 job 不计费、单列', m.minutes === 0 && s.outliers.length === 1 && s.outliers[0].job === 'migrate' && s.outliers[0].minutes > MAX_JOB_MIN, s.outliers);
T('合计 = 各行估算之和，按分钟从多到少排', s.total === 9 && s.rows[0].wf === 'tests.yml', s.rows.map(r => r.wf));

// ③ 抽样外推：取到 1 个、共 4 次运行 → 单次分钟 × 4
const r4 = [1, 2, 3, 4].map(id => ({ id, path: 'w.yml', event: 'push', conclusion: 'success', head_sha: 's' + id }));
const e = summarize(r4, { 1: [J('2026-11-01T00:00:00Z', '2026-11-01T00:02:00Z')] }).rows[0];
T('抽样 1/4 外推：2 分钟 × 4 = 8', e.sampled === 1 && e.runs === 4 && e.estMinutes === 8 && e.perRun === 2, e);
T('完全没取到明细 → 估算 0（不凭空编数）', summarize(r4, {}).rows[0].estMinutes === 0);

// ④ 预算外推：第 10 天用了 2000，整月 30 天 → 预计 6000
T('预算 8000：预计 6000 = 75% → ok', budgetLevel(2000, 8000, 10, 30).level === 'ok' && budgetLevel(2000, 8000, 10, 30).projected === 6000);
T('预算 7000：预计 6000 > 75% → warn', budgetLevel(2000, 7000, 10, 30).level === 'warn');
T('预算 5000：预计 6000 → over', budgetLevel(2000, 5000, 10, 30).level === 'over');

// ④ 按重复类型拆（P3 判断）：草稿不算「第一次」、main push 看之前有没有成功的 PR 运行、取消单列
{ const R = (id, sha, event, conclusion, at, title = '') => ({ id, head_sha: sha, event, conclusion, created_at: at, title });
  const rs = [R(1, 'a', 'pull_request', 'success', '2026-11-01T01', '未测：草稿 · x'), R(2, 'a', 'pull_request', 'success', '2026-11-01T02'), R(3, 'a', 'push', 'success', '2026-11-01T03'),
    R(4, 'b', 'push', 'success', '2026-11-01T04'), R(5, 'c', 'pull_request', 'cancelled', '2026-11-01T05'), R(6, 'c', 'pull_request', 'success', '2026-11-01T06'), R(7, 'c', 'pull_request', 'success', '2026-11-01T07'),
    R(8, 'd', 'push', 'skipped', '2026-11-01T08'), R(9, 'e', 'workflow_dispatch', 'success', '2026-11-01T09')];
  const c = categorizeRuns(rs);
  T('草稿运行单列，不当「第一次」', c.get(1) === '草稿 PR（没开机器）' && c.get(2) === 'PR 运行（这个提交号第一次）', [...c]);
  T('main push：这个提交号 PR 上已测过 = 复用类；没测过 = 单列', c.get(3) === 'main push（这个提交号 PR 上已测过）' && c.get(4) === 'main push（没测过的提交号）', [...c]);
  T('取消单列；同提交号第二次非取消 PR 运行 = 再跑；跳过的不进表', c.get(5) === '被取消的 PR 运行' && c.get(6) === 'PR 运行（这个提交号第一次）' && c.get(7) === 'PR 运行（同提交号再跑）' && !c.has(8) && c.get(9) === '手动触发', [...c]);
  const sb = summarizeByCategory(rs, { 2: 14, 3: 1, 4: 25, 5: 6, 6: 14, 7: 14, 9: 9 });
  T('按分钟从多到少汇总，合计 = 各类之和', sb.total === 83 && sb.rows[0].minutes === 28 && sb.rows.reduce((s, r) => s + r.minutes, 0) === 83, sb) }

console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
