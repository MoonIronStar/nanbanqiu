// 现场墙读接口（ADR 0035）：列表只出过审照片、自己待审可见、筛选、分页、head 缓存、开关。
import { setup } from '../lib/watch_wall_lib.mjs';
const { T, done, call, admin, token, sw, c, deps } = await setup({ headTtlMs: 0, photoKey: 'k'.repeat(32) });
try {
  const A = await token('a'), B = await token('b');
  await sw('off_ao_wall', false);
  const post = async (t, n, body = {}) => (await call('POST', '/api/watch/posts', t.tok, { wall: true, text: '第' + n, photos: [{ key: `sb/${t.uid}/wallphoto${n}.jpg`, w: 900, h: 1200 }], ...body })).j;
  const ok = id => admin.query(`update sb_photos set review='ok', reviewed_at=now() where post_id=$1`, [id]);
  const head = async () => (await call('GET', '/api/watch/wall/head', null)).j;
  const list = async (t, qs = '') => (await call('GET', '/api/watch/wall' + qs, t && t.tok)).j;
  T('空墙', (await list(null)).posts.length === 0 && (await head()).today === 0);
  const p1 = (await post(A, 1)).id;
  T('待审：别人看不到，自己看得到（只有极小图）', (await list(B)).posts.length === 0 && (await list(A)).posts[0]?.photos[0].state === 'blurred' && !(await list(A)).posts[0].photos[0].url);
  const h0 = await head();
  await ok(p1);
  const h1 = await head();
  T('过审后 head 变化', h0.v !== h1.v && h1.today === 1, [h0, h1]);
  const p2 = (await post(A, 2, { spot: 'stand', lat: -37.8216, lng: 144.9786 })).id;
  let r = await list(null);
  T('匿名能看、带地址和位置字段、不带坐标', r.posts.length === 2 && r.posts[0].id === p2 && r.posts[0].onsite === true && r.posts[0].spot === 'stand' && r.posts[0].photos[0].url && r.profiles[A.uid] && !JSON.stringify(r).includes('144.9'), r);
  T('筛「现场」', (await list(null, '?filter=on')).posts.map(x => x.id).join() === p2);
  T('筛「场外」', (await list(null, '?filter=off')).posts.map(x => x.id).join() === p1);
  T('filter 不合法 422', (await call('GET', '/api/watch/wall?filter=x', null)).s === 422);
  r = await list(null, '?limit=1'); const r2 = await list(null, '?limit=1&cursor=' + encodeURIComponent(r.next));
  T('游标分页不重复', r.posts[0].id === p2 && r2.posts[0].id === p1 && !r2.next, [r.next, r2.posts.length]);
  await admin.query(`update sb_photos set review='blurred' where post_id=$1`, [p2]);
  T('打码后从别人的墙上撤下', (await list(B)).posts.map(x => x.id).join() === p1);
  T('head 缓存头', (await call('GET', '/api/watch/wall/head', null)).h.get('Cache-Control') === 'public, max-age=10');
  // 全链路（方案 §7）：B 举报 → 墙上立刻没了（打码）→ 后台放行 → 回来
  { const p3 = (await post(A, 3)).id;
    await admin.query(`update sb_photos set review='ok' where post_id=$1`, [p3]);   // 老号先发后审：ok 但还没人审过（reviewed_at 空），举报才会自动打码
    const before = (await list(null)).posts.some(x => x.id === p3);
    const rp = await call('POST', '/api/reports', B.tok, { target_type: 'sb_post', target_id: p3, reason: 'photo', via: 'sideline' });
    const gone = !(await list(null)).posts.some(x => x.id === p3) && !(await list(B)).posts.some(x => x.id === p3);
    await ok(p3);
    const back = (await list(null)).posts.some(x => x.id === p3);
    const D = await token('d'); await call('POST', '/api/reports', D.tok, { target_type: 'sb_post', target_id: p3, reason: 'photo', via: 'sideline' });
    T('全链路：别人看到 → 举报后立刻从墙上撤下 → 后台放行后回来', before && rp.s < 300 && gone && back, [before, rp.s, gone, back]);
    T('全链路：后台放行过的照片，再有人举报不再自动打码（第二个人举报转为整条隐藏，后台可恢复）', !(await list(null)).posts.some(x => x.id === p3) && (await admin.query(`select status from sb_posts where id=$1`, [p3])).rows[0].status === 'hidden' && (await admin.query(`select review from sb_photos where post_id=$1`, [p3])).rows[0].review === 'ok'); }
  // 压测替身（方案 §7「head 500 并发，库约每 10 秒查一次」）：同一实例 500 个同时请求只查一次库、结果一致
  { const db0 = deps.db; let n = 0; delete deps.headTtlMs; deps.switchesTtlMs = 60000; await call('GET', '/api/watch/wall/head', null);   // head 用线上默认缓存（不写死秒数，默认值被改小这条会红）；开关读数也按线上一样缓存（不然 500 个请求各开一条连接查开关）
    deps.db = { ...db0, asUser: (uid, fn) => db0.asUser(uid, q => fn(async (...a) => { if (/watch_wall_gate/.test(String(a[0]))) n++; return q(...a) })) };   // 换一个库对象 = 实例内缓存从空开始
    const rs = await Promise.all(Array.from({ length: 500 }, () => call('GET', '/api/watch/wall/head', null)));
    const again = await call('GET', '/api/watch/wall/head', null);
    deps.db = db0; deps.headTtlMs = 0; deps.switchesTtlMs = 0;
    T('head：500 个同时请求只查一次库，结果一样；10 秒内再来也不查', n === 1 && rs.every(r => r.s === 200 && JSON.stringify(r.j) === JSON.stringify(rs[0].j)) && again.s === 200, { n, s: [...new Set(rs.map(r => r.s))] }); }
  await sw('off_ao_wall', true);
  T('开关开：列表与 head 403', (await call('GET', '/api/watch/wall', null)).s === 403 && (await call('GET', '/api/watch/wall/head', null)).s === 403);
  T('开关开：两个详情接口也读不到墙帖', (await call('GET', '/api/watch/posts/' + p1, null)).s === 403 && (await call('GET', '/api/sideline/posts/' + p1, null)).s === 403);
  T('开关开：墙帖不能回复、不能送球', (await call('POST', '/api/sideline/posts/' + p1 + '/replies', B.tok, { body: 'x' })).s === 403 && (await call('PUT', '/api/sideline/posts/' + p1 + '/ball', B.tok)).s === 403);
} catch (e) { T('异常 ' + (e.stack || e).toString().slice(0, 600), false) }
await done('watch_wall_api');
