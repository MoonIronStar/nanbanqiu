// 每日球局海报 PR 6：后台「每日海报」接口（GET /admin/api/digests · /digests/file）。真 PostgreSQL + 线上同一个角色 nbq_admin_api；R2 用假桶。
// 覆盖：权限（未登录 / 只读 / 限城市）· 列表字段（文件名不带路径、0 局没有图、每局当时 / 现在的空位）· 下载（只认登记过的 posters/ 键、不接受路径、
//       头部 / 缓存 / 附件）· 下载进操作日志、列表不进 · 没绑桶 503 · 输入校验。
import { adminKit } from './admin_kit.mjs';
const K = await adminKit('admin_digests'), { T, call, q, one } = K;
try {
  const op = K.as.operator, vw = K.as.viewer, sy = K.as.syd, ow = K.as.owner;
  const A = (await K.user('小A')).id, B = (await K.user('小B')).id;
  await q(`insert into suburbs(name,postcode,centroid) values ('Brighton','3186','POINT(145 -37.9)')`);
  const V = (await one(`insert into venues(name,short_name,suburb,postcode,location,surfaces,status,geo_source,city) values ('Glen Court','Glen','Brighton','3186','POINT(145 -37.9)'::geography,'{hard}','active','admin','melb') returning id`)).id;
  const mk = async (code, cap) => (await one(`insert into games(share_code,host_id,venue_id,starts_at,duration_min,game_type,capacity,utr_min,utr_max,status,visibility,city) values ($1,$2,$3,now()+interval '30 hours',90,'doubles',$4,3,6,'open','public','melb') returning id`, [code, A, V, cap])).id;
  const G1 = await mk('D00001', 4), G2 = await mk('D00002', 4);
  await q(`insert into game_participants(game_id,user_id,role,status,decided_at) values ($1,$2,'player','approved',now())`, [G1, B]);
  await q(`update games set status='cancelled', cancelled_at=now() where id=$1`, [G2]);
  const d1 = new Date(Date.now() + 86400e3).toISOString().slice(0, 10), d2 = new Date(Date.now() + 2 * 86400e3).toISOString().slice(0, 10);
  const snap = (games) => ({ city: 'melb', for_date: d1, games, game_count: games.length, spots_total: games.reduce((s, g) => s + g.spots_left, 0) });
  const keys = [`posters/melb/${d1}/timetable-dark.jpg`, `posters/melb/${d1}/timetable-paper.jpg`];
  await q(`insert into digests(city,for_date,snapshot,status,files,rendered_at,mailed_at) values ('melb',$1,$2,'mailed',$3,now(),now())`, [d1, JSON.stringify(snap([{ share_code: 'D00001', time: '07:30', venue: 'Glen', spots_left: 3 }, { share_code: 'D00002', time: '09:00', venue: 'Glen', spots_left: 4 }, { share_code: 'GONE00', time: '10:00', venue: 'Glen', spots_left: 2 }])), JSON.stringify(keys)]);
  // 0 局：清单里放的是快照键（不是 posters/），列表和下载都不应该当成图
  await q(`insert into digests(city,for_date,snapshot,status,files,mailed_at) values ('melb',$1,$2,'mailed',$3,now())`, [d2, JSON.stringify({ ...snap([]), for_date: d2 }), JSON.stringify([`snapshots/melb/${d2}.json`])]);
  await q(`insert into digests(city,for_date,snapshot) values ('syd',$1,$2)`, [d1, JSON.stringify({ city: 'syd', for_date: d1, games: [], game_count: 0, spots_total: 0 })]);

  const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]); const asked = [];
  K.deps.digests = { get: async k => { asked.push(k); return k === keys[0] || /\/week-[^/]+\/treasure_map-paper\.jpg$/.test(k) ? { body: bytes } : null } };
  const F = (p, cookie = op) => call('GET', `/admin/api/digests/file?${p}`, { cookie });

  let r = await call('GET', '/admin/api/digests'); T('列表：未登录 → 401', r.s === 401, r.s);
  r = await call('GET', '/admin/api/digests', { cookie: ow, headers: { 'X-NBQ-Admin': '' } }); T('列表：不带 X-NBQ-Admin → 403 csrf', r.s === 403 && r.j?.error === 'csrf', r);
  r = await call('GET', `/admin/api/digests/file?city=melb&date=${d1}&name=timetable-dark.jpg`); T('下载：未登录 → 401', r.s === 401, r.s);
  r = await call('GET', `/admin/api/digests/file?city=melb&date=${d1}&name=timetable-dark.jpg`, { cookie: ow, headers: { 'X-NBQ-Admin': '' } }); T('下载：不带 X-NBQ-Admin → 403 csrf（<img> 直连不行，必须页面脚本取）', r.s === 403 && r.j?.error === 'csrf' && asked.length === 0, r);
  r = await call('GET', '/admin/api/digests', { cookie: vw }); T('列表：只读角色 → 403', r.s === 403 && r.j.error === 'admin_forbidden', r);
  r = await F(`city=melb&date=${d1}&name=timetable-dark.jpg`, vw); T('下载：只读角色 → 403', r.s === 403, r.s);
  T('被拒绝的下载没碰桶', asked.length === 0, asked);

  r = await call('GET', '/admin/api/digests', { cookie: op }); T('列表：运营 → 200', r.s === 200 && Array.isArray(r.j.digests), r);
  const L = r.j.digests, m = L.find(x => x.city === 'melb' && x.for_date === d1), z = L.find(x => x.for_date === d2);
  T('按日期倒序，含两城', L.length === 3 && L[L.length - 1].for_date === d1 || L[0].for_date === d2, L.map(x => x.city + x.for_date));
  T('文件名只给最后一段（不泄露桶里的路径）', JSON.stringify(m.files) === '["timetable-dark.jpg","timetable-paper.jpg"]', m.files);
  T('0 局那天没有图（快照键不算图）', z.files.length === 0 && z.spots_total === 0 && z.status === 'mailed', z);
  T('每局当时 / 现在空位：有人加入少 1、已取消变 0、球局不在了变 0', JSON.stringify(m.games.map(g => [g.code, g.spots_then, g.spots_now])) === JSON.stringify([['D00001', 3, 2], ['D00002', 4, 0], ['GONE00', 2, 0]]), m.games);
  T('总空位取快照里的数', m.spots_total === 9, m.spots_total);
  T('列表不进操作日志', (await one(`select count(*)::int n from admin_audit_log where action='digest.view'`)).n === 0);
  r = await call('GET', '/admin/api/digests', { cookie: sy }); T('限悉尼的运营只看到悉尼', r.s === 200 && r.j.digests.every(x => x.city === 'syd') && r.j.digests.length === 1, r.j.digests?.map(x => x.city));

  // 下载
  r = await F(`city=melb&date=${d1}&name=timetable-dark.jpg`); T('下载 → 200，内容原样', r.s === 200 && r.text.length === 4 && asked[0] === keys[0], [r.s, asked]);
  T('头部：图片、不缓存、不嗅探、内联', r.h.get('Content-Type') === 'image/jpeg' && /no-store/.test(r.h.get('Cache-Control')) && r.h.get('X-Content-Type-Options') === 'nosniff' && /^inline/.test(r.h.get('Content-Disposition')), [...r.h]);
  r = await F(`city=melb&date=${d1}&name=timetable-dark.jpg&dl=1`); T('dl=1 → 附件下载，带文件名', /^attachment; filename="timetable-dark\.jpg"$/.test(r.h.get('Content-Disposition') || ''), r.h.get('Content-Disposition'));
  T('下载进操作日志（每次一行，带城市 / 日期 / 文件名）', (await one(`select count(*)::int n from admin_audit_log where action='digest.view' and target=$1`, [`digest:melb:${d1}/timetable-dark.jpg`])).n === 2);
  r = await F(`city=melb&date=${d1}&name=timetable-paper.jpg`); T('登记过但桶里没有 → 404', r.s === 404, r);
  r = await F(`city=melb&date=${d2}&name=${d2}.json`); T('快照键不能当图下载 → 404', r.s === 404 && asked.every(k => k.startsWith('posters/')), [r.s, asked]);
  r = await F(`city=melb&date=${d1}&name=nope.jpg`); T('没登记的文件名 → 404', r.s === 404, r.s);
  for (const bad of [`city=melb&date=${d1}&name=..%2F..%2Fsecret.jpg`, `city=melb&date=${d1}&name=a/b.jpg`, `city=melb&date=2026-1-1&name=a.jpg`, `city=ME&date=${d1}&name=a.jpg`, `city=melb&date=${d1}`, `city=melb&date=${d1}&name=${'a'.repeat(81)}`]) {
    r = await F(bad); T('输入不合规 → 422：' + bad.slice(0, 40), r.s === 422, r.s);
  }
  r = await F(`city=melb&date=${d1}&name=timetable-dark.jpg`, sy); T('限悉尼的运营下载墨尔本的图 → 403', r.s === 403, r.s);
  const n0 = asked.length; r = await F(`city=melb&date=${d1}&name=timetable-dark.jpg`, sy); T('越权没碰桶', asked.length === n0);
  // 每周球局海报（Issue #1485）：周行与日行同日期（周一）时按 kind 区分
  { const wk = `posters/melb/week-${d1}/treasure_map-paper.jpg`; asked.length = 0;
    await q(`insert into digests(city,kind,for_date,snapshot,status,files,rendered_at) values ('melb','week',$1,$2,'rendered',$3,now())`, [d1, JSON.stringify({ ...snap([{ share_code: 'D00001', time: '07:30', venue: 'Glen', spots_left: 3 }]), kind: 'week' }), JSON.stringify([wk])]);
    r = await call('GET', '/admin/api/digests', { cookie: op }); const w = r.j.digests.find(x => x.kind === 'week'), dd = r.j.digests.find(x => x.kind === 'day' && x.city === 'melb' && x.for_date === d1);
    T('列表带 kind：周行 week、日行 day，同日期并存', r.s === 200 && w && dd && w.for_date === d1 && JSON.stringify(w.files) === '["treasure_map-paper.jpg"]' && dd.files.length === 2, r.j.digests?.map(x => x.kind + x.for_date));
    r = await F(`city=melb&date=${d1}&kind=week&name=treasure_map-paper.jpg`); T('下载周版图（kind=week）→ 200，取的是周行的键', r.s === 200 && asked[0] === wk, [r.s, asked]);
    r = await F(`city=melb&date=${d1}&name=treasure_map-paper.jpg`); T('不带 kind = 日版：看不到周版的图 → 404', r.s === 404, r.s);
    r = await F(`city=melb&date=${d1}&kind=year&name=x.jpg`); T('kind 乱填 → 422（和别的参数不合规一致）', r.s === 422, r.s);
    T('周版下载的操作日志 target 带 week:', (await one(`select count(*)::int n from admin_audit_log where action='digest.view' and target=$1`, [`digest:melb:week:${d1}/treasure_map-paper.jpg`])).n === 1); }
  r = await call('POST', '/admin/api/digests', { body: {}, cookie: op }); T('POST → 405', r.s === 405, r.s);

  // 没绑桶
  const saved = K.deps.digests; delete K.deps.digests;
  r = await F(`city=melb&date=${d1}&name=timetable-dark.jpg`); T('没绑桶 → 503 digests_unavailable', r.s === 503 && r.j.error === 'digests_unavailable', r);
  r = await call('GET', '/admin/api/digests', { cookie: op }); T('没绑桶，列表照常', r.s === 200, r.s); K.deps.digests = saved;

  // 数据库函数本身：普通球友角色 / 只读角色碰不到
  const p = (await one(`select roles from admin_perms where action='digest.view'`)).roles;
  T('权限表：只有 owner / operator，不需要理由', JSON.stringify(p) === '["owner","operator"]' && !(await one(`select need_reason n from admin_perms where action='digest.view'`)).n, p);
  T('admin_digest_* 不给 nbq_user / nbq_viewer / public 执行', (await one(`select bool_or(has_function_privilege(r, f, 'execute')) b from unnest(array['nbq_user','nbq_viewer','nbq_service']) r, unnest(array['admin_digest_list(int)','admin_digest_file(text,date,text)','admin_digest_file_k(text,date,text,text)']) f`)).b === false);
  await K.done();
} catch (e) { await K.done(e) }
