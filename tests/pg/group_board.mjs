// 一个群一个链接（#2181 第 1 步，ADR 0041）：写名字报名、认回名字、退出、候补自动顶上、当天补位要本人点、同时抢最后一位、撤销、防刷、权限。
import fs from 'fs'; import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const c = startCluster(); let admin, api;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  admin = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 3 });
  const q = async (s, p) => (await admin.query(s, p)).rows;
  const mig = fs.readFileSync(path.join(DIR, 'server/migrations/20270224_group_board.sql'), 'utf8');
  let e1 = null; try { await q(mig); await q(mig) } catch (e) { e1 = e.message } T('迁移连跑两次不报错', !e1, e1);
  await q('create role gb_api login in role nbq_user, nbq_service');
  api = new pg.Pool({ host: c.host, port: c.port, user: 'gb_api', database: 'nbq', max: 12 });
  // 以前台身份调（和接口层一样：一个事务里换角色、写 nbq.uid）；报错时返回 "错误码:detail"
  const as = async (uid, sql, p) => { const cl = await api.connect(); try { await cl.query('begin'); await cl.query('set local role nbq_user'); await cl.query("select set_config('nbq.uid', $1, true)", [uid || '']);
    const r = (await cl.query(sql, p)).rows[0]; await cl.query('commit'); return r && Object.values(r)[0] } catch (e) { await cl.query('rollback'); return e.message + (e.detail ? ':' + e.detail : '') } finally { cl.release() } };
  const H = (await q(`insert into users(auth_id, phone_e164, nickname, utr) values (gen_random_uuid(), '+61400000401', 'Han Liu', 5) returning id`))[0].id;
  const V = (await q(`insert into venues(name, short_name, suburb, location) values ('Malvern Tennis Club','Malvern TC','Malvern', st_makepoint(145.05, -37.86)::geography) returning id`))[0].id;
  const mkBoard = async code => (await q('insert into group_boards(host_id, code) values ($1,$2) returning id', [H, code]))[0].id;
  const mkGame = async (b, cap, at = `now() + interval '3 days'`) => (await q(`insert into group_games(board_id, venue_id, starts_at, duration_min, capacity) values ($1,$2,${at},120,$3) returning id`, [b, V, cap]))[0].id;
  const K = n => 'key_' + String(n).padStart(24, '0'), C = 'aaaaaaaaaaaa', C2 = 'bbbbbbbbbbbb';
  const B = await mkBoard(C), B2 = await mkBoard(C2), G = await mkGame(B, 2);
  const join = (k, name, claim = false, g = G, code = C, uid) => as(uid, 'select api_gb_signup($1,$2,$3,$4,$5)', [code, g, K(k), name, claim]);
  const self = (k, a, g = G, code = C) => as(null, 'select api_gb_self($1,$2,$3,$4)', [code, g, K(k), a]);
  const list = async (g = G) => (await q(`select p.name || ':' || s.state as x from group_signups s join group_people p on p.id = s.person_id where s.game_id=$1 order by s.id`, [g])).map(r => r.x).join();
  const logs = async (g = G) => (await q(`select p.name || ':' || l.kind as x from group_log l join group_people p on p.id = l.person_id where l.game_id=$1 order by l.id`, [g])).map(r => r.x).join();

  // 报名、认人
  T('不登录，写个名字就报上', await join(1, ' 小李 ') === 'in');
  T('同一部手机再点：不会报成两个', await join(1, '别的名字') === 'in' && await list() === '小李:in', await list());
  T('同名（空格、大小写不算）→ 问「是你吗」', await join(2, '小 李') === 'name_taken:ask');
  T('点「是我」认回那一行，名单不多一个人', await join(2, '小李', true) === 'in' && await list() === '小李:in', await list());
  T('认回后旧手机不再是他', await self(1, 'leave') === 'not_in_game');
  await q(`update group_people set user_id=$1 where name='小李'`, [H]);
  T('留过手机号的名字别人认领不了', await join(3, '小李', true) === 'name_taken:locked');
  T('换了手机但登录了同一个账号：还是他', await join(4, null, false, G, C, H) === 'in' && await list() === '小李:in');
  await q('update group_people set user_id=null');
  const bad = [await join(5, ''), await join(5, '一二三四五六七八九十一二三'), await join(5, '加微信 abc'), await as(null, 'select api_gb_signup($1,$2,$3,$4)', [C, G, 'short', 'Tom'])];
  T('空名字、超过 12 字、带联系方式、随机码太短都不收', bad[0] === 'invalid:name' && bad[1] === 'invalid:name' && /^nickname_not_allowed/.test(bad[2]) && bad[3] === 'invalid:key', bad);

  // 候补与自动顶上
  T('第 2 位报上、第 3、4 位排候补', await join(5, 'Kevin') === 'in' && await join(6, '老周') === 'wait' && await join(7, 'Amy') === 'wait', await list());
  T('退出后第一位候补自动补上', await self(5, 'leave') === 'out' && await list() === '小李:in,Kevin:out,老周:in,Amy:wait', await list());
  T('群主看得到：Kevin 退出、老周补上', (await logs()).endsWith('Kevin:leave,老周:promote'), await logs());
  T('退出的人再报：排到候补最后', await join(5) === 'wait' && (await list()).endsWith('Amy:wait,Kevin:wait'), await list());
  T('刚点错可以撤销，不留退出记录', await self(5, 'undo') === 'out' && !(await list()).includes('Kevin') && !(await logs()).endsWith('leave'), [await list(), await logs()]);
  await q(`update group_signups set at = now() - interval '2 minutes' where person_id = (select id from group_people where name='Amy')`);
  T('过了 1 分钟的撤销按退出算', await self(7, 'undo') === 'out' && (await logs()).endsWith('Amy:leave'), await logs());

  // 当天空出来的位：先占着，本人点了才算（用球场当地日期，场次放在当天最后一分钟，半夜跑也是同一天）
  const D = await mkGame(B, 2, `((now() at time zone 'Australia/Melbourne')::date + time '23:59:59') at time zone 'Australia/Melbourne'`);
  await join(2, null, false, D); await join(1, '小王', false, D); await join(6, null, false, D); await join(7, null, false, D); await self(1, 'leave', D);
  T('当天补位：第一位候补先占着，不会越过他', await list(D) === '小李:in,小王:out,老周:hold,Amy:wait', await list(D));
  T('本人点「我能来」才算', await self(6, 'accept', D) === 'in' && (await logs(D)).endsWith('老周:hold,老周:promote'), await logs(D));

  // 同时抢最后一位；同时退出
  const R = await mkGame(B2, 3), got = await Promise.all(Array.from({ length: 10 }, (_, i) => join(20 + i, '人' + i, false, R, C2)));
  T('10 人同时报 3 个位：正好 3 人报上、7 人候补', got.filter(x => x === 'in').length === 3 && got.filter(x => x === 'wait').length === 7, got);
  const ins = got.map((x, i) => x === 'in' ? 20 + i : 0).filter(Boolean); await Promise.all(ins.map(k => self(k, 'leave', R, C2)));
  const st = (await q('select state, count(*)::int n from group_signups where game_id=$1 group by 1', [R])).reduce((a, r) => ({ ...a, [r.state]: r.n }), {});
  T('3 人同时退出：补上 3 人，不多不少', st.in === 3 && st.wait === 4 && st.out === 3, st);

  // 拦得住的
  T('链接不对、场次不属于这个群 → 不存在', await join(30, 'X', false, G, 'zzzzzzzzzzzz') === 'not_found' && await join(30, 'X', false, G, C2) === 'not_found');
  await q('update group_signups set state=$1, removed=true where person_id=(select id from group_people where name=$2)', ['out', '老周']);
  T('被群主移出：本人不能再报这一场', await join(6) === 'removed_from_game');
  await q('update group_boards set paused=true where id=$1', [B]); T('暂停报名', await join(8, 'Lily') === 'join_not_allowed:paused'); await q('update group_boards set paused=false');
  await q(`insert into group_people(board_id, name, name_key) select $1, 'n' || i, 'n' || i from generate_series(1, 40) i`, [B]);
  T('一小时冒出 40 个新名字就先停', await join(9, 'Nina') === 'rate_limited:3600');
  await q('update group_games set cancelled_at=now() where id=$1', [G]); T('取消的场次报不了', await join(2) === 'game_closed');
  await q(`update group_games set cancelled_at=null, starts_at=now() - interval '1 minute' where id=$1`, [G]); T('开打了报不了、退不了', await join(2) === 'game_started' && await self(2, 'leave') === 'game_started');
  await q('update group_boards set active=false where id=$1', [B]); T('停用的群 → 不存在', await join(2) === 'not_found');
  T('前台账号读不到表', /permission denied/.test(await as(H, 'select count(*) from group_people')) && /permission denied/.test(await as(H, 'select nbq_gb_fill($1)', [G])));
  T('库里不存随机码原文', !(await q('select 1 from group_people where key_hash like $1', ['key_%'])).length);
} finally { try { await api?.end(); await admin?.end() } catch (_) { } c.stop() }
console.log(`group_board: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
