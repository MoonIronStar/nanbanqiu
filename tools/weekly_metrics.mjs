#!/usr/bin/env node
// 每周研发指标（11-07）：DORA 四项 + CI 分钟 + 不稳定信号 + 并行 PR，用数字盯效率和质量，不靠感觉。
//   node tools/weekly_metrics.mjs [--days=7]        要 GH_TOKEN（或 GITHUB_TOKEN）、GITHUB_REPOSITORY（默认 SMG562/nanbanqiu）
//   node tools/weekly_metrics.mjs --from=<json>     离线：{ runs, pulls, now } （测试用）
// 输出 Markdown；在 Actions 里同时写进 $GITHUB_STEP_SUMMARY。时长按运行的开始→结束算（≈计费分钟，多任务并行时偏小）。
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';

const H = 3600e3, mins = r => Math.max(0, (Date.parse(r.updated_at) - Date.parse(r.run_started_at || r.created_at)) / 60e3);
const median = a => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 };
const wf = r => (r.path || '').replace('.github/workflows/', '').replace(/\.ya?ml$/, '') || r.name;
export const WIP_LIMIT = 2, MIN_PER_DAY_BUDGET = 100, LEAD_MED_H = 8, LEAD_P90_H = 24, MERGE_MAIN_MAX = 0.1;   // 私有仓库每月 3000 分钟 ≈ 每天 100 分钟（MIN_PER_DAY_BUDGET）；#214 阶段 0 目标：协作者 PR 中位 ≤ 8h、p90 ≤ 24h；「合并 main」提交占比 ≤ 10%
const pct = (a, q) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.ceil(q * s.length) - 1)] };
export const DRILL_MAX_DAYS = 60;   // 发布工程 T2/T9：距上次演练超过 60 天变红
// 演练记录表里最新一行的日期（「| MM-DD |」，没写年份：按 now 的年；比 now 还晚就算去年）→ 距今天数；读不到返回 null
export function drillDays(text, now) {
  const n = new Date(now), ds = [...String(text || '').matchAll(/^\| (\d{2})-(\d{2}) \|/gm)].map(m => { let t = Date.UTC(n.getUTCFullYear(), +m[1] - 1, +m[2]); if (t > n.getTime()) t = Date.UTC(n.getUTCFullYear() - 1, +m[1] - 1, +m[2]); return t });
  return ds.length ? Math.floor((n.getTime() - Math.max(...ds)) / 864e5) : null;
}
export const isMergeMain = msg => /^(合并 origin\/main|Merge (remote-tracking )?branch '?(origin\/)?main(?=['\s]|$)|Merge branch 'main'(?=\s|$))/.test(String(msg).split('\n')[0]); 

export function compute({ runs, pulls, now, days = 7, commits, drillText }) {
  const t1 = Date.parse(now), t0 = t1 - days * 24 * H, inWin = t => { const x = Date.parse(t); return x >= t0 && x <= t1 };
  runs = runs.filter(r => inWin(r.created_at));
  // 部署频率：推到 main 的不同提交数
  const deploys = new Set(runs.filter(r => r.event === 'push' && r.head_branch === 'main').map(r => r.head_sha)).size;
  // 变更前置时间：窗口内合并的 PR，开 PR → 合并（小时）
  const merged = pulls.filter(p => p.merged_at && inWin(p.merged_at));
  const lead = median(merged.map(p => (Date.parse(p.merged_at) - Date.parse(p.created_at)) / H));
  // 前置时间按作者拆（#214 阶段 0）：协作者和所有者的差距是流程问题，不是代码量；机器人（dependabot）不算
  const by = {}; for (const p of merged) if (p.user?.login && p.user.type !== 'Bot' && !/\[bot\]$/.test(p.user.login)) (by[p.user.login] ??= []).push((Date.parse(p.merged_at) - Date.parse(p.created_at)) / H);
  const leadBy = Object.entries(by).map(([u, a]) => ({ u, n: a.length, med: median(a), p90: pct(a, 0.9) })).sort((a, b) => b.n - a.n);
  const mergeMain = commits ? { n: commits.filter(c => isMergeMain(c.commit?.message ?? c.message)).length, all: commits.length } : null;
  // 变更失败率 / 恢复时间：看 smoke（推 main 后核对线上 + 每 6 小时）
  const smoke = runs.filter(r => wf(r) === 'smoke' && r.status === 'completed' && ['success', 'failure'].includes(r.conclusion)).sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
  const smokePush = smoke.filter(r => r.event === 'push');
  const cfr = smokePush.length ? smokePush.filter(r => r.conclusion === 'failure').length / smokePush.length : null;
  const mttr = []; let down = null;
  for (const r of smoke) { if (r.conclusion === 'failure') down ??= Date.parse(r.created_at); else if (down != null) { mttr.push((Date.parse(r.updated_at) - down) / H); down = null } }
  // CI 分钟：按工作流；被取消的单列（白花）
  const byWf = {}; let total = 0, cancelled = 0;
  for (const r of runs) { const m = mins(r); total += m; (byWf[wf(r)] ??= { n: 0, m: 0 }); byWf[wf(r)].n++; byWf[wf(r)].m += m; if (r.conclusion === 'cancelled') cancelled += m }
  // 每个 PR 跑了几次浏览器测试（次数多 = PR 太大或边做边推）
  const perPr = {};
  for (const r of runs) if (wf(r) === 'tests' && r.event === 'pull_request' && r.conclusion !== 'skipped') { const n = r.pull_requests?.[0]?.number ?? r.head_branch; perPr[n] = (perPr[n] || 0) + 1 }
  const heavyPr = Object.entries(perPr).filter(([, n]) => n >= 5).sort((a, b) => b[1] - a[1]);
  // 不稳定信号：同一提交、同一测试工作流既有失败又有通过（代码没变结果变了）。smoke / db-parity / pr-checklist 看的是线上、库、PR 描述，结果本就会变，不算
  const seen = {};
  for (const r of runs) if (['tests', 'tests-fast'].includes(wf(r)) && ['success', 'failure'].includes(r.conclusion)) { const k = wf(r) + '@' + String(r.head_sha).slice(0, 7); (seen[k] ??= new Set()).add(r.conclusion) }
  const flaky = Object.entries(seen).filter(([, s]) => s.size === 2).map(([k]) => k);
  // 并行 PR：现在开着、非草稿的
  const wipPulls = pulls.filter(p => p.state === 'open' && !p.draft && !/\[bot\]$/.test(p.user?.login ?? '')), wip = wipPulls.map(p => p.number), wipBy = {};
  for (const p of wipPulls) { const a = p.user?.login ?? '?'; wipBy[a] = (wipBy[a] || 0) + 1 }
  return { days, deploys, merged: merged.length, lead, leadBy, mergeMain, cfr, smokeN: smokePush.length, mttr: median(mttr), total, cancelled, byWf, heavyPr, flaky, wip, wipBy, drill: drillText == null ? null : drillDays(drillText, now) };
}

const f1 = x => x == null ? '—' : (Math.round(x * 10) / 10).toString();
export function render(m) {
  const warn = [];
  if (m.total / m.days > MIN_PER_DAY_BUDGET) warn.push(`CI 平均每天 ${Math.round(m.total / m.days)} 分钟，超过私有仓库额度折算的 ${MIN_PER_DAY_BUDGET} 分钟/天`);
  if (m.cancelled > m.total * 0.1) warn.push(`被取消的运行花了 ${Math.round(m.cancelled)} 分钟（${Math.round(m.cancelled / m.total * 100)}%）：改动攒成一次推送`);
  for (const [a, n] of Object.entries(m.wipBy ?? {})) if (n > WIP_LIMIT) warn.push(`${a} 同时开着 ${n} 个非草稿 PR（每人上限 ${WIP_LIMIT}）：先合并或转草稿`);
  if (m.heavyPr.length) warn.push(`浏览器测试跑了 5 次以上的 PR：${m.heavyPr.map(([n, c]) => `${/^\d+$/.test(n) ? '#' : ''}${n}×${c}`).join('、')}（拆小 / 先草稿）`);
  for (const x of m.leadBy) if (x.n >= 3 && (x.med > LEAD_MED_H || x.p90 > LEAD_P90_H)) warn.push(`${x.u} 的 PR 开→合并中位 ${f1(x.med)}h / p90 ${f1(x.p90)}h（${x.n} 个；目标 ≤ ${LEAD_MED_H}h / ${LEAD_P90_H}h）：看复核和传球卡在哪`);
  if (m.mergeMain && m.mergeMain.all >= 20 && m.mergeMain.n / m.mergeMain.all > MERGE_MAIN_MAX) warn.push(`「合并 main」提交占 ${Math.round(m.mergeMain.n / m.mergeMain.all * 100)}%（${m.mergeMain.n}/${m.mergeMain.all}，目标 ≤ ${Math.round(MERGE_MAIN_MAX * 100)}%）：用 sync_main / 放宽闸门，别手工合`);
  if (m.flaky.length) warn.push(`同一提交时过时不过（不稳定，要修不要跳过）：${m.flaky.slice(0, 8).join('、')}`);
  if (m.cfr != null && m.cfr > 0.15) warn.push(`上线后 smoke 失败率 ${Math.round(m.cfr * 100)}%（目标 ≤ 15%）`);
  if (m.drill != null && m.drill > DRILL_MAX_DAYS) warn.push(`距上次演练已 ${m.drill} 天（上限 ${DRILL_MAX_DAYS}）：下周先做一次回滚 / 恢复演练，结果写进 docs/演练记录.md`);
  if (m.mttr != null && m.mttr > 1) warn.push(`恢复时间中位 ${f1(m.mttr)} 小时（目标 ≤ 1）：看手册 §6 哪步慢`);
  const rows = Object.entries(m.byWf).sort((a, b) => b[1].m - a[1].m).map(([k, v]) => `| ${k} | ${v.n} | ${Math.round(v.m)} |`).join('\n');
  return `## 研发周报（近 ${m.days} 天）

| 指标 | 数值 | 说明 |
|---|---|---|
| 部署频率 | ${m.deploys} 次 | 推到 main 的不同提交 |
| 变更前置时间 | ${f1(m.lead)} 小时 | 开 PR → 合并的中位数（${m.merged} 个 PR） |
| 变更失败率 | ${m.cfr == null ? '—' : Math.round(m.cfr * 100) + '%'} | 推 main 后 smoke 失败的比例（${m.smokeN} 次） |
| 恢复时间 | ${f1(m.mttr)} 小时 | smoke 从失败到再次通过的中位数 |
| 前置时间按作者 | ${m.leadBy.map(x => `${x.u} ${f1(x.med)}h（p90 ${f1(x.p90)}h，${x.n} 个）`).join('；') || '—'} | 阶段 0 目标：中位 ≤ ${LEAD_MED_H}h、p90 ≤ ${LEAD_P90_H}h |
| 「合并 main」占比 | ${m.mergeMain ? Math.round(m.mergeMain.n / Math.max(1, m.mergeMain.all) * 100) + '%（' + m.mergeMain.n + '/' + m.mergeMain.all + '）' : '—'} | main 上的提交；目标 ≤ ${Math.round(MERGE_MAIN_MAX * 100)}% |
| CI 分钟 | ${Math.round(m.total)}（被取消 ${Math.round(m.cancelled)}） | 每天 ${Math.round(m.total / m.days)} |
| 距上次演练 | ${m.drill == null ? '—' : m.drill + ' 天'} | docs/演练记录.md 最新一行；超 ${DRILL_MAX_DAYS} 天变红 |
| 并行 PR | ${m.wip.length} 个 | 非草稿，每人上限 ${WIP_LIMIT}（${Object.entries(m.wipBy ?? {}).map(([a, n]) => `${a} ${n}`).join('、') || '—'}） |

${warn.length ? '### 要处理\n' + warn.map(w => '- ' + w).join('\n') : '### 要处理\n- 无'}

<details><summary>CI 分钟按工作流</summary>

| 工作流 | 次数 | 分钟 |
|---|---|---|
${rows}
</details>
`;
}

async function gh(url, token) {
  const r = await fetch('https://api.github.com/' + url, { headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'User-Agent': 'nbq-weekly-metrics' } });
  if (!r.ok) throw new Error(`${url} → ${r.status}`); return r.json();
}
async function fetchAll(repo, token, days, now) {
  const since = new Date(Date.parse(now) - days * 24 * H).toISOString().slice(0, 10), runs = [], pulls = [];
  for (let p = 1; p <= 20; p++) { const j = await gh(`repos/${repo}/actions/runs?created=>=${since}&per_page=100&page=${p}`, token); runs.push(...j.workflow_runs); if (j.workflow_runs.length < 100) break }
  for (let p = 1; p <= 5; p++) { const j = await gh(`repos/${repo}/pulls?state=all&sort=updated&direction=desc&per_page=100&page=${p}`, token); pulls.push(...j); if (j.length < 100 || Date.parse(j.at(-1).updated_at) < Date.parse(since)) break }
  const commits = []; for (let p = 1; p <= 10; p++) { const j = await gh(`repos/${repo}/commits?sha=main&since=${since}T00:00:00Z&per_page=100&page=${p}`, token); commits.push(...j); if (j.length < 100) break }
  return { runs, pulls, commits };
}

if (process.argv[1] && fs.realpathSync(path.resolve(process.argv[1])) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const arg = k => (process.argv.find(a => a.startsWith(`--${k}=`)) || '').split('=').slice(1).join('=');
  const days = Number(arg('days') || 7);
  let data;
  if (process.argv.includes('--drill')) data = {};
  else if (arg('from')) data = JSON.parse(fs.readFileSync(arg('from'), 'utf8'));
  else {
    const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
    if (!token) { console.error('要 GH_TOKEN / GITHUB_TOKEN（或用 --from=<json> 离线跑）'); process.exit(2) }
    const now = new Date().toISOString();
    data = { ...(await fetchAll(process.env.GITHUB_REPOSITORY || 'SMG562/nanbanqiu', token, days, now)), now };
  }
  let drillText = null; try { drillText = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'docs', '演练记录.md'), 'utf8') } catch {}
  if (process.argv.includes('--drill')) {   // 给 handoff_check --brief 用：只在超期时打一行，离线、不要 token
    const d = drillText == null ? null : drillDays(drillText, new Date().toISOString());
    if (d != null && d > DRILL_MAX_DAYS) console.log(`⚠ 距上次回滚 / 恢复演练已 ${d} 天（上限 ${DRILL_MAX_DAYS}）：下周先还债，见 docs/演练记录.md`);
    process.exit(0);
  }
  const md = render(compute({ ...data, days, drillText }));
  console.log(md);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
}
