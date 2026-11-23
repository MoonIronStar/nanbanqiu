// 每日球局海报 PR 7：小红书扫码 → 注册 → 申请 → 成局（xhs_funnel，经 GET /admin/api/stats）。真 PostgreSQL + 线上同一个角色。
// 覆盖：只认 source 以 xhs_ 开头 · 按期数分行 · 谁扫的（事件自带账号 / 设备 7 天内登录的账号）· 注册 / 申请 / 成局的 7 天窗口（扫码之前的不算）·
//       时间窗口 · 只读角色能看、没有任何 uuid · 没有扫码时返回空数组。
import { adminKit } from './admin_kit.mjs';
const K = await adminKit('xhs_funnel'), { T, call, as, user, one, q } = K;
try {
  const U1 = await user('扫码新人'), U2 = await user('扫码老用户'), U3 = await user('老用户先申请'), A = await user('发起人');
  await q(`update users set created_at = now() - interval '60 days' where id = any($1)`, [[U2.id, U3.id, A.id]]);
  await q(`insert into suburbs(name,postcode,centroid) values ('Brighton','3186','POINT(145 -37.9)')`);
  const V = (await one(`insert into venues(name,short_name,suburb,postcode,location,surfaces,status,city) values ('Xhs Court','Xhs','Brighton','3186','POINT(145 -37.9)','{hard}','active','melb') returning id`)).id;
  const G = (await one(`insert into games(share_code,host_id,venue_id,starts_at,duration_min,game_type,capacity,utr_min,utr_max,status,visibility) values ('X0001',$1,$2,now()+interval '2 days',90,'doubles',4,3,6,'open','public') returning id`, [A.id, V])).id;
  const ev = (at, anon, sid, source, user = null, event = 'session_start') => q(`insert into events(occurred_at,user_id,anon_id,session_id,build,event,props) values (now() - ($1 || ' hours')::interval,$2::uuid,$3,$4,'pwa',$5,$6)`, [String(at), user, anon, sid, event, source === undefined ? {} : { source }]);
  const part = (u, status, hoursAgo) => q(`insert into game_participants(game_id,user_id,role,status,decided_at,created_at) values ($1,$2,'player',$3::part_status,case when $3::text='approved' then now() end, now() - ($4 || ' hours')::interval)`, [G, u, status, String(hoursAgo)]);
  // 11-25 期：a1 匿名扫码后登录成 U1（新注册 + 提交申请，待确认）；a2 扫码时就是 U2（老用户，被接受）；a3 扫码时是 U3（但申请在扫码之前，不算）
  await ev(48, 'a1', 's1', 'xhs_1125'); await q(`insert into identity_links(anon_id,user_id,linked_at) values ('a1',$1, now() - interval '47 hours')`, [U1.id]);
  await q(`update users set created_at = now() - interval '47 hours' where id = $1`, [U1.id]);
  await ev(47, 'a2', 's2', 'xhs_1125', U2.id); await ev(46, 'a2', 's2b', 'xhs_1125', U2.id);   // 同一人两次会话：次数 +1，人数不加
  await ev(40, 'a3', 's3', 'xhs_1125', U3.id);
  await part(U1.id, 'pending', 46); await part(U2.id, 'approved', 45); await part(U3.id, 'approved', 100);
  // 11-26 期：只有一个没登录的人
  await ev(20, 'a4', 's4', 'xhs_1126');
  // 不该算的：别的 source、没有 source、扫码事件之外的事件带 source、窗口之外、以 xhs 开头但没下划线
  await ev(30, 'a5', 's5', 'other_1125'); await ev(30, 'a6', 's6', undefined); await ev(30, 'a7', 's7', 'xhs_1125', null, 'page_view'); await ev(24 * 40, 'a8', 's8', 'xhs_1120'); await ev(30, 'a9', 's9', 'xhsabc');

  const RANGE = `&from=${new Date(Date.now() - 30 * 864e5).toISOString()}&to=${new Date(Date.now() + 864e5).toISOString()}`;
  const get = (ck = as.operator, extra = RANGE) => call('GET', '/admin/api/stats?fns=xhs_funnel' + extra, { cookie: ck });
  let r = await get(); T('运营：200', r.s === 200, r);
  const rows = r.j?.data?.xhs_funnel; T('返回两期，按期数倒序（xhs_1126 在前）', Array.isArray(rows) && rows.map(x => x.campaign).join() === 'xhs_1126,xhs_1125', rows);
  const a = rows?.find(x => x.campaign === 'xhs_1125'), b = rows?.find(x => x.campaign === 'xhs_1126');
  T('11-25：4 次会话（含 U2 的两次）、3 个人', a?.sessions === 4 && a?.people === 3, a);
  T('11-25：注册 1（U1 扫码后新注册；老用户不算）', a?.signups === 1, a);
  T('11-25：申请 2（U1、U2；U3 的申请在扫码之前，不算）', a?.applicants === 2, a);
  T('11-25：成局 1（只有 U2 被接受；U1 还在待确认）', a?.joined === 1, a);
  T('11-26：1 次会话、1 个人，其余全 0', b?.sessions === 1 && b?.people === 1 && b?.signups === 0 && b?.applicants === 0 && b?.joined === 0, b);
  T('数字是数字、没有任何 uuid', rows.every(x => Object.values(x).filter((v, i) => i > 0).every(v => typeof v === 'number')) && !/[0-9a-f]{8}-[0-9a-f]{4}-/.test(JSON.stringify(rows)), rows);
  r = await get(as.viewer); T('只读角色也能看（只有汇总数字）', r.s === 200 && Array.isArray(r.j?.data?.xhs_funnel), r);
  r = await get(as.operator, `&from=${new Date(Date.now() - 12 * 3600e3).toISOString()}&to=${new Date(Date.now() + 864e5).toISOString()}`); T('时间窗口：只看最近 12 小时 → 没有扫码，空数组', r.s === 200 && Array.isArray(r.j.data.xhs_funnel) && r.j.data.xhs_funnel.length === 0, r.j?.data);
  r = await get(as.operator, `&from=${new Date(Date.now() - 43 * 3600e3).toISOString()}&to=${new Date(Date.now() + 864e5).toISOString()}`); T('时间窗口：最近 43 小时 → 11-25 只剩 a3 一人，11-26 一人', r.j.data.xhs_funnel.find(x => x.campaign === 'xhs_1125')?.people === 1 && r.j.data.xhs_funnel.length === 2, r.j?.data);
  T('函数不给 nbq_user / public 执行', (await one(`select bool_or(has_function_privilege(x, 'xhs_funnel(timestamptz,timestamptz)', 'execute')) b from unnest(array['nbq_user','nbq_service']) x`)).b === false);
  await K.done();
} catch (e) { await K.done(e) }
