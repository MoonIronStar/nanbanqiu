// 同步澳网官方比分接口（资格赛 Q + 正赛 MD）→ matches.json / courts.json。用法：node sync_matches.mjs <年份> <输出目录>
// 来源：ausopen.com 官网自己用的 prod-scores-api（只读、公开）；2027 未发布时返回 No Schedules，脚本不覆盖已有文件。
import fs from 'node:fs';
const [year = '2027', out = '.'] = process.argv.slice(2);
const API = 'https://prod-scores-api.ausopen.com';
const get = async (url) => { const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(30000) }); return r.json(); };
// 资格赛 2026 是 4 天，2027 临时赛程是 01-11 至 01-16，多抓几天，没有的会返回 No Schedules
const upTo = (period, n) => Array.from({ length: n }, (_, i) => [period, i + 1]);
const DAYS = [...upTo('Q', 7), ...upTo('MD', 15)];
const read = (f) => (fs.existsSync(`${out}/${f}`) ? JSON.parse(fs.readFileSync(`${out}/${f}`, 'utf8')) : {});
const old = read('matches.json'), oldCourts = read('courts.json');
if (old.year && String(old.year) !== year) { console.error(`${out}/matches.json 是 ${old.year} 年的，不用 ${year} 覆盖（对照往年请输出到空目录）`); process.exit(1); }
// 静态事实（官方球场：仅这三座有可开合屋顶）；venue_id 用于前端关联球场字典
const VENUE = { 'Rod Laver Arena': 'RLA', 'Margaret Court Arena': 'MCA', 'John Cain Arena': 'JCA', 'Kia Arena': 'KIA', '1573 Arena': '1573' };
const ROOF = new Set(['RLA', 'MCA', 'JCA']);
const venueId = (name) => VENUE[name] || 'OUTER';
// 「中国军团」只认 CHN（所有者 2026-12-10 拍板，港台不算）
const CN_TEAM = new Set(['CHN']);
const courts = new Map(), byId = new Map();
let events = new Map(), rounds = new Map(), teams = new Map(), players = new Map();
for (const [period, d] of DAYS) {
  const source = `${API}/year/${year}/period/${period}/day/${d}/schedule`;
  const j = await get(source);
  if (!j.schedule) { console.log(`${period} day ${d}: 无日程（${j.heading || '空'}）`); continue; }
  for (const c of j.courts || []) courts.set(c.uuid, { court_id: c.uuid, venue_id: venueId(c.name), name: c.name, ticketek_code: c.ticketek_code, geolocation: c.geolocation, has_roof: ROOF.has(venueId(c.name)), access_type: null, source, confidence: 'confirmed' });
  for (const e of j.events || []) events.set(e.uuid, e.name);
  for (const r of j.rounds || []) rounds.set(r.uuid, r.name);
  for (const t of j.teams || []) teams.set(t.uuid, t);
  for (const p of j.players || []) players.set(p.uuid, p);
  const [dd, mm, yy] = j.schedule.date.split('-');
  for (const c of j.schedule.courts) for (const s of c.sessions) { let prev = null; for (const a of [...s.activities].sort((x, y) => x.order - y.order)) {
    const side = (t) => { const tm = teams.get(t.team_id) || {}; return { team_id: t.team_id, seed: tm.seed || null, entry: tm.entry_status?.abbr || null,
      players: (tm.players || []).map((u) => { const p = players.get(u); return { name: p?.full_name || u, ioc: p?.nationality?.iso_code || null }; }), score: (t.score || []).map((x) => x.game), winner: t.status === 'Winner' }; };
    const rule = a.restricted_start_time ? 'not_before' : prev ? 'followed_by' : 'fixed_start';
    const sides = (a.teams || []).map(side);
    byId.set(a.match_id, { match_id: a.match_id, source, confidence: 'confirmed', period, date: `${yy}-${mm}-${dd}`, court_id: c.court_id, venue_id: venueId(courts.get(c.court_id)?.name), session: s.name, session_start: s.session_start_time,
      session_start_iso: s.session_start_time_timestamp ? new Date(s.session_start_time_timestamp * 1000).toLocaleString('sv-SE', { timeZone: 'Australia/Melbourne' }).replace(' ', 'T') + '+11:00' : null,
      scheduling_rule: rule, not_before: a.restricted_start_time || null, follows_match_id: rule === 'followed_by' ? prev : null,
      cn_team: sides.some((x) => x.players.some((p) => CN_TEAM.has(p.ioc))),
      order: a.order, event: events.get(a.event_uuid) || null, round: rounds.get(a.round_id) || null, status: a.match_state,
      duration: a.duration || null, teams: sides, link: a.match_centre_link });
    prev = a.match_id;
  } }
}
const matches = [...byId.values()]; // 同一场改期时以靠后一天为准
if (!matches.length) { console.log('没有比赛数据，不写文件'); process.exit(0); }
// 接口偶尔缺一天：某个已入库日期的场次这次一场都没抓到，就不覆盖（整天改期的场次仍在，不算缺）
const lost = [...new Set((old.matches || []).map((m) => m.date))].filter((x) => !old.matches.some((m) => m.date === x && byId.has(m.match_id)));
if (lost.length) { console.error(`缺少已入库日期 ${lost.join('、')}，不写文件`); process.exit(1); }
// 沿用文件自带的 version / changelog，每次写入记一条
const bump = (prev, change) => { const [a, b, c] = (prev.version || '0.0.0').split('.').map(Number); const version = `${a}.${b}.${c + 1}`;
  return { version, changelog: [...(prev.changelog || []), { version, date: new Date().toLocaleDateString('sv-SE', { timeZone: 'Australia/Melbourne' }), change }] }; };
const write = (f, data) => fs.writeFileSync(`${out}/${f}`, JSON.stringify(data, null, 1) + '\n');
const same = (x, y) => JSON.stringify(x) === JSON.stringify(y); // 没变化就不写，每天跑不堆版本号
if (same(old.matches, matches)) console.log(`场次无变化（${matches.length} 场）`);
else { write('matches.json', { year, status: 'synced', source: `${API} (官方)`, fetched: new Date().toISOString(), count: matches.length, matches, ...bump(old, `同步 ${year} 官方场次 ${matches.length} 场`) }); console.log(`写入 ${matches.length} 场`); }
// 球场按 court_id 合并：手工维护的 access_type、坐标、capacity_unverified 保留；本年接口没返回的旧球场标 inferred
const merged = new Map((oldCourts.courts || []).map((c) => [c.court_id, c.source ? c : { ...c, source: `${oldCourts.source}（${oldCourts.year_of_source} 年数据）`, confidence: 'inferred' }]));
for (const [id, c] of courts) { const o = merged.get(id) || {}; merged.set(id, { ...o, ...c, geolocation: c.geolocation || o.geolocation, access_type: o.access_type ?? null }); }
// 同一球场在多天出现，source 取本次最后一天；只比内容，避免出场安排变动引起无意义改写
const bare = (list) => (list || []).map(({ source, ...c }) => c);
const { year_of_source, status, version, changelog, courts: _, ...keep } = oldCourts;
if (year_of_source === year && same(bare(oldCourts.courts), bare([...merged.values()]))) console.log(`球场无变化（${merged.size} 个）`);
else { write('courts.json', { ...keep, year_of_source: year, source: `${API} (官方)`, courts: [...merged.values()], ...bump(oldCourts, `同步 ${year} 官方球场 ${courts.size} 个`) }); console.log(`写入 ${merged.size} 个球场（本次接口返回 ${courts.size} 个）`); }
