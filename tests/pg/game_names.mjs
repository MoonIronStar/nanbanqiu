// 写个名字就加入第 ① 步（#2181）：名字表与 games.filled 同进同退、满员 / 重新开放、重名、移出、改局不能盖掉名字、并发不超员、限流、权限。
import fs from 'fs'; import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
const c = startCluster(); let admin;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  admin = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 8 });
  const q = async (s, p) => (await admin.query(s, p)).rows;
  const mig = fs.readFileSync(path.join(DIR, 'server/migrations/20270225_game_names.sql'), 'utf8');
  let e1 = null; try { await admin.query(mig); await admin.query(mig) } catch (e) { e1 = e.message } T('迁移连跑两次不报错', !e1, e1);
  // 以前台身份执行一条：uid 为空 = 没登录
  const as = async (uid, s, p) => { const cl = await admin.connect(); try { await cl.query('begin'); await cl.query('set local role nbq_user'); await cl.query(`select set_config('nbq.uid', $1, true)`, [uid || '']);
    const v = Object.values((await cl.query(s, p)).rows[0] || {})[0]; await cl.query('commit'); return { ok: true, v } } catch (e) { await cl.query('rollback'); return { ok: false, e: e.message, d: e.detail, code: e.code } } finally { cl.release() } };
  const user = async (i, n, g = 'm') => (await q(`insert into users(auth_id, phone_e164, nickname, utr, pact_accepted_at, gender) values (gen_random_uuid(),$1,$2,5,now(),$3) returning id`, ['+6140000040' + i, n, g]))[0].id;
  const H = await user(1, '群主汉', 'f'), P = await user(2, '老周'), Q = await user(3, '小林');
  const V = (await q(`insert into venues(name, short_name, suburb, location) values ('Glen Iris Tennis Club','Glen Iris','Glen Iris', st_makepoint(145.05, -37.86)::geography) returning id`))[0].id;
  let gn = 0; const game = async (x = {}) => (await q(`insert into games(share_code,host_id,venue_id,starts_at,duration_min,game_type,capacity,utr_min,utr_max,filled,tags,visibility)
    values ($1,$2,$3,now() + $4::interval,90,$5,$6,3,7,$7,$8,$9) returning id`, ['n' + (++gn), x.host || H, V, x.at || '2 days', x.type || 'doubles', x.cap || 4, x.filled || 0, x.tags || [], x.vis || 'public']))[0].id;
  const st = async g => (await q('select status::text as status, filled::int as filled, nbq_names_in(id) as n from games where id=$1', [g]))[0];
  const is = async (n, g, status, filled, names) => { const s = await st(g); T(n, s.status === status && s.filled === filled && s.n === names, s) };
  const code = (await as(H, 'select api_board_mine()')).v; T('群主的链接码', /^[a-z0-9]{12}$/.test(code), code);
  const K = n => String(n).repeat(64).slice(0, 64), K1 = K(1), K2 = K(2), K3 = K(3), K4 = K(4);
  const join = (g, k, n, cd = code, ip = null) => as(null, 'select api_name_join($1,$2,$3,$4,$5)', [cd, g, k, n, ip]), leave = (g, k) => as(null, 'select api_name_leave($1,$2)', [g, k]);
  const idOf = async (g, k) => (await q('select id from game_names where game_id=$1 and key_hash=$2 order by joined_at desc limit 1', [g, k]))[0].id;
  const remove = (u, g, id) => as(u, 'select api_name_remove($1,$2)', [g, id]);

  const a = await game();
  let r = await join(a, K1, '  Kevin  Li '); T('没登录写名字加入，空格收拢', r.ok && r.v === 'Kevin Li', r); await is('加入 = filled +1', a, 'open', 1, 1);
  r = await join(a, K1, 'Kevin Li'); T('再点一次：原样返回', r.ok && r.v === 'Kevin Li', r); await is('不占第二个位', a, 'open', 1, 1);
  r = await join(a, K2, 'kevin li'); T('同一场重名（不分大小写）', r.e === 'name_taken', r);
  r = await join(a, K2, '群主汉'); T('不能和群主同名', r.e === 'name_taken', r);
  for (const [n, e] of [['', 'invalid'], ['一二三四五六七八九十一二三', 'invalid'], ['微信abc', 'nickname_not_allowed'], ['客服小王', 'nickname_not_allowed']]) { r = await join(a, K2, n); T('名字不行：' + n, r.e === e, r) }
  r = await join(a, 'x', '小明'); T('随机码格式不对', r.e === 'invalid', r);
  r = await join(a, K2, '小明', 'zzzzzzzzzzzz'); T('链接码不对 → 不存在', r.e === 'not_found', r);
  await is('都没占位', a, 'open', 1, 1);
  const b = await game(); r = await join(b, K1, null); T('第二场不用再写名字', r.ok && r.v === 'Kevin Li', r);

  // 满员与重新开放
  await q(`insert into game_participants(game_id,user_id,role,status) values ($1,$2,'player','pending')`, [a, Q]);
  await join(a, K2, '小明'); r = await join(a, K3, 'Mia'); T('filled 能到 3', r.ok, r); await is('满员', a, 'full', 3, 3);
  T('满员时等确认的申请自动结束', (await q('select decline_reason d from game_participants where game_id=$1 and user_id=$2', [a, Q]))[0].d === 'full_auto');
  r = await join(a, K4, '阿May'); T('满了加不进', r.e === 'game_full', r);
  r = await leave(a, K2); T('退出', r.ok && r.v === true, r); await is('退出 = filled -1，重新开放', a, 'open', 2, 2);
  T('因满员没进来的人收到「又有空位了」', +(await q(`select count(*) from notifications where game_id=$1 and user_id=$2 and kind='reopen'`, [a, Q]))[0].count === 1);
  r = await leave(a, K2); T('再退一次什么都不变', r.ok && r.v === false, r); await is('没多减', a, 'open', 2, 2);
  r = await join(a, K2, null); T('退出后能再加入', r.ok && r.v === '小明', r);

  // 移出
  const mia = await idOf(a, K3);
  r = await remove(P, a, mia); T('不是群主不能移出', r.e === 'not_host', r); r = await remove(null, a, mia); T('没登录不能移出', !r.ok, r);
  r = await remove(H, b, mia); T('不是这一场的名字', r.e === 'state_changed', r); await is('移错没减', b, 'open', 1, 1);
  r = await remove(H, a, mia); T('群主移出', r.ok, r); await is('移出 = filled -1', a, 'open', 2, 2);
  r = await join(a, K3, 'Mia'); T('移出后不能再加入这一场', r.e === 'removed_from_game', r); r = await join(b, K3, 'Mia'); T('别的场照常', r.ok, r);

  // 改局整个覆盖 filled
  const edit = (g, p) => as(H, 'select api_game_edit($1,$2::jsonb)', [g, JSON.stringify(p)]);
  r = await edit(a, { filled: 1, note: '改' }); T('改局不能把 filled 改到名字数以下', r.e === 'filled_below_names' && r.d === '2', r);
  r = await edit(a, { filled: 2, note: '改' }); T('不动 filled 能改别的', r.ok, r);
  r = await edit(a, { filled: 3 }); T('群主可以多占一个', r.ok, r); await is('名字 2 + 线下 1', a, 'full', 3, 2);
  await leave(a, K1); await is('退出只减自己那一个', a, 'open', 2, 1);

  // 不列的、不能加入的
  for (const [n, x, e] of [['女生局', { tags: ['women'] }, 'not_found'], ['私人局', { vis: 'private' }, 'not_found'], ['别人的局', { host: P }, 'not_found'], ['已开打', { at: '-5 minutes' }, 'game_started']]) {
    const g = await game(x); r = await join(g, K4, '阿May'); T(n + '加不进', r.e === e, r) }
  const cx = await game(); await join(cx, K4, '阿May'); await q(`update games set status='cancelled' where id=$1`, [cx]); r = await join(cx, K3, 'Mia'); T('已取消加不进', r.e === 'game_closed', r); r = await leave(cx, K4); T('已取消还能退', r.ok, r);
  const old = await game(); await join(old, K4, '阿May'); await q(`update games set starts_at = now() - interval '31 minutes' where id=$1`, [old]);
  r = await leave(old, K4); T('开打 30 分钟后不能退', r.e === 'game_started', r); r = await remove(H, old, await idOf(old, K4)); T('开打 30 分钟后不能移出', r.e === 'game_started', r);
  const s = await game({ type: 'singles', cap: 2 }); await join(s, K1, 'Kevin Li'); await is('单打一个名字就满', s, 'full', 1, 1);

  // off_board 开着也能用；停用这位群主的链接才关
  await q(`insert into app_switches(key, is_on) values ('off_board', true)`); const d = await game(); r = await join(d, K1, 'Kevin Li'); T('off_board 开着照样能加入', r.ok, r); await q(`delete from app_switches where key='off_board'`);
  await q('update host_boards set active=false where host_id=$1', [H]); r = await join(d, K2, '小明'); T('停用链接 → 不存在', r.e === 'not_found', r); await q('update host_boards set active=true where host_id=$1', [H]);

  // 并发抢最后一个位
  const z = await game({ filled: 2 }); const zs = await Promise.all([1, 2, 3, 4].map(i => join(z, K(i), '抢位' + i)));
  T('4 个人抢 1 个位：只进 1 个', zs.filter(x => x.ok).length === 1 && zs.filter(x => x.e === 'game_full').length === 3, zs); await is('没超员', z, 'full', 3, 1);

  // 限流
  await q('delete from rate_hits'); const f = await game(); let n = 0; for (; n < 40; n++) { r = await join(f, K(5), '反复', code, '1.2.3.4'); if (!r.ok) break; await leave(f, K(5)) }
  T('同一部手机每小时 30 次', n === 30 && r.e === 'rate_limited' && +r.d > 0, [n, r]);
  await q(`insert into rate_hits(subject, grp) select 'ip:9.9.9.9', 'name_join_ip' from generate_series(1,120)`); r = await join(f, K(6), '别人', code, '9.9.9.9'); T('同一网络每小时 120 次', r.e === 'rate_limited', r);

  // 权限
  for (const x of ['select * from game_names', `insert into game_names(game_id,name,key_hash) values ('${f}','x','${K1}')`, `select nbq_name_free(g) from games g limit 1`]) { r = await as(H, x); T('前台身份不能：' + x.slice(0, 30), r.code === '42501', r) }
  T('表开了行级安全', (await q(`select relrowsecurity v from pg_class where relname='game_names'`))[0].v);
} catch (e) { fail++; console.log('FAIL 异常 ' + e.stack) } finally { try { await admin?.end() } catch (_) { } c.stop() }
console.log(`game_names: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
