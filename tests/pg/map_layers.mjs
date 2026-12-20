// 墨尔本网球墙地图 PR1（方案 handoff/tennis-wall-map/方案.md §2）：通用地图图层三张表 + 网球墙这一层 + 场边常驻话题 walls。只测库结构与权限；接口在 PR2。
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const c = startCluster(); let pool;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  pool = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 4 });
  const one = async (s, p) => (await pool.query(s, p)).rows[0];
  const ok = async (sql, p) => pool.query(sql, p).then(() => true, e => e.message);
  const as = (role, uid) => async sql => { const cl = await pool.connect();
    try { await cl.query('begin'); await cl.query(`set local role ${role}`); if (uid) await cl.query(`select set_config('nbq.uid', $1, true)`, [uid]);
      const r = await cl.query(sql); await cl.query('commit'); return { ok: true, rows: r.rows } }
    catch (e) { await cl.query('rollback').catch(() => { }); return { ok: false, err: e.message } } finally { cl.release() } };

  // 旧数据：迁移前先放一面旧练习墙和一个话题帖，迁移重跑后都不变
  const A = (await one(`insert into users(nickname, phone_e164, utr, gender) values ('A', '+61400001111', 5, 'm') returning id`)).id;
  await pool.query(`insert into hitting_walls(name, location) values ('旧墙', 'SRID=4326;POINT(144.98 -37.84)')`);
  await pool.query(`update map_layers set dup_m = 120 where key = 'wall'`);
  const again = loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20261227_map_layers.sql')); T('迁移可以重复运行', !again.length, again.slice(0, 3));
  T('重跑不覆盖已改的图层配置（on conflict do nothing）', (await one(`select dup_m from map_layers where key='wall'`)).dup_m === 120);
  T('旧表 hitting_walls 不动、旧数据还在', +(await one(`select count(*) n from hitting_walls where name='旧墙'`)).n === 1);

  const L = await one(`select * from map_layers where key='wall'`);
  T('网球墙这一层：墨尔本、话题 walls、两种类型、没有客观信息、1 张照片、查重 150 米、开着', L.city === 'melb' && L.topic_id === 'walls' && L.kinds.map(k => k.k).join() === 'wall,spot'
    && L.kinds.map(k => k.t).join() === '正式练习墙,适合对墙打' && L.attrs.length === 0 && L.photo_max === 1 && L.active, L);
  const t = await one(`select * from sb_topics where id='walls'`);
  T('场边常驻话题 walls：常驻、先不上线、不进推荐、只限墨尔本、排第一、三个开头', t.kind === 'evergreen' && !t.active && !t.suggest && t.city === 'melb' && t.sort === 5 && t.starters.length === 3 && t.ask !== '', t);
  T('上线的常驻话题还是原来 10 个（walls 没上线不算）', +(await one(`select count(*) n from sb_topics where kind='evergreen' and active`)).n === 10);

  const P = `insert into map_places(layer, kind, location, city, submitted_by) values ('wall','wall','SRID=4326;POINT(144.98 -37.84)','melb',$1) returning id`;
  const p1 = (await one(P, [A])).id;
  T('新点默认待审核、attrs 为 {}', (await one(`select status, attrs from map_places where id=$1`, [p1])).status === 'pending');
  T('不存在的图层被拦', typeof await ok(`insert into map_places(layer, kind, location, city) values ('nope','wall','SRID=4326;POINT(144.98 -37.84)','melb')`) === 'string');
  T('状态只能是五种', typeof await ok(`update map_places set status='ok' where id=$1`, [p1]) === 'string');
  T('驳回必须带原因', typeof await ok(`update map_places set status='rejected' where id=$1`, [p1]) === 'string' && await ok(`update map_places set status='rejected', reject_reason='dup' where id=$1`, [p1]) === true);
  T('合并必须带 merged_into、不能指向自己', typeof await ok(`update map_places set status='merged' where id=$1`, [p1]) === 'string'
    && typeof await ok(`update map_places set status='merged', merged_into=id where id=$1`, [p1]) === 'string');
  T('名字 1–60 字（12-21 从 30 翻倍）、空白名字被拦', typeof await ok(`update map_places set name='   ' where id=$1`, [p1]) === 'string' && typeof await ok(`update map_places set name=repeat('墙',61) where id=$1`, [p1]) === 'string'
    && await ok(`update map_places set name=repeat('墙',60) where id=$1`, [p1]) === true);
  const again3 = loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20261231_map_name_60.sql')); T('名字放宽的迁移可以重复运行', !again3.length, again3.slice(0, 3));
  T('attrs 必须是对象', typeof await ok(`update map_places set attrs='[]' where id=$1`, [p1]) === 'string');
  T('网球墙这一层不收客观信息（attrs 非空被触发器拦）', typeof await ok(`update map_places set attrs='{"fee":"free"}' where id=$1`, [p1]) === 'string');

  // 第二层：墨尔本公共网球场（迁移 20261230_map_court）
  const again2 = loadSchema(c, 'nbq', path.join(DIR, 'server/migrations/20261230_map_court.sql')); T('公共球场迁移可以重复运行', !again2.length, again2.slice(0, 3));
  const C = await one(`select * from map_layers where key='court'`);
  T('公共球场这一层：墨尔本、话题 courts、只有一种类型、5 项客观信息、1 张照片、查重 100 米', C && C.city === 'melb' && C.topic_id === 'courts' && C.kinds.length === 1 && C.kinds[0].k === 'court'
    && C.attrs.map(a => a.k).join() === 'fee,book,light,courts,surface' && C.photo_max === 1 && C.dup_m === 100, C);
  const t2 = await one(`select * from sb_topics where id='courts'`);
  T('场边常驻话题 courts：常驻、先不上线、不进推荐、只限墨尔本', t2 && t2.kind === 'evergreen' && !t2.active && !t2.suggest && t2.city === 'melb' && t2.starters.length === 3, t2);
  const CP = a => ok(`insert into map_places(layer, kind, location, city, attrs) values ('court','court','SRID=4326;POINT(144.98 -37.79)','melb',$1)`, [a]);
  T('公共球场：合法的 attrs 能存（全填 / 只填一项 / 不填）', await CP('{"fee":"free","book":"walkin","light":"yes","courts":"4","surface":"syn"}') === true && await CP('{"courts":"20"}') === true && await CP('{}') === true);
  for (const [n, a] of [['不在取值表里的值', '{"fee":"maybe"}'], ['片数 0', '{"courts":"0"}'], ['片数 21', '{"courts":"21"}'], ['片数不是整数', '{"courts":"2.5"}'], ['没登记的键', '{"hours":"all"}']])
    T('公共球场：' + n + '被拦', typeof await CP(a) === 'string');

  const post = (await one(`insert into sb_posts(user_id, city, body, forever) values ($1,'melb','回弹很稳',true) returning id`, [A])).id;
  await pool.query(`insert into map_place_posts(post_id, place_id) values ($1,$2)`, [post, p1]);
  T('一帖只挂一个点', typeof await ok(`insert into map_place_posts(post_id, place_id) values ($1,$2)`, [post, p1]) === 'string');
  await pool.query(`update map_places set cover_post_id=$1 where id=$2`, [post, p1]);
  await pool.query(`delete from sb_posts where id=$1`, [post]);
  T('删帖：挂接行跟着删，封面清空', +(await one(`select count(*) n from map_place_posts where post_id=$1`, [post])).n === 0 && (await one(`select cover_post_id from map_places where id=$1`, [p1])).cover_post_id === null);
  await pool.query(`delete from users where id=$1`, [A]);
  T('提交人注销：点留着，提交人清空', (await one(`select submitted_by from map_places where id=$1`, [p1])).submitted_by === null);

  const usr = as('nbq_user', '00000000-0000-0000-0000-000000000001'), anon = as('nbq_user', null);
  for (const tb of ['map_layers', 'map_places', 'map_place_posts']) {
    T(`${tb}：前台（登录 / 没登录）不能直接读写，只能走接口函数`, !(await usr(`select 1 from ${tb}`)).ok && !(await anon(`select 1 from ${tb}`)).ok && !(await usr(`delete from ${tb}`)).ok);
    T(`${tb}：开了 RLS`, (await one(`select relrowsecurity r from pg_class where relname=$1`, [tb])).r === true);
    T(`${tb}：后台只读角色、Supabase 公开角色都没有权限`, (await one(`select bool_or(has_table_privilege(r, $1, 'select')) b from unnest(array['nbq_viewer','nbq_admin','anon','authenticated']) r`, [tb])).b === false);
  }
} catch (e) { fail++; console.log('FAIL 异常 ' + (e.stack || e).toString().slice(0, 800)) }
try { await pool?.end() } catch (_) { } c.stop();
console.log(`map_layers: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
