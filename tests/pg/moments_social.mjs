// 游戏化 P3：相遇与贡献时刻。
import fs from 'fs'; import path from 'path';
import { adminKit } from './admin_kit.mjs';
const K = await adminKit('moments_social'), { T, one, q, user, dir } = K;
try {
  const V = (await one(`insert into venues(name, short_name, suburb, location, surfaces, status, city) values ('场','场','X','POINT(145 -37.8)','{hard}','active','melb') returning id`)).id;
  let code = 0;
  const game = async (host, other, daysAgo) => { const g = (await one(`insert into games(share_code, host_id, venue_id, starts_at, duration_min, game_type, capacity, utr_min, utr_max, join_mode, visibility) values ($1,$2,$3, now() - make_interval(secs => $4*86400.0),60,'doubles',4,1,16,'approve','public') returning id`, ['so' + String(++code).padStart(6, '0'), host, V, daysAgo])).id;
    await q(`insert into game_participants(game_id, user_id, status, approved_at, created_at) values ($1,$2,'approved', now(), now())`, [g, other]) };
  const scan = async u => { await q('select nbq_scan_social($1)', [u]); return (await q(`select kind, key, data, seen_at from user_moments where user_id=$1 and kind<>'init'`, [u])).rows };
  const unseen = m => m.filter(x => !x.seen_at).map(x => x.kind).sort().join();
  const me = (await user('本人')).id, amy = (await user('Amy')).id, bob = (await user('Bob')).id, less = (await user('少遇')).id;
  T('新号扫一次：空', (await scan(me)).length === 0);
  for (let i = 0; i < 3; i++) await game(me, amy, .3 + i * .05);
  let m = await scan(me); T('同一人第 3 场', unseen(m) === 'partner' && m[0].data.name === 'Amy' && m[0].key === amy + ':3', m);
  for (let i = 0; i < 7; i++) await game(me, amy, .1 + i * .02);
  m = await scan(me); T('第 10 场另一条', m.filter(x => x.kind === 'partner').length === 2);
  await q(`insert into player_prefs(user_id, target_id, pref) values ($1,$2,'less')`, [me, less]);
  for (let i = 0; i < 3; i++) await game(me, less, .2 + i * .01);
  T('设了「少遇到」的人不进庆祝', !(await scan(me)).some(x => x.key.startsWith(less)));
  const [a, b] = [me, bob].sort(); await q(`insert into buddies(user_a, user_b) values ($1,$2)`, [a, b]);
  T('成为球友', (await scan(me)).some(x => x.kind === 'buddy' && x.data.name === 'Bob'));

  const pins = []; for (let i = 0; i < 5; i++) pins.push((await one(`insert into map_places(layer, kind, name, location, suburb, city, status, submitted_by, reviewed_at) values ('wall','wall',$1,'POINT(145 -37.8)','X','melb','verified',$2, now()) returning id`, ['墙' + i, me])).id);
  await q(`insert into map_places(layer, kind, location, city, status, submitted_by) values ('wall','wall','POINT(145 -37.8)','melb','pending',$1)`, [me]);
  m = await scan(me); T('通过的标点每个一条，待审的没有；满 5 个另一条', m.filter(x => x.kind === 'pin').length === 5 && m.some(x => x.kind === 'mapper'), m.map(x => x.kind));
  const post = async who => (await one(`insert into sb_posts(user_id, city, body) values ($1,'melb','好墙') returning id`, [who])).id;
  await q(`insert into map_place_posts(post_id, place_id) values ($1,$2)`, [await post(me), pins[0]]);
  T('自己写的感受不算', !(await scan(me)).some(x => x.kind === 'pin_post'));
  await q(`insert into map_place_posts(post_id, place_id) values ($1,$2)`, [await post(amy), pins[0]]);
  T('别人第一条感受', (await scan(me)).some(x => x.kind === 'pin_post' && x.data.name === '墙0'));

  const old = (await user('老球友')).id; for (let i = 0; i < 4; i++) await game(old, amy, 40 + i);
  m = await scan(old); T('老数据静默', m.length === 1 && m[0].seen_at, m);
  const mig = fs.readFileSync(path.join(dir, 'server/migrations/20270125_moments_social.sql'), 'utf8');
  await q(mig); await q(mig);
  T('迁移可重复执行、只登记一行', (await one(`select count(*)::int n from schema_migrations where version='20270125_moments_social'`)).n === 1);
  await K.done();
} catch (e) { await K.done(e) }
