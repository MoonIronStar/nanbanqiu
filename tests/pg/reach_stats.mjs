// 提醒 v2 看板：reach_segments / reach_funnel，经 GET /admin/api/stats。真 PostgreSQL + 线上同一个角色。
// 覆盖：分组互斥、五行总在 · 漏斗按人去重、完成口径（订阅 / 从图标打开 / 定位记录）· 没数据全 0 · 只读角色能看、没有 uuid · 不给 nbq_user
import { adminKit } from './admin_kit.mjs';
const K = await adminKit('reach_stats'), { T, call, as, one, q } = K;
try {
  const RANGE = `&from=${new Date(Date.now() - 30 * 864e5).toISOString()}&to=${new Date(Date.now() + 864e5).toISOString()}`;
  const get = (ck = as.operator) => call('GET', '/admin/api/stats?fns=reach_segments,reach_funnel' + RANGE, { cookie: ck });
  let r = await get();
  T('没数据：人群 5 行、漏斗 3 行，全 0', r.s === 200 && r.j.data.reach_segments.length === 5 && r.j.data.reach_segments.every(x => x.people === 0) && r.j.data.reach_funnel.map(x => x.prompt).join() === '放到桌面,开启通知,使用位置' && r.j.data.reach_funnel.every(x => x.shown === 0 && x.done === 0), r.j);
  let ph = 0; const mk = async n => (await one(`insert into users(phone_e164, nickname, utr) values ($2, $1, 5) returning id`, [n, "+6140000" + (1000 + ph++)])).id;
  const [a, b, c, d, e] = [await mk('甲一'), await mk('乙二'), await mk('丙三'), await mk('丁四'), await mk('戊五')];
  const ses = (id, u, env, sa) => q(`insert into sessions(session_id, anon_id, user_id, build, env, started_at, standalone) values ($1, $1, $2, 'pwa', $3, now() - interval '1 day', $4)`, [id, u, env, sa]);
  await ses('a1', a, 'pwa_ios', true); await q(`insert into user_devices(user_id, platform, push_endpoint) values ($1, 'mobile', 'https://x')`, [a]);
  await ses('b1', b, 'pwa_ios', true); await q(`insert into events(occurred_at, anon_id, user_id, session_id, build, event, props) values (now(), 'b', $1, 'b1', 'pwa', 'push_enable', '{"result":"ok"}')`, [b]);
  await ses('c1', c, 'pwa_android', true);
  await ses('d1', d, 'wechat', false);
  await ses('e1', e, 'safari_ios', false);
  const ev = (u, anon, id, action) => q(`insert into events(occurred_at, anon_id, user_id, session_id, build, event, props) values (now(), $1, $2, 's', 'pwa', 'prompt_action', $3)`, [anon, u, { id, action, open: 'o' }]);
  await ev(a, 'a', 'push', 'shown'); await ev(a, 'a', 'push', 'shown'); await ev(a, 'a', 'push', 'primary');
  await ev(c, 'c', 'push', 'shown'); await ev(c, 'c', 'push', 'dismiss');
  await ev(null, 'e1', 'install', 'shown'); await ev(null, 'zz', 'install', 'shown'); await q(`insert into sessions(session_id, anon_id, build, env, started_at, standalone) values ('zz2', 'zz', 'pwa', 'pwa_ios', now(), true)`);
  await ev(e, 'e', 'geo', 'shown'); await q(`insert into user_prompt_state(user_id, prompt_id, done_at) values ($1, 'geo', now())`, [e]);
  r = await get();
  const s = r.j.data.reach_segments.map(x => x.people);
  T('人群互斥：通知开 1 · 允许过没订阅 1 · 装了没开 1 · 微信 1 · 仅网页 1', s.join() === '1,1,1,1,1', r.j.data.reach_segments);
  const f = Object.fromEntries(r.j.data.reach_funnel.map(x => [x.prompt, x]));
  T('开启通知：出现 2（同一人两次只算 1）、主按钮 1、暂不 1、完成 1（有订阅）', f['开启通知'].shown === 2 && f['开启通知'].primary_tap === 1 && f['开启通知'].dismissed === 1 && f['开启通知'].done === 1, f['开启通知']);
  T('放到桌面：出现 2、完成 1（匿名设备后来从图标打开过）', f['放到桌面'].shown === 2 && f['放到桌面'].done === 1, f['放到桌面']);
  T('使用位置：出现 1、完成 1', f['使用位置'].shown === 1 && f['使用位置'].done === 1, f['使用位置']);
  T('没有任何 uuid', !/[0-9a-f]{8}-[0-9a-f]{4}-/.test(JSON.stringify(r.j.data)));
  r = await get(as.viewer); T('只读角色也能看', r.s === 200 && r.j.data.reach_segments.length === 5, r);
  T('函数不给 nbq_user / nbq_service', (await one(`select bool_or(has_function_privilege(x, f, 'execute')) b from unnest(array['nbq_user','nbq_service']) x, unnest(array['reach_segments(timestamptz,timestamptz)','reach_funnel(timestamptz,timestamptz)']) f`)).b === false);
  await K.done();
} catch (e) { await K.done(e) }
