// 每日球局海报的数据库部分（ADR 0018 拆分 PR 1）：真实 PostgreSQL。
//   查什么：digest_games 口径逐条（女生局 / 私人局 / 已满 / 已取消 / 线下补位 / 封禁发起人 / 球场 hidden·pending·merged / 后台隐藏 / 已开打 / 别的城市 / 当地午夜边界 / 夏令时开始·结束日）；
//           digest_snapshot 幂等、日期范围、只给海报字段（无昵称 / 球局 id / 女生标签）、0 局；
//           digest_get / digest_set_result 状态推进规则；nbq_digest 角色只能执行这两个函数、读不到任何表、不属于别的角色；别的角色碰不到 digests 和这四个函数。
//   查不到什么：9:00 触发（PR 2，发送程序）；出图和存放（PR 3 / 5）。
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };

const c = startCluster(); let pool;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  pool = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 4 }); pool.on('error', () => { });
  const q = (s, p) => pool.query(s, p), one = async (s, p) => (await q(s, p)).rows[0];
  const as = async (role, sql, params) => { const cl = await pool.connect();   // 以某个角色执行：成功 {ok, rows}，失败 {ok:false, err}
    try { await cl.query('begin'); await cl.query(`set local role ${role}`); const r = await cl.query(sql, params); await cl.query('commit'); return { ok: true, rows: r.rows } }
    catch (e) { await cl.query('rollback').catch(() => { }); return { ok: false, err: e.message } } finally { cl.release() } };
  const denied = r => !r.ok && /permission denied/.test(r.err);
  const bad = async (sql, params, re) => { try { await q(sql, params); return false } catch (e) { return re.test(e.message + ' ' + (e.detail || '')) } };

  // ---------- 数据 ----------
  await q(`insert into suburbs(name,postcode,centroid,city,state) values ('Brighton','3186','POINT(145 -37.9)','melb','VIC'), ('Bondi','2026','POINT(151.27 -33.89)','syd','NSW')`);
  const venue = async (name, st = 'active', sub = 'Brighton', pc = '3186', pt = 'POINT(145.0123 -37.9001)') => (await one(`insert into venues(name,short_name,suburb,postcode,location,surfaces,status) values ($1,$1,$2,$3,$4,'{hard}',$5) returning id`, [name, sub, pc, pt, st])).id;
  const VA = await venue('Alpha'), VB = await venue('Bravo'), VHID = await venue('Hidden', 'hidden'), VPEND = await venue('Pending', 'pending'), VMERGED = await venue('Merged', 'merged'), VSYD = await venue('Bondi TC', 'active', 'Bondi', '2026', 'POINT(151.27 -33.89)');
  await q(`update venues set merged_into = $1 where id = $2`, [VA, VMERGED]);
  T('球场城市：悉尼那个自动是 syd', (await one(`select city from venues where id=$1`, [VSYD])).city === 'syd');
  let un = 0; const user = async (nick, status = 'active') => (await one(`insert into users(auth_id,phone_e164,nickname,utr,pact_accepted_at,status) values (gen_random_uuid(),$1,$2,5,now(),$3) returning id`, ['+6140000' + String(++un).padStart(4, '0'), nick, status])).id;
  const H = await user('秘密发起人'), HB = await user('封禁的', 'banned'), HR = await user('审核中的', 'review'), P1 = await user('球友1'), P2 = await user('球友2'), P3 = await user('球友3');
  // 当地日期：以墨尔本时区算「明天」，测试用固定一天（离现在够远会被 digest_snapshot 拒绝，所以口径测试直接调 digest_games 并传入 now）
  const D = '2027-03-10';   // 夏令时内（UTC+11）
  const at = (date, hm, tz = 'Australia/Melbourne') => `(timestamp '${date} ${hm}' at time zone '${tz}')`;
  let sc = 0;
  const game = async (o = {}) => { const code = 'D' + String(++sc).padStart(5, '0');
    const g = await one(`insert into games(share_code,host_id,venue_id,starts_at,duration_min,game_type,capacity,utr_min,utr_max,status,visibility,tags,filled,note) values ($1,$2,$3,${o.start || at(D, '10:00')},90,$4,$5,3,6,$6,$7,$8,$9,$10) returning id`,
      [code, o.host || H, o.venue || VA, o.type || 'doubles', o.cap || 4, o.status || 'open', o.vis || 'public', o.tags || '{}', o.filled || 0, o.note || null]);
    if (o.cancelled) await q(`update games set status='cancelled' where id=$1`, [g.id]);
    if (o.hidden) await q(`update games set admin_hidden_at=now() where id=$1`, [g.id]);
    for (const u of o.join || []) await q(`insert into game_participants(game_id,user_id,status) values ($1,$2,'approved')`, [g.id, u]);
    return { id: g.id, code } };
  const NOW = `timestamptz '2027-03-09 09:00:00+11'`;   // 9:00（墨尔本，夏令时）
  const run = async (city = 'melb', date = D, now = NOW) => (await one(`select digest_games($1, $2::date, ${now}) as g`, [city, date])).g;
  const codes = gs => gs.map(g => g.share_code);

  // ---------- 口径 ----------
  T('0 局：返回空数组（不是 null）', Array.isArray(await run()) && (await run()).length === 0);
  const ok1 = await game({ start: at(D, '10:00'), venue: VA, note: '谁都能来' });
  const ok2 = await game({ start: at(D, '08:30'), venue: VB, cap: 2, type: 'singles', tags: '{newbie,relax}' });
  const ok3 = await game({ start: at(D, '08:30'), venue: VA, join: [P1, P2] });   // 同时段另一个球场：空位 1（容量 4 − 发起人 − 2）
  let gs = await run();
  T('合格的三局都在，按「开打时间 → 球场名 → 分享码」排序', JSON.stringify(codes(gs)) === JSON.stringify([ok3.code, ok2.code, ok1.code]), codes(gs));
  const g3 = gs[0], g2 = gs[1], g1 = gs[2];
  T('空位 = 容量 − 已确认（含发起人）：1 / 1 / 3', g3.spots_left === 1 && g2.spots_left === 1 && g1.spots_left === 3, gs.map(g => g.spots_left));
  T('当地时间字符串、球场短名、区、坐标', g1.time === '10:00' && g2.time === '08:30' && g1.venue === 'Alpha' && g1.suburb === 'Brighton' && Math.abs(g1.lat + 37.9001) < 1e-4 && Math.abs(g1.lng - 145.0123) < 1e-4, g1);
  T('标签原样给（新手友好 / 轻松）、类型和水平区间', JSON.stringify(g2.tags) === JSON.stringify(['newbie', 'relax']) && g2.game_type === 'singles' && g1.game_type === 'doubles' && +g1.utr_min === 3 && +g1.utr_max === 6 && g2.capacity === 2 && g1.duration_min === 90, g2);
  const keys = Object.keys(g1).sort();
  T('只给海报字段：没有昵称 / 头像 / 球局 id / 发起人 / 备注', JSON.stringify(keys) === JSON.stringify(['capacity', 'duration_min', 'game_type', 'lat', 'lng', 'share_code', 'spots_left', 'starts_at', 'suburb', 'tags', 'time', 'utr_max', 'utr_min', 'venue']) && !/秘密发起人|谁都能来/.test(JSON.stringify(gs)) && !JSON.stringify(gs).includes(ok1.id), keys);

  const excl = {};
  excl['女生局'] = await game({ tags: '{women,newbie}' });
  excl['私人局'] = await game({ vis: 'private' });
  excl['已取消'] = await game({ cancelled: true });
  excl['已满（成员数）'] = await game({ cap: 2, join: [P1] });
  excl['已满（线下补位）'] = await game({ cap: 2, filled: 1 });
  excl['已完成'] = await game({ status: 'completed' });
  excl['后台隐藏'] = await game({ hidden: true });
  excl['发起人被封禁'] = await game({ host: HB });
  excl['发起人审核中'] = await game({ host: HR });
  excl['球场 hidden'] = await game({ venue: VHID });
  excl['球场 pending'] = await game({ venue: VPEND });
  excl['球场 merged'] = await game({ venue: VMERGED });
  excl['已开打（now 在开打之后）'] = await game({ start: at(D, '07:00') });
  gs = await run('melb', D, `timestamptz '2027-03-10 07:30:00+11'`);
  T('已开打的局不出：now 过了 07:00 就没有 07:00 那局（其他照旧）', !codes(gs).includes(excl['已开打（now 在开打之后）'].code) && codes(gs).includes(ok1.code));
  gs = await run(); const got = codes(gs);
  for (const [n, g] of Object.entries(excl)) if (n !== '已开打（now 在开打之后）') T('排除：' + n, !got.includes(g.code));
  T('已开打那局：now 在 9:00 前一天时，它是合格的（说明排除原因只有「已开打」）', got.includes(excl['已开打（now 在开打之后）'].code));
  T('通过全部排除项后，其余合格的局数不变（4 = 3 + 07:00 那局）', got.length === 4, got.length);
  T('线下补位 filled 减少空位：容量 4 补 2 人 = 还缺 1', (await (async () => { const g = await game({ filled: 2, start: at(D, '12:00') }); return (await run()).find(x => x.share_code === g.code).spots_left })()) === 1);
  T('已确认的「待处理 / 已拒绝 / 已撤回」不占位', await (async () => { const g = await game({ start: at(D, '13:00') });
    for (const [u, s] of [[P1, 'pending'], [P2, 'rejected'], [P3, 'withdrawn']]) await q(`insert into game_participants(game_id,user_id,status,left_at,decline_reason) values ($1,$2,$3,${s === 'withdrawn' ? 'now()' : 'null'},${s === 'rejected' ? "'pass'" : 'null'})`, [g.id, u, s]);
    return (await run()).find(x => x.share_code === g.code).spots_left === 3 })());

  // 别的城市 / 当地午夜边界
  const gb = async (start) => (await game({ start })).code;
  const first = await gb(at(D, '00:00')), last = await gb(at(D, '23:30')), nextDay = await gb(at('2027-03-11', '00:00')), prevDay = await gb(at('2027-03-09', '23:59')), utcEdge = await gb(at(D, '00:30'));
  gs = await run('melb', D, `timestamptz '2027-03-08 09:00:00+11'`); got.length = 0; got.push(...codes(gs));
  T('当地 00:00 和 23:30 算明天；次日 00:00 和前一天 23:59 不算', got.includes(first) && got.includes(last) && !got.includes(nextDay) && !got.includes(prevDay), got);
  T('当地 00:30（UTC 还是前一天）算明天', got.includes(utcEdge));
  const sydG = await game({ venue: VSYD, start: at(D, '09:00', 'Australia/Sydney') });
  T('悉尼的局不进墨尔本', !(await run()).some(g => g.share_code === sydG.code));
  T('悉尼按悉尼时区出（city 参数生效）：墨尔本 09:00 的局不在悉尼，悉尼 09:00 的在', JSON.stringify(codes(await run('syd'))) === JSON.stringify([sydG.code]) && (await run('syd'))[0].time === '09:00');

  // 夏令时：2026-10-04（开始，当天 23 小时）和 2027-04-04（结束，当天 25 小时）
  const dst = async (date, hms) => { const out = [];
    for (const hm of hms) out.push((await game({ start: at(date, hm), venue: VB })).code);
    return out };
  const [s1, s2, s3] = await dst('2026-10-04', ['00:10', '23:50', '23:59']), s4 = await gb(at('2026-10-05', '00:00')), s0 = await gb(at('2026-10-03', '23:59'));
  gs = await run('melb', '2026-10-04', `timestamptz '2026-10-03 09:00:00+10'`);
  T('夏令时开始日（23 小时）：00:10 / 23:50 / 23:59 都在，前后一天的不在', JSON.stringify(codes(gs).sort()) === JSON.stringify([s1, s2, s3].sort()) && !codes(gs).includes(s4) && !codes(gs).includes(s0) && gs[0].time === '00:10' && gs[2].time === '23:59', codes(gs));
  const [e1, e2] = await dst('2027-04-04', ['00:10', '23:50']), e3 = await gb(at('2027-04-05', '00:00')), e0 = await gb(at('2027-04-03', '23:59'));
  gs = await run('melb', '2027-04-04', `timestamptz '2027-04-03 09:00:00+11'`);
  T('夏令时结束日（25 小时）：当天两局都在，前后一天的不在', JSON.stringify(codes(gs)) === JSON.stringify([e1, e2]) && !codes(gs).includes(e3) && !codes(gs).includes(e0), codes(gs));
  T('夏令时结束日 02:30 出现两次，在库里是不同时刻；各自显示当地 02:30', await (async () => { const a = await game({ start: `timestamptz '2027-04-04 02:30:00+11'`, venue: VB }), b = await game({ start: `timestamptz '2027-04-04 02:30:00+10'`, venue: VB });
    const r = (await run('melb', '2027-04-04', `timestamptz '2027-04-03 09:00:00+11'`)).filter(g => g.time === '02:30'); return r.length === 2 && r[0].starts_at !== r[1].starts_at && codes(r).includes(a.code) && codes(r).includes(b.code) })());

  // ---------- digest_snapshot ----------
  T('不认识的城市 / 空日期：invalid', await bad(`select digest_snapshot('xxx', current_date)`, [], /city_or_date/) && await bad(`select digest_snapshot('melb', null)`, [], /city_or_date/));
  T('日期范围：昨天和 3 天后都拒绝', await bad(`select digest_snapshot('melb', (now() at time zone 'Australia/Melbourne')::date - 1)`, [], /invalid/) && await bad(`select digest_snapshot('melb', (now() at time zone 'Australia/Melbourne')::date + 3)`, [], /invalid/));
  const tmr = (await one(`select ((now() at time zone 'Australia/Melbourne')::date + 1)::text d`)).d;
  let snap = (await one(`select digest_snapshot('melb', $1::date) s`, [tmr])).s;
  T('没有合格的局：也冻结一行，game_count 0、spots_total 0、status snapshot', snap.status === 'snapshot' && snap.snapshot.game_count === 0 && snap.snapshot.spots_total === 0 && Array.isArray(snap.snapshot.games) && snap.for_date === tmr && snap.city === 'melb' && snap.snapshot.tz === 'Australia/Melbourne', snap);
  // 加一局明天的，再调：原样返回（冻结）
  const addTomorrow = async hm => { const g = await one(`insert into games(share_code,host_id,venue_id,starts_at,duration_min,game_type,capacity,utr_min,utr_max) values ($1,$2,$3,(timestamp '${tmr} ${hm}' at time zone 'Australia/Melbourne'),90,'doubles',4,3,6) returning id`, ['T' + (++sc), H, VA]); return g.id };
  await addTomorrow('23:30');
  const snap2 = (await one(`select digest_snapshot('melb', $1::date) s`, [tmr])).s;
  T('再调一次：同一行、同样内容（冻结，不因新发的局改变）', snap2.id === snap.id && snap2.snapshot.game_count === 0 && JSON.stringify(snap2.snapshot) === JSON.stringify(snap.snapshot));
  T('digests 只有一行（unique(city, for_date)）', +(await one(`select count(*) n from digests`)).n === 1 && await bad(`insert into digests(city,for_date,snapshot) values ('melb', $1::date, '{}')`, [tmr], /duplicate key/));
  const tmr2 = (await one(`select ((now() at time zone 'Australia/Melbourne')::date + 2)::text d`)).d;
  await addTomorrow('09:00'); const dayAfter = await one(`select (timestamp '${tmr2} 09:15' at time zone 'Australia/Melbourne') t`);
  await q(`insert into games(share_code,host_id,venue_id,starts_at,duration_min,game_type,capacity,utr_min,utr_max) values ('T9999',$1,$2,$3,60,'singles',2,3,6)`, [H, VB, dayAfter.t]);
  const s3d = (await one(`select digest_snapshot('melb', $1::date) s`, [tmr2])).s;
  T('后天的快照：只含后天那一局，spots_total = 空位之和', s3d.snapshot.game_count === 1 && s3d.snapshot.games[0].share_code === 'T9999' && s3d.snapshot.spots_total === 1 && s3d.snapshot.games[0].time === '09:15', s3d.snapshot);
  T('快照整体不含昵称 / 球局 id', !/秘密发起人/.test(JSON.stringify(s3d)));

  // ---------- digest_get / digest_set_result ----------
  const get = async (d = null, city = 'melb') => (await one(`select digest_get($1, $2::date) g`, [city, d])).g;
  T('digest_get 给日期：那一行；没有的日期 / 城市：null', (await get(tmr)).id === snap.id && (await get('2020-01-01')) === null && (await get(tmr, 'syd')) === null);
  T('digest_get 不给日期：最早一个还没出图的（明天那行）', (await get()).for_date === tmr);
  const setr = (d, st, f, e) => q(`select digest_set_result('melb', $1::date, $2, $3::jsonb, $4)`, [d, st, f === undefined ? null : JSON.stringify(f), e === undefined ? null : e]);
  const badRes = [['状态 snapshot', `'snapshot', null, null`], ['rendered 没文件（空数组）', `'rendered', '[]', null`], ['rendered 文件 null', `'rendered', null, null`], ['文件 19 个', `'rendered', '${JSON.stringify(Array.from({ length: 19 }, (_, i) => 'a/' + i + '.jpg'))}', null`],
    ['文件名带空格', `'rendered', '["../x y"]', null`], ['文件名不是字符串', `'rendered', '[1]', null`], ['文件名含 ..', `'rendered', '["a/../b.jpg"]', null`], ['文件名以 / 开头', `'rendered', '["/a.jpg"]', null`], ['failed 没错误码', `'failed', null, ''`]];
  for (const [n, a] of badRes) T('digest_set_result 拒绝：' + n, await bad(`select digest_set_result('melb', '${tmr}'::date, ${a})`, [], /invalid/));
  T('没出图就记「已发邮件」：拒绝', await bad(`select digest_set_result('melb', $1::date, 'mailed', '["a.jpg"]', null)`, [tmr], /order/));
  T('不存在的日期：not_found', await bad(`select digest_set_result('melb', '2020-01-01', 'failed', null, 'x')`, [], /not_found/));
  await setr(tmr, 'failed', undefined, 'render_timeout');
  let row = await one(`select * from digests where id=$1`, [snap.id]);
  T('failed：记错误码、files 不变、快照不变', row.status === 'failed' && row.error === 'render_timeout' && row.files.length === 0 && JSON.stringify(row.snapshot) === JSON.stringify(snap.snapshot));
  T('failed 的行 digest_get（不给日期）还会被取到（要重出图）', (await get()).status === 'failed');
  await setr(tmr, 'rendered', ['digest/melb/' + tmr + '/01.jpg', 'digest/melb/' + tmr + '/02.jpg']);
  row = await one(`select * from digests where id=$1`, [snap.id]);
  T('rendered：存放键、渲染时间，错误清掉', row.status === 'rendered' && row.files.length === 2 && row.rendered_at && row.error === null);
  T('已出图的行不再被「不给日期」取到', (await get()) === null || (await get()).for_date !== tmr);
  await setr(tmr, 'mailed', ['digest/melb/' + tmr + '/01.jpg']);
  row = await one(`select * from digests where id=$1`, [snap.id]); T('mailed：记邮件时间', row.status === 'mailed' && row.mailed_at && row.files.length === 1);
  await setr(tmr, 'rendered', ['digest/melb/' + tmr + '/01b.jpg']);
  T('已发邮件后重出图：回到 rendered（邮件时间保留，等下一次发）', (await one(`select status, mailed_at from digests where id=$1`, [snap.id])).status === 'rendered');
  T('digest_set_result 改不了快照', JSON.stringify((await one(`select snapshot from digests where id=$1`, [snap.id])).snapshot) === JSON.stringify(snap.snapshot));

  // ---------- 角色与权限 ----------
  T('nbq_digest：NOLOGIN、NOINHERIT', await (async () => { const r = await one(`select rolcanlogin, rolinherit from pg_roles where rolname='nbq_digest'`); return r && !r.rolcanlogin && !r.rolinherit })());
  T('nbq_digest 不属于任何别的角色', +(await one(`select count(*) n from pg_auth_members m join pg_roles r on r.oid = m.member where r.rolname='nbq_digest'`)).n === 0);
  let r = await as('nbq_digest', `select digest_get('melb', $1::date) g`, [tmr]); T('nbq_digest 能读快照', r.ok && r.rows[0].g.for_date === tmr, r);
  r = await as('nbq_digest', `select digest_set_result('melb', $1::date, 'failed', null, 'x')`, [tmr]); T('nbq_digest 能写出图结果', r.ok, r);
  for (const t of ['digests', 'users', 'games', 'venues', 'game_participants', 'notifications', 'admin_users', 'app_switches', 'schema_migrations'])
    { r = await as('nbq_digest', `select count(*) from ${t}`); T('nbq_digest 读不到 ' + t, denied(r), r) }
  r = await as('nbq_digest', `update digests set status='mailed'`); T('nbq_digest 不能直接改 digests', denied(r), r);
  r = await as('nbq_digest', `delete from digests`); T('nbq_digest 不能直接删 digests', denied(r), r);
  r = await as('nbq_digest', `select digest_snapshot('melb', $1::date)`, [tmr]); T('nbq_digest 不能调 digest_snapshot（冻结归发送程序）', denied(r), r);
  r = await as('nbq_digest', `select digest_games('melb', $1::date)`, [tmr]); T('nbq_digest 不能调 digest_games', denied(r), r);
  r = await as('nbq_digest', `select count(*) from nbq_me()`); T('nbq_digest 调不了别的业务函数（nbq_me）', denied(r) || !r.ok, r);
  r = await as('nbq_digest', `select api_handoff_new('x')`); T('nbq_digest 调不了 api_*', denied(r), r);
  const fnPrivs = (await q(`select p.oid::regprocedure::text f from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prokind='f' and has_function_privilege('nbq_digest', p.oid, 'execute')
     and not exists (select 1 from pg_depend d where d.objid=p.oid and d.deptype='e')`)).rows.map(x => x.f).sort();
  T('nbq_digest 能执行的业务函数恰好是这四个（读 / 写 × 日 / 周）', JSON.stringify(fnPrivs) === JSON.stringify(['digest_get(text,date)', 'digest_get(text,date,text)', 'digest_set_result(text,date,text,jsonb,text)', 'digest_set_result(text,date,text,jsonb,text,text)']), fnPrivs);
  for (const role of ['nbq_user', 'nbq_viewer', 'nbq_admin', 'anon', 'authenticated']) {
    r = await as(role, `select count(*) from digests`); T(role + ' 读不到 digests', denied(r), r);
    for (const f of [`digest_snapshot('melb', current_date)`, `digest_games('melb', current_date)`, `digest_get('melb', null)`, `digest_set_result('melb', current_date, 'failed', null, 'x')`]) {
      r = await as(role, `select ${f}`); T(role + ' 不能调 ' + f.split('(')[0], denied(r), r) } }
  r = await as('nbq_service', `select digest_snapshot('melb', $1::date) s`, [tmr]); T('nbq_service 能调 digest_snapshot（9:00 发送程序），拿到已冻结的那行', r.ok && r.rows[0].s.for_date === tmr, r);
  r = await as('nbq_service', `select digest_games('melb', $1::date) g`, [tmr]); T('nbq_service 能调 digest_games', r.ok, r);
  r = await as('nbq_service', `select count(*) from digests`); T('nbq_service 能读 digests（后台页 / 重出图用）', r.ok, r);
  r = await as('nbq_service', `select digest_get('melb', null)`); T('nbq_service 不能调 digest_get（出图 CI 专用）', denied(r), r);

  // ---------- 每周球局（Issue #1485 PR 1）：kind='week'，自然周（周一到周日）----------
  const wk = async (d = null, city = 'melb') => (await one(`select digest_week_snapshot($1, $2::date) s`, [city, d])).s;
  const mons = await one(`select (date_trunc('week', now() at time zone 'Australia/Melbourne'))::date::text this_mon, (date_trunc('week', now() at time zone 'Australia/Melbourne') + interval '7 days')::date::text next_mon, (date_trunc('week', now() at time zone 'Australia/Melbourne') + interval '14 days')::date::text mon2, (date_trunc('week', now() at time zone 'Australia/Melbourne') + interval '13 days')::date::text sun1`);
  const NM = mons.next_mon;
  const dayOf = async n => (await one(`select (date '${NM}' + ${n})::text d`)).d;
  const [mon0, sun0, wed1, sun1, mon2d] = [await dayOf(-8), await dayOf(-1), await dayOf(2), await dayOf(6), await dayOf(7)];
  const wIn1 = await game({ start: at(NM, '00:00'), venue: VA }), wIn2 = await game({ start: at(sun1, '23:30'), venue: VB, cap: 2, type: 'singles' }), wIn3 = await game({ start: at(wed1, '12:00'), venue: VA, join: [P1] });
  const wOutPrev = await game({ start: at(sun0, '23:59') }), wOutNext = await game({ start: at(mon2d, '00:00') }), wOutWomen = await game({ start: at(wed1, '13:00'), tags: '{women}' }), wOutFull = await game({ start: at(wed1, '14:00'), cap: 2, join: [P1] }), wOutPriv = await game({ start: at(wed1, '15:00'), vis: 'private' });
  T('周快照：给下周任意一天 → 冻结成那一周的周一，kind=week，week_end=周日', await (async () => { const s = await wk(wed1);
    return s.kind === 'week' && s.for_date === NM && s.snapshot.for_date === NM && s.snapshot.week_end === sun1 && s.snapshot.kind === 'week' && s.status === 'snapshot' && s.snapshot.tz === 'Australia/Melbourne' })());
  let w = await wk(NM); const wc = codes(w.snapshot.games);
  T('周快照窗口：周一 00:00、周日 23:30、周中都在；前一周周日 23:59、下下周一 00:00 不在', [wIn1, wIn2, wIn3].every(g => wc.includes(g.code)) && !wc.includes(wOutPrev.code) && !wc.includes(wOutNext.code), wc);
  T('周快照口径与日版一致：女生局 / 已满 / 私人局都不在', !wc.includes(wOutWomen.code) && !wc.includes(wOutFull.code) && !wc.includes(wOutPriv.code));
  T('周快照：game_count / spots_total 对得上、按开打时间排序、不含昵称和球局 id', w.snapshot.game_count === w.snapshot.games.length && w.snapshot.spots_total === w.snapshot.games.reduce((a, g) => a + g.spots_left, 0)
    && w.snapshot.games.every((g, i, a) => !i || a[i - 1].starts_at <= g.starts_at) && !/秘密发起人/.test(JSON.stringify(w)) && !JSON.stringify(w).includes(wIn1.id) && w.snapshot.games.find(g => g.share_code === wIn3.code).spots_left === 2);
  await game({ start: at(wed1, '16:00') });
  const w2 = await wk(NM);
  T('周快照冻结：新发的局不改快照，同一行同内容；换成周内另一天调也是同一行', w2.id === w.id && JSON.stringify(w2.snapshot) === JSON.stringify(w.snapshot) && (await wk(sun1)).id === w.id);
  T('周快照只有一行，且和日快照互不干扰（同 city 同 for_date 可各有一行）', await (async () => {
    // 周六（墨尔本）时前面「后天」的日快照就是下周一这一行，已经在了（12-19 周六整天 main 红）
    await q(`insert into digests(city,kind,for_date,snapshot) values ('melb','day',$1::date,'{}') on conflict (city, kind, for_date) do nothing`, [NM]);
    const d = (await one(`select digest_get('melb', $1::date) g`, [NM])).g, wg = (await one(`select digest_get('melb', $1::date, 'week') g`, [NM])).g;
    return +(await one(`select count(*) n from digests where kind='week' and for_date=$1::date`, [NM])).n === 1 && d.kind === 'day' && d.id !== w.id && wg.id === w.id && await bad(`insert into digests(city,kind,for_date,snapshot) values ('melb','week',$1::date,'{}')`, [NM], /duplicate key/) })());
  T('日快照只认 day 行：同日期有周行时，digest_snapshot 不会把周行当日行', await (async () => { await q(`insert into digests(city,kind,for_date,snapshot) values ('melb','week',$1::date,$2) on conflict (city, kind, for_date) do nothing`, [tmr, JSON.stringify({ x: 1 })]);   // 周日（墨尔本）时明天就是下周一，前面已经有这一周行（12-27 周日整天 main 红）
    const s = (await one(`select digest_snapshot('melb', $1::date) s`, [tmr])).s; return s.kind === 'day' && s.id === snap.id })());
  T('本周（不给日期）：for_date = 当地本周周一；上周 / 下下周 / 未知城市 / 日期乱给：invalid', (await wk()).for_date === mons.this_mon && await bad(`select digest_week_snapshot('melb', $1::date)`, [mon0], /date/) && await bad(`select digest_week_snapshot('melb', $1::date)`, [mons.mon2], /date/)
    && await bad(`select digest_week_snapshot('xxx')`, [], /city_or_date/) && await bad(`select digest_games_range('melb', $1::date, $1::date, now())`, [NM], /city_or_date/) && await bad(`select digest_games_range('melb', $2::date, $1::date, now())`, [NM, mon2d], /city_or_date/));
  T('digest_get 的 kind：不给日期按 kind 取最早未出图的；kind 乱给 invalid', (await one(`select digest_get('melb', null, 'week') g`)).g.kind === 'week' && await bad(`select digest_get('melb', null, 'month')`, [], /kind/) && await bad(`select digest_set_result('melb', '${NM}', 'failed', null, 'x', 'month')`, [], /kind/));
  const dayBefore = (await one(`select status from digests where kind='day' and city='melb' and for_date=$1::date`, [NM])).status;   // 周日时 NM 就是明天，那行前面被写过 failed
  await q(`select digest_set_result('melb', $1::date, 'rendered', '["posters/melb/week-${NM}/a.jpg"]', null, 'week')`, [NM]);
  T('digest_set_result 带 week：只改周行，日行不动', (await one(`select status from digests where kind='week' and city='melb' and for_date=$1::date`, [NM])).status === 'rendered' && (await one(`select status from digests where kind='day' and city='melb' and for_date=$1::date`, [NM])).status === dayBefore);
  T('digest_set_result 不带 kind = 日行（老调用兼容）；周行日期对不上日行 → not_found', await bad(`select digest_set_result('melb', '${mons.this_mon}', 'failed', null, 'x')`, [], /not_found/));
  // 周窗口 × 夏令时：开始周（2026-09-28 ~ 10-04，一周 167 小时）、结束周（2027-03-29 ~ 04-04，一周 169 小时）
  const wide = async (city, f, t) => (await one(`select digest_games_range($1, $2::date, $3::date, timestamptz '2026-01-01 00:00:00+11') g`, [city, f, t])).g;
  const dstWeek = async (from, mid, endd, after, before) => { const a = (await game({ start: at(from, '00:10'), venue: VB })).code, b = (await game({ start: at(mid, '12:00'), venue: VB })).code, c = (await game({ start: at(endd, '23:50'), venue: VB })).code, x = await gb(at(after, '00:00')), y = await gb(at(before, '23:59'));
    const r = codes(await wide('melb', from, after)); return r.includes(a) && r.includes(b) && r.includes(c) && !r.includes(x) && !r.includes(y) };
  T('夏令时开始周（周一到周日跨切换）：周一 00:10、周中、周日 23:50 都在，前后一周的不在', await dstWeek('2026-09-28', '2026-10-02', '2026-10-04', '2026-10-05', '2026-09-27'));
  T('夏令时结束周：同上', await dstWeek('2027-03-29', '2027-04-02', '2027-04-04', '2027-04-05', '2027-03-28'));
  T('周窗口 = 7 个当地日（用 digest_games_range 取 7 天 = 逐日 digest_games 拼起来）', await (async () => { const all = codes(await wide('melb', '2027-03-29', '2027-04-05')); const parts = []; for (let i = 0; i < 7; i++) parts.push(...codes(await one(`select digest_games('melb', (date '2027-03-29' + $1::int), timestamptz '2026-01-01 00:00:00+11') g`, [i]).then(r => r.g)));
    return JSON.stringify(all) === JSON.stringify(parts) && all.length >= 3 })());
  T('日版行为不变：digest_games 与 digest_games_range(D, D+1) 逐字相同', JSON.stringify(await run()) === JSON.stringify((await one(`select digest_games_range('melb', $1::date, $1::date + 1, ${NOW}) g`, [D])).g));
  for (const [role, can] of [['nbq_service', true], ['nbq_digest', false], ['nbq_user', false], ['nbq_admin', false], ['nbq_viewer', false], ['anon', false], ['authenticated', false]]) {
    r = await as(role, `select digest_week_snapshot('melb') s`); T(role + (can ? ' 能' : ' 不能') + '调 digest_week_snapshot', can ? r.ok : denied(r), r);
    r = await as(role, `select digest_games_range('melb', current_date, current_date + 1, now()) s`); T(role + (can ? ' 能' : ' 不能') + '调 digest_games_range', can ? r.ok : denied(r), r) }

  // 可重复执行：迁移文件再跑一遍，不报错、不丢数据
  const fs = await import('fs'); const mig = fs.readFileSync(path.join(DIR, 'server/migrations/20261216_digest_week.sql'), 'utf8'); const nBefore = +(await one(`select count(*) n from digests`)).n;
  let again = true; try { await q(mig); await q(mig) } catch (e) { again = e.message }
  T('迁移文件可重复执行，数据还在', again === true && +(await one(`select count(*) n from digests`)).n === nBefore && nBefore >= 2 && +(await one(`select count(*) n from schema_migrations where version='20261216_digest_week'`)).n === 1 && +(await one(`select count(*) n from pg_proc where proname in ('digest_get','digest_set_result')`)).n === 4, again);
} catch (e) { fail++; console.log('FAIL 异常', e.stack || e.message) }
finally { try { await pool?.end() } catch (_) { } c.stop() }
console.log(`digest: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
