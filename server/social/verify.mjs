// 独立来源比对（docs/design/ClubSocial_收尾方案.md §3）：读俱乐部自己的官网 / 政府页，和核对清单里的时间逐场比对，出报告。
// 不连库、不写任何数据。抓取沿用 createFetcher（守 robots、禁抓名单）。
//   node server/social/verify.mjs      NBQ_SOCIAL_REPORT=报告写到这个文件 · 退出码 1 = 一页都没读到
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { facts } from './extract.mjs';
import { createFetcher, denied } from './fetch.mjs';
import { parseCsv } from '../seed/social_seed.mjs';

// 汇总站、订场平台、社交页：不是俱乐部自己的独立来源
export const NOT_OWN = /(^|\.)(melbourneplaygrounds\.com\.au|playsport\.com|helloclub\.com|facebook\.com|instagram\.com|meetup\.com|tennisvenues\.com\.au)$/i;
export const usable = u => { try { return !denied(u) && !NOT_OWN.test(new URL(u).hostname) } catch { return false } };

const ZH = '一二三四五六日', EN = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const EN_DAY = '\\b(mon|tue|tues|wed|wednes|thu|thur|thurs|fri|sat|satur|sun)(?:day)?s?\\b';
// 「每周一四 12:30–?；每周六 10:00–13:00」→ [{days:[1,4],start:'12:30'}, …]
export const parseWhen = s => String(s).split('；').map(p => {
  const d = /周([一二三四五六日]+)/.exec(p), t = /(\d{1,2}):(\d{2})/.exec(p);
  return { days: d ? [...d[1]].map(c => ZH.indexOf(c) + 1) : [], start: t ? `${t[1].padStart(2, '0')}:${t[2]}` : null };
}).filter(w => w.days.length);

export function lineDays(l) {
  const out = new Set(), n = x => EN.indexOf(x.slice(0, 3).toLowerCase()) + 1;
  for (const m of l.matchAll(new RegExp(`${EN_DAY}\\s*(?:-|–|to)\\s*${EN_DAY}`, 'gi'))) for (let i = n(m[1]); i && i <= n(m[2]); i++) out.add(i);
  for (const m of l.matchAll(new RegExp(EN_DAY, 'gi'))) out.add(n(m[1]));
  return out;
}
// 行里的开始时间（区间只取起点，结束时间不算）
export function lineStarts(l) {
  const T = '(\\d{1,2})(?:[:.](\\d{2}))?\\s*(am|pm|a\\.m\\.|p\\.m\\.)?', out = new Set();
  for (const m of l.replace(/\bnoon\b/gi, '12pm').matchAll(new RegExp(`(?<![\\d$.:])${T}(?:\\s*(?:-|–|—|to|until)\\s*${T})?`, 'gi'))) {
    let h = +m[1]; const min = m[2] || '00', ap = m[3] || m[6];
    if (!m[2] && !ap) continue;   // 光一个数字不是时间
    if (h > 23) continue;
    if (ap) { const pm = /^p/i.test(ap) && !(!m[3] && m[4] && h % 12 > +m[4] % 12); h = h % 12 + (pm ? 12 : 0) }
    out.add(`${String(h).padStart(2, '0')}:${min}`);
  }
  return out;
}

const RANK = ['none', 'day', 'differs', 'match'];
// 一场的结论：每个星期几都要在某一处写着同样的开始时间才算吻合
export function compare(when, lines) {
  const units = lines.flatMap((l, i) => {
    const d = lineDays(l), t = lineStarts(l), nx = lines[i + 1];
    if (d.size && t.size) return [{ d, t, text: l }];
    if (d.size && nx && !lineDays(nx).size) return [{ d, t: lineStarts(nx), text: `${l} / ${nx}` }];
    return d.size ? [{ d, t, text: l }] : [];
  });
  const each = parseWhen(when).flatMap(w => w.days.map(day => {
    const here = units.filter(u => u.d.has(day)), hit = w.start && here.find(u => u.t.has(w.start));
    if (hit) return { level: 'match', text: hit.text };
    const other = w.start && here.find(u => u.t.size);
    return other ? { level: 'differs', text: other.text } : here.length ? { level: 'day', text: here[0].text } : { level: 'none', text: '' };
  }));
  if (!each.length) return { level: 'none', text: '' };
  if (each.every(e => e.level === 'match')) return each[0];
  const best = each.filter(e => e.level !== 'match').sort((a, b) => RANK.indexOf(b.level) - RANK.indexOf(a.level))[0];
  return best || each[0];
}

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
      for (const l of facts(r.html)) c.lines.push({ l, url: queue[i] });
      if (!i) queue.push(...links(r.html, s.url));
    }
  }
  const rows = sessions.filter(x => clubs.has(x.俱乐部)).map(x => {
    const ls = clubs.get(x.俱乐部).lines, r = ls.length ? compare(x.现有时间, ls.map(y => y.l)) : { level: 'unread', text: '' };
    return { no: x.编号, club: x.俱乐部, when: x.现有时间, level: r.level, text: r.text, url: ls.find(y => r.text.startsWith(y.l))?.url || '' };
  });
  return { rows, pages, clubs: clubs.size };
}

const LABEL = { match: '吻合', differs: '时间不同', day: '只对上星期', none: '页面没提', unread: '没读到内容' };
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
