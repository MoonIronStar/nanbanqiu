// 同步澳网官方比分接口 → matches.json / courts.json。用法：node sync_matches.mjs <年份> <输出目录>
// 来源：ausopen.com 官网自己用的 prod-scores-api（只读、公开）；2027 未发布时返回 No Schedules，脚本不覆盖已有文件。
import fs from 'node:fs';
const [year = '2027', out = '.'] = process.argv.slice(2);
const API = 'https://prod-scores-api.ausopen.com';
const get = async (d) => { const r = await fetch(`${API}/year/${year}/period/MD/day/${d}/schedule`, { headers: { 'user-agent': 'Mozilla/5.0' } }); return r.json(); };
// 静态事实（官方球场：仅这三座有可开合屋顶）；venue_id 用于前端关联球场字典
const VENUE = { 'Rod Laver Arena': 'RLA', 'Margaret Court Arena': 'MCA', 'John Cain Arena': 'JCA', 'Kia Arena': 'KIA', '1573 Arena': '1573' };
const ROOF = new Set(['RLA', 'MCA', 'JCA']);
const venueId = (name) => VENUE[name] || 'OUTER';
// 「中国军团」只认 CHN（所有者 2026-12-10 拍板，港台不算）
const CN_TEAM = new Set(['CHN']);
const courts = new Map(), matches = [];
let events = new Map(), rounds = new Map(), teams = new Map(), players = new Map();
for (let d = 1; d <= 15; d++) {
  const j = await get(d);
  if (!j.schedule) { console.log(`day ${d}: 无日程（${j.heading || '空'}）`); continue; }
  for (const c of j.courts || []) courts.set(c.uuid, { court_id: c.uuid, venue_id: venueId(c.name), name: c.name, ticketek_code: c.ticketek_code, geolocation: c.geolocation, has_roof: ROOF.has(venueId(c.name)), access_type: null });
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
    matches.push({ match_id: a.match_id, date: `${yy}-${mm}-${dd}`, court_id: c.court_id, venue_id: venueId(courts.get(c.court_id)?.name), session: s.name, session_start: s.session_start_time,
      session_start_iso: s.session_start_time_timestamp ? new Date(s.session_start_time_timestamp * 1000).toLocaleString('sv-SE', { timeZone: 'Australia/Melbourne' }).replace(' ', 'T') + '+11:00' : null,
      scheduling_rule: rule, not_before: a.restricted_start_time || null, follows_match_id: rule === 'followed_by' ? prev : null,
      cn_team: sides.some((x) => x.players.some((p) => CN_TEAM.has(p.ioc))),
      order: a.order, event: events.get(a.event_uuid) || null, round: rounds.get(a.round_id) || null, status: a.match_state,
      duration: a.duration || null, teams: sides, link: a.match_centre_link });
    prev = a.match_id;
  } }
}
if (!matches.length) { console.log('没有比赛数据，不写文件'); process.exit(0); }
fs.writeFileSync(`${out}/matches.json`, JSON.stringify({ year, source: `${API} (官方)`, fetched: new Date().toISOString(), count: matches.length, matches }, null, 1));
fs.writeFileSync(`${out}/courts.json`, JSON.stringify({ year, source: `${API} (官方)`, courts: [...courts.values()] }, null, 1));
console.log(`写入 ${matches.length} 场、${courts.size} 个球场`);
