// #717 P2 步 2-2：后台「内部账号」接口（GET /internal · GET /internal/find · POST /internal/set）。
// 只有 owner（internal.mark）；标记 / 取消必须填理由并留痕；列表只有昵称 / 编号 / 标记时间，不含手机号；找人按昵称、编号或手机号后 4 位。
import { adminKit } from './admin_kit.mjs';
const K = await adminKit('admin_internal'), { T, call, as, one, user } = K;
try {
  await K.guards('GET', '/admin/api/internal'); await K.guards('GET', '/admin/api/internal/find?q=x'); await K.guards('POST', '/admin/api/internal/set', { no: 1, on: true, reason: '测试' });
  const a = await user('内部甲'), b = await user('路人乙');
  const set = (body, ck = as.owner) => call('POST', '/admin/api/internal/set', { body, cookie: ck });
  const list = ck => call('GET', '/admin/api/internal', { cookie: ck });
  let r = await list(as.owner); T('owner 读：初始为空', r.s === 200 && Array.isArray(r.j.internal) && r.j.internal.length === 0, r);
  for (const k of ['operator', 'viewer']) { r = await list(as[k]); T(k + ' 读列表 → 403', r.s === 403, r); r = await set({ no: a.no, on: true, reason: '测试' }, as[k]); T(k + ' 标记 → 403', r.s === 403, r); r = await call('GET', '/admin/api/internal/find?q=甲', { cookie: as[k] }); T(k + ' 找人 → 403', r.s === 403, r) }
  r = await set({ no: a.no, on: true, reason: '' }); T('不填理由 → 422 admin_reason_required', r.s === 422 && r.j.error === 'admin_reason_required', r);
  for (const x of [{ on: true }, { no: 'abc', on: true }, { no: a.no }, { no: a.no, on: 'yes' }]) { r = await set({ ...x, reason: '参数校验用例' }); T('参数不合法 → 422 ' + JSON.stringify(x), r.s === 422, r) }
  r = await set({ no: 999999, on: true, reason: '不存在的人' }); T('编号不存在 → 404', r.s === 404, r);
  T('以上都没标记任何人', (await one(`select count(*)::int n from internal_users`)).n === 0);
  r = await call('GET', '/admin/api/internal/find?q=' + encodeURIComponent('内部'), { cookie: as.owner }); T('按昵称找到甲，未标记', r.s === 200 && r.j.users.length === 1 && r.j.users[0].member_no === a.no && r.j.users[0].internal === false, r);
  r = await call('GET', '/admin/api/internal/find?q=%23' + b.no, { cookie: as.owner }); T('按编号 #n 找到乙', r.s === 200 && r.j.users.length === 1 && r.j.users[0].nickname === '路人乙', r);
  const tail = (await one(`select right(phone_e164, 4) t from users where id=$1`, [a.id])).t;
  r = await call('GET', '/admin/api/internal/find?q=' + tail, { cookie: as.owner }); T('按手机号后 4 位找到甲', r.s === 200 && r.j.users.some(x => x.member_no === a.no), r);
  T('找人结果不含手机号', !/phone|tail|\+61|\+86|•••/.test(r.text), r.text.slice(0, 200));
  r = await set({ no: a.no, on: true, reason: '所有者本人号' }); T('owner 标记甲 → 200', r.s === 200, r);
  T('库里 is_internal_user(甲) 是真、乙是假', (await one(`select is_internal_user($1) a, is_internal_user($2) b`, [a.id, b.id])).a === true && (await one(`select is_internal_user($1) b`, [b.id])).b === false);
  T('留痕：internal.mark + 编号 + on + 理由', !!(await one(`select 1 from admin_audit_log where action='internal.mark' and detail->>'on'='true' and detail->>'reason'='所有者本人号'`)));
  r = await list(as.owner); T('列表只有甲，字段仅昵称 / 编号 / 标记时间（不含手机号）', r.s === 200 && r.j.internal.length === 1 && r.j.internal[0].nickname === '内部甲' && r.j.internal[0].member_no === a.no && !!r.j.internal[0].marked_at && !/phone|tail|\+61|\+86/.test(r.text), r);
  r = await call('GET', '/admin/api/internal/find?q=' + encodeURIComponent('内部'), { cookie: as.owner }); T('再找：甲显示已标记', r.j.users[0].internal === true, r);
  r = await set({ no: a.no, on: true, reason: '重复标记' }); T('重复标记 → 200 且仍只有一行', r.s === 200 && (await one(`select count(*)::int n from internal_users`)).n === 1, r);
  r = await set({ no: a.no, on: false, reason: '不再是内部号' }); T('取消 → 200，列表回空，站内记录（用户本身）还在', r.s === 200 && (await list(as.owner)).j.internal.length === 0 && !!(await one(`select 1 from users where id=$1`, [a.id])), r);
  T('取消也留痕（共 3 条）', (await one(`select count(*)::int n from admin_audit_log where action='internal.mark'`)).n === 3);
  await K.done();
} catch (e) { await K.done(e) }
