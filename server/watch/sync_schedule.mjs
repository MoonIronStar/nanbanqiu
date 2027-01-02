// 官方场次（docs/design/ao2027/matches.json 的形状）→ 看球配置文档里的 sessions / matches（#1419）。
// 只改这两块；players、cards、slots、polls、places、guide 等手工内容原样保留；matches[].note 不动。
// 纯函数 planSync(live, official, courts) → { doc, lines } | { skip } | { stop }：
//   skip = 不用发布（没数据 / 没变化）；stop = 护栏没过，只存草稿并转人工，stop 是原因列表。
import { checkContent, diffContent, releaseProblems } from './content.mjs';
import { applyAuto, practiceItems, sideName } from './auto_events.mjs';

const SOURCE = 'https://ausopen.com/match-schedule', KEY = /[^a-z0-9_-]/g, NOTE_MAX = 60, DOC_MAX = 250_000;   // 库里整份文档上限 262144 字节，留余量
const EVENT = { "Men's Singles": '男单', "Women's Singles": '女单', "Men's Doubles": '男双', "Women's Doubles": '女双', 'Mixed Doubles': '混双' };
const hhmm = iso => (iso || '').slice(11, 16);
const clock = s => { const m = /(\d{1,2})(?::(\d\d))?\s*([ap]m)/i.exec(s || ''); return m ? `${String((+m[1] % 12) + (/p/i.test(m[3]) ? 12 : 0)).padStart(2, '0')}:${m[2] || '00'}` : '' };
const night = m => /night/i.test(m.session || '') || (!/day/i.test(m.session || '') && hhmm(m.session_start_iso) >= '17:00');
export const sessionKey = m => `${m.date}:${night(m) ? 'n' : 'd'}`;
export const matchId = m => String(m.match_id || '').toLowerCase().replace(KEY, '').replace(/^[^a-z]+/, '').slice(0, 32);
const stable = v => JSON.stringify(v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a < b ? -1 : 1)) : x);

// 原时间文字（前台「原 01-18 19:00」）：旧场次所在日期 + 不早于 / 场次开场时间
const was = (o, sess) => `${o.session.slice(5, 10)} ${o.notBefore || (o.session.endsWith(':n') ? sess?.nightTime : sess?.dayTime) || ''}`.trim();

// 和数据库一个量法：octet_length(doc::text)，jsonb 的文本在冒号、逗号后带空格，中文按字节算（按字符量会放行、写库时才被拒）
export const dbBytes = v => v && typeof v === 'object' ? 2 + Object.entries(v).filter(([, x]) => x !== undefined).reduce((n, [k, x], i) => n + (i ? 2 : 0) + (Array.isArray(v) ? 0 : Buffer.byteLength(JSON.stringify(k)) + 2) + dbBytes(x), 0) : Buffer.byteLength(JSON.stringify(v) ?? 'null');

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
  if (dbBytes(doc) > max) stop.push(`文档 ${dbBytes(doc)} 字节，接近库里 256KB 上限`);
  const { lines } = diffContent(live.matches ? live : null, doc);
  return stop.length ? { stop, doc, lines } : { doc, lines, note: `自动同步 ${today}`.slice(0, NOTE_MAX), moved };
}

// ---------- 跳过要看得见（A4）----------
// 赛期窗口：开赛日到决赛次日（墨尔本日期，和 metrics.yml「今天要不要跑」一致）
export const inWindow = (today, sched) => today >= sched.start && today <= new Date(Date.parse(sched.end + 'T00:00:00Z') + 864e5).toISOString().slice(0, 10);
// 这个库缺没缺配置 → null（不缺）| { fail, line }：line 是报告第一行；赛期内跳过算失败（工作流标红并开 Issue），赛期外只提示。
// 连接串用 GitHub 里已有的迁移账号（测试库 staging 环境、正式库 production-migrate 环境的 NBQ_DB_URL_*），不另设；后台账号 id 不设时自动取所有者账号（见命令行）。
// 正式库多一道开关：metrics.yml 的 WATCH_PROD_ON 是 '1'（所有者点头，方案 D3）才把连接串交给这一步。
const DB = { staging: ['测试库', 'Secret NBQ_DB_URL_STAGING（staging 环境）'], prod: ['正式库', '正式库自动发布开关（metrics.yml 的 WATCH_PROD_ON，所有者点头后打开）或 production-migrate 环境的 NBQ_DB_URL_PROD'] };
export function configGap(env, which, inSeason) {   // inSeason 也可以是一句话（如「演练要用」）：同样算失败，括号里写这句
  const d = DB[which];
  if (!d) return { fail: true, line: `❌ 没说是哪个库（NBQ_WATCH_DB=${which || '空'}，应为 staging / prod），不跑` };
  if (env.NBQ_DB_URL) return null;
  return { fail: !!inSeason, line: `${inSeason ? '❌' : '⏭️'} 跳过${d[0]}：没有 ${d[1]}（${typeof inSeason === 'string' ? inSeason : inSeason ? '赛期内跳过算失败' : '不在赛期，不算失败'}）` };
}

// ---------- 测试库演练（A3）----------
// NBQ_WATCH_REHEARSE=往年年份：抓往年官方真数据，平移到今年日期，走同一套核对 / 合并 / 发布，写测试库，量文档大小与用时。
// 只对测试库生效：正式库（或没说是哪个库）带了这个参数 → 整个跳过，不连库。不受赛期限制（赛前演练用）。
export function rehearseGate(env) {
  const y = env.NBQ_WATCH_REHEARSE;
  if (!y) return null;
  if (env.NBQ_WATCH_DB !== 'staging') return { skip: true, line: `⏭️ 跳过${env.NBQ_WATCH_DB === 'prod' ? '正式库' : '（没说是哪个库）'}：演练参数 NBQ_WATCH_REHEARSE 只对测试库生效，这一库不动` };
  return /^20\d\d$/.test(y) ? { year: y } : { error: `演练年份 ${String(y).slice(0, 20)} 不对，应为 4 位年份（如 2026）` };
}
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
// 往年正赛首日对到今年正赛首日（2026-01-18 → 2027-01-17，都是周日，差 364 天），日期和开场时间的日期部分一起平移，时间不变
export function rehearseShift(official, mainStart) {
  const md = (official?.matches || []).filter(m => m.period === 'MD' && m.date).map(m => m.date).sort()[0];
  if (!md) throw new Error('往年官方数据里没有正赛场次，没法平移');
  const days = Math.round((Date.parse(mainStart) - Date.parse(md)) / 864e5);
  const matches = official.matches.map(m => ({ ...m, date: addDays(m.date, days), session_start_iso: m.session_start_iso ? addDays(m.session_start_iso.slice(0, 10), days) + m.session_start_iso.slice(10) : m.session_start_iso }));
  return { ...official, matches, days };
}

// 官方接口查不到往年场次时（2026-12-29 实测：2024–2026 都回 No Schedules）演练用的模拟数据：约 920 场、结构同 matches.json，只量大小和跑链路
export function sampleOfficial(year) {
  const names = ['Rod Laver Arena', 'Margaret Court Arena', 'John Cain Arena', 'Kia Arena', '1573 Arena', 'Court 3', 'Court 5', 'Court 6'], ids = ['RLA', 'MCA', 'JCA', 'KIA', '1573', 'OUTER', 'OUTER', 'OUTER'];
  const matches = [];
  for (let day = 0; day < 19; day++) {
    const q = day < 4, date = addDays(`${year}-01-12`, q ? day : day + 2), count = q ? 64 : Math.max(8, 93 - 7 * (day - 4));
    for (let i = 0; i < count; i++) {
      const c = i % 8, night = !q && c < 3 && i >= count - 3, at = night ? (c === 2 ? '17:00' : '19:00') : '11:00';
      matches.push({ match_id: `S${day}-${i}`, period: q ? 'Q' : 'MD', date, court_id: 'c' + c, venue_id: ids[c], session: night ? 'Night Session' : 'Day Session', session_start_iso: `${date}T${at}:00+11:00`, not_before: null, order: (i >> 3) + 1,
        event: "Men's Singles", round: '1st Round', status: 'Scheduled', teams: [0, 1].map(k => ({ players: [{ name: `P ${day}-${i}-${k}`, ioc: 'AUS' }] })) });
    }
  }
  return { year: String(year), matches, courts: names.map((name, i) => ({ court_id: 'c' + i, name })) };
}

// ---------- 预置场次（夜场等）自动补进线上版 ----------
// preset = 候选内容的场次（docs/design/ao2027/to_content.mjs buildSessions）。只加线上没有的键、只加赛期内的，已有场次一个字不动 → { doc, added }。
// 这样候选里新增的场次（如 #1855 的夜场）不用人手粘贴：每天的自动发布（赛期外手动触发也行）顺手补上。
export function withPreset(live, preset = []) {
  const ev = live.event || {}, have = new Set((live.sessions || []).map(x => x?.key));
  const add = preset.filter(x => x?.key && !have.has(x.key) && x.key.slice(0, 10) >= ev.start && x.key.slice(0, 10) <= ev.end).map(x => ({ ...x }));
  if (!add.length) return { doc: live, added: [] };
  return { doc: { ...live, sessions: [...(live.sessions || []), ...add].sort((a, b) => a.key < b.key ? -1 : 1) }, added: add.map(x => x.key) };
}

// ---------- 命令行（metrics.yml 的 watch-sync 每天跑）----------
// 活动 / 演出 / 大卡也跟着仓库里的官方数据走（auto_events.mjs，只动自动放进去、没人手改过的）；NBQ_WATCH_PRACTICE=1 才带练习场（默认关）
// 环境变量：NBQ_DB_URL（库连接串，Secret）· NBQ_WATCH_ADMIN（可不设：后台账号 id，留审计；不设就用最近登录过的所有者账号）· NBQ_WATCH_REPORT（报告文件）· NBQ_WATCH_DRY=1（只算不写）
// NBQ_WATCH_DB=staging | prod（是哪个库，报告第一行用）· NBQ_WATCH_REHEARSE=2026（只对测试库：往年数据平移到今年演练，见上）
// 赛期外（非演练）：不抓官方，只把候选里新增的预置场次补进线上版（没有要补的就不动）。
// 退出码：0 = 发布了 / 没变化 / 不在赛期 / 暂停中 / 赛期外缺配置；2 = 护栏没过或后台有未发布草稿，需要人工；3 = 赛期内缺配置（跳过算失败）；其余 = 脚本出错
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url'; import { spawnSync } from 'node:child_process';
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const HERE = path.dirname(fileURLToPath(import.meta.url)), AO = path.join(HERE, '../../docs/design/ao2027'), say = [];
  const out = (code, ...t) => { const text = [...say, ...t].join('\n'); console.log(text); if (process.env.NBQ_WATCH_REPORT) fs.writeFileSync(process.env.NBQ_WATCH_REPORT, text + '\n'); process.exit(code) };
  const rd = (d, f) => JSON.parse(fs.readFileSync(path.join(d, f), 'utf8'));
  try {
    const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Australia/Melbourne' }), sched = rd(AO, 'daily_schedule.json');
    const t0 = Date.now(), rh = rehearseGate(process.env);
    if (rh?.skip) out(0, rh.line);
    if (rh?.error) out(3, `❌ ${rh.error}`);
    const offline = !!(rh && process.env.NBQ_WATCH_OFFLINE);   // 演练只量大小：不连库，拿仓库里的候选内容当「线上版」
    const gap = offline ? null : configGap(process.env, process.env.NBQ_WATCH_DB, rh ? '演练要用，算失败' : inWindow(today, sched));
    if (gap) out(gap.fail ? 3 : 0, gap.line);
    if (rh) say.push(`🧪 演练：${rh.year} 年官方数据平移到今年日期，${offline ? '不连库，只量大小和用时' : '只写测试库' + (process.env.NBQ_WATCH_DRY ? '（试跑，不写）' : '')}`);
    const presetOnly = !rh && !inWindow(today, sched);   // 赛期外：只补预置场次
    const hold = await (await import(pathToFileURL(path.join(HERE, '../../tools/lib/release_hold.mjs')).href)).readHold();
    if (hold.state === 'on') out(0, '发布暂停中（off_release_hold），不自动发布');
    // 1. 官方接口 → 临时目录，过和每日数据同步一样的核对（赛期外跳过）
    let official = null, courts = [];
    if (!presetOnly) {
    const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'watchsync-'));
    if (!rh) for (const f of ['matches.json', 'courts.json']) fs.copyFileSync(path.join(AO, f), path.join(tmp, f));   // 演练：往年数据输出到空目录
    const r = spawnSync(process.execPath, [path.join(AO, 'sync_matches.mjs'), rh ? rh.year : '2027', tmp], { encoding: 'utf8' });
    if (r.status !== 0) out(2, `❌ 官方场次接口读取失败：${(r.stderr || r.stdout).trim().split('\n').slice(-2).join(' / ')}`);
    const sample = rh && !fs.existsSync(path.join(tmp, 'matches.json')) ? sampleOfficial(rh.year) : null;
    if (sample) say.push(`⚠️ 官方接口没给 ${rh.year} 年场次，改用模拟数据（假名字，只验链路和大小；演练完在后台退回上一版）`);
    official = sample || rd(tmp, 'matches.json'); if (rh) official = rehearseShift(official, sched.main_draw_start);
    courts = sample ? sample.courts : rd(tmp, 'courts.json').courts || [];
    if (rh) say.push(`- 平移 ${official.days} 天，${official.matches.length} 场`);
    const { verifyMatches } = await import(pathToFileURL(path.join(AO, 'daily_sync.mjs')).href), v = verifyMatches(rd(AO, 'matches.json'), official, sched);
    if (v.problems.length) out(2, '❌ 官方场次核对不过，没有写库：', ...v.problems.map(p => '- ' + p));
    }
    const sizeLine = doc => `- 文档 ${(dbBytes(doc) / 1024).toFixed(1)}KB（目标 < 244KB，库里上限 256KB），计算用时 ${((Date.now() - t0) / 1000).toFixed(1)} 秒`;
    if (offline) { const p = planSync(rd(AO, 'content_candidate.json'), official, courts, { today }); out(p.stop ? 2 : 0, ...(p.doc ? [sizeLine(p.doc)] : [`- ${p.skip}`]), ...(p.stop || []).map(x => '- ❌ ' + x)) }
    // 2. 读库、算、写库（同一个事务；后台账号身份留审计）
    const { default: pg } = await import('pg'), db = new pg.Client({ connectionString: process.env.NBQ_DB_URL });
    await db.connect();
    try {
      await db.query('begin');
      const admin = process.env.NBQ_WATCH_ADMIN || (await db.query(`select id from admin_users where role = 'owner' and not disabled order by last_login_at desc nulls last, email limit 1`)).rows[0]?.id;
      if (!admin) out(2, '❌ 库里没有可用的所有者后台账号，发布记不到谁名下，没有写库');
      // 迁移账号（Supabase 的 postgres）切不到 nbq_admin（PG16 起建角色的人只有 ADMIN、没有 SET；12-30 运行 52674021107 / 52676946723，pg_has_role 'member' 照样是真）：
      // 试着切，切不了就回到保存点，以属主身份直接调这几个 security definer 函数；门禁只认 nbq.admin 里的后台账号，权限和审计不变
      await db.query('savepoint nbq_role');
      try { await db.query('set local role nbq_admin') } catch { await db.query('rollback to savepoint nbq_role') }
      await db.query(`select set_config('nbq.admin', $1, true)`, [String(admin)]);
      const d = (await db.query(`select admin_watch_content_draft('ao27') as d`)).rows[0].d;
      if (!d.version || !d.doc) out(2, '❌ 看球内容还没发布过首版，自动同步不发首版（先在后台发布）');
      if (d.has_draft) out(2, `❌ 后台有未发布草稿（${d.updated_by || '?'} ${d.updated_at}）：先在后台发布或丢弃，再重跑`);
      const tc = await import(pathToFileURL(path.join(AO, 'to_content.mjs')).href), events = rd(AO, 'events.json'), pre = withPreset(d.doc, tc.buildSessions());
      const au = applyAuto(pre.doc, { cards: tc.buildContent(undefined, events, '0000-00-00').cards.filter(c => c.id.startsWith('e')),
        extras: [...sched.days.flatMap(x => tc.extrasOf(events, x)), ...(process.env.NBQ_WATCH_PRACTICE === '1' ? practiceItems(rd(AO, 'practice.json'), pre.doc.players) : [])] });
      say.push(...au.lines.map(l => '- ' + l));
      const tag = [pre.added.length && `补预置场次 ${pre.added.length} 个`, au.lines.length && `活动 ${au.lines.length} 处`].filter(Boolean).join(' · ');
      let p = presetOnly ? { skip: `不在赛期（${sched.start}–${sched.end}），不抓官方` } : planSync(au.doc, official, courts, { today });
      if (p.skip && (pre.added.length || au.changed)) {   // 场次没变，只有预置场次 / 活动 / 账本要写
        const bad = [...checkContent(au.doc, { players: (d.doc.players || []).map(x => x.key), sessions: (d.doc.sessions || []).map(x => x.key) }), ...(dbBytes(au.doc) > DOC_MAX ? ['文档接近库里 256KB 上限'] : [])];
        p = { doc: au.doc, note: `${tag || '自动内容记账'}（${today}）`.slice(0, NOTE_MAX), moved: [], ...(bad.length ? { stop: bad } : {}) };
      }
      else if (p.doc && tag) p.note = `${p.note} · ${tag}`.slice(0, NOTE_MAX);
      if (p.skip) { await db.query('rollback'); out(0, `无需发布：${p.skip}${presetOnly ? '，预置场次都在' : ''}`) }
      if (au.stop.length) p.stop = [...(p.stop || []), ...au.stop];
      p.lines = diffContent(d.doc, p.doc).lines;
      say.push(...p.lines.map(l => '- ' + l));
      if (p.doc) say.push(sizeLine(p.doc));
      if (process.env.NBQ_WATCH_DRY) { await db.query('rollback'); out(p.stop ? 2 : 0, p.stop ? '❌ 护栏没过（试跑）：' : '✅ 可以发布（试跑，没写库）：', ...(p.stop || []).map(x => '- ' + x)) }
      await db.query(`select admin_watch_content_save('ao27', $1::jsonb, $2)`, [JSON.stringify(p.doc), d.version]);
      if (p.stop) { await db.query('commit'); out(2, '❌ 护栏没过，只存了草稿，没有发布（后台「看球内容」里能看到）：', ...p.stop.map(x => '- ' + x)) }
      const ver = (await db.query(`select admin_watch_content_publish('ao27', $1::jsonb, $2, $3) as v`, [JSON.stringify(p.doc), p.note, d.version])).rows[0].v;
      await db.query('commit'); out(0, `✅ 已发布看球内容 v${ver}：${p.note}${p.moved.length ? `（${p.moved.length} 场时间 / 球场有变）` : ''}`);
    } finally { await db.query('rollback').catch(() => {}); await db.end() }
  } catch (e) { out(1, `❌ 自动同步出错：${e.message}`) }
}
