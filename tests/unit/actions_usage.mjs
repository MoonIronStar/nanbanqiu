// tools/lib/actions_usage.mjs 的守卫（11-29，Actions 分钟治理 P0）：计费口径写错会让「省了多少分钟」的结论全错，所以单独测。
import { jobMinutes, summarize, budgetLevel, wfName, MAX_JOB_MIN } from '../../tools/lib/actions_usage.mjs';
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
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
