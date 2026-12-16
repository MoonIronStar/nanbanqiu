// 每日球局海报 · 发送程序这一段（ADR 0018 拆分 PR 2，server/notify/digest.mjs）：真实 PostgreSQL。
//   查什么：当地时间换算（夏令时）；开关默认关；9:00 前不拍、9:00–10:00 拍一次且幂等、10:00 后不补；9:45 提醒只发 owner、每天一次、已出图不提醒；出错只记代码、不影响别的城市。
//   查不到什么：出图和存放（PR 3 / 5）；真的 Worker 每分钟调用（runNotify 接线只查开关）。
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
const { runDigest, localNow, parseResult, digestKey, digestWindow, weekMonday } = await import(pathToFileURL(path.join(DIR, 'server/notify/digest.mjs')));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
const quiet = { error() { }, info() { } };

// 时间换算：冬令时（+10）和夏令时（+11）；跨午夜；「明天」跨月
{ const a = localNow(Date.parse('2026-07-01T23:05:00Z'), 'Australia/Melbourne'), b = localNow(Date.parse('2026-12-31T22:05:00Z'), 'Australia/Melbourne'), d = localNow(Date.parse('2026-11-30T22:00:00Z'), 'Australia/Melbourne');
  T('冬令时 7 月 2 日 9:05（UTC+10）', a.today === '2026-07-02' && a.tomorrow === '2026-07-03' && a.minutes === 545, a);
  T('夏令时 1 月 1 日 9:05（UTC+11）；明天跨月 / 跨年', b.today === '2027-01-01' && b.tomorrow === '2027-01-02' && b.minutes === 545, b);
  T('UTC 11 月 30 日 22:00 = 墨尔本 12 月 1 日 9:00，明天 12 月 2 日', d.today === '2026-12-01' && d.tomorrow === '2026-12-02' && d.minutes === 540, d); }

const c = startCluster(); let admin;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  admin = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 3 }); admin.on('error', () => { });
  await admin.query(`create role nbq_api login in role nbq_user, nbq_service`);
  const pool = { connect: async () => { const cl = new pg.Client({ host: c.host, port: c.port, user: 'nbq_api', database: 'nbq' }); await cl.connect(); cl.release = () => cl.end().catch(() => { }); return cl } };
  const q = (s, p) => admin.query(s, p), one = async (s, p) => (await q(s, p)).rows[0];
  await q(`insert into admin_users(email,name,role,password_hash,totp_secret) values ('owner@t.test','甲','owner','x','x'), ('op@t.test','乙','operator','x','x'), ('off@t.test','丙','owner','x','x')`);
  await q(`update admin_users set disabled = true where email = 'off@t.test'`);
  const sent = []; const mail = { send: async m => { sent.push(m) } };
  const ENV = { DIGEST_ENABLED: '1' };
  // 真实当前时刻对应的墨尔本某个钟点（digest_snapshot 用库里的 now() 校验日期，所以测试时刻必须落在「今天」）
  const at = (h, m) => { const day = localNow(Date.now(), 'Australia/Melbourne').today; for (const off of [10, 11]) { const t = Date.parse(`${day}T00:00:00Z`) + ((h - off) * 60 + m) * 60000; const l = localNow(t, 'Australia/Melbourne'); if (l.today === day && l.minutes === h * 60 + m) return t } throw new Error('no time') };
  const tomorrow = localNow(Date.now(), 'Australia/Melbourne').tomorrow;
  const rows = async () => (await q(`select status from digests where city = 'melb' and kind = 'day' and for_date = $1`, [tomorrow])).rows;

  let r = await runDigest(pool, { now: at(9, 0), mail, env: {}, log: quiet }); T('开关默认关：什么都不做', r.skipped_all === 'digest_disabled' && !(await rows()).length, r);
  r = await runDigest(pool, { now: at(8, 59), mail, env: ENV, log: quiet }); T('8:59 不拍', r.snapshots === 0 && !(await rows()).length, r);
  { const w = digestWindow({ DIGEST_SNAP_TIME: '22:30' }), d = digestWindow({}), bad = digestWindow({ DIGEST_SNAP_TIME: 'abc' });
    T('DIGEST_SNAP_TIME=22:30：22:30–23:30 拍、23:15 起提醒、24:00 止；不设 / 乱填 = 9:00', w.SNAP_FROM === 1350 && w.SNAP_TO === 1410 && w.REMIND_FROM === 1395 && w.REMIND_TO === 1440 && d.h === 9 && bad.h === 9 && d.REMIND_TO === 720, [w, d, bad]);
    const E22 = { ...ENV, DIGEST_SNAP_TIME: '22:30' };
    r = await runDigest(pool, { now: at(9, 0), mail, env: E22, log: quiet }); T('设 22:30：9:00 不拍', r.snapshots === 0 && !(await rows()).length, r);
    r = await runDigest(pool, { now: at(22, 30), mail, env: E22, log: quiet }); T('设 22:30：22:30 拍「明天」的快照', r.snapshots === 1 && (await rows()).length === 1, r);
    await q(`delete from digests; delete from ops_heartbeats where name like 'digest_remind:%'`); }
  r = await runDigest(pool, { now: at(9, 0), mail, env: ENV, log: quiet }); T('9:00 拍一份（0 局也拍）', r.snapshots === 1 && (await rows()).length === 1 && (await rows())[0].status === 'snapshot', r);
  r = await runDigest(pool, { now: at(9, 1), mail, env: ENV, log: quiet }); T('9:01 再跑：已有，不重复拍', r.snapshots === 0 && (await rows()).length === 1, r);
  T('9:45 前不提醒', sent.length === 0);
  r = await runDigest(pool, { now: at(9, 45), mail, env: ENV, log: quiet }); T('9:45 还没出图 → 只发给正常的 owner（不发运营、不发停用的）', r.reminders === 1 && sent.length === 1 && sent[0].to === 'owner@t.test' && /还没出图/.test(sent[0].subject), [r, sent]);
  r = await runDigest(pool, { now: at(9, 46), mail, env: ENV, log: quiet }); T('9:46 不重复提醒', r.reminders === 0 && sent.length === 1, r);
  await q(`delete from ops_heartbeats where name like 'digest_remind:%'`); await q(`select digest_set_result('melb', $1, 'rendered', '["a/1.png"]')`, [tomorrow]);
  r = await runDigest(pool, { now: at(9, 50), mail, env: ENV, log: quiet }); T('已出图 → 不提醒', r.reminders === 0 && sent.length === 1, r);
  await q(`select digest_set_result('melb', $1, 'failed', null, 'render_error')`, [tomorrow]);
  r = await runDigest(pool, { now: at(9, 50), mail, env: ENV, log: quiet }); T('出图失败 → 提醒（写明失败）', r.reminders === 1 && /出图失败/.test(sent[1].subject), [r, sent]);
  await q(`delete from digests; delete from ops_heartbeats where name like 'digest_remind:%'`);
  r = await runDigest(pool, { now: at(10, 0), mail, env: ENV, log: quiet }); T('10:00 起不再补拍；但 9:45 后没快照照样提醒「没有拍成」', r.snapshots === 0 && r.reminders === 1 && /没有拍成/.test(sent[2].subject) && !(await rows()).length, [r, sent[2]]);
  r = await runDigest(pool, { now: at(12, 0), mail, env: ENV, log: quiet }); T('中午 12:00 起不再提醒', r.reminders === 0 && sent.length === 3, r);
  let lg = ''; r = await runDigest(pool, { now: at(9, 5), mail, env: { ...ENV, DIGEST_CITIES: 'nope,melb' }, log: { error: (...a) => { lg += a.join(' ') } } }); T('未知城市跳过，不影响 melb', r.snapshots === 1 && r.errors === 0, r);
  // ---- PR 5：R2 交接（内存假桶）：快照写进 R2、读结果清单更新 digests ----
  await q(`delete from digests; delete from ops_heartbeats where name like 'digest_remind:%'`);
  const mem = new Map(); const store = { head: async k => mem.has(k), get: async k => mem.get(k) ?? null, put: async (k, v) => { mem.set(k, v) } };
  const E2 = { ...ENV, DIGEST_PREFIX: 'staging/' }, sk = digestKey('staging/', 'snapshots', 'melb', tomorrow), rk = digestKey('staging/', 'results', 'melb', tomorrow);
  T('键 = 前缀/类别/城市/日期.json', sk === `staging/snapshots/melb/${tomorrow}.json`);
  T('清单校验：rendered 要 1–18 个合法键；坏键 / 路径穿越 / 未知状态 / 坏 JSON 一律不认', !!parseResult('{"status":"rendered","files":["posters/a.jpg"]}') && !parseResult('{"status":"rendered","files":[]}') && !parseResult('{"status":"rendered","files":["../x"]}') && !parseResult('{"status":"rendered","files":["a b"]}') && !parseResult('{"status":"done"}') && !parseResult('x') && !parseResult(`{"status":"rendered","files":${JSON.stringify(Array(19).fill('a'))}}`) && parseResult('{"status":"failed"}').error === 'render_failed');
  r = await runDigest(pool, { now: at(9, 0), mail, env: E2, log: quiet, store }); T('9:00 拍快照后当场写进 R2（带前缀），内容 = 数据库里的快照', r.snapshots === 1 && mem.has(sk) && JSON.parse(mem.get(sk)).for_date === tomorrow && JSON.parse(mem.get(sk)).games.length === 0, [r, [...mem.keys()]]);
  mem.delete(sk); r = await runDigest(pool, { now: at(9, 1), mail, env: E2, log: quiet, store }); T('R2 里丢了会补写（不重拍）', r.snapshots === 0 && mem.has(sk), r);
  r = await runDigest(pool, { now: at(9, 2), mail, env: E2, log: quiet, store }); T('没有结果清单：状态不变', (await rows())[0].status === 'snapshot' && r.errors === 0, r);
  mem.set(rk, JSON.stringify({ status: 'rendered', files: [`staging/posters/melb/${tomorrow}/timetable-dark.jpg`] }));
  await runDigest(pool, { now: at(9, 8), mail, env: E2, log: quiet, store }); let d = await one(`select status, files, rendered_at from digests where kind = 'day' and for_date = $1`, [tomorrow]); T('清单 rendered → 状态 rendered、文件键写入', d.status === 'rendered' && d.files[0].endsWith('timetable-dark.jpg') && d.rendered_at, d);
  mem.set(rk, JSON.stringify({ status: 'mailed', files: ['posters/a.jpg', 'posters/b.jpg'] }));
  await runDigest(pool, { now: at(9, 9), mail, env: E2, log: quiet, store }); d = await one(`select status, files, mailed_at from digests where kind = 'day' and for_date = $1`, [tomorrow]); T('清单 mailed → 状态 mailed、mailed_at 有值', d.status === 'mailed' && d.files.length === 2 && d.mailed_at, d);
  mem.set(rk, JSON.stringify({ status: 'rendered', files: ['x.jpg'] }));
  await runDigest(pool, { now: at(9, 10), mail, env: E2, log: quiet, store }); T('过期的 rendered 不能把 mailed 退回去', (await rows())[0].status === 'mailed');
  mem.set(rk, '{坏的'); r = await runDigest(pool, { now: at(9, 11), mail, env: E2, log: quiet, store }); T('清单是坏 JSON：忽略，不报错', r.errors === 0 && (await rows())[0].status === 'mailed', r);
  await q(`update digests set status = 'snapshot', files = '[]' where kind = 'day'`); mem.set(rk, JSON.stringify({ status: 'failed', error: 'x'.repeat(500) }));
  await runDigest(pool, { now: at(9, 12), mail, env: E2, log: quiet, store }); d = await one(`select status, error from digests where kind = 'day' and for_date = $1`, [tomorrow]); T('清单 failed → 状态 failed，错误码截到 200 字', d.status === 'failed' && d.error.length === 200, d);
  const bad = { head: async () => { throw new Error('r2 down') }, get: async () => null, put: async () => { } };
  r = await runDigest(pool, { now: at(9, 13), mail, env: E2, log: quiet, store: bad }); T('R2 出错：日版、周版各记一次错，不影响主流程', r.errors === 2, r);
  mem.clear(); await runDigest(pool, { now: at(9, 14), mail, env: ENV, log: quiet, store }); T('没配前缀：键不带前缀（正式库）', mem.has(`snapshots/melb/${tomorrow}.json`), [...mem.keys()]);
  // ---- 每周球局海报（Issue #1485）：同窗口多拍一份「明天所在周」的周快照，R2 键带 week-，结果清单只更新周行 ----
  await q(`delete from digests; delete from ops_heartbeats where name like 'digest_remind:%'`); mem.clear();
  { const mon = weekMonday(tomorrow), wr = async () => (await q(`select status, kind from digests where city = 'melb' and kind = 'week' and for_date = $1`, [mon])).rows, wk = digestKey('', 'snapshots', 'melb', mon, 'week'), wres = digestKey('', 'results', 'melb', mon, 'week');
    T('weekMonday：周一 / 周日 / 周三都落回当周周一', weekMonday('2026-12-14') === '2026-12-14' && weekMonday('2026-12-20') === '2026-12-14' && weekMonday('2026-12-16') === '2026-12-14' && weekMonday('2026-12-21') === '2026-12-21');
    T('周版键 = week-<周一>.json；日版键不变', wk === `snapshots/melb/week-${mon}.json` && digestKey('', 'results', 'melb', mon) === `results/melb/${mon}.json`);
    r = await runDigest(pool, { now: at(8, 59), mail, env: ENV, log: quiet, store }); T('9:00 前周快照也不拍', r.week_snapshots === 0 && !(await wr()).length, r);
    r = await runDigest(pool, { now: at(9, 0), mail, env: ENV, log: quiet, store }); T('9:00 同窗口：日快照 + 周快照各一份，周行 for_date = 周一', r.snapshots === 1 && r.week_snapshots === 1 && (await wr()).length === 1 && (await rows()).length === 1, r);
    T('周快照写进 R2（week- 键），内容带 kind=week、week_end = 周一+6', mem.has(wk) && JSON.parse(mem.get(wk)).kind === 'week' && JSON.parse(mem.get(wk)).for_date === mon && JSON.parse(mem.get(wk)).week_end === new Date(Date.parse(mon) + 6 * 86400000).toISOString().slice(0, 10), mem.get(wk));
    r = await runDigest(pool, { now: at(9, 1), mail, env: ENV, log: quiet, store }); T('再跑不重复拍周快照', r.week_snapshots === 0 && (await wr()).length === 1, r);
    mem.set(wres, JSON.stringify({ status: 'mailed', files: [`posters/melb/week-${mon}/treasure_map-paper.jpg`] }));
    await runDigest(pool, { now: at(9, 2), mail, env: ENV, log: quiet, store }); T('周结果 mailed → 只更新周行，日行不动', (await wr())[0].status === 'mailed' && (await rows())[0].status === 'snapshot', [await wr(), await rows()]);
    const n = sent.length; r = await runDigest(pool, { now: at(9, 50), mail, env: ENV, log: quiet, store }); T('周版不触发提醒邮件（日版没出图那条照旧）', r.reminders === 1 && sent.length === n + 1, [r, sent.length, n]); }
  // 接线：runNotify 只在 DIGEST_ENABLED=1 时调用
  const { runNotify } = await import(pathToFileURL(path.join(DIR, 'server/notify/run.mjs')));
  const connect = async () => (await pool.connect());
  r = await runNotify({ RESEND_KEY: 'k' }, { connect, fetch: async () => ({ status: 200 }), passes: 1, log: quiet }); T('runNotify：没开关 → 结果里没有 digest', r.digest === undefined, r);
  r = await runNotify({ RESEND_KEY: 'k', DIGEST_ENABLED: '1' }, { connect, fetch: async () => ({ status: 200 }), passes: 1, log: quiet, now: () => at(9, 7) }); T('runNotify：开了 → 带上 digest 结果', r.digest && typeof r.digest.snapshots === 'number', r);
} finally { await admin?.end().catch(() => { }); c.stop?.() }
console.log(`digest_run: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
