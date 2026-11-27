// ADR 0022 第 2 步：球场别名表 + 两家改名迁移 + /api/venues 下发 aliases。真 PostgreSQL（含 PostGIS）。
// 覆盖：迁移可重复执行 · 改名只动旧名、不覆盖手工改过的 · 种子别名挂对球场 · 约束（小写唯一 / 长度 / kind / status / source / 级联删除）
//       · 权限（前台角色读不到，service 只读）· 接口只下发 approved、字段形状 {t,k}、没有别名的球场给 []、匿名可读。
import fs from 'fs'; import { createRequire } from 'module'; import path from 'path'; import { fileURLToPath } from 'url';
import { startCluster, loadSchema } from './cluster.mjs';
const require = createRequire(import.meta.url); const pg = require('pg');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
const { handleApi } = await import(path.join(DIR, 'server/api/handler.mjs')), { makeVerifier } = await import(path.join(DIR, 'server/api/jwt.mjs')), { makeDb } = await import(path.join(DIR, 'server/api/db.mjs'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
const MIG = path.join(DIR, 'server/migrations/20261202_venue_aliases.sql'), SEED = path.join(DIR, 'server/seed/venues_seed.sql');
const OLD_NTC = 'Melbourne Park Tennis Centre', NEW_NTC = 'National Tennis Centre (Tennis World)', OLD_TW = 'Tennis World Melbourne Olympic Park', NEW_TW = 'Tennis World Melbourne Olympic Park (NTC)';
const c = startCluster(); let admin;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  const e1 = loadSchema(c, 'nbq', SEED); T('球场种子导入无错误', !e1.length, e1.slice(0, 3));
  admin = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 2 });
  await admin.query(`create role nbq_api login in role nbq_user, nbq_service`);
  const one = async (sql, a) => (await admin.query(sql, a)).rows[0], n = async (sql, a) => +(await one(sql, a)).n;
  const ntc = (await one(`select id from venues where short_name = 'NTC' and suburb = 'Melbourne CBD'`)).id, tw = (await one(`select id from venues where short_name = 'Tennis World' and suburb = 'Melbourne CBD'`)).id;

  // ---------- 迁移 ----------
  T('表在 schema.sql 里，种子导入前执行的迁移没有球场可挂 → 0 条别名（不报错）', await n('select count(*) n from venue_aliases') === 0);
  const m1 = loadSchema(c, 'nbq', MIG); T('迁移单独执行（球场已存在）无错误', !m1.length, m1.slice(0, 3));
  const rows = (await admin.query(`select alias, kind, status, source from venue_aliases where venue_id = $1 order by alias`, [ntc])).rows;
  T('NTC 得到 4 条种子别名，都是 approved / seed', rows.length === 4 && rows.every(r => r.status === 'approved' && r.source === 'seed'), rows);
  T('别名内容：曾用名两条、另一种写法一条、中文名一条', JSON.stringify(rows.map(r => r.alias + '|' + r.kind).sort()) === JSON.stringify(['Melbourne Park Tennis Centre (NTC)|former', 'Melbourne Park Tennis Centre|former', 'National Tennis Centre|alias', '国家网球中心|zh'].sort()), rows);
  T('别名只挂在 NTC 上，别的球场没有', await n('select count(*) n from venue_aliases where venue_id <> $1', [ntc]) === 0);
  const m2 = loadSchema(c, 'nbq', MIG); T('迁移再执行一次无错误', !m2.length, m2.slice(0, 3));
  T('再执行一次别名数不变（不重复）', await n('select count(*) n from venue_aliases') === 4);
  T('schema_migrations 记了这一版（且只有一行）', await n(`select count(*) n from schema_migrations where version = '20261202_venue_aliases'`) === 1);

  // ---------- 改名 ----------
  T('种子里两家已经是新名字（前台数据源已改）', (await one('select name from venues where id = $1', [ntc])).name === NEW_NTC && (await one('select name from venues where id = $1', [tw])).name === NEW_TW);
  await admin.query(`update venues set name = $2 where id = $1`, [ntc, OLD_NTC]); await admin.query(`update venues set name = $2 where id = $1`, [tw, OLD_TW]);
  const m3 = loadSchema(c, 'nbq', MIG); T('线上现状（旧名）上执行迁移无错误', !m3.length, m3.slice(0, 3));
  T('旧名 → 新名：NTC 官方名', (await one('select name from venues where id = $1', [ntc])).name === NEW_NTC);
  T('旧名 → 新名：Tennis World 加 (NTC) 后缀', (await one('select name from venues where id = $1', [tw])).name === NEW_TW);
  loadSchema(c, 'nbq', MIG);
  T('改名幂等：再执行不会再追加 (NTC)', (await one('select name from venues where id = $1', [tw])).name === NEW_TW && (await one('select name from venues where id = $1', [ntc])).name === NEW_NTC);
  await admin.query(`update venues set name = '后台手工改过的名字' where id = $1`, [tw]); loadSchema(c, 'nbq', MIG);
  T('后台手工改过的名字不会被迁移覆盖', (await one('select name from venues where id = $1', [tw])).name === '后台手工改过的名字');
  await admin.query(`update venues set name = $2 where id = $1`, [tw, NEW_TW]);

  // ---------- 约束 ----------
  const bad = async (sql, a) => { try { await admin.query(sql, a); return false } catch (e) { return e.code || true } };
  T('同一球场别名按小写 + 去空格唯一', await bad(`insert into venue_aliases(venue_id, alias) values ($1, '  national tennis centre ')`, [ntc]) === '23505');
  T('别的球场可以用同一个别名（歧义由前台排序处理，不在库里拦）', await bad(`insert into venue_aliases(venue_id, alias) values ($1, 'National Tennis Centre')`, [tw]) === false);
  await admin.query(`delete from venue_aliases where venue_id = $1 and source = 'admin'`, [tw]);
  T('别名不能是空白', await bad(`insert into venue_aliases(venue_id, alias) values ($1, '   ')`, [tw]) === '23514');
  T('别名最长 80 个字符', await bad(`insert into venue_aliases(venue_id, alias) values ($1, $2)`, [tw, 'x'.repeat(81)]) === '23514');
  T('kind 白名单', await bad(`insert into venue_aliases(venue_id, alias, kind) values ($1, 'a1', 'zzz')`, [tw]) === '23514');
  T('status 白名单', await bad(`insert into venue_aliases(venue_id, alias, status) values ($1, 'a2', 'zzz')`, [tw]) === '23514');
  T('source 白名单', await bad(`insert into venue_aliases(venue_id, alias, source) values ($1, 'a3', 'zzz')`, [tw]) === '23514');
  T('别名必须挂在存在的球场上', await bad(`insert into venue_aliases(venue_id, alias) values (gen_random_uuid(), 'a4')`) === '23503');

  // ---------- 权限 ----------
  const priv = async (role, p) => (await one(`select has_table_privilege($1, 'venue_aliases', $2) as ok`, [role, p])).ok;
  T('前台角色（nbq_user / nbq_viewer / nbq_admin / anon / authenticated）读不到这张表', !(await priv('nbq_user', 'select') || await priv('nbq_viewer', 'select') || await priv('nbq_admin', 'select') || await priv('anon', 'select') || await priv('authenticated', 'select')));
  T('nbq_service 只能读，不能写', await priv('nbq_service', 'select') && !(await priv('nbq_service', 'insert') || await priv('nbq_service', 'update') || await priv('nbq_service', 'delete')));
  T('表开了行级安全', (await one(`select relrowsecurity as r from pg_class where relname = 'venue_aliases'`)).r === true);

  // ---------- 接口 ----------
  const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const jwk = { ...(await crypto.subtle.exportKey('jwk', kp.publicKey)), alg: 'ES256', kid: 'k1' };
  const verify = makeVerifier({ url: 'https://t.supabase.co', fetch: async () => ({ ok: true, json: async () => ({ keys: [jwk] }) }) });
  const deps = { verify, db: makeDb(async () => { const cl = new pg.Client({ host: c.host, port: c.port, user: 'nbq_api', database: 'nbq' }); await cl.connect(); return cl }) };
  const get = async () => { const r = await handleApi(new Request('https://x.test/api/venues'), deps); return { s: r.status, j: await r.json(), h: r.headers } };
  await admin.query(`insert into venue_aliases(venue_id, alias, kind, status, source) values ($1, '待审核的叫法', 'alias', 'pending', 'suggested'), ($1, '被拒的叫法', 'alias', 'rejected', 'suggested'), ($1, '后台加的叫法', 'zh', 'approved', 'admin')`, [tw]);
  let r = await get(); const V = Object.fromEntries(r.j.venues.map(v => [v.id, v]));
  T('匿名读 /api/venues → 200，带 5 分钟缓存头', r.s === 200 && /max-age=300/.test(r.h.get('Cache-Control') || ''), r.s);
  T('每个球场都有 aliases 数组（没有别名的是 []）', r.j.venues.length > 250 && r.j.venues.every(v => Array.isArray(v.aliases)));
  T('NTC 下发 4 条：{t, k} 形状，种子别名都在', V[ntc].aliases.length === 4 && V[ntc].aliases.every(a => typeof a.t === 'string' && ['former', 'alias', 'zh'].includes(a.k) && Object.keys(a).length === 2) && V[ntc].aliases.some(a => a.t === '国家网球中心' && a.k === 'zh'), V[ntc].aliases);
  T('只下发 approved：待审核 / 被拒的不出现，后台加的 approved 出现', JSON.stringify(V[tw].aliases.map(a => a.t)) === JSON.stringify(['后台加的叫法']) && V[tw].aliases[0].k === 'zh', V[tw].aliases);
  T('接口里两家的名字：NTC 官方名 / Tennis World (NTC)', V[ntc].name === NEW_NTC && V[tw].name === NEW_TW, [V[ntc].name, V[tw].name]);
  T('没有别名的球场给空数组', r.j.venues.filter(v => v.id !== ntc && v.id !== tw).every(v => v.aliases.length === 0));
  T('原有字段都还在（只加不改，ADR 0013）', ['id', 'name', 'short_name', 'suburb', 'surfaces', 'courts', 'lights', 'indoor', 'booking_url', 'lat', 'lng'].every(k => k in V[ntc]));
  await admin.query(`update venue_aliases set status = 'rejected' where venue_id = $1 and alias = '后台加的叫法'`, [tw]);
  r = await get(); T('把 approved 改成 rejected 后立刻不再下发', r.j.venues.find(v => v.id === tw).aliases.length === 0);
  await admin.query(`update venues set status = 'hidden' where id = $1`, [tw]); r = await get();
  T('球场下线后连同别名一起不对外', !r.j.venues.some(v => v.id === tw));
  await admin.query(`delete from venues where id = $1`, [tw]);
  T('删球场时别名跟着删（级联）', await n('select count(*) n from venue_aliases where venue_id = $1', [tw]) === 0);
} catch (e) { fail++; console.log('FAIL 异常', e.stack || e.message) }
finally { try { await admin?.end() } catch (_) { } c.stop() }
console.log(`venue_aliases: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
