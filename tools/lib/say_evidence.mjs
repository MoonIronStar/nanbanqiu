// 交接 / 回帖附证据（12-14，#1398 ⑤，#1395 复盘第 5 层「说法不核对」）：发出前由机器补上，不靠手写。
//   ① 正文里每个 #编号 补上标题和状态：「#1383（场边照片…，open）」——写错的编号一眼看得出来（已带括号的不重复补）。
//   ② 正文提到「已上线 / 线上版本 / 部署 / 上线了」→ 末尾附一行线上证据：smoke 核对通过后打的最新发布标记 deploy-<日期>-<提交号>（smoke.yml）与 main 的距离。
//     会话里连不上正式站，发布标记 = 会话里能读到的、由 smoke 机器核对过的「线上是哪一版」。
//   ③ 12-26（逃逸「没查待办」第 14 次）：正文在问所有者（@SMG562 / 所有者 + 问句）→ 自动按关键词查 docs/owner_todos/，末尾附「已查待办」一行，登记过的事别当新问题再问一遍。
//   ④ 12-26（逃逸「地址没核对」第 3 次，12-15 主干演示站被当真后台）：正文里每个网址发出前核对——主干演示站补「演示站」说明；分支预览按 Cloudflare Pages 检查核对
//     「哪个分支 @ 哪个提交、部署成没成」并写在地址后面；对不上任何远端分支 / 打开是 404 的地址标 ⛔，pr_say（--strict）就不发。
// 用法：printf '%s' "$BODY" | node tools/lib/say_evidence.mjs [--strict]   （pr_say.sh 带 --strict、handoff_check.sh --draft 调用；读不到 GitHub 时原样输出）
//   单独核对一个要发给所有者的地址（聊天里给链接前）：node tools/preview_url.mjs --check <地址>
import { execFileSync } from 'node:child_process'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { REPO } from './repo.mjs';

export const LIVE_RE = /已上线|上线了|线上版本|部署/;
const NUM_RE = /(?<![\w/&#-])#(\d{1,6})(?![\d（(])/g;
// 纯函数：text + lookup(n) → { title, state } | null；live() → 证据行 | null
export function annotate(text, { lookup, live, todos = () => null, urls = t => ({ text: t, notes: [] }), max = 20 }) {
  const seen = new Map(); let n = 0;
  const out = String(text).replace(NUM_RE, (m, d) => {
    if (!seen.has(d)) seen.set(d, n++ < max ? lookup(d) : null);
    const it = seen.get(d); if (!it) return m;
    const t = it.title.length > 24 ? it.title.slice(0, 24) + '…' : it.title;
    return `${m}（${t}，${it.state}）`;
  });
  const u = urls(out), tail = [LIVE_RE.test(text) ? live() : null, ...u.notes, todos(text)].filter(Boolean);
  return tail.length ? `${u.text}\n\n${tail.join('\n')}` : u.text;
}

// ③ 问所有者之前先查待办（纯函数；judge(items) → owner_todo.mjs evaluate 的结果）
export const isOwnerAsk = t => /@SMG562|所有者/i.test(t) && /[？?]|请你|需要你|麻烦你|你来|等你|你批|你确认|你勾|能不能|要不要|帮忙|批准|需要.{0,6}(操作|确认|勾)/.test(t);
const STOP = new Set('smg562 github settings main adr secret secrets new the and for check device migration prod staging job set off pr ok go'.split(' '));
const hanGrams = s => { const g = new Set(); for (const [w] of String(s).matchAll(/[\u4e00-\u9fff]{2,}/g)) for (let i = 0; i + 2 <= w.length; i++) g.add(w.slice(i, i + 2)); return g };
const noUrl = s => String(s || '').replace(/https?:\/\/\S+/g, ' ');
// 按稀有度打分（IDF）：一个词在越少的待办里出现越有区分度；「迁移 / 真机 / migrate」这类到处都有的词几乎不加分
const toks = s => { s = noUrl(s).toLowerCase(); return new Set([...(s.match(/[a-z][a-z0-9]{2,}/g) || []).filter(w => !STOP.has(w)), ...hanGrams(s)]) };
export function relatedTodos(text, items, max = 3) {
  const low = noUrl(text).toLowerCase(), prs = new Set([...low.matchAll(/#(\d+)/g)].map(m => +m[1])), tt = toks(text);
  const T = items.map(it => toks(`${it.id.replace(/-/g, ' ')} ${it.title || ''}`)), df = new Map();
  for (const ts of T) for (const w of ts) df.set(w, (df.get(w) || 0) + 1);
  return items.map((it, i) => {
    let s = low.includes(it.id.toLowerCase()) ? 20 : 0;
    if (it.verify?.pr && prs.has(+it.verify.pr)) s += 10;
    for (const w of T[i]) if (tt.has(w)) s += Math.log2(items.length / df.get(w));
    return { it, s };
  }).filter(x => x.s >= 9).sort((a, b) => b.s - a.s).slice(0, max).map(x => x.it);
}
export function todoLine(text, { items, judge }) {
  if (!isOwnerAsk(text)) return null;
  const all = judge(relatedTodos(text, items, 6)), rs = all.filter(r => r.state !== 'done').slice(0, 3), icon = { open: '⏳', blocked: '⏸', unknown: '❓' };
  if (rs.length) return `已查待办（机器，发出前）：${rs.map(r => `${icon[r.state] || ''}${r.id}（${r.title.slice(0, 30)}${r.title.length > 30 ? '…' : ''}｜${r.basis}）`).join('；')}——是不是同一件事，登记过的别再单独问`;
  return `已查待办（机器，发出前）：docs/owner_todos/ 里没有相关的未完成项${all.length ? `（相关的 ${all.slice(0, 3).map(r => r.id).join('、')} 已做完）` : ''}`;
}

// ④ 发出前核对地址（纯函数；heads = [{name, sha}] 远端分支，deploy(sha) → {ok, url, commit} | null，probe(url) → HTTP 状态码 | '错误码'）
const URL_RE = /https?:\/\/[^\s）)（(>\]，。、；"'`<]+/g;
export function urlCheck(text, { heads = [], deploy = () => null, probe = () => null, host = 'nanbanqiu-preview.pages.dev', demoNote = '' } = {}) {
  const notes = [], block = [], memo = new Map();
  const one = u => {
    const h = (() => { try { return new URL(u).hostname } catch { return '' } })();
    if (h === host) { if (!/演示/.test(text) && demoNote && !notes.includes(demoNote)) notes.push(demoNote); return '' }
    if (h.endsWith('.' + host)) {
      const sub = h.slice(0, -host.length - 1);
      if (/^[0-9a-f]{8}$/.test(sub)) return '（单次部署地址：固定那一次的代码，不跟分支更新）';
      const b = heads.find(x => x.alias === sub);
      if (!b) { block.push(`${u}：对不上任何远端分支（拼错 / 分支已删；地址用 node tools/preview_url.mjs <分支> 算）`); return '（⛔ 对不上任何远端分支）' }
      const d = deploy(b.sha), at = `分支 ${b.name} @ ${b.sha.slice(0, 7)}`;
      if (!d) return `（预览 = ${at}；读不到 Cloudflare Pages 检查，部署没核对）`;
      return d.ok && (!d.url || d.url === `https://${h}`) ? `（预览 = ${at}，部署成功）` : `（⚠ 预览 = ${at}，这个提交的 Cloudflare Pages 部署没成功 / 还在部署）`;
    }
    const st = probe(u);
    if (st === 404 || st === 410) { block.push(`${u}：打开是 HTTP ${st}`); return `（⛔ 打开是 ${st}）` }
    return typeof st === 'number' && st < 400 ? '' : `（发出前没能打开核对：${st ?? '没试'}）`;
  };
  const out = String(text).replace(URL_RE, (u, i, all) => { const tailp = u.match(/[.,!?:;]+$/)?.[0] || '', url = tailp ? u.slice(0, -tailp.length) : u; if (all[i + u.length] === '（') return u; if (!memo.has(url)) memo.set(url, one(url)); return url + memo.get(url) + tailp });
  return { text: out, notes, block };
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

// 真实数据源（网络 / git / gh），都容错：读不到就退回「没核对」，不替人下结论
export function remoteHeads(aliasOf) {
  try { return git(['ls-remote', '--heads', 'origin']).split('\n').filter(Boolean).map(l => { const [sha, ref] = l.split('\t'), name = ref.replace('refs/heads/', ''); return { name, sha, alias: aliasOf(name) } }) } catch { return [] }
}
export function pagesDeploy(sha) {
  try { const r = JSON.parse(gh(['api', `repos/${REPO}/commits/${sha}/check-runs?per_page=100`, '--jq', '[.check_runs[]|select(.name=="Cloudflare Pages")][0]|{c:.conclusion,s:.output.summary}']));
    if (!r || r.c === undefined) return null;
    return { ok: r.c === 'success', url: (String(r.s || '').match(/Branch Preview URL:[\s\S]*?href='([^']+)'/) || [])[1] || '' } } catch { return null }
}
export function httpProbe(u) {
  const pi = u.match(/^https:\/\/github\.com\/([^/]+\/[^/]+)\/(?:pull|issues)\/(\d+)\/?(?:[#?].*)?$/i);   // 本仓库的 PR / Issue 用 gh 查（转私有后匿名打开也是 404，不能当「地址错」）
  if (pi && pi[1].toLowerCase() === REPO.toLowerCase()) { try { execFileSync('gh', ['api', `repos/${REPO}/issues/${pi[2]}`, '--jq', '.number'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 15000 }); return 200 } catch (e) { return /HTTP 404|Not Found/.test(String(e.stderr || '')) ? 404 : '读不到（gh）' } }
  try { return +execFileSync('curl', ['-s', '-o', '/dev/null', '-L', '-m', '8', '-w', '%{http_code}', u], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() || '打不开' } catch (e) { return `打不开（curl ${e.status ?? '?'}）` }
}
export async function realChecks(P) {   // P = preview_url.mjs 的 { HOST, aliasOf, DEMO_HOST_NOTE }；preview_url 自己调用时传进来（互相 import 会卡死）
  P ??= await import('../preview_url.mjs'); const T = await import('./owner_todo.mjs');
  let heads; const items = (() => { try { return T.loadRegistry().items } catch { return [] } })();
  return {
    todos: t => todoLine(t, { items, judge: c => { if (!c.length) return []; try { return T.evaluate(c, T.gather(c)) } catch { return c.map(i => ({ id: i.id, title: i.title, state: 'unknown', basis: '读不到核对数据' })) } } }),
    urls: t => urlCheck(t, { heads: t.includes('.' + P.HOST) ? (heads ??= remoteHeads(P.aliasOf)) : [], deploy: pagesDeploy, probe: httpProbe, host: P.HOST, demoNote: P.DEMO_HOST_NOTE }),
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {   // 只在直接运行时读 stdin（被测试 import 不读）
  let s = ''; for await (const c of process.stdin) s += c;
  let rc = { todos: () => null, urls: t => ({ text: t, notes: [], block: [] }) }; try { rc = await realChecks() } catch {}
  let blocked = [];
  const urls = t => { const r = rc.urls(t); blocked = r.block || []; return r };
  try { process.stdout.write(annotate(s, { lookup: ghLookup, live: liveEvidence, todos: rc.todos, urls })) } catch { process.stdout.write(s) }
  if (blocked.length) { console.error(`⛔ [nbq:block:say_url] 地址核对没过，别把它发给所有者：\n  ${blocked.join('\n  ')}\n  改对再发；确认没错（如刚建的分支还没推）才用 NBQ_URL_OK=1 重发`); if (process.argv.includes('--strict') && !process.env.NBQ_URL_OK) process.exit(3) }
}
