// 一月看球 #13b（#1006，ADR 0028）：后台场边统计七个函数只算场边帖（scene is null），看球帖不混进来。直接以超级用户调函数。
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
const c = startCluster(); let admin;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  const again = loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20261218_watch_stat_scene.sql')); T('迁移可以重复运行', !again.length, again.slice(0, 3));
  admin = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 2 });
  const q = (s, a) => admin.query(s, a), one = async (s, a) => (await q(s, a)).rows[0];
  const U = [];
  for (const [i, ph] of ['+61400000021', '+61400000022'].entries()) U.push((await one(`insert into users(auth_id, phone_e164, nickname, utr, pact_accepted_at) values (gen_random_uuid(), $1, $2, 5, now()) returning id`, [ph, '统计' + i])).id);
  const t0 = '2026-11-10 12:00+11', F = ['melb', '2026-11-10 00:00+11', '2026-11-11 00:00+11'];
  const mk = async (scene, extra = '') => (await one(`insert into sb_posts(user_id, city, body, forever, scene, balls, replies, views, created_at, publish_at ${extra ? ', deleted_at' : ''})
    values ($1, 'melb', 'x', true, $2, 3, 2, 100, $3::timestamptz, $3::timestamptz ${extra ? ', $4::timestamptz' : ''}) returning id`, extra ? [U[0], scene, t0, extra] : [U[0], scene, t0])).id;
  const sp = await mk(null), wp = await mk('ao27'), wd = await mk('ao27', '2026-11-10 13:00+11');
  await q(`insert into sb_balls(post_id, user_id) values ($1,$2),($3,$2)`, [sp, U[1], wp]);
  await q(`insert into sb_replies(post_id, user_id, body) values ($1,$2,'好'),($3,$2,'好')`, [sp, U[1], wp]);
  await q(`insert into sb_hides(user_id, post_id, reason, created_at) values ($1,$2,'user',$4),($1,$3,'user',$4)`, [U[1], sp, wp, t0]);
  const k = await one(`select * from sb_stat_kpis($1,$2,$3)`, F);
  T('kpis：只算场边帖 1 条 1 个人 1 个网球 1 条回复 浏览 100', +k.posts === 1 && +k.posters === 1 && +k.balls === 1 && +k.replies === 1 && +k.views === 100, k);
  T('kpis：城市为空也不算看球帖', +(await one(`select posts from sb_stat_kpis(null,$1,$2)`, F.slice(1))).posts === 1);
  T('heat：只有场边帖 1 条', (await q(`select * from sb_stat_heat($1,$2,$3)`, F)).rows.reduce((a, r) => a + +r.posts, 0) === 1);
  T('choices：只算场边帖 1 条', +(await one(`select * from sb_stat_choices($1,$2,$3)`, F)).posts === 1);
  const tops = (await q(`select * from sb_stat_top_posts($1,$2,$3,10)`, F)).rows; T('top_posts：只有场边帖，长期帖仍公开', tops.length === 1 && tops[0].post_id === sp && tops[0].still_public, tops);
  const ng = await one(`select * from sb_stat_negative($1,$2,$3)`, F);
  T('negative：不感兴趣只算场边帖 1，被删只算场边帖 0', +ng.hides === 1 && +ng.hide_user === 1 && +ng.deleted === 0, ng);
  const ng2 = await one(`select * from sb_stat_negative(null,$1,$2)`, F.slice(1)); T('negative：城市为空同样', +ng2.hides === 1 && +ng2.deleted === 0, ng2);
  await q(`update sb_posts set deleted_at = $2 where id = $1`, [sp, '2026-11-10 14:00+11']);
  T('negative：场边帖被删才算 1（看球帖 wd 不算）', +(await one(`select deleted from sb_stat_negative($1,$2,$3)`, F)).deleted === 1);
  await q(`update sb_posts set deleted_at = null where id = $1`, [sp]);
  // 举报：看球帖的举报不进场边数据页
  try {
    await q(`begin; set local session_replication_role = replica; insert into reports(reporter_id, target_type, target_id, reason, source, via, created_at) values ('${U[1]}','sb_post','${sp}','harass','in_app','sideline','${t0}'),('${U[1]}','sb_post','${wp}','harass','in_app','sideline','${t0}'); commit`);   // 绕开举报触发器（它要求举报人看得到帖子）：这里只测统计口径
    T('negative：举报只算场边帖 1（带城市）', +(await one(`select reports from sb_stat_negative($1,$2,$3)`, F)).reports === 1);
    T('negative：举报只算场边帖 1（城市为空）', +(await one(`select reports from sb_stat_negative(null,$1,$2)`, F.slice(1))).reports === 1);
  } catch (e) { T('举报夹具写入', false, String(e.message).slice(0, 200)) }
  T('topics / courts 能跑', (await q(`select * from sb_stat_topics($1,$2,$3)`, F)).rows && (await q(`select * from sb_stat_courts($1,$2,$3)`, F)).rows.length === 0);
} catch (e) { fail++; console.log('FAIL 异常 ' + (e.stack || e).toString().slice(0, 800)) }
try { await admin?.end() } catch (_) { } c.stop();
console.log(`watch_stats: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
