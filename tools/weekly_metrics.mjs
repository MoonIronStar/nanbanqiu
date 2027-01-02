#!/usr/bin/env node
// 每周研发指标（11-07）：DORA 四项 + CI 分钟 + 不稳定信号 + 并行 PR，用数字盯效率和质量，不靠感觉。
//   node tools/weekly_metrics.mjs [--days=7]        要 GH_TOKEN（或 GITHUB_TOKEN）、GITHUB_REPOSITORY（默认取 tools/lib/repo.mjs）
//   node tools/weekly_metrics.mjs --shadow [--days=14]   只出「选测影子对照」一节（#2210）
//   node tools/weekly_metrics.mjs --from=<json>     离线：{ runs, pulls, now } （测试用）
// 输出 Markdown；在 Actions 里同时写进 $GITHUB_STEP_SUMMARY。时长按运行的开始→结束算（≈计费分钟，多任务并行时偏小）。
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { REPO } from './lib/repo.mjs'; import { stackDepths } from './lib/wip_stale.mjs'; import { parseNotice } from './lib/fail_class.mjs'; import { listRuns, utcDays } from './lib/actions_usage.mjs'; import { shadow, renderShadow, fetchShadow } from './lib/select_shadow.mjs';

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
// 开关到期（#1166 第 6 条）：tests/spec/release_contract.json 的 flag_meta（负责人 / 复查日 / 删除条件）里复查日已过或 7 天内到的 → 列出来，到期的排前
export const FLAG_DUE_DAYS = 7;
export function flagDue(meta, now) {
  const t = Date.parse(String(now).slice(0, 10));
  return Object.entries(meta || {}).map(([k, m]) => ({ k, ...m, left: Math.round((Date.parse(m.review_by) - t) / 864e5) })).filter(x => !isNaN(x.left) && x.left <= FLAG_DUE_DAYS).sort((a, b) => a.left - b.left || a.k.localeCompare(b.k));
}
// 12-25（#1885 复核 ②）：读登记表（含 release_contract.d/）。读不到不再悄悄跳过：返回原因，周报「要处理」写一行
export async function loadFlagMeta(root) {
  try { return { meta: (await import('../tests/lib/release_contract.mjs')).loadReleaseContract(root).flag_meta ?? {}, err: null } }
  catch (e) { return { meta: null, err: String(e?.message || e).split('\n').filter(Boolean).slice(0, 3).join('；') } }
}
const flagLine = x => `${x.k}（@${x.owner}，${x.left < 0 ? `已过 ${-x.left} 天` : x.left === 0 ? '今天到期' : `${x.left} 天后到期`}；删除条件：${x.remove_when}）`;
export const isMergeMain = msg => /^(合并 origin\/main|Merge (remote-tracking )?branch '?(origin\/)?main(?=['\s]|$)|Merge branch 'main'(?=\s|$))/.test(String(msg).split('\n')[0]); 

// #1332：PR 常是做完才开，「开 PR → 合并」看不出真实周期；token 浪费的直接代理 = 每个 PR 跑了几次 CI / 几次本机测试代跑。
//   运行归属哪个 PR：先看 pull_requests，代跑（workflow_dispatch）和取不到时看标题里的「PR #N」。
const prOf = r => r.pull_requests?.[0]?.number ?? (+(/PR #(\d+)/.exec(r.display_title || '')?.[1] || 0) || null);
export function cycle(runs, merged) {
  const h = merged.filter(p => p.first_commit_at).map(p => (Date.parse(p.merged_at) - Date.parse(p.first_commit_at)) / H);
  const ci = {}, local = {};
  for (const r of runs) {
    const n = prOf(r), w = wf(r); if (!n || r.conclusion === 'skipped') continue;
    if (w === 'tests' || w === 'tests-fast') ci[n] = (ci[n] || 0) + 1;
    else if (w === 'local-tests') { const x = (local[n] ??= { n: 0, fail: 0 }); x.n++; if (r.conclusion === 'failure') x.fail++ }
  }
  const c = Object.values(ci), l = Object.values(local);
  return { n: h.length, med: median(h), p90: pct(h, 0.9), ciPrs: c.length, ciMed: median(c), ciMax: c.length ? Math.max(...c) : null,
    localPrs: l.length, localRuns: l.reduce((a, x) => a + x.n, 0), localFail: l.reduce((a, x) => a + x.fail, 0) };
}

// 影子捕获账（#522 待办 1，12-06）：每个测试 × 红了几次（几个不同运行）× 耗时。只记账不改闸门，攒 4 周数据再定「PR 迭代期选测 / 零捕获慢项降定时」。
//   数据来自 tests.yml「结果注解」写的注解：failure 注解 title = 测试 id（红）；notice「用时最长」= 每次运行最慢的前 15 项（所以耗时只覆盖「进过前 15」的项）。
//   annots：[{ run_id, level, title, message }]，由 fetchAnnots 取；离线的 --from 里直接给。
export function ledger(annots, runsSeen) {
  const T = {}, get = id => (T[id] ??= { id, red: new Set(), slow: 0, sec: 0, max: 0 });
  for (const a of annots || []) {
    if (a.wf && a.wf !== 'tests') continue;   // 12-25（T7）：annots 也带 tests-fast / 本机测试代跑的，这本账只记 tests
    if (a.title === '用时最长') for (const m of String(a.message).split('；')[0].split('、')) { const x = /^(.+?) (\d+)s$/.exec(m.trim()); if (x) { const t = get(x[1]); t.slow++; t.sec += +x[2]; t.max = Math.max(t.max, +x[2]) } }
    else if (a.level === 'failure' && a.title && !['测试没跑起来', '偶发失败（重跑通过）'].includes(a.title)) get(a.title).red.add(a.run_id);
  }
  const rows = Object.values(T).map(t => ({ id: t.id, red: t.red.size, slow: t.slow, avg: t.slow ? Math.round(t.sec / t.slow) : 0, max: t.max }));
  return { runs: runsSeen ?? 0, rows: rows.sort((a, b) => b.red - a.red || b.avg * b.slow - a.avg * a.slow) };
}

// 测试失败按原因归类（复盘 12-24 §11 T7，台账 R041）：读各测试工作流写的「失败分类」注解（tools/lib/fail_class.mjs），加上 tests.yml 重跑通过的「偶发失败」警告
export function failClasses(annots) {
  if (!annots) return null;
  const t = { env: 0, flaky: 0, real: 0, runs: new Set(), byWf: {} };
  for (const a of annots) {
    const c = a.title === '失败分类' ? parseNotice(a.message) : a.title === '偶发失败（重跑通过）' ? { env: 0, flaky: 1, real: 0 } : null;
    if (!c) continue; t.runs.add(a.run_id); const w = (t.byWf[a.wf || 'tests'] ??= { env: 0, flaky: 0, real: 0 });
    for (const k of ['env', 'flaky', 'real']) { t[k] += c[k]; w[k] += c[k] }
  }
  return { env: t.env, flaky: t.flaky, real: t.real, runs: t.runs.size, byWf: t.byWf };
}

// 组合层面（复盘 12-24 §7 / §11 T3，台账 R042）：开着的 PR 连草稿、叠层深度、看板「main 有新提交」评论、会话用量台账（#349）。
//   复查日直接读周报，不再人工取数。目标值见 docs/复盘/2026-12-24_三天多线开发效率_根因与方案.md §7。
export const OPEN_MAX = 30, DRAFT_MAX = 20, STACK_MAX = 3, BOARD_PER_DAY_MAX = 10, NOTIF_SHARE_MAX = 10;
export function portfolio(open) {
  if (!Array.isArray(open)) return null;
  const own = open.filter(p => !/\[bot\]$/.test(p.user?.login ?? '')), d = stackDepths(own), by = {};
  for (const p of own) { const a = p.user?.login ?? '?'; (by[a] ??= { n: 0, draft: 0 }); by[a].n++; if (p.draft) by[a].draft++ }
  const depths = [...d.values()];
  return { open: own.length, drafts: own.filter(p => p.draft).length, by, maxDepth: depths.length ? Math.max(...depths) : 0, deep: depths.filter(x => x > STACK_MAX).length };
}
export const boardMainPerDay = (comments, days) => Array.isArray(comments) ? comments.filter(c => /^<!-- nbq-main:/.test(c.body || '')).length / days : null;
// NBQ-LEDGER v1 | 账号 | 日期 | human=… notif=… | readPerHuman=… | notifShare=… | ctxMax=…K | ctx0=…K | …（tools/lib/token_guard.mjs 写进 #349）
export function ledgerStats(comments) {
  if (!Array.isArray(comments)) return null;
  const rows = [];
  for (const c of comments) for (const l of String(c.body || '').split('\n')) {
    if (!l.startsWith('NBQ-LEDGER v1')) continue;
    const g = k => { const m = new RegExp(`\\b${k}=(\\d+)`).exec(l); return m ? +m[1] : null }, human = g('human') ?? 0, rph = g('readPerHuman') ?? 0;
    rows.push({ read: rph * Math.max(human, 1), share: g('notifShare') ?? 0, ctx0: g('ctx0') });
  }
  if (!rows.length) return { sessions: 0, ctx0: null, notifShare: null };
  const read = rows.reduce((a, r) => a + r.read, 0);
  return { sessions: rows.length, ctx0: median(rows.map(r => r.ctx0).filter(x => x != null)), notifShare: read ? rows.reduce((a, r) => a + r.read * r.share, 0) / read : null };
}

export function compute({ runs, short, pulls, now, days = 7, commits, drillText, annots, annotRuns, flagMeta, flagErr, openPulls, comments, shadow: sh }) {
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
  // 变更失败率 / 恢复时间：看 smoke（推 main 后核对线上 + 每 12 小时）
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
  const inC = Array.isArray(comments) ? comments.filter(c => inWin(c.created_at)) : null;
  return { shadow: sh || null, pf: portfolio(openPulls), boardPerDay: inC ? boardMainPerDay(inC, days) : null, tok: inC ? ledgerStats(inC.filter(c => /\/issues\/349$/.test(c.issue_url || ''))) : null, days, cycle: cycle(runs, merged), deploys, merged: merged.length, lead, leadBy, mergeMain, cfr, smokeN: smokePush.length, mttr: median(mttr), total, cancelled, byWf, heavyPr, flaky, wip, wipBy, drill: drillText == null ? null : drillDays(drillText, now), ledger: annots ? ledger(annots, annotRuns) : null, fc: failClasses(annots), flags: flagMeta ? flagDue(flagMeta, now) : [], flagErr: flagErr || null, short: short || [] };
}

const f1 = x => x == null ? '—' : (Math.round(x * 10) / 10).toString();
export function render(m) {
  const warn = [];
  if (m.short?.length) warn.push(`运行记录没取全（下面的次数和分钟偏少）：${m.short.slice(0, 3).join('；')}${m.short.length > 3 ? ` 等 ${m.short.length} 段` : ''}`);
  if (m.total / m.days > MIN_PER_DAY_BUDGET) warn.push(`CI 墙钟平均每天 ${Math.round(m.total / m.days)} 分钟，超过私有仓库额度折算的 ${MIN_PER_DAY_BUDGET} 分钟/天（墙钟只是下限，实际计费约为数倍）`);
  if (m.cancelled > m.total * 0.1) warn.push(`被取消的运行花了 ${Math.round(m.cancelled)} 分钟（${Math.round(m.cancelled / m.total * 100)}%）：改动攒成一次推送`);
  for (const [a, n] of Object.entries(m.wipBy ?? {})) if (n > WIP_LIMIT) warn.push(`${a} 同时开着 ${n} 个非草稿 PR（每人上限 ${WIP_LIMIT}）：先合并或转草稿`);
  if (m.heavyPr.length) warn.push(`浏览器测试跑了 5 次以上的 PR：${m.heavyPr.map(([n, c]) => `${/^\d+$/.test(n) ? '#' : ''}${n}×${c}`).join('、')}（拆小 / 先草稿）`);
  for (const x of m.leadBy) if (x.n >= 3 && (x.med > LEAD_MED_H || x.p90 > LEAD_P90_H)) warn.push(`${x.u} 的 PR 开→合并中位 ${f1(x.med)}h / p90 ${f1(x.p90)}h（${x.n} 个；目标 ≤ ${LEAD_MED_H}h / ${LEAD_P90_H}h）：看复核和传球卡在哪`);
  if (m.mergeMain && m.mergeMain.all >= 20 && m.mergeMain.n / m.mergeMain.all > MERGE_MAIN_MAX) warn.push(`「合并 main」提交占 ${Math.round(m.mergeMain.n / m.mergeMain.all * 100)}%（${m.mergeMain.n}/${m.mergeMain.all}，目标 ≤ ${Math.round(MERGE_MAIN_MAX * 100)}%）：用 sync_main / 放宽闸门，别手工合`);
  if (m.flaky.length) warn.push(`同一提交时过时不过（不稳定，要修不要跳过）：${m.flaky.slice(0, 8).join('、')}`);
  if (m.cfr != null && m.cfr > 0.15) warn.push(`上线后 smoke 失败率 ${Math.round(m.cfr * 100)}%（目标 ≤ 15%）`);
  if (m.drill != null && m.drill > DRILL_MAX_DAYS) warn.push(`距上次演练已 ${m.drill} 天（上限 ${DRILL_MAX_DAYS}）：下周先做一次回滚 / 恢复演练，结果写进 docs/演练记录.md`);
  if (m.flagErr) warn.push(`开关登记读不到：${m.flagErr}（开关到期提醒这周没算，修好登记表再看）`);
  for (const x of m.flags ?? []) warn.push(`开关复查：${flagLine(x)}——复查后删开关，或改 release_contract.json 的 review_by`);
  if (m.pf && (m.pf.open > OPEN_MAX || m.pf.drafts > DRAFT_MAX)) warn.push(`开着 ${m.pf.open} 个 PR（草稿 ${m.pf.drafts}，目标 ≤ ${OPEN_MAX} / ${DRAFT_MAX}）：先收尾再开新的（复盘 12-24）`);
  if (m.pf && m.pf.maxDepth > STACK_MAX) warn.push(`叠层最深 ${m.pf.maxDepth} 层，超过 ${STACK_MAX} 层的 ${m.pf.deep} 个：从底层往上合`);
  if (m.boardPerDay != null && m.boardPerDay > BOARD_PER_DAY_MAX) warn.push(`看板「main 有新提交」每天 ${f1(m.boardPerDay)} 条（目标 ≤ ${BOARD_PER_DAY_MAX}）`);
  if (m.tok?.notifShare != null && m.tok.notifShare > NOTIF_SHARE_MAX) warn.push(`会话读入里 ${f1(m.tok.notifShare)}% 发生在被通知叫醒的回合（目标 ≤ ${NOTIF_SHARE_MAX}%）`);
  if (m.mttr != null && m.mttr > 1) warn.push(`恢复时间中位 ${f1(m.mttr)} 小时（目标 ≤ 1）：看手册 §6 哪步慢`);
  const rows = Object.entries(m.byWf).sort((a, b) => b[1].m - a[1].m).map(([k, v]) => `| ${k} | ${v.n} | ${Math.round(v.m)} |`).join('\n');
  return `## 研发周报（近 ${m.days} 天）

| 指标 | 数值 | 说明 |
|---|---|---|
| 部署频率 | ${m.deploys} 次 | 推到 main 的不同提交 |
| 变更前置时间 | ${f1(m.lead)} 小时 | 开 PR → 合并的中位数（${m.merged} 个 PR） |
| 第一个提交 → 合并 | 中位 ${f1(m.cycle.med)}h / p90 ${f1(m.cycle.p90)}h | 真实周期（${m.cycle.n} 个 PR） |
| 每个 PR 的 CI 次数 | 中位 ${f1(m.cycle.ciMed)}（最多 ${m.cycle.ciMax ?? '—'}） | tests + tests-fast，${m.cycle.ciPrs} 个 PR |
| 本机测试代跑 | ${m.cycle.localRuns} 次（失败 ${m.cycle.localFail}） | ${m.cycle.localPrs} 个 PR |
| 变更失败率 | ${m.cfr == null ? '—' : Math.round(m.cfr * 100) + '%'} | 推 main 后 smoke 失败的比例（${m.smokeN} 次） |
| 恢复时间 | ${f1(m.mttr)} 小时 | smoke 从失败到再次通过的中位数 |
| 前置时间按作者 | ${m.leadBy.map(x => `${x.u} ${f1(x.med)}h（p90 ${f1(x.p90)}h，${x.n} 个）`).join('；') || '—'} | 阶段 0 目标：中位 ≤ ${LEAD_MED_H}h、p90 ≤ ${LEAD_P90_H}h |
| 「合并 main」占比 | ${m.mergeMain ? Math.round(m.mergeMain.n / Math.max(1, m.mergeMain.all) * 100) + '%（' + m.mergeMain.n + '/' + m.mergeMain.all + '）' : '—'} | main 上的提交；目标 ≤ ${Math.round(MERGE_MAIN_MAX * 100)}% |
| CI 墙钟分钟 | ${Math.round(m.total)}（被取消 ${Math.round(m.cancelled)}） | 每天 ${Math.round(m.total / m.days)}；并行分片只算一次，**不是计费分钟**（计费看 tools/lib/actions_usage.mjs） |
| 距上次演练 | ${m.drill == null ? '—' : m.drill + ' 天'} | docs/演练记录.md 最新一行；超 ${DRILL_MAX_DAYS} 天变红 |
| 并行 PR | ${m.wip.length} 个 | 非草稿，每人上限 ${WIP_LIMIT}（${Object.entries(m.wipBy ?? {}).map(([a, n]) => `${a} ${n}`).join('、') || '—'}） |
| 开着的 PR（含草稿） | ${m.pf ? `${m.pf.open} 个（草稿 ${m.pf.drafts}）` : '—'} | ${m.pf ? Object.entries(m.pf.by).map(([a, x]) => `${a} ${x.n}（草稿 ${x.draft}）`).join('、') : '—'}；目标 ≤ ${OPEN_MAX} / ${DRAFT_MAX} |
| 叠层 | ${m.pf ? `最深 ${m.pf.maxDepth} 层` : '—'} | 超过 ${STACK_MAX} 层的 ${m.pf ? m.pf.deep : '—'} 个 |
| 看板「main 有新提交」 | ${m.boardPerDay == null ? '—' : f1(m.boardPerDay) + ' 条/天'} | 目标 ≤ ${BOARD_PER_DAY_MAX} |
| 测试失败分类 | ${m.fc && m.fc.runs ? `环境 ${m.fc.env} · 偶发 ${m.fc.flaky} · 真红 ${m.fc.real}` : '—'} | ${m.fc && m.fc.runs ? Object.entries(m.fc.byWf).map(([w, x]) => `${w} 环境 ${x.env} / 偶发 ${x.flaky} / 真红 ${x.real}`).join('；') : '还没有归类注解'}；环境多 → 修环境，偶发多 → 修不稳定的测试 |
| 会话用量（#349） | ${m.tok ? `${m.tok.sessions} 个会话，开场中位 ${m.tok.ctx0 ?? '—'}K，通知回合 ${f1(m.tok.notifShare)}%` : '—'} | 通知回合目标 ≤ ${NOTIF_SHARE_MAX}% |

${warn.length ? '### 要处理\n' + warn.map(w => '- ' + w).join('\n') : '### 要处理\n- 无'}

<details><summary>CI 墙钟分钟按工作流</summary>

| 工作流 | 次数 | 分钟 |
|---|---|---|
${rows}
</details>
${renderShadow(m.shadow)}${renderLedger(m.ledger)}`;
}

// 账本：先列红过的，再列「慢但从没红」的前几项（零捕获慢项 = 候选降到定时跑；现在只记账）
export function renderLedger(L) {
  if (!L) return '';
  const row = r => `| ${r.id} | ${r.red} | ${r.slow || '—'} | ${r.slow ? r.avg + 's' : '—'} | ${r.slow ? r.max + 's' : '—'} |`;
  const red = L.rows.filter(r => r.red).slice(0, 15), slow = L.rows.filter(r => !r.red && r.slow).sort((a, b) => b.avg * b.slow - a.avg * a.slow).slice(0, 10);
  const head = '| 测试 | 红的运行数 | 进「最慢前 15」次数 | 平均 | 最长 |\n|---|---|---|---|---|\n';
  return `
<details><summary>影子捕获账：测试 × 红次数 × 耗时（统计了 ${L.runs} 次测试运行，只记账不改闸门）</summary>

耗时只覆盖每次运行最慢的 15 项；「红的运行数」= 不同运行里这一项最终失败的次数（重跑通过的偶发不算）。

**红过的**
${red.length ? head + red.map(row).join('\n') : '- 无'}

**慢但没红过（零捕获慢项候选，攒够 4 周再看）**
${slow.length ? head + slow.map(row).join('\n') : '- 无'}
</details>
`;
}

async function gh(url, token) {
  const r = await fetch('https://api.github.com/' + url, { headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'User-Agent': 'nbq-weekly-metrics' } });
  if (!r.ok) throw new Error(`${url} → ${r.status}`); return r.json();
}
// 翻页取全；翻到上限最后一页还是满的 = 没取全，记进 short（12-29：commits 正好停在 1000、评论停在 3000，都没人知道）
export async function paged(get, url, { max, stop, short }) {
  const a = [], sep = url.includes('?') ? '&' : '?';
  for (let p = 1; p <= max; p++) { const j = await get(`${url}${sep}per_page=100&page=${p}`); a.push(...j); if (j.length < 100 || stop?.(j)) return a }
  short?.push(`${url.split('?')[0].split('/').slice(3).join('/')} 翻到第 ${max} 页仍有更多`); return a;
}
export async function fetchRuns(repo, token, since, now, get = gh, base = `repos/${repo}/actions/runs`) {
  const pages = async url => { const a = []; for (let p = 1; p <= 10; p++) { const j = await get(`${url}&page=${p}`, token); a.push(j); if (j.workflow_runs.length < 100 || (j.total_count > 1000 && !/created=[^&]*T/.test(url))) break } return a };
  return listRuns(pages, utcDays(since, now.slice(0, 10)), { base, n: 6 });   // 超过 1000 的那天只看第一页就改按小时取；6 天并行（metrics 任务限时 5 分钟）
}
async function fetchAll(repo, token, days, now) {
  const since = new Date(Date.parse(now) - days * 24 * H).toISOString().slice(0, 10), pulls = [];
  const { runs, short } = await fetchRuns(repo, token, since, now);
  const list = (url, max, stop) => paged(u => gh(u, token), url, { max, stop, short });
  pulls.push(...await list(`repos/${repo}/pulls?state=all&sort=updated&direction=desc`, 30, j => Date.parse(j.at(-1).updated_at) < Date.parse(since)));
  const commits = await list(`repos/${repo}/commits?sha=main&since=${since}T00:00:00Z`, 50);
  await fetchFirstCommits(repo, token, pulls, now, days);
  const openPulls = await list(`repos/${repo}/pulls?state=open`, 10);
  let comments = null; try { comments = await list(`repos/${repo}/issues/comments?since=${since}T00:00:00Z`, 200) } catch { comments = null }   // 读不到 → 那几行写「—」，不挡周报
  return { runs, short, pulls, commits, openPulls, comments };
}

// 窗口内合并的 PR 各取第一个提交的时间（接口按时间正序，取第一条即可；上限 150 个，读不到的跳过不挡周报）
export async function fetchFirstCommits(repo, token, pulls, now, days, get = gh) {
  const t0 = Date.parse(now) - days * 24 * H;
  await pool(pulls.filter(p => p.merged_at && Date.parse(p.merged_at) >= t0).slice(0, 150), async p => {
    try { const c = (await get(`repos/${repo}/pulls/${p.number}/commits?per_page=1`, token))[0]; if (c) p.first_commit_at = c.commit.author.date } catch { /* 跳过 */ }
  });
}
// 逐个请求要 6 分钟，超过 metrics 任务的 5 分钟限时（12-29 实测）→ 8 个一组并行；结果按原顺序
export async function pool(items, one, n = 8) {
  const out = [], q = items.map((x, i) => [x, i]);
  await Promise.all(Array.from({ length: n }, async () => { for (let e; (e = q.shift());) out[e[1]] = await one(e[0]) }));
  return out;
}

// 取测试运行的注解（上限 60 次运行、最新优先，避免 API 调用过多）；取不到的运行跳过，不挡周报
export async function fetchAnnots(repo, token, runs, now, days, get = gh) {
  const t0 = Date.parse(now) - days * 24 * H, ok2 = r => ['success', 'failure'].includes(r.conclusion) && Date.parse(r.created_at) >= t0, newest = (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at),
    // 12-25（T7）：tests 照旧最多 60 次；另取 tests-fast / 本机测试代跑最多 60 次，只为「失败分类」注解
    picks = [...runs.filter(r => wf(r) === 'tests' && ok2(r)).sort(newest).slice(0, 60), ...runs.filter(r => ['tests-fast', 'local-tests'].includes(wf(r)) && ok2(r)).sort(newest).slice(0, 60)], annots = []; let ok = 0;
  const got = await pool(picks, async r => {
    const mine = [];
    try {
      const jobs = (await get(`repos/${repo}/actions/runs/${r.id}/jobs?per_page=100`, token)).jobs.filter(j => /^test \(|^fast$|^本机测试/.test(j.name));
      for (const j of jobs) for (const a of await get(`repos/${repo}/check-runs/${j.id}/annotations?per_page=100`, token)) mine.push({ run_id: r.id, wf: wf(r), level: a.annotation_level, title: a.title, message: a.message });
      if (wf(r) === 'tests') ok++;   // 影子捕获账的「统计了几次」只算 tests
    } catch { /* 过期 / 无权限：跳过这次运行 */ }
    return mine;
  });
  annots.push(...got.flat());
  return { annots, annotRuns: ok };
}

// 选测影子对照：算不出来只写原因，不挡周报
async function shadowOf(repo, token, runs) {
  try { return shadow(await fetchShadow(repo, runs, u => gh(u, token), pool)) } catch (e) { return { err: String(e?.message || e).split('\n')[0].slice(0, 200) } }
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
    if (process.argv.includes('--shadow')) {
      const t0 = Date.parse(now) - days * 24 * H, got = await fetchRuns(REPO, token, new Date(t0).toISOString().slice(0, 10), now, gh, `repos/${REPO}/actions/workflows/tests.yml/runs`);
      const s = await shadowOf(REPO, token, got.runs.filter(r => Date.parse(r.created_at) >= t0));
      console.log(renderShadow(s) + (got.short.length ? `- 运行记录没取全：${got.short.join('；')}\n` : '')); process.exit(s.err ? 1 : 0);
    }
    data = { ...(await fetchAll(REPO, token, days, now)), now };
    const [an, sh] = await Promise.all([fetchAnnots(REPO, token, data.runs, now, days), shadowOf(REPO, token, data.runs.filter(r => Date.parse(r.created_at) >= Date.parse(now) - days * 24 * H))]);
    Object.assign(data, an, { shadow: sh });
  }
  let drillText = null; try { drillText = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'docs', '演练记录.md'), 'utf8') } catch {}
  const { meta: flagMeta, err: flagErr } = await loadFlagMeta();   // 12-25（T4）：含 release_contract.d/；读不到写原因（#1885 复核 ②）
  if (process.argv.includes('--drill')) {   // 给 handoff_check --brief 用：只在超期时打一行，离线、不要 token
    const d = drillText == null ? null : drillDays(drillText, new Date().toISOString());
    if (d != null && d > DRILL_MAX_DAYS) console.log(`⚠ 距上次回滚 / 恢复演练已 ${d} 天（上限 ${DRILL_MAX_DAYS}）：下周先还债，见 docs/演练记录.md`);
    if (flagErr) console.log(`⚠ 开关登记读不到：${flagErr}`);
    for (const x of flagDue(flagMeta, new Date().toISOString()).filter(x => x.left < 0)) console.log(`⚠ 开关过了复查日：${flagLine(x)}`);   // brief 只报已过期的，7 天内到期的看周报
    process.exit(0);
  }
  const md = render(compute({ ...data, days, drillText, flagMeta, flagErr }));
  console.log(md);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
}
