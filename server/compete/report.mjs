// 比赛数据每周报告（ADR 0041；方案 比赛_数据方案.md §4）：哪些值到期或没人看过、这周该看哪几页、该出下一季却没出的。
// 只提醒，不改任何值。写进一个固定 Issue（每周更新同一个），运行状态存在它末尾的隐藏注释里，不连库、不用密钥。
//   node server/compete/report.mjs --dry     只打印，不写 Issue（加 --no-web 连网页也不读）
//   node server/compete/report.mjs           更新 Issue（要 GH_TOKEN、GITHUB_REPOSITORY）
//   node server/compete/report.mjs --beat    失联检查：10 天没更新就退出 1
import { fileURLToPath } from 'node:url';
import { load, publishable } from './data.mjs';

export const TITLE = '比赛数据 · 待核对', MAX = 10, BEAT = 10;
const LIFE = { types: 180, terms: 180, competitions: 120, seasons: 120 }, NEAR = 30, GRACE = 14;
const DAY = 864e5, ms = d => Date.parse(d + 'T00:00:00Z');
export const diffDays = (a, b) => Math.round((ms(b) - ms(a)) / DAY);
export const melbToday = (now = Date.now()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Melbourne', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(now));
const WORD = { team: '要不要先有队', clock: '时间谁定', solo: '一个人能报吗', when: '什么时候打', cost: '费用', fit: '适合谁', how: '怎么打', prep: '要准备', myths: '常见误解', running: '在不在办', format: '赛制', entry: '谁报名', who: '谁能参加', needs: '要先有', days: '星期', time: '时段', level: '水平', play_months: '赛季月份', entry_months: '报名月份', fee: '费用', starts: '开赛', ends: '结束', opens: '开放', closes: '截止', text: '解释' };
const show = v => Array.isArray(v) ? v.join('、') : v && typeof v === 'object' ? `$${v.min}${v.max ? '–' + v.max : ''}/${v.per}` : String(v);

// 一组 = 同一条记录、同一份出处，人打开一次页面就能核对完
export function groups(d, today) {
  const src = new Map(d.sources.map(s => [s.id, s])), out = [];
  for (const layer of Object.keys(LIFE)) for (const x of d[layer]) {
    // 时间窗开放前 45 天到截止当天按 30 天算：和页面（0660 cpWinLife）同一个判据，长时间窗开放后不能又按 120 天算
    const hot = w => { const o = (w.facts?.opens || w.facts?.closes)?.value, c = (w.facts?.closes || w.facts?.opens)?.value; return !!o && diffDays(today, o) <= 45 && today <= c };
    const boxes = [['', x.facts], ...(x.windows || []).map(w => [(w.audience === 'club' ? '俱乐部交队' : '报名') + (w.note ? `（${w.note}）` : ''), w.facts, hot(w)])], by = new Map();
    for (const [pre, box, near] of boxes) for (const [k, f] of Object.entries(box || {})) {
      const e = x.evidence[f.ev]; if (!e || e.origin === 'common') continue;
      const g = by.get(f.ev) || { id: `${layer}/${x.id}`, name: layer === 'seasons' ? `${d.competitions.find(c => c.id === x.competition)?.name || ''} · ${x.name}` : x.name, src: src.get(e.source), link: x.link, where: e.where, on: e.checked_on, vals: [], need: 0, shown: 0, life: LIFE[layer], date: null };
      const pub = publishable(k, f, e, g.src), date = ['opens', 'closes', 'starts', 'ends'].includes(k) ? f.value : null;
      g.vals.push(`${pre}${WORD[k]} ${show(f.value)}${f.issue ? `（${f.issue}）` : ''}`);
      if (pub) g.shown++; else g.need++;
      if (date && date >= today && (!g.date || date < g.date)) g.date = date;
      if (near) g.hot = true;
      by.set(f.ev, g);
    }
    for (const g of by.values()) {
      if (g.hot || (x.windows?.length && g.date && diffDays(today, g.date) <= 45)) g.life = NEAR;
      g.left = g.life - diffDays(g.on, today);   // 还剩几天要复核；负的 = 已过
      g.state = g.need ? 'need' : g.left < -GRACE ? 'gone' : g.left <= 30 ? 'due' : 'ok';
      out.push(g);
    }
  }
  return out;
}
// 离最近的日子越近越靠前；没有日子的，先看正在显示、快到期的
const rank = g => g.date ? diffDays(g.today, g.date) : g.state === 'gone' ? 400 : g.state === 'due' ? 500 + g.left : 1000;
// 人工日程：今天起 7 天内该打开的页面（跨年也算）
export function looks(d, today) {
  const y = +today.slice(0, 4), out = [];
  for (const s of d.sources) for (const l of s.look || []) for (const yy of [y, y + 1]) { const n = diffDays(today, `${yy}-${l.on}`); if (n >= 0 && n < 7) out.push({ n, on: `${yy}-${l.on}`, src: s, why: l.why }) }
  return out.sort((a, b) => a.n - b.n);
}
// 该出下一季却没出：往年的开季月过去 60 天，手上还没有这一季
export function missing(d, today) {
  const out = [];
  for (const c of d.competitions) {
    const m = c.facts.play_months?.value; if (c.facts.running?.value !== 'on' || !m || m.length === 12) continue;
    for (const s of m.filter(x => !m.includes(x === 1 ? 12 : x - 1))) for (const y of [+today.slice(0, 4) - 1, +today.slice(0, 4)]) {
      const start = `${y}-${String(s).padStart(2, '0')}-01`, late = diffDays(start, today);
      if (late < 60 || late > 150) continue;
      if (!d.seasons.some(x => x.competition === c.id && x.facts.starts && Math.abs(diffDays(start, x.facts.starts.value)) <= 60)) out.push({ c, start });
    }
  }
  return out;
}

export const blank = () => ({ v: 1, last: null, ok: null, fail: {}, sig: {}, weeks: 0 });
// Issue 正文谁都可能改过：只认格式对的，认不出就当第一次跑
export function readState(body) {
  const m = /<!-- compete-state:(\{.*?\}) -->/.exec(String(body || '')); if (!m) return blank();
  try {
    const s = JSON.parse(m[1]), date = x => /^\d{4}-\d{2}-\d{2}$/.test(x || '') ? x : null, map = (o, ok) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([k, v]) => /^https:\/\/[^\s<>]{1,200}$/.test(k) && ok(v)));
    return { v: 1, last: date(s.last), ok: date(s.ok), fail: map(s.fail, n => Number.isInteger(n) && n > 0 && n < 999), sig: map(s.sig, x => /^[0-9a-f]{16}$/.test(x)), weeks: Number.isInteger(s.weeks) && s.weeks >= 0 && s.weeks < 9999 ? s.weeks : 0 };
  } catch { return blank() }
}

// scan = 读网页的结果（scan.mjs）；没有就只出到期和人工日程
export function report(d, today, prev = blank(), scan = null) {
  const gs = groups(d, today).map(g => ({ ...g, today })), todo = gs.filter(g => g.state !== 'ok').sort((a, b) => rank(a) - rank(b) || a.id.localeCompare(b.id)), look = looks(d, today), miss = missing(d, today);
  const count = k => gs.filter(g => g.state === k).length, oldest = Math.max(0, ...todo.map(g => diffDays(g.on, today)));
  const line = g => `- [ ] [${g.name}](${g.link || g.src.pages?.[0]?.url || 'https://' + g.src.hosts[0]}) · 看「${g.where}」${g.date ? ` · **${g.date}**` : ''}\n  - 我们写的：${g.vals.join('；')}\n  - ${g.state === 'need' ? '还没有人打开看过，相关的值没有显示' : g.state === 'gone' ? `${g.on} 之后没再看，已经不显示` : `${g.on} 看过，${g.left >= 0 ? g.left + ' 天后到期' : '已到期，14 天内仍显示'}`}`;
  const state = { ...prev, last: today, ok: today, weeks: prev.weeks + 1, ...(scan ? scan.state : {}) };
  const text = [
    `可发布 ${gs.reduce((n, g) => n + (g.state === 'gone' ? 0 : g.shown), 0)} 个值 · 没人看过 ${count('need')} 组 · 30 天内到期 ${count('due')} 组 · 过期不显示 ${count('gone')} 组 · 最老的一组放了 ${oldest} 天 · 更新于 ${today}`,
    '', '打开官方页看一眼，在对话里说「对 / 改成什么 / 找不到」，改数据走 PR。这里由程序每周更新，手写的字会被盖掉。',
    ...(scan?.alerts.length ? ['', '## 程序看到的', ...scan.alerts.map(a => '- ' + a)] : []), ...(scan?.note ? ['', scan.note] : []),
    '', '## 这周该看的页面', ...(look.length ? look.map(l => `- ${l.on} · ${l.why}：${(l.src.pages || []).map(p => p.url).join(' ')}`) : ['- 没有']),
    ...(miss.length ? ['', '## 该出下一季，手上还没有', ...miss.map(x => `- [${x.c.name}](${x.c.link}) · 往年 ${+x.start.slice(5, 7)} 月开季，看看是没公布还是停办了`)] : []),
    '', '## 待核对（按急的排）', ...todo.slice(0, MAX).map(line), ...(todo.length > MAX ? [`- 另有 ${todo.length - MAX} 组，处理完上面的会补上来`] : []), ...(todo.length ? [] : ['- 没有']),
    '', `<!-- compete-state:${JSON.stringify(state)} -->`].join('\n');
  return { text, state, todo, look, miss };
}
// 失联：10 天没成功更新过。还没有 Issue = 没上过岗，不算
export const beat = (state, today) => state.last && diffDays(state.last, today) > BEAT ? `比赛数据检查 ${diffDays(state.last, today)} 天没更新了（上次 ${state.last}）` : '';

export function github({ repo = process.env.GITHUB_REPOSITORY, token = process.env.GH_TOKEN, fetchImpl = fetch } = {}) {
  const call = async (m, p, body) => { const r = await fetchImpl('https://api.github.com/repos/' + repo + p, { method: m, headers: { authorization: 'Bearer ' + token, accept: 'application/vnd.github+json' }, ...(body ? { body: JSON.stringify(body) } : {}) }); if (!r.ok) throw new Error(`GitHub ${m} ${p.split('?')[0]} ${r.status}`); return r.json() };
  return {
    // 只认机器人自己开的那个，别人开同名的不算
    async find() { for (let page = 1; page <= 10; page++) { const xs = await call('GET', `/issues?state=open&creator=github-actions%5Bbot%5D&per_page=100&page=${page}`), x = xs.find(i => i.title === TITLE && !i.pull_request); if (x) return x; if (xs.length < 100) return null } return null },
    save: (x, body) => x ? call('PATCH', `/issues/${x.number}`, { body }) : call('POST', '/issues', { title: TITLE, body }),
  };
}

// 不在顶层 await：scan.mjs 引用本文件，顶层等它会互相等死
async function main() {
  const today = melbToday(), dry = process.argv.includes('--dry');
  try {
    const gh = dry ? null : github(), issue = gh ? await gh.find() : null, prev = readState(issue?.body);
    if (process.argv.includes('--beat')) { const b = beat(prev, today); console.log(b || (issue ? '比赛数据检查：按时在跑' : '比赛数据检查：还没跑过')); process.exit(b ? 1 : 0) }
    // 读网页在这里才引入：失联检查和 --no-web 不碰网络。NBQ_COMPETE_DIFF=1 才把「页面变了」写成提醒，之前是空跑
    const d = load(), { scan, readBase } = await import('./scan.mjs'), s = process.argv.includes('--no-web') ? null : await scan(d, readBase(), prev, today, { on: process.env.NBQ_COMPETE_DIFF === '1' });
    const r = report(d, today, prev, s);
    console.log(r.text);
    if (gh) await gh.save(issue, r.text);
    if (s?.broken) { console.log('❌ 过半页面没读到，或检查程序异常'); process.exit(1) }
  } catch (e) { console.log('❌ 比赛数据检查出错：' + e.message); process.exit(1) }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) main();
