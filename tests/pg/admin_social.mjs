// 球场 social 活动 · 后台接口（ADR 0034，S2b）：GET /admin/api/social/queue · POST /admin/api/social/review。
//   库里的规则在 pg/venue_social；这里测接口层：登录 / 防跨站 / 权限、参数检查、通过后球场档案生效、别人处理过 409、版本冲突 409 venue_stale 和 force。
import { adminKit } from './admin_kit.mjs';
const K = await adminKit('admin_social'), { T, call, as, q, one } = K;
try {
  const Q = '/admin/api/social/queue', R = '/admin/api/social/review';
  await K.guards('GET', Q); await K.guards('POST', R, { id: '00000000-0000-4000-8000-000000000000', action: 'apply' });
  const V = (await one(`insert into venues(name, short_name, suburb, location, status, city) values ('Queue Test TC','Queue TC','Kew', st_setsrid(st_makepoint(145.03, -37.80), 4326)::geography, 'active', 'melb') returning id`)).id;
  const sug = async (target, tid, changes, base) => (await one(`insert into venue_suggestions(venue_id, payload, origin, target, target_id, op, changes, evidence, base_rev)
      values ($1, '{"v":2}', 'import', $2, $3, 'update', $4::jsonb, '{"kind":"clubspark","url":"https://example.org/x"}', $5) returning id`, [V, target, tid, JSON.stringify(changes), base])).id;
  const G1 = await sug('venue', V, { website_url: { old: null, new: 'https://example.org/club' }, social_state: { old: null, new: 'none_listed' } }, null);

  let r = await call('GET', Q, { cookie: as.operator });
  T('运营能看队列，导入的那条在', r.s === 200 && r.j.items.some(x => x.id === G1 && x.origin === 'import'), r);
  T('只读管理员没有 venue.review → 403', (await call('GET', Q, { cookie: as.viewer })).s === 403);
  T('status 不在词表 → 422', (await call('GET', Q + '?status=maybe', { cookie: as.operator })).s === 422);
  T('venue 不是 uuid → 422', (await call('GET', Q + '?venue=abc', { cookie: as.operator })).s === 422);
  T('limit 超范围 → 422', (await call('GET', Q + '?limit=500', { cookie: as.operator })).s === 422);
  T('只看一个球场 → 200', (await call('GET', Q + '?venue=' + V + '&limit=10', { cookie: as.operator })).s === 200);

  T('action 不对 → 422', (await call('POST', R, { body: { id: G1, action: 'approve' }, cookie: as.operator })).s === 422);
  T('changes 不是对象 → 422', (await call('POST', R, { body: { id: G1, action: 'apply', changes: [] }, cookie: as.operator })).s === 422);
  T('只读管理员不能审 → 403', (await call('POST', R, { body: { id: G1, action: 'apply' }, cookie: as.viewer })).s === 403);
  r = await call('POST', R, { body: { id: G1, action: 'apply' }, cookie: as.operator });
  T('通过 → 200 applied', r.s === 200 && r.j.status === 'applied', r);
  const v = await one(`select website_url, social_state from venues where id = $1`, [V]);
  T('通过后球场档案生效', v.website_url === 'https://example.org/club' && v.social_state === 'none_listed', v);
  T('再处理一次 → 409 state_changed', (r = await call('POST', R, { body: { id: G1, action: 'reject', reason: 'wrong' }, cookie: as.operator })).s === 409 && r.j.error === 'state_changed', r);
  T('操作留痕', +(await one(`select count(*)::int n from admin_audit_log where detail->>'suggestion' = $1`, [G1])).n >= 1);

  const S = (await one(`insert into venue_sessions(venue_id, title, kind, access, visitors) values ($1, 'Tuesday Social', 'social', 'drop_in', 'yes') returning id`, [V])).id;
  const G2 = await sug('session', S, { fee_visitor: { old: null, new: 8 } }, 1);
  await q(`update venue_sessions set rev = 2, fee_note = '后台刚改过' where id = $1`, [S]);
  r = await call('POST', R, { body: { id: G2, action: 'apply' }, cookie: as.operator });
  T('活动提交后被改过 → 409 venue_stale', r.s === 409 && r.j.error === 'venue_stale', r);
  r = await call('POST', R, { body: { id: G2, action: 'apply', force: true }, cookie: as.operator });
  T('确认后带 force → 200', r.s === 200 && r.j.status === 'applied' && +(await one(`select fee_visitor from venue_sessions where id = $1`, [S])).fee_visitor === 8, r);
  const G3 = await sug('venue', V, { parking_note: { old: null, new: '后面' } }, null);
  T('驳回带原因 → 200', (r = await call('POST', R, { body: { id: G3, action: 'reject', reason: 'unclear' }, cookie: as.operator })).s === 200 && r.j.status === 'rejected', r);
  T('驳回原因不在词表 → 422', (await call('POST', R, { body: { id: await sug('venue', V, { parking_note: { old: null, new: 'x' } }, null), action: 'reject', reason: 'meh' }, cookie: as.operator })).s === 422);
} catch (e) { await K.done(e) }
await K.done();
