// #49 PR①：后台开关接口（GET /switches · POST /switches/set）。权限（只有 owner，运营 / 只读 403）、必须填理由、开关名 / 值校验、留痕、切换后库里读得到。
// 前台怎么响应开关在 pg/switches 测。
import fs from 'fs'; import path from 'path'; import { adminKit } from './admin_kit.mjs';
const K = await adminKit('admin_switches'), { T, call, as, one } = K;
try {
  await K.guards('GET', '/admin/api/switches'); await K.guards('POST', '/admin/api/switches/set', { key: 'maintenance', on: true, reason: '测试维护' });
  let r = await call('GET', '/admin/api/switches', { cookie: as.owner });
  T('owner 读：四个流程开关默认全关；现场墙、俱乐部自动暂停默认关闭（off_ao_wall、off_social_autopause=开）', r.s === 200 && r.j.switches.map(x => x.key + ':' + x.is_on).join() === 'maintenance:false,off_ao_wall:true,off_social_autopause:true,photos_paused:false,register_paused:false,sms_paused:false', r);
  r = await call('GET', '/admin/api/switches', { cookie: as.operator }); T('运营读 → 403', r.s === 403, r);
  const set = (body, ck = as.owner) => call('POST', '/admin/api/switches/set', { body, cookie: ck });
  r = await set({ key: 'maintenance', on: true, reason: '测试维护' }, as.operator); T('运营切 → 403', r.s === 403, r);
  r = await set({ key: 'maintenance', on: true, reason: '测试维护' }, as.viewer); T('只读切 → 403', r.s === 403, r);
  r = await set({ key: 'maintenance', on: true, reason: '' }); T('owner 不填理由 → 422 admin_reason_required', r.s === 422 && r.j.error === 'admin_reason_required', r);
  for (const b of [{ key: 'bogus', on: true }, { key: 'maintenance', on: 'yes' }, { key: 'maintenance' }, { on: true }])
    { r = await set({ ...b, reason: '参数校验用例' }); T('参数不合法 → 422 ' + JSON.stringify(b), r.s === 422, r) }
  T('以上都没改动开关', (await one(`select count(*)::int n from app_switches where is_on and key not in ('off_ao_wall', 'off_social_autopause')`)).n === 0);
  r = await set({ key: 'register_paused', on: true, reason: '控制上线节奏' }); T('owner 暂停注册 → 200', r.s === 200, r);
  T('库里 register_paused 是开，记了修改时间和人', !!(await one(`select 1 from app_switches where key='register_paused' and is_on and updated_by is not null`)));
  T('留痕：switch.set + 开关名 + on + 理由', !!(await one(`select 1 from admin_audit_log where action='switch.set' and target='register_paused' and detail->>'on'='true' and detail->>'reason'='控制上线节奏'`)));
  r = await set({ key: 'register_paused', on: false, reason: '恢复注册' }); T('关掉 → 200，重读是关', r.s === 200 && (await call('GET', '/admin/api/switches', { cookie: as.owner })).j.switches.every(x => !x.is_on || ['off_ao_wall', 'off_social_autopause'].includes(x.key)), r);
  T('关掉也留痕（共 2 条）', (await one(`select count(*)::int n from admin_audit_log where action='switch.set'`)).n === 2);
  T('app_switches_get 公开读返回固定项', JSON.stringify(await one(`select app_switches_get() j`).then(x => Object.keys(x.j).sort())) === '["maintenance","off_ao_wall","off_social_autopause","photos_paused","register_paused","sms_paused"]');
  r = await set({ key: 'photos_paused', on: true, reason: '测试停传照片' }); T('owner 停传照片 → 200，公开读是 true，留痕', r.s === 200 && (await one(`select app_switches_get() j`)).j.photos_paused === true && !!(await one(`select 1 from admin_audit_log where action='switch.set' and target='photos_paused' and detail->>'on'='true'`)), r);
  r = await set({ key: 'photos_paused', on: false, reason: '恢复上传' }); T('关掉停传 → 200，公开读回到 false', r.s === 200 && (await one(`select app_switches_get() j`)).j.photos_paused === false, r);
  r = await set({ key: 'off_buddies', on: true, reason: '测试远程关功能' }); T('off_<功能> 开 → 200，公开读出现 off_buddies:true，留痕', r.s === 200 && (await one(`select app_switches_get() j`)).j.off_buddies === true && !!(await one(`select 1 from admin_audit_log where action='switch.set' and target='off_buddies' and detail->>'on'='true'`)), r);
  r = await set({ key: 'off_buddies', on: false, reason: '恢复功能' }); T('off_<功能> 关 → 公开读不再出现该键，固定项不变', r.s === 200 && !('off_buddies' in (await one(`select app_switches_get() j`)).j) && Object.keys((await one(`select app_switches_get() j`)).j).length === 6, r);
  for (const k of ['off_ao_social', 'off_ao_meet']) {
    r = await set({ key: k, on: true, reason: '看球分项止血' }); T(k + ' 开 → 200，后台列表和公开读都是开', r.s === 200 && (await one(`select app_switches_get() j`)).j[k] === true && (await call('GET', '/admin/api/switches', { cookie: as.owner })).j.switches.some(x => x.key === k && x.is_on), r);
    r = await set({ key: k, on: false, reason: '恢复功能' }); T(k + ' 关 → 公开读不再出现', r.s === 200 && !(k in (await one(`select app_switches_get() j`)).j), r);
  }
  for (const k of ['off_', 'off_Bad', 'off_a-b', 'buddies', 'off_' + 'x'.repeat(41)]) { r = await set({ key: k, on: true, reason: '测试非法键' }); T('非法键 ' + k.slice(0, 12) + ' → 422', r.s === 422, r); }
  // 远程开放（ADR 0017 修订 1，迁移 20270228）：on_<功能> 只放行登记名单（现在只有 on_social）；默认没有这一行 = 未开放
  const pub = async () => (await one(`select app_switches_get() j`)).j, rows = async () => (await one(`select count(*)::int n from app_switches where key like 'on\\_%'`)).n, ON = { key: 'on_social', on: true, reason: '测试开放活动' };
  T('on_social 默认没有行、公开读没有这个键', await rows() === 0 && !('on_social' in await pub()));
  r = await set(ON, as.operator); T('运营开放 → 403', r.s === 403, r);
  r = await set(ON, as.viewer); T('只读开放 → 403', r.s === 403, r);
  r = await set({ ...ON, reason: '' }); T('开放不填理由 → 422', r.s === 422 && r.j.error === 'admin_reason_required', r);
  for (const k of ['on_', 'on_Bad', 'on_x', 'on_ao_wall', 'on_social_ask', 'on_social2', 'xon_social', 'on_social\n', ['on_social']]) { r = await set({ ...ON, key: k }); T('没登记的 on 键 ' + JSON.stringify(k) + ' → 422', r.s === 422, r) }
  T('以上都没写进库', await rows() === 0);
  r = await set(ON); T('owner 开放 → 200，公开读和后台列表都是开，留痕', r.s === 200 && (await pub()).on_social === true && (await call('GET', '/admin/api/switches', { cookie: as.owner })).j.switches.some(x => x.key === 'on_social' && x.is_on) && !!(await one(`select 1 from admin_audit_log where action='switch.set' and target='on_social' and detail->>'on'='true' and detail->>'reason'='测试开放活动'`)), r);
  r = await set({ key: 'off_social', on: true, reason: '测试熄灭压过' }); T('off_social 与 on_social 互不覆盖，公开读两个都给', r.s === 200 && (await pub()).on_social === true && (await pub()).off_social === true, r);
  await set({ key: 'off_social', on: false, reason: '恢复功能' });
  r = await set({ ...ON, on: false, reason: '测试收回入口' }); T('收回 → 200，公开读不再出现，固定项不变', r.s === 200 && !('on_social' in await pub()) && Object.keys(await pub()).length === 6, r);
  // 迁移：旧库（20261125 的约束和函数）升级、可重复跑、不动现有行；回退 = 先删 on_* 行再重跑 20261125
  const mig = f => fs.readFileSync(path.join(K.dir, 'server/migrations', f), 'utf8'), OLD = mig('20261125_off_switches.sql'), NEW = mig('20270228_on_switches.sql');
  const fails = async sql => { try { await K.q(sql); return false } catch (e) { return e.code || true } }, snap = async () => JSON.stringify((await K.q('select * from app_switches order by key')).rows);
  T('库里有 on_* 行时旧约束加不上（回退要先删行）', await fails(OLD) === '23514');
  await K.q(`delete from app_switches where key like 'on\\_%'`); await K.q(OLD);
  T('删掉后能回退：旧库不收 on_*', await fails(`insert into app_switches(key, is_on) values ('on_social', true)`) === '23514');
  const before = await snap(); await K.q(NEW); await K.q(NEW);
  T('旧库升级、跑两遍：不插行、不改现有行', await snap() === before);
  r = await set(ON); T('升级后能开放', r.s === 200 && (await pub()).on_social === true, r);
  for (const k of ['on_', 'on_Bad', 'on_' + 'x'.repeat(41), 'buddies']) T('库约束仍拦 ' + k.slice(0, 10), await fails(`insert into app_switches(key, is_on) values ('${k}', true)`) === '23514');
  await K.done();
} catch (e) { await K.done(e) }
