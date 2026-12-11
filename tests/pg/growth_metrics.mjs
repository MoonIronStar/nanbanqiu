// 手帐指标查询 tools/growth_metrics.sql（#992 移交 PR-8）：口径逐条对数、只读事务里能跑。
import { createRequire } from 'module'; import path from 'path'; import fs from 'fs'; import { fileURLToPath } from 'url';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
const c = startCluster(); let pool;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  pool = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 2 });
  const q = (s, p) => pool.query(s, p), one = async (s, p) => Object.values((await q(s, p)).rows[0])[0];
  const SQL = fs.readFileSync(path.join(DIR, 'tools/growth_metrics.sql'), 'utf8');
  const run = async () => { const cl = await pool.connect(); try { await cl.query('begin read only'); const r = await cl.query(SQL); await cl.query('commit'); return r.rows } finally { cl.release() } };
  const nums = async () => (await run()).map(r => `${r.分子}/${r.分母}`).join(' ');
  T('空库：六行都是 0/0，百分比为空', await nums() === '0/0 0/0 0/0 0/0 0/0 0/0' && (await run()).every(r => r.百分比 === null), await run());

  const id = n => '00000000-0000-0000-0000-' + String(n).padStart(12, '0'), [A, B, C, X] = [1, 2, 3, 4].map(id);
  for (const u of [A, B, C, X]) await q(`insert into users(id,phone_e164,nickname,utr) values ($1,$2,'u',5)`, [u, '+6140000' + u.slice(-4)]);
  await q('insert into internal_users(user_id) values ($1)', [X]);
  const V = await one(`insert into venues(name,short_name,location) values ('Royal Park Tennis','Royal Park','POINT(144.9 -37.8)') returning id`);
  const mk = async (days, users) => { const g = await one(`insert into games(share_code,game_type,capacity,utr_min,utr_max,host_id,venue_id,starts_at,duration_min) values (substr(md5(random()::text),1,8),'doubles',4,1,16,$1,$2,now() - make_interval(days => $3, hours => 2),60) returning id`, [users[0], V, days]);
    for (const u of users) await q(`insert into game_participants(game_id,user_id,status) values ($1,$2,'approved') on conflict (game_id,user_id) do update set status = 'approved'`, [g, u]); return g };
  const g1 = await mk(10, [A, B, C, X]);   // 在窗口里：A B C 三人次（X 是内部账号）
  await mk(3, [A, B]); await mk(40, [A, B]);   // 太近 / 太久，不算
  const log = async (u, g, ago, extra = '') => one(`insert into growth_logs(user_id,game_id,played_on,created_at,updated_at) values ($1,$2,current_date,now() - make_interval(days => $3),now() - make_interval(days => $3)) returning id`, [u, g, ago]);
  const note = (u, l, ago) => q(`insert into growth_notes(log_id,user_id,pos,kind,body,created_at) values ($1,$2,1,'good','x',now() - make_interval(days => $3))`, [l, u, ago]);
  const lA = await log(A, g1, 20); await note(A, lA, 20);                 // A：记了、写了笔记，第一次动笔 20 天前
  await log(A, null, 11);                                                  // A 第 10 天又记一条 → 第 2 周还在写
  const lB = await log(B, g1, 9);                                          // B：记了没写笔记；动笔不满 14 天，不进第 5 项分母
  const lX = await log(X, g1, 30); await note(X, lX, 30);                  // 内部账号
  await q('insert into growth_opens(user_id) values ($1),($2),($3)', [A, C, X]);   // A 写过、C 打开了没写、X 内部
  await q(`insert into game_feel(game_id,user_id,closed_at) values ($1,$2,now()),($1,$3,null),($1,$4,now())`, [g1, A, B, X]);
  T('逐项对数：记了 2/3、笔记 1/3、反馈 1/3、记过的人 2/3、第 2 周 1/1、打开后写过 1/2', await nums() === '2/3 1/3 1/3 2/3 1/1 1/2', await nums());
  T('百分比', String((await run())[0].百分比) === '66.7');

  const lC = await log(C, null, 30), lC2 = await log(C, null, 28);          // C 只在第 1 周又写过（第 3 天），第 2 周没写
  T('第 2 周：只在第 1 周又写过的进分母不进分子', (await nums()).endsWith(' 3/3 1/2 2/2'), await nums());
  await q('delete from growth_logs where id = any($1)', [[lC, lC2]]);

  // 系统带入、没动过的（auto）不算「记了」，也不算「自己写过」
  await q('update growth_logs set auto = true where id = $1', [lB]);
  await q('insert into growth_opens(user_id) values ($1)', [B]);
  T('带入没动过的不算记了、不算记过的人、打开了也算没写过', await nums() === '1/3 1/3 1/3 1/3 1/1 1/3', await nums());

  await mk(12, [A, X]);   // A 在窗口里打了两场：人次 +1，人数不变（一个人的局不算打过，搭一个内部账号）
  T('第 4 项按人去重：人次变 4，打过球的人还是 3', await nums() === '1/4 1/4 1/4 1/3 1/1 1/3', await nums());
  await log(C, null, 40); await log(C, null, 25);   // C 下一次动笔在第 15 天
  T('第 2 周上界：第 15 天才又写的进分母不进分子', await nums() === '1/4 1/4 1/4 2/3 1/2 2/3', await nums());
  const [D, E] = [5, 6].map(id);
  for (const u of [D, E]) await q(`insert into users(id,phone_e164,nickname,utr) values ($1,$2,'u',5)`, [u, '+6140000' + u.slice(-4)]);
  await note(D, await log(D, null, 40), 30);   // D 第 10 天只添了一句笔记
  T('第 2 周：只写笔记也算动笔', await nums() === '1/4 1/4 1/4 2/3 2/3 2/3', await nums());
  const lE = await log(E, null, 40); await note(E, lE, 40);
  await q(`insert into growth_insights(note_id,user_id,said_on,body,created_at) select id,user_id,current_date,'y',now() - interval '30 days' from growth_notes where log_id = $1`, [lE]);   // E 第 10 天只补了一条体会
  T('第 2 周：只写体会也算动笔', await nums() === '1/4 1/4 1/4 2/3 3/4 2/3', await nums());
} catch (e) { fail++; console.log('FAIL 异常 ' + e.stack) } finally { await pool?.end(); c.stop() }
console.log(`growth_metrics: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
