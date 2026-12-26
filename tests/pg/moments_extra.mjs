// 游戏化收尾：新徽章白名单、不预告的小惊喜（迁移 20270210_moments_extra）。
import fs from 'fs'; import path from 'path';
import { adminKit } from './admin_kit.mjs';
const K = await adminKit('moments_extra'), { T, one, q, user, dir } = K;
try {
  const V = (await one(`insert into venues(name, short_name, suburb, location, surfaces, status, city) values ('场','场','X','POINT(145 -37.8)','{hard}','active','melb') returning id`)).id;
  let code = 0;
  const game = async (host, other, local) => { const g = (await one(`insert into games(share_code, host_id, venue_id, starts_at, duration_min, game_type, capacity, utr_min, utr_max, join_mode, visibility)
      values ($1,$2,$3, $4::timestamp at time zone 'Australia/Melbourne', 60,'doubles',4,1,16,'approve','public') returning id`, ['ex' + String(++code).padStart(6, '0'), host, V, local])).id;
    await q(`insert into game_participants(game_id, user_id, status, approved_at, created_at) values ($1,$2,'approved', now(), now())`, [g, other]) };
  const me = (await user('本人')).id, amy = (await user('Amy')).id;
  const rows = async () => { await q('select nbq_scan_surprise($1)', [me]); return (await q(`select key, seen_at from user_moments where user_id=$1 and kind='surprise' order by key`, [me])).rows };
  await game(me, amy, '2026-01-01 10:00'); await game(me, amy, '2026-12-01 10:00');
  T('2027 年以前和平常日子没有惊喜', (await rows()).length === 0);
  // 2027 年的场次现在还造不出「已经打完」的，把函数里的年份换成 2026 来测日期边界
  const src = (await one(`select pg_get_functiondef('nbq_scan_surprise'::regproc) as v`)).v;
  T('结束满 48 小时才算', src.includes("interval '48 hours'"));
  await q(src.replaceAll('2027', '2026'));
  for (const d of ['2026-01-16 23:00', '2026-01-17 00:30', '2026-01-20 18:00', '2026-02-01 09:00']) await game(me, amy, d);
  const r = await rows();
  T('元旦一次、澳网期间一次（多打不重复）', r.map(x => x.key).join() === 'ao:2026,newyear:2026', r);
  const at = (await one(`select to_char(happened_at at time zone 'Australia/Melbourne', 'MM-DD HH24:MI') as v from user_moments where user_id=$1 and key='ao:2026'`, [me])).v;
  T('澳网取第一场、边界按当地日期', at === '01-17 00:30', at);
  T('第一次扫之后新出现的未看', r.every(x => !x.seen_at), r);

  const codes = ['five', 'first_host', 'first_kind', 'warm', 'newbie_friend', 'first_pin', 'mapper', 'nope'];
  const c = await K.su.connect(); try { await c.query('begin'); await c.query('set local role nbq_user'); await c.query(`select set_config('nbq.uid',$1,true)`, [me]); await c.query('select api_badges_claim($1::text[])', [codes]); await c.query('commit') } finally { c.release() }
  const got = (await q('select code from user_badges where user_id=$1 order by code', [me])).rows.map(x => x.code).join();
  T('7 枚新徽章可记、不认识的不收', got === 'first_host,first_kind,first_pin,five,mapper,newbie_friend,warm', got);

  const c2 = await K.su.connect(); let out; try { await c2.query('begin'); await c2.query('set local role nbq_user'); await c2.query(`select set_config('nbq.uid',$1,true)`, [me]); out = (await c2.query('select api_export_me() as v')).rows[0].v; await c2.query('commit') } finally { c2.release() }
  T('数据导出带上本人的时刻、不含内部标记', out.moments.length === 2 && out.moments.every(x => x.kind === 'surprise'), out.moments);

  const mig = fs.readFileSync(path.join(dir, 'server/migrations/20270210_moments_extra.sql'), 'utf8');
  await q(mig); await q(mig);
  T('迁移可重复执行、只登记一行', (await one(`select count(*)::int n from schema_migrations where version='20270210_moments_extra'`)).n === 1);
  await K.done();
} catch (e) { await K.done(e) }
