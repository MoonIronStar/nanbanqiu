// 现场墙（ADR 0035）：看球帖配图、先审后发、双人举报隐藏、开关、旧帖子接口不含墙帖。走真实 handleApi。
import { setup } from '../lib/watch_wall_lib.mjs';
const { T, done, call, admin, token, sw, path: DIR, loadSchema, c } = await setup();
try {
  const again = loadSchema(c, 'nbq', DIR + '/server/migrations/20270117_watch_wall.sql'); T('迁移可以重复运行', !again.length, again.slice(0, 3));
  const A = await token('a'), B = await token('b'), D = await token('d');
  const ph = (who, n) => [{ key: `sb/${who}/wallphoto${n}.jpg`, w: 1200, h: 1600 }];
  const post = (t, who, body) => call('POST', '/api/watch/posts', t.tok, { wall: true, text: '', photos: ph(t.uid, who), ...body });
  let r = await post(A, 'a1');
  T('没过审过照片：发得出、标记审核中', r.s === 200 && r.j.held === true, r);
  const id = r.j.id;
  const rv = async p => (await admin.query('select review, flagged_by from sb_photos where post_id=$1', [p])).rows[0];
  T('照片打码进审核队列', JSON.stringify(await rv(id)) === JSON.stringify({ review: 'blurred', flagged_by: 'auto' }), await rv(id));
  T('旧帖子接口不含墙帖', !(await call('GET', '/api/watch/posts', null)).j.posts.some(x => x.id === id));
  await admin.query(`update sb_photos set review='ok' where post_id=$1`, [id]);
  r = await post(A, 'a2', { text: '看台', spot: 'stand', lat: -37.8216, lng: 144.9786 });
  T('过审过照片的老号直接公开；园区坐标 = 在现场', r.s === 200 && r.j.held === false && r.j.onsite === true, r);
  const id2 = r.j.id, w = (await admin.query('select wall, spot, onsite, taken_early from watch_post where post_id=$1', [id2])).rows[0];
  T('只存是 / 否和位置类别', w.wall && w.spot === 'stand' && w.onsite === true && w.taken_early === false && !JSON.stringify((await admin.query('select * from watch_post where post_id=$1', [id2])).rows).includes('144.97'), w);
  T('远处坐标 = 不在现场', (await post(A, 'a3', { lat: -37.9, lng: 145 })).j.onsite === false);
  T('早些时候拍的不给现场', (await post(A, 'a4', { lat: -37.8216, lng: 144.9786, taken_early: true })).j.onsite === false);
  await admin.query(`update users set created_at = now() where auth_id=$1`, [B.auth]);
  await admin.query(`insert into sb_posts(id, user_id, city, body) values ('0b000000-0000-4000-8000-000000000001', $1, 'melb', 'x')`, [B.uid]);
  await admin.query(`insert into sb_photos(post_id, idx, storage_key) values ('0b000000-0000-4000-8000-000000000001', 0, $1)`, [`sb/${B.uid}/oldphoto1.jpg`]);
  T('注册不满 24 小时仍先审', (await post(B, 'b1')).j.held === true);
  T('墙帖没照片 422', (await call('POST', '/api/watch/posts', A.tok, { wall: true, text: 'x' })).s === 422);
  T('普通看球帖带图 422', (await call('POST', '/api/watch/posts', A.tok, { text: 'x', photos: ph(A.uid, 'a9') })).s === 422);
  T('别人的照片键 422', (await call('POST', '/api/watch/posts', A.tok, { wall: true, text: '', photos: ph(B.uid, 'x1') })).s === 422);
  T('位置类别不认识 422', (await post(A, 'a5', { spot: 'roof' })).s === 422);
  const report = t => call('POST', '/api/reports', t.tok, { target_type: 'sb_post', target_id: id2, reason: 'harass', via: 'sideline' });
  const status = async () => (await admin.query('select status from sb_posts where id=$1', [id2])).rows[0].status;
  r = await report(B); T('一个账号举报：还在', r.s === 200 && await status() === 'visible', [r, await status()]);
  r = await report(D); T('两个账号举报：整条隐藏', await status() === 'hidden', [r, await status()]);
  await sw('off_ao_wall', true);
  r = await post(A, 'a6'); T('off_ao_wall 开：发墙帖 403', r.s === 403 && r.j.error === 'watch_off', r);
  T('off_ao_wall 开：普通看球帖照发', (await call('POST', '/api/watch/posts', A.tok, { text: '聊聊' })).s === 200);
} catch (e) { T('异常 ' + (e.stack || e).toString().slice(0, 600), false) }
await done('watch_wall');
