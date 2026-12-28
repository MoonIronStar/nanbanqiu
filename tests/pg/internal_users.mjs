// 内部账号标记（#717 P2 步 2-1，方案 #732）：真库跑函数级用例。后台接口 / 界面在 2-2，统计 / 推送排除在 2-3 / 2-4。
import { adminKit } from './admin_kit.mjs';
import { readFileSync } from 'fs'; import path from 'path';
import { readSchema } from '../lib/schema.mjs';
const K = await adminKit('internal_users'), { T, q, one, ids, user } = K;
// 以某个后台角色身份执行一条语句（与线上一致：先切成 nbq_admin / nbq_viewer / nbq_user，再设 nbq.admin）
const asRole = async (role, adm, sql, p = []) => { const c = await K.su.connect(); try { await c.query('begin'); await c.query(`set local role ${role}`); if (adm) await c.query(`select set_config('nbq.admin', $1, true)`, [adm]);
  try { const r = await c.query(sql, p); await c.query('commit'); return { ok: true, rows: r.rows } } catch (e) { await c.query('rollback'); return { ok: false, msg: e.message } } } finally { c.release() } };
try {
  const a = await user('内部甲'), b = await user('真用户乙'), mark = (adm, u, on, why = '测试内部标记', role = 'nbq_admin') => asRole(role, adm, `select admin_mark_internal($1, $2, $3)`, [u, on, why]);
  T('默认没有任何内部账号', (await one(`select count(*)::int n from internal_users`)).n === 0);
  let r = await mark(ids.owner, a.id, true); T('owner 标记 → 成功', r.ok, r);
  T('库里有且只有这一个，记了标记人', !!(await one(`select 1 from internal_users where user_id=$1 and marked_by=$2 and marked_at is not null`, [a.id, ids.owner])) && (await one(`select count(*)::int n from internal_users`)).n === 1);
  T('留痕：internal.mark + 用户 id + on + 理由', !!(await one(`select 1 from admin_audit_log where action='internal.mark' and target=$1 and detail->>'on'='true' and detail->>'reason'='测试内部标记'`, [a.id])));
  const t0 = (await one(`select marked_at from internal_users where user_id=$1`, [a.id])).marked_at;
  r = await mark(ids.owner, a.id, true, '重复标记同一人'); T('重复标记可重复执行：不报错，不改原标记时间 / 标记人', r.ok && +(await one(`select marked_at from internal_users where user_id=$1`, [a.id])).marked_at === +t0);
  T('is_internal_user：被标记的是真，其它人 / 空 / 不存在的是假', (await asRole('nbq_admin', ids.owner, `select is_internal_user($1) x, is_internal_user($2) y, is_internal_user(null) z, is_internal_user(gen_random_uuid()) w`, [a.id, b.id])).rows[0].x === true && (await asRole('nbq_admin', ids.owner, `select is_internal_user($1) y, is_internal_user(null) z, is_internal_user(gen_random_uuid()) w`, [b.id])).rows.every(x => !x.y && !x.z && !x.w));
  r = await asRole('nbq_admin', ids.owner, `select admin_list_internal() j`); const L = r.rows?.[0]?.j;
  T('清单：只有昵称 / 编号 / 标记时间，不含手机号', r.ok && L.length === 1 && L[0].nickname === '内部甲' && L[0].member_no === a.no && !('phone_e164' in L[0]) && !/\+61/.test(JSON.stringify(L)), L);
  // 权限：运营 / 只读 / 前台用户都不行
  for (const [nm, role, adm] of [['运营', 'nbq_admin', ids.operator], ['只读', 'nbq_viewer', ids.viewer]]) {
    r = await mark(adm, b.id, true, '越权尝试', role); T(nm + ' 标记 → 拒绝', !r.ok, r);
    r = await asRole(role, adm, `select admin_list_internal()`); T(nm + ' 看清单 → 拒绝', !r.ok, r) }
  r = await mark(null, b.id, true, '没登录后台', 'nbq_admin'); T('没有后台登录态 → 拒绝（admin_session_expired）', !r.ok && /admin_session_expired/.test(r.msg), r);
  r = await mark(ids.owner, b.id, true, ''); T('不填理由 → 拒绝（admin_reason_required）', !r.ok && /admin_reason_required/.test(r.msg), r);
  r = await mark(ids.owner, null, true); T('用户为空 → 拒绝', !r.ok, r);
  r = await mark(ids.owner, '00000000-0000-0000-0000-000000000000', true); T('用户不存在 → 拒绝（not_found），且没写进表', !r.ok && /not_found/.test(r.msg) && (await one(`select count(*)::int n from internal_users`)).n === 1, r);
  T('以上拒绝都没改动清单', (await one(`select count(*)::int n from internal_users where user_id=$1`, [b.id])).n === 0);
  // 前台角色：表和函数都碰不到（含 nbq_user 不能试探谁是内部账号）
  for (const [what, sql] of [['读表', `select * from internal_users`], ['写表', `insert into internal_users(user_id) values ('${b.id}')`], ['is_internal_user', `select is_internal_user('${a.id}')`], ['admin_mark_internal', `select admin_mark_internal('${b.id}', true, '前台越权')`], ['admin_list_internal', `select admin_list_internal()`]]) {
    r = await asRole('nbq_user', null, sql); T('前台角色 ' + what + ' → 拒绝', !r.ok && /permission denied/.test(r.msg), r) }
  r = await asRole('nbq_admin', ids.owner, `select * from internal_users`); T('后台角色也不能直接读表（只走函数）', !r.ok && /permission denied/.test(r.msg), r);
  // 取消、删用户级联
  r = await mark(ids.owner, a.id, false, '测试取消'); T('取消标记 → 成功，清单为空，is_internal_user 回到假', r.ok && (await one(`select count(*)::int n from internal_users`)).n === 0 && (await one(`select is_internal_user($1) x`, [a.id])).x === false);
  T('取消也留痕（共 3 条：两次标记 + 一次取消，另两条被拒的不留）', (await one(`select count(*)::int n from admin_audit_log where action='internal.mark'`)).n === 3);
  r = await mark(ids.owner, a.id, false, '重复取消同一人'); T('重复取消不报错', r.ok, r);
  await mark(ids.owner, b.id, true, '为级联测试标记'); await q(`delete from users where id=$1`, [b.id]);
  T('用户被删 → 标记随之清掉（on delete cascade）', (await one(`select count(*)::int n from internal_users`)).n === 0);
  // 迁移文件可重复执行、且与 schema.sql 同名段落一致
  const mig = readFileSync(path.join(K.dir, 'server/migrations/20261201_internal_users.sql'), 'utf8');
  T('schema.sql 含与迁移完全一致的段落（db-parity 的前提）', readSchema(K.dir).includes(mig));
  await q(mig); await q(mig); T('迁移再执行两遍：无错误、数据不丢', (await one(`select count(*)::int n from schema_migrations where version='20261201_internal_users'`)).n === 1 && (await one(`select count(*)::int n from admin_perms where action='internal.mark'`)).n === 1);
  await K.done();
} catch (e) { await K.done(e) }
