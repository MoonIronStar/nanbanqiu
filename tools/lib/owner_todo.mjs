// 所有者待办登记表（ADR 0019，11-24）：「待所有者」事项只登记在 docs/owner_todos/（一项一个文件 <id>.json + _meta.json，#889：共享清单每次合并都冲突；顺序看 seq，新增项不写 seq 就排最后），状态一律由机器核对，不再抄进交接 / PR 描述 / 回复。
//   node tools/lib/owner_todo.mjs [--brief|--json]     列出还没做的（核对依据 + 核对时间）
//   node tools/lib/owner_todo.mjs --grep <正则>        只列匹配的（可与 --brief 合用）；遇到「卡在审批 / 环境 / 密钥」先查这里
//   node tools/lib/owner_todo.mjs --done <id> "<依据>"  所有者在对话里说「做完了」→ 记一条回执（Issue 评论，公开、有时间、机器可读）
// 核对类型：pr_merged{pr} · migration{file}（db-parity 成功且那次运行的提交里已含该迁移文件 = 两库都执行了，见 tools/db_parity.sh「缺：」）· job_ok{workflow,job[,event,maxHours,step]}（最近成功的作业；加 step=步骤名 时那一步也得是 success，不认 skipped——12-16：deploy-notify「缺密钥→后面步骤 skipped」作业照样 success，17 次没部署没人发现；加 event=schedule 只认定时触发的，加 maxHours 超时没有就算「待办」= 监控备份没断）· probe{keys}（smoke.yml 的 owner-state 作业输出 NBQ_PROBE：Secrets / 桶在不在）· manual（只能人做，靠回执）
// 到期日（12-16）：任一项可写 due:"YYYY-MM-DD"（外部硬期限，如测试号 12-31 到期）；还没做的项剩 ≤ 7 天或已过期，--brief 里排最前并标 ⏰，开工的 handoff_check 就能看到，不靠人记。
// 判定函数是纯函数（evaluate），网络都在 gather；gh 读不到时状态是「未核对」，不是「待办」，不替所有者下结论。
import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { REPO as _REPO } from './repo.mjs';
export const PROBE_RE = /NBQ_PROBE (\{"[^\n]*\})/, REPO = _REPO, ackTag = id => `<!-- nbq-owner-done:${id} -->`;
const gh = (...a) => JSON.parse(execFileSync('gh', ['api', ...a], { encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] }));
export const jobKey = v => `${v.workflow}/${v.job}${v.event ? '@' + v.event : ''}`;
const tryGh = (...a) => { try { return gh(...a) } catch { return null } };
// 纯函数：一个作业算不算「真跑成了」——作业 success，且写了 step 时那一步也是 success（skipped / 没这一步都不算）
export const jobPasses = (j, v = {}) => !!j && j.conclusion === 'success' && (!v.step || (j.steps || []).some(s => s.name === v.step && s.conclusion === 'success'));
// 纯函数：到期剩几天（按 UTC 日历日；没写 due = null）
export const daysLeft = (due, now = Date.now()) => due ? Math.round((Date.parse(due + 'T00:00:00Z') - Date.parse(new Date(now).toISOString().slice(0, 10) + 'T00:00:00Z')) / 864e5) : null;

// 登记表读写（#889）：拆分 / 合并是纯函数，测试用真实数据验「拆分前后逐项相等」
export const TODO_DIR = new URL('../../docs/owner_todos/', import.meta.url);
export const splitRegistry = reg => ({ meta: { 说明: reg.说明, ack_issue: reg.ack_issue }, files: Object.fromEntries(reg.items.map((it, i) => [`${it.id}.json`, { seq: i + 1, ...it }])) });
export const mergeRegistry = (meta, files) => ({ ...meta, items: Object.values(files).sort((a, b) => (a.seq ?? 1e9) - (b.seq ?? 1e9) || a.id.localeCompare(b.id)).map(({ seq, ...it }) => it) });
export const loadRegistry = (dir = TODO_DIR) => { const rd = f => JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8')); return mergeRegistry(rd('_meta.json'), Object.fromEntries(fs.readdirSync(dir).filter(f => f.endsWith('.json') && f !== '_meta.json').map(f => [f, rd(f)]))) };

// 纯函数：items + 事实 → 每项的状态。state：done 已做 · open 待所有者 · blocked 前置没做完 · unknown 机器核对不了（读不到 gh / 缺探针数据）
export function evaluate(items, F = {}, now = Date.now()) {
  const out = [];
  for (const it of items) {
    const v = it.verify || { kind: 'manual' }, ack = F.acks?.[it.id]; let r;
    if (ack) r = { state: 'done', basis: `回执 ${ack.at.slice(0, 16)} ${ack.note || ''}`.trim(), at: ack.at };
    else if (v.kind === 'pr_merged') { const p = F.prs?.[v.pr]; r = !p ? { state: 'unknown', basis: `读不到 #${v.pr}` } : p.merged ? { state: 'done', basis: `#${v.pr} 已合并`, at: p.at } : { state: 'open', basis: `#${v.pr} 未合并` } }
    else if (v.kind === 'migration') { const m = F.migrations?.[v.file]; r = m === undefined ? { state: 'unknown', basis: '读不到 db-parity 运行记录' } : m ? { state: 'done', basis: `db-parity ✅ run ${m.run}（该提交已含 ${v.file}）`, at: m.at } : { state: 'open', basis: `没有 db-parity 成功记录覆盖 ${v.file}` } }
    else if (v.kind === 'job_ok') { const j = F.jobs?.[jobKey(v)], tag = v.event ? `（${v.event} 触发）` : '', stale = j && v.maxHours && now - Date.parse(j.at) > v.maxHours * 3600e3; r = j === undefined ? { state: 'unknown', basis: '读不到运行记录' } : j && !stale ? { state: 'done', basis: `${v.workflow} ${v.job}${tag} 成功 run ${j.run}`, at: j.at } : { state: 'open', basis: stale ? `${v.workflow} 的 ${v.job}${tag} 最近一次成功是 ${j.at.slice(0, 16)}，已超过 ${v.maxHours} 小时` : `${v.workflow} 的 ${v.job}${tag} 近期没有成功` } }
    else if (v.kind === 'probe') { const P = F.probe; if (!P) r = { state: 'unknown', basis: '读不到 owner-state 探针（还没跑过 / 日志读不到）' }; else { const bad = v.keys.filter(k => P.data[k] !== true), nul = bad.filter(k => P.data[k] == null); r = !bad.length ? { state: 'done', basis: `探针 ✅ run ${P.run}`, at: P.at } : nul.length ? { state: 'unknown', basis: `探针判定不了：${nul.join('、')}` } : { state: 'open', basis: `探针显示缺：${bad.join('、')}（run ${P.run}）` } } }
    else r = { state: 'open', basis: '只能所有者做；做完在对话里说一声，AI 记回执' };
    out.push({ id: it.id, title: it.title, blocks: it.blocks, who: it.who || 'owner', needs: it.needs || [], ...(it.due ? { due: it.due, daysLeft: daysLeft(it.due, now) } : {}), ...r, checkedAt: new Date(now).toISOString() });
  }
  const done = new Set(out.filter(o => o.state === 'done').map(o => o.id));
  for (const o of out) if (o.state === 'open' && o.needs.some(n => !done.has(n))) { o.state = 'blocked'; o.basis = `等 ${o.needs.filter(n => !done.has(n)).join('、')} 先做完` }
  return out;
}

export const render = (rs, { brief = false, now = Date.now() } = {}) => {
  const icon = { done: '✅', open: '⏳', blocked: '⏸', unknown: '❓' }, t = new Date(now).toISOString().slice(0, 16).replace('T', ' ') + ' UTC';
  const mine = rs.filter(r => r.who === 'owner'), other = rs.filter(r => r.who !== 'owner' && r.state !== 'done'), nd = rs.filter(r => r.state === 'done').length;
  const near = r => r.state !== 'done' && r.daysLeft != null && r.daysLeft <= 7, dueTag = r => !near(r) ? '' : r.daysLeft < 0 ? `⏰ 已过期 ${-r.daysLeft} 天（${r.due}）` : `⏰ 剩 ${r.daysLeft} 天到期（${r.due}）`;
  const show = mine.filter(r => !brief || r.state !== 'done').sort((a, b) => (near(b) - near(a)) || (near(a) ? a.daysLeft - b.daysLeft : 0));   // 快到期的排最前（sort 稳定，其余保持登记顺序）
  const lines = show.map(r => `  ${dueTag(r) ? dueTag(r) + ' ' : ''}${icon[r.state]} ${r.id}：${r.title}${r.blocks ? `（挡 ${r.blocks}）` : ''} ｜ ${r.basis}`);
  const who = { ai: 'AI', collab: '协作者' }, oth = other.length ? [`  （在等 AI / 协作者，不是所有者的事：${other.map(r => `${r.id}[${who[r.who] || r.who}]`).join('、')}）`] : [];
  return [`── 待所有者事项（机器核对于 ${t}；已做 ${nd} 项${brief ? '，不列' : ''}；❓=没法自动核对，别当待办转述）：`, ...(lines.length ? lines : ['  无']), ...oth].join('\n');
};

export function gather(items) {
  const F = { acks: {}, prs: {}, migrations: {}, jobs: {} }, reg = loadRegistry();
  const cs = tryGh(`repos/${REPO}/issues/${reg.ack_issue}/comments?per_page=100`, '--paginate');
  if (cs) for (const c of cs) for (const it of items) if (c.body.includes(ackTag(it.id))) F.acks[it.id] = { at: c.created_at, by: c.user.login, note: (c.body.split('\n').find(l => l.startsWith('依据：')) || '').slice(3) };
  let parity;
  if (items.some(it => it.verify?.kind === 'probe' && !F.acks[it.id])) {   // 最近一次成功的 owner-state 作业 → 读日志里的 NBQ_PROBE 行（只有布尔，没有任何值）
    for (const r of tryGh(`repos/${REPO}/actions/workflows/smoke.yml/runs?per_page=30`)?.workflow_runs ?? []) {
      const j = tryGh(`repos/${REPO}/actions/runs/${r.id}/jobs`)?.jobs?.find(x => x.name === 'owner-state' && x.conclusion === 'success'); if (!j) continue;
      try { const m = execFileSync('gh', ['api', `repos/${REPO}/actions/jobs/${j.id}/logs`], { encoding: 'utf8', maxBuffer: 8 << 20, stdio: ['ignore', 'pipe', 'ignore'] }).match(PROBE_RE); if (m) { F.probe = { run: r.id, at: j.completed_at, data: JSON.parse(m[1]) }; break } } catch {}
    }
  }
  for (const it of items) { const v = it.verify || {};
    if (F.acks[it.id]) continue;
    if (v.kind === 'pr_merged') { const p = tryGh(`repos/${REPO}/pulls/${v.pr}`); if (p) F.prs[v.pr] = { merged: !!p.merged_at, at: p.merged_at } }
    if (v.kind === 'migration') {
      parity ??= tryGh(`repos/${REPO}/actions/workflows/db-parity.yml/runs?status=success&per_page=15`)?.workflow_runs ?? null;
      F.migrations[v.file] = parity === null ? undefined : (() => { for (const r of parity) if (tryGh(`repos/${REPO}/contents/server/migrations/${v.file}?ref=${r.head_sha}`)) return { run: r.id, at: r.created_at }; return null })();
    }
    if (v.kind === 'job_ok') {
      const runs = tryGh(`repos/${REPO}/actions/workflows/${v.workflow}/runs?per_page=${v.event ? 30 : 12}${v.event ? '&event=' + v.event : ''}`)?.workflow_runs; let hit = null;
      if (!runs) F.jobs[jobKey(v)] = undefined;
      else { for (const r of runs) { const j = tryGh(`repos/${REPO}/actions/runs/${r.id}/jobs`)?.jobs?.find(x => x.name === v.job && jobPasses(x, v)); if (j) { hit = { run: r.id, at: j.completed_at }; break } } F.jobs[jobKey(v)] = hit }
    }
  }
  return F;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2), reg = loadRegistry();
  if (a[0] === '--done') {
    const [, id, note] = a, it = reg.items.find(i => i.id === id);
    if (!it || !note || a.length !== 3 || note.startsWith('--')) { console.error('用法：--done <id> "<依据>"；id 见 docs/owner_todos/'); process.exit(2) }
    execFileSync('gh', ['api', `repos/${REPO}/issues/${reg.ack_issue}/comments`, '-f', `body=${ackTag(id)}\n✅ **${id}**：${it.title}\n依据：${note}\n\n> 所有者已做的回执（机器记账，勿删；状态由 tools/lib/owner_todo.mjs 读取）。`], { stdio: 'inherit' });
    try { const f = await import('./collab_feed.mjs'); f.post(f.buildNote('已完成', `所有者待办 ${id} 已记回执：${it.title}`, execFileSync('gh', ['api', 'user', '--jq', '.login'], { encoding: 'utf8' }).trim(), f.coOwners())) } catch (e) { console.error('主干动态没发出去（回执已记）：' + e.message) }   // 12-15：顺带告诉协作者（tools/lib/collab_feed.mjs）
    process.exit(0);
  }
  let rs = evaluate(reg.items, gather(reg.items));
  const gi = a.indexOf('--grep');   // 12-21：卡在「审批 / 环境 / 密钥 / 迁移」类外部步骤时，先 --grep 关键词（正则）查有没有已登记的待办（#1421 复盘）
  if (gi >= 0 && a[gi + 1]) { const re = new RegExp(a[gi + 1], 'i'); rs = rs.filter(r => re.test(JSON.stringify(r))) }
  console.log(a.includes('--json') ? JSON.stringify(rs, null, 1) : render(rs, { brief: a.includes('--brief') }));
}
