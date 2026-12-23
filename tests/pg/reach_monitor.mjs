// 触达全链路监控（方案 docs/design/触达全链路监控_方案.md）：归因 / 看板 / 自检 / 回执。真 PostgreSQL + 线上同一个角色。
import { adminKit } from './admin_kit.mjs';
import fs from 'fs'; import path from 'path';
const K = await adminKit('reach_monitor'), { T, call, as, one, q } = K;
const RANGE = () => `&from=${new Date(Date.now() - 20 * 864e5).toISOString()}&to=${new Date(Date.now() + 864e5).toISOString()}`;
try {
  const stats = async (fns, ck = as.operator) => { const r = await call('GET', `/admin/api/stats?fns=${fns}${RANGE()}`, { cookie: ck }); return r.j?.data || r };
  const touches = async () => (await stats('reach_touch_report')).reach_touch_report;
  const row = async (t, env = '全部') => (await touches()).find(x => x.touch === t && x.env === env);
  let un = 0; const mk = async n => (await one(`insert into users(phone_e164, nickname, utr, pact_accepted_at) values ($2, $1, 5, now()) returning id`, [n, '+6140' + String(100000 + ++un)])).id;
  const ev = (who, event, props, ago = '2 hours', env = 'pwa_ios') => q(`insert into events(occurred_at, anon_id, user_id, session_id, build, event, env, props) values (now() - $5::interval, $1, $2, 's', 'pwa', $3, $6, $4)`,
    [who.anon || 'an_' + (who.id || who), who.id === undefined ? who : who.id, event, JSON.stringify(props), ago, env]);
  const U = async n => ({ id: await mk(n), anon: 'an_' + n });
  const touch = (u, t, s, i, extra = {}, ago, env) => ev(u, 'touch', { t, s, i, ...extra }, ago, env);
  const state = (u, k, v, ago) => ev(u, 'touch_state', { k, v }, ago);
  const push = async (u, ep, ago) => { const r = await one(`insert into user_devices(user_id, platform, push_endpoint, push_p256dh, push_auth) values ($1, 'mobile', $2, 'k', 'a') returning id`, [u.id, ep]);
    if (ago) await q(`update reach_state_log set at = now() - $2::interval where device_id = $1 and is_on`, [r.id, ago]); return r.id };

  T('没数据：每个页面触达一行合计、全 0', (await touches()).filter(x => x.env === '全部').length === 16 && (await touches()).every(x => x.shown === 0 && x.achieved === 0 && x.blocked === 0));

  // ---- 归因 ----
  const [a, b, c, d, e, f, g] = [await U('a'), await U('b'), await U('c'), await U('d'), await U('e'), await U('f'), await U('g')];
  // a：定位弹层出现 → 点主按钮 → 权限变 granted = 达成
  await touch(a, 'geo_sheet', 'shown', 'i1', {}, '3 hours'); await touch(a, 'geo_sheet', 'primary', 'i1', { a: 'locAllow' }, '3 hours'); await state(a, 'geo_perm', 'granted', '2 hours');
  // b：出现时早就授权了 = 已达成（不算达成、标红）
  await state(b, 'geo_perm', 'granted', '10 hours'); await touch(b, 'geo_sheet', 'shown', 'i1', {}, '3 hours'); await state(b, 'geo_perm', 'granted', '1 hours');   // 之后又报一次开着：仍不算这次达成
  // h：以前开过、后来关了，这次出现之后没再开 → 出现前的旧信号不能算达成
  const h0 = await U('h0'); await state(h0, 'geo_perm', 'granted', '10 hours'); await state(h0, 'geo_perm', 'denied', '8 hours'); await touch(h0, 'geo_sheet', 'shown', 'i1', {}, '3 hours');
  // c：开通知弹层 → 订阅（触发器记）→ 之后退订 = 达成后又掉了
  await touch(c, 'push_sheet', 'shown', 'i1', {}, '5 hours'); const cd = await push(c, 'https://push/c', '4 hours');
  await q(`update user_devices set push_endpoint = null, push_p256dh = null, push_auth = null where id = $1`, [cd]);
  // d：两个触达先后出现，订阅发生在后一个之后 → 只记给后一个（末次归因）
  await touch(d, 'push_sheet', 'shown', 'i1', {}, '6 hours'); await touch(d, 'push_sheet', 'dismiss', 'i1', {}, '6 hours');
  await touch(d, 'push_nudge', 'shown', 'i2', {}, '3 hours'); await touch(d, 'push_nudge', 'primary', 'i2', { a: 'enablePush' }, '3 hours'); await push(d, 'https://push/d', '2 hours');
  // e：放到桌面出现 9 天后才从图标打开 → 超出 7 天窗口不算
  await touch(e, 'a2hs_sheet', 'shown', 'i1', {}, '10 days'); await q(`insert into sessions(session_id, anon_id, user_id, build, env, started_at, standalone) values ('es', 'an_e', $1, 'pwa', 'pwa_ios', now() - interval '1 day', true)`, [e.id]);
  // f：放到桌面 → 2 天后从图标打开 = 达成
  await touch(f, 'a2hs_sheet', 'shown', 'i1', {}, '3 days', 'safari_ios'); await q(`insert into sessions(session_id, anon_id, user_id, build, env, started_at, standalone) values ('fs', 'an_f2', $1, 'pwa', 'pwa_ios', now() - interval '1 day', true)`, [f.id]);
  // g：没出（间隔不到 24 小时）
  await touch(g, 'push_sheet', 'blocked', undefined, { r: 'gap' }, '2 hours');
  let gs = await row('geo_sheet'), ps = await row('push_sheet'), pn = await row('push_nudge'), ah = await row('a2hs_sheet');
  T('定位弹层：出现 3 人、点主按钮 1、本来就授权 1、达成 1、达成率按没授权过的算 50%', gs.shown === 3 && gs.primary_tap === 1 && gs.already === 1 && gs.achieved === 1 && Number(gs.rate) === 0.5, gs);
  T('开通知弹层：出现 2（c、d）、暂不 1、达成 1（c）、流失 1、没出 1（g）', ps.shown === 2 && ps.dismissed === 1 && ps.achieved === 1 && ps.lost === 1 && ps.blocked === 1, ps);
  T('末次归因：d 的订阅记给后出现的提醒卡', pn.shown === 1 && pn.achieved === 1, pn);
  T('放到桌面：出现 2、达成 1（超窗口的 e 不算）', ah.shown === 2 && ah.achieved === 1, ah);
  T('按环境分行：safari_ios 一行、pwa_ios 一行', (await row('a2hs_sheet', 'safari_ios'))?.achieved === 1 && (await row('a2hs_sheet', 'pwa_ios'))?.achieved === 0);
  const bl = (await stats('reach_blocked')).reach_blocked;
  T('没出的原因：开通知弹层 gap 1', bl.length === 1 && bl[0].label === '开通知弹层' && bl[0].reason === 'gap' && bl[0].people === 1, bl);
  await touch(g, 'push_sheet', 'shown', 'i9', {}, '1 hour');
  T('后来出现过的人不再算「该出没出」', (await row('push_sheet')).blocked === 0);

  // ---- 匿名 → 登录归并 · 暂不但没理 ----
  const h = await U('h'); await q(`insert into identity_links(anon_id, user_id) values ('an_x', $1)`, [h.id]);
  await ev({ id: null, anon: 'an_x' }, 'touch', { t: 'geo_row', s: 'shown', i: 'x1' }, '3 hours'); await ev(h, 'touch_state', { k: 'geo_perm', v: 'granted' }, '2 hours');
  T('登录前出现、登录后授权 → 归到同一人并记达成', (await row('geo_row')).achieved === 1);
  await touch(h, 'intro_bar', 'shown', 'n1');
  const ib = await row('intro_bar'); T('没有目标的触达项：只记出现 / 没理，达成率为空', ib.shown === 1 && ib.ignored === 1 && ib.rate === null, ib);

  // ---- 内部账号不算 ----
  const n = await U('n'); await q(`insert into internal_users(user_id) values ($1)`, [n.id]).catch(async () => { await q(`update users set is_internal = true where id = $1`, [n.id]) });
  await touch(n, 'me_strip', 'shown', 'm1'); T('内部账号不算', (await row('me_strip')).shown === 0);
  // ---- 关了使用数据：事件进不来 ----
  const o = await U('o'); await q(`update users set analytics_opt_out = true where id = $1`, [o.id]); await touch(o, 'me_strip', 'shown', 'o1'); T('关了使用数据的人不记', (await row('me_strip')).shown === 0);

  // ---- 服务器提醒 ----
  await q(`insert into suburbs(name,postcode,centroid) values ('Brighton','3186','POINT(145 -37.9)') on conflict do nothing`);
  const V = (await one(`insert into venues(name,short_name,suburb,postcode,location,surfaces,status) values ('监控场','监控场','Brighton','3186','POINT(145 -37.9)','{hard}','active') returning id`)).id;
  let sc = 0; const game = async (host, start, o = {}) => (await one(`insert into games(share_code,host_id,venue_id,starts_at,duration_min,game_type,capacity,utr_min,utr_max,created_at) values ($1,$2,$3,${start},90,'doubles',4,3,7,now() - interval '3 days') returning id`, ['rm' + (++sc), host, V])).id;
  const part = (g2, u, status = 'pending') => q(`insert into game_participants(game_id,user_id,role,status,via,created_at,decided_at,approved_at) values ($1,$2,'player',$3::part_status,'request',now(),case when $3 <> 'pending' then now() end,case when $3 = 'approved' then now() end)`, [g2, u, status]);
  const notif = async (user, kind, g2, actor, o = {}) => (await one(`insert into notifications(user_id,kind,game_id,actor_id,thread_id,invite_id,created_at,pushed_at,read_at) values ($1,$2,$3,$4,$5,$6,coalesce($7::timestamptz, now() - interval '1 hour'),$8,$9) returning id`,
    [user, kind, g2, actor, o.thread ?? null, o.invite ?? null, o.created ?? null, o.pushed === undefined ? new Date() : o.pushed, o.read ?? null])).id;
  const dlv = (nid, channel, reason, dev = null) => q(`insert into notification_deliveries(notification_id,channel,reason,device_id) values ($1,$2,$3,$4)`, [nid, channel, reason, dev]);
  const host = await mk('房主'), p1 = await mk('甲'), p2 = await mk('乙');
  const G = await game(host, `now() + interval '2 days'`);
  await part(G, p1, 'pending'); await part(G, p2, 'approved');
  const hd = await push({ id: host }, 'https://push/host');
  const r1 = await notif(host, 'request', G, p1); await dlv(r1, 'push_mobile', 'mobile_first', hd);
  const r2 = await notif(host, 'request', G, p2); await dlv(r2, 'none', 'no_push');
  const ap = await notif(p2, 'approved', G, host, { read: new Date() }); await dlv(ap, 'in_app', 'active_device');
  const stuck = await notif(p1, 'badge', null, null, { pushed: null, created: new Date(Date.now() - 3600e3).toISOString() });
  let rep = (await stats('reach_notif_report')).reach_notif_report;
  const R = k => rep.find(x => x.kind === k);
  T('提醒看板：有人申请 2 条、推送 1、没送出 1（no_push）、办了 1（乙已被接受）', R('request').created === 2 && R('request').pushed === 1 && R('request').not_sent === 1 && R('request').not_sent_why === 'no_push' && R('request').acted === 1, R('request'));
  T('提醒看板：通过提醒 页面内 1、已读 1、seen 类算达成', R('approved').in_app === 1 && R('approved').seen === 1 && R('approved').acted === 1, R('approved'));
  T('提醒看板：积压 1、没有的种类全 0 且也列出', R('badge').stuck === 1 && R('chat').created === 0 && rep.length === (await one(`select count(*)::int c from reach_touch_defs where kind = 'notif'`)).c);
  // ---- 回执 ----
  const ack = async (nid, ep, ev2) => (await one(`select api_push_ack($1, $2, $3) as r`, [nid, ep, ev2])).r;
  T('回执：别的地址不认', (await ack(r1, 'https://push/other', 'shown')) === false && (await ack(999999, 'https://push/host', 'shown')) === false && (await ack(r1, 'https://push/host', 'nope')) === false);
  T('回执：收到 + 点开记到这台设备', (await ack(r1, 'https://push/host', 'shown')) === true && (await ack(r1, 'https://push/host', 'click')) === true);
  rep = (await stats('reach_notif_report')).reach_notif_report;
  T('看板：设备收到 1、点开 1', rep.find(x => x.kind === 'request').acked === 1 && rep.find(x => x.kind === 'request').clicked === 1);
  // 各种类的业务动作
  const i1 = (await one(`insert into invites(from_user,to_user,starts_at,ends_at,venue_id,game_type,expires_at) values ($1,$2,date_trunc('hour', now()) + interval '1 day', date_trunc('hour', now()) + interval '1 day 1 hour', $3, 'singles', now() + interval '1 day') returning id`, [host, p1, V])).id;
  await notif(p1, 'invite', null, host, { invite: i1 });
  T('邀约没回应 = 没达成', (await stats('reach_notif_report')).reach_notif_report.find(x => x.kind === 'invite').acted === 0);
  await q(`update invites set status = 'declined', responded_at = now() where id = $1`, [i1]);
  T('邀约回应了 = 达成', (await stats('reach_notif_report')).reach_notif_report.find(x => x.kind === 'invite').acted === 1);

  // ---- 该发没发 ----
  let miss = (await stats('reach_missing')).reach_missing; const M = k => miss.find(x => x.rule.startsWith(k));
  T('该发没发：申请 2 应有 0 缺、通过 1 应有 0 缺', M('有人申请').expected === 2 && M('有人申请').missing === 0 && M('通过申请').expected === 1 && M('通过申请').missing === 0, miss);
  const G2 = await game(host, `now() + interval '2 days'`); await part(G2, p1, 'pending');
  miss = (await stats('reach_missing')).reach_missing; T('漏生成一条申请提醒 → 缺 1', M('有人申请').missing === 1, miss);
  const G3 = await game(host, `now() - interval '2 hours'`); await part(G3, p2, 'approved'); await q(`update game_participants set approved_at = now() - interval '2 days', decided_at = now() - interval '2 days' where game_id = $1`, [G3]);
  miss = (await stats('reach_missing')).reach_missing; T('开打过的局没有开打前提醒 → 房主和球友各缺 1', M('开打前').expected === 2 && M('开打前').missing === 2, miss);
  await q(`update games set status = 'cancelled' where id = $1`, [G]);
  miss = (await stats('reach_missing')).reach_missing; T('取消的局：已确认的人没收到取消提醒 → 缺 1', M('球局取消').expected === 1 && M('球局取消').missing === 1, miss);

  // ---- 自检 ----
  let hl = (await stats('reach_health')).reach_health; const H = k => hl.find(x => x.code === k);
  T('自检：该发没发 crit、积压 crit', H('missing').level === 'crit' && H('stuck').level === 'crit', hl);
  T('自检：已达成还在提醒 warn', H('already').level === 'warn', H('already'));
  T('自检：这时还没有未登记编号', H('unknown_touch').level === 'ok');
  await touch(a, 'brand_new', 'shown', 'z1', {}, '1 hour'); hl = (await stats('reach_health')).reach_health; T('自检：未登记编号 → crit', H('unknown_touch').level === 'crit');
  T('自检红项进系统监控', (await q(`select value::int v, level from monitor_checks() where code = 'reach_red'`)).rows[0].level === 'crit');
  await q(`delete from events`); await q(`delete from sessions`);
  for (let i = 0; i < 10; i++) await q(`insert into sessions(session_id, anon_id, build, env, started_at) values ($1, $1, 'pwa', 'pwa_ios', now())`, ['q' + i]);
  hl = (await stats('reach_health')).reach_health; T('自检：有打开、零触达记录 → 断流 crit', H('silent').level === 'crit', H('silent'));

  // ---- 权限与隐私 ----
  r: { const bad = (await one(`select bool_or(has_function_privilege(x, f, 'execute')) b from unnest(array['nbq_user']) x, unnest(array['reach_touch_report(timestamptz,timestamptz)','reach_notif_report(timestamptz,timestamptz)','reach_health(timestamptz)','reach_missing(timestamptz,timestamptz)','reach_blocked(timestamptz,timestamptz)','api_push_ack(bigint,text,text)']) f`)).b;
    T('前台角色调不了看板和回执函数', bad === false);
    T('任何应用角色都读不到归因明细函数', (await one(`select bool_or(has_function_privilege(x, f, 'execute')) b from unnest(array['nbq_user','nbq_service','nbq_admin','nbq_viewer']) x, unnest(array['nbq_reach_instances(timestamptz,timestamptz)','nbq_reach_signals(timestamptz,timestamptz)']) f`)).b === false); }
  const vr = await stats('reach_touch_report,reach_notif_report,reach_health', as.viewer);
  T('只读角色能看、返回里没有任何 uuid', Array.isArray(vr.reach_touch_report) && !/[0-9a-f]{8}-[0-9a-f]{4}-/.test(JSON.stringify(vr)));
  T('订阅开关记录：退订和订阅都在', (await one(`select count(*)::int c from reach_state_log where user_id = $1`, [c.id])).c === 2);
  await q(`update users set status = 'deleted', status_since = now() - interval '31 days' where id = $1`, [c.id]); await q(`select job_anonymize_deleted(now())`);
  T('注销匿名化删掉订阅记录', (await one(`select count(*)::int c from reach_state_log where user_id = $1`, [c.id])).c === 0);
  // 发送程序清掉的订阅记「失效」
  await q(`set role nbq_service; update user_devices set push_endpoint = null where push_endpoint = 'https://push/d'; reset role`);
  T('发送程序清掉 = 原因记 gone', (await one(`select reason from reach_state_log where user_id = $1 and not is_on`, [d.id])).reason === 'gone');
  // 迁移可重复执行
  const mig = fs.readFileSync(path.join(K.dir, 'server/migrations/20270131_reach_monitor.sql'), 'utf8');
  let err = null; try { await q(mig); await q(mig) } catch (x) { err = x.message } T('迁移可重复执行两次', !err, err);
  await K.done();
} catch (e) { await K.done(e) }
