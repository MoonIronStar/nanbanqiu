// 后台「地图」统计（20270109_map_stats）：map_stat_* 经 GET /admin/api/stats。真 PostgreSQL + 线上同一个角色。
// 覆盖：分层（wall / court 互不串）· 人去重（登录用 id、匿名用设备）· 漏斗每一步只算上一步里也有的人 · 内部账号的事件和点都不计 ·
//       成功 / 失败分开记 · 热门点只含已验证的点 · 审核：窗口内提交的结果、处理用时、仍在等的 · 按墨尔本日期的每天走势 ·
//       时间窗口 · 没数据时一行全 0 / 空表 · 只读角色能看且没有 uuid · 函数不给 nbq_user。
import { adminKit } from './admin_kit.mjs';
const K = await adminKit('map_stats'), { T, call, as, user, one, q } = K;
try {
  const A = await user('地图甲'), B = await user('地图乙'), I = await user('内部号');
  await q(`insert into internal_users(user_id) values ($1)`, [I.id]);
  await q(`insert into sb_topics(id, title, kind, intro, ask, starters, photo_tags, suggest, active, sort, city) values ('courts','公共球场','evergreen','x','y','{a}','{}',false,false,6,'melb') on conflict do nothing`);
  await q(`insert into map_layers(key, city, title, topic_id, kinds, attrs, photo_max, dup_m) values ('court','melb','公共球场','courts','[{"k":"court","t":"公共球场"}]','[]',1,100) on conflict do nothing`);
  const place = async (layer, name, by, status, hrsAgo, reviewedHrs) => (await one(`insert into map_places(layer,kind,name,location,suburb,city,status,submitted_by,created_at,reviewed_at,reject_reason)
      values ($1,$2,$3,'POINT(144.98 -37.8)','Fitzroy','melb',$4,$5, now() - ($6 || ' hours')::interval, case when $7::text is null then null else now() - ($7 || ' hours')::interval end, case when $4='rejected' then 'dup' end) returning id, no`,
      [layer, layer === 'wall' ? 'wall' : 'court', name, status, by, String(hrsAgo), reviewedHrs == null ? null : String(reviewedHrs)]));
  const p1 = await place('wall', '甲的墙', A.id, 'verified', 30, 20), p2 = await place('wall', '乙的墙', B.id, 'pending', 10, null), p3 = await place('wall', '被驳回的', A.id, 'rejected', 26, 24),
        p4 = await place('wall', '内部标的', I.id, 'verified', 5, 4), p5 = await place('court', '甲的球场', A.id, 'verified', 8, 6);
  const ev = (hrs, who, event, props, uid) => q(`insert into events(occurred_at,user_id,anon_id,session_id,build,event,props,device) values (now() - ($1 || ' hours')::interval,$2,$3,'s-'||$3,'pwa',$4,$5,'mobile')`, [String(hrs), uid || null, who, event, props]);
  // 墙：甲（登录）打开 → 点开 1 号 → 提交成功；匿名 x 只打开（分享进来）；匿名 y 打开 → 点开 1 号；乙 打开两次 + 失败提交；内部号的全部不计
  await ev(5, 'a', 'map_open', { layer: 'wall', via: 'entry' }, A.id); await ev(5, 'a', 'map_pin_open', { layer: 'wall', place_no: p1.no, via: 'card' }, A.id);
  await ev(5, 'a', 'map_place_start', { layer: 'wall' }, A.id); await ev(5, 'a', 'map_place_submit', { layer: 'wall', ok: true, photo: false }, A.id);
  await ev(4, 'x', 'map_open', { layer: 'wall', via: 'share' }); await ev(3, 'y', 'map_open', { layer: 'wall', via: 'other' }); await ev(3, 'y', 'map_pin_open', { layer: 'wall', place_no: p1.no, via: 'card' });
  await ev(2, 'b', 'map_open', { layer: 'wall', via: 'notif' }, B.id); await ev(2, 'b', 'map_open', { layer: 'wall', via: 'entry' }, B.id); await ev(2, 'b', 'map_place_submit', { layer: 'wall', ok: false, reason: 'busy' }, B.id);
  await ev(2, 'b', 'map_feel_submit', { layer: 'wall', ok: true }, B.id); await ev(2, 'b', 'map_share', { layer: 'wall', kind: 'place' }, B.id);
  await ev(1, 'i', 'map_open', { layer: 'wall', via: 'entry' }, I.id); await ev(1, 'i', 'map_pin_open', { layer: 'wall', place_no: p4.no }, I.id);
  // 球场层：一次打开；不该串进墙
  await ev(3, 'c', 'map_open', { layer: 'court', via: 'entry' }); await ev(3, 'c', 'map_pin_open', { layer: 'court', place_no: p5.no, via: 'card' });
  // 窗口之外、别的事件、place_no 不是数字
  await ev(24 * 40, 'z', 'map_open', { layer: 'wall', via: 'entry' }); await ev(2, 'z', 'page_view', { layer: 'wall', screen: 'map_wall' }); await ev(2, 'z', 'map_pin_open', { layer: 'wall', place_no: 'abc' });
  // 感受（场边帖）挂在点上
  const post = async (uid, hrs) => { const s = await one(`insert into sb_posts(user_id, city, body, photo_count, status, created_at, publish_at) values ($1,'melb','感受',0,'visible', now() - ($2 || ' hours')::interval, now() - ($2 || ' hours')::interval) returning id`, [uid, String(hrs)]); return s.id };
  await q(`insert into map_place_posts(post_id, place_id) values ($1,$2)`, [await post(B.id, 2), p1.id]); await q(`insert into map_place_posts(post_id, place_id) values ($1,$2)`, [await post(I.id, 2), p1.id]);
  const RANGE = h => `&from=${new Date(Date.now() - h * 3600e3).toISOString()}&to=${new Date(Date.now() + 864e5).toISOString()}`;
  const get = (fns, ck = as.operator, extra = RANGE(24 * 30)) => call('GET', '/admin/api/stats?fns=' + fns.join(',') + extra, { cookie: ck });
  let r = await get(['map_wall_kpis', 'map_wall_funnel', 'map_wall_hot_places', 'map_wall_review', 'map_wall_days', 'map_court_kpis', 'map_court_funnel']); T('运营：200', r.s === 200, r);
  const d = r.j?.data || {}, k = d.map_wall_kpis?.[0] || {};
  T('墙：打开 5 次（甲 1、匿名 x 1、匿名 y 1、乙 2）——内部号和窗口外不算', k.opens === 5, k);
  T('墙：打开的人 4 个（甲 / x / y / 乙），乙开两次只算 1 个', k.open_people === 4, k);
  T('墙：分享进来 1 次；点开点 3 次 3 人（甲、y、z；place_no 不是数字的 z 也记一次点开但不进热门）', k.share_opens === 1 && k.pin_opens === 3 && k.pin_people === 3, k);
  T('墙：开始标点 1 人；标点成功 1、失败 1；感受成功 1、失败 0；分享 1', k.place_start_people === 1 && k.place_submits === 1 && k.place_fails === 1 && k.feel_submits === 1 && k.feel_fails === 0 && k.shares === 1, k);
  T('墙：窗口内新增的点 = 甲的、乙的、被驳回的 3 个（内部号标的不计）；新增感受 1 条（内部号写的不计）', k.new_places === 3 && k.new_feels === 1, k);
  const f = d.map_wall_funnel || [];
  T('漏斗：打开 4 人 → 点开 2 人（甲、y；z 没打开过不进来）→ 标点成功 1 人（甲）→ 通过审核 1 人', f.map(x => x.people).join() === '4,2,1,1' && f.map(x => x.step).join() === '1,2,3,4', f);
  const h = d.map_wall_hot_places || [];
  T('热门点：只有已验证的 1 号（2 次、2 人），内部号标的点不显示点开者；名字是公开的点名', h.length === 1 && h[0].place_no === +p1.no && h[0].views === 2 && h[0].people === 2 && h[0].name === '甲的墙' && h[0].feels === 1, h);
  const v = d.map_wall_review?.[0] || {};
  T('审核：窗口内提交 3 个（甲通过、被驳回、乙在等）；通过 1、驳回 1；中位 = (10 + 2) / 2 = 6 小时；还在等 1 个，最久约 10 小时', v.submitted === 3 && v.verified === 1 && v.rejected === 1 && v.merged === 0 && v.median_hours === 6 && v.pending_now === 1 && Math.abs(v.oldest_pending_hours - 10) < 0.3, v);
  const days = d.map_wall_days || [];
  T('每天：按墨尔本日期汇总，合计打开 5、点开 3、成功提交 2；日期是日期', days.reduce((a, x) => a + x.opens, 0) === 5 && days.reduce((a, x) => a + x.pin_opens, 0) === 3 && days.reduce((a, x) => a + x.submits, 0) === 2 && days.every(x => typeof x.day === 'string' && /^\d{4}-\d{2}-\d{2}/.test(x.day)), days);
  const c = d.map_court_kpis?.[0] || {};
  T('球场层：只有自己的 1 次打开、1 次点开、1 个新点；墙的数字没串进来', c.opens === 1 && c.pin_opens === 1 && c.new_places === 1 && c.shares === 0 && d.map_court_funnel.map(x => x.people).join() === '1,1,0,0', [c, d.map_court_funnel]);
  r = await get(['map_wall_kpis', 'map_wall_hot_places'], as.operator, RANGE(2.5)); const k2 = r.j.data.map_wall_kpis[0];
  T('时间窗口：最近 2.5 小时 → 打开只剩乙 2 次 + 内部号（不计）= 2', k2.opens === 2 && k2.open_people === 1 && r.j.data.map_wall_hot_places.length === 0, k2);
  r = await get(['map_wall_kpis', 'map_wall_funnel', 'map_wall_hot_places', 'map_wall_review', 'map_wall_days'], as.operator, RANGE(0.01));
  T('没数据：一行全 0 / 漏斗四步全 0 / 空表', r.j.data.map_wall_kpis.length === 1 && Object.values(r.j.data.map_wall_kpis[0]).every(x => x === 0) && r.j.data.map_wall_funnel.every(x => x.people === 0) && r.j.data.map_wall_hot_places.length === 0 && r.j.data.map_wall_days.length === 0, r.j.data);
  T('数字是数字、没有任何 uuid', !/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-/.test(JSON.stringify(d)), d);
  r = await get(['map_wall_kpis', 'map_court_funnel', 'map_wall_hot_places'], as.viewer); T('只读角色也能看', r.s === 200 && r.j.data.map_wall_kpis[0].opens === 5 && Array.isArray(r.j.data.map_wall_hot_places), r);
  T('函数不给 nbq_user / nbq_service 执行', (await one(`select bool_or(has_function_privilege(x, f, 'execute')) b from unnest(array['nbq_user','nbq_service']) x, unnest(array['map_stat_kpis(text,timestamptz,timestamptz)','map_stat_funnel(text,timestamptz,timestamptz)','map_stat_hot_places(text,timestamptz,timestamptz)','map_stat_review(text,timestamptz,timestamptz)','map_stat_days(text,timestamptz,timestamptz)']) f`)).b === false);
  await K.done();
} catch (e) { await K.done(e) }
