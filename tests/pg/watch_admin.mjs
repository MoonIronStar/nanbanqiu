// 一月看球 #22：后台看球帖管理（GET /admin/api/watch/posts）+ 场边举报队列给看球帖打 scene 标 + 隐藏 / 恢复复用 POST /sideline/hide。
// 覆盖：只列 scene 非空的帖子（场边帖不进）· 已删除不列 · 状态 / 场次筛选 · 游标分页 · 隐藏后 hidden 且场边接口同一函数留痕 · 举报队列带 scene · 权限 / 城市 / 输入校验。
import { adminKit } from './admin_kit.mjs';
const K = await adminKit('watch_admin'), { T, call, as, user, one, q } = K;
try {
  const A = await user('看球作者'), R1 = await user('举报一'), SA = await user('悉尼看球作者', { city: 'syd' });
  const post = async (u, body, scene, city = 'melb') => (await one(`insert into sb_posts(user_id,city,body,scene) values ($1,$2,$3,$4) returning id`, [u, city, body, scene])).id;
  const W1 = await post(A.id, '一起看决赛', 'ao27'), W2 = await post(A.id, '约夜场', 'ao27'), WD = await post(A.id, '已删除的看球帖', 'ao27'), WS = await post(SA.id, '悉尼看球帖', 'ao27', 'syd'), N1 = await post(A.id, '普通场边帖', null);
  await q(`update sb_posts set deleted_at = now() where id = '${WD}'`);
  await q(`insert into watch_post(post_id,event_id,session_key) values ('${W1}','ao27','2027-01-25:n'),('${W2}','ao27','2027-01-26:d')`);
  await q(`begin; set local session_replication_role = replica; insert into reports(reporter_id,target_type,target_id,reason,source,via) values ('${R1.id}','sb_post','${W1}','harass','in_app','sideline'),('${R1.id}','sb_post','${N1}','harass','in_app','sideline'); commit;`);
  await K.guards('GET', '/admin/api/watch/posts');

  let r = await call('GET', '/admin/api/watch/posts', { cookie: as.operator });
  const ids = () => r.j.items.map(x => x.id);
  T('列表：只含看球帖（不含场边帖、已删除的）', r.s === 200 && ids().includes(W1) && ids().includes(W2) && ids().includes(WS) && !ids().includes(N1) && !ids().includes(WD), ids());
  const w1 = r.j.items.find(x => x.id === W1);
  T('列表：带原文、作者、场次、未处理举报数、状态', w1.body === '一起看决赛' && w1.author === '看球作者' && w1.session_key === '2027-01-25:n' && w1.open_reports === 1 && w1.status === 'visible' && w1.scene === 'ao27', w1);
  T('列表：不含作者 / 举报人的内部 id', ![A.id, R1.id].some(x => r.text.includes(x)));
  r = await call('GET', '/admin/api/watch/posts?session=2027-01-26:d', { cookie: as.operator }); T('按场次筛选', r.s === 200 && ids().join() === W2, ids());
  r = await call('GET', '/admin/api/watch/posts', { cookie: as.syd }); T('限悉尼的运营：只看到悉尼的看球帖', r.s === 200 && ids().join() === WS, ids());

  const hide = (body, ck = as.operator) => call('POST', '/admin/api/sideline/hide', { body, cookie: ck });
  r = await hide({ kind: 'post', id: W1, hide: true, reason: '' }); T('隐藏看球帖不填理由 → 422', r.s === 422, r);
  r = await hide({ kind: 'post', id: W1, hide: true, reason: '约见面信息不当' });
  T('隐藏看球帖 → 200，状态 hidden、举报一并关掉、审计留痕', r.s === 200 && (await one(`select status from sb_posts where id=$1`, [W1])).status === 'hidden' && (await one(`select count(*)::int n from reports where target_id=$1 and status='actioned'`, [W1])).n === 1 && (await one(`select count(*)::int n from admin_audit_log where action='message.hide' and target=$1`, ['sbpost:' + W1])).n === 1, r);
  r = await call('GET', '/admin/api/watch/posts?status=hidden', { cookie: as.operator }); T('status=hidden 只列已隐藏的，带隐藏理由', r.s === 200 && ids().join() === W1 && r.j.items[0].hidden_reason === '约见面信息不当', r.j);
  r = await call('GET', '/admin/api/watch/posts?status=visible', { cookie: as.operator }); T('status=visible 不含已隐藏的', r.s === 200 && !ids().includes(W1) && ids().includes(W2), ids());
  r = await hide({ kind: 'post', id: W1, hide: false, reason: '误判，恢复显示' }); T('恢复显示 → 200，回到 visible', r.s === 200 && (await one(`select status from sb_posts where id=$1`, [W1])).status === 'visible', r);

  r = await call('GET', '/admin/api/sideline/reports', { cookie: as.operator });
  T('举报队列：看球帖带 scene=ao27，场边帖 scene 为空（前台后台据此打「看球」标）', r.s === 200 && r.j.items.find(x => x.id === W1)?.scene === 'ao27' && r.j.items.find(x => x.id === N1)?.scene === null, r.j.items);

  for (let i = 0; i < 31; i++) await post(A.id, '分页帖' + i, 'ao27');
  r = await call('GET', '/admin/api/watch/posts', { cookie: as.operator }); const p1 = r.j; T('分页：第一页 30 条且给 next', r.s === 200 && p1.items.length === 30 && !!p1.next, p1.next);
  r = await call('GET', '/admin/api/watch/posts?cursor=' + p1.next, { cookie: as.operator }); T('分页：第二页接着来、没有重复、最后 next 为空', r.s === 200 && r.j.items.length > 0 && r.j.items.every(x => !p1.items.some(y => y.id === x.id)) && r.j.next === null, r.j);

  r = await call('GET', '/admin/api/watch/posts', { cookie: as.viewer }); T('只读管理员也能看列表（同举报队列权限）或被拒——与 report.handle 一致', r.s === 403, r.s);
  for (const qs of ['?status=x', '?session=2027-1-1:d', '?cursor=abc']) { r = await call('GET', '/admin/api/watch/posts' + qs, { cookie: as.operator }); T('参数不合法 → 422 ' + qs, r.s === 422, r); }
  await K.done();
} catch (e) { await K.done(e) }
