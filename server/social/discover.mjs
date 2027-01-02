// 场次来源发现与深读（docs/design/ClubSocial_数据自动化方案.md §6）：读网页出报告，这一步不连库；候选由单独的作业 --submit 放进后台待审核（20270303），人通过也只是草稿。
// 比 verify.mjs 多做：读 sitemap 和两层子页面、读 PDF（要本机有 pdftotext）、结束时间也核对、来源先验身份。
// 同样守 robots 和禁抓名单；搜索结果只能当线索，事实只认本脚本从原页读到的字。
// 每周跑一次（metrics.yml social-verify 作业），报告贴到 #1988。
//   node server/social/discover.mjs [--json=结果.json]
//   环境变量：NBQ_SOCIAL_REPORT（报告写到这个文件）· NBQ_SOCIAL_HISTORY（以前报告里的标记行，用来算周波动）
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { facts, notices, publicLine, textLines } from './extract.mjs';
import { createFetcher } from './fetch.mjs';
import { compare, draftOf, lineDays, lineStarts, lineTimes, usable } from './verify.mjs';
import { PLATFORM } from './watch.mjs';
import { parseCsv } from '../seed/social_seed.mjs';

// 深读只读俱乐部自己的站：Tennis Australia / ClubSpark 平台页归 watch.mjs（一家一页、排队慢读）。
// 12-31 放开读 TA 以后名录里 149 家的起点是它，不排除的话每周会并行几路、一家最多 15 页地读同一个平台
export const own = u => usable(u) && !PLATFORM.test(new URL(u).hostname.replace(/\.$/, ''));
export const REFUSED = 3;   // 对方连续拒绝（401 / 403 / 451）3 次、或 429 一次：这家这次不再读

export const TYPES = /text\/(html|plain|xml)|application\/(xml|pdf|xhtml)/i;

const words = n => n.replace(/\b(lawn|tennis|club|centre|inc|the)\b/gi, ' ').replace(/[^a-z0-9 ]/gi, '').trim().toLowerCase().split(/\s+/).filter(Boolean);
// 页面确实是这家：写着俱乐部名、区名，以及「VIC + 邮编」或 Tennis Victoria。
// 只凭名字和区名不够：同名俱乐部在珀斯、伦敦、美国都有（实测按名字猜域名，3 个命中全是别处的俱乐部）
export function isClubPage(html, name, suburb) {
  const t = textLines(html).join(' ').toLowerCase().replace(/[’']/g, ''), core = words(name).join(' ');
  if (!core || !t.includes(core) || !t.includes('tennis') || !t.includes(String(suburb).toLowerCase())) return false;
  return /\bvic(toria)?\.?,?\s+3\d{3}\b|\btennis victoria\b/.test(t);
}
// 政府、大学、建站平台这类多家共用的主机：只在起点路径以内深读，否则会读到别人的活动
export const scope = start => {
  const u = new URL(start);
  if (/(\.gov\.au|\.edu)$|(^|\.)monash\.edu$/i.test(u.hostname)) return () => false;
  if (!/sites\.google\.com|wixsite\.com|wordpress\.com/i.test(u.hostname)) return () => true;
  const root = u.pathname.replace(/\/$/, '').split('/').slice(0, u.hostname.endsWith('google.com') ? 3 : 2).join('/');
  return url => new URL(url).host === u.host && new URL(url).pathname.startsWith(root);
};

const HOT = /social|cardio|round[\s_-]?robin/i, WARM = /play|session|calendar|timetable|visit|program|member|what.?s.?on|adult|news|fee|join/i;
const SKIP = /\.(jpe?g|png|gif|webp|svg|css|js|zip|docx?|xlsx?|mp4)$|\/(cart|login|wp-admin|feed|tag|author)(\/|$)/i;
export const score = (path, text = '') => { const s = `${path} ${text}`; return HOT.test(s) ? 3 : WARM.test(s) ? 2 : /\.pdf$/i.test(path) ? 0 : 1 };
// 页面里的同站链接；PDF 常挂在别的主机（wixstatic、wp 上传目录），所以 PDF 不限同站
export function hrefs(html, base) {
  const out = [], host = new URL(base).host.replace(/^www\./, '');
  for (const [, href, text] of String(html).matchAll(/<a\b[^>]*?href\s*=\s*["']([^"'#]+)[^>]*>([\s\S]{0,200}?)<\/a>/gi)) {
    let u; try { u = new URL(href, base) } catch { continue }
    const pdf = /\.pdf$/i.test(u.pathname), t = text.replace(/<[^>]*>/g, ' ');
    if (!/^https?:$/.test(u.protocol) || SKIP.test(u.pathname) || (!pdf && u.host.replace(/^www\./, '') !== host)) continue;
    const sc = score(u.pathname, t);
    if (!pdf || sc > 0) out.push({ url: u.href, score: sc });
  }
  return out;
}
export const locs = xml => [...String(xml).matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*(https?:[^<\]\s]+)/gi)].map(m => m[1].replace(/&amp;/g, '&'));
export function pdfText(buf, run = spawnSync) {
  const r = run('pdftotext', ['-layout', '-l', '6', '-', '-'], { input: buf, maxBuffer: 4e6, timeout: 20000 });
  return r.status === 0 ? String(r.stdout) : '';
}

// 一个起点读最多 limit 页：分数高的先读；sitemap 里只补带关键词的地址
export async function crawl(start, { page, wait, limit = 15, pdf = pdfText }) {
  const seen = new Set([start]), inside = scope(start), queue = [{ url: start, score: 9, depth: 0 }], out = { lines: [], pages: 0, pdfs: 0, status: '' };
  const add = (url, sc, depth) => { if (!seen.has(url) && own(url) && inside(url)) { seen.add(url); queue.push({ url, score: sc, depth }) } };
  for (let n = 0, no = 0; queue.length && n < limit && no < REFUSED; n++) {
    queue.sort((a, b) => b.score - a.score || a.depth - b.depth);
    const { url, depth } = queue.shift();
    if (n) await wait();
    const r = await page(url);
    if (!n) out.status = r.status;
    no = r.code === 429 ? REFUSED : [401, 403, 451].includes(r.code) ? no + 1 : 0;
    if (r.status !== 'ok') { if (!n) break; continue }
    const isPdf = /pdf/i.test(r.type || '');
    const body = isPdf ? pdf(r.buf) : r.html;
    out.pages++; if (isPdf) out.pdfs++;
    for (const l of new Set([...facts(body), ...notices(body)])) out.lines.push({ l, url });
    if (isPdf || depth >= 2) continue;
    for (const h of hrefs(r.html, r.url || url)) add(h.url, h.score, depth + 1);
    if (!n) {
      await wait();
      const m = await page(new URL('/sitemap.xml', url).href);
      if (m.status === 'ok') for (const u of locs(m.html)) if (score(new URL(u, url).pathname) > 1 && !/\.xml$/i.test(u)) add(u, score(new URL(u, url).pathname), 1);
    }
  }
  return out;
}

// 清单写了结束时间、页面那一行的时间段收尾对不上 → 不能算吻合（verify.mjs 只比开始时间）
export function endDiffers(when, text) {
  const ends = [...String(when).matchAll(/–(\d{1,2}):(\d{2})/g)].map(m => `${m[1].padStart(2, '0')}:${m[2]}`);
  const T = '\\d{1,2}(?:[:.]\\d{2})?\\s*(?:am|pm)?';
  const got = [...String(text).matchAll(new RegExp(`${T}\\s*(?:-|–|—|to|and|until)\\s*(${T})`, 'gi'))].flatMap(m => [...lineStarts(/[ap]m|[:.]/i.test(m[1]) ? m[1] : '')]);
  return ends.length > 0 && got.length > 0 && !got.some(e => ends.includes(e));
}

// 同一俱乐部所有起点的事实行合起来，逐场比对
export function judge(sessions, lines) {
  return sessions.map(x => {
    let r = lines.length ? compare(x.现有时间, lines.map(y => y.l), draftOf(x)) : { level: 'unread', text: '' };
    if (r.level === 'conflict' || (r.level === 'match' && endDiffers(x.现有时间, r.text))) r = { level: 'differs', text: r.text };
    return { no: x.编号, club: x.俱乐部, when: x.现有时间, level: r.level, text: r.text, url: lines.find(y => r.text.startsWith(y.l))?.url || '' };
  });
}

// 从页面行直接列场次候选（草稿清单里没有的场次靠它发现）。一行里要同时有：social、一个或两个星期、开始时间。
// 比赛、教学、青少年、单次活动（带日期）不算。候选带原文和网址，仍要过发布闸门
const NOT_SOCIAL = /\b(comp(etition)?s?|pennant|coaching|lessons?|junior|agm|draws?|championship|tournament)\b/i;
const MONTHLY = /\b(1st|2nd|3rd|4th|first|second|third|fourth|last)\s+(mon|tue|wed|thu|fri|sat|sun)/i;
const DATED = /\b\d{1,2}(st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b|\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}\b/i;
export function sessionsFrom(lines) {
  const got = new Map();
  for (const { l, url } of lines) {
    if (!/social/i.test(`${l} ${new URL(url).pathname}`) || NOT_SOCIAL.test(l) || DATED.test(l) || MONTHLY.test(l)) continue;
    const days = [...lineDays(l)], starts = [...lineStarts(l)];
    if (!days.length || days.length > 2 || starts.length !== 1) continue;
    const end = lineTimes(l)[0].end;
    for (const d of days) { const k = `${d} ${starts[0]}`; const c = got.get(k) || got.set(k, { day: d, start: starts[0], ends: new Set(), quote: l.replace(/\bcontact\b.*$/i, 'contact …'), urls: new Set() }).get(k); c.urls.add(url); if (end) c.ends.add(end) }
  }
  // 结束时间几处写得不一样就留空；why = 同一页上和这一场矛盾的话（停办等，compare 的口径）
  return [...got.values()].map(({ ends, ...c }) => { const end = ends.size === 1 ? [...ends][0] : null;
    const why = compare(`每周${'一二三四五六日'[c.day - 1]} ${c.start}`, [...new Set(lines.filter(x => c.urls.has(x.url)).map(x => x.l))]).why;
    return { ...c, urls: [...c.urls], ...(end ? { end } : {}), ...(why ? { why } : {}) } });
}

export async function run({ clubs, sessions, known, page, wait, log = () => {}, parallel = 6 }) {
  const by = new Map(clubs.filter(c => c.官网 && own(c.官网)).map(c => [c.俱乐部, []]));
  for (const s of sessions) (by.get(s.俱乐部) || by.set(s.俱乐部, []).get(s.俱乐部)).push(s);
  const out = [];
  async function one([name, list]) {
    const c = clubs.find(x => x.俱乐部 === name) || {};
    const starts = [...new Set([...known.filter(k => k.club === name).map(k => k.url), c.官网, c.social页].filter(u => u && own(u)))];
    const lines = []; let pages = 0, pdfs = 0; const status = [];
    for (const u of starts) { const g = await crawl(u, { page, wait }); lines.push(...g.lines); pages += g.pages; pdfs += g.pdfs; status.push(g.status) }
    out.push({ club: name, suburb: c.区 || list[0]?.区 || known.find(k => k.club === name)?.suburb || '', starts, status, pages, pdfs, facts: lines.length, rows: judge(list, lines), found: sessionsFrom(lines) });
    log(`${name}：起点 ${starts.length}，页 ${pages}，pdf ${pdfs}，事实行 ${lines.length}`);
  }
  const todo = [...by];
  for (let i = 0; i < todo.length; i += parallel) await Promise.all(todo.slice(i, i + parallel).map(one));
  return out;
}
export function summary(out) {
  const rows = out.flatMap(c => c.rows), n = k => rows.filter(r => r.level === k).length;
  return { clubs: out.length, withStart: out.filter(c => c.starts.length).length, readable: out.filter(c => c.pages).length,
    withFacts: out.filter(c => c.facts).length, pages: out.reduce((a, c) => a + c.pages, 0),
    pdfs: out.reduce((a, c) => a + c.pdfs, 0), found: out.reduce((a, c) => a + c.found.length, 0), foundClubs: out.filter(c => c.found.length).length,
    newClubs: out.filter(c => c.found.length && !c.rows.length).length, sessions: rows.length, match: n('match'), differs: n('differs'), day: n('day'), none: n('none'), unread: n('unread') };
}

// 候选 → 提交给待审队列的样子。原文只带 publicLine 过滤后的短行：它要经过公开的运行日志，后台对着网址看原页
export const candidates = out => out.flatMap(c => c.found.map(f => ({ club: c.club, suburb: c.suburb, day: f.day, start: f.start, end: f.end || null, url: f.urls[0], quote: publicLine(f.quote), ...(f.why ? { why: f.why } : {}) })));
export const submit = async (db, items, run) => (await db.query('select svc_social_discover_candidates($1::jsonb) as r', [JSON.stringify({ items: items.slice(0, 200), run })])).rows[0].r;

// 过关指标（方案 §6 第 1 期）：连续 2 周「读到页数」波动 < 20%。每份报告末尾带一行标记，下一次读回来比
export const MAX_SWING = 0.2, NEED_WEEKS = 2;
export const marker = (date, pages) => `<!-- nbq-discover date=${date} pages=${pages} -->`;
export const history = text => [...String(text).matchAll(/<!-- nbq-discover date=(\d{4}-\d\d-\d\d) pages=(\d+) -->/g)].map(m => ({ date: m[1], pages: +m[2] }));
// 从本次往回一周一周地比：同一周内重跑的只认最后一次（隔不到 5 天的跳过），断档超过 10 天就不算连续
export function trend(past, date, pages) {
  const day = d => Date.parse(d) / 864e5, weeks = [{ date, pages }];
  for (const h of [...past].reverse().sort((a, b) => day(b.date) - day(a.date))) if (day(weeks.at(-1).date) - day(h.date) >= 5) weeks.push(h);
  const swing = i => weeks[i + 1]?.pages ? (weeks[i].pages - weeks[i + 1].pages) / weeks[i + 1].pages : null;
  let streak = 0;
  while (swing(streak) !== null && Math.abs(swing(streak)) < MAX_SWING && day(weeks[streak].date) - day(weeks[streak + 1].date) <= 10) streak++;
  return { prev: weeks[1] || null, swing: swing(0), streak, pass: streak >= NEED_WEEKS };
}
// 贴到公开的 Issue 上：只列俱乐部、星期、时间、网址，不带页面原文（原文里可能有人名、电话）
export function report(out, date, t) {
  const s = summary(out), pct = x => `${x > 0 ? '+' : ''}${(x * 100).toFixed(1)}%`, link = u => String(u).replace(/[|<>\s]/g, encodeURIComponent);
  const found = out.flatMap(c => c.found.map(f => `| ${c.club} | 周${'一二三四五六日'[f.day - 1]} | ${f.start} | ${link(f.urls[0])} |`));
  return ['## Club Social 来源深读（只读，不写库、不改任何数据）',
    `- **读到页数 ${s.pages}**（PDF ${s.pdfs}）· ${t.swing === null ? '没有上次数据' : `上次 ${t.prev.pages}（${t.prev.date}），波动 ${pct(t.swing)}`}`,
    `- 过关指标（连续 ${NEED_WEEKS} 周波动 < ${MAX_SWING * 100}%）：已连续 ${t.streak} 周，${t.pass ? '✅ 达标' : '未达标'}`,
    `- 俱乐部 ${s.clubs} 家：有起点 ${s.withStart}、读到 ${s.readable}、有事实行 ${s.withFacts}`,
    `- 场次候选 ${s.found} 场 / ${s.foundClubs} 家（其中清单里没有场次的 ${s.newClubs} 家）`,
    `- 比对清单 ${s.sessions} 场：吻合 ${s.match} · 时间不同 ${s.differs} · 只对上星期 ${s.day} · 页面没提 ${s.none} · 读不到 ${s.unread}`,
    '', '<details><summary>场次候选（按原页核对后才能用）</summary>', '', '| 俱乐部 | 星期 | 开始 | 页面 |', '|---|---|---|---|', ...found, '', '</details>', '',
    marker(date, s.pages)].join('\n');
}

if (process.argv[2] === '--submit' && process.argv[1] === fileURLToPath(import.meta.url)) {
  // 单独一个作业跑（social-candidates）：读外部网页、解析 PDF 的那个作业拿不到连接串
  const { default: pg } = await import('pg'), db = new pg.Client({ connectionString: process.env.NBQ_DB_URL }), items = JSON.parse(process.env.NBQ_SOCIAL_CANDIDATES || '[]');
  let text = '## Club Social 场次候选进待审核\n';
  try {
    await db.connect();
    if ((await db.query("select to_regprocedure('svc_social_discover_candidates(jsonb)') is null as x")).rows[0].x) text += '- 这个库还没执行迁移 20270303，跳过';
    else { const r = await submit(db, items, new Date().toISOString().slice(0, 19) + 'Z'); text += r.off ? '- ⏸ 开关 off_social_watch 开着，没提' : `- 候选 ${items.length} 场：新进待审 ${r.proposed}、库里已有或提过 ${r.known}、认不出球场或来源不收 ${r.bad}（通过后也只是草稿）` }
  } catch (e) { text += `- ❌ 出错：${e.message}`; process.exitCode = 1 } finally { await db.end().catch(() => {}) }
  console.log(text);
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const read = f => parseCsv(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));
  const known = JSON.parse(fs.readFileSync(new URL('./independent.json', import.meta.url), 'utf8'));
  const out = await run({ clubs: read('../seed/social/俱乐部总表.csv'), sessions: read('../../docs/design/ClubSocial_核对清单.csv'), known,
    page: createFetcher({ types: TYPES, max: 5_000_000, timeout: 10000 }),
    wait: () => new Promise(r => setTimeout(r, 1500)), log: console.error });
  const json = process.argv.find(a => a.startsWith('--json='))?.slice(7);
  if (json) fs.writeFileSync(json, JSON.stringify(out, null, 1));
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `candidates=${JSON.stringify(candidates(out))}\n`);
  const date = new Date().toISOString().slice(0, 10), h = process.env.NBQ_SOCIAL_HISTORY, s = summary(out);
  const text = report(out, date, trend(h && fs.existsSync(h) ? history(fs.readFileSync(h, 'utf8')) : [], date, s.pages));
  console.log(text);
  // 一页都没读到 = 网络或脚本坏了：不写报告（不留标记，下周不拿 0 当基数），按失败退出
  if (!s.pages) process.exit(1);
  if (process.env.NBQ_SOCIAL_REPORT) fs.writeFileSync(process.env.NBQ_SOCIAL_REPORT, text.slice(0, 60000) + '\n');
}
