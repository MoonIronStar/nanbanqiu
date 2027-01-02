// 一月看球（#1006）接口：后台 GET /admin/api/watch/content · POST save / publish / rollback；前台 GET /api/watch/content。
//   库里的规则在 pg/watch_content；这里测接口层：权限、发布与退回前过内容校验（server/watch/content.mjs）、大文档能存、没登录能读。
import path from 'path'; import { createRequire } from 'module'; import { pathToFileURL } from 'url';
import { adminKit } from './admin_kit.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const K = await adminKit('admin_watch_content'), { T, call, as, q } = K;
try {
  const A = '/admin/api/watch/content';
  const P = (op, body, ck = as.operator) => call('POST', `${A}/${op}`, { body, cookie: ck });
  const get = async () => (await call('GET', A, { cookie: as.operator })).j;
  await K.guards('GET', A); await K.guards('POST', A + '/save', { doc: {}, base: 0 });

  await q(`create role nbq_api login in role nbq_user, nbq_service`);
  const { handleApi } = await import(pathToFileURL(path.join(K.dir, 'server/api/handler.mjs')));
  const { makeDb } = await import(pathToFileURL(path.join(K.dir, 'server/api/db.mjs')));
  const { host, port } = (await q(`select current_setting('unix_socket_directories') as host, current_setting('port')::int as port`)).rows[0];
  const db = makeDb(async () => { const cl = new pg.Client({ host: host.split(',')[0], port, user: 'nbq_api', database: 'nbq' }); await cl.connect(); return cl });
  const pub = async (qs = '') => { const r = await handleApi(new Request('https://x.test/api/watch/content' + qs), { db, contentTtlMs: 0 }); return { s: r.status, j: await r.json() } };   // 关掉实例内缓存（C5），发布后立刻读到；缓存本身在文件末尾单测

  const doc = { event: { id: 'ao27', start: '2027-01-11', mainStart: '2027-01-17', end: '2027-01-31' }, players: [{ key: 'zhe', name: '郑钦文' }], sessions: [], slots: [], matches: [], cards: [], polls: [], places: [] };
  let r = await pub(); T('还没发布：没登录能读，版本 0', r.s === 200 && r.j.version === 0, r);
  T('版本参数不合法 → 422', (await pub('?v=abc')).s === 422);
  r = await call('GET', A, { cookie: as.owner }); T('后台读：空草稿', r.s === 200 && r.j.draft.version === 0 && r.j.versions.length === 0, r);
  T('只读管理员 → 403', (await call('GET', A, { cookie: as.viewer })).s === 403);
  r = await P('save', { doc: { ...doc, players: [{ key: '郑' }] }, base: 0 });
  T('草稿可以先存不完整的，同时告诉哪里不对', r.s === 200 && r.j.draft.has_draft && r.j.problems.some(x => x.includes('players[0].key')), r);
  r = await P('publish', { note: '首版', base: 0 });
  T('有错不能发布 → 422，带哪里不对', r.s === 422 && r.j.problems?.some(x => x.includes('players[0].key')) && (await get()).draft.version === 0, r);
  const big = { ...doc, guide: ['看球指南'.repeat(5000)] };
  r = await P('save', { doc: big, base: 0 }); T('几十 KB 的文档能存', r.s === 200 && r.j.problems.length === 0, r.s);
  r = await P('publish', { note: '首版', base: 0 }); T('发布 → 版本 1', r.s === 200 && r.j.version === 1, r);
  r = await pub(); T('前台读到', r.j.version === 1 && r.j.doc.players[0].key === 'zhe', r.j.version);
  r = await pub('?v=1'); T('版本没变只回 same', r.j.same === true && !r.j.doc, r.j);
  r = await P('save', { doc, base: 0 }); T('旧版本号 → 409', r.s === 409 && r.j.error === 'admin_config_stale', r);
  await P('save', { doc, base: 1 }); await P('publish', { note: '二版', base: 1 });
  r = await P('rollback', { version: 1, base: 2 }); T('退回 v1 → 版本 3', r.s === 200 && r.j.version === 3, r);
  T('版本列表', (await get()).versions.map(v => v.version).join() === '3,2,1');
  r = await P('rollback', { version: 99, base: 3 }); T('退回不存在的版本 → 404', r.s === 404, r);
  await q(`update watch_content set doc = jsonb_set(doc, '{players}', '[{"key":"BAD"}]') where version = 2`);
  r = await P('rollback', { version: 2, base: 3 }); T('旧版过不了现在的校验 → 不让退', r.s === 422 && r.j.problems.length > 0, r);
  for (const [op, b] of [['save', { doc: 'x', base: 0 }], ['save', { doc, base: '3' }], ['publish', { note: '', base: 3 }], ['rollback', { version: 'v1', base: 3 }]])
    T('参数不合法 → 422 ' + op, (await P(op, b)).s === 422);
  for (const [op, b] of [['save', { doc }], ['publish', { note: '超界' }], ['rollback', { version: 1 }]]) {
    r = await P(op, { ...b, base: 2 ** 31 }); T('版本号超出数据库整数范围 → 422 ' + op, r.s === 422, r);
  }
  // C5 内容接口短时缓存：内容人人一样，实例内按 ?v= 缓存；同一份 db 在缓存期内只查一次库，过期才读到新版本；出错不缓存
  let hits = 0, fail = false; const cdb = { asUser: (u, fn) => { hits++; if (fail) return Promise.reject(Object.assign(new Error('x'), { code: 'ECONNREFUSED' })); return db.asUser(u, fn) } };
  const cget = async (qs = '', ttl = 60000) => { const r = await handleApi(new Request('https://x.test/api/watch/content' + qs), { db: cdb, contentTtlMs: ttl }); return { s: r.status, j: await r.json(), cc: r.headers.get('cache-control') } };
  const v0 = (await pub()).j.version;
  r = await cget(); const r2 = await cget();
  T('缓存：连读两次只查一次库，内容一样，可以被浏览器缓存', hits === 1 && r.j.version === v0 && r2.j.version === v0 && /public, max-age=60/.test(r.cc), { hits, cc: r.cc });
  await cget('?v=' + v0); T('缓存：?v= 不同的值分开缓存', hits === 2 && (await cget('?v=' + v0)).j.same === true && hits === 2, hits);
  T('缓存：?v= 不合法仍是 422、不查库', (await cget('?v=abc')).s === 422 && hits === 2, hits);
  await P('save', { doc, base: v0 }); await P('publish', { note: '缓存测试', base: v0 });
  T('缓存期内：仍是旧版本（不查库）', (await cget()).j.version === v0 && hits === 2, hits);
  await new Promise(x => setTimeout(x, 30));
  r = await cget('', 20); T('过期后：读到新版本', r.j.version === v0 + 1 && hits === 3 && /max-age=1\b/.test(r.cc), { v: r.j.version, hits, cc: r.cc });
  fail = true; await new Promise(x => setTimeout(x, 30)); r = await cget('', 20); fail = false;
  T('库出错：503，不把错误缓存下来', r.s === 503 && (await cget('', 20)).j.version === v0 + 1, r);
  T('关掉缓存（ttl 0）：每次查库、不带 public', await (async () => { const h = hits; const x = await cget('', 0); await cget('', 0); return hits === h + 2 && !/public/.test(x.cc) })());
  const dflt = async (qs = '') => { const r = await handleApi(new Request('https://x.test/api/watch/content' + qs), { db: ddb }); await r.json(); return r.headers.get('cache-control') };
  let dh = 0; const ddb = { asUser: (u, fn) => { dh++; return db.asUser(u, fn) } };
  T('默认缓存 15 秒（生产没传 ttl 时缓存是开着的）', /public, max-age=15\b/.test(await dflt()) && (await dflt(), dh === 1), dh);
  for (let i = 1; i < 16; i++) await dflt('?v=' + i);
  await dflt(); T('缓存最多 16 个键：满 16 个时第一个还在', dh === 16, dh);
  await dflt('?v=999'); await dflt(); T('第 17 个键进来清空整表：第一个要重查', dh === 18, dh);
  await K.done();
} catch (e) { await K.done(e) }
