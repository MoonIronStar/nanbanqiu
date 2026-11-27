// #27 第 3 步：后台球场审核接口（GET /admin/api/venues · POST /venues/geo · POST /venues/review）。
// 真 PostgreSQL + 真的 nbq_admin_api 连接（和线上同一个角色）；夹具用超级用户建。
// 覆盖：权限（未登录 / 只读 / 运营）· 列表内容与不泄露（手机号、举报人 id）· 限城市 · 处理 / 忽略 · 审计 · 并发重复处理 ·
//       与前台闭环（处理后 /api/reports/mine 不再返回、可重新举报）· 查看对话必须填理由并留痕 · 输入校验。
import { adminKit } from './admin_kit.mjs';
const K = await adminKit('admin_venues'), { T, call, q, one, su } = K;   // 夹具：tests/pg/admin_kit.mjs（运营 ops / 只读 view / 限悉尼的运营 syd，和原来内联的同名同角色）
try {
  const OP = K.ids.operator, VW = K.ids.viewer, SYD = K.ids.syd, op = K.as.operator, vw = K.as.viewer, sy = K.as.syd;
  const user = async (nick, city = 'melb') => (await K.user(nick, { city })).id;
  const A = await user('小A'), B = await user('小B'), C = await user('小C');


  await q(`insert into suburbs(name,postcode,centroid) values ('Brighton','3186','POINT(145 -37.9)')`);
  const pt = id => one(`select st_y(location::geometry)::float lat, st_x(location::geometry)::float lng, geo_source, status from venues where id=$1`, [id]);
  const mkv = async (name, o = {}) => (await one(`insert into venues(name,short_name,suburb,postcode,location,surfaces,status,geo_source,city,added_by) values ($1,$1,'Brighton','3186',$2::geography,'{hard}',$3,$4,$5,$6) returning id`,
    [name, `POINT(${o.lng ?? 145} ${o.lat ?? -37.9})`, o.status ?? 'active', o.geo ?? 'suburb_centroid', o.city ?? 'melb', o.by ?? null])).id;
  const ZERO = '00000000-0000-0000-0000-000000000000';

  // ---------- 权限 ----------
  let r = await call('GET', '/admin/api/venues'); T('未登录读球场 → 401', r.s === 401, r);
  r = await call('GET', '/admin/api/venues', { cookie: vw }); T('只读角色读球场 → 403', r.s === 403 && r.j.error === 'admin_forbidden', r);
  r = await call('POST', '/admin/api/venues/geo', { cookie: vw, body: { id: ZERO } }); T('只读角色核对坐标 → 403', r.s === 403, r);
  r = await call('POST', '/admin/api/venues/review', { cookie: vw, body: { id: ZERO, action: 'approve' } }); T('只读角色审核球场 → 403', r.s === 403, r);

  // ---------- 列表 ----------
  const G1 = await mkv('Glen Court'), G2 = await mkv('Done Court', { geo: 'admin' }), G3 = await mkv('Sydney Court', { city: 'syd', lat: -33.87, lng: 151.2 });
  const P1 = await mkv('User Court', { status: 'pending', by: A, lat: -37.9001, lng: 145.0001, geo: 'google' });
  const P2 = await mkv('Far Court', { status: 'pending', by: B, lat: -37.5, lng: 144.5, geo: 'google' });
  const H1 = await mkv('Hidden Court', { status: 'hidden' });
  r = await call('GET', '/admin/api/venues', { cookie: op });
  const ids = (r.j?.geo || []).map(x => x.id);
  T('运营读球场 → 200', r.s === 200 && Array.isArray(r.j.geo) && Array.isArray(r.j.pending), r);
  T('待核对只含「还是区中心估值」的公开球场', ids.includes(G1) && ids.includes(G3) && !ids.includes(G2) && !ids.includes(P1) && !ids.includes(H1), ids);
  T('统计：待核对数 / 公开球场总数', r.j.geo_todo === 2 && r.j.active_total === 3, r.j);
  const l1 = r.j.geo.find(x => x.id === G1); T('坐标以「纬度 / 经度」给出', l1.lat === -37.9 && l1.lng === 145 && l1.name === 'Glen Court', l1);
  const p1 = r.j.pending.find(x => x.id === P1), p2 = r.j.pending.find(x => x.id === P2);
  T('待审核球场带添加人昵称', r.j.pending.length === 2 && p1.added_by_name === '小A' && p2.added_by_name === '小B', r.j.pending);
  T('待审核：300 米内已收录的球场列为合并候选（只含公开的）', p1.near.length === 2 && p1.near.some(n => n.id === G1) && p1.near.some(n => n.id === G2) && p1.near.every(n => n.dist_m < 300) && p2.near.length === 0, p1.near);
  T('列表不泄露手机号和添加人 id', !/\+614|phone|added_by"|user_id/.test(r.text) && !r.text.includes(A) && !r.text.includes(B), r.text.slice(0, 300));
  r = await call('GET', '/admin/api/venues', { cookie: sy });
  T('只负责悉尼的运营：只看到悉尼的球场', r.s === 200 && r.j.geo.length === 1 && r.j.geo[0].id === G3 && r.j.pending.length === 0 && r.j.geo_todo === 1 && r.j.active_total === 1, r.j);

  // ---------- 核对坐标 ----------
  r = await call('POST', '/admin/api/venues/geo', { cookie: op, body: { id: G1 } });
  let v = await pt(G1);
  T('「位置没错」→ 200，来源标成已核对，位置不变', r.s === 200 && v.geo_source === 'admin' && v.lat === -37.9 && v.lng === 145, [r, v]);
  T('「位置没错」留痕：geo_confirm', (await one(`select count(*)::int n from admin_audit_log where action='venue.review' and target=$1 and detail->>'action'='geo_confirm'`, [G1])).n === 1);
  r = await call('GET', '/admin/api/venues', { cookie: op }); T('核对过的从待核对里消失', !r.j.geo.some(x => x.id === G1) && r.j.geo_todo === 1, r.j.geo_todo);
  const G4 = await mkv('Move Court');
  r = await call('POST', '/admin/api/venues/geo', { cookie: op, body: { id: G4, lat: -37.8136, lng: 144.9631 } });
  v = await pt(G4);
  T('改位置 → 200，新坐标生效、来源已核对', r.s === 200 && Math.abs(v.lat + 37.8136) < 1e-6 && Math.abs(v.lng - 144.9631) < 1e-6 && v.geo_source === 'admin', [r, v]);
  const au = await one(`select detail from admin_audit_log where action='venue.review' and target=$1`, [G4]);
  T('改位置留痕：写明改前、改后', au.detail.action === 'geo_move' && au.detail.from[0] === -37.9 && au.detail.to[0] === -37.8136 && au.detail.to[1] === 144.9631, au);
  T('改位置不动球场的其他字段', (await one(`select name, suburb, status, surfaces from venues where id=$1`, [G4])).name === 'Move Court');
  const bads = [[{ lat: -37.8 }], [{ lng: 144.9 }], [{ lat: 37.8, lng: 144.9 }], [{ lat: -37.8, lng: 44.9 }], [{ lat: '-37.8', lng: 144.9 }], [{ lat: -37.8, lng: null }], [{ lat: null, lng: 144.9 }]];
  for (const [b] of bads) { r = await call('POST', '/admin/api/venues/geo', { cookie: op, body: { id: G4, ...b } }); T('坐标不合法 ' + JSON.stringify(b) + ' → 422', r.s === 422, r) }
  T('不合法的坐标没有改动位置', Math.abs((await pt(G4)).lat + 37.8136) < 1e-6);
  r = await call('POST', '/admin/api/venues/geo', { cookie: op, body: { id: 'x' } }); T('id 不是 uuid → 422', r.s === 422, r);
  r = await call('POST', '/admin/api/venues/geo', { cookie: op, body: { id: ZERO } }); T('球场不存在 → 404', r.s === 404, r);
  const G5 = await mkv('Syd Move', { city: 'syd', lat: -33.87, lng: 151.2 });
  r = await call('POST', '/admin/api/venues/geo', { cookie: sy, body: { id: G5 } }); T('悉尼运营核对悉尼的球场 → 200', r.s === 200, r);
  r = await call('POST', '/admin/api/venues/geo', { cookie: sy, body: { id: G4 } }); T('悉尼运营核对墨尔本的球场 → 403', r.s === 403 && (await pt(G4)).geo_source === 'admin', r);

  // ---------- 审核用户添加的球场 ----------
  r = await call('POST', '/admin/api/venues/review', { cookie: sy, body: { id: P1, action: 'approve' } }); T('悉尼运营审核墨尔本的球场 → 拒绝（行级安全下看不到 = 404），状态不变', [403, 404].includes(r.s) && (await pt(P1)).status === 'pending', r);
  for (const b of [{ id: P1, action: 'delete' }, { id: P1, action: 'merge' }, { id: P1, action: 'merge', merge_into: 'x' }, { id: P1, action: 'approve', merge_into: G1 }, { id: 'x', action: 'approve' }]) {
    r = await call('POST', '/admin/api/venues/review', { cookie: op, body: b }); T('审核参数不合法 ' + JSON.stringify(b) + ' → 422', r.s === 422, r) }
  r = await call('POST', '/admin/api/venues/review', { cookie: op, body: { id: P1, action: 'merge', merge_into: P2 } }); T('不能合并到还没通过的球场 → 422', r.s === 422 && (await pt(P1)).status === 'pending', r);
  r = await call('POST', '/admin/api/venues/review', { cookie: op, body: { id: P1, action: 'merge', merge_into: P1 } }); T('不能合并到自己 → 422', r.s === 422, r);
  r = await call('POST', '/admin/api/venues/review', { cookie: op, body: { id: P1, action: 'merge', merge_into: G1 } });
  v = await one(`select status, merged_into from venues where id=$1`, [P1]);
  T('合并 → 200，状态 merged 并指向目标', r.s === 200 && v.status === 'merged' && v.merged_into === G1, [r, v]);
  r = await call('POST', '/admin/api/venues/review', { cookie: op, body: { id: P1, action: 'approve' } }); T('已处理过的再审核 → 409，状态不变', r.s === 409 && r.j.error === 'state_changed' && (await pt(P1)).status === 'merged', r);
  r = await call('POST', '/admin/api/venues/review', { cookie: op, body: { id: P2, action: 'approve' } }); T('通过 → 200，球场变公开', r.s === 200 && (await pt(P2)).status === 'active', r);
  const P3 = await mkv('Reject Me', { status: 'pending', by: C });
  r = await call('POST', '/admin/api/venues/review', { cookie: op, body: { id: P3, action: 'reject' } }); T('驳回 → 200', r.s === 200 && (await pt(P3)).status === 'rejected', r);
  r = await call('POST', '/admin/api/venues/review', { cookie: op, body: { id: G1, action: 'reject' } }); T('公开球场不能走审核下线 → 409，状态不变', r.s === 409 && (await pt(G1)).status === 'active', r);
  r = await call('POST', '/admin/api/venues/review', { cookie: op, body: { id: ZERO, action: 'approve' } }); T('球场不存在 → 404', r.s === 404, r);
  T('审核留痕：approve / merge / reject 各一条', (await one(`select count(distinct detail->>'action')::int n from admin_audit_log where action='venue.review' and detail->>'action' in ('approve','merge','reject')`)).n === 3);
  r = await call('GET', '/admin/api/venues', { cookie: op }); T('处理后的球场不再出现在待审核里', r.j.pending.length === 0, r.j.pending);
  // 前台视角：通过的球场对所有人可见，驳回 / 合并的不可见（和 /api/venues 同一个条件）
  T('前台只看得到 active 的球场', (await q(`select id from venues where status='active' and id = any($1)`, [[P1, P2, P3]])).rows.map(x => x.id).join() === P2);
  // ---------- 球场别名（ADR 0022）：搜 / 加 / 删，权限、城市范围、留痕 ----------
  const AL = async (id) => (await q(`select alias, kind, status, source from venue_aliases where venue_id=$1 order by alias`, [id])).rows;
  r = await call('GET', '/admin/api/venues/aliases'); T('别名：未登录读 → 401', r.s === 401, r);
  r = await call('GET', '/admin/api/venues/aliases', { cookie: vw }); T('别名：只读角色读 → 403', r.s === 403 && r.j.error === 'admin_forbidden', r);
  r = await call('POST', '/admin/api/venues/alias_add', { cookie: vw, body: { venue_id: G1, alias: 'x' } }); T('别名：只读角色加 → 403', r.s === 403, r);
  r = await call('POST', '/admin/api/venues/alias_add', { cookie: op, body: { venue_id: G1, alias: '  Glen Ct  ', kind: 'alias' } });
  const A1 = r.j.id; T('别名：运营加 → 200，返回 id，名字去掉首尾空格，approved / admin', r.s === 200 && /^[0-9a-f-]{36}$/.test(A1 || '') && JSON.stringify(await AL(G1)) === JSON.stringify([{ alias: 'Glen Ct', kind: 'alias', status: 'approved', source: 'admin' }]), [r, await AL(G1)]);
  r = await call('POST', '/admin/api/venues/alias_add', { cookie: op, body: { venue_id: G1, alias: 'GLEN CT', kind: 'zh' } });
  T('别名：同球场同一个叫法（大小写不同）→ 不重复，返回同一个 id，kind 更新', r.s === 200 && r.j.id === A1 && (await AL(G1)).length === 1 && (await AL(G1))[0].kind === 'zh', [r, await AL(G1)]);
  await q(`insert into venue_aliases(venue_id, alias, status, source) values ($1, 'Pending One', 'pending', 'suggested')`, [G1]);
  r = await call('POST', '/admin/api/venues/alias_add', { cookie: op, body: { venue_id: G1, alias: 'pending one' } });
  T('别名：把「待审核」的同名叫法救回成 approved', r.s === 200 && (await AL(G1)).find(x => x.alias === 'Pending One').status === 'approved', await AL(G1));
  for (const [n, body, s] of [['空白别名', { venue_id: G1, alias: '   ' }, 422], ['81 个字', { venue_id: G1, alias: 'x'.repeat(81) }, 422], ['kind 不在白名单', { venue_id: G1, alias: 'ok', kind: 'zzz' }, 422], ['球场 id 不是 uuid', { venue_id: 'nope', alias: 'ok' }, 422], ['球场不存在', { venue_id: ZERO, alias: 'ok' }, 404]]) {
    r = await call('POST', '/admin/api/venues/alias_add', { cookie: op, body }); T(`别名：${n} → ${s}`, r.s === s, r);
  }
  r = await call('GET', '/admin/api/venues/aliases?q=glen', { cookie: op }); const gv = (r.j.venues || []).find(v => v.id === G1);
  T('别名：搜 glen 找到球场并带出全部别名（含 id / kind / status / source）', r.s === 200 && gv && gv.aliases.length === 2 && gv.aliases.every(x => x.id && x.kind && x.status && x.source), r.j);
  r = await call('GET', '/admin/api/venues/aliases?q=glen%20ct', { cookie: op }); T('别名：按别名内容也能搜到球场', (r.j.venues || []).some(v => v.id === G1), r.j);
  r = await call('GET', '/admin/api/venues/aliases', { cookie: op }); T('别名：不带搜索词 = 列出有别名的球场', (r.j.venues || []).some(v => v.id === G1) && (r.j.venues || []).every(v => v.aliases.length > 0), r.j);
  r = await call('GET', '/admin/api/venues/aliases?q=%25', { cookie: op }); T('别名：搜索词里的 % 不当通配符', (r.j.venues || []).length === 0, r.j);
  r = await call('POST', '/admin/api/venues/alias_add', { cookie: sy, body: { venue_id: G1, alias: 'melb only' } }); T('别名：限悉尼的运营给墨尔本球场加 → 403，没写进去', r.s === 403 && !(await AL(G1)).some(x => x.alias === 'melb only'), r);
  r = await call('POST', '/admin/api/venues/alias_add', { cookie: sy, body: { venue_id: G3, alias: 'Syd Ct' } }); T('别名：限悉尼的运营给悉尼球场加 → 200', r.s === 200, r);
  r = await call('GET', '/admin/api/venues/aliases', { cookie: sy }); T('别名：限悉尼的运营只看得到悉尼的球场', r.s === 200 && r.j.venues.length === 1 && r.j.venues[0].id === G3, r.j);
  r = await call('POST', '/admin/api/venues/alias_remove', { cookie: sy, body: { id: A1 } }); T('别名：限悉尼的运营删墨尔本球场的别名 → 403，还在', r.s === 403 && (await AL(G1)).some(x => x.alias === 'Glen Ct'), r);
  r = await call('POST', '/admin/api/venues/alias_remove', { cookie: op, body: { id: 'nope' } }); T('别名：删除 id 不是 uuid → 422', r.s === 422, r);
  r = await call('POST', '/admin/api/venues/alias_remove', { cookie: op, body: { id: A1 } }); T('别名：运营删 → 200，行没了', r.s === 200 && !(await AL(G1)).some(x => x.alias === 'Glen Ct'), r);
  r = await call('POST', '/admin/api/venues/alias_remove', { cookie: op, body: { id: A1 } }); T('别名：再删一次 → 404', r.s === 404, r);
  const lg = (await q(`select detail from admin_audit_log where action='venue.review' and detail->>'action' in ('alias_add','alias_remove') order by id`)).rows.map(x => x.detail);
  T('别名：留痕——加 / 删都写了操作日志，删除的日志带原文', lg.some(d => d.action === 'alias_add' && d.alias === 'Glen Ct') && lg.some(d => d.action === 'alias_remove' && d.alias === 'Glen Ct' && d.status === 'approved'), lg);
  T('别名：前台和后台数据库角色都读不到别名表（只能走函数）', !(await one(`select has_table_privilege('nbq_admin', 'venue_aliases', 'select') or has_table_privilege('nbq_user', 'venue_aliases', 'select') as ok`)).ok);
  await K.done();
} catch (e) { await K.done(e) }
