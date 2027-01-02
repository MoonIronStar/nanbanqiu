// 在制品与陈旧提醒（W2，前端开发测试流程复盘落地清单）：handoff_check.sh 用。纯函数 + CLI，测试 tests/unit/wip_stale.mjs。
// ① 在制品把草稿也算上（草稿占着人的注意力，ADR 0012 的上限只数非草稿，看不出积压）；草稿开了超过 7 天列最老三个。
// ② Issue #65「本周」块标题里的「MM-DD 起」超过 7 天没换就提示（排期只认那里，过期 = 开工的人照着旧排期做）。
// 用法：gh api "repos/<仓库>/pulls?state=open&per_page=100" | node tools/lib/wip_stale.mjs --wip
//       gh api "repos/<仓库>/issues/65" --jq .body | node tools/lib/wip_stale.mjs --week
//       gh api --paginate "repos/<仓库>/issues?state=open&per_page=100" --jq '.[]' | node tools/lib/wip_stale.mjs --weekdraft   （#65 顶部块草稿，只打印不改 #65；Issue 超过一页必须 --paginate）
// 没事 / 读不到 → 不出声、退出 0（不打断交接检查）；测试用 NBQ_NOW=<ISO 时间> 固定「现在」。
import { pathToFileURL } from 'node:url';
export const STALE_DAYS = 7;
const DAY = 864e5, TZ = 'Australia/Melbourne';
const days = (now, iso) => Math.floor((now - Date.parse(iso)) / DAY);

// 每人「非草稿数（草稿 n）」；有超过 7 天的草稿时，同一行接着列最老三个（开了几天；7 天以上没动的再写没动几天）
export function wipLine(prs, now = Date.now()) {
  if (!Array.isArray(prs)) return '';
  const own = prs.filter(p => p && p.user && !/dependabot/.test(p.user.login || ''));
  const by = new Map();
  for (const p of own) { const c = by.get(p.user.login) || { ready: 0, draft: 0 }; p.draft ? c.draft++ : c.ready++; by.set(p.user.login, c); }
  const people = [...by.keys()].sort().map(u => { const c = by.get(u); return `${u} ${c.ready}${c.draft ? `（草稿 ${c.draft}）` : ''}`; }).join('、');
  const stale = own.filter(p => p.draft && now - Date.parse(p.created_at) > STALE_DAYS * DAY).sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
  if (!stale.length) return people;
  const idle = p => (p.updated_at ? days(now, p.updated_at) : days(now, p.created_at));
  const list = stale.slice(0, 3).map(p => `#${p.number} 开 ${days(now, p.created_at)} 天${idle(p) >= STALE_DAYS ? `·${idle(p)} 天没动` : ''}`).join('、');
  const adr = stale.some(p => idle(p) >= 14) ? '；ADR 0012：草稿两周没动就关' : '';
  return `${people}；⚠ 草稿超 ${STALE_DAYS} 天 ${stale.length} 个，最老：${list}（合掉 / 关掉 / 在 PR 写清在等什么${adr}）`;
}

// ③ 开新分支前的在制品闸门（复盘 12-24 L1，台账 R034）：草稿也算；叠层按 base → head 链算深度（直接基于 main 是 0 层）。
//   12-21 至 12-24 开着 114 个（草稿 111），叠层最深 12：上限只数非草稿时看不出来。默认只提示；NBQ_WIP_MODE=block 才拦（数字等 owner-todo session-budget-rules）。
export const WIP_MAX = 8, STACK_MAX = 3;
export function stackDepths(prs) {
  const base = new Map(); for (const p of prs || []) if (p?.head?.ref) base.set(p.head.ref, { b: p.base?.ref, n: p.number });
  const depth = (ref, seen = new Set()) => { const x = base.get(ref); if (!x || !x.b || x.b === 'main' || seen.has(ref)) return 0; seen.add(ref); return 1 + depth(x.b, seen); };
  return new Map([...base].map(([ref, x]) => [x.n, depth(ref)]));
}
// 合并列车（land_pr.sh --stack，复盘 §11 T6）：从底层 PR 起，顺着「别的 PR 的基 = 这个 PR 的分支」往上找；某层有两个以上上层（分叉）就停在那层
export function stackChain(prs, bottom) {
  const byNum = new Map((prs || []).map(p => [p.number, p])), all = [...byNum.values()], out = []; let cur = byNum.get(+bottom); const seen = new Set();   // 按号去重：分页重叠时同一个 PR 出现两次不算分叉
  while (cur && !seen.has(cur.number)) { seen.add(cur.number); out.push(cur.number); const up = all.filter(p => p.base?.ref === cur.head?.ref); if (up.length !== 1) break; cur = up[0] }
  return out;
}
export function wipGate(prs, me, { max = WIP_MAX, stack = STACK_MAX } = {}) {
  if (!Array.isArray(prs) || !me) return { over: false, lines: [] };
  const mine = prs.filter(p => p?.user?.login === me), d = stackDepths(prs), lines = [];
  const deep = mine.map(p => [p.number, d.get(p.number) || 0]).filter(([, k]) => k > stack).sort((a, b) => b[1] - a[1]);
  if (mine.length >= max) lines.push(`⚠️ 你开着 ${mine.length} 个 PR（含草稿 ${mine.filter(p => p.draft).length} 个，上限 ${max}）：先合掉 / 关掉旧的再开新的（复盘 12-24 L1）`);
  if (deep.length) lines.push(`⚠️ 你有 ${deep.length} 个 PR 叠得超过 ${stack} 层（最深 #${deep[0][0]} 第 ${deep[0][1]} 层）：先从底层往上合，别再往上叠`);
  return { over: lines.length > 0, lines };
}

// 墨尔本今天的年月日（排期按墨尔本日期，和 handoff_check 的上线倒计时一致）
const melDate = now => { const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now)).split('-').map(Number); return Date.UTC(y, m - 1, d); };

// 顶部第一个「## 本周」标题；标题里的「MM-DD 起」超过 7 天 → 一句提示；没写日期 → 提示补上；没有本周块 → 空串
export function weekLine(body, now = Date.now()) {
  if (typeof body !== 'string') return '';
  const h = body.split('\n').find(l => /^## 本周/.test(l));
  if (!h) return '';
  const m = h.match(/(\d{1,2})-(\d{1,2}) *起/);
  if (!m) return '⚠ #65「本周」标题没写「MM-DD 起」，看不出几天没更新：每周一把标题改成「## 本周（MM-DD 起…）」';
  const today = melDate(now), y = new Date(today).getUTCFullYear();
  let start = Date.UTC(y, +m[1] - 1, +m[2]);
  if (start - today > 30 * DAY) start = Date.UTC(y - 1, +m[1] - 1, +m[2]);   // 跨年：12 月的标题在 1 月读
  const n = Math.round((today - start) / DAY);
  if (n <= STALE_DAYS) return '';
  return `⚠ #65「本周」块是 ${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')} 起的，已 ${n} 天没换：每周一更新事项并把标题改成新的「MM-DD 起」`;
}

// #65「本周」块草稿：带「本周」标签的开着 Issue 进表（≤3 件），挂里程碑的只列候选。负责人 / 完成标准取不到就留「（填）」
export function weekDraft(issues, now = Date.now()) {
  if (!Array.isArray(issues)) return '';
  const open = issues.filter(i => i && !i.pull_request && i.state !== 'closed' && i.number !== 65), tagged = i => (i.labels || []).some(l => (l.name || l) === '本周');
  const week = open.filter(tagged).sort((a, b) => a.number - b.number), cell = t => String(t || '（填）').replace(/\|/g, '｜').trim().slice(0, 80);
  const done = i => /^[\s>*#-]*(?:验收(?:标准)?|完成标准|做到什么算完)[：:]\s*(\S.*)$/m.exec(i.body || '')?.[1];
  const d = new Date(melDate(now)).toISOString().slice(5, 10);
  const out = [`## 本周（${d} 起），最多 3 件；做完摘「本周」标签`, '', '| 事项 | 负责人 | 这周做到什么算完 | Issue |', '|---|---|---|---|',
    ...week.slice(0, 3).map(i => `| ${cell(i.title)} | ${cell((i.assignees || []).map(a => a.login).join('、'))} | ${cell(done(i))} | #${i.number} |`)];
  if (week.length > 3) out.push('', `⚠ 「本周」标签有 ${week.length} 个（上限 3），没进表：${week.slice(3).map(i => '#' + i.number).join(' ')}`);
  const cand = open.filter(i => !tagged(i) && i.milestone).sort((a, b) => a.milestone.number - b.milestone.number || a.number - b.number);
  if (week.length < 3 && cand.length) out.push('', '候选（挂着里程碑、没打「本周」）：', ...cand.slice(0, 5).map(i => `- #${i.number} ${cell(i.title)}（${i.milestone.title}）`));
  return out.join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {   // 路径带中文（如「文稿/南伴球」）时 import.meta.url 是转义过的，不能手拼 file://
  const arg = process.argv[2];
  if (arg !== '--wip' && arg !== '--week' && arg !== '--gate' && arg !== '--chain' && arg !== '--weekdraft') { console.log('用法：… | node tools/lib/wip_stale.mjs --wip|--week|--weekdraft|--gate <账号>|--chain <底层 PR 号>'); process.exit(2); }
  let input = ''; for await (const c of process.stdin) input += c;
  const now = process.env.NBQ_NOW ? Date.parse(process.env.NBQ_NOW) : Date.now();
  let out = '';
  if (arg === '--chain') {   // land_pr.sh --stack 用：输入是多页 pulls（每页一行）；输出从底层往上的 PR 号，空格分隔
    const a = []; for (const m of input.split(/\n(?=\[)/)) { try { a.push(...JSON.parse(m)) } catch { } }
    console.log(stackChain(a, process.argv[3]).join(' ')); process.exit(0);
  }
  if (arg === '--gate') {   // new_branch.sh 用：输入是多页 pulls 拼成的数组；超限只提示，NBQ_WIP_MODE=block 且没写 NBQ_WIP_OVER 才退出 3
    let g = { over: false, lines: [] }; try { g = wipGate(JSON.parse(input), process.argv[3]); } catch { }
    g.lines.forEach(l => console.log(l));
    if (g.over && process.env.NBQ_WIP_OVER) console.log(`ℹ️ 超限放行：${process.env.NBQ_WIP_OVER}（写进 PR 描述）`);
    process.exit(g.over && process.env.NBQ_WIP_MODE === 'block' && !process.env.NBQ_WIP_OVER ? 3 : 0);
  }
  if (arg === '--week') out = weekLine(input, now);
  else if (arg === '--weekdraft') { try { out = weekDraft(input.trimStart().startsWith('[') ? JSON.parse(input) : input.split('\n').filter(Boolean).map(l => JSON.parse(l)), now); } catch { out = ''; } }
  else { try { out = wipLine(JSON.parse(input), now); } catch { out = ''; } }
  if (out) console.log(out);
}
