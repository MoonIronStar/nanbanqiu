// Actions 分钟用量的纯函数（11-29，方案「Actions 分钟治理」P0）：把运行列表 + 每个运行的 job 列表算成按 workflow 分组的报表。
//   计费口径：每个 job 的分钟 = ceil((completed_at − started_at) / 60s)，与 GitHub 向上取整一致；没开始 / 没结束 / 时间倒挂的 job 记 0。
//   等审批的 job 墙钟可达几十小时但不计费（11 月 staging-migrate 就这样被高估了 6,000 分钟），所以 maxJobMin 之上的 job 单独列出、不进合计。
//   本文件只做计算，不联网；取数在 tools/lib/actions_usage.mjs。
export const MAX_JOB_MIN = 360;   // GitHub 单 job 上限 6 小时；超过的一定是等待或数据异常

export const jobMinutes = j => {
  const a = Date.parse(j?.started_at), b = Date.parse(j?.completed_at);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return 0;
  return Math.ceil((b - a) / 60000);
};
export const wfName = r => String(r?.path || r?.name || '?').split('/').pop();

// runs: [{id,path,event,conclusion,head_sha,run_attempt}]；jobsByRun: { [id]: [{started_at,completed_at}] }（没取到的运行可缺省）
// 返回 { rows: [{wf, runs, sampled, minutes, estMinutes, perRun, cancelled, rerunShas, events}], total, outliers }
export function summarize(runs, jobsByRun = {}, { maxJobMin = MAX_JOB_MIN } = {}) {
  const by = new Map(), outliers = [];
  for (const r of runs) {
    const w = wfName(r); let x = by.get(w);
    if (!x) by.set(w, x = { wf: w, runs: 0, skipped: 0, sampled: 0, minutes: 0, cancelled: 0, shas: new Map(), events: {} });
    x.events[r.event] = (x.events[r.event] || 0) + 1;
    if (r.conclusion === 'skipped') { x.skipped++; continue }
    x.runs++; if (r.conclusion === 'cancelled') x.cancelled++;
    x.shas.set(r.head_sha, (x.shas.get(r.head_sha) || 0) + 1);
    const jobs = jobsByRun[r.id]; if (!jobs) continue;
    x.sampled++;
    for (const j of jobs) { const m = jobMinutes(j); if (m > maxJobMin) { outliers.push({ wf: w, run: r.id, job: j.name, minutes: m }); continue } x.minutes += m }
  }
  const rows = [...by.values()].map(x => {
    const est = x.sampled ? Math.round(x.minutes * x.runs / x.sampled) : 0;   // 抽样外推；全量取数时 sampled = runs，est = minutes
    return { wf: x.wf, runs: x.runs, skipped: x.skipped, sampled: x.sampled, minutes: x.minutes, estMinutes: est,
      perRun: x.runs ? +(est / x.runs).toFixed(1) : 0, cancelled: x.cancelled,
      rerunShas: [...x.shas.values()].filter(n => n > 1).length, shas: x.shas.size, events: x.events };
  }).sort((a, b) => b.estMinutes - a.estMinutes);
  return { rows, total: rows.reduce((s, r) => s + r.estMinutes, 0), outliers };
}

// 预算判定：给定月预算和已用（外推）分钟，按已过去的天数线性外推整月；返回 { projected, level }。
//   level: ok（预计 ≤ 预算 75%）/ warn（75%–100%）/ over（> 预算）；daysIn 为本月已过天数（含今天），daysInMonth 为本月天数。
export function budgetLevel(usedMin, budgetMin, daysIn, daysInMonth) {
  const projected = daysIn > 0 ? Math.round(usedMin * daysInMonth / daysIn) : usedMin;
  const level = projected > budgetMin ? 'over' : projected > budgetMin * 0.75 ? 'warn' : 'ok';
  return { projected, level };
}

// 按「重复类型」拆一个 workflow 的运行（11-29，P3 判断用）：把每次运行归到一类，再按类汇总次数和分钟。
//   runs: [{id, head_sha, event, conclusion, created_at, title}]；minutesById: { [id]: 分钟 }。草稿 PR 运行标题带「未测：草稿」（没开机器）。
//   「同提交号再跑」= 同一 PR 提交号已有一次非草稿、非取消的 PR 运行；「main push（已测过）」= main 上这个提交号之前有成功的 PR 运行（复用，应只占约 1 分钟）。
//   「main push（没测过的）」分钟高 = 复用没命中（压缩合并 / 提交号变了），这是 11-18~11-27 约 14% 分钟的来源。
export const DRAFT_MARK = '未测：草稿';
export function categorizeRuns(runs) {
  const live = runs.filter(r => r.conclusion !== 'skipped'), bySha = new Map();
  for (const r of live) (bySha.get(r.head_sha) || bySha.set(r.head_sha, []).get(r.head_sha)).push(r);
  const draft = r => String(r.title || '').includes(DRAFT_MARK);
  const firstReal = sha => (bySha.get(sha) || []).filter(x => x.event === 'pull_request' && x.conclusion !== 'cancelled' && !draft(x)).sort((a, b) => a.created_at < b.created_at ? -1 : 1)[0];
  const cat = r => {
    if (draft(r)) return '草稿 PR（没开机器）';
    if (r.conclusion === 'cancelled') return '被取消的 ' + (r.event === 'pull_request' ? 'PR 运行' : r.event === 'push' ? 'push 运行' : r.event + ' 运行');
    if (r.event === 'push') return (bySha.get(r.head_sha) || []).some(x => x.event === 'pull_request' && x.conclusion === 'success' && !draft(x) && x.created_at < r.created_at) ? 'main push（这个提交号 PR 上已测过）' : 'main push（没测过的提交号）';
    if (r.event === 'workflow_dispatch') return '手动触发';
    if (r.event === 'schedule') return '定时';
    return firstReal(r.head_sha)?.id === r.id ? 'PR 运行（这个提交号第一次）' : 'PR 运行（同提交号再跑）';
  };
  return new Map(live.map(r => [r.id, cat(r)]));
}
export function summarizeByCategory(runs, minutesById = {}) {
  const cats = categorizeRuns(runs), by = new Map();
  for (const [id, c] of cats) { const x = by.get(c) || by.set(c, { category: c, runs: 0, minutes: 0 }).get(c); x.runs++; x.minutes += minutesById[id] || 0 }
  const rows = [...by.values()].sort((a, b) => b.minutes - a.minutes), total = rows.reduce((s, r) => s + r.minutes, 0);
  return { rows, total };
}

// 命令行（只读）：node tools/lib/actions_usage.mjs --since=2026-11-22 [--until=2026-11-29] [--sample=250] [--budget=6000]
//   --sample=N：除 tests / tests-fast 外，每个 workflow 最多取 N 次运行的 job 明细再外推（默认 250；0 = 全量，慢）
//   --budget=M：月预算（分钟），按已过天数外推整月并给出 ok / warn / over（over 时退出码 2）
//   --breakdown=tests.yml：只拉这一个 workflow，按「重复类型」（PR 第一次 / 同提交号再跑 / main push 复用与否 / 取消 / 草稿…）汇总次数和分钟（全量取 job，天数多会慢，建议 ≤ 7 天）
//   接口单次只给前 1000 条运行，所以按天取（created=YYYY-MM-DD）。需要 gh 已登录。放在 lib 里是因为 tools/ 脚本数有上限（doc_budget，只降不升）。
import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url'; import path from 'node:path';
import { REPO } from './repo.mjs';
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {

  const arg = (k, d) => { const a = process.argv.find(x => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d };
  const today = new Date().toISOString().slice(0, 10);
  const since = arg('since', today.slice(0, 8) + '01'), until = arg('until', today), sample = +arg('sample', 250), budget = +arg('budget', 0);
  const gh = p => JSON.parse(execFileSync('gh', ['api', '--paginate', '--slurp', p], { encoding: 'utf8', maxBuffer: 1 << 28 }));
  const bd = arg('breakdown', '');
  if (bd) {
    const { execFile } = await import('node:child_process'), days0 = []; for (let t = Date.parse(since); t <= Date.parse(until); t += 864e5) days0.push(new Date(t).toISOString().slice(0, 10));
    const rs = []; for (const d of days0) for (const page of gh(`repos/${REPO}/actions/workflows/${bd}/runs?created=${d}&per_page=100`)) for (const r of page.workflow_runs || []) rs.push({ id: r.id, head_sha: r.head_sha, event: r.event, conclusion: r.conclusion, created_at: r.created_at, title: r.display_title || '' });
    const q = rs.filter(r => r.conclusion !== 'skipped'), mins = {};
    await Promise.all(Array.from({ length: 6 }, async () => { while (q.length) { const r = q.shift(); try { const out = await new Promise((ok, no) => execFile('gh', ['api', `repos/${REPO}/actions/runs/${r.id}/jobs?per_page=100`, '--jq', '[.jobs[]|{started_at,completed_at}]'], { maxBuffer: 1 << 24 }, (e, o) => e ? no(e) : ok(o))); mins[r.id] = JSON.parse(out).reduce((a, j) => a + jobMinutes(j), 0) } catch { /* 取不到的不计 */ } } }));
    const { rows: br, total: bt } = summarizeByCategory(rs, mins);
    console.log(`${REPO} ${bd} ${since} ~ ${until}：${rs.length} 次运行，合计 ${bt} 分钟（job 向上取整，全量）`);
    for (const r of br) console.log(r.category.padEnd(34) + String(r.runs).padStart(6) + String(r.minutes).padStart(8) + (bt ? ' ' + Math.round(r.minutes * 100 / bt) + '%' : ''));
    process.exit(0);
  }
  const days = []; for (let t = Date.parse(since); t <= Date.parse(until); t += 864e5) days.push(new Date(t).toISOString().slice(0, 10));
  
  const runs = [];
  for (const d of days) for (const page of gh(`repos/${REPO}/actions/runs?created=${d}&per_page=100`)) for (const r of page.workflow_runs || [])
    runs.push({ id: r.id, path: r.path, name: r.name, event: r.event, conclusion: r.conclusion, head_sha: r.head_sha, run_attempt: r.run_attempt });
  
  // 抽样：tests / tests-fast 全量（占大头），其余每个 workflow 取均匀间隔的 N 个
  const full = new Set(['tests.yml', 'tests-fast.yml']), groups = new Map();
  for (const r of runs) if (r.conclusion !== 'skipped') { const w = wfName(r); (groups.get(w) || groups.set(w, []).get(w)).push(r) }
  const pick = [];
  for (const [w, rs] of groups) { if (full.has(w) || !sample || rs.length <= sample) pick.push(...rs); else { const step = rs.length / sample; for (let i = 0; i < sample; i++) pick.push(rs[Math.floor(i * step)]) } }
  const jobsByRun = {};
  for (const r of pick) { try { jobsByRun[r.id] = gh(`repos/${REPO}/actions/runs/${r.id}/jobs?per_page=100`).flatMap(p => p.jobs || []) } catch { /* 取不到的运行不计入抽样 */ } }
  
  const { rows, total, outliers } = summarize(runs, jobsByRun);
  console.log(`${REPO} ${since} ~ ${until}：${runs.length} 次运行，估算 ${total} 分钟（job 向上取整；非全量的 workflow 为抽样外推）`);
  console.log('workflow'.padEnd(22) + 'runs'.padStart(6) + '估算分钟'.padStart(9) + '每次'.padStart(7) + '取消'.padStart(6) + '重跑提交号'.padStart(10) + '  触发');
  for (const r of rows) console.log(r.wf.padEnd(22) + String(r.runs).padStart(6) + String(r.estMinutes).padStart(9) + String(r.perRun).padStart(7) + String(r.cancelled).padStart(6) + `${r.rerunShas}/${r.shas}`.padStart(10) + '  ' + JSON.stringify(r.events));
  if (outliers.length) console.log(`不计入（>6 小时，多为等审批，不计费）：${outliers.map(o => `${o.wf}/${o.job}#${o.run} ${o.minutes}分钟`).join('；')}`);
  if (budget) { const d = new Date(until), { projected, level } = budgetLevel(total, budget, d.getUTCDate(), new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()); console.log(`预算 ${budget}：整月预计 ${projected}（${level}）`); if (level === 'over') process.exitCode = 2 }
}
