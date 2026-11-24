// 删帖同步删图（#393 P6a，隐私清单「删帖后 1 小时内删文件」）：DELETE /api/sideline/posts/:id 库里软删成功后，R2 里这条帖子的原图 / -t / -b 都要没了。
//   假的库（按 SQL 返回这条帖子的键、可预设 api_sb_delete 报错）+ 假的 R2。库里的软删规则由 tests/pg/sb_api 在真库上测；这里管接线：先读键、成功才删、失败不删、删图失败不拖累删帖。
import path from 'path'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.argv[2] || process.env.NBQ_DIR || path.join(HERE, '..', '..');
const { handleApi } = await import(path.join(DIR, 'server/api/handler.mjs'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };

const UID = '00000000-0000-4000-8000-000000000001', PID = '00000000-0000-4000-8000-0000000000b1';
const A = 'AbCdEfGhIjKlMnOp', B = 'QrStUvWxYz012345', C = 'ZzZzZzZzZzZzZzZz';
const K = (n, v = '') => `sb/${UID}/${n}${v}.jpg`, ALL = n => [K(n), K(n, '-t'), K(n, '-b')];

const mk = ({ keys = [K(A), K(B)], fail = null, delFail = false, photos = true, seed = [...ALL(A), ...ALL(B), ...ALL(C)] } = {}) => {
  const log = [], objs = new Map(seed.map(k => [k, new Uint8Array([1])]));
  const bucket = { async delete(ks) { if (delFail) throw new Error('r2 down'); for (const k of [].concat(ks)) objs.delete(k) } };
  const run = async (role, uid, fn) => { const q = async (sql, args) => { log.push({ role, uid, sql, args });
      if (/app_switches_get/.test(sql)) return { rows: [{ s: {} }] }; if (/from users where auth_id/.test(sql)) return { rows: [{ id: UID }] };
      if (/from sb_photos where post_id/.test(sql)) return { rows: keys.map(storage_key => ({ storage_key })) };
      if (/api_sb_delete/.test(sql)) { if (fail) throw fail; return { rows: [{}] } }
      throw new Error('没预料到的 SQL：' + sql.slice(0, 60)) }; return fn(q) };
  const deps = { verify: async () => ({ ok: true, sub: 'auth-1', claims: {} }), db: { asService: fn => run('nbq_service', null, fn), asUser: (uid, fn) => run('nbq_user', uid, fn), configured: true },
    photos: photos ? { del: ks => bucket.delete(ks) } : null };
  return { log, objs, deps };
};
const del = async (m, id = PID, tok = 't') => { const r = await handleApi(new Request('https://x.test/api/sideline/posts/' + id, { method: 'DELETE', headers: tok ? { Authorization: 'Bearer ' + tok } : {} }), m.deps);
  let j = null; try { j = await r.clone().json() } catch (_) { } return { s: r.status, j } };

let m = mk(), r = await del(m);
T('删帖成功 → 200 ok', r.s === 200 && r.j.ok === true, r);
T('这条帖子两张图的 6 个对象（原图 / -t / -b）都删了', ![...ALL(A), ...ALL(B)].some(k => m.objs.has(k)), [...m.objs.keys()]);
T('别的帖子的图一张没动', ALL(C).every(k => m.objs.has(k)) && m.objs.size === 3, [...m.objs.keys()]);
T('先读键、后软删（键必须在删之前读）', m.log.findIndex(x => /from sb_photos/.test(x.sql)) < m.log.findIndex(x => /api_sb_delete/.test(x.sql)) && m.log.findIndex(x => /from sb_photos/.test(x.sql)) >= 0);

m = mk({ fail: Object.assign(new Error('not_found'), { code: 'P0001', message: 'not_found' }) }); r = await del(m);
T('库里没删成（不是本人的帖子 / 已删）→ 不是 200，一个对象都不删', r.s !== 200 && m.objs.size === 9, { s: r.s, n: m.objs.size });

m = mk({ delFail: true }); r = await del(m);
T('R2 删除失败 → 删帖照样 200（漏网的交给孤儿清理）', r.s === 200 && r.j.ok === true, r);

m = mk({ photos: false }); r = await del(m);
T('没配桶 → 删帖照样 200，不报错', r.s === 200, r);

m = mk({ keys: [] }); r = await del(m);
T('纯文字帖：200，不碰存储', r.s === 200 && m.objs.size === 9, { s: r.s, n: m.objs.size });

m = mk({ keys: ['sb/../../etc/passwd', `sb/${UID}/short.jpg`, `other/${UID}/${A}.jpg`, K(A)] }); r = await del(m);
T('库里记了不合本站格式的键 → 一律不碰，只删合格的那一条的三个档', r.s === 200 && ALL(A).every(k => !m.objs.has(k)) && m.objs.size === 6, { n: m.objs.size });

m = mk(); r = await del(m, PID, null);
T('没登录 → 401，什么都没删', r.s === 401 && m.objs.size === 9 && !m.log.some(x => /sb_photos/.test(x.sql)), r);

m = mk(); r = await del(m, 'not-a-uuid');
T('帖子 id 不是 UUID → 404，什么都没删', r.s === 404 && m.objs.size === 9, r);

console.log(`sb_photo_delete: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
