// #136 第 5 步：推送积压模拟。真 PostgreSQL + 假的推送服务（可设延迟）。
//   问题：热门群一次通知 1000 人，发送程序每分钟跑 passes(4) 轮、每轮最多 limit(200) 条（server/notify/run.mjs、sender.mjs）。
//   要守住：① 每轮只处理最老的 200 条、按创建时间先后；② 多轮 / 多分钟后全部发完，**一条不丢、一条不重**（每个设备恰好收到 1 次）；
//   ③ 清空后再跑不会重推；④ 积压期间新来的通知排在后面，不插队；⑤ 打印每轮耗时和「按单条推送延迟推算的每轮时长」，容量结论写进 perf.md。
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
const { dispatch } = await import(pathToFileURL(path.join(DIR, 'server/notify/sender.mjs')));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
const NUSERS = 1000, LIMIT = 200;
const c = startCluster(); let pool;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  pool = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 4 });
  const q = (s, p) => pool.query(s, p), one = async (s, p) => (await q(s, p)).rows[0];
  const T0 = Date.parse('2027-03-10T03:00:00Z'), M = 60e3, H = 36e5, at = d => new Date(T0 + d).toISOString();   // 墨尔本白天，不触发夜间顺延
  const calls = []; const push = { async send(sub) { calls.push(sub.endpoint); return { status: 201 } } };
  await q(`insert into suburbs(name,postcode,centroid) values ('Brighton','3186','POINT(145 -37.9)')`);
  const V = (await one(`insert into venues(name,short_name,suburb,postcode,location,surfaces,status) values ('Brighton TC','Brighton TC','Brighton','3186','POINT(145 -37.9)','{hard}','active') returning id`)).id;
  const host = (await one(`insert into users(phone_e164,nickname,utr,pact_accepted_at,wechat_id) values ('+61400000000','Host',5,now(),'wxhost') returning id`)).id;
  const G = (await one(`insert into games(share_code,host_id,venue_id,starts_at,duration_min,game_type,capacity,utr_min,utr_max,created_at,time_set_at) values ('bk1',$1,$2,$3,90,'doubles',4,3,7,$4,$4) returning id`, [host, V, at(48 * H), at(-2 * 24 * H)])).id;
  // 批量造 1000 个用户 + 各 1 台带推送地址的手机 + 各 1 条「被批准」通知（创建时间是 1 秒的整数倍，**插入顺序与创建顺序故意打乱**：(i×7919)%1000 是 0..999 的排列，别让堆表物理顺序碰巧有序）。已知局限（复核 + 实测）：把 sender 的 `order by created_at, id` 删掉，这条测试仍绿——大概率是库里现有索引让扫描恰好按 created_at 出，不是测试没区分；所以本测试守的是「行为按创建先后」，不声称守住这条 order by 子句本身）
  await q(`insert into users(phone_e164,nickname,utr,pact_accepted_at,wechat_id) select '+6141' || lpad(i::text, 7, '0'), 'u' || i, 5, now(), 'wxu' || i from generate_series(1, ${NUSERS}) i`);
  await q(`insert into user_devices(user_id,platform,push_endpoint,push_p256dh,push_auth,last_active_at) select u.id, 'mobile', 'bk' || substr(u.nickname, 2), 'p', 'a', null from users u where u.nickname like 'u%' and u.nickname <> 'Host'`);
  await q(`insert into notifications(user_id,kind,game_id,created_at) select u.id, 'approved', $1, $2::timestamptz + ((substr(u.nickname, 2)::int * 7919) % ${NUSERS}) * interval '1 second' from users u where u.nickname like 'u%' and u.nickname <> 'Host'`, [G, at(-H)]);
  const pending = async () => (await one(`select count(*)::int n from notifications where pushed_at is null`)).n;
  T(`造数：${NUSERS} 条待发通知`, (await pending()) === NUSERS, await pending());

  const now = T0, rank = ep => (Number(ep.slice(2)) * 7919) % NUSERS;   // 该设备那条通知的「新旧名次」：0 最老
  const times = []; const pass1 = async () => { const t = Date.now(), s = await dispatch(pool, { push, now }); times.push(Date.now() - t); return s };
  // ① 第 1 轮：只处理最老的 LIMIT 条
  let s = await pass1();
  T(`第 1 轮：只处理 ${LIMIT} 条（delivered ${LIMIT}，其余 ${NUSERS - LIMIT} 条还在队列里）`, s.delivered === LIMIT && (await pending()) === NUSERS - LIMIT, [s, await pending()]);
  T('第 1 轮：发出去的是最老的 200 条（按创建时间），一台一次', calls.length === LIMIT && calls.every(ep => rank(ep) < LIMIT) && new Set(calls).size === LIMIT, [calls.length, Math.max(...calls.map(rank))]);
  // ④ 积压期间来了一条新通知（最新）：排在所有积压之后，不插队
  const fresh = (await one(`insert into users(phone_e164,nickname,utr,pact_accepted_at,wechat_id) values ('+61499999999','fresh',5,now(),'wxfresh') returning id`)).id;
  await q(`insert into user_devices(user_id,platform,push_endpoint,push_p256dh,push_auth) values ($1,'mobile','bkfresh','p','a')`, [fresh]);
  await q(`insert into notifications(user_id,kind,game_id,created_at) values ($1,'approved',$2,$3)`, [fresh, G, at(-1000)]);
  // ② 第 2–4 轮（= 一分钟里 passes=4）
  for (let i = 2; i <= 4; i++) await pass1();
  T('一分钟（4 轮）名义上限 800 条：积压 1000 + 新来 1 → 还剩 201，没有一条重推', calls.length === 4 * LIMIT && new Set(calls).size === calls.length && (await pending()) === NUSERS + 1 - 4 * LIMIT, [calls.length, new Set(calls).size, await pending()]);
  T('新来的那条没有插队（前 800 条里没有 bkfresh）', !calls.includes('bkfresh'));
  // 下一分钟：再 2 轮发完（201 条 = 200 + 1）
  await pass1(); s = await pass1();
  T('第 6 轮清空：1001 条全部发完，每个设备恰好 1 次，一条不丢', (await pending()) === 0 && calls.length === NUSERS + 1 && new Set(calls).size === NUSERS + 1 && calls[calls.length - 1] === 'bkfresh', [await pending(), calls.length, new Set(calls).size]);
  T('全程每条通知只有 1 条投递记录（没有重复投递）', (await one(`select count(*)::int n from (select notification_id from notification_deliveries group by 1 having count(*) > 1) x`)).n === 0);
  const before = calls.length; s = await pass1();
  T('③ 清空后再跑：什么也不发', s.delivered === 0 && calls.length === before, s);
  // ⑤ 容量推算
  const per = times.slice(0, 6), avg = per.reduce((a, b) => a + b, 0) / per.length;
  console.log(`INFO 假推送下每轮 ${LIMIT} 条平均 ${avg.toFixed(0)} ms；每分钟名义上限 ${4 * LIMIT} 条（4 轮 × ${LIMIT}）`);
  for (const ms of [50, 150, 300]) console.log(`INFO 单条推送 ${ms} ms 时：每轮 ${(LIMIT * ms / 1000).toFixed(0)} s，4 轮 ${(4 * LIMIT * ms / 1000).toFixed(0)} s + 3 个轮间隔 45 s = ${(4 * LIMIT * ms / 1000 + 45).toFixed(0)} s（run.mjs：passes=4、gapMs=15000；超过 60 s 就会和下一分钟的任务重叠，靠 for update skip locked 不重发）`);
} catch (e) { fail++; console.log('FAIL 异常', e.stack || e.message) }
finally { try { await pool?.end() } catch (_) { } c.stop() }
console.log(`notify_backlog: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
