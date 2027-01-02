// 墨尔本网球墙地图 · 接口函数（ADR 0033，技术方案 §3）：读写规则全在 api_map_* / admin_map_* 里，这里逐条测；接口层（handler）的用例在 api_write
import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
import { startCluster, loadSchema } from './cluster.mjs';
import { SB_FEED_SQL } from '../../server/api/handler.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const c = startCluster(); let pool;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  const again = ['20261228_map_api', '20261229_map_rate_day', '20261230_map_court', '20261231_map_name_60', '20270106_map_import', '20270111_map_admin_merge', '20270112_pref_export_v3', '20270130_map_admin_unmerge_edit'].flatMap(f => loadSchema(c, 'nbq', path.join(DIR, `server/migrations/${f}.sql`)));   // 按顺序重跑：后一个替换了前一个的函数
  T('迁移可以重复运行', !again.length, again.slice(0, 3));
  pool = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 4 });
  const one = async (s, p) => (await pool.query(s, p)).rows[0];
  const as = (role, uid, adm) => async (sql, params) => { const cl = await pool.connect();
    try { await cl.query('begin'); await cl.query(`set local role ${role}`); if (uid) await cl.query(`select set_config('nbq.uid', $1, true)`, [uid]);
      if (adm) await cl.query(`select set_config('nbq.admin', $1, true)`, [adm]);
      const r = await cl.query(sql, params); await cl.query('commit'); return { ok: true, rows: r.rows, r: r.rows[0] && Object.values(r.rows[0])[0] } }
    catch (e) { await cl.query('rollback').catch(() => { }); return { ok: false, err: e.message, detail: e.detail } } finally { cl.release() } };
  let seq = 0;   // 手机号按顺序发：随机 4 位会撞唯一索引（CI 偶发红）
  const mkUser = async (n, old = true) => (await one(`insert into users(nickname, phone_e164, utr, gender, created_at) values ($1, $2, 5, 'm', now() - $3::interval) returning id`,
    [n, '+6140000' + String(++seq).padStart(4, '0'), old ? '3 days' : '1 hour'])).id;
  const A = await mkUser('A'), B = await mkUser('B'), N = await mkUser('N', false);
  const a = as('nbq_user', A), b = as('nbq_user', B), n = as('nbq_user', N), anon = as('nbq_user', null);
  await pool.query(`insert into suburbs(name, postcode, centroid) values ('Albert Park','3206','SRID=4326;POINT(144.955 -37.845)'), ('Richmond','3121','SRID=4326;POINT(145.0 -37.82)')`);
  const W = { layer: 'wall', kind: 'wall', lat: -37.8452, lng: 144.9553, body: '回弹很稳，早上人少' };
  const sub = (f, x) => f('select api_map_submit($1::jsonb) as r', [JSON.stringify({ ...W, ...x })]);
  const feel = (f, x) => f('select api_map_feel($1::jsonb) as r', [JSON.stringify(x)]);
  const list = f => f(`select api_map_list('wall') as r`);
  const get = (f, no) => f(`select api_map_get('wall', $1) as r`, [no]);
  const key = (u, s = 'abcdefgh') => `sb/${u}/${s}.jpg`;
  const err = (r, code) => !r.ok && r.err === code;

  let r = await list(anon);
  T('没登录能读整层：图层配置 + 空列表', r.ok && r.r.layer.key === 'wall' && r.r.layer.topic_id === 'walls' && r.r.layer.photo_max === 1 && r.r.places.length === 0, r);

  // ---- 标新点 ----
  r = await sub(a, {}); const p1 = r.r;
  T('不带照片也能标新点（照片可选）：待审核、有编号、区名由服务端按最近的区算', r.ok && p1.status === 'pending' && p1.no > 0 && p1.suburb === 'Albert Park', r);
  const post1 = await one(`select * from sb_posts where id=$1`, [p1.post_id]);
  T('第一条感受 = 场边帖：话题 walls、长期、先藏起来（map_pending）、楼层 1', post1.topic_id === 'walls' && post1.forever && post1.status === 'hidden' && post1.hidden_reason === 'map_pending' && post1.floor === 1, post1);
  T('没照片：封面为空', (await one(`select cover_post_id from map_places where id=$1`, [p1.id])).cover_post_id === null);
  r = await sub(a, { lat: -37.8222, lng: 145.0011, kind: 'spot', name: 'Richmond 停车场后墙', photos: [{ key: key(A), w: 800, h: 600 }] }); const p2 = r.r;
  T('带 1 张照片：照片进 sb_photos、成为封面', r.ok && +(await one(`select count(*) n from sb_photos where post_id=$1`, [p2.post_id])).n === 1
    && (await one(`select cover_post_id from map_places where id=$1`, [p2.id])).cover_post_id === p2.post_id, r);
  T('新号（注册不到 24 小时）不能标新点', err(await sub(n, {}), 'map_new_account'));
  T('城市服务范围外被拦', err(await sub(b, { lat: -33.86, lng: 151.2 }), 'map_out_of_city'));
  T('类型不在本层被拦', err(await sub(b, { kind: 'court' }), 'invalid'));
  T('本层没有客观信息：attrs 带键被拦', err(await sub(b, { attrs: { surface: 'brick' } }), 'invalid'));
  { // 第二层公共球场（20261230_map_court）：同一套接口，客观信息按取值表存、读回原样；单独用一个号，不影响下面网球墙的计数
    const K = await mkUser('K'), k = as('nbq_user', K), CW = { layer: 'court', kind: 'court', lat: -37.7865, lng: 144.983, body: '晚上八点以后基本没人' };
    const ok1 = await sub(k, { ...CW, attrs: { fee: 'free', book: 'walkin', light: 'yes', courts: '2', surface: 'syn' } });
    const got = ok1.ok && await k(`select api_map_get('court', $1) as r`, [ok1.r.no]);
    T('公共球场：带客观信息标新点，详情读回原样', ok1.ok && got.ok && Object.entries(got.r.place.attrs).sort().join() === 'book,walkin,courts,2,fee,free,light,yes,surface,syn', [ok1, got]);
    T('公共球场：值不在取值表里被拦（invalid）', err(await sub(k, { ...CW, lat: -37.80, attrs: { light: 'maybe' } }), 'invalid'));
    T('名字 60 字能存（12-21 从 30 翻倍）', (await sub(k, { ...CW, lat: -37.81, name: '球'.repeat(60) })).ok);
    T('公共球场：网球墙的类型不能用', err(await sub(k, { ...CW, lat: -37.80, kind: 'wall' }), 'invalid'));
    T('公共球场的感受发在话题 courts', (await one(`select topic_id from sb_posts where id=$1`, [ok1.r && ok1.r.post_id])).topic_id === 'courts');
  }
  T('名字超过 60 字被拦（12-21 从 30 翻倍）', err(await sub(b, { name: '墙'.repeat(61) }), 'invalid'));
  T('感受为空被拦（必须有字）', err(await sub(b, { body: '  ' }), 'invalid'));
  T('感受带链接被拦', err(await sub(b, { body: '看 www.x.com' }), 'message_link'));
  T('照片超过本层上限（1 张）被拦', err(await sub(b, { photos: [{ key: key(B, 'aaaaaaaa') }, { key: key(B, 'bbbbbbbb') }] }), 'invalid'));
  T('照片键不是自己的被拦', err(await sub(b, { photos: [{ key: key(A, 'cccccccc') }] }), 'invalid'));
  T('坐标不是数字被拦', err(await sub(b, { lat: '-37.8' }), 'invalid'));
  T('没登录不能标', err(await sub(anon, {}), 'login_required'));
  T('被拦的提交一行都没写', +(await one(`select count(*) n from map_places where submitted_by=$1`, [B])).n === 0);

  r = await list(anon); T('没登录：看不到待审核的点', r.r.places.length === 0, r.r.places);
  r = await list(b); T('别人：看不到 A 待审核的点', r.r.places.length === 0);
  r = await list(a); T('自己：看得到自己待审核的点（mine）', r.r.places.length === 2 && r.r.places.every(x => x.mine && x.status === 'pending'), r.r.places);
  T('自己的待审核点：封面给作者看（public = false）', r.r.places.find(x => x.no === p2.no).cover?.public === false);
  T('别人打开待审核点 = 不存在', err(await get(b, p1.no), 'not_found') && err(await get(anon, p1.no), 'not_found'));
  r = await get(a, p1.no); T('自己打开待审核点：点 + 自己那条感受的 id', r.ok && r.r.place.no === p1.no && r.r.feel_ids.length === 1 && r.r.feel_ids[0] === p1.post_id, r);

  // 场边流（接口层同一句 SQL）：待审核的感受不出现
  const feed = async f => (await f(SB_FEED_SQL, ['melb', 'walls', null, null, 50, null])).rows.map(x => x.id);
  T('场边话题流里没有待审核的感受', !(await feed(anon)).includes(p1.post_id) && !(await feed(b)).includes(p1.post_id));

  // ---- 查重 ----
  r = await b(`select api_map_nearby('wall', -37.8455, 144.9556) as r`);
  T('查重：别人看不到 A 待审核的点', r.ok && r.r.length === 0, r);
  r = await a(`select api_map_nearby('wall', -37.8455, 144.9556) as r`);
  T('查重：自己的待审核点在 150 米内、带距离', r.ok && r.r.length === 1 && r.r[0].no === p1.no && r.r[0].m < 150, r);
  r = await a(`select api_map_nearby('wall', -37.8475, 144.9553) as r`);
  T('查重：250 米外不算', r.ok && r.r.length === 0, r);

  // 限频单独在文末测（每天 10 个，按墨尔本自然日）
  const p3 = (await sub(a, { lat: -37.83, lng: 144.97 })).r;
  const p4 = (await sub(b, { lat: -37.8453, lng: 144.9554 })).r;

  // ---- 开关 ----
  await pool.query(`update map_layers set active=false where key='wall'`);
  T('图层停收：不能标新点', err(await sub(b, { lat: -37.81, lng: 144.96 }), 'map_closed'));
  T('图层停收：还能看', (await list(anon)).ok);
  await pool.query(`update map_layers set active=true where key='wall'`);
  await pool.query(`insert into app_switches(key, is_on) values ('off_map_write', true)`);
  T('off_map_write：不能写、还能看', err(await sub(b, { lat: -37.81, lng: 144.96 }), 'map_off') && (await list(anon)).ok);
  await pool.query(`insert into app_switches(key, is_on) values ('off_map', true)`);
  T('off_map：读也停', err(await list(anon), 'map_off') && err(await get(a, p1.no), 'map_off'));
  await pool.query(`delete from app_switches where key in ('off_map','off_map_write')`);

  // ---- 后台 ----
  const OP = (await one(`insert into admin_users(email, name, role, password_hash, totp_secret) values ('op@x','运营','operator','x','x') returning id`)).id;
  const VW = (await one(`insert into admin_users(email, name, role, password_hash, totp_secret) values ('vw@x','只读','viewer','x','x') returning id`)).id;
  const op = as('nbq_admin', null, OP), vw = as('nbq_viewer', null, VW), vwAsAdmin = as('nbq_admin', null, VW);
  const rev = (f, id, act, x = {}) => f('select admin_map_review($1, $2, $3::jsonb) as r', [id, act, JSON.stringify(x)]);
  r = await vw(`select admin_map_list('wall') as r`);
  T('只读后台能看审核队列：4 个待审核、带感受和附近的点', r.ok && r.r.length === 4 && r.r[0].posts.length === 1 && r.r.find(x => x.no === p4.no).near.some(z => z.no === p1.no), r);
  { const rc = await vw(`select admin_map_list('court') as r`);   // 第二层：审核时看得到提交人填的客观信息
    T('后台审核队列（公共球场）带 attrs', rc.ok && rc.r.length === 2 && rc.r.some(x => x.attrs.fee === 'free' && x.attrs.courts === '2'), rc) }
  T('只读后台不能审核', !(await rev(vw, p1.id, 'verify')).ok && err(await rev(vwAsAdmin, p1.id, 'verify'), 'admin_forbidden'));
  T('前台不能调后台函数、不能调内部函数', !(await a(`select admin_map_review('${p1.id}', 'verify')`)).ok && !(await a(`select map_gate()`)).ok);

  // 被举报隐藏的感受不能被「通过」误放出来
  const extra = (await one(`insert into sb_posts(user_id, city, body, topic_id, floor, forever, status, hidden_reason) values ($1,'melb','举报藏了','walls',99,true,'hidden','spam') returning id`, [A])).id;
  await pool.query(`insert into map_place_posts(post_id, place_id) values ($1,$2)`, [extra, p1.id]);
  r = await rev(op, p1.id, 'verify', { name: 'Albert Park 练习墙' });
  T('通过：已验证、顺手改名', r.ok && r.r.status === 'verified' && r.r.name === 'Albert Park 练习墙', r);
  T('通过：map_pending 的感受放出来', (await one(`select status from sb_posts where id=$1`, [p1.post_id])).status === 'visible');
  T('通过：被举报隐藏的那条仍隐藏', (await one(`select status, hidden_reason from sb_posts where id=$1`, [extra])).hidden_reason === 'spam');
  T('通过：提交人收到一条 map_ok（附那条感受）', +(await one(`select count(*) n from notifications where user_id=$1 and kind='map_ok' and sb_post_id=$2`, [A, p1.post_id])).n === 1);
  T('通过：写进后台审计', +(await one(`select count(*) n from admin_audit_log where action='map.review' and target=$1`, ['map:' + p1.id])).n === 1);
  T('重复通过 = 状态已变', err(await rev(op, p1.id, 'verify'), 'state_changed'));
  r = await list(anon); T('通过后没登录也看得到；感受数 1、最近一条', r.r.places.length === 1 && r.r.places[0].feels === 1 && r.r.places[0].last.body === W.body, r.r.places);
  r = await get(anon, p1.no); T('没登录打开已验证的点：只给公开的感受', r.ok && r.r.feel_ids.length === 1 && r.r.feel_ids[0] === p1.post_id, r);
  T('场边话题流里出现通过的感受', (await feed(anon)).includes(p1.post_id));

  // ---- 写感受 ----
  r = await feel(b, { no: p1.no, body: '下午有阴影', photos: [{ key: key(B, 'dddddddd') }] });
  T('给已验证的点写感受：直接公开', r.ok && (await one(`select status, forever, topic_id from sb_posts where id=$1`, [r.r.id])).status === 'visible', r);
  T('点还没封面、这条带图 → 成为封面', (await one(`select cover_post_id from map_places where id=$1`, [p1.id])).cover_post_id === r.r.id);
  T('同一个点 30 天一条', err(await feel(b, { no: p1.no, body: '再来一条' }), 'map_feel_once'));
  T('待审核的点不能写感受', err(await feel(b, { no: p2.no, body: '好' }), 'not_found'));
  T('编号不是数字被拦', err(await feel(b, { no: 'x', body: '好' }), 'invalid'));

  // ---- 驳回 / 合并 / 下线 ----
  T('驳回必须选原因', err(await rev(op, p3.id, 'reject'), 'invalid'));
  r = await rev(op, p3.id, 'reject', { reason: 'private' });
  T('驳回：状态、感受改 map_rejected 仍隐藏、通知 map_no', r.ok && r.r.status === 'rejected' && (await one(`select hidden_reason from sb_posts where id=$1`, [p3.post_id])).hidden_reason === 'map_rejected'
    && +(await one(`select count(*) n from notifications where user_id=$1 and kind='map_no'`, [A])).n === 1, r);
  r = await get(a, p3.no); T('自己打开被驳回的点：带原因', r.ok && r.r.place.reject_reason === 'private', r);
  T('别人打开被驳回的点 = 不存在', err(await get(b, p3.no), 'not_found'));
  T('合并目标必须是同层已验证的点', err(await rev(op, p4.id, 'merge', { into: p2.id }), 'invalid') && err(await rev(op, p4.id, 'merge', { into: 'x' }), 'invalid'));
  r = await rev(op, p4.id, 'merge', { into: p1.id });
  T('合并：感受搬到目标并公开', r.ok && (await one(`select place_id from map_place_posts where post_id=$1`, [p4.post_id])).place_id === p1.id
    && (await one(`select status from sb_posts where id=$1`, [p4.post_id])).status === 'visible', r);
  r = await get(anon, p4.no); T('打开被合并的点 → 跳到目标', r.ok && r.r.moved_to === p1.no, r);
  r = await rev(op, p1.id, 'hide');
  T('下线：地图上不再出现、打开 = 不存在', r.ok && (await list(anon)).r.places.length === 0 && err(await get(anon, p1.no), 'not_found'));
  T('下线后可以再通过（恢复）、不再发通知', (await rev(op, p1.id, 'verify')).ok && +(await one(`select count(*) n from notifications where kind='map_ok' and user_id=$1`, [A])).n === 1);

  // ---- 已上线 / 已下线的点也能在后台直接合并（20270111，所有者 12-22：删一条数据不该走迁移、等批准）----
  { const mk = async (lat, nm, st = 'verified') => one(`insert into map_places(layer, kind, name, location, city, status) select 'wall', 'wall', $3, st_setsrid(st_makepoint($2, $1), 4326)::geography, city, $4 from map_places where id = $5 returning id, no`, [lat, 144.9553, nm, st, p1.id]);
    const q = await mk(-37.8479, '导入的重复墙'), old = await mk(-37.849, '更早并进来的', 'verified');   // q 离 p1 约 300 米
    await pool.query(`update map_places set status = 'merged', merged_into = $1 where id = $2`, [q.id, old.id]);
    await pool.query(`update map_places set submitted_by = $1 where id = $2`, [B, q.id]);   // 有提交人：合并已上线的点也不该再通知
    await pool.query(`insert into map_place_sources(source, ref, place_id, tier) values ('osm', 'osm:way/1', $1, 'A')`, [q.id]);
    const qp = (await one(`insert into sb_posts(user_id, city, body, topic_id, floor, forever, status, photo_count) values ($1,'melb','重复点上的感受','walls',98,true,'visible',1) returning id`, [B])).id;
    await pool.query(`insert into map_place_posts(post_id, place_id) values ($1,$2)`, [qp, q.id]);
    await pool.query(`update map_places set cover_post_id = $1 where id = $2`, [qp, q.id]);
    await pool.query(`update map_places set cover_post_id = null where id = $1`, [p1.id]);
    let lv = await vw(`select admin_map_list('wall', 'verified') as r`);
    T('已上线列表：新的在前', lv.ok && lv.r[0].id === q.id && lv.r.at(-1).id === p1.id, lv.ok && lv.r.map(x => x.name));
    T('已上线列表：只取 1 条时取最新的', (await vw(`select admin_map_list('wall', 'verified', 1) as r`)).r[0].id === q.id);
    T('已上线列表：附近放宽到 500 米（300 米外的 p1 也列出来）', lv.ok && lv.r[0].near.some(z => z.id === p1.id && z.m > 250), lv.ok && lv.r[0].near);
    { const o1 = await mk(-37.80, '待审核旧', 'pending'), o2 = await mk(-37.79, '待审核新', 'pending');
      await pool.query(`update map_places set created_at = now() - interval '9 days' where id = $1`, [o1.id]);
      lv = await vw(`select admin_map_list('wall') as r`); const ids = lv.ok ? lv.r.map(x => x.id) : [];
      T('待审核列表仍是旧的在前', ids.indexOf(o1.id) >= 0 && ids.indexOf(o1.id) < ids.indexOf(o2.id), lv.ok && lv.r.map(x => x.name));
      await pool.query(`delete from map_places where id = any($1)`, [[o1.id, o2.id]]) }
    const nOk = +(await one(`select count(*) n from notifications where kind='map_ok'`)).n;
    T('已上线的点不能并进自己、不能并进已合并的点', err(await rev(op, q.id, 'merge', { into: q.id }), 'invalid') && err(await rev(op, q.id, 'merge', { into: old.id }), 'invalid'));
    r = await rev(op, q.id, 'merge', { into: p1.id });
    T('已上线的点合并：状态 merged、指向目标', r.ok && r.r.status === 'merged' && (await one(`select merged_into from map_places where id=$1`, [q.id])).merged_into === p1.id, r);
    T('已上线的点合并：感受和封面搬到目标', (await one(`select place_id from map_place_posts where post_id=$1`, [qp])).place_id === p1.id && (await one(`select cover_post_id from map_places where id=$1`, [p1.id])).cover_post_id === qp);
    T('已上线的点合并：来源编号留在被合并的点上（收集器重跑认得出、不再导入）', (await one(`select place_id from map_place_sources where ref='osm:way/1'`)).place_id === q.id);
    T('以前并进它的点改指新目标', (await one(`select merged_into from map_places where id=$1`, [old.id])).merged_into === p1.id);
    T('已上线的点合并：不再给提交人发通知', +(await one(`select count(*) n from notifications where kind='map_ok'`)).n === nOk);
    r = await get(anon, q.no); T('打开被合并的已上线点 → 跳到目标', r.ok && r.r.moved_to === p1.no, r);
    T('已合并的点不能再合并', err(await rev(op, q.id, 'merge', { into: p1.id }), 'state_changed'));
    const h = await mk(-37.8461, '下线过的');
    T('下线', (await rev(op, h.id, 'hide')).ok);
    r = await rev(op, h.id, 'merge', { into: p1.id });
    T('已下线的点也能合并', r.ok && r.r.status === 'merged', r);
    // ---- 撤销合并、改信息（20270130，所有者 12-23：合错了不用写 SQL 改回，已上线的点改名字 / 费用 / 灯光不用写迁移）----
    lv = await vw(`select admin_map_list('wall', 'merged') as r`);
    { const x = lv.ok && lv.r.find(z => z.id === q.id), y = lv.ok && lv.r.find(z => z.id === old.id);
      T('已合并列表：带合并目标、能搬回几条感受', x && +x.into.no === +p1.no && x.into.id === p1.id && x.moved === 1 && y && y.into.id === p1.id && y.moved === 0, lv.ok ? lv.r : lv) }
    T('撤销合并：只对已合并的点', err(await rev(op, p1.id, 'unmerge'), 'state_changed'));
    const nN = +(await one(`select count(*) n from notifications`)).n;
    r = await rev(op, q.id, 'unmerge');
    T('撤销合并：回到已上线、不再指向目标', r.ok && r.r.status === 'verified' && (await one(`select merged_into from map_places where id=$1`, [q.id])).merged_into === null, r);
    T('撤销合并：合并时搬走的感受搬回来', (await one(`select place_id, moved_from from map_place_posts where post_id=$1`, [qp])).place_id === q.id
      && (await one(`select moved_from from map_place_posts where post_id=$1`, [qp])).moved_from === null);
    T('撤销合并：封面跟着照片回来，目标不再用它当封面', (await one(`select cover_post_id from map_places where id=$1`, [q.id])).cover_post_id === qp
      && (await one(`select cover_post_id from map_places where id=$1`, [p1.id])).cover_post_id !== qp);
    T('撤销合并：来源编号还在它身上（收集器重跑认得出、不会再导入）', (await one(`select place_id from map_place_sources where ref='osm:way/1'`)).place_id === q.id);
    T('撤销合并：别的点不受影响（更早并进来的仍并在目标上）、不发通知', (await one(`select merged_into from map_places where id=$1`, [old.id])).merged_into === p1.id
      && +(await one(`select count(*) n from notifications`)).n === nN);
    r = await get(anon, q.no); T('撤销后打开它：是它自己，不再跳走', r.ok && !r.r.moved_to && +r.r.place.no === +q.no, r);
    T('撤销后可以再合并（又记下感受来处）', (await rev(op, q.id, 'merge', { into: p1.id })).ok && (await one(`select moved_from from map_place_posts where post_id=$1`, [qp])).moved_from === q.id
      && (await rev(op, q.id, 'unmerge')).ok);
    r = await rev(op, q.id, 'edit', { name: '改过的名字', kind: 'spot' });
    T('改信息：名字、类型直接改，状态不动', r.ok && r.r.status === 'verified' && (await one(`select name, kind from map_places where id=$1`, [q.id])).name === '改过的名字'
      && (await one(`select kind from map_places where id=$1`, [q.id])).kind === 'spot', r);
    T('改信息：名字最多 60 字、类型必须是本层的、取值不对的客观信息被挡', err(await rev(op, q.id, 'edit', { name: '墙'.repeat(61) }), 'invalid')
      && err(await rev(op, q.id, 'edit', { kind: 'court' }), 'invalid') && err(await rev(op, q.id, 'edit', { attrs: { fee: 'free' } }), 'invalid'));
    T('改信息：名字清空 = 按区和类型显示', (await rev(op, q.id, 'edit', { name: '' })).ok && (await one(`select name from map_places where id=$1`, [q.id])).name === null);
    T('改信息：只对已上线 / 已下线的点（已合并、待审核的不行）', err(await rev(op, old.id, 'edit', { name: 'x' }), 'state_changed'));
    T('改信息：已下线的点也能改，仍是已下线', (await rev(op, q.id, 'hide')).ok && (await rev(op, q.id, 'edit', { name: '下线时改' })).ok
      && (await one(`select status, name from map_places where id=$1`, [q.id])).status === 'hidden');
    T('改信息：没有地图权限的后台账号不能改', !(await vwAsAdmin(`select admin_map_review('${q.id}', 'edit', '{"name":"y"}')`)).ok && (await one(`select name from map_places where id=$1`, [q.id])).name === '下线时改');
    await pool.query(`update map_places set cover_post_id = null where id = any($1)`, [[p1.id, q.id]]);
    await pool.query(`delete from map_place_posts where post_id = $1`, [qp]); await pool.query(`delete from sb_posts where id = $1`, [qp]);
  }

  // ---- 隐私导出 / 权限 ----
  r = await a(`select api_export_me() as r`);
  T('导出我的数据：含我标记的点', r.ok && r.r.map.places.length === 3, r.ok ? r.r.map : r);
  const priv = async (role, fn) => (await one(`select has_function_privilege($1, $2, 'execute') b`, [role, fn])).b;
  T('前台函数：nbq_user 能调，后台 / 只读 / 公开角色不能', await priv('nbq_user', 'api_map_submit(jsonb)') && !(await priv('nbq_viewer', 'api_map_submit(jsonb)')) && !(await priv('nbq_admin', 'api_map_feel(jsonb)')) && !(await priv('anon', 'api_map_list(text)')));
  T('内部函数只给服务角色', !(await priv('nbq_user', 'map_feel_insert(uuid, map_layers, uuid, text, jsonb, boolean)')) && !(await priv('nbq_user', 'map_place_json(map_places, uuid)')));
  T('审核函数只给 nbq_admin', await priv('nbq_admin', 'admin_map_review(uuid, text, jsonb)') && !(await priv('nbq_viewer', 'admin_map_review(uuid, text, jsonb)')) && !(await priv('nbq_user', 'admin_map_list(text, text, integer)')));

  // ---- 限频（HAN 12-20）：每人每天标 10 个新点、写 10 条感受，按墨尔本自然日算（0 点清零，含夏令时）；地图不占场边发帖次数 ----
  //   旧规则是滚动 24 小时（每天 3 个）+ 每周 10 个：晚上标满 3 个，第二天白天还在 24 小时里，仍报「明天再来」
  const toMidnight = async () => +(await one(`select extract(epoch from mel_day_start(mel_today() + 1) - now()) s`)).s;
  const yesterday = async u => pool.query(`update rate_hits set at = mel_day_start(mel_today()) - interval '1 minute' where subject = $1`, [u]);   // 把这个人今天的计数挪到昨天 23:59
  const C = await mkUser('C'), D = await mkUser('D'), cc = as('nbq_user', C), dd = as('nbq_user', D);
  const at = i => ({ lat: -37.80 - (i % 6) * 0.004, lng: 144.93 + Math.floor(i / 6) * 0.004 });
  const mine = []; let okN = 0;
  for (let i = 0; i < 10; i++) { r = await sub(cc, at(i)); if (r.ok) { okN++; mine.push(r.r.id) } }
  T('一天能标 10 个新点（连着标也不被场边每小时 5 条挡住）', okN === 10, okN);
  r = await sub(cc, at(10));
  T('第 11 个新点 map_place_limit，要等到墨尔本次日 0 点', err(r, 'map_place_limit') && Math.abs(+r.detail - await toMidnight()) <= 5, r);
  T('地图提交不记场边发帖次数', +(await one(`select count(*) n from rate_hits where subject=$1 and grp='sb_post'`, [C])).n === 0);
  await yesterday(C);
  r = await sub(cc, at(10)); if (r.ok) mine.push(r.r.id);
  T('昨天 23:59 前标满的不算今天：过了 0 点就能再标', r.ok, r);
  r = await sub(cc, at(11)); if (r.ok) mine.push(r.r.id);
  T('不再有每周上限：7 天里已标 11 个也能继续', r.ok, r);
  for (const id of mine) await rev(op, id, 'verify');
  okN = 0; for (let i = 0; i < 10; i++) if ((await feel(dd, { no: +(await one(`select no from map_places where id=$1`, [mine[i]])).no, body: '回弹稳' })).ok) okN++;
  T('一天能写 10 条感受', okN === 10, okN);
  r = await feel(dd, { no: +(await one(`select no from map_places where id=$1`, [mine[10]])).no, body: '回弹稳' });
  T('第 11 条感受 map_feel_limit，要等到墨尔本次日 0 点', err(r, 'map_feel_limit') && Math.abs(+r.detail - await toMidnight()) <= 5, r);
  await yesterday(D);
  r = await feel(dd, { no: +(await one(`select no from map_places where id=$1`, [mine[10]])).no, body: '回弹稳' });
  T('感受也按自然日：过了 0 点就能再写', r.ok, r);
  // 夏令时：墨尔本 4 月第一个周日有 25 小时、10 月第一个周日 23 小时。规则的时间窗要盖住 25 小时，否则那天 0 点后的头一个小时会漏算
  r = await one(`select extract(epoch from mel_day_start('2027-04-05') - mel_day_start('2027-04-04')) / 3600 a, extract(epoch from mel_day_start('2026-10-05') - mel_day_start('2026-10-04')) / 3600 b`);
  T('夏令时那两天：25 小时 / 23 小时', +r.a === 25 && +r.b === 23, r);
  const rl = (await pool.query(`select r.rule, r.day_reset, greatest(t - r.win, mel_day_start('2027-04-04')) = mel_day_start('2027-04-04') covers
    from rate_rules r, (select mel_day_start('2027-04-04') + interval '24 hours 59 minutes' t) x
    where r.enabled and r.code in ('map_place_limit', 'map_feel_limit') and r.grp in (select grp from rate_hits where subject in ($1, $2))`, [C, D])).rows;
  T('地图在用的限频规则都按自然日、夏令时 25 小时那天 23:59 仍从 0 点算起', rl.length === 2 && rl.every(x => x.day_reset && x.covers), rl);
} catch (e) { fail++; console.log('FAIL 异常 ' + (e.stack || e).toString().slice(0, 800)) }
finally { if (pool) await pool.end(); c.stop() }
console.log(`map_api: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
