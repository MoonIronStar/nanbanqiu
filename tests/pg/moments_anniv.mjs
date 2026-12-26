// 游戏化 P4：周年时刻 + 时刻埋点登记。
import fs from 'fs'; import path from 'path';
import { adminKit } from './admin_kit.mjs';
const K = await adminKit('moments_anniv'), { T, one, q, user, dir } = K;
try {
  const mk = async (name, ago) => { const u = (await user(name)).id; await q(`update users set created_at = now() - $2::interval where id = $1`, [u, ago]); return u };
  const scan = async u => { await q('select nbq_scan_anniv($1)', [u]); return (await q(`select kind, key, data, seen_at from user_moments where user_id=$1 and kind='anniv' order by key`, [u])).rows };
  T('不满一年：没有', (await scan(await mk('新', '364 days'))).length === 0);
  let m = await scan(await mk('一年', '1 year 2 days'));
  T('刚满一年：一条、未看、带年数和场次', m.length === 1 && m[0].key === '1' && m[0].data.n === 1 && m[0].data.games === 0 && !m[0].seen_at, m);
  const two = await mk('两年', '2 years 40 days'); m = await scan(two);
  T('过了很久才来：只记当年、静默', m.length === 1 && m[0].key === '2' && m[0].seen_at, m);
  T('重复扫不加条', (await scan(two)).length === 1);
  T('三个埋点已登记', (await one(`select count(*)::int n from event_definitions where event like 'moment\\_%' and status='active'`)).n === 3);
  const mig = fs.readFileSync(path.join(dir, 'server/migrations/20270126_moments_anniv.sql'), 'utf8');
  await q(mig); await q(mig);
  T('迁移可重复执行、只登记一行', (await one(`select count(*)::int n from schema_migrations where version='20270126_moments_anniv'`)).n === 1);
  await K.done();
} catch (e) { await K.done(e) }
