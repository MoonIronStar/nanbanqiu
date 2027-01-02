// 游戏化 P1b：user_moments / api_my_moments / api_moments_seen（迁移 20270123_user_moments）。
import fs from 'fs'; import path from 'path';
import { adminKit } from './admin_kit.mjs';
const K = await adminKit('user_moments'), { T, one, q, user, dir } = K;
try {
  const V = (await one(`insert into venues(name, short_name, suburb, location, surfaces, status, city) values ('场','场','X','POINT(145 -37.8)','{hard}','active','melb') returning id`)).id;
  let code = 0;
  const game = async (host, others, daysAgo) => { const g = (await one(`insert into games(share_code, host_id, venue_id, starts_at, duration_min, game_type, capacity, utr_min, utr_max, join_mode, visibility, status)
      values ($1,$2,$3, now() - make_interval(secs => $4 * 86400.0), 60,'doubles',4,1,16,'approve','public','open') returning id`, ['mo' + String(++code).padStart(6, '0'), host, V, daysAgo])).id;
    for (const u of others) await q(`insert into game_participants(game_id, user_id, status, approved_at, created_at) values ($1,$2,'approved', now() - make_interval(secs => $3 * 86400.0), now())`, [g, u, daysAgo + 1]); return g };
  const asUser = async (uid, sql, args) => { const c = await K.su.connect(); try { await c.query('begin'); await c.query('set local role nbq_user'); await c.query(`select set_config('nbq.uid',$1,true)`, [uid]); const r = await c.query(sql, args); await c.query('commit'); return r.rows } catch (e) { await c.query('rollback'); return { error: e.message } } finally { c.release() } };
  const moments = async u => (await asUser(u, 'select api_my_moments() as v'))[0].v;
  // 节日 / 澳网彩蛋（surprise）看真实日期：造的「几天前」球局落在 1 月 1 日或澳网期间会多出一条，由 moments_extra 测，这里不算
  const unseen = m => m.filter(x => !x.seen_at && x.kind !== 'surprise').map(x => x.kind + (x.key ? ':' + x.key : '')).sort().join();
  const pal = await user('搭子');

  // ---- 老球友：第一次扫 = 历史全部静默 + 一张「一路走来」 ----
  const old = await user('老球友'); for (let i = 0; i < 12; i++) await game(old.id, [pal.id], 30 + i);
  let m = await moments(old.id);
  T('老球友第一次打开：只有「一路走来」要放', unseen(m) === 'recap:play', unseen(m));
  T('历史的首场 / 5 场 / 10 场 / 组局记下了但已看', ['first_game', 'games', 'first_host', 'host10'].every(k => m.some(x => x.kind === k && x.seen_at)), m.map(x => x.kind + x.key));
  const recap = m.find(x => x.kind === 'recap'); T('合集带场次和人数', recap.data.games === 12 && recap.data.mates === 1, recap.data);
  T('再扫一次结果一样（不重复）', (await moments(old.id)).length === m.length);

  // ---- 新球友：注册时扫过一次，之后的都是真新的 ----
  const nu = await user('新球友'); T('新号第一次扫：什么都没有，也没有合集', (await moments(nu.id)).length === 0);
  await game(pal.id, [nu.id], 1); m = await moments(nu.id);
  T('结束不满 48 小时：首场先不庆祝（被接受照常）', unseen(m) === 'accepted', unseen(m));
  await q(`update games set starts_at = starts_at - interval '2 days' where host_id = $1`, [pal.id]); m = await moments(nu.id);
  T('首场 + 第一次被接受', unseen(m) === 'accepted,first_game', unseen(m));
  for (let i = 0; i < 4; i++) await game(nu.id, [pal.id], 2.4 - i * .05);
  m = await moments(nu.id); const u5 = unseen(m).split(',').filter(x => !x.startsWith('partner')).join(); T('第 5 场、第一次组局', u5 === 'accepted,first_game,first_host,games:5', unseen(m));   // 搭档类时刻由 moments_social 测
  T('第 5 场带人数和球场', m.find(x => x.kind === 'games').data.mates === 1 && m.find(x => x.kind === 'games').data.venue === '场');

  // ---- 已看在服务器 ----
  const ids = m.filter(x => !x.seen_at).map(x => x.id);
  await asUser(nu.id, 'select api_moments_seen($1::bigint[])', [ids]);
  T('标记已看后不再出现在未看里', unseen(await moments(nu.id)) === '');
  await q(`update user_moments set seen_at = null where user_id = $1`, [nu.id]);
  await asUser(old.id, 'select api_moments_seen($1::bigint[])', [ids]);
  T('不能替别人标已看', (await one(`select count(*)::int n from user_moments where user_id=$1 and seen_at is not null and kind<>'init'`, [nu.id])).n === 0);
  await q(`update user_moments set created_at = now() - interval '15 days' where user_id = $1 and kind = 'games'`, [nu.id]);
  T('超过 14 天没看的静默归档', !unseen(await moments(nu.id)).includes('games'));

  // ---- 权限 ----
  const r = await asUser(old.id, 'select count(*)::int as n from user_moments where user_id = $1', [nu.id]);
  T('读不到别人的行', r[0].n === 0, r);
  T('不能直接写表', /permission denied/.test((await asUser(old.id, `insert into user_moments(user_id, kind) values ($1,'games')`, [old.id])).error || ''));
  T('不能调内部扫描', /permission denied/.test((await asUser(old.id, 'select nbq_scan_play($1)', [nu.id])).error || ''));

  const mig = fs.readFileSync(path.join(dir, 'server/migrations/20270123_user_moments.sql'), 'utf8');
  await q(mig); await q(mig);
  T('迁移可重复执行、只登记一行', (await one(`select count(*)::int n from schema_migrations where version='20270123_user_moments'`)).n === 1);
  await K.done();
} catch (e) { await K.done(e) }
