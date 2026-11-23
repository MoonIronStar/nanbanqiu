// 每日球局海报 · 发送程序这一段（ADR 0018 拆分 PR 2，server/notify/digest.mjs）：真实 PostgreSQL。
//   查什么：当地时间换算（夏令时）；开关默认关；9:00 前不拍、9:00–10:00 拍一次且幂等、10:00 后不补；9:45 提醒只发 owner、每天一次、已出图不提醒；出错只记代码、不影响别的城市。
//   查不到什么：出图和存放（PR 3 / 5）；真的 Worker 每分钟调用（runNotify 接线只查开关）。
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
const { runDigest, localNow, parseResult, snapKey, resultKey } = await import(pathToFileURL(path.join(DIR, 'server/notify/digest.mjs')));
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
  const rows = async () => (await q(`select status from digests where city = 'melb' and for_date = $1`, [tomorrow])).rows;

  let r = await runDigest(pool, { now: at(9, 0), mail, env: {}, log: quiet }); T('开关默认关：什么都不做', r.skipped_all === 'digest_disabled' && !(await rows()).length, r);
  r = await runDigest(pool, { now: at(8, 59), mail, env: ENV, log: quiet }); T('8:59 不拍', r.snapshots === 0 && !(await rows()).length, r);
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
  // ③ R2 交接（PR 5a）：假桶 {head,get,put}
  { const store = new Map(), bucket = { head: async k => store.has(k) ? { key: k } : null, get: async k => store.has(k) ? { text: async () => store.get(k) } : null, put: async (k, v) => { store.set(k, v) } };
    const E = { ...ENV, DIGESTS: bucket }, st = async () => (await rows())[0]; const rr = async () => await one(`select status, files, error, mailed_at from digests where city = 'melb' and for_date = $1`, [tomorrow]);
    await q(`delete from digests`);
    r = await runDigest(pool, { now: at(9, 0), mail, env: E, log: quiet }); T('9:00 拍快照 + 写进 R2（键 = digests/城市/日期/snapshot.json，内容 = 快照）', r.snapshots === 1 && r.r2_put === 1 && JSON.parse(store.get(snapKey('melb', tomorrow))).for_date === tomorrow, [r, [...store.keys()]]);
    r = await runDigest(pool, { now: at(9, 1), mail, env: E, log: quiet }); T('已有不覆盖、不重复写', !r.r2_put && store.size === 1, r);
    store.delete(snapKey('melb', tomorrow)); r = await runDigest(pool, { now: at(9, 2), mail, env: E, log: quiet }); T('R2 里快照丢了 → 下一分钟补写', r.r2_put === 1, r);
    store.set(resultKey('melb', tomorrow), '{坏的'); r = await runDigest(pool, { now: at(9, 8), mail, env: E, log: quiet }); T('结果清单不是合法 JSON → 忽略，状态不变', !r.r2_result && (await st()).status === 'snapshot', r);
    for (const bad of [{ status: 'snapshot', files: ['a.png'] }, { status: 'rendered', files: [] }, { status: 'rendered', files: ['../x.png'] }, { status: 'rendered', files: ['a b.png'] }, { status: 'rendered', files: Array(19).fill('a.png') }, { status: 'failed' }, { status: 'mailed' }]) T('非法结果清单被拒：' + JSON.stringify(bad).slice(0, 40), parseResult(JSON.stringify(bad)) === null);
    store.set(resultKey('melb', tomorrow), JSON.stringify({ status: 'failed', error: 'render_error' })); r = await runDigest(pool, { now: at(9, 9), mail, env: E, log: quiet }); T('failed + 错误码 → 状态 failed', r.r2_result === 1 && (await rr()).status === 'failed' && (await rr()).error === 'render_error', await rr());
    r = await runDigest(pool, { now: at(9, 10), mail, env: E, log: quiet }); T('同一份 failed 不反复写', !r.r2_result, r);
    store.set(resultKey('melb', tomorrow), JSON.stringify({ status: 'rendered', files: ['melb/2026/a.png', 'b.jpg'] })); r = await runDigest(pool, { now: at(9, 11), mail, env: E, log: quiet }); const x = await rr(); T('重出图成功 → rendered，带文件清单，清掉错误码', r.r2_result === 1 && x.status === 'rendered' && x.files.length === 2 && x.error === null, x);
    store.set(resultKey('melb', tomorrow), JSON.stringify({ status: 'mailed', files: ['melb/2026/a.png'] })); r = await runDigest(pool, { now: at(9, 12), mail, env: E, log: quiet }); const y = await rr(); T('mailed → 记发信时间', r.r2_result === 1 && y.status === 'mailed' && y.mailed_at, y);
    store.set(resultKey('melb', tomorrow), JSON.stringify({ status: 'failed', error: 'late' })); r = await runDigest(pool, { now: at(9, 13), mail, env: E, log: quiet }); T('已 mailed 后迟到的 failed / 旧结果不能退回', !r.r2_result && (await rr()).status === 'mailed', await rr());
    await q(`delete from digests`); store.clear(); r = await runDigest(pool, { now: at(9, 0), mail, env: { ...ENV, DIGESTS: { head: async () => { throw new Error('r2 down') }, get: async () => null, put: async () => { } } }, log: quiet }); T('R2 不可用：只计错误，快照照拍、不影响别的城市', r.snapshots === 1 && r.errors === 1, r);
    await q(`delete from digests`); r = await runDigest(pool, { now: at(18, 0), mail, env: E, log: quiet }); T('没有绑定 / 18:00 后不碰 R2', !r.r2_put, r); }
  // 接线：runNotify 只在 DIGEST_ENABLED=1 时调用
  const { runNotify } = await import(pathToFileURL(path.join(DIR, 'server/notify/run.mjs')));
  const connect = async () => (await pool.connect());
  r = await runNotify({ RESEND_KEY: 'k' }, { connect, fetch: async () => ({ status: 200 }), passes: 1, log: quiet }); T('runNotify：没开关 → 结果里没有 digest', r.digest === undefined, r);
  r = await runNotify({ RESEND_KEY: 'k', DIGEST_ENABLED: '1' }, { connect, fetch: async () => ({ status: 200 }), passes: 1, log: quiet, now: () => at(9, 7) }); T('runNotify：开了 → 带上 digest 结果', r.digest && typeof r.digest.snapshots === 'number', r);
} finally { await admin?.end().catch(() => { }); c.stop?.() }
console.log(`digest_run: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
