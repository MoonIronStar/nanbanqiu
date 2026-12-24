// 官方场次（docs/design/ao2027/matches.json 的形状）→ 看球配置文档里的 sessions / matches（#1419）。
// 只改这两块；players、cards、slots、polls、places、guide 等手工内容原样保留；matches[].note 不动。
// 纯函数 planSync(live, official, courts) → { doc, lines } | { skip } | { stop }：
//   skip = 不用发布（没数据 / 没变化）；stop = 护栏没过，只存草稿并转人工，stop 是原因列表。
import { checkContent, diffContent, releaseProblems } from './content.mjs';

const SOURCE = 'https://ausopen.com/match-schedule', KEY = /[^a-z0-9_-]/g, NOTE_MAX = 60, DOC_MAX = 250_000;   // 库里整份文档上限 262144 字节，留余量
const EVENT = { "Men's Singles": '男单', "Women's Singles": '女单', "Men's Doubles": '男双', "Women's Doubles": '女双', 'Mixed Doubles': '混双' };
const hhmm = iso => (iso || '').slice(11, 16);
const clock = s => { const m = /(\d{1,2})(?::(\d\d))?\s*([ap]m)/i.exec(s || ''); return m ? `${String((+m[1] % 12) + (/p/i.test(m[3]) ? 12 : 0)).padStart(2, '0')}:${m[2] || '00'}` : '' };
const night = m => /night/i.test(m.session || '') || (!/day/i.test(m.session || '') && hhmm(m.session_start_iso) >= '17:00');
export const sessionKey = m => `${m.date}:${night(m) ? 'n' : 'd'}`;
export const matchId = m => String(m.match_id || '').toLowerCase().replace(KEY, '').replace(/^[^a-z]+/, '').slice(0, 32);
const fold = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const stable = v => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a < b ? -1 : 1)) : x);

// 官方球员名 → 配置里的球员键（姓氏和 latin 一致且只有一人才认），认不出就直接写全名
function sideName(team, players) {
  const names = (team?.players || []).map(p => p.name).filter(Boolean);
  if (!names.length) return '待定';
  const hit = names.length === 1 ? players.filter(p => p.latin && fold(names[0]).split(/\s+/).pop() === fold(p.latin)) : [];
  return hit.length === 1 ? hit[0].key : names.join(' / ');
}
// 原时间文字（前台「原 01-18 19:00」）：旧场次所在日期 + 不早于 / 场次开场时间
const was = (o, sess) => `${o.session.slice(5, 10)} ${o.notBefore || (o.session.endsWith(':n') ? sess?.nightTime : sess?.dayTime) || ''}`.trim();

export function planSync(live, official, courts = [], { today = '', max = DOC_MAX } = {}) {
  const list = (official?.matches || []).filter(m => m.match_id && m.date && m.session_start_iso !== undefined);
  if (!list.length) return { skip: '官方还没有场次' };
  const ev = live.event || {}, stop = [], courtName = new Map(courts.map(c => [c.court_id, c.name]));
  const old = new Map((live.matches || []).map(m => [m.id, m]));
  const oldSess = new Map((live.sessions || []).map(s => [s.key, s]));
  const dates = new Set(list.map(m => m.date));
  const lostDay = [...new Set([...old.values()].map(m => m.session?.slice(0, 10)))].filter(d => d && !dates.has(d) && old.size);
  if (lostDay.length && [...old.values()].some(m => m.source && lostDay.includes(m.session?.slice(0, 10)) && m.status !== 'over')) stop.push(`官方接口缺已入库日期 ${lostDay.join('、')}`);
  if (old.size >= 10 && Math.abs(list.length - old.size) > old.size * 0.3) stop.push(`场次数 ${old.size} → ${list.length}，相差超过 30%`);

  const inRange = list.filter(m => m.date >= ev.start && m.date <= ev.end);
  const sessions = new Map(oldSess), bySess = new Map(), matches = new Map(old), seen = new Set();
  for (const m of inRange) { const k = sessionKey(m); (bySess.get(k) || bySess.set(k, []).get(k)).push(m) }
  for (const [k, ms] of bySess) {
    const o = sessions.get(k) || {}, rla = ms.filter(m => m.venue_id === 'RLA'), t = (rla.length ? rla : ms).map(m => hhmm(m.session_start_iso)).filter(Boolean).sort()[0];
    const top = Object.entries(ms.reduce((a, m) => (m.round && (a[m.round] = (a[m.round] || 0) + 1), a), {})).sort((a, b) => b[1] - a[1])[0]?.[0];
    const n = k.endsWith(':n');
    sessions.set(k, { ...o, key: k, ...(o.stage || !top ? {} : { stage: top }), ...(n ? { nightTime: t || o.nightTime } : { dayTime: t || o.dayTime }) });
  }
  const moved = [];
  for (const m of inRange) {
    const id = matchId(m); if (!id || seen.has(id)) { stop.push(`场次编号 ${m.match_id} 为空或重复`); continue }
    seen.add(id);
    const o = old.get(id), court = courtName.get(m.court_id) || '', ev0 = EVENT[m.event] || m.event || '';
    const fresh = {
      id, session: sessionKey(m), round: [ev0, m.round].filter(Boolean).join(' '), court, order: m.order || 0,
      notBefore: m.not_before ? clock(m.not_before) : '', a: sideName(m.teams?.[0], live.players || []), b: sideName(m.teams?.[1], live.players || []),
      status: /^(complete|finished|walkover|retired|default)/i.test(m.status || '') ? 'over' : 'set',
      source: SOURCE,   // 每场一条长链接会让整份文档逼近 256KB（2026 年 920 场实测 260KB），统一指到官方赛程页
    };
    if (o) {
      const same = ['session', 'notBefore', 'court', 'order', 'a', 'b'].every(f => stable(o[f] ?? '') === stable(fresh[f] ?? ''));
      if (fresh.status !== 'over' && !same) { fresh.status = 'moved'; fresh.was = was(o, oldSess.get(o.session)); moved.push(id) }
      else if (fresh.status !== 'over' && o.status === 'moved') { fresh.status = 'moved'; fresh.was = o.was }
      matches.set(id, { ...o, ...fresh, ...(o.note ? { note: o.note } : {}) });
    } else matches.set(id, fresh);
  }
  const doc = JSON.parse(JSON.stringify({ ...live, sessions: [...sessions.values()].sort((a, b) => a.key < b.key ? -1 : 1), matches: [...matches.values()] }));
  const same = stable(doc.sessions) === stable(live.sessions || []) && stable(doc.matches) === stable(live.matches || []);
  if (same && !stop.length) return { skip: '没有变化' };
  const used = { players: (live.players || []).map(p => p.key), sessions: (live.sessions || []).map(s => s.key) };
  stop.push(...checkContent(doc, used), ...releaseProblems(live.matches ? live : null, doc));
  if (JSON.stringify(doc).length > max) stop.push(`文档 ${JSON.stringify(doc).length} 字节，接近库里 256KB 上限`);
  const { lines } = diffContent(live.matches ? live : null, doc);
  return stop.length ? { stop, doc, lines } : { doc, lines, note: `自动同步 ${today}`.slice(0, NOTE_MAX), moved };
}

// ---------- 跳过要看得见（A4）----------
// 赛期窗口：开赛日到决赛次日（墨尔本日期，和 metrics.yml「今天要不要跑」一致）
export const inWindow = (today, sched) => today >= sched.start && today <= new Date(Date.parse(sched.end + 'T00:00:00Z') + 864e5).toISOString().slice(0, 10);
// 这个库缺没缺配置 → null（不缺）| { fail, line }：line 是报告第一行；赛期内跳过算失败（工作流标红并开 Issue），赛期外只提示。
const DB = { staging: ['测试库', 'NBQ_DB_URL_STAGING', 'NBQ_WATCH_ADMIN_STAGING'], prod: ['正式库', 'NBQ_WATCH_DB_URL_PROD', 'NBQ_WATCH_ADMIN_PROD'] };
export function configGap(env, which, inSeason) {
  const d = DB[which];
  if (!d) return { fail: true, line: `❌ 没说是哪个库（NBQ_WATCH_DB=${which || '空'}，应为 staging / prod），不跑` };
  const miss = [!env.NBQ_DB_URL && `Secret ${d[1]}`, !env.NBQ_WATCH_ADMIN && `仓库变量 ${d[2]}`].filter(Boolean);
  if (!miss.length) return null;
  return { fail: !!inSeason, line: `${inSeason ? '❌' : '⏭️'} 跳过${d[0]}：没设 ${miss.join('、')}${inSeason ? '（赛期内跳过算失败）' : '（不在赛期，不算失败）'}` };
}

// ---------- 命令行（metrics.yml 的 watch-sync 每天跑）----------
// 环境变量：NBQ_DB_URL（库连接串，Secret）· NBQ_WATCH_ADMIN（后台账号 id，需有 watch.publish 权限，留审计）· NBQ_WATCH_REPORT（报告文件）· NBQ_WATCH_DRY=1（只算不写）
// NBQ_WATCH_DB=staging | prod（是哪个库，报告第一行用）
// 退出码：0 = 发布了 / 没变化 / 不在赛期 / 暂停中 / 赛期外缺配置；2 = 护栏没过或后台有未发布草稿，需要人工；3 = 赛期内缺配置（跳过算失败）；其余 = 脚本出错
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url'; import { spawnSync } from 'node:child_process';
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const HERE = path.dirname(fileURLToPath(import.meta.url)), AO = path.join(HERE, '../../docs/design/ao2027'), say = [];
  const out = (code, ...t) => { const text = [...say, ...t].join('\n'); console.log(text); if (process.env.NBQ_WATCH_REPORT) fs.writeFileSync(process.env.NBQ_WATCH_REPORT, text + '\n'); process.exit(code) };
  const rd = (d, f) => JSON.parse(fs.readFileSync(path.join(d, f), 'utf8'));
  try {
    const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Australia/Melbourne' }), sched = rd(AO, 'daily_schedule.json');
    const gap = configGap(process.env, process.env.NBQ_WATCH_DB, inWindow(today, sched));
    if (gap) out(gap.fail ? 3 : 0, gap.line);
    if (!inWindow(today, sched)) out(0, `不在赛期（${sched.start}–${sched.end}），不同步`);
    const hold = await (await import(pathToFileURL(path.join(HERE, '../../tools/lib/release_hold.mjs')).href)).readHold();
    if (hold.state === 'on') out(0, '发布暂停中（off_release_hold），不自动发布');
    // 1. 官方接口 → 临时目录，过和每日数据同步一样的核对
    const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'watchsync-'));
    for (const f of ['matches.json', 'courts.json']) fs.copyFileSync(path.join(AO, f), path.join(tmp, f));
    const r = spawnSync(process.execPath, [path.join(AO, 'sync_matches.mjs'), '2027', tmp], { encoding: 'utf8' });
    if (r.status !== 0) out(2, `❌ 官方场次接口读取失败：${(r.stderr || r.stdout).trim().split('\n').slice(-2).join(' / ')}`);
    const { verifyMatches } = await import(pathToFileURL(path.join(AO, 'daily_sync.mjs')).href), v = verifyMatches(rd(AO, 'matches.json'), rd(tmp, 'matches.json'), sched);
    if (v.problems.length) out(2, '❌ 官方场次核对不过，没有写库：', ...v.problems.map(p => '- ' + p));
    const official = rd(tmp, 'matches.json'), courts = rd(tmp, 'courts.json').courts || [];
    // 2. 读库、算、写库（同一个事务；后台账号身份留审计）
    const { default: pg } = await import('pg'), db = new pg.Client({ connectionString: process.env.NBQ_DB_URL });
    await db.connect();
    try {
      await db.query('begin'); await db.query('set local role nbq_admin'); await db.query(`select set_config('nbq.admin', $1, true)`, [process.env.NBQ_WATCH_ADMIN || '']);
      const d = (await db.query(`select admin_watch_content_draft('ao27') as d`)).rows[0].d;
      if (!d.version || !d.doc) out(2, '❌ 看球内容还没发布过首版，自动同步不发首版（先在后台发布）');
      if (d.has_draft) out(2, `❌ 后台有未发布草稿（${d.updated_by || '?'} ${d.updated_at}）：先在后台发布或丢弃，再重跑`);
      const p = planSync(d.doc, official, courts, { today });
      if (p.skip) { await db.query('rollback'); out(0, `无需发布：${p.skip}`) }
      say.push(...p.lines.map(l => '- ' + l));
      if (process.env.NBQ_WATCH_DRY) { await db.query('rollback'); out(p.stop ? 2 : 0, p.stop ? '❌ 护栏没过（试跑）：' : '✅ 可以发布（试跑，没写库）：', ...(p.stop || []).map(x => '- ' + x)) }
      await db.query(`select admin_watch_content_save('ao27', $1::jsonb, $2)`, [JSON.stringify(p.doc), d.version]);
      if (p.stop) { await db.query('commit'); out(2, '❌ 护栏没过，只存了草稿，没有发布（后台「看球内容」里能看到）：', ...p.stop.map(x => '- ' + x)) }
      const ver = (await db.query(`select admin_watch_content_publish('ao27', $1::jsonb, $2, $3) as v`, [JSON.stringify(p.doc), p.note, d.version])).rows[0].v;
      await db.query('commit'); out(0, `✅ 已发布看球内容 v${ver}：${p.note}${p.moved.length ? `（${p.moved.length} 场时间 / 球场有变）` : ''}`);
    } finally { await db.query('rollback').catch(() => {}); await db.end() }
  } catch (e) { out(1, `❌ 自动同步出错：${e.message}`) }
}
