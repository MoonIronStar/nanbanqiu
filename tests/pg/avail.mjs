// 「留个时间」（Issue #1676，迁移 20270201–06）：真实 PostgreSQL 上走接口层。
//   为什么：撮合、两人各自回答、隐私（别人的时间表 / 经纬度 / 回答永远不返回）、熄灭开关全在库函数里，只有真库能证明。
//   查什么：迁移可重复执行、越权读写被拒、非法时段、每条配对条件各一个反例、单方同意看不出、都同意才建局、并发只出一条引荐 / 一个局、
//   取消 / 撤回 / 过期、推荐类提醒每天 1 条、「有现成的局」触发器、发送前作废、注销与导出。查不到：真推送到手机、页面长相。
import fs from 'fs'; import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
const { handleApi } = await import(path.join(DIR, 'server/api/handler.mjs')), { makeVerifier } = await import(path.join(DIR, 'server/api/jwt.mjs')), { makeDb } = await import(path.join(DIR, 'server/api/db.mjs'));
const { dispatch } = await import(path.join(DIR, 'server/notify/sender.mjs'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };

const c = startCluster(); let admin;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  admin = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 4 });
  const q = async (s, p) => (await admin.query(s, p)).rows;
  await q(`create role nbq_api login in role nbq_user, nbq_service`);
  for (const f of ['20270201_avail_kinds', '20270202_avail', '20270203_avail_export', '20270204_avail_events', '20270205_avail_followup', '20270206_avail_hardening', '20270207_avail_venue_tbd', '20270208_avail_save_from', '20270209_avail_review', '20270210_avail_review2', '20270211_avail_filter', '20270212_avail_held', '20270213_avail_pair', '20270301_avail_once']) {
    let ok = true; try { await admin.query(fs.readFileSync(path.join(DIR, `server/migrations/${f}.sql`), 'utf8')) } catch (e) { ok = e.message }
    T(`迁移 ${f} 再跑一遍不报错`, ok === true, ok);
  }
  // 统计按入口分行（I5）单独一行跑，排在上面那串之后（上面重跑 20270213 会把 avail_stats 换回旧的）
  { let ok = true; try { await admin.query(fs.readFileSync(path.join(DIR, 'server/migrations/20270302_avail_stats_trig.sql'), 'utf8')) } catch (e) { ok = e.message } T('迁移 20270302_avail_stats_trig 再跑一遍不报错', ok === true, ok) }

  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = { ...(await crypto.subtle.exportKey('jwk', kp.publicKey)), alg: 'ES256', kid: 'k1' }, U = 'https://t.supabase.co', ISS = U + '/auth/v1';
  const b64 = x => Buffer.from(x).toString('base64url');
  const token = async sub => { const h = b64(JSON.stringify({ alg: 'ES256', kid: 'k1' })), p = b64(JSON.stringify({ iss: ISS, aud: 'authenticated', sub, exp: Math.floor(Date.now() / 1000) + 900 }));
    return h + '.' + p + '.' + b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, kp.privateKey, new TextEncoder().encode(h + '.' + p))) };
  const verify = makeVerifier({ url: U, fetch: async () => ({ ok: true, json: async () => ({ keys: [jwk] }) }) });
  const deps = { verify, db: makeDb(async () => { const cl = new pg.Client({ host: c.host, port: c.port, user: 'nbq_api', database: 'nbq' }); await cl.connect(); return cl }) };
  const call = async (method, p, tok, body) => { const init = { method, headers: tok ? { Authorization: 'Bearer ' + tok } : {} };
    if (body !== undefined) init.body = JSON.stringify(body);
    const r = await handleApi(new Request('https://x.test' + p, init), deps); let j = null; try { j = await r.clone().json() } catch (_) { } return { s: r.status, j } };

  const who = {}, tk = {}; let n = 0;
  const add = async (k, utr, o = {}) => { const auth = `${String(++n).padStart(8, '0')}-aaaa-4aaa-8aaa-aaaaaaaaaaaa`;
    who[k] = (await q(`insert into users(auth_id, phone_e164, nickname, utr, pact_accepted_at, invite_from) values ($1,$2,$3,$4,$5,$6) returning id`,
      [auth, '+61400000' + String(100 + n), '球友' + k, utr, o.pact === false ? null : new Date(), o.invite || 'all']))[0].id; tk[k] = await token(auth) };
  await add('A', 5.0); await add('B', 5.5);
  const V1 = (await q(`insert into venues(name, short_name, suburb, location) values ('Near Courts','Near','Glen Iris', st_makepoint(145.05,-37.86)::geography) returning id`))[0].id;
  await q(`insert into venues(name, short_name, suburb, location) values ('Next Courts','Next','Camberwell', st_makepoint(145.07,-37.84)::geography), ('Far Courts','Far','Werribee', st_makepoint(144.66,-37.90)::geography)`);
  const day = async i => (await q(`select (city_today('melb') + $1::int)::text d`, [i]))[0].d;
  // 配对用例一律用后天（d2）起的日子：22 点后库里有意不配明早的时段（20270301 的 nbq_avail_wake），用「明天」会让测试在当地 22–24 点必红。明天的规则在下面「夜里不配太早的时段」单独测
  const d2 = await day(2), d3 = await day(3), d4 = await day(4), d5 = await day(5), past = await day(-1);
  const near = { lat: -37.86, lng: 145.05 }, far = { lat: -33.87, lng: 151.21 };
  const S = (d, p) => ({ day: d, part: p });
  const set = (k, slots, loc = near) => call('PUT', '/api/avail', tk[k], { city: 'melb', slots, ...loc });
  const state = async k => (await call('GET', '/api/avail?city=melb', tk[k])).j;
  const peers = async (k, loc = near) => (await call('POST', '/api/avail/peers', tk[k], { city: 'melb', ...loc })).j;
  const answer = (k, id, a) => call('POST', '/api/avail/intros/' + id, tk[k], { answer: a });
  const wipe = async () => { await q('delete from avail_intros'); await q('delete from avail_slots'); await q('delete from notifications'); await q('delete from rate_hits') };
  const kinds = async k => (await q(`select kind::text from notifications where user_id = $1 order by id`, [who[k]])).map(r => r.kind);

  // —— 登录、格式、时段 ——
  let r = await call('GET', '/api/avail?city=melb', null); T('没登录读不到', r.s === 401, r);
  r = await call('PUT', '/api/avail', null, { city: 'melb', slots: [] }); T('没登录不能存', r.s === 401, r);
  r = await call('PUT', '/api/avail', 'bad.token.x', { city: 'melb', slots: [] }); T('令牌坏了不能存', r.s === 401, r);
  r = await set('A', [S(d2, 7)]); T('段写错 → invalid', r.s === 422 && r.j.error === 'invalid', r);
  r = await set('A', 'x'); T('slots 不是数组 → invalid', r.j.error === 'invalid', r);
  r = await set('A', Array.from({ length: 36 }, () => S(d2, 1))); T('超过 35 个 → invalid', r.j.error === 'invalid', r);
  r = await set('A', [S(d2, 1)], { lat: 200, lng: 0 }); T('经纬度离谱 → invalid', r.j.error === 'invalid', r);
  r = await set('A', [S(d2, 1), S(past, 1), S(await day(7), 1)]); T('能存', r.s === 200 && r.j.matched === 0, r);
  T('过去的、超出 7 天的丢掉', (await q(`select count(*)::int n from avail_slots`))[0].n === 1);
  T('位置只存两位小数', (await q(`select lat::text, lng::text from avail_slots limit 1`))[0].lng === '145.05');
  let s = await state('A'); T('读回自己的时间', s.slots.length === 1 && s.slots[0].day === d2 && s.slots[0].part === 1 && !s.intro && !s.off, s);
  await add('P', 5.0, { pact: false }); r = await set('P', [S(d2, 1)]); T('没同意球友约定 → pact_required', r.j.error === 'pact_required', r);

  // —— 有人也想打 ——
  let pr = await peers('B'); T('水平距离过关：看得到时段', pr.peers.length === 1 && pr.peers[0].day === d2 && pr.peers[0].part === 1, pr);
  T('只给时段，不给人数和是谁', Object.keys(pr.peers[0]).join() === 'day,part', pr.peers[0]);
  T('离得远看不到', (await peers('B', far)).peers.length === 0);
  await add('X', 9.0); T('水平差太多看不到', (await peers('X')).peers.length === 0);
  T('自己的时间不算', (await peers('A')).peers.length === 0);

  // —— 撮合 ——
  r = await set('B', [S(d2, 1)]); T('B 保存就配上', r.j.matched === 1, r);
  let a = await state('A'), b = await state('B');
  T('两人各看到一条引荐', a.intro && b.intro && a.intro.id === b.intro.id && a.intro.other.id === who.B && b.intro.other.id === who.A, a);
  T('对方只给卡片字段', !('phone_e164' in a.intro.other) && !('wechat_id' in a.intro.other) && a.intro.other.utr !== undefined, a.intro.other);
  T('返回里没有经纬度和对方回答', !/lat|lng|a_answer|b_answer|user_a/.test(JSON.stringify(a)), a);
  T('开打时间 9:00', (await q(`select (starts_at at time zone 'Australia/Melbourne')::time::text t from avail_intros`))[0].t === '09:00:00');
  T('成局前不给球场', Array.isArray(a.intro.courts) && !a.intro.courts.length && a.intro.area === 'Glen Iris', a.intro);
  T('两人各收到一条引荐提醒', (await kinds('A')).join() === 'avail_intro' && (await kinds('B')).join() === 'avail_intro', [await kinds('A'), await kinds('B')]);
  const id = a.intro.id;
  r = await set('A', [S(d2, 1), S(d3, 1)]); T('已有待回应的引荐时不再配第二条', r.j.matched === 0, r);
  await add('O', 5.0); r = await answer('O', id, 'yes'); T('别人的引荐 → 404', r.s === 404, r);
  r = await answer('A', id, 'maybe'); T('回答写错 → invalid', r.j.error === 'invalid', r);
  const before = JSON.stringify((await state('B')).intro);
  r = await answer('A', id, 'yes'); T('A 想打：还没局', r.s === 200 && r.j.game_id === null, r);
  T('B 看到的和没人表态时一模一样', JSON.stringify((await state('B')).intro) === before);
  T('A 自己看到「记下了」', (await state('A')).intro.mine === 'yes');
  T('还没建局', (await q('select count(*)::int n from games'))[0].n === 0);
  r = await answer('B', id, 'yes'); const gid = r.j.game_id; T('B 也想打 → 建局', r.s === 200 && !!gid, r);
  r = await answer('A', id, 'yes'); T('再点一次返回同一局', r.j.game_id === gid, r);
  const g = (await q(`select g.*, (select count(*)::int from game_participants p where p.game_id=g.id and p.status='approved') ap from games g where id=$1`, [gid]))[0];
  T('私人单打局、两人都在、先答的当发起人', g.visibility === 'private' && g.capacity === 2 && g.ap === 2 && g.host_id === who.A && g.duration_min === 60, g);
  T('局里写明场地两人商量', g.note === '场地两人商量着定' && g.venue_id === V1, g);
  a = await state('A'); T('成局后给两个近的球场', a.intro.game_id === gid && a.intro.courts.join() === 'Near Courts,Next Courts', a.intro);
  T('后答的那次通知发起人约好了', (await kinds('A')).includes('avail_game') && !(await kinds('B')).includes('avail_game'));
  T('群聊建好了', (await q(`select count(*)::int n from threads where game_id=$1`, [gid]))[0].n === 1);
  // —— 场地占位说明：没改场地就留着；改了场地自动清掉；迁移可重复执行 ——
  const note = async () => (await q('select note from games where id=$1', [gid]))[0].note;
  await q(`update games set duration_min=90 where id=$1`, [gid]); T('改别的不清占位说明', await note() === '场地两人商量着定');
  await q(`update games set venue_id=(select id from venues where id <> $2 and status='active' limit 1) where id=$1`, [gid, V1]); T('改了球场：占位说明清掉', await note() === null, await note());
  let ran = true; try { await admin.query(fs.readFileSync(path.join(DIR, 'server/migrations/20270207_avail_venue_tbd.sql'), 'utf8')) } catch (e) { ran = e.message }
  T('场地占位说明的迁移可重复执行', ran === true, ran);
  await q('delete from game_changes'); await q(`update games set venue_id=$2, duration_min=60 where id=$1`, [gid, V1]);
  await q(`update game_participants set status='left', left_at=now() where game_id=$1 and user_id=$2`, [gid, who.B]);
  T('退出后首页卡片消失', !(await state('B')).intro);
  T('对方退出后，发起人首页也不再写「碰上了」', !(await state('A')).intro, (await state('A')).intro);
  await q('delete from game_participants where game_id=$1', [gid]); await q('update avail_intros set game_id=null, ended_at=now()'); await q('delete from games where id=$1', [gid]);

  // —— 不能配的情况（每条一个反例）——
  const pairCase = async (name, prepare, opts = {}) => { await wipe(); await set('A', [S(d2, 2)], opts.aLoc || near); if (prepare) await prepare();
    const x = await set(opts.k || 'B', [S(opts.day || d2, opts.part ?? 2)], opts.bLoc || near); T(name, x.j.matched === 0, x) };
  await pairCase('水平差 > 1.5 不配', null, { k: 'X' });
  await pairCase('距离 > 15 公里不配', null, { bLoc: far });
  await pairCase('不同时段不配', null, { part: 3 });
  await pairCase('不同天不配', null, { day: d3 });
  await pairCase('屏蔽不配', () => q('insert into blocks(blocker_id, blocked_id) values ($1,$2)', [who.B, who.A])); await q('delete from blocks');
  await pairCase('少遇到不配（对方选的也算）', () => q(`insert into player_prefs(user_id, target_id, pref) values ($1,$2,'less')`, [who.A, who.B])); await q('delete from player_prefs');
  await pairCase('对方不接受邀约不配', () => q(`update users set invite_from='none' where id=$1`, [who.A])); await q(`update users set invite_from='all'`);
  await pairCase('对方只接受打过的不配', () => q(`update users set invite_from='played' where id=$1`, [who.A])); await q(`update users set invite_from='all'`);
  await pairCase('账号暂停不配', () => q(`update users set status='suspended', status_since=now(), status_until=now()+interval '7 days' where id=$1`, [who.A])); await q(`update users set status='active', status_since=null, status_until=null`);
  await pairCase('对方那个时段已经有局不配', async () => { await q(`insert into games(share_code, host_id, venue_id, starts_at, duration_min, game_type, capacity, utr_min, utr_max, visibility) values ('bsy001',$1,$2,($3::date + time '13:00') at time zone 'Australia/Melbourne',90,'singles',2,1,16.5,'private')`, [who.A, V1, d2]) });
  await q(`delete from game_participants; delete from games`);
  await wipe(); await set('A', [S(d2, 2)]); r = await set('B', [S(d2, 2)], {}); T('一方没给位置、也没主 Club：判不了距离，不配', r.j.matched === 0, r);
  await wipe(); await add('C', 5.4); await set('C', [S(d2, 2)]); await set('A', [S(d2, 2)]);   // C 先留、A 后留会先配上 C–A
  await wipe(); await set('C', [S(d2, 2)]); await q(`insert into avail_slots(user_id, city, day, part) values ($1,'melb',$2,2)`, [who.A, d2]);
  await set('B', [S(d2, 2)]); T('水平最接近的优先', (await state('B')).intro.other.id === who.C, (await state('B')).intro.other);   // B 5.5：C 差 0.1，A 差 0.5

  // —— 拒绝 / 撤回 / 改时间 / 过期 ——
  await wipe(); await set('A', [S(d2, 2), S(d3, 2)]); await set('B', [S(d2, 2), S(d3, 2)]);
  let i = (await state('B')).intro; await answer('A', i.id, 'yes');
  r = await answer('B', i.id, 'no'); T('算了', r.s === 200, r);
  a = await state('A'); T('对方只看到「这次没约上」，不带原因', !a.intro && a.gone && a.gone.id === i.id && !/why|answer|withdraw/.test(JSON.stringify(a.gone)), a);
  T('说「算了」的人不出现这条', !(await state('B')).gone);
  T('同一对不再配（别的时段也不配）', !(await state('B')).intro && (await q('select count(*)::int n from avail_intros'))[0].n === 1);
  r = await answer('A', i.id, 'yes'); T('结束的引荐再点 → gone', r.j.gone === true, r);
  // 旧版「这次算了」按「不太合适」算（方案 v2 §6）：挪到 8 天前照样不配
  await q(`update avail_intros set created_at = now() - interval '8 days'`); await set('A', [S(d2, 2), S(d3, 2)]);
  T('过了 7 天：点过「算了」仍不配', (await q('select count(*)::int n from avail_intros'))[0].n === 1);
  await wipe(); await set('A', [S(d2, 2)]); await set('B', [S(d2, 2)]); i = (await state('A')).intro; await answer('A', i.id, 'yes');
  r = await answer('A', i.id, 'withdraw'); T('撤回', r.s === 200 && !(await state('A')).intro && !(await state('B')).intro, r);
  await wipe(); await set('A', [S(d2, 2)]); await set('B', [S(d2, 2)]); await set('A', []);
  T('清掉时间 → 引荐一起结束', !(await state('B')).intro && (await q('select ended_why from avail_intros'))[0].ended_why === 'changed');
  await wipe(); await set('A', [S(d2, 2)]); await set('B', [S(d2, 2)]); i = (await state('A')).intro; await answer('A', i.id, 'yes');
  await q(`update avail_intros set starts_at = now() + interval '1 hour 50 minutes'`);
  T('开打前 2 小时没凑齐：过期', !(await state('B')).intro && !!(await state('A')).gone);
  r = await answer('B', i.id, 'yes'); T('过期后再点 → gone，不建局', r.j.gone === true && (await q('select count(*)::int n from games'))[0].n === 0, r);
  await wipe(); await set('A', [S(d2, 2)]); await set('B', [S(d2, 2)]); i = (await state('A')).intro; await answer('A', i.id, 'yes');
  await q(`insert into blocks(blocker_id, blocked_id) values ($1,$2)`, [who.B, who.A]);
  T('期间屏蔽了：引荐不再显示', !(await state('A')).intro);
  r = await answer('B', i.id, 'yes'); T('屏蔽后点想打：不建局', (r.j.gone === true || r.s >= 400) && (await q('select count(*)::int n from games'))[0].n === 0, r); await q('delete from blocks');

  // —— 并发 ——
  await wipe(); await set('A', [S(d4, 1)]);
  const [x1, x2] = await Promise.all([set('B', [S(d4, 1)]), set('C', [S(d4, 1)])]);
  T('两人同时来配同一个人：只出他的一条', (await q('select count(*)::int n from avail_intros where $1 in (user_a, user_b)', [who.A]))[0].n === 1, [x1.j, x2.j]);
  await wipe(); await set('A', [S(d4, 1)]); await set('B', [S(d4, 1)]); i = (await state('A')).intro;
  const [y1, y2] = await Promise.all([answer('A', i.id, 'yes'), answer('B', i.id, 'yes')]);
  T('两人同时点想打：只建一局', (await q('select count(*)::int n from games'))[0].n === 1 && [y1.j.game_id, y2.j.game_id].filter(Boolean).length === 1, [y1.j, y2.j]);
  await q(`delete from game_participants; delete from games`);

  // —— 有现成的局 ——
  await wipe(); await set('A', [S(d5, 2)]); await add('H', 5.0);
  const newGame = async (code, over = {}) => (await q(`insert into games(share_code, host_id, venue_id, starts_at, duration_min, game_type, capacity, utr_min, utr_max, visibility, tags) values ($1,$2,$3,($4::date + time '14:00') at time zone 'Australia/Melbourne',90,$5,$6,$7,$8,$9,$10) returning id`,
    [code, who.H, V1, over.day || d5, over.type || 'singles', over.cap || 2, over.min ?? 4, over.max ?? 6, over.vis || 'public', over.tags || []]))[0].id;
  await newGame('hit001', { vis: 'private' }); T('私人局不提醒', !(await kinds('A')).length);
  await newGame('hit002', { min: 6, max: 8 }); T('水平不在范围不提醒', !(await kinds('A')).length);
  await newGame('hit003', { tags: ['women'] }); T('女生局对没标女生的不提醒', !(await kinds('A')).length);
  await newGame('hit004', { day: d4 }); T('别的天不提醒', !(await kinds('A')).length);
  await q('insert into blocks(blocker_id, blocked_id) values ($1,$2)', [who.A, who.H]); await newGame('hit005'); T('屏蔽的发起人不提醒', !(await kinds('A')).length); await q('delete from blocks');
  const hit = await newGame('hit006'); T('撞上了 → 提醒', (await kinds('A')).join() === 'avail_hit', await kinds('A'));
  await newGame('hit007'); T('推荐类每人每天最多 1 条', (await kinds('A')).length === 1);
  r = await call('GET', '/api/notifications', tk.A); T('通知列表带得出来', r.j.notifications.some(x => x.kind === 'avail_hit' && x.game_id === hit), r.j);
  await q(`delete from notifications`); await q(`update games set status='full' where id=$1`, [hit]); await q(`update games set status='open' where id=$1`, [hit]);
  T('空出名额也提醒', (await kinds('A')).join() === 'avail_hit', await kinds('A'));

  // —— 熄灭开关 ——
  await wipe(); await set('A', [S(d5, 1)]);
  await q(`insert into app_switches(key, is_on) values ('off_avail', true) on conflict (key) do update set is_on = true`);
  r = await set('B', [S(d5, 1)]); T('熄灭后不能存', r.s === 403 && r.j.error === 'avail_off', r);
  s = await state('A'); T('熄灭后读到 off、没有数据', s.off === true && !s.slots.length && !s.intro, s);
  T('熄灭后没有「有人也想打」', (await peers('B')).peers.length === 0);
  await newGame('off001'); T('熄灭后不发现成局提醒', !(await kinds('A')).length);
  await q(`update app_switches set is_on = false where key = 'off_avail'`);

  // —— 表权限 ——
  for (const t of ['avail_slots', 'avail_intros']) {
    const x = await deps.db.asUser(who.A, async qq => qq(`select * from ${t}`)).then(() => 'ok', e => e.code);
    T(`前台角色直接读 ${t} 被拒`, x === '42501', x);
  }
  const f = await deps.db.asUser(who.A, async qq => qq(`select nbq_avail_ok($1, $2)`, [who.B, who.C])).then(() => 'ok', e => e.code);
  T('内部函数前台调不了', f === '42501', f);

  // —— 推荐提醒单独关（20270205） ——
  await wipe(); await q('delete from games'); await q(`update users set status='active' where id=$1`, [who.C]);
  T('默认开着', (await state('A')).notify === true);
  r = await call('PUT', '/api/avail/notify', null, { on: false }); T('没登录不能改', r.s === 401, r);
  r = await call('PUT', '/api/avail/notify', tk.A, { on: 'no' }); T('不是真假值 → invalid', r.j.error === 'invalid', r);
  r = await call('PUT', '/api/avail/notify', tk.A, { on: false }); T('能关', r.s === 200 && r.j.notify === false && (await state('A')).notify === false, r);
  await set('A', [S(d2, 1)]); await set('B', [S(d2, 1)]);
  T('关了的人不提醒，另一个照提醒', !(await kinds('A')).length && (await kinds('B')).join() === 'avail_intro', [await kinds('A'), await kinds('B')]);
  T('关了的人首页照样看得到引荐', !!(await state('A')).intro);
  await newGame('mut001', { day: d2 }); T('「有现成的局」同样不提醒', !(await kinds('A')).length);
  await call('PUT', '/api/avail/notify', tk.A, { on: true }); T('能再打开', (await state('A')).notify === true);
  await q('delete from games');

  // —— 时段被别的局占用 → 引荐结束 ——
  const at = async (d, t) => (await q(`select (($1::date + $2::time) at time zone 'Australia/Melbourne') x`, [d, t]))[0].x;
  const busyGame = async (host, d, t, code) => (await q(`insert into games(share_code, host_id, venue_id, starts_at, duration_min, game_type, capacity, utr_min, utr_max, visibility) values ($1,$2,$3,$4,90,'singles',2,1,16.5,'private') returning id`, [code, host, V1, await at(d, t)]))[0].id;
  await wipe(); await set('A', [S(d2, 2)]); await set('B', [S(d2, 2)]); i = (await state('A')).intro; await answer('A', i.id, 'yes');
  await busyGame(who.B, d3, '13:00', 'tkn000'); T('别的天发局：引荐还在', !!(await state('A')).intro);
  await busyGame(who.B, d2, '13:00', 'tkn001');
  a = await state('A'); T('对方那个时段发了局 → 结束，只看到「这次没约上」', !a.intro && a.gone?.id === i.id, a);
  await q('delete from games');
  await wipe(); await set('A', [S(d2, 2)]); await set('B', [S(d2, 2)]); await add('J', 5.0);
  const jg = await busyGame(who.J, d2, '13:00', 'tkn002');
  await q(`insert into game_participants(game_id, user_id, role, status, via) values ($1,$2,'player','pending','request')`, [jg, who.A]);
  T('只是申请：引荐还在', !!(await state('B')).intro);
  await q(`update game_participants set status='approved', approved_at=now() where game_id=$1 and user_id=$2`, [jg, who.A]);
  T('加入通过 → 结束', !(await state('B')).intro && (await q('select ended_why from avail_intros'))[0].ended_why === 'conflict');
  await q(`delete from game_participants; delete from games`);

  // —— 后台四个数 ——
  await wipe(); await q('delete from events');
  await q(`insert into events(event, occurred_at, anon_id, session_id, build, props) select e, now(), gen_random_uuid()::text, 's-1', 'pwa', p::jsonb from (values
    ('avail_nudge','{"act":"shown"}'),('avail_nudge','{"act":"shown"}'),('avail_nudge','{"act":"tap"}'),('avail_nudge','{"act":"dismiss"}'),
    ('avail_open','{}'),('avail_open','{}'),('avail_save','{"n":2}'),('avail_save','{"n":0}'),('avail_found','{"act":"shown"}'),('avail_found','{"act":"view"}'),
    ('avail_nudge','{"act":"shown","trig":"browse","peer":1}'),('avail_nudge','{"act":"shown","trig":"browse","peer":0}'),('avail_nudge','{"act":"shown","trig":"browse","peer":0}'),('avail_nudge','{"act":"shown","trig":"browse","peer":0}'),
    ('avail_nudge','{"act":"lit","trig":"browse"}'),('avail_nudge','{"act":"dismiss","trig":"browse"}'),('avail_nudge','{"act":"dismiss","trig":"browse"}'),('avail_nudge','{"act":"skip","trig":"browse","why":"gap_7d"}'),
    ('avail_nudge','{"act":"shown","trig":"after"}'),('avail_nudge','{"act":"shown","trig":"after"}'),('avail_nudge','{"act":"lit","trig":"after"}'),
    ('avail_nudge','{"act":"shown","trig":"miss"}'),('avail_nudge','{"act":"dismiss","trig":"miss"}')) v(e,p)`);
  await set('A', [S(d2, 2)]); await set('B', [S(d2, 2)]); i = (await state('A')).intro; await answer('A', i.id, 'yes'); await answer('B', i.id, 'yes');
  const stats = Object.fromEntries((await q(`select * from avail_stats(now() - interval '1 day', now() + interval '1 day')`)).map(x => [x.step, [Number(x.n), x.rate === null ? null : Number(x.rate)]]));
  T('提示条与保存的比例', JSON.stringify([stats['提示条出现'], stats['提示条点开'], stats['提示条关掉'], stats['打开选时间的人'], stats['保存了时间的人']]) === JSON.stringify([[2, null], [1, 0.5], [1, 0.5], [2, null], [1, 0.5]]), stats);
  // 主动邀请按入口分行（I5）：不混进原来的提示条，被规则挡住的（skip）不算
  T('主动邀请按入口分行', JSON.stringify(['逛了一圈：邀请出现', '逛了一圈：其中有人同一天有空', '逛了一圈：点亮了', '逛了一圈：关掉', '没约上之后：邀请出现', '没约上之后：点亮了', '没约上之后：关掉', '打完一场：邀请出现', '打完一场：点亮了', '打完一场：关掉'].map(k => stats[k])) === JSON.stringify([[4, null], [1, 0.25], [1, 0.25], [2, 0.5], [1, null], [0, 0], [1, 1], [2, null], [1, 0.5], [0, 0]]), stats);
  T('主动邀请的行排在提示条后面', await q(`select array_agg(step order by o) s from avail_stats(now() - interval '1 day', now() + interval '1 day') with ordinality t(step, n, rate, o)`).then(r => { const a = r[0].s; return a.indexOf('提示条关掉') + 1 === a.indexOf('逛了一圈：邀请出现') && a.indexOf('打完一场：关掉') + 1 === a.indexOf('打开选时间的人') }));
  T('现成局弹层', JSON.stringify([stats['现成局弹层出现'], stats['现成局点了看看']]) === JSON.stringify([[1, null], [1, 1]]), stats);
  T('引荐到两人同意（按引荐 / 按人）', JSON.stringify([stats['现在还留着时间的人'], stats['发出引荐'], stats['收到引荐的人'], stats['有人回应的引荐'], stats['两人都想打'], stats['有人点了这次算了'], stats['没人回应就过期']]) === JSON.stringify([[2, null], [1, null], [2, 2], [1, 1], [1, 1], [0, 0], [0, 0]]), stats);
  await q(`update games set starts_at = now() - interval '1 hour'`);
  const st2 = Object.fromEntries((await q(`select * from avail_stats(now() - interval '1 day', now() + interval '1 day')`)).map(x => [x.step, [Number(x.n), x.rate === null ? null : Number(x.rate)]]));
  T('到点没取消 = 打成', JSON.stringify([st2['约好的局打成'], st2['约好的局取消']]) === JSON.stringify([[1, 1], [0, 0]]), st2);
  const sf = await deps.db.asUser(who.A, async qq => qq(`select * from avail_stats(now(), now())`)).then(() => 'ok', e => e.code);
  T('统计函数前台调不了', sf === '42501', sf);
  await q(`delete from game_participants; delete from games`);

  // —— 匹配过滤（#1676 方案 §2 P1–P4、§3 S2、§6）：每条规则 × 两个方向 × 每个出口 ——
  const adm = (await q(`insert into admin_users(email,name,role,password_hash,totp_secret) values ('t@x.test','t','owner','h','s') returning id`))[0].id;
  const clean = async () => { await wipe(); await q('delete from game_participants; delete from games'); await q('delete from reports'); await q('delete from messages; delete from threads where kind = \'dm\'');
    await q('delete from noshow_appeals; delete from noshow_reports'); await q('delete from invites'); await q('delete from blocks'); await q('delete from player_prefs');
    await q(`update users set status='active', status_since=null, status_until=null, invite_from='all'`) };
  await clean();
  const pastGame = async (host, other, code) => { const gm = (await q(`insert into games(share_code, host_id, venue_id, starts_at, duration_min, game_type, capacity, utr_min, utr_max, visibility) values ($1,$2,$3,now() - interval '3 days',60,'singles',2,1,16.5,'private') returning id`, [code, host, V1]))[0].id;
    await q(`insert into game_participants(game_id, user_id, role, status, via) values ($1,$2,'player','approved','invite')`, [gm, other]); return gm };
  const report = (x, type, target, status = 'open', via) => q(`insert into reports(reporter_id, target_type, target_id, reason, status, source, via, entered_by) values ($1,$2,$3,'harass',$4,$5,$6,$7)`,
    [x, type, String(target), status, via ? 'in_app' : 'email', via || null, via ? null : adm]);
  const msgFrom = async (from, to) => { const th = (await q(`insert into threads(kind, user_a, user_b) values ('dm', $1, $2) returning id`, [from < to ? from : to, from < to ? to : from]))[0].id;
    return (await q(`insert into messages(thread_id, sender_id, body) values ($1,$2,'hi') returning id`, [th, from]))[0].id };
  // 每条规则：x 对 y 做了什么
  const pairRules = {
    'P1 不再碰面': (x, y) => q('insert into blocks(blocker_id, blocked_id) values ($1,$2)', [x, y]),
    'P2 少遇到（水平）': (x, y) => q(`insert into player_prefs(user_id, target_id, pref, reason) values ($1,$2,'less','level')`, [x, y]),
    'P3 举报球员': (x, y) => report(x, 'user', y),
    'P3 举报被驳回也算': (x, y) => report(x, 'user', y, 'dismissed'),
    'P3 举报对方的消息（后台录入）': async (x, y) => report(x, 'message', await msgFrom(y, x)),
    'P3 球局群聊里举报（记的是这场局）': async (x, y) => { const gm = (await q(`insert into games(share_code, host_id, venue_id, starts_at, duration_min, game_type, capacity, utr_min, utr_max, visibility) values ('rg0001',$1,$2,now() - interval '3 days',60,'doubles',4,1,16.5,'private') returning id`, [who.H, V1]))[0].id;
      for (const p of [x, y]) await q(`insert into game_participants(game_id, user_id, role, status, via) values ($1,$2,'player','approved','invite')`, [gm, p]); await report(x, 'game', gm, 'open', 'chat') },
    'P3 聊天里举报': (x, y) => report(x, 'user', y, 'open', 'chat'),
    'P3 举报对方的场边帖子': async (x, y) => report(x, 'sb_post', (await q(`insert into sb_posts(user_id, city, body) values ($1,'melb','帖子') returning id`, [y]))[0].id, 'open', 'sideline'),
    'P4 反馈对方爽约（未到确认）': async (x, y) => { const h = who.H, gm = (await q(`insert into games(share_code, host_id, venue_id, starts_at, duration_min, game_type, capacity, utr_min, utr_max, visibility) values ('ns0001',$1,$2,now() - interval '3 days',60,'doubles',4,1,16.5,'private') returning id`, [h, V1]))[0].id;
      for (const p of [x, y]) await q(`insert into game_participants(game_id, user_id, role, status, via) values ($1,$2,'player','approved','invite')`, [gm, p]);
      await q('insert into noshow_reports(game_id, target_id, reporter_id) values ($1,$2,$3)', [gm, y, x]) },
    'P4 发起人标记对方没来': async (x, y) => { const gm = await pastGame(x, y, 'ns0002'); await q(`update game_participants set attendance='no_show' where game_id=$1 and user_id=$2`, [gm, y]) },
  };
  const stale = async (x, y) => (await q('select nbq_avail_notif($1,$2) r', [x, y]))[0].r.stale;
  const makeIntro = async () => { await set('A', [S(d2, 2)]); await set('B', [S(d2, 2)]); return (await state('A')).intro };
  const games = async () => (await q(`select count(*)::int n from games where note = '场地两人商量着定'`))[0].n;
  const hitFor = async (host, extra) => { await wipe(); await q('delete from notifications'); await set('A', [S(d5, 2)]);
    const gm = (await q(`insert into games(share_code, host_id, venue_id, starts_at, duration_min, game_type, capacity, utr_min, utr_max, visibility, status) values ($1,$2,$3,($4::date + time '14:00') at time zone 'Australia/Melbourne',90,'doubles',4,4,6,'private','full') returning id`, [Math.random().toString(36).slice(2, 8), host, V1, d5]))[0].id;
    if (extra) await q(`insert into game_participants(game_id, user_id, role, status, via) values ($1,$2,'player',$3,'request')`, [gm, extra[0], extra[1]]);
    await q(`update games set visibility='public', status='full' where id=$1`, [gm]); await q(`update games set status='open' where id=$1`, [gm]); return (await kinds('A')).includes('avail_hit') };
  for (const [name, rule] of Object.entries(pairRules)) for (const [dir, x, y] of [['A→B', 'A', 'B'], ['B→A', 'B', 'A']]) {
    const tag = `${name} ${dir}`;
    await clean(); await rule(who[x], who[y]); await set('A', [S(d2, 2)]); r = await set('B', [S(d2, 2)]);
    T(`${tag}：不引荐`, r.j.matched === 0, r);
    T(`${tag}：首页浅绿看不到`, (await peers('B')).peers.length === 0 && (await peers('A')).peers.length === 0);
    await clean(); let it = await makeIntro(); T(`${tag}：前提能配`, !!it, it); await rule(who[x], who[y]);
    T(`${tag}：已发出的引荐两边都不显示`, !(await state('A')).intro && !(await state('B')).intro);
    T(`${tag}：排队的提醒作废`, (await stale(who.A, who.B)) === true);
    r = await answer(y, it.id, 'yes'); const r2 = await answer(x, it.id, 'yes');
    T(`${tag}：点想打也不建局，只说 gone`, (r.j.gone === true || r.s >= 400) && (r2.j.gone === true || r2.s >= 400) && (await games()) === 0, [r.j, r2.j]);
    T(`${tag}：回给前台的内容不带原因`, !/report|block|less|noshow|why|reason/i.test(JSON.stringify([r.j, await state('A'), await state('B')])), r.j);
    await clean(); const h1 = x === 'A' ? 'B' : 'A';   // 现成局：发起人是另一位
    await rule(who[x], who[y]); T(`${tag}：对方发的局不提醒`, !(await hitFor(who.B)));
    for (const st of ['approved', 'pending']) { await clean(); await rule(who[x], who[y]); T(`${tag}：对方在局里（${st}）不提醒`, !(await hitFor(who.H, [who.B, st]))) }
  }
  await clean(); T('对照：没有任何规则时，对方发的局照提醒', await hitFor(who.B));
  await clean(); T('对照：没有任何规则时，对方在局里照提醒', await hitFor(who.H, [who.B, 'approved']));
  // 现成局提醒排队期间才出现排除情况：发出前复查，不推
  const nightHit = async (rule) => { await clean(); await q('delete from user_devices'); await q('delete from notification_deliveries');
    await q(`insert into user_devices(user_id, platform, push_endpoint, push_p256dh, push_auth) values ($1,'mobile','https://push.test/h','k','a')`, [who.A]);
    await hitFor(who.B); if (rule) await rule();
    const out = [], pool = { connect: async () => { const cl = new pg.Client({ host: c.host, port: c.port, user: 'nbq_api', database: 'nbq' }); await cl.connect(); cl.release = () => cl.end(); return cl } };
    const at = (await q(`select (extract(epoch from (city_today('melb') + time '12:00') at time zone 'Australia/Melbourne') * 1000)::float8 t`))[0].t;
    await q(`update notifications set created_at = to_timestamp($1::float8 / 1000), send_after = null`, [at]);
    await dispatch(pool, { push: { send: async (sub, p) => { out.push(p); return { status: 201 } } }, now: at, maxAgeMs: 1e12 });
    return out.length };
  T('对照：现成局提醒照推', (await nightHit()) === 1);
  T('排队后举报了发起人：不推', (await nightHit(() => report(who.A, 'user', who.B))) === 0);
  T('排队后发起人账号受限：不推', (await nightHit(() => q(`update users set status='limited' where id=$1`, [who.B]))) === 0);
  await q('delete from user_devices');
  // 申诉成立则解除
  await clean(); await pairRules['P4 发起人标记对方没来'](who.A, who.B);
  const gNs = (await q('select game_id from game_participants where attendance=$1', ['no_show']))[0].game_id;
  await q(`insert into noshow_appeals(game_id, user_id, reason, status) values ($1,$2,'came','pending')`, [gNs, who.B]);
  await set('A', [S(d2, 2)]); T('P4 申诉审理中仍不配', (await set('B', [S(d2, 2)])).j.matched === 0);
  await q(`update noshow_appeals set status='upheld'`); await set('A', [S(d2, 2)]); T('P4 申诉成立后解除', (await state('A')).intro?.other.id === who.B);
  // 举报只影响这两个人
  await clean(); await report(who.B, 'user', who.A); await add('E', 5.2); await set('A', [S(d2, 2)]); r = await set('E', [S(d2, 2)]); T('一次举报不让对方被全站排除', r.j.matched === 1, r);
  // S2：审核中 / 受限不进池
  for (const st of ['review', 'limited']) for (const k of ['A', 'B']) {
    const other = k === 'A' ? 'B' : 'A';
    await clean(); await q('update users set status=$2 where id=$1', [who[k], st]); await set('A', [S(d2, 2)]); r = await set('B', [S(d2, 2)]);
    if (r.s === 200) T(`S2 ${st}（${k}）：不引荐`, r.j.matched === 0, r); else T(`S2 ${st}（${k}）：存时间本身被账号状态拦`, k === 'B', r);
    T(`S2 ${st}（${k}）：别人看不到他的时段`, (await peers(other)).peers.length === 0);
    await clean(); const it = await makeIntro(); await q('update users set status=$2 where id=$1', [who[k], st]);
    T(`S2 ${st}（${k}）：引荐不再显示`, !(await state(other)).intro && !(await state(k)).intro);
    r = await answer(other, it.id, 'yes'); T(`S2 ${st}（${k}）：对方点想打不建局`, (r.j.gone === true || r.s >= 400) && (await games()) === 0, r);
  }
  for (const st of ['review', 'limited']) {
    await clean(); await q('update users set status=$2 where id=$1', [who.B, st]); T(`S2 ${st}：他发的局不提醒`, !(await hitFor(who.B)));
    await clean(); await q('update users set status=$2 where id=$1', [who.A, st]); T(`S2 ${st}：接收人自己照常收现成局提醒`, await hitFor(who.B));
  }
  await clean();

  // —— 个人门槛 S3–S8：阈值上下各一例、到期恢复（P3 后举报只影响两个人，所以举报人都用旁人） ——
  await clean(); await add('R1', 5.0); await add('R2', 5.0); await add('R3', 5.0);
  const out = async (name, want) => { await wipe(); await set('A', [S(d2, 2)]); const x = await set('B', [S(d2, 2)]); T(name, x.j.matched === (want ? 0 : 1), x) };
  const reset = async () => { await clean(); await q('delete from user_risk'); await q('delete from risk_alerts') };
  const risk = (k, score, level, status = 'open') => q(`insert into user_risk(user_id, score, level, signals, status) values ($1,$2,$3,'{}',$4)`, [who[k], score, level, status]);
  await reset(); await risk('A', 60, 'high'); await out('S3 风险分高（60）不进池', true);
  await reset(); await risk('B', 75, 'high', 'watching'); await out('S3 观察中仍是高分：不进池', true);
  await reset(); await risk('A', 55, 'watch'); await out('S3 观察档（55）照配', false);
  await reset(); await risk('A', 75, 'high', 'ignored'); await out('S3 运营标了忽略（误报）：照配', false);
  await reset(); await risk('A', 75, 'high'); await q(`insert into risk_alerts(user_id, rule_code, value, score, window_from, window_to, status) values ($1,'no_show',2,25,now(),now(),'ignored')`, [who.A]); await out('S3 运营在提醒上点忽略：照配', false);
  await q(`insert into risk_alerts(user_id, rule_code, value, score, window_from, window_to, status) values ($1,'reported',2,30,now(),now(),'open')`, [who.A]); await out('S3 还有别的未处理提醒：不进池', true); await q('delete from risk_alerts');
  let ngs = 0; const oldGame = async (host, daysAgo) => (await q(`insert into games(share_code, host_id, venue_id, starts_at, duration_min, game_type, capacity, utr_min, utr_max, visibility) values ($1,$2,$3,now() - make_interval(days => $4),60,'singles',2,1,16.5,'private') returning id`, ['pa' + String(++ngs).padStart(4, '0'), host, V1, daysAgo]))[0].id;
  const noshow = async (k, daysAgo) => { const gm = await oldGame(who.R1, daysAgo); await q(`insert into game_participants(game_id, user_id, role, status, via, attendance) values ($1,$2,'player','approved','invite','no_show')`, [gm, who[k]]); return gm };
  await reset(); await noshow('A', 10); await out('S4 90 天内爽约 1 次照配', false);
  await reset(); await noshow('A', 10); await noshow('A', 89); await out('S4 90 天内爽约 2 次不进池', true);
  await reset(); await noshow('A', 10); await noshow('A', 91); await out('S4 早一次超过 90 天：恢复', false);
  await reset(); await noshow('A', 10); const g2 = await noshow('A', 20); await q(`insert into noshow_appeals(game_id, user_id, reason, status) values ($1,$2,'came','upheld')`, [g2, who.A]); await out('S4 申诉成立的不算', false);
  const late = async (k, leftDaysAgo, hoursBefore = 3) => { const gm = await oldGame(who.R1, leftDaysAgo);
    await q(`insert into game_participants(game_id, user_id, role, status, via, approved_at, left_at) select id, $2, 'player', 'left', 'invite', starts_at - interval '3 days', starts_at - make_interval(hours => $3) from games where id = $1`, [gm, who[k], hoursBefore]) };
  await reset(); await late('A', 1); await late('A', 2); await out('S5 30 天内临时退出 2 次照配', false);
  await reset(); await late('A', 1); await late('A', 2); await late('A', 29); await out('S5 30 天内临时退出 3 次不进池', true);
  await reset(); await late('A', 1); await late('A', 2); await late('A', 32); await out('S5 有一次超过 30 天：恢复', false);
  await reset(); for (const i of [1, 2, 3]) await late('A', i, 30); await out('S5 开打 24 小时以前退出不算', false);
  const rep = async (by, k, status, daysAgo = 1) => q(`insert into reports(reporter_id, target_type, target_id, reason, status, source, entered_by, created_at, handled_at) values ($1,'user',$2,'harass',$3,'email',$4,now() - make_interval(days => $5), case when $3 = 'open' then null else now() - make_interval(days => $5) end)`, [who[by], who[k], status, adm, daysAgo]);
  await reset(); await rep('R1', 'A', 'actioned', 89); await out('S6 举报属实 1 次（90 天内）不进池', true);
  await reset(); await rep('R1', 'A', 'actioned', 91); await out('S6 超过 90 天：恢复', false);
  await reset(); await rep('R1', 'A', 'dismissed'); await rep('R2', 'A', 'dismissed'); await out('S6 驳回的举报不让人出池', false);
  await reset(); await rep('R1', 'A', 'open'); await out('S7 一个人的待处理举报照配', false);
  await reset(); await rep('R1', 'A', 'open'); await report(who.R1, 'sb_post', (await q(`insert into sb_posts(user_id, city, body) values ($1,'melb','帖') returning id`, [who.A]))[0].id, 'open', 'sideline'); await out('S7 同一人举报两处不算两个人', false);
  await reset(); await rep('R1', 'A', 'open'); await rep('R2', 'A', 'open', 25); await out('S7 30 天内两个人待处理：不进池', true);
  await reset(); await rep('R1', 'A', 'open', 40); await rep('R2', 'A', 'open', 45); await out('S7 一直没处理就一直不进池', true);
  await reset(); await rep('R1', 'A', 'open'); await rep('R2', 'A', 'open', 45); await out('S7 两次相隔超过 30 天：照配', false);
  await reset(); await rep('R1', 'A', 'open'); await rep('R2', 'A', 'dismissed'); await out('S7 处理掉一个：恢复', false);
  const less = (by, k, reason, daysAgo = 1) => q(`insert into player_prefs(user_id, target_id, pref, reason, updated_at) values ($1,$2,'less',$3,now() - make_interval(days => $4))`, [who[by], who[k], reason, daysAgo]);
  await reset(); await less('R1', 'A', 'reliability'); await less('R2', 'A', 'uncomfortable'); await out('S8 两个人少遇到照配', false);
  await reset(); await less('R1', 'A', 'reliability'); await less('R2', 'A', 'uncomfortable'); await less('R3', 'A', null, 89); await out('S8 三个人（不守约 / 不舒服 / 未填）不进池', true);
  await reset(); await less('R1', 'A', 'level'); await less('R2', 'A', 'style'); await less('R3', 'A', 'reliability'); await out('S8 水平 / 打法不合不算差评', false);
  await reset(); await less('R1', 'A', null); await less('R2', 'A', null); await less('R3', 'A', null, 91); await out('S8 有一条超过 90 天：恢复', false);
  await reset(); await risk('B', 80, 'high'); T('S3 被拦的人看到的和没人合适一样', (await peers('B')).peers.length === 0 && (await peers('A')).peers.length === 0);
  await reset(); await risk('B', 80, 'high'); T('S3 被拦的发起人：局不当现成局推', !(await hitFor(who.B)));
  await reset(); await risk('A', 80, 'high'); T('S3 接收人自己照常收现成局提醒', await hitFor(who.B));
  await reset();

  // —— 过滤 ③：冷却 P5–P7、距离、只和女生匹配 ——
  const age = async (days) => { await q(`update avail_intros set created_at = created_at - make_interval(days => $1), starts_at = starts_at - make_interval(days => $1), ended_at = ended_at - make_interval(days => $1)`, [days]) };
  const again = async (name, want) => { await q('delete from avail_slots'); await q('delete from notifications'); await q('delete from rate_hits'); await set('A', [S(d2, 2)]); const x = await set('B', [S(d2, 2)]); T(name, x.j.matched === (want ? 1 : 0), x) };
  const sayNo = async (k, a = 'no') => { const it = await makeIntro(); await answer(k, it.id, a); return it };
  // 随缘只遇见一次（#2202 方案 v2 §6）：约成或「不太合适」永久不配；「时间不巧」、没回应最多两次、间隔 14 天
  for (const k of ['A', 'B']) {
    await clean(); await sayNo(k, 'nofit'); await age(400); await again(`P5 ${k} 不太合适：一年后也不配`, false);
    T(`P5 ${k}：首页浅绿也看不到`, (await peers('B')).peers.length === 0);
    await clean(); await sayNo(k, 'no'); await age(400); await again(`P5 ${k} 旧版「这次算了」：按不太合适算，永久不配`, false);
    await clean(); const it5 = await sayNo(k, 'time');
    T(`P5 ${k} 时间不巧：熄掉自己那一格，对方的时间还在`, (await q(`select count(*)::int n from avail_slots where user_id=$1 and day=$2 and part=2`, [who[k], d2]))[0].n === 0
      && (await q(`select count(*)::int n from avail_slots where user_id=$1 and day=$2 and part=2`, [who[k === 'A' ? 'B' : 'A'], d2]))[0].n === 1);
    T(`P5 ${k} 时间不巧：记下原因`, (await q(`select coalesce(a_why, b_why) w from avail_intros where id=$1`, [it5.id]))[0].w === 'time');
    await age(13); await again(`P5 ${k} 时间不巧：14 天内不配`, false);
    await age(2); await again(`P5 ${k} 时间不巧：14 天后可再遇一次`, true);
    await answer(k, (await state('A')).intro.id, 'time'); await age(400); await again(`P5 ${k} 时间不巧两次：不再配`, false);
  }
  T('回答只收 yes / no / time / nofit / withdraw', (await (async () => { await clean(); const it = await makeIntro(); return answer('A', it.id, 'maybe') })()).s === 422);
  await clean(); { const it = await makeIntro(); await answer('A', it.id, 'yes'); await answer('B', it.id, 'yes') }
  await q(`update avail_intros set created_at = created_at - interval '400 days'`); await q(`update games set starts_at = now() - interval '400 days'`);   // 把局挪走：不是因为那个时段有局才不配
  await again('P5 约成过：不再随缘配对', false);
  await clean(); await sayNo('A', 'time'); await age(400); await q('select nbq_avail_purge()');
  T('P5 「这次先不了」的记录不被清（按它算次数）', (await q(`select count(*)::int n from avail_intros where ended_why='no'`))[0].n === 1);
  const expire = async (d = 15) => { await q(`update avail_intros set starts_at = now() - make_interval(days => $1), created_at = now() - make_interval(days => $1) where starts_at > now()`, [d]) };
  await clean(); await makeIntro(); await expire(8); await again('P6 8 天前遇到过：14 天内不配', false);
  await clean(); await makeIntro(); await expire(); await again('P6 一次没回：14 天后可再遇一次', true);
  await expire(); await again('P6 两次没回：不再配', false);
  await age(400); await again('P6 两次没回：一年后也不配', false);
  await clean(); let it6 = await makeIntro(); await answer('A', it6.id, 'yes'); await expire(); await again('P6 一方回过另一方没回也算（第 1 次）', true); await expire(); await again('P6 只有一方回：两次后不配', false);
  await clean(); await makeIntro(); await expire(); await q(`update avail_intros set ended_why='changed', ended_at=now()`); await again('P6 改时间结束的不算次数', true); await expire(); await again('P6 前一次是改时间：只算一次', true);
  // 本人：连续两次没回应先暂停，重新保存时间就恢复；每人每周最多两次
  const ghost = async (created) => q(`insert into avail_intros(city, day, part, starts_at, user_a, user_b, venue_id, created_at) select 'melb', $4::date - 1, 2, now() - interval '1 day', $1, $2, $3, ${created} from generate_series(1, 2) x`, [who.A, who.C, V1, d2]);
  await clean(); await set('A', [S(d2, 2)]); await ghost(`now() + x * interval '1 second'`);
  r = await set('B', [S(d2, 2)]); T('暂停：连续两次没回应的人不配给别人', r.j.matched === 0, r);
  T('暂停：本人看得到 paused', (await state('A')).paused === true && (await state('B')).paused === false);
  await q(`update avail_intros set created_at = now() - interval '8 days'`); await set('A', [S(d2, 2)]);
  T('暂停：重新保存时间就恢复', (await state('A')).paused === false);
  await clean(); await ghost(`now() - interval '1 day'`); await q(`update avail_intros set ended_why = 'withdrawn', ended_at = now()`);
  await again('每周：7 天内遇到过两次，不再配', false);
  await q('delete from avail_slots'); await set('B', [S(d2, 2)]); r = await set('A', [S(d2, 2)]); T('每周：自己这周遇到过两次，再保存也不配', r.j.matched === 0, r);
  await q(`update avail_intros set created_at = now() - interval '8 days'`); await again('每周：过了 7 天恢复', true);
  T('白天打扰的起点在当地 8–22 点之间、不早于现在', (await q(`select nbq_avail_wake('melb') >= now() - interval '1 second' and extract(hour from nbq_avail_wake('melb') at time zone 'Australia/Melbourne') between 8 and 21 ok`))[0].ok === true);
  for (const [h, g] of [['A', 'B'], ['B', 'A']]) for (const [why, days, want] of [['level', 89, false], ['pass', 1, false], ['pass', 91, true], ['known', 1, true]]) {
    await clean(); const gm = (await q(`insert into games(share_code, host_id, venue_id, starts_at, duration_min, game_type, capacity, utr_min, utr_max, visibility) values ('p7p001',$1,$2,now() - interval '3 days',60,'singles',2,1,16.5,'private') returning id`, [who[h], V1]))[0].id;
    await q(`insert into game_participants(game_id, user_id, role, status, via, decline_reason, decided_at) values ($1,$2,'player','rejected','request',$3,now() - make_interval(days => $4))`, [gm, who[g], why, days]);
    await set('A', [S(d2, 2)]); r = await set('B', [S(d2, 2)]); T(`P7 ${h} 婉拒 ${g}（${why}，${days} 天前）${want ? '可配' : '不配'}`, r.j.matched === (want ? 1 : 0), r);
  }
  await clean(); { const gm = (await q(`insert into games(share_code, host_id, venue_id, starts_at, duration_min, game_type, capacity, utr_min, utr_max, visibility) values ('p7cxl1',$1,$2,now() + interval '30 days',60,'singles',2,1,16.5,'private') returning id`, [who.A, V1]))[0].id;
    await q(`insert into game_participants(game_id, user_id, role, status, via) values ($1,$2,'player','pending','request')`, [gm, who.B]);
    await q(`update games set status='cancelled', cancelled_at=now() where id=$1`, [gm]);
    T('前提：取消球局把待确认写成 rejected/pass', (await q('select status, decline_reason from game_participants where game_id=$1 and user_id=$2', [gm, who.B]))[0].status === 'rejected');
    await set('A', [S(d2, 2)]); r = await set('B', [S(d2, 2)]); T('P7 取消球局不算婉拒', r.j.matched === 1, r); }
  for (const [why, want] of [['pass', false], ['week', true]]) {
    await clean(); await q(`insert into invites(from_user, to_user, starts_at, ends_at, venue_id, game_type, status, decline_reason, responded_at) values ($1,$2,(city_today('melb') + time '10:00') at time zone 'Australia/Melbourne' + interval '2 days',(city_today('melb') + time '11:00') at time zone 'Australia/Melbourne' + interval '2 days',$3,'singles','declined',$4,now())`, [who.A, who.B, V1, why]);
    await set('A', [S(d2, 2)]); r = await set('B', [S(d2, 2)]); T(`P7 邀约回 ${why} ${want ? '可配' : '不配'}`, r.j.matched === (want ? 1 : 0), r);
  }
  // 夜里不配太早的时段：回应截止（开打前 2 小时）前要留出至少 1 小时白天（8–22 点）。
  //   钟点不能等真到 22 点：在一个事务里把两个函数源码里的 now() 换成指定钟点再调用，最后回滚，库里的函数不变；用的仍是迁移里的原文
  const matchAt = async (clock, dayOff, part) => { await clean(); const cl = await admin.connect();
    try { await cl.query('begin');
      const at = (await cl.query(`select (city_today('melb') + $1::time) at time zone 'Australia/Melbourne' t`, [clock])).rows[0].t.toISOString();
      for (const sig of ['nbq_avail_wake(text)', 'nbq_avail_match(uuid,text)']) { const src = (await cl.query('select pg_get_functiondef($1::regprocedure) d', [sig])).rows[0].d;
        if (!src.includes('now()')) throw new Error(sig + ' 里没有 now()，换钟点的办法失效'); await cl.query(src.replaceAll('now()', `timestamptz '${at}'`)) }
      for (const k of ['A', 'B']) await cl.query(`insert into avail_slots(user_id, city, day, part, lat, lng) values ($1,'melb',city_today('melb') + $2::int,$3,$4,$5)`, [who[k], dayOff, part, near.lat, near.lng]);
      return (await cl.query(`select nbq_avail_match($1,'melb') n`, [who.B])).rows[0].n;
    } finally { await cl.query('rollback'); cl.release() } };
  for (const [clock, dayOff, part, want, name] of [['21:59', 1, 1, 1, '21:59 配明天 9:00'], ['22:00', 1, 1, 0, '22:00 起不配明天 9:00'], ['23:59', 1, 1, 0, '23:59 不配明天 9:00'],
    ['22:30', 1, 0, 0, '22:30 不配明天 6:00'], ['22:30', 1, 2, 1, '22:30 照配明天 14:00'], ['22:30', 2, 1, 1, '22:30 照配后天 9:00'],
    ['00:15', 0, 1, 0, '00:15 不配当天 9:00'], ['00:15', 0, 2, 1, '00:15 照配当天 14:00'], ['00:15', 1, 1, 1, '00:15 照配明天 9:00']]) {
    const n = await matchAt(clock, dayOff, part); T(`夜里不配太早的时段：${name}`, n === want, n) }
  // 距离：没给位置用主 Club；两样都没有不配
  const V2far = (await q(`select id from venues where name = 'Far Courts'`))[0].id;
  await clean(); await set('A', [S(d2, 2)], {}); r = await set('B', [S(d2, 2)]); T('没位置也没主 Club → 不配', r.j.matched === 0, r);
  T('读状态提示要填常去的场地', (await state('A')).need_place === true && (await state('B')).need_place === false);
  T('没位置没主 Club：浅绿看不到任何人', (await peers('A', {})).peers.length === 0);
  await q('update users set main_club_id=$2 where id=$1', [who.A, V2far]); await set('A', [S(d2, 2)], {}); T('主 Club 在远处 → 不配', !(await state('A')).intro);
  await q('update users set main_club_id=$2 where id=$1', [who.A, V1]); await set('A', [S(d2, 2)], {}); T('主 Club 在附近 → 配上', (await state('A')).intro?.other.id === who.B);
  await clean(); await q('update users set main_club_id=null'); await q(`insert into avail_slots(user_id, city, day, part) values ($1,'melb',$2,2)`, [who.A, d5]);
  await q(`insert into games(share_code, host_id, venue_id, starts_at, duration_min, game_type, capacity, utr_min, utr_max, visibility) values ('nop001',$1,$2,($3::date + time '14:00') at time zone 'Australia/Melbourne',90,'singles',2,4,6,'public')`, [who.H, V1, d5]);
  T('没位置没主 Club：不推现成局', !(await kinds('A')).includes('avail_hit'));
  // 只和女生匹配
  const gender = (k, g, rv = false) => q('update users set gender=$2, gender_review=$3 where id=$1', [who[k], g, rv]);
  const women = (k, on) => call('PUT', '/api/avail/women', tk[k], { on });
  await clean(); r = await women('A', true); T('没确认是女生开不了', r.s === 403 && r.j.error === 'forbidden', r);
  await gender('A', 'f', true); r = await women('A', true); T('性别核实中开不了', r.s === 403, r);
  await gender('A', 'f'); r = await women('A', true); T('女生能开，读得回', r.s === 200 && (await state('A')).women_only === true && (await state('A')).women_can === true, r);
  r = await call('PUT', '/api/avail/women', null, { on: true }); T('没登录不能改', r.s === 401, r);
  for (const [name, g, rv, want] of [['男生', 'm', false, false], ['没填性别', null, false, false], ['核实中', 'f', true, false], ['女生', 'f', false, true]]) {
    await clean(); await gender('B', g, rv); await set('A', [S(d2, 2)]); r = await set('B', [S(d2, 2)]); T(`开着的人配${name}：${want ? '能' : '不能'}`, r.j.matched === (want ? 1 : 0), r);
    T(`开着的人与${name}：浅绿一致`, (await peers('B')).peers.length === (want ? 1 : 0));
    await clean(); await gender('B', g, rv); T(`开着的人与${name}的局：现成局${want ? '提醒' : '不提醒'}`, (await hitFor(who.B)) === want);
  }
  await clean(); await gender('B', 'm'); await women('A', false); const it9 = await makeIntro(); T('关掉后照常配男生', !!it9);
  await women('A', true); T('开启后：已开着的引荐立即结束', !(await state('A')).intro && !(await state('B')).intro);
  await q('update users set avail_women_only=false, gender=null, gender_review=false, main_club_id=null'); await clean();

  // —— 发送前作废与文字 ——
  await wipe(); await q('delete from games'); await set('A', [S(d2, 1)]); await set('B', [S(d2, 1)]);
  await q(`insert into user_devices(user_id, platform, push_endpoint, push_p256dh, push_auth) values ($1,'mobile','https://push.test/a','k','a'), ($2,'mobile','https://push.test/b','k','b')`, [who.A, who.B]);
  i = (await state('B')).intro; await answer('B', i.id, 'yes');
  const sent = [], pool = { connect: async () => { const cl = new pg.Client({ host: c.host, port: c.port, user: 'nbq_api', database: 'nbq' }); await cl.connect(); cl.release = () => cl.end(); return cl } };
  const noon = (await q(`select (extract(epoch from (city_today('melb') + time '12:00') at time zone 'Australia/Melbourne') * 1000)::float8 t`))[0].t;
  await q(`update notifications set created_at = to_timestamp($1::float8 / 1000), send_after = null`, [noon]);
  await dispatch(pool, { push: { send: async (sub, p) => { sent.push([sub.endpoint, p]); return { status: 201 } } }, now: noon, maxAgeMs: 1e12 });
  T('没答的人收到推送', sent.length === 1 && sent[0][0].endsWith('/a') && sent[0][1].title === '有个小惊喜' && sent[0][1].body === '点击查看' && !JSON.stringify(sent[0][1]).includes('球友B'), sent);
  T('已经答过的人不再推', (await q(`select reason from notification_deliveries d join notifications n on n.id=d.notification_id where n.user_id=$1`, [who.B])).some(x => x.reason === 'stale:intro_ended'));

  // —— 上线前加固（20270206） ——
  await wipe(); await q('delete from games'); await q(`update users set status='active'`);
  await set('A', [S(d2, 2)], { lat: -37.86, lng: 145.05 });
  const probe = async lat => (await peers('B', { lat, lng: 145.05 })).peers.length;
  T('「有人也想打」的查询位置粗到约 10 公里：同一格里挪动结果不变', (await probe(-37.96)) === (await probe(-38.04)), [await probe(-37.96), await probe(-38.04)]);
  await q('delete from rate_hits'); await q(`insert into rate_hits(subject, grp) select $1, 'avail_peers' from generate_series(1, 240)`, [who.B]);
  r = await call('POST', '/api/avail/peers', tk.B, { city: 'melb' }); T('查询限流：一小时 240 次', r.s === 429 && r.j.error === 'rate_limited', r);
  r = await set('B', [S(d2, 2)]); T('查询限流不占保存的次数', r.s === 200, r);
  i = (await state('A')).intro; await answer('A', i.id, 'yes'); await add('D', 5.0);
  await q(`insert into blocks(blocker_id, blocked_id) values ($1,$2)`, [who.B, who.A]);
  r = await set('D', [S(d2, 2)]); T('屏蔽后那条引荐不再占名额：A 可以和别人配', r.j.matched === 1 && (await state('A')).intro?.other.id === who.D, [r.j, (await state('A')).intro]);
  T('被结束的那条记为冲突', (await q(`select ended_why from avail_intros where $1 in (user_a, user_b)`, [who.B]))[0].ended_why === 'conflict');
  await q('delete from blocks');
  // 远处的局不提醒
  await wipe(); await q('delete from games'); await set('A', [S(d5, 2)]);
  const V3 = (await q(`select id from venues where name = 'Far Courts'`))[0].id;
  await q(`insert into games(share_code, host_id, venue_id, starts_at, duration_min, game_type, capacity, utr_min, utr_max, visibility) values ('far001',$1,$2,($3::date + time '14:00') at time zone 'Australia/Melbourne',90,'singles',2,4,6,'public')`, [who.H, V3, d5]);
  T('超过 15 公里的局不提醒', !(await kinds('A')).length, await kinds('A'));
  await newGame('near01'); T('附近的局照提醒', (await kinds('A')).join() === 'avail_hit', await kinds('A'));
  // 熄灭后：清空放行；排着队的提醒作废
  await wipe(); await q('delete from games'); await set('A', [S(d2, 1)]); await set('B', [S(d2, 1)]);
  await q(`insert into app_switches(key, is_on) values ('off_avail', true) on conflict (key) do update set is_on = true`);
  T('熄灭后发送前判为停发', (await q(`select nbq_avail_notif($1,$2) r`, [who.A, who.B]))[0].r.muted === true);
  r = await set('A', []); T('熄灭期间能清空自己的时间', r.s === 200 && !(await q('select count(*)::int n from avail_slots where user_id=$1', [who.A]))[0].n, r);
  await q(`update app_switches set is_on = false where key = 'off_avail'`);
  T('没熄灭、没关提醒 → 不停发', (await q(`select nbq_avail_notif($1,$2) r`, [who.A, who.B]))[0].r.muted === false);
  // 引荐开着、但两人已经不能配了（少遇到 / 改了邀约设置）：排着队的提醒也不发
  await wipe(); await set('A', [S(d2, 1)]); await set('B', [S(d2, 1)]);
  const staleNow = async () => (await q(`select nbq_avail_notif($1,$2) r`, [who.A, who.B]))[0].r.stale;
  T('能配时不作废', (await staleNow()) === false);
  await q(`insert into player_prefs(user_id, target_id, pref) values ($1,$2,'less')`, [who.B, who.A]); T('对方设了少遇到：提醒作废', (await staleNow()) === true); await q('delete from player_prefs');
  await q(`update users set invite_from='none' where id=$1`, [who.B]); T('对方关了邀约：提醒作废', (await staleNow()) === true); await q(`update users set invite_from='all'`);
  // —— 第二轮复核（20270210） ——
  // 局里有「不再碰面」的人还在待确认：提醒了也加不进去（加入检查用 nbq_nomeet_conflict），就别提醒
  await wipe(); await q('delete from games'); await q('delete from blocks'); await q('delete from player_prefs');
  await set('A', [S(d5, 2)]);
  await q('insert into blocks(blocker_id, blocked_id) values ($1,$2)', [who.A, who.D]);
  const pend = await newGame('pnd001', { vis: 'private' });
  await q(`insert into game_participants(game_id, user_id, role, status, via) values ($1,$2,'player','pending','request')`, [pend, who.D]);
  await q(`update games set visibility='public', status='full' where id=$1`, [pend]); await q(`update games set status='open' where id=$1`, [pend]);
  T('待确认申请里有不再碰面的人：不提醒', !(await kinds('A')).length, await kinds('A'));
  await q('delete from blocks'); await q('delete from game_participants; delete from games');
  // 两个并发事务各建一场撞上的局：也只提醒一次
  await wipe(); await set('A', [S(d5, 2)]);
  const conn = async () => { const cl = new pg.Client({ host: c.host, port: c.port, user: 'postgres', database: 'nbq' }); await cl.connect(); return cl };
  const c1 = await conn(), c2 = await conn();
  const ins = (cl, code) => cl.query(`insert into games(share_code, host_id, venue_id, starts_at, duration_min, game_type, capacity, utr_min, utr_max, visibility) values ($1,$2,$3,($4::date + time '14:00') at time zone 'Australia/Melbourne',90,'singles',2,4,6,'public')`, [code, who.H, V1, d5]);
  await c1.query('begin'); await ins(c1, 'par001'); await c2.query('begin');
  const second = ins(c2, 'par002');
  await new Promise(res => setTimeout(res, 300)); await c1.query('commit'); await second; await c2.query('commit');
  await c1.end(); await c2.end();
  T('并发建两场撞上的局：只提醒一次', (await kinds('A')).join() === 'avail_hit', await kinds('A'));
  await q('delete from games');
  // 一方改掉时间：另一方还有空，当场跟别人重新配
  await wipe(); await set('A', [S(d2, 2)]); await set('D', [S(d2, 2)]); await set('B', [S(d2, 2)]);
  const first = (await state('D')).intro?.other.id, keep = first === who.A ? 'D' : 'A', drop = keep === 'D' ? 'A' : 'D';
  const third = (await state('B')).intro ? null : 'B';
  T('前提：A、D 配上，B 落单', !!first && third === 'B', [first, (await state('B')).intro]);
  await set(drop, []);
  T('对方改时间后，留着时间的一方重新配上', (await state(keep)).intro?.other.id === who.B, (await state(keep)).intro);
  // 过期数据清理
  await wipe();
  await q(`insert into avail_slots(user_id, city, day, part) values ($1,'melb',current_date - 20,1), ($1,'melb',current_date - 5,1)`, [who.A]);
  await q(`insert into avail_intros(city, day, part, starts_at, user_a, user_b) values ('melb', current_date - 400, 1, now() - interval '400 days', $1, $2), ('melb', current_date - 100, 1, now() - interval '100 days', $1, $2)`, [who.A, who.B]);
  await q(`select job_nightly()`);
  T('时间表过 14 天删、引荐过 12 个月删', (await q('select (select count(*) from avail_slots)::int s, (select count(*) from avail_intros)::int i'))[0].s === 1 && (await q('select count(*)::int i from avail_intros'))[0].i === 1);
  const jf = await deps.db.asUser(who.A, async qq => qq(`select nbq_avail_purge()`)).then(() => 'ok', e => e.code);
  T('清理函数前台调不了', jf === '42501', jf);
  // 夏令时：时段按城市墙上时间
  const wall = async d => (await q(`select (nbq_avail_time('melb', $1::date, 1) at time zone 'UTC')::text t`, [d]))[0].t;
  T('夏令时前后都是当地 9:00', (await wall('2027-04-03')) === '2027-04-02 22:00:00' && (await wall('2027-04-05')) === '2027-04-04 23:00:00', [await wall('2027-04-03'), await wall('2027-04-05')]);
  await wipe(); await q('delete from games'); await set('A', [S(d2, 1)]); await set('B', [S(d2, 1)]); i = (await state('B')).intro; await answer('B', i.id, 'yes');

  // —— 导出与注销 ——
  await q('delete from rate_hits');
  r = await deps.db.asUser(who.B, async qq => (await qq('select api_export_me() v')).rows[0].v).then(v => ({ s: 200, j: v }), e => ({ s: 0, j: e.message }));
  const ex = JSON.stringify(r.j);
  T('导出带自己的时间和回答', r.s === 200 && ex.includes('avail_slots') && ex.includes('"my_answer":"yes"'), ex.slice(0, 300));
  T('导出不带对方的回答和身份', !ex.includes('a_answer') && !ex.includes(who.A), '');
  await q(`update users set status='deleted', status_since=now() where id=$1`, [who.B]);
  T('注销后时间和没成局的引荐都删掉', (await q('select (select count(*) from avail_slots where user_id=$1)::int s, (select count(*) from avail_intros where $1 in (user_a,user_b))::int i', [who.B]))[0].s === 0 && !(await state('A')).intro);
} catch (e) { fail++; console.log('FAIL 测试脚本异常', e.stack) }
finally { await admin?.end().catch(() => { }); c.stop() }
console.log(`avail: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
