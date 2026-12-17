// 一月看球 #13b（#1006，ADR 0028）：场边后台统计不把看球帖（scene 非空）算进去。
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const c = startCluster(); let pool;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  const again = loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20261219_watch_stats_filter.sql')); T('迁移可以重复运行', !again.length, again.slice(0, 3));
  pool = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 2 });
  const q = (s, p) => pool.query(s, p), one = async (s, p) => (await q(s, p)).rows[0];
  const U = (await one(`insert into users(nickname, phone_e164, utr, gender) values ('A','+61400009901',5,'m') returning id`)).id, W = (await one(`insert into users(nickname, phone_e164, utr, gender) values ('B','+61400009902',5,'m') returning id`)).id;
  await q(`insert into suburbs(name,postcode,centroid) values ('Kooyong','3144','POINT(145.03 -37.84)') on conflict do nothing`);
  const X = (await one(`insert into users(nickname, phone_e164, utr, gender) values ('C','+61400009903',5,'m') returning id`)).id;
  const V = (await one(`insert into venues(name,short_name,suburb,postcode,location,surfaces,status) values ('Kooyong Lawn Tennis Club','Kooyong','Kooyong','3144','POINT(145.03 -37.84)','{grass}','active') returning id`)).id;
  const post = async (uid, scene, o = {}) => (await one(`insert into sb_posts(user_id, city, body, forever, scene, venue_id, views, balls, replies, photo_count, deleted_at) values ($1,'melb','x',true,$2,$3,$4,$5,$6,1,$7) returning id`, [uid, scene, o.venue ? V : null, o.views ?? 10, o.balls ?? 2, o.replies ?? 1, o.deleted ?? null])).id;
  const f1 = await post(U, null, { venue: true }), w1 = await post(W, 'ao27', { venue: true, views: 999, balls: 9, replies: 9 }), w2 = await post(W, 'ao27', { deleted: new Date() });
  await q(`insert into sb_balls(post_id, user_id) values ($1,$2),($3,$2)`, [f1, W, w1]); await q(`insert into sb_replies(post_id, user_id, body) values ($1,$2,'r'),($3,$2,'r')`, [f1, W, w1]);
  await q(`insert into sb_hides(user_id, post_id, reason) values ($1,$2,'user'),($1,$3,'user')`, [X, f1, w1]);
  await q(`insert into reports(reporter_id, target_type, target_id, reason, source, via) values ($1,'sb_post',$2,'other','in_app','sideline')`, [W, f1]); await q(`insert into reports(reporter_id, target_type, target_id, reason, source, via) values ($1,'sb_post',$2,'other','in_app','sideline')`, [U, w1]);
  const F = ['melb', new Date(Date.now() - 864e5), new Date(Date.now() + 864e5)], N = [null, F[1], F[2]];
  for (const [label, a] of [['按城市', F], ['全部城市', N]]) {
    const k = await one(`select * from sb_stat_kpis($1,$2,$3)`, a); T(`${label} kpis：只数场边帖`, +k.posts === 1 && +k.posters === 1 && +k.balls === 1 && +k.replies === 1 && +k.views === 10, k);
    const t = (await q(`select * from sb_stat_top_posts($1,$2,$3,10)`, a)).rows; T(`${label} 热帖：不含看球帖`, t.length === 1 && t[0].post_id === f1, t.map(x => x.post_id));
    const co = (await q(`select * from sb_stat_courts($1,$2,$3)`, a)).rows; T(`${label} 球场：只数场边帖`, co.length === 1 && +co[0].posts === 1 && +co[0].views === 10, co);
    const h = (await q(`select * from sb_stat_heat($1,$2,$3)`, a)).rows; T(`${label} 热力：只数场边帖`, h.reduce((s, r) => s + +r.posts, 0) === 1, h);
    const ch = await one(`select * from sb_stat_choices($1,$2,$3)`, a); T(`${label} 发帖选择：只数场边帖`, +ch.posts === 1, ch);
    const n = await one(`select * from sb_stat_negative($1,$2,$3)`, a); T(`${label} 负面：不数看球帖的隐藏 / 举报 / 删除 / 打码`, +n.hides === 1 && +n.reports === 1 && +n.deleted === 0, n);
  }
} catch (e) { fail++; console.log('FAIL 异常 ' + (e.stack || e).toString().slice(0, 800)) }
try { await pool?.end() } catch (_) { } c.stop();
console.log(`watch_stats: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
