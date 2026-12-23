// 游戏化 P2：善意送达（次日合并、不署名、屏蔽不计、老数据只出合集）。
import fs from 'fs'; import path from 'path';
import { adminKit } from './admin_kit.mjs';
const K = await adminKit('moments_kind'), { T, one, q, user, dir } = K;
try {
  const V = (await one(`insert into venues(name, short_name, suburb, location, surfaces, status, city) values ('场','场','X','POINT(145 -37.8)','{hard}','active','melb') returning id`)).id;
  let code = 0;
  const give = async (from, to, kinds = '{kind}', daysAgo = 2) => {
    const g = (await one(`insert into games(share_code, host_id, venue_id, starts_at, duration_min, game_type, capacity, utr_min, utr_max, join_mode, visibility) values ($1,$2,$3, now() - make_interval(secs => $4*86400.0 + 7200),60,'singles',2,1,16,'approve','public') returning id`, ['kd' + String(++code).padStart(6, '0'), from, V, daysAgo])).id;
    await q(`insert into impressions(game_id, from_id, to_id, kinds, created_at) values ($1,$2,$3,$4::impression_kind[], now() - make_interval(secs => $5*86400.0))`, [g, from, to, kinds, daysAgo]) };
  const asUser = async (uid, sql) => { const c = await K.su.connect(); try { await c.query('begin'); await c.query('set local role nbq_user'); await c.query(`select set_config('nbq.uid',$1,true)`, [uid]); const r = await c.query(sql); await c.query('commit'); return r.rows } catch (e) { await c.query('rollback'); return { error: e.message } } finally { c.release() } };
  const kinds = async u => (await asUser(u, 'select api_my_moments() as v'))[0].v.filter(m => !m.seen_at && (/^(kind|trait)/.test(m.kind) || m.key === 'kind')).map(m => m.kind + (m.key && m.kind !== 'kind_batch' ? ':' + m.key : '')).sort().join();
  const rewind = async (u, days) => q(`update user_moments set data = jsonb_build_object('at', now() - make_interval(days => $2)) where user_id=$1 and kind='init' and key='kind'`, [u, days]);
  const P = []; for (let i = 0; i < 12; i++) P.push((await user('球友' + i)).id);

  const old = (await user('老球友')).id; for (const p of P.slice(0, 4)) await give(p, old, '{kind,ontime}', 30);
  T('老数据只出一张合集', await kinds(old) === 'recap:kind', await kinds(old));
  const rec = (await one(`select data from user_moments where user_id=$1 and kind='recap'`, [old])).data;
  T('合集只有人数，不带谁、日期、场次', JSON.stringify(Object.keys(rec)) === '["n"]' && rec.n === 4, rec);

  const nu = (await user('新球友')).id; T('先扫过一次（没有好评）', await kinds(nu) === '');
  await give(P[0], nu, '{kind}', 0); T('当天给的不即时送', await kinds(nu) === '');
  await q('delete from impressions where to_id=$1', [nu]);
  await rewind(nu, 6); await give(P[0], nu, '{kind}', 3);
  T('过了次日送到：第一次收到', await kinds(nu) === 'kind_first', await kinds(nu));
  await q(`update user_moments set seen_at=now() where user_id=$1`, [nu]); await rewind(nu, 2.5 | 0);
  await give(P[1], nu, '{fun}', 1.5); await give(P[2], nu, '{fun}', 1.5); await give(P[0], nu, '{fun}', 1.5);
  const after = await kinds(nu);
  T('之后的按批：只数新的人；到 3 位另有一张', after === 'kind_batch,kind_n:3', after);
  T('这一批 = 2 位', (await one(`select data->>'n' n from user_moments where user_id=$1 and kind='kind_batch'`, [nu])).n === '2');
  T('再扫不重复', await kinds(nu) === 'kind_batch,kind_n:3');
  for (const p of P.slice(3, 7)) await give(p, nu, '{newbie}', 2);
  for (const p of P.slice(7, 8)) await give(p, nu, '{newbie}', 2);
  T('同一项 5 个不同的人 → 那一项的时刻', (await kinds(nu)).includes('trait:newbie'), await kinds(nu));

  const bl = (await user('屏蔽测试')).id; await kinds(bl); await rewind(bl, 6);
  await give(P[9], bl); await q(`insert into blocks(blocker_id, blocked_id) values ($1,$2)`, [bl, P[9]]);
  T('我屏蔽的人不计', await kinds(bl) === '');
  await q(`delete from blocks`); await q(`insert into blocks(blocker_id, blocked_id) values ($2,$1)`, [bl, P[9]]);
  T('屏蔽我的人也不计', await kinds(bl) === '');

  const k = (await asUser(nu, 'select api_my_kindness() as v'))[0].v;
  T('收下的好意：人数和按印象聚合，没有任何人的 id', k.people === 8 && k.kinds[0].n >= 3 && !JSON.stringify(k).includes(P[0]), k);
  T('不能查别人的好意', /permission denied/.test((await asUser(nu, `select * from nbq_kind_rows('${old}', now())`)).error || ''));

  const mig = fs.readFileSync(path.join(dir, 'server/migrations/20270124_moments_kind.sql'), 'utf8');
  await q(mig); await q(mig);
  T('迁移可重复执行、只登记一行', (await one(`select count(*)::int n from schema_migrations where version='20270124_moments_kind'`)).n === 1);
  await K.done();
} catch (e) { await K.done(e) }
