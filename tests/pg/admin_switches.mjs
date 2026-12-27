// #49 PR①：后台开关接口（GET /switches · POST /switches/set）。权限（只有 owner，运营 / 只读 403）、必须填理由、开关名 / 值校验、留痕、切换后库里读得到。
// 前台怎么响应开关在 pg/switches 测。
import { adminKit } from './admin_kit.mjs';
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
  await K.done();
} catch (e) { await K.done(e) }
