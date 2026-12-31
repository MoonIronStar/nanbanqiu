// 澳网 2027 每日同步 + 核对。用法：node daily_sync.mjs [数据目录=本目录]；退出码 0=正常（有无改动见输出）、2=核对不过（一个文件都不写，原因写进报告）、1=脚本出错。
// 来源只用官方：官网 whats-on / aolive 页面、prod-scores-api（场次）、prod-practice-api（练习场）、临时赛程 PDF 的 Last-Modified。永不写 editorial.json。
// 报告写到环境变量 AO_REPORT 指向的文件（工作流用它开 PR / Issue），同时打印。说明见 赛期同步.md。
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { checkNews, newsBody } from './news.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const SOURCES = { whatson: 'https://ausopen.com/whats-on', aolive: 'https://ausopen.com/aolive', practice: 'https://prod-practice-api.ausopen.com/practice-schedule',
  pdf: 'https://ausopen.com/sites/default/files/2026-08/ao27-provisional-schedule_final.pdf' };
const VENUES = new Set(['RLA', 'MCA', 'JCA', 'KIA', '1573', 'OUTER']);
// 2026 官方实测：夜场开始 JCA 17:00、RLA/MCA 19:00 或 19:30；日场都在 09:00–12:00 之间
// 2027 官网 12-22 公布：RLA 夜场提前到 18:45（articles/news/eight-fan-friendly-changes-australian-open-2027）；MCA 没说，一并放行，免得一个球场挡住整晚发布
const NIGHT = { JCA: ['17:00'], RLA: ['18:45', '19:00', '19:30'], MCA: ['18:45', '19:00', '19:30'] };

// ---------- 纯函数（单测直接用） ----------
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export const decode = (s) => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&(\w+);/g, (m, n) => ENT[n] ?? m);
export const norm = (s) => decode(s).replace(/[’‘]/g, "'").replace(/\s+/g, ' ').toLowerCase();
// 页面可见文字 + 内嵌组件（Vue props）里的文字，一起当「官网原文」
export function pageText(html) {
  const props = [...html.matchAll(/data-vue-component-props="([^"]*)"/g)].map((m) => decode(m[1]));
  const body = html.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ');
  return norm(body + ' ' + props.join(' ').replace(/\\u([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))));
}
// evidence 词都在官网页面里 = confirmed，否则 reported（只对带 evidence 的条目；降级不删除）
export function applyEvidence(items, corpus, today) {
  const log = [];
  for (const it of items) {
    if (!Array.isArray(it.evidence) || !it.evidence.length) continue;
    const ok = it.evidence.every((w) => corpus.includes(norm(w)));
    const to = ok ? 'confirmed' : 'reported';
    if (it.confidence !== to) { log.push(`${it.id}：${it.confidence} → ${to}（官网页面${ok ? '重新出现' : '已无'}「${it.evidence.join('、')}」）`); it.confidence = to; it.checked_at = today; }
    else if (it.checked_at !== today) it.checked_at = today;
  }
  return log;
}
// aolive 页：「SUN 31 JAN 2027 / 场馆 | 2:00-7:00pm AEDT / 介绍」→ 官方 AO LIVE 条目
export function parseAoLive(html) {
  const lines = decode(html.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, '\n')).split('\n').map((x) => x.trim()).filter(Boolean);
  const hhmm = (h, m, ap) => `${String((+h % 12) + (/p/i.test(ap) ? 12 : 0)).padStart(2, '0')}:${m || '00'}`;
  const out = [];
  lines.forEach((l, i) => {
    const d = l.match(/^(?:MON|TUE|WED|THU|FRI|SAT|SUN) (\d{1,2}) JAN 2027$/i), v = (lines[i + 1] || '').match(/^(.*?)\s*\|\s*(\d{1,2})(?::(\d\d))?-(\d{1,2})(?::(\d\d))?(am|pm)/i);
    if (!d || !v) return;
    const venue = /cain/i.test(v[1]) ? 'John Cain Arena' : /topcourt/i.test(v[1]) ? 'TOPCOURT' : v[1].trim();   // 官网把 John 写成 ohn
    const ap = v[6], sAp = +v[2] > +v[4] || (+v[2] === 12 && +v[4] !== 12) ? 'am' : ap;
    const date = `2027-01-${d[1].padStart(2, '0')}`;
    out.push({ id: `live-${date.slice(5).replace('-', '')}`, date, title: `AO LIVE 演出（${venue}）`, location: venue, start_time: hhmm(v[2], v[3], sAp), end_time: hhmm(v[4], v[5], ap), source_url: SOURCES.aolive, confidence: 'confirmed', lineup_en: lines[i + 2] || null,
      note: '官网 aolive 页（时间为 AEDT）；Tickets from 价格页面可变，不入库' });
  });
  return out;
}
export function parsePractice(json, day) {
  return (json.timeblocks || []).flatMap((b) => (b.sessions || []).map((s) => ({ id: `pr-${day}-${s.court?.court_id}-${s.session_start_time}`, date: day, start_time: s.session_label?.split(' - ')[0] || null, end_time: s.session_label?.split(' - ')[1] || null,
    title: (s.players || []).map((p) => p.full_name).join(' / '), location: s.court?.name || null, court_id: s.court?.uuid || null, players: (s.players || []).map((p) => ({ name: p.full_name, ioc: p.nationality?.iso_code || null })),
    source_url: `${SOURCES.practice}?day=${day}`, confidence: 'confirmed', start_ts: s.session_start_time, end_ts: s.session_end_time })));
}
// 场次核对：不过就不发布。返回 { problems（挡）, warnings（只提示） }
export function verifyMatches(prev, next, sched) {
  const problems = [], warnings = [], list = next.matches || [], old = prev.matches || [];
  const bad = (n, what, f) => { const x = list.filter(f); if (x.length) problems.push(`${what}：${x.length} 场（如 ${x.slice(0, 3).map((m) => m.match_id).join('、')}）`); };
  bad(0, `日期不在赛期 ${sched.start}–${sched.end} 内`, (m) => !(m.date >= sched.start && m.date <= sched.end));
  bad(0, '场馆不在已知列表', (m) => !VENUES.has(m.venue_id));
  bad(0, '开始时间格式不是 ISO +11:00', (m) => m.session_start_iso && !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\+11:00$/.test(m.session_start_iso));
  bad(0, '夜场开始时间不合理（JCA 17:00、RLA/MCA 18:45/19:00/19:30）', (m) => /night/i.test(m.session || '') && NIGHT[m.venue_id] && m.session_start_iso && !NIGHT[m.venue_id].includes(m.session_start_iso.slice(11, 16)));
  bad(0, '日场开始时间不在 09:00–12:00', (m) => /day/i.test(m.session || '') && m.session_start_iso && !(m.session_start_iso.slice(11, 16) >= '09:00' && m.session_start_iso.slice(11, 16) <= '12:00'));
  bad(0, 'match_id 缺失', (m) => !m.match_id);
  if (new Set(list.map((m) => m.match_id)).size !== list.length) problems.push('match_id 重复');
  if (old.length && list.length < old.length * 0.7) problems.push(`场次数突降：${old.length} → ${list.length}（超过 30%）`);
  const names = (ms) => new Set(ms.flatMap((m) => (m.teams || []).flatMap((t) => t.players.map((p) => p.name))));
  const gone = [...names(old.filter((m) => m.status !== 'Complete'))].filter((n) => !names(list).has(n));
  if (gone.length > 5) problems.push(`球员消失 ${gone.length} 人（${gone.slice(0, 5).join('、')}…）：多于 5 人当异常`);
  else if (gone.length) warnings.push(`球员不再出场：${gone.join('、')}（撤赛？核实后再说）`);
  return { problems, warnings };
}

// ---------- 主流程 ----------
const read = (dir, f) => (fs.existsSync(`${dir}/${f}`) ? JSON.parse(fs.readFileSync(`${dir}/${f}`, 'utf8')) : null);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const get = async (url, opt = {}) => { const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(30000), ...opt }); if (!r.ok && !opt.allow) throw new Error(`${url} → HTTP ${r.status}`); return r; };

// AO LIVE 条目按 id 原位更新、新的接在最后、官网撤掉的删掉（12-31：以前每次都挪到最后，顺序天天变 → 每天一个只换顺序的数据 PR，候选内容跟着变）
export function mergeLive(items, live, today) {
  const fresh = new Map(live.map((x) => [x.id, { ...x, fetched_at: today }]));
  const out = items.filter((x) => x.source_url !== SOURCES.aolive || fresh.has(x.id)).map((x) => { const n = fresh.get(x.id); if (!n) return x; fresh.delete(x.id); return n; });
  return [...out, ...fresh.values()];
}
export async function run(dir) {
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Australia/Melbourne' });
  const rep = [], problems = [], writes = [];
  const sched = read(dir, 'daily_schedule.json'), events = read(dir, 'events.json'), practice = read(dir, 'practice.json');
  // 1. 官网页面：日期核对 + evidence
  const html = await (await get(SOURCES.whatson)).text(), corpus = pageText(html);
  const [a, b] = [sched.start, sched.end].map((x) => +x.slice(8));
  if (!corpus.includes(`${a} - ${b} jan 2027`)) problems.push(`官网 whats-on 页面写的赛期不是「${a} - ${b} Jan 2027」（daily_schedule 要人工核对）`);
  const ev = structuredClone(events);
  const log = applyEvidence(ev.items, corpus, today);
  // 2. AO LIVE 官方页：按 id 更新（只动 source_url 是 aolive 的条目）
  const live = parseAoLive(await (await get(SOURCES.aolive)).text());
  if (live.length) { ev.items = mergeLive(ev.items, live, today); log.push(`AO LIVE 官方页 ${live.length} 场`); }
  const evItems = (x) => x.items.map(({ checked_at, fetched_at, ...r }) => r);
  if (!same(evItems(ev), evItems(events))) { const v = bump(events.version); ev.version = v; ev.changelog.push({ version: v, date: today, change: `每日同步：${log.join('；') || '更新'}` }); writes.push(['events.json', ev]); rep.push(`events.json → ${v}：${log.join('；')}`); }
  // 3. 练习场（热身周 01-04 起；官方一般开赛前一周公布，空 = pending_official）
  const items = [];
  for (let d = 4; d <= 16; d++) { const day = `2027-01-${String(d).padStart(2, '0')}`; items.push(...parsePractice(await (await get(`${SOURCES.practice}?day=${day}`)).json(), day)); }
  const pr = { ...practice, items, status: items.length ? 'synced' : 'pending_official' };
  if (!same(practice.items, items)) { const v = bump(practice.version); pr.version = v; pr.changelog = [...practice.changelog, { version: v, date: today, change: `每日同步：练习场 ${items.length} 条` }]; writes.push(['practice.json', pr]); rep.push(`practice.json → ${v}：${items.length} 条`); }
  // 4. 临时赛程 PDF：Last-Modified 变了 = 日期可能调整，转人工
  const lm = (await get(SOURCES.pdf, { method: 'HEAD', allow: true })).headers.get('last-modified');
  if (lm && sched.sources.pdf_last_modified && sched.sources.pdf_last_modified !== lm) problems.push(`官方临时赛程 PDF 更新了（${sched.sources.pdf_last_modified} → ${lm}）：人工核对日期与轮次`);
  else if (lm && !sched.sources.pdf_last_modified) { const s = structuredClone(sched); s.sources.pdf_last_modified = lm; writes.push(['daily_schedule.json', s]); }
  // 5. 场次：先同步到临时目录，核对过才落盘
  const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'aosync-'));
  for (const f of ['matches.json', 'courts.json']) fs.copyFileSync(`${dir}/${f}`, `${tmp}/${f}`);
  const r = spawnSync(process.execPath, [...process.execArgv, path.join(HERE, 'sync_matches.mjs'), '2027', tmp], { encoding: 'utf8' });
  if (r.status !== 0) problems.push(`场次同步脚本失败：${(r.stderr || r.stdout).trim().split('\n').slice(-2).join(' / ')}`);
  else {
    const prev = read(dir, 'matches.json'), next = read(tmp, 'matches.json'), v = verifyMatches(prev, next, sched);
    problems.push(...v.problems); rep.push(...v.warnings.map((w) => '⚠ ' + w));
    if (!same(prev.matches, next.matches) && !v.problems.length) { writes.push(['matches.json', next], ['courts.json', read(tmp, 'courts.json')]); rep.push(`matches.json → ${next.version}：${next.count} 场（来源 ${SOURCES.whatson.split('/')[2]} 官方接口，confirmed）`); }
  }
  fs.rmSync(tmp, { recursive: true, force: true });
  // 6. 官方公告：只提醒管理员看（工作流按 AO_NEWS 开 Issue），不改页面内容
  const news = await checkNews(dir, get);
  if (news.warn) rep.push('⚠ ' + news.warn);
  if (news.fresh.length) { writes.push(['news.json', news.next]); rep.push(`官方新公告 ${news.fresh.length} 条（要人看）`); }
  if (problems.length) return { code: 2, text: `❌ 核对不过，没有写任何文件，需要人工：\n${problems.map((p) => '- ' + p).join('\n')}` };
  for (const [f, data] of writes) fs.writeFileSync(`${dir}/${f}`, JSON.stringify(data, null, 1) + '\n');
  if (news.fresh.length && process.env.AO_NEWS) fs.writeFileSync(process.env.AO_NEWS, newsBody(news.fresh) + '\n');
  return { code: 0, text: writes.length ? `✅ 有更新：\n${rep.map((x) => '- ' + x).join('\n')}` : '无变化（官方还没发布新内容）' };
}
const bump = (v = '0.0.0') => { const [x, y, z] = v.split('.').map(Number); return `${x}.${y}.${z + 1}`; };

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try { const { code, text } = await run(process.argv[2] || HERE); console.log(text); if (process.env.AO_REPORT) fs.writeFileSync(process.env.AO_REPORT, text + '\n'); process.exit(code); }
  catch (e) { const t = `❌ 同步脚本出错：${e.message}`; console.error(t); if (process.env.AO_REPORT) fs.writeFileSync(process.env.AO_REPORT, t + '\n'); process.exit(1); }
}
