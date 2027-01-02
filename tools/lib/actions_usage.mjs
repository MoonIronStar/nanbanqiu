// Actions 分钟用量的纯函数（11-29，方案「Actions 分钟治理」P0）：把运行列表 + 每个运行的 job 列表算成按 workflow 分组的报表。
//   计费口径：每个 job 的分钟 = ceil((completed_at − started_at) / 60s)，与 GitHub 向上取整一致；没开始 / 没结束 / 时间倒挂的 job 记 0。
//   等审批的 job 墙钟可达几十小时但不计费（11 月 staging-migrate 就这样被高估了 6,000 分钟），所以 maxJobMin 之上的 job 单独列出、不进合计。
//   上半部分是计算与取数的纯函数（取数动作由参数传入），联网只发生在文件末尾的命令行入口。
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
//   level: ok（预计 ≤ 预算 75%）/ warn（75%–100%）/ over（> 预算）；daysIn 为统计窗口的天数（since~until 含两端，不是结束日的日号：01-01 前按日号算，7 天窗口少算约 4 倍），daysInMonth 为结束日所在月的天数。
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

// 取数（12-06）：以前取不到的运行被静默跳过（502 时少算且看不出来），重跑过的运行只算最后一次。现在：
//   只对临时错误退避重试；仍取不到的计数并写明；401 / 404 等其他错误直接失败；额度用完（主限流）不重试。
const FATAL_QUOTA = /API rate limit exceeded/i, SECONDARY = /secondary rate limit|HTTP 429/i;
const TRANSIENT = /HTTP (500|502|503|504)\b|ETIMEDOUT|ECONNRESET|ECONNREFUSED|EAI_AGAIN|i\/o timeout|TLS handshake|connection reset|unexpected EOF|error connecting|dial tcp|stream error|\bEOF\b|GOAWAY|deadline exceeded|timed out|unreachable|timeout awaiting/i;
export const errText = e => String(e?.stderr || e?.message || e);
export const isTransient = e => !FATAL_QUOTA.test(errText(e)) && (SECONDARY.test(errText(e)) || TRANSIENT.test(errText(e)));
export async function withRetry(fn, { tries = 4, baseMs = 2000, sleep = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
  for (let i = 1; ; i++) {
    try { return await fn() } catch (e) {
      if (i >= tries || !isTransient(e)) throw e;
      await sleep((SECONDARY.test(errText(e)) ? baseMs * 30 : baseMs) * 2 ** (i - 1));   // 次级限流要等约 1 分钟起
    }
  }
}
// 并发取数；临时错误重试后仍失败的记进 missing，其他错误整个中止
export async function fetchAll(items, one, { n = 6, retry, onProgress, maxMissing = Infinity } = {}) {
  const got = new Map(), missing = []; let next = 0, done = 0, fatal = null;
  await Promise.all(Array.from({ length: n }, async () => {
    while (!fatal && next < items.length && missing.length <= maxMissing) {
      const it = items[next++];
      try { got.set(it.id, await withRetry(() => one(it), retry)) } catch (e) { if (isTransient(e)) missing.push(it.id); else fatal ||= e }
      onProgress?.(++done, items.length);
    }
  }));
  if (fatal) throw fatal;
  for (const it of items.slice(next)) missing.push(it.id);   // 缺口超限就熔断：持续限流时不再逐条退避几小时
  return { got, missing };
}
// filter=all 带回每一次重跑的 job（都计费）；「只重跑失败项」时沿用的成功 job 会以同样的起止时间再列一次，去掉
export const dedupeJobs = jobs => [...new Map(jobs.map(j => [`${j.name}|${j.started_at}|${j.completed_at}`, j])).values()];
export const MAX_GAP = 0.01;
const LIST_CAP = 1000;   // 运行列表接口单次查询最多给这么多条

// 按天取运行（超过上限的那天按小时重取，按 id 去重）。一次查整段日期会被悄悄截到前 1000 条：
//   12-29 复盘实查，周报两周只数到 1321 分钟，账单是 94406 分钟——weekly_metrics 也走这里。
//   pages(path) → 各页返回体的数组；返回 { runs: 接口原样对象, short: 仍取不全的时段说明 }
export async function listRuns(pages, days, { base, onDay, n = 1 } = {}) {
  const byId = new Map(), short = [];
  const one = async created => {
    const ps = await pages(`${base}?created=${created}&per_page=100`), list = ps.flatMap(p => p.workflow_runs || []);
    for (const r of list) byId.set(r.id, r);
    return { got: list.length, all: ps[0]?.total_count || 0 };
  };
  const queue = [...days], work = async () => { for (let d; (d = queue.shift());) {
    const day = await one(d);
    if (day.got < day.all) {
      if (day.all <= LIST_CAP) short.push(`${d} 只取到 ${day.got}/${day.all}`);
      else for (let h = 0; h < 24; h++) {
        const hh = String(h).padStart(2, '0'), x = await one(`${d}T${hh}:00:00Z..${d}T${hh}:59:59Z`);
        if (x.got < x.all) short.push(`${d} ${hh} 时只取到 ${x.got}/${x.all}`);
      }
    }
    onDay?.(d, byId.size);
  } };
  await Promise.all(Array.from({ length: n }, work));
  return { runs: [...byId.values()], short: short.sort() };
}
export const utcDays = (since, until) => { const a = []; for (let t = Date.parse(since); t <= Date.parse(until); t += 864e5) a.push(new Date(t).toISOString().slice(0, 10)); return a };
// empty = 一次明细都没取到的 workflow（该行会显示 0 分钟）；open = 还没结束、按 0 计的 job 数（只标不完整，不算失败）
export const gapLevel = (missing, asked, short = [], empty = [], open = 0) => ({ incomplete: missing > 0 || short.length > 0 || open > 0, fail: short.length > 0 || empty.length > 0 || (asked > 0 && missing / asked > MAX_GAP) });
export const validArgs = ({ since, until, sample, budget, reserve }) => [since, until].every(d => /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d)) && since <= until && [sample, budget, reserve].every(n => Number.isFinite(n) && n >= 0);

// 命令行（只读）：node tools/lib/actions_usage.mjs --since=2026-11-22 [--until=2026-11-29] [--sample=250] [--budget=6000]
//   --sample=N：除 tests / tests-fast 外，每个 workflow 最多取 N 次运行的 job 明细再外推（默认 250；0 = 全量，慢）
//   --budget=M：月预算（分钟），按统计窗口天数外推整月并给出 ok / warn / over（over 时退出码 2）
//   --breakdown=tests.yml：只拉这一个 workflow，按「重复类型」（PR 第一次 / 同提交号再跑 / main push 复用与否 / 取消 / 草稿…）汇总次数和分钟（全量取 job，天数多会慢，建议 ≤ 7 天）
//   接口单次只给前 1000 条运行，所以按天取（created=YYYY-MM-DD），超过的那天再按小时取。需要 gh 已登录。放在 lib 里是因为 tools/ 脚本数有上限（doc_budget，只降不升）。
//   日期按 UTC。退出码：0 正常；1 出错（含 401 / 404）；2 超预算；3 数据不完整（取不到 > 1%、某小时运行超过接口上限、或额度不够没开跑），首行标「不完整」。
//   取 job 前先查接口余额（和其他会话共用），要留 --reserve=300 次，不够就停。进度走 stderr。

import { execFile } from 'node:child_process'; import { fileURLToPath } from 'node:url'; import path from 'node:path';
import { REPO } from './repo.mjs';
async function cli() {
  const arg = (k, d) => { const a = process.argv.find(x => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d };
  const today = new Date().toISOString().slice(0, 10);
  const since = arg('since', today.slice(0, 8) + '01'), until = arg('until', today), sample = +arg('sample', 250), budget = +arg('budget', 0), reserve = +arg('reserve', 300), bd = arg('breakdown', '');
  if (!validArgs({ since, until, sample, budget, reserve })) { console.log('参数不对：--since / --until 要 YYYY-MM-DD 且起 ≤ 止；--sample / --budget / --reserve 要非负数'); return 1 }
  const retry = { baseMs: +(process.env.NBQ_RETRY_MS || 2000) }, t0 = Date.now(); let requests = 0;
  const gh = (...a) => new Promise((ok, no) => { requests++; execFile('gh', ['api', ...a], { encoding: 'utf8', maxBuffer: 1 << 28, timeout: 120000 }, (e, out, se) => { if (e) { e.stderr = e.killed ? 'gh 120 秒没返回（timed out）' : se; return no(e) } try { ok(JSON.parse(out)) } catch (x) { x.stderr = `unexpected EOF（返回不是完整 JSON）`; no(x) } }) });
  const pages = p => withRetry(() => gh('--paginate', '--slurp', p), retry);
  const say = m => process.stderr.write(m + '\n');

  const days = utcDays(since, until);
  const { runs: raw, short } = await listRuns(pages, days, { base: `repos/${REPO}/actions/${bd ? `workflows/${bd}/` : ''}runs`, onDay: (d, n) => say(`列运行 ${d}：累计 ${n}`) });
  const runs = raw.map(r => ({ id: r.id, path: r.path, name: r.name, event: r.event, conclusion: r.conclusion, head_sha: r.head_sha, run_attempt: r.run_attempt, created_at: r.created_at, title: r.display_title || '' }));

  // 抽样：tests / tests-fast 全量（占大头），其余每个 workflow 取均匀间隔的 N 个；--breakdown 全量
  const full = new Set(['tests.yml', 'tests-fast.yml']), groups = new Map();
  for (const r of runs) if (r.conclusion !== 'skipped') { const w = wfName(r); (groups.get(w) || groups.set(w, []).get(w)).push(r) }
  const pick = [];
  for (const [w, rs] of groups) { if (bd || full.has(w) || !sample || rs.length <= sample) pick.push(...rs); else { const step = rs.length / sample; for (let i = 0; i < sample; i++) pick.push(rs[Math.floor(i * step)]) } }

  const { resources: { core } } = await withRetry(() => gh('rate_limit'), retry);
  if (pick.length > core.remaining - reserve) {
    console.log(`【不完整】没开跑：要取 ${pick.length} 次运行的 job，接口余额 ${core.remaining}（要留 ${reserve}），${new Date(core.reset * 1000).toISOString()} 重置；缩短日期范围或调小 --sample`);
    return 3;
  }
  const { got, missing } = await fetchAll(pick, async r => dedupeJobs((await gh('--paginate', '--slurp', `repos/${REPO}/actions/runs/${r.id}/jobs?filter=all&per_page=100`)).flatMap(p => p.jobs || [])),
    { retry, maxMissing: Math.floor(pick.length * MAX_GAP), onProgress: (n, all) => { if (n % 100 === 0 || n === all) say(`取 job ${n}/${all}`) } });
  const empty = [...groups.keys()].filter(w => !pick.some(r => wfName(r) === w && got.has(r.id)));
  const open = [...got.values()].flat().filter(j => !j.completed_at).length;
  const gap = gapLevel(missing.length, pick.length, short, empty, open), mark = gap.incomplete ? '【不完整】' : '';
  say(`请求 ${requests} 次，用时 ${Math.round((Date.now() - t0) / 1000)} 秒`);
  const warn = () => {
    if (missing.length) console.log(`取不到 ${missing.length}/${pick.length} 次运行的 job（重试后仍失败，或缺口超限后没再取）：${missing.slice(0, 10).join(' ')}${missing.length > 10 ? ' …' : ''}`);
    if (short.length) console.log(`运行列表被接口截断：${short.join('；')}`);
    if (empty.length) console.log(`一次明细都没取到的 workflow（显示的 0 分钟不是实际值）：${empty.join(' ')}`);
    if (open) console.log(`${open} 个 job 还没结束，按 0 计（范围含当天时常见）`);
    return gap.fail ? 3 : 0;
  };
  const jobsByRun = Object.fromEntries(got);

  if (bd) {
    const mins = Object.fromEntries([...got].map(([id, js]) => [id, js.reduce((a, j) => a + (jobMinutes(j) > MAX_JOB_MIN ? 0 : jobMinutes(j)), 0)]));
    const { rows: br, total: bt } = summarizeByCategory(runs, mins);
    console.log(`${mark}${REPO} ${bd} ${since} ~ ${until}（UTC）：${runs.length} 次运行，合计 ${bt} 分钟（job 向上取整，全量${missing.length ? '；取不到的按 0 计' : ''}）`);
    const long = [...got.values()].flat().filter(j => jobMinutes(j) > MAX_JOB_MIN).length;
    if (long) console.log(`不计入 ${long} 个 >6 小时的 job`);
    for (const r of br) console.log(r.category.padEnd(34) + String(r.runs).padStart(6) + String(r.minutes).padStart(8) + (bt ? ' ' + Math.round(r.minutes * 100 / bt) + '%' : ''));
    return warn();
  }
  const { rows, total, outliers } = summarize(runs, jobsByRun);
  console.log(`${mark}${REPO} ${since} ~ ${until}（UTC）：${runs.length} 次运行，估算 ${total} 分钟（job 向上取整；非全量的 workflow 为抽样外推）`);
  console.log('workflow'.padEnd(22) + 'runs'.padStart(6) + '估算分钟'.padStart(9) + '每次'.padStart(7) + '取消'.padStart(6) + '重跑提交号'.padStart(10) + '  触发');
  for (const r of rows) console.log(r.wf.padEnd(22) + String(r.runs).padStart(6) + String(r.estMinutes).padStart(9) + String(r.perRun).padStart(7) + String(r.cancelled).padStart(6) + `${r.rerunShas}/${r.shas}`.padStart(10) + '  ' + JSON.stringify(r.events));
  if (outliers.length) console.log(`不计入（>6 小时，多为等审批，不计费）：${outliers.map(o => `${o.wf}/${o.job}#${o.run} ${o.minutes}分钟`).join('；')}`);
  let rc = 0;
  if (budget) { const d = new Date(until), { projected, level } = budgetLevel(total, budget, days.length, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()); console.log(`预算 ${budget}：整月预计 ${projected}（${level}；按这 ${days.length} 天外推）`); if (level === 'over') rc = 2 }
  return warn() || rc;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { process.exitCode = await cli() } catch (e) { console.log(`【不完整】出错，没有出报表：${errText(e).trim().split('\n')[0]}`); process.exitCode = FATAL_QUOTA.test(errText(e)) || isTransient(e) ? 3 : 1 }
}
