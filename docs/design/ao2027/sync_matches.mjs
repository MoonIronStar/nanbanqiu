// 同步澳网官方比分接口 → matches.json / courts.json。用法：node sync_matches.mjs <年份> <输出目录>
// 来源：ausopen.com 官网自己用的 prod-scores-api（只读、公开）；2027 未发布时返回 No Schedules，脚本不覆盖已有文件。
import fs from 'node:fs';
const [year = '2027', out = '.'] = process.argv.slice(2);
const API = 'https://prod-scores-api.ausopen.com';
const get = async (d) => { const r = await fetch(`${API}/year/${year}/period/MD/day/${d}/schedule`, { headers: { 'user-agent': 'Mozilla/5.0' } }); return r.json(); };
const courts = new Map(), matches = [];
let events = new Map(), rounds = new Map(), teams = new Map(), players = new Map();
for (let d = 1; d <= 15; d++) {
  const j = await get(d);
  if (!j.schedule) { console.log(`day ${d}: 无日程（${j.heading || '空'}）`); continue; }
  for (const c of j.courts || []) courts.set(c.uuid, { court_id: c.uuid, name: c.name, ticketek_code: c.ticketek_code, geolocation: c.geolocation });
  for (const e of j.events || []) events.set(e.uuid, e.name);
  for (const r of j.rounds || []) rounds.set(r.uuid, r.name);
  for (const t of j.teams || []) teams.set(t.uuid, t);
  for (const p of j.players || []) players.set(p.uuid, p);
  const [dd, mm, yy] = j.schedule.date.split('-');
  for (const c of j.schedule.courts) for (const s of c.sessions) for (const a of s.activities) {
    const side = (t) => { const tm = teams.get(t.team_id) || {}; return { team_id: t.team_id, seed: tm.seed || null, entry: tm.entry_status?.abbr || null,
      players: (tm.players || []).map((u) => players.get(u)?.full_name || u), score: (t.score || []).map((x) => x.game), winner: t.status === 'Winner' }; };
    matches.push({ match_id: a.match_id, date: `${yy}-${mm}-${dd}`, court_id: c.court_id, session: s.name, session_start: s.session_start_time,
      order: a.order, event: events.get(a.event_uuid) || null, round: rounds.get(a.round_id) || null, status: a.match_state,
      duration: a.duration || null, teams: (a.teams || []).map(side), link: a.match_centre_link });
  }
}
if (!matches.length) { console.log('没有比赛数据，不写文件'); process.exit(0); }
fs.writeFileSync(`${out}/matches.json`, JSON.stringify({ year, source: `${API} (官方)`, fetched: new Date().toISOString(), count: matches.length, matches }, null, 1));
fs.writeFileSync(`${out}/courts.json`, JSON.stringify({ year, source: `${API} (官方)`, courts: [...courts.values()] }, null, 1));
console.log(`写入 ${matches.length} 场、${courts.size} 个球场`);
