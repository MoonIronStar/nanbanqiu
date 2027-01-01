// 独立来源比对（docs/design/ClubSocial_收尾方案.md §3）：读俱乐部自己的官网 / 政府页，和核对清单里的时间逐场比对，出报告。
// 不连库、不写任何数据。抓取沿用 createFetcher（守 robots、禁抓名单）。
//   node server/social/verify.mjs      NBQ_SOCIAL_REPORT=报告写到这个文件 · 退出码 1 = 一页都没读到
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { facts, notices, HALT, SEASON, MEMBERS } from './extract.mjs';
import { createFetcher, denied } from './fetch.mjs';
import { parseCsv } from '../seed/social_seed.mjs';

// 汇总站、订场平台、社交页：不是俱乐部自己的独立来源
export const NOT_OWN = /(^|\.)(melbourneplaygrounds\.com\.au|playsport\.com|helloclub\.com|facebook\.com|instagram\.com|meetup\.com|tennisvenues\.com\.au)$/i;
export const usable = u => { try { return !denied(u) && !NOT_OWN.test(new URL(u).hostname) } catch { return false } };

const ZH = '一二三四五六日', EN = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const EN_DAY = '\\b(mon|tue|tues|wed|wednes|thu|thur|thurs|fri|sat|satur|sun)(?:day)?s?\\b';
// 「每周一四 12:30–?；每周六 10:00–13:00」→ [{days:[1,4],start:'12:30'}, …]
export const parseWhen = s => String(s).split('；').map(p => {
  const d = /周([一二三四五六日]+)/.exec(p), t = /(\d{1,2}):(\d{2})/.exec(p), e = /–(\d{1,2}):(\d{2})/.exec(p);
  return { days: d ? [...d[1]].map(c => ZH.indexOf(c) + 1) : [], start: t ? `${t[1].padStart(2, '0')}:${t[2]}` : null, ...(e ? { end: `${e[1].padStart(2, '0')}:${e[2]}` } : {}) };
}).filter(w => w.days.length);

export function lineDays(l) {
  const out = new Set(), n = x => EN.indexOf(x.slice(0, 3).toLowerCase()) + 1;
  for (const m of l.matchAll(new RegExp(`${EN_DAY}\\s*(?:-|–|to)\\s*${EN_DAY}`, 'gi'))) for (let i = n(m[1]); i && i <= n(m[2]); i++) out.add(i);
  for (const m of l.matchAll(new RegExp(EN_DAY, 'gi'))) out.add(n(m[1]));
  return out;
}
// 行里的时间段 [{start, end}]；没写结束 = null。「7-9pm」「11am-1」缺的上下午按常理补
export function lineTimes(l) {
  const T = '(\\d{1,2})(?:[:.](\\d{2}))?\\s*(am|pm|a\\.m\\.|p\\.m\\.)?', out = [], hm = (h, m) => `${String(h).padStart(2, '0')}:${m || '00'}`;
  for (const m of l.replace(/\bnoon\b/gi, '12pm').matchAll(new RegExp(`(?<![\\d$.:])${T}(?:\\s*(?:-|–|—|to|until)\\s*${T})?`, 'gi'))) {
    let h = +m[1]; const ap = m[3] || m[6];
    if (!m[2] && !ap) continue;   // 光一个数字不是时间
    if (h > 23) continue;
    if (ap) { const pm = /^p/i.test(ap) && !(!m[3] && m[4] && h % 12 > +m[4] % 12); h = h % 12 + (pm ? 12 : 0) }
    const start = hm(h, m[2]), e = m[4] === undefined || +m[4] > 23 ? [] : m[6] ? [+m[4] % 12 + (/^p/i.test(m[6]) ? 12 : 0)] : ap ? [+m[4] % 12, +m[4] % 12 + 12] : [+m[4]];
    out.push({ start, end: e.map(x => hm(x, m[5])).find(x => x > start) || null });
  }
  return out;
}
export const lineStarts = l => new Set(lineTimes(l).map(t => t.start));

// 比对规则的版本：改严一次加 1，库里旧版本的证据随之作废、来源重读（库里的 social_read_rule() 要一起改）
export const RULE = 2;
const RANK = ['none', 'day', 'differs', 'conflict', 'match'];
const prices = l => [...l.matchAll(/\$\s?(\d{1,3}(?:\.\d{1,2})?)/g)].map(m => +m[1]);
// 价格和草稿对不上时返回那一行。一行能作证 = 有草稿的外人价、没有草稿以外的价格、不是只在说会员价
function priceOff(hits, lines, { fee_visitor: v = null, fee_member: m = null }) {
  const need = v ?? m, has = l => prices(l).length > 0;
  if (need === null) return null;
  const scope = hits.some(has) ? hits.filter(has) : lines.filter(has);
  const ok = l => { const p = prices(l); return (p.includes(+need) || (+need === 0 && /\bfree\b/i.test(l))) && p.every(x => x === v || x === m)
    && (v === null || !/\bmembers?\b/i.test(l) || /\b(non-?\s?members?|visitors?|guests?|casuals?|public)\b/i.test(l)) };
  return scope.length && !scope.some(ok) ? scope[0] : null;
}
// 星期和开始时间对上之后，页面上有没有和草稿矛盾的话
function conflict(day, end, hits, lines, draft) {
  const other = l => { const d = lineDays(l); return d.size > 0 && !d.has(day) };   // 说的是别的日子
  const halt = lines.find(l => HALT.test(l) && (SEASON.test(l) || !other(l)));
  if (halt) return { why: '停办', text: halt };
  const mem = draft.visitors && draft.visitors !== 'no' && lines.find(l => MEMBERS.test(l) && !other(l));
  if (mem) return { why: '仅限会员', text: mem };
  const ends = hits.filter(h => h.end);
  if (end && ends.length && !ends.some(h => h.end === end)) return { why: '结束时间不同', text: ends[0].text };
  const fee = priceOff(hits.map(h => h.text), lines, draft);
  return fee ? { why: '价格不同', text: fee } : null;
}
// 一场的结论：每个星期几都要在某一处写着同样的开始时间、且没有和草稿矛盾的话，才算吻合。draft = {visitors, fee_visitor, fee_member}
export function compare(when, lines, draft = {}) {
  const units = lines.flatMap((l, i) => {
    const d = lineDays(l), t = lineTimes(l), nx = lines[i + 1];
    if (d.size && t.length) return [{ d, t, text: l }];
    if (d.size && nx && !lineDays(nx).size) return [{ d, t: lineTimes(nx), text: `${l} / ${nx}` }];
    return d.size ? [{ d, t, text: l }] : [];
  });
  const each = parseWhen(when).flatMap(w => w.days.map(day => {
    const here = units.filter(u => u.d.has(day)), hits = w.start ? here.flatMap(u => u.t.filter(t => t.start === w.start).map(t => ({ end: t.end, text: u.text }))) : [];
    if (hits.length) { const c = conflict(day, w.end, hits, lines, draft); return c ? { level: 'conflict', ...c } : { level: 'match', text: (hits.find(h => h.end === w.end) || hits[0]).text } }
    const other = w.start && here.find(u => u.t.length);
    return other ? { level: 'differs', text: other.text } : here.length ? { level: 'day', text: here[0].text } : { level: 'none', text: '' };
  }));
  if (!each.length) return { level: 'none', text: '' };
  if (each.every(e => e.level === 'match')) return { level: 'match', text: [...new Set(each.map(e => e.text))].join(' ／ ') };
  return each.filter(e => e.level !== 'match').sort((a, b) => RANK.indexOf(b.level) - RANK.indexOf(a.level))[0];
}
// 核对清单的「drop_in/yes」「会员 5 / 非会员 10」→ compare 要的草稿值
export const draftOf = x => { const p = /会员\s*(\S+)\s*\/\s*非会员\s*(\S+)/.exec(x.现有价格 || ''), n = s => s && Number.isFinite(+s) ? +s : null;
  return { visitors: (x.现有参加方式 || '').split('/')[1], fee_member: n(p?.[1]), fee_visitor: n(p?.[2]) } };

// 同站里最可能写着场次的链接，最多 3 个
export function links(html, base) {
  const got = new Map(), host = new URL(base).host;
  for (const [, href, text] of String(html).matchAll(/<a\b[^>]*?href\s*=\s*["']([^"'#]+)[^>]*>([\s\S]{0,200}?)<\/a>/gi)) {
    let u; try { u = new URL(href, base) } catch { continue }
    if (u.host !== host || !/^https?:$/.test(u.protocol) || /\.(pdf|jpe?g|png|docx?)$/i.test(u.pathname) || u.href === base) continue;
    const s = `${u.pathname} ${text.replace(/<[^>]*>/g, ' ')}`, score = /social/i.test(s) ? 2 : /play|session|calendar|timetable|visit|program|member/i.test(s) ? 1 : 0;
    if (score && !got.has(u.href)) got.set(u.href, score);
  }
  return [...got].sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]);
}

export async function verify(sources, sessions, { page = createFetcher(), wait = () => new Promise(r => setTimeout(r, 3000)) } = {}) {
  const clubs = new Map(), pages = { ok: 0, failed: [] };
  for (const s of sources) {
    const c = clubs.get(s.club) || clubs.set(s.club, { lines: [] }).get(s.club);
    const queue = [s.url];
    for (let i = 0; i < queue.length; i++) {
      if (!usable(queue[i])) continue;
      if (i || pages.ok + pages.failed.length) await wait();
      const r = await page(queue[i]);
      if (r.status !== 'ok') { if (!i) pages.failed.push(`${s.club}（${r.status}）`); continue }
      pages.ok++;
      for (const l of new Set([...facts(r.html), ...notices(r.html)])) c.lines.push({ l, url: queue[i] });
      if (!i) queue.push(...links(r.html, s.url));
    }
  }
  const rows = sessions.filter(x => clubs.has(x.俱乐部)).map(x => {
    const ls = clubs.get(x.俱乐部).lines, r = ls.length ? compare(x.现有时间, ls.map(y => y.l), draftOf(x)) : { level: 'unread', text: '' };
    return { no: x.编号, club: x.俱乐部, when: x.现有时间, level: r.level, text: r.text, url: ls.find(y => r.text.startsWith(y.l))?.url || '' };
  });
  return { rows, pages, clubs: clubs.size };
}

const LABEL = { match: '吻合', conflict: '有矛盾，转人工', differs: '时间不同', day: '只对上星期', none: '页面没提', unread: '没读到内容' };
// 网页里来的字一律放进行内代码：不会变成 @、链接或标题
const code = s => s ? '`' + String(s).replace(/[`|\r\n]+/g, ' ').slice(0, 160) + '`' : '';
export function report({ rows, pages, clubs }, total) {
  const n = k => rows.filter(r => r.level === k).length;
  return ['## Club Social 独立来源比对（只读，不改任何数据）',
    `- 俱乐部 ${clubs} 家，读到页面 ${pages.ok} 个；清单里有独立来源的场次 ${rows.length} / ${total}`,
    `- ${Object.entries(LABEL).map(([k, v]) => `${v} ${n(k)}`).join(' · ')}`,
    pages.failed.length ? `- 首页没读到：${pages.failed.join('、')}` : '',
    '', '| 编号 | 俱乐部 | 清单时间 | 结论 | 页面原文 | 页面 |', '|---|---|---|---|---|---|',
    ...[...rows].sort((a, b) => RANK.indexOf(b.level) - RANK.indexOf(a.level)).map(r => `| ${r.no} | ${r.club} | ${r.when} | ${LABEL[r.level]} | ${code(r.text)} | ${r.url} |`),
  ].filter(x => x !== null).join('\n').replace(/\n{3,}/g, '\n\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const read = f => parseCsv(fs.readFileSync(new URL(f, import.meta.url), 'utf8'));
  const sessions = read('../../docs/design/ClubSocial_核对清单.csv'), res = await verify(JSON.parse(fs.readFileSync(new URL('./independent.json', import.meta.url), 'utf8')), sessions);
  const text = report(res, sessions.length);
  console.log(text);
  if (process.env.NBQ_SOCIAL_REPORT) fs.writeFileSync(process.env.NBQ_SOCIAL_REPORT, text.slice(0, 60000) + '\n');
  process.exit(res.pages.ok ? 0 : 1);
}
