// 交接 / 回帖附证据（12-14，#1398 ⑤，#1395 复盘第 5 层「说法不核对」）：发出前由机器补上，不靠手写。
//   ① 正文里每个 #编号 补上标题和状态：「#1383（场边照片…，open）」——写错的编号一眼看得出来（已带括号的不重复补）。
//   ② 正文提到「已上线 / 线上版本 / 部署 / 上线了」→ 末尾附一行线上证据：smoke 核对通过后打的最新发布标记 deploy-<日期>-<提交号>（smoke.yml）与 main 的距离。
//     会话里连不上正式站，发布标记 = 会话里能读到的、由 smoke 机器核对过的「线上是哪一版」。
// 用法：printf '%s' "$BODY" | node tools/lib/say_evidence.mjs      （pr_say.sh、handoff_check.sh --draft 调用；读不到 GitHub 时原样输出）
import { execFileSync } from 'node:child_process'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { REPO } from './repo.mjs';

export const LIVE_RE = /已上线|上线了|线上版本|部署/;
const NUM_RE = /(?<![\w/&#-])#(\d{1,6})(?![\d（(])/g;
// 纯函数：text + lookup(n) → { title, state } | null；live() → 证据行 | null
export function annotate(text, { lookup, live, max = 20 }) {
  const seen = new Map(); let n = 0;
  const out = String(text).replace(NUM_RE, (m, d) => {
    if (!seen.has(d)) seen.set(d, n++ < max ? lookup(d) : null);
    const it = seen.get(d); if (!it) return m;
    const t = it.title.length > 24 ? it.title.slice(0, 24) + '…' : it.title;
    return `${m}（${t}，${it.state}）`;
  });
  const ev = LIVE_RE.test(text) ? live() : null;
  return ev ? `${out}\n\n${ev}` : out;
}

const gh = args => execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 15000 }).trim();
const git = args => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 15000 }).trim();
export function ghLookup(n) {
  try { const [state, merged, ...t] = gh(['api', `repos/${REPO}/issues/${n}`, '--jq', '[.state, (.pull_request.merged_at != null and .pull_request != null | tostring), .title]|join("\\t")']).split('\t');
    return { title: t.join(' '), state: merged === 'true' ? 'merged' : state } } catch { return { title: '读不到这个编号', state: '？' } }
}
export function liveEvidence() {
  try {
    const tags = git(['ls-remote', '--tags', 'origin', 'refs/tags/deploy-*']).split('\n').filter(Boolean).map(l => { const [sha, ref] = l.split('\t'); return { sha, tag: ref.replace('refs/tags/', '') } });
    if (!tags.length) return '线上证据（机器读取）：读不到发布标记 deploy-*，不能确认线上版本——先看 smoke 运行日志里的「线上版本」';
    const day = tags.map(t => t.tag.split('-')[1]).sort().pop(), cand = tags.filter(t => t.tag.split('-')[1] === day);
    const cnt = s => { try { return +git(['rev-list', '--count', s]) } catch { return -1 } };
    const top = cand.sort((a, b) => cnt(a.sha) - cnt(b.sha)).pop();
    let main = '', behind = '';
    try { git(['fetch', '-q', 'origin', 'main']); main = git(['rev-parse', '--short=7', 'origin/main']); const b = +git(['rev-list', '--count', `${top.sha}..origin/main`]); behind = b ? `，落后 main ${b} 个提交` : '，= main' } catch {}
    return `线上证据（机器读取）：smoke 核对通过的最新发布标记 ${top.tag}（main=${main || '？'}${behind}）`;
  } catch { return '线上证据（机器读取）：读不到发布标记（git ls-remote 失败）' }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {   // 只在直接运行时读 stdin（被测试 import 不读）
  let s = ''; for await (const c of process.stdin) s += c;
  try { process.stdout.write(annotate(s, { lookup: ghLookup, live: liveEvidence })) } catch { process.stdout.write(s) }
}
