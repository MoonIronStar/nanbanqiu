// #393 P6c：后台场边照片审核（GET /sideline/photos · /photos/file · POST /photos/review）。真 PostgreSQL + 线上同一个角色 nbq_admin_api；R2 用内存假桶。
// 覆盖：只列待审（blurred）且帖子未删 · 不返回存储键 · 城市范围 · 看图只给缩略档且只认待审 · 保留不删文件 · 拿掉成功后删三个档、
//       删文件失败 / 没绑桶不让审核失败（files_deleted:false）· 重复处理 409 · 权限 · 输入校验。
import { adminKit } from './admin_kit.mjs';
const K = await adminKit('admin_sideline_photos'), { T, call, as, user, one, q } = K;
try {
  const A = await user('照片作者'), SA = await user('悉尼作者', { city: 'syd' });
  const post = async (u, body, city = 'melb') => (await one(`insert into sb_posts(user_id,city,body) values ($1,$2,$3) returning id`, [u.id, city, body])).id;
  const nm = n => n.toString(16).padStart(20, '0').slice(-20);
  const key = (p, u, n) => `sb/${u.id}/${nm(n)}.jpg`;
  const P1 = await post(A, '待审的发布'), P2 = await post(A, '已删的发布'), PS = await post(SA, '悉尼的发布', 'syd');
  const ph = (p, u, idx, n, review) => q(`insert into sb_photos(post_id,idx,storage_key,review,flagged_by) values ($1,$2,$3,$4,$5)`, [p, idx, key(p, u, n), review, review === 'ok' ? null : 'report']);
  await ph(P1, A, 0, 1, 'blurred'); await ph(P1, A, 1, 2, 'blurred'); await ph(P1, A, 2, 3, 'ok'); await ph(P2, A, 0, 4, 'blurred'); await ph(PS, SA, 0, 5, 'blurred');
  await q(`update sb_posts set deleted_at = now() where id = $1`, [P2]);

  const mem = new Map(), gone = []; let failDel = false;
  for (const n of [1, 2, 3, 5]) for (const s of ['.jpg', '-t.jpg', '-b.jpg']) mem.set(key(0, n <= 3 ? A : SA, n).replace(/\.jpg$/, s), new Uint8Array([0xff, 0xd8, n]));
  K.deps.photos = { get: async k => mem.get(k) ?? null, del: async ks => { if (failDel) throw new Error('r2 down'); for (const k of ks) { mem.delete(k); gone.push(k) } } };
  await K.guards('GET', '/admin/api/sideline/photos'); await K.guards('POST', '/admin/api/sideline/photos/review', { post: P1, idx: 0, action: 'keep' });
  const F = (p, idx, ck = as.operator, headers) => call('GET', `/admin/api/sideline/photos/file?post=${p}&idx=${idx}`, { cookie: ck, headers });
  const R = (body, ck = as.operator) => call('POST', '/admin/api/sideline/photos/review', { body, cookie: ck });

  let r = await call('GET', '/admin/api/sideline/photos', { cookie: as.operator });
  T('列表：只有待审的（P1 两张 + 悉尼一张），已删帖的、已通过的不在', r.s === 200 && r.j.items.length === 3 && r.j.items.every(x => [P1, PS].includes(x.post)) && !r.j.items.some(x => x.post === P1 && x.idx === 2), r.j);
  const it = r.j.items.find(x => x.post === P1 && x.idx === 0);
  T('列表：带发布原文、作者编号昵称、送审原因', it.body === '待审的发布' && it.author === '照片作者' && it.author_no === A.no && it.why === 'report', it);
  T('列表：不含存储键 / 用户 id', !r.text.includes('sb/') && !r.text.includes(A.id), r.text.slice(0, 200));
  r = await call('GET', '/admin/api/sideline/photos', { cookie: as.syd }); T('限悉尼的运营：只看到悉尼的', r.j.items.length === 1 && r.j.items[0].post === PS, r.j);
  r = await call('GET', '/admin/api/sideline/photos', { cookie: as.viewer }); T('只读 → 403', r.s === 403, r);

  r = await F(P1, 0); T('看图：运营 → 缩略档 JPEG', r.s === 200 && r.h.get('content-type') === 'image/jpeg' && r.h.get('x-content-type-options') === 'nosniff', r.s);
  r = await F(P1, 0, as.viewer); T('看图：只读 → 403', r.s === 403, r.s);
  r = await F(P1, 2); T('看图：已通过的（不是待审）→ 404', r.s === 404, r.s);
  r = await F(PS, 0); T('看图：别的城市的（限墨尔本的看悉尼）：运营不限城市可看；限悉尼的看墨尔本 → 404', r.s === 200 && (await F(P1, 0, as.syd)).s === 404);
  r = await F('not-a-uuid', 0); T('看图：id 格式不对 → 400', r.s === 400, r.s);
  r = await F(P1, 7); T('看图：idx 越界 → 400', r.s === 400, r.s);
  const keep = K.deps.photos; K.deps.photos = null; r = await F(P1, 0); T('看图：没绑桶 → 503', r.s === 503 && r.j.error === 'photos_unavailable', r); K.deps.photos = keep;

  r = await R({ post: P1, idx: 0, action: 'keep' }, as.viewer); T('审核：只读 → 403', r.s === 403, r.s);
  r = await R({ post: P1, idx: 0, action: 'x' }); T('审核：action 不对 → 400', r.s === 400, r.s);
  r = await R({ post: P1, idx: '0', action: 'keep' }); T('审核：idx 不是整数 → 400', r.s === 400, r.s);
  r = await R({ post: P1, idx: 1, action: 'remove' }, as.syd); T('审核：限悉尼的处理墨尔本的 → 404，库和文件都没动', r.s === 404 && (await one(`select review from sb_photos where post_id=$1 and idx=1`, [P1])).review === 'blurred' && gone.length === 0, r.s);

  r = await R({ post: P1, idx: 0, action: 'keep' }); T('保留 → 200，改成 ok，不删文件', r.s === 200 && r.j.ok === true && r.j.files_deleted === undefined && (await one(`select review from sb_photos where post_id=$1 and idx=0`, [P1])).review === 'ok' && mem.has(key(0, A, 1)), r);
  r = await R({ post: P1, idx: 0, action: 'keep' }); T('再保留一次 → 409 state_changed', r.s === 409 && r.j.error === 'state_changed', r);

  failDel = true; r = await R({ post: P1, idx: 1, action: 'remove' });
  T('拿掉但删文件失败：审核照样成功（removed），files_deleted:false，文件还在等补删', r.s === 200 && r.j.files_deleted === false && (await one(`select review from sb_photos where post_id=$1 and idx=1`, [P1])).review === 'removed' && mem.has(key(0, A, 2)), r);
  failDel = false;
  // 再来一张：这次删成功
  const P3 = await post(A, '第三条发布'); await ph(P3, A, 0, 6, 'blurred');
  for (const s of ['.jpg', '-t.jpg', '-b.jpg']) mem.set(key(0, A, 6).replace(/\.jpg$/, s), new Uint8Array([1]));
  r = await R({ post: P3, idx: 0, action: 'remove' });
  const k6 = key(0, A, 6);
  T('拿掉 → removed + 三个档都删掉（原图 / -t / -b），files_deleted:true', r.s === 200 && r.j.files_deleted === true && [k6, k6.replace('.jpg', '-t.jpg'), k6.replace('.jpg', '-b.jpg')].every(k => gone.includes(k) && !mem.has(k)), { r: r.j, gone });
  T('拿掉只删这一张，别的张不动', mem.has(key(0, A, 3)) && mem.has(key(0, A, 3).replace('.jpg', '-t.jpg')));
  r = await R({ post: P3, idx: 0, action: 'remove' }); T('已拿掉的再拿掉 → 409，不再去碰桶', r.s === 409 && gone.length === 3, { s: r.s, gone: gone.length });
  K.deps.photos = null; await ph(PS, SA, 1, 8, 'blurred');
  r = await R({ post: PS, idx: 1, action: 'remove' }); T('没绑桶：拿掉仍成功，files_deleted:false', r.s === 200 && r.j.files_deleted === false, r);
  K.deps.photos = keep;
  r = await call('GET', '/admin/api/sideline/photos', { cookie: as.operator }); T('处理完的不再出现在待审列表', r.j.items.every(x => x.post !== P1 && x.post !== P3), r.j.items.map(x => x.post + x.idx));
  const log = (await q(`select action, target from admin_audit_log where target like 'sbphoto:%' order by id`)).rows;
  T('操作日志：每次处理都留痕（对象 sbphoto:<帖>:<序号>）', log.length >= 4 && log.every(x => /^sbphoto:[0-9a-f-]{36}:[0-2]$/.test(x.target)), log);
  await K.done();
} catch (e) { await K.done(e) }
