// 上线监控：接口抛出没预料到的错误（回 503）时记一笔到 client_errors（后台「系统状态 · 页面报错」能看见、会报警）。
// 只记路由名和错误码，不记请求内容；记不进去（数据库挂了）不能影响原来的回应。
import { handleApi } from '../../server/api/handler.mjs';
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x) : '')) };
console.error = () => { };
const run = async (svc, userErr) => { const logged = [];
  const q = async (sql, p) => { if (/api_city_waitlist/.test(sql)) throw Object.assign(new Error('secret detail'), { code: userErr }); if (/client_error_log/.test(sql)) logged.push(p); return { rows: [] } };
  let failed = false;   // 业务读取抛过之后，下一次 asService 就是记账
  const db = { asService: async fn => { if (failed && svc) return svc(); try { return await fn(q) } catch (e) { failed = true; throw e } } };
  const r = await handleApi(new Request('https://x.test/api/city-waitlist', { method: 'POST', body: JSON.stringify({ city: 'sydney', email: 'a@b.co' }), headers: { 'Content-Type': 'application/json' } }), { db });
  return { status: r.status, body: await r.json(), logged } };
const a = await run(null, 'XX000');
T('仍回 503 db_unavailable', a.status === 503 && a.body.error === 'db_unavailable', a);
T('记一笔：路由 + 错误码', a.logged.length === 1 && a.logged[0].join('|').includes('接口失败 POST /api/city-waitlist XX000'), a.logged);
T('不带错误原文', !JSON.stringify(a.logged).includes('secret'), a.logged);
const b = await run(async () => { throw new Error('db down') }, 'XX000');
T('记账本身失败：回应不变', b.status === 503 && b.body.error === 'db_unavailable', b);
const c = await run(() => new Promise(() => { }), 'XX000');
T('记账卡住：最多等 1 秒就回应', c.status === 503, c);
console.log(`api_fail_monitor: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
