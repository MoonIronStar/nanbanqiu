// tools/lib/actions_usage.mjs 的守卫（11-29，Actions 分钟治理 P0）：计费口径写错会让「省了多少分钟」的结论全错，所以单独测。
import { jobMinutes, summarize, budgetLevel, wfName, MAX_JOB_MIN, categorizeRuns, summarizeByCategory, withRetry, fetchAll, dedupeJobs, gapLevel, isTransient, validArgs } from '../../tools/lib/actions_usage.mjs';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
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

// ⑤ 取数：只对临时错误重试；取不到的要记账；其他错误直接失败（12-06：502 被静默跳过，用量少算还看不出来）
const err = t => Object.assign(new Error(t), { stderr: t }), noSleep = { sleep: async () => {} };
const flaky = (n, text, v = 'ok') => { let c = 0; const f = async () => { if (++c <= n) throw err(text); return v }; f.calls = () => c; return f };
{ const f = flaky(2, 'gh: Server Error (HTTP 502)'); T('502 两次后成功：重试 3 次拿到值', await withRetry(f, noSleep) === 'ok' && f.calls() === 3, f.calls()) }
{ const f = flaky(9, 'gh: Not Found (HTTP 404)'); T('404 不重试', await withRetry(f, noSleep).then(() => false, () => f.calls() === 1), f.calls()) }
{ const f = flaky(9, 'gh: API rate limit exceeded for user (HTTP 429)'); T('额度用完不重试', await withRetry(f, noSleep).then(() => false, () => f.calls() === 1), f.calls()) }
{ const waits = [], f = flaky(1, 'gh: You have exceeded a secondary rate limit (HTTP 403)'); await withRetry(f, { sleep: async ms => waits.push(ms) }); T('次级限流重试且至少等 60 秒', f.calls() === 2 && waits[0] >= 60000, waits) }
{ const r = await fetchAll([{ id: 1 }, { id: 2 }, { id: 3 }], async it => { if (it.id === 2) throw err('HTTP 503'); return [it.id] }, { retry: noSleep });
  T('重试后仍失败的记进 missing，其余照取', r.missing.join() === '2' && [...r.got.keys()].sort().join() === '1,3', r.missing) }
T('各类网络错误和坏 JSON 都算临时错误', ['Get "u": EOF', 'http2: server sent GOAWAY', 'context deadline exceeded', 'operation timed out', 'network is unreachable', 'timeout awaiting response headers', 'unexpected EOF', 'dial tcp: x', 'read: connection reset'].every(t => isTransient(err(t))) && !isTransient(err('HTTP 404')));
{ let calls = 0; const r = await fetchAll(Array.from({ length: 50 }, (_, id) => ({ id })), async () => { calls++; throw err('HTTP 502') }, { n: 2, retry: { ...noSleep, tries: 2 }, maxMissing: 1 }); T('缺口超限就熔断，没取的也记进 missing', calls <= 8 && r.missing.length === 50, [calls, r.missing.length]) }
T('参数校验：错日期、起晚于止、非数字都拒', validArgs({ since: '2026-11-01', until: '2026-11-01', sample: 0, budget: 0, reserve: 300 }) && ['2026-11-1x', '2026/11/01', '2026-11-02', '2026-02-30'].every(since => !validArgs({ since, until: '2026-11-01', sample: 0, budget: 0, reserve: 0 })) && !validArgs({ since: '2026-11-01', until: '2026-11-01', sample: 0, budget: 0, reserve: NaN }));
T('401 让整次取数失败', await fetchAll([{ id: 1 }], async () => { throw err('HTTP 401') }, { retry: noSleep }).then(() => false, () => true));
T('缺口：0 完整；1/200 标不完整但不失败；3/200 失败；列表截断失败', !gapLevel(0, 200).incomplete && gapLevel(1, 200).incomplete && !gapLevel(1, 200).fail && gapLevel(3, 200).fail && gapLevel(0, 200, ['x']).fail);
T('沿用的成功 job 只算一次，重跑过的各算各的', dedupeJobs([J('a', 'b'), J('a', 'b'), J('c', 'd')]).length === 2);

// ⑥ 命令行端到端：PATH 里放假 gh，看首行、退出码、是否真带 filter=all
{ const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nbq-usage-')), script = fileURLToPath(new URL('../../tools/lib/actions_usage.mjs', import.meta.url));
  fs.writeFileSync(path.join(dir, 'gh'), `#!/usr/bin/env node
const a = process.argv.slice(2).join(' '), E = process.env, die = t => { console.error(t); process.exit(1) }, out = v => console.log(JSON.stringify(v));
if (E.LIST && a.includes('/runs?')) die(E.LIST);
if (a.includes('rate_limit')) out({ resources: { core: { remaining: +(E.LEFT || 5000), reset: 0 } } });
else if (a.includes('/jobs')) { if (!a.includes('filter=all')) die('HTTP 400'); if (a.includes('/runs/2/') && E.BAD) die(E.BAD); const j = { name: 'j', started_at: '2026-11-01T00:00:00Z', completed_at: E.OPEN ? null : '2026-11-01T00:02:00Z' }; out([{ jobs: [j, j] }]) }
else if (E.HOURS && a.includes('..')) { const h = +/T(\\d\\d):00:00Z\\.\\.\\d{4}-\\d\\d-\\d\\dT\\1:59:59Z/.exec(a)[1], ids = h === 3 ? [1, 2] : h === 23 ? [3] : []; out([{ total_count: h === 23 ? +E.HOURS : ids.length, workflow_runs: ids.map(id => ({ id, path: 'tests.yml', event: 'push', conclusion: 'success', head_sha: 's' + id })) }]) }
else out([{ total_count: +(E.TOTAL || 2), workflow_runs: [1, 2].map(id => ({ id, path: E.SPLIT && id === 2 ? 'x.yml' : 'tests.yml', event: 'push', conclusion: 'success', head_sha: 's' + id })) }]);
`, { mode: 0o755 });
  const go = (env = {}, extra = []) => spawnSync(process.execPath, [script, '--since=2026-11-01', '--until=2026-11-01', ...extra], { encoding: 'utf8', env: { ...process.env, PATH: dir + path.delimiter + process.env.PATH, NBQ_RETRY_MS: '1', ...env } });
  const first = r => r.stdout.split('\n')[0];
  let r = go(); T('全取到：退出 0、首行不标不完整、2 次运行 4 分钟', r.status === 0 && !first(r).includes('不完整') && first(r).includes('估算 4 分钟'), [r.status, r.stdout, r.stderr]);
  r = go({ BAD: 'HTTP 502' }); T('一半取不到：退出 3、首行标不完整、写明条数', r.status === 3 && first(r).startsWith('【不完整】') && r.stdout.includes('取不到 1/2'), [r.status, r.stdout]);
  r = go({ BAD: 'HTTP 502' }, ['--breakdown=tests.yml']); T('--breakdown 同样不静默少算', r.status === 3 && first(r).startsWith('【不完整】'), [r.status, r.stdout]);
  r = go({ BAD: 'HTTP 401' }); T('401：退出 1、不出报表', r.status === 1 && first(r).includes('没有出报表') && !r.stdout.includes('估算'), [r.status, r.stdout]);
  r = go({ TOTAL: '1500' }); T('运行列表被截断：退出 3 并写明', r.status === 3 && r.stdout.includes('只取到 2/1500'), [r.status, r.stdout]);
  r = go({ TOTAL: '1500', HOURS: '1' }); T('超限那天按小时重取：取全、去重、不标不完整', r.status === 0 && !first(r).includes('不完整') && first(r).includes('3 次运行') && first(r).includes('估算 6 分钟'), [r.status, r.stdout, r.stderr]);
  r = go({ TOTAL: '1500', HOURS: '1200' }); T('某小时仍超限：退出 3、点名那个小时', r.status === 3 && first(r).startsWith('【不完整】') && r.stdout.includes('2026-11-01 23 时只取到 1/1200'), [r.status, r.stdout]);
  r = go({ LEFT: '301' }); T('额度不够：不开跑、退出 3', r.status === 3 && first(r).includes('没开跑'), [r.status, r.stdout]);
  r = spawnSync(process.execPath, [script, '--since=2026-12-21', '--until=2026-12-27', '--budget=6000'], { encoding: 'utf8', env: { ...process.env, PATH: dir + path.delimiter + process.env.PATH } });
  T('整月外推按窗口天数（4 分钟 × 31 ÷ 7 = 18），不按结束日的日号（会得 5）', r.stdout.includes('整月预计 18（ok；按这 7 天外推）'), r.stdout);
  r = go({}, ['--budget=1']); T('超预算仍是退出 2', r.status === 2, [r.status, r.stdout]);
  r = go({ OPEN: '1' }); T('job 没结束：标不完整并写条数', r.status === 0 && first(r).startsWith('【不完整】') && r.stdout.includes('还没结束'), [r.status, r.stdout]);
  r = go({ BAD: 'HTTP 502', SPLIT: '1' }); T('整个 workflow 取不到：点名并退出 3', r.status === 3 && r.stdout.includes('x.yml') && r.stdout.includes('没取到的 workflow'), [r.status, r.stdout]);
  r = go({ BAD: 'HTTP 502' }, ['--budget=1']); T('超预算又缺数据：退出 3 优先', r.status === 3, [r.status, r.stdout]);
  r = go({ LIST: 'gh: API rate limit exceeded (HTTP 403)' }); T('列运行时额度用完：退出 3', r.status === 3 && first(r).includes('不完整'), [r.status, r.stdout]);
  r = spawnSync(process.execPath, [script, '--since=2026-11-1x'], { encoding: 'utf8' }); T('错日期：退出 1，不出 0 分钟报表', r.status === 1 && !r.stdout.includes('估算'), [r.status, r.stdout]);
  fs.rmSync(dir, { recursive: true, force: true }) }

console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
