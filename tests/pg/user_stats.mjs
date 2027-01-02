// 游戏化 P0b：nbq_user_stats / api_my_stats（迁移 20270122_user_stats）逐条规则表格用例。
import fs from 'fs'; import path from 'path';
import { adminKit } from './admin_kit.mjs';
const K = await adminKit('user_stats'), { T, one, q, user, dir } = K;
try {
  const venue = async (name, surfaces, city = 'melb') => (await one(`insert into venues(name, short_name, suburb, location, surfaces, status, city) values ($1,$1,'X','POINT(145 -37.8)',$2::surface_type[],'active',$3) returning id`, [name, surfaces, city])).id;
  const V1 = await venue('硬地场', ['hard']), V2 = await venue('红土场', ['clay', 'hard']), V3 = await venue('人工草', ['synthetic']);
  let code = 0;
  // 一场已结束的球局：host 发起，others 已确认；at = 当地时间字符串（墨尔本）或「几天前」
  const game = async (host, others, { daysAgo = 3, at = null, venue: v = V1, status = 'open', filled = 0, capacity = 4 } = {}) => {
    const when = at ? `($6::timestamp at time zone 'Australia/Melbourne')` : `now() - ($6 || ' days')::interval`;
    const g = (await one(`insert into games(share_code, host_id, venue_id, starts_at, duration_min, game_type, capacity, utr_min, utr_max, join_mode, visibility, status, filled)
      values ($1,$2,$3,${when},60,'doubles',$4,1,16,'approve','public',$5::game_status,$7) returning id`, ['st' + String(++code).padStart(6, '0'), host, v, capacity, status, at || String(daysAgo), filled])).id;
    for (const u of others) await q(`insert into game_participants(game_id, user_id, status, approved_at, created_at) values ($1,$2,'approved', now(), now())`, [g, u]);
    return g;
  };
  const stats = async u => (await one(`select nbq_user_stats($1) as v`, [u])).v;
  const me = await user('本人'), pal = await user('搭子'), p2 = await user('球友二');

  let s = await stats(me.id);
  T('新号：全是 0，等级 1', s.played === 0 && s.hosted === 0 && s.partner === 0 && s.streak === 0 && s.level === 1 && s.kudos === 0 && s.top_venue_id === null, s);

  await game(me.id, [pal.id], { at: '2026-03-02 08:00' });            // 早场（含 08:00）
  await game(me.id, [pal.id], { at: '2026-03-03 08:01' });            // 不算早
  await game(pal.id, [me.id], { at: '2026-03-04 19:00', venue: V2 });  // 夜场（含 19:00）
  await game(pal.id, [me.id, p2.id], { at: '2026-03-05 18:59', venue: V3 });
  s = await stats(me.id);
  T('场次 4 / 组局 2（超过 60 天的也算）', s.played === 4 && s.hosted === 2, s);
  T('早场含 08:00、夜场含 19:00（球场所在城市的当地时间）', s.early === 1 && s.night === 1, s);
  T('场地按第一种场地算、人工草不算；球场 3 个', s.surfaces === 2 && s.clubs === 3, s);
  T('固定搭子 = 同一人最多场次；一起打过的人数', s.partner === 4 && s.mates === 2 && s.top_venue_id === V1, s);

  const before = s.played;
  const cg = await game(me.id, [pal.id]); await q(`update games set status='cancelled' where id=$1`, [cg]);                // 取消
  await game(me.id, [], {});                                                             // 只有自己
  await game(me.id, [pal.id], { daysAgo: -2 });                                          // 还没打
  T('取消 / 单人 / 未来的局都不算', (await stats(me.id)).played === before);
  const solo = await game(me.id, [], { filled: 1 });
  T('线下补位算数', (await stats(me.id)).played === before + 1);
  await q('delete from games where id=$1', [solo]);

  const ng = await game(pal.id, [me.id], { capacity: 2 });
  await q(`insert into noshow_reports(game_id, target_id, reporter_id) values ($1,$2,$3)`, [ng, me.id, pal.id]);
  s = await stats(me.id); T('确认爽约：不计场次，记一次爽约', s.played === before && s.noshow === 1 && s.noshow_recent === 1, s);
  await q(`insert into noshow_appeals(game_id, user_id, reason) values ($1,$2,'came')`, [ng, me.id]);
  s = await stats(me.id); T('申诉中：不算爽约，场次算回来', s.played === before + 1 && s.noshow === 0, s);
  const lg = await game(pal.id, [p2.id], { daysAgo: 1 });
  await q(`insert into game_participants(game_id, user_id, status, left_at) select $1,$2,'left', starts_at - interval '1 hour' from games where id=$1`, [lg, me.id]);
  T('开打前 24 小时内退出记 1 次', (await stats(me.id)).late === 1);

  await q(`insert into impressions(game_id, from_id, to_id, kinds) select game_id, $1, $2, '{kind}' from game_participants where user_id=$2 limit 3`, [pal.id, me.id]);
  T('好评按不同的人算', (await stats(me.id)).kudos === 1);

  // 连续周：本周、上周、上上周各一场 = 3；中间断开就停
  const w = await user('周周打');
  for (const d of [0, 7, 14, 35]) await game(w.id, [pal.id], { daysAgo: d || 0.1 });
  T('连续周 = 3（断开的那场不算进来）', (await stats(w.id)).streak === 3, await stats(w.id));
  await q(`delete from games where host_id=$1 and starts_at > date_trunc('week', now() at time zone 'Australia/Melbourne') at time zone 'Australia/Melbourne'`, [w.id]);
  T('本周还没打不算中断', (await stats(w.id)).streak === 2, await stats(w.id));

  // ---- 等级门槛边界 ----
  const many = async (u, n, partners) => { for (let i = 0; i < n; i++) await game(u, [partners[i % partners.length]], { daysAgo: 100 + i % 300 }) };
  const mates = []; for (let i = 0; i < 12; i++) mates.push((await user('路人' + i)).id);
  const L = await user('等级'); await many(L.id, 19, mates);
  T('19 场 = Lv1', (await stats(L.id)).level === 1);
  await many(L.id, 1, mates); T('20 场 = Lv2', (await stats(L.id)).level === 2);
  await many(L.id, 30, mates); T('50 场但没有好评 = Lv2', (await stats(L.id)).level === 2);
  const kudo = async (to, n) => { for (const m of mates.slice(0, n)) await q(`insert into impressions(game_id, from_id, to_id, kinds) select p.game_id, $1, $2, '{kind}' from game_participants p join game_participants o on o.game_id=p.game_id and o.user_id=$2 where p.user_id=$1 limit 1 on conflict do nothing`, [m, to]) };
  await kudo(L.id, 9); T('好评 9 人 = 仍 Lv2', (await stats(L.id)).level === 2);
  await kudo(L.id, 10); T('好评 10 人、占比够 = Lv3', (await stats(L.id)).level === 3, await stats(L.id));

  const bad = async n => { for (let i = 0; i < n; i++) { const g = await game(mates[0], [L.id], { daysAgo: 5, capacity: 2 }); await q(`insert into noshow_reports(game_id, target_id, reporter_id) values ($1,$2,$3)`, [g, L.id, mates[0]]) } };
  await bad(2); s = await stats(L.id); T('近 90 天爽约 2 次：最高 Lv3', s.noshow_recent === 2 && s.level <= 3, s);
  await bad(2); s = await stats(L.id); T('近 90 天爽约 4 次：最高 Lv2', s.level === 2, s);

  // ---- api_my_stats：只给本人、写 level、记首次达到、回落不删记录 ----
  const asUser = async (uid, sql) => { const c = await K.su.connect(); try { await c.query('begin'); await c.query('set local role nbq_user'); await c.query(`select set_config('nbq.uid',$1,true)`, [uid]); const r = await c.query(sql); await c.query('commit'); return r.rows[0] } catch (e) { await c.query('rollback'); return { error: e.message } } finally { c.release() } };
  let r = await asUser(L.id, 'select api_my_stats() as v');
  T('本人拿得到，users.level 写成当前值', r.v && r.v.level === 2 && (await one('select level from users where id=$1', [L.id])).level === 2, r);
  T('记首次达到 Lv2', (await one('select count(*)::int n from user_level_log where user_id=$1 and level=2', [L.id])).n === 1);
  await q('delete from noshow_reports where target_id=$1', [L.id]);
  await asUser(L.id, 'select api_my_stats() as v'); await asUser(L.id, 'select api_my_stats() as v');
  T('升回 Lv3 记一行、重复跑不重复记', (await one('select count(*)::int n from user_level_log where user_id=$1', [L.id])).n === 2);
  r = await asUser(L.id, `select nbq_user_stats('${me.id}') as v`);
  T('普通账号不能查别人的统计', /permission denied/.test(r.error || ''), r);
  r = await asUser('00000000-0000-0000-0000-000000000000', 'select api_my_stats() as v');
  T('没注册的返回空', r.v === null, r);

  const mig = fs.readFileSync(path.join(dir, 'server/migrations/20270122_user_stats.sql'), 'utf8');
  await q(mig); await q(mig);
  T('迁移可重复执行、只登记一行', (await one(`select count(*)::int n from schema_migrations where version='20270122_user_stats'`)).n === 1);
  await K.done();
} catch (e) { await K.done(e) }
