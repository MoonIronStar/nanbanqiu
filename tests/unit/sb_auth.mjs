// 5g 前台接入 Supabase 登录：sbAuthMake（src/shared/script/0490-Supabase登录.js）在空沙盒里载入（不依赖页面），
//   用假的 fetch / 存储 / 时钟测：请求地址和内容、错误码归类、登录态保存、快过期自动续期、续期被拒清掉、断网保留、退出、资料缓存、没配置时不启用。
import fs from 'fs'; import vm from 'vm'; import path from 'path'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.argv[2] || process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x).slice(0, 600))) };
const src = fs.readFileSync(path.join(DIR, 'src/shared/script/0490-Supabase登录.js'), 'utf8');
// 只取纯逻辑部分（"页面接线"之前）放进空沙盒
const pure = src.slice(0, src.indexOf('/* ---- 页面接线'));
const ctx = vm.createContext({ JSON, String, Math, Date, Promise, Object }); vm.runInContext(pure + '\n;globalThis.__x={sbAuthMake,SB_PROF_KEYS,sbSmsPaused,SB_TXT}', ctx);
const { sbAuthMake, sbSmsPaused, SB_TXT } = ctx.__x;
T('纯逻辑部分在空沙盒里能载入', typeof sbAuthMake === 'function');
T('两端都拼进了登录模块，且在两端的登录页之前', ['pwa', 'web'].every(e => { const l = fs.readFileSync(path.join(DIR, `src/${e}.list`), 'utf8'); return l.includes('shared/script/0490-Supabase登录.js') && l.indexOf('0490-Supabase登录') < l.indexOf(`${e}/script/0260-`) }));
T('仓库里没有 service_role', !/service_role/.test(src.replace(/service_role 绝不能出现在这里/, '')));

const env = (cfg, replies) => {
  const calls = [], mem = {}; let t = 1_800_000_000_000;
  const fetch = async (u, o) => { calls.push({ u, o, body: JSON.parse(o.body) }); const r = replies.shift(); if (r === 'net') throw new Error('offline'); return { ok: r.s < 300, status: r.s, json: async () => r.d } };
  const io = { fetch, now: () => t, store: { get: k => mem[k] ?? null, set: (k, v) => { mem[k] = v }, del: k => { delete mem[k] } } };
  return { A: sbAuthMake(cfg, io), calls, mem, tick: s => { t += s * 1000 } };
};
const CFG = { url: 'https://abc.supabase.co/', key: 'sb_publishable_x' };
const OK = (extra = {}) => ({ s: 200, d: { access_token: 'AT', refresh_token: 'RT', expires_in: 3600, user: { id: 'u-1', phone: '61412345678' }, ...extra } });

let e = env({ url: '', key: '' }, []); T('没配置（url / key 为空）= 不启用', e.A.on() === false);
e = env({ url: 'https://a.supabase.co', key: '' }, []); T('只配了 url 没配 key = 不启用', e.A.on() === false);
e = env(CFG, []); T('配齐 = 启用', e.A.on() === true);

e = env(CFG, [{ s: 200, d: {} }]); let r = await e.A.send('+61412345678');
T('发码：POST /auth/v1/otp，带 apikey、手机号、create_user', r.ok && e.calls[0].u === 'https://abc.supabase.co/auth/v1/otp' && e.calls[0].o.method === 'POST' && e.calls[0].o.headers.apikey === CFG.key && e.calls[0].body.phone === '+61412345678' && e.calls[0].body.create_user === true, e.calls[0]);
T('发码：url 末尾的斜杠不会变成双斜杠', !e.calls[0].u.includes('co//'));
for (const [name, rep, code] of [
  ['发太快 → otp_too_fast', { s: 429, d: { error_code: 'over_sms_send_rate_limit' } }, 'otp_too_fast'],
  ['同号冷却（后端原文 For security purposes…after N seconds）→ otp_too_fast', { s: 429, d: { error_code: 'over_sms_send_rate_limit', msg: 'For security purposes, you can only request this after 48 seconds.' } }, 'otp_too_fast'],
  ['整个项目每小时短信额度用完（原文 SMS rate limit exceeded，同一个 error_code）→ sms_quota，不能说「60 秒后重试」（11-30 测试库实测）', { s: 429, d: { error_code: 'over_sms_send_rate_limit', msg: 'SMS rate limit exceeded' } }, 'sms_quota'],
  ['请求太多 → rate_limited', { s: 429, d: { error_code: 'over_request_rate_limit' } }, 'rate_limited'],
  ['短信服务商失败 → sms_failed', { s: 500, d: { error_code: 'sms_send_failed' } }, 'sms_failed'],
  ['号码不被接受（422）→ sms_failed，不显示成验证码错', { s: 422, d: { error_code: 'validation_failed' } }, 'sms_failed'],
  ['断网 → network', 'net', 'network']]) { e = env(CFG, [rep]); r = await e.A.send('+61412345678'); T('发码失败：' + name, !r.ok && r.code === code, r) }

e = env(CFG, [OK()]); r = await e.A.verify('+61412345678', 123456);
T('验码：POST /auth/v1/verify，type=sms，token 是字符串', r.ok && r.uid === 'u-1' && e.calls[0].u.endsWith('/auth/v1/verify') && e.calls[0].body.type === 'sms' && e.calls[0].body.token === '123456' && e.calls[0].body.phone === '+61412345678', e.calls[0]);
T('验码成功：登录态存在本机（含 refresh token）', e.A.session() && e.A.session().refresh_token === 'RT' && e.A.session().uid === 'u-1', e.A.session());
for (const [name, rep, code] of [['验证码错误 / 过期 → otp_wrong', { s: 403, d: { error_code: 'otp_expired' } }, 'otp_wrong'], ['400 无错误码 → otp_wrong', { s: 400, d: { msg: 'x' } }, 'otp_wrong'], ['429 → rate_limited', { s: 429, d: {} }, 'rate_limited'], ['被封禁用户 → account_banned', { s: 403, d: { error_code: 'user_banned' } }, 'account_banned'], ['返回里没有登录态 → unknown', { s: 200, d: {} }, 'unknown']]) {
  e = env(CFG, [rep]); r = await e.A.verify('+61412345678', '000000'); T('验码失败：' + name, !r.ok && r.code === code && e.A.session() === null, r) }

e = env(CFG, [OK()]); await e.A.verify('+61412345678', '1'); e.calls.length = 0;
let s = await e.A.fresh(); T('登录态没过期：直接用，不发请求', s && s.access_token === 'AT' && e.calls.length === 0);
const e2 = env(CFG, [OK(), OK({ access_token: 'AT2', refresh_token: 'RT2' })]); await e2.A.verify('+61412345678', '1'); e2.tick(3600 - 30);
s = await e2.A.fresh(); T('快过期（60 秒内）：用 refresh token 续期，换上新的两个 token', s && s.access_token === 'AT2' && e2.calls[1].u.endsWith('/auth/v1/token?grant_type=refresh_token') && e2.calls[1].body.refresh_token === 'RT', { s, c: e2.calls[1] });
T('续期后 uid 不丢', s.uid === 'u-1' && e2.A.session().refresh_token === 'RT2');
const e3 = env(CFG, [OK(), { s: 400, d: { error_code: 'refresh_token_not_found' } }]); await e3.A.verify('+61412345678', '1'); e3.tick(4000);
T('续期被拒（已在别处退出 / 被撤销）：清掉登录态，返回空', (await e3.A.fresh()) === null && e3.A.session() === null);
const e4 = env(CFG, [OK(), 'net']); await e4.A.verify('+61412345678', '1'); e4.tick(3600 - 30);
s = await e4.A.fresh(); T('快过期时断网：先保留，下次再试（还没真过期仍视为登录）', s && s.access_token === 'AT' && e4.A.session() !== null);
const e4b = env(CFG, []);
T('没登录过：fresh 返回空', (await e4b.A.fresh()) === null);

const e5 = env(CFG, [OK(), { s: 204, d: null }]); await e5.A.verify('+61412345678', '1'); await e5.A.logout();
T('退出：清本机登录态，并通知 Supabase（带 Bearer access token）', e5.A.session() === null && e5.calls[1].u.endsWith('/auth/v1/logout') && e5.calls[1].o.headers.Authorization === 'Bearer AT', e5.calls[1]);
const e6 = env(CFG, [OK(), 'net']); await e6.A.verify('+61412345678', '1'); await e6.A.logout();
T('退出时断网：本机照样清掉', e6.A.session() === null);

const e7 = env(CFG, []); e7.A.setProf('u-1', { name: '小明', last: 'W', ntrp: 3.5, home_club_ids: ['v1'], gender: null, adult_confirmed_at: 'x', terms_version: '1', privacy_version: '1', no: 99, blocked: new Set(), password: 'x' });
const pr = e7.A.prof('u-1'); T('资料缓存：只存资料字段（不存编号、屏蔽名单等演示内部字段）', pr.name === '小明' && pr.ntrp === 3.5 && pr.no === undefined && pr.blocked === undefined && pr.password === undefined, pr);
T('资料缓存：按用户分开，没有的返回空', e7.A.prof('u-2') === null && e7.A.prof(undefined) === null);
const eb = env(CFG, []); eb.mem.nbq_sb = '{坏的'; T('本机数据损坏：当作没登录，不报错', eb.A.session() === null);
// 刷新登录的健壮性（10-31：手机桌面应用隔一阵再打开要重新登录）
const ec = env(CFG, [OK(), OK({ access_token: 'AT2', refresh_token: 'RT2' })]); await ec.A.verify('+61412345678', '1'); ec.tick(7200);
const cc = await Promise.all([ec.A.fresh(), ec.A.fresh(), ec.A.fresh()]);
T('并发刷新只发一次请求，三个调用拿到同一份新令牌', ec.calls.length === 2 && cc.every(x => x && x.access_token === 'AT2') && ec.A.session().refresh_token === 'RT2', [ec.calls.length, cc]);
for (const st of [429, 500, 502, 503]) {
  const ex = env(CFG, [OK(), { s: st, d: {} }, OK({ access_token: 'AT3', refresh_token: 'RT3' })]); await ex.A.verify('+61412345678', '1'); ex.tick(7200);
  const a1 = await ex.A.fresh(); const kept = ex.A.session() !== null && ex.A.session().refresh_token === 'RT';
  const a2 = await ex.A.fresh();
  T(`刷新遇到 ${st}（限流 / 服务端临时出错）：不清登录，已过期先返回空，下次再试就能续上`, a1 === null && kept && a2 && a2.access_token === 'AT3', [a1, kept, a2]);
}
for (const st of [400, 401, 403]) { const ex = env(CFG, [OK(), { s: st, d: {} }]); await ex.A.verify('+61412345678', '1'); ex.tick(7200); T(`刷新被拒（${st}，令牌无效）：清掉登录`, (await ex.A.fresh()) === null && ex.A.session() === null) }
const en = env(CFG, [OK(), 'net', OK({ access_token: 'AT4', refresh_token: 'RT4' })]); await en.A.verify('+61412345678', '1'); en.tick(7200);
T('已过期时断网：返回空但保留登录，网络回来再试能续上', (await en.A.fresh()) === null && en.A.session() !== null && (await en.A.fresh()).access_token === 'AT4');
// 运行时开关 sms_paused（#49 PR②）：发码前读 /api/switches，开了就不发；读不到一律放行（不挡正常登录）
{ const mk = (rep) => { const calls = []; return { calls, io: { fetch: async (u, o) => { calls.push({ u, o }); if (rep === 'net') throw new Error('offline'); return { ok: rep.s < 300, status: rep.s, json: async () => { if (rep.bad) throw new Error('bad json'); return rep.d } } } } } };
  let m = mk({ s: 200, d: { switches: { register_paused: false, maintenance: false, sms_paused: true } } });
  T('开关：sms_paused 开 = 暂停（GET /api/switches，不缓存）', await sbSmsPaused(m.io) === true && m.calls[0].u === '/api/switches' && m.calls[0].o.method === 'GET' && m.calls[0].o.cache === 'no-store', m.calls);
  m = mk({ s: 200, d: { switches: { sms_paused: false } } }); T('开关：sms_paused 关 = 不暂停', await sbSmsPaused(m.io) === false);
  m = mk({ s: 200, d: { switches: { register_paused: true, maintenance: true } } }); T('开关：只开了别的开关，短信不受影响', await sbSmsPaused(m.io) === false);
  for (const [n, rep] of [['断网', 'net'], ['接口 500', { s: 500, d: {} }], ['返回不是 JSON', { s: 200, bad: true }], ['返回缺 switches', { s: 200, d: {} }], ['sms_paused 是字符串 "true"（不认）', { s: 200, d: { switches: { sms_paused: 'true' } } }]])
    T('开关：' + n + ' → 放行（不挡登录）', await sbSmsPaused(mk(rep).io) === false);
  T('开关：页面接线里发码前先读开关，再发（sbaSendThen）', /sbSmsPaused\([^)]*\)[^;]*\.then\(p=>p\?\{ok:false,code:'sms_paused'\}:SBA\.send\(/.test(src), src.slice(src.indexOf('function sbaSendThen'), src.indexOf('function sbaSendThen') + 300));
  T('开关：暂停时的提示文案有，且不是「验证码错」', typeof SB_TXT.sms_paused === 'string' && SB_TXT.sms_paused.includes('暂时停发')); }

// 登录交接（11-14）：用码换登录、之后由自家接口续期 / 退出（不再找 Supabase）
{ const tok = { access_token: 'OWN1', refresh_token: 'R'.repeat(43), expires_in: 3600, user: { id: 'u-9', phone: '61412345678' } };
  let e = env({ url: 'https://p.supabase.co', key: 'k' }, [{ s: 200, d: tok }]); let r = await e.A.redeem('C'.repeat(43));
  T('redeem：发到自家接口（相对路径、不带 Supabase 的 key），存成 own 登录', r.ok && r.uid === 'u-9' && e.calls[0].u === '/api/session/redeem' && e.calls[0].body.code === 'C'.repeat(43) && !e.calls[0].o.headers.apikey && e.A.session().own === true && e.A.session().access_token === 'OWN1', [r, e.calls[0]]);
  T('已经有登录：不再换（不发请求）', (await e.A.redeem('D'.repeat(43))).code === 'has_session' && e.calls.length === 1);
  // 续期走自家接口
  const ee = env({ url: 'https://p.supabase.co', key: 'k' }, [{ s: 200, d: tok }, { s: 200, d: { ...tok, access_token: 'OWN2' } }, { s: 401, d: { error: 'session_revoked' } }, { s: 200, d: {} }]);
  await ee.A.redeem('C'.repeat(43)); ee.tick(3590); let s = await ee.A.fresh();
  T('own 登录快过期：向 /api/session/refresh 续期，仍是 own', s && s.access_token === 'OWN2' && s.own === true && ee.calls[1].u === '/api/session/refresh' && ee.calls[1].body.refresh_token === tok.refresh_token, [s, ee.calls[1] && ee.calls[1].u]);
  ee.tick(3590); s = await ee.A.fresh();
  T('续期被拒（凭证撤销 / 账号封禁）：清掉登录', s === null && ee.A.session() === null);
  const e3 = env({ url: 'https://p.supabase.co', key: 'k' }, [{ s: 200, d: tok }, { s: 200, d: { ok: true } }]); await e3.A.redeem('C'.repeat(43)); await e3.A.logout();
  T('own 登录退出：告诉自家接口作废凭证，本机清掉', e3.calls[1].u === '/api/session/logout' && e3.calls[1].body.refresh_token === tok.refresh_token && e3.A.session() === null);
  const e4 = env({ url: 'https://p.supabase.co', key: 'k' }, ['net']); r = await e4.A.redeem('C'.repeat(43));
  T('换码时没连上：报 network（码没用掉，可以再试），不存登录', r.ok === false && r.code === 'network' && e4.A.session() === null);
  const e5 = env({ url: 'https://p.supabase.co', key: 'k' }, [{ s: 401, d: { error: 'handoff_invalid' } }]); r = await e5.A.redeem('C'.repeat(43));
  T('码不对 / 用过 / 过期：报 handoff_invalid，不存登录', r.code === 'handoff_invalid' && e5.A.session() === null) }

// ---- 多标签刷新锁（#732 2-6，ADR 0016 修订 2）：假认证服务端实现「刷新令牌轮换 + 10 秒重用宽限，超过就判重放、撤销整条会话」的真实语义 ----
//   两个「标签」= 两个 sbAuthMake 共用一份存储；B 的请求因弱网晚 12 秒才到服务端。无锁：B 拿旧令牌被判重放 → 整条会话撤销、两个标签都掉登录；
//   有锁：B 进锁后先重读存储，发现 A 已换好新令牌，不再刷新。io.lock 由页面接线在开关 NBQ_LOGINSAFE_ON 开着且浏览器有 Web Locks 时才传。
{
  const tabs = (withLock, lockImpl) => {
    const mem = {}; let t = 1_800_000_000_000, held = Promise.resolve(), locks = 0, calls = 0, release; const gate = new Promise(r => { release = r });
    const srv = { cur: 'RT0', prev: null, prevAt: 0, n: 0, revoked: false };   // 服务端：当前令牌、上一个令牌及其被换掉的时间
    const ok = () => ({ s: 200, d: { access_token: 'AT' + srv.n, refresh_token: srv.cur, expires_in: 3600, user: { id: 'u-1' } } });
    const handle = rt => { calls++;
      if (srv.revoked) return { s: 400, d: { error_code: 'refresh_token_not_found' } };
      if (rt === srv.cur) { srv.prev = rt; srv.prevAt = t; srv.cur = 'RT' + (++srv.n); return ok() }
      if (rt === srv.prev && t - srv.prevAt <= 10_000) return ok();   // 宽限内重用：给同一个新令牌
      srv.revoked = true; return { s: 400, d: { error_code: 'refresh_token_already_used' } } };   // 超过宽限：重放 → 撤销整条
    const mk = slow => sbAuthMake(CFG, { now: () => t, store: { get: k => mem[k] ?? null, set: (k, v) => { mem[k] = v }, del: k => { delete mem[k] } },
      fetch: async (u, o) => { if (slow) await gate; const r = handle(JSON.parse(o.body).refresh_token); return { ok: r.s < 300, status: r.s, json: async () => r.d } },
      ...(withLock ? { lock: lockImpl || (fn => { locks++; const run = held.then(() => fn()); held = run.catch(() => { }); return run }) } : {}) });
    mem.nbq_sb = JSON.stringify({ access_token: 'AT0', refresh_token: 'RT0', expires_at: Math.floor(t / 1000) + 20, uid: 'u-1', phone: '61412345678' });   // 20 秒后过期 → 都要刷新
    return { A: mk(false), B: mk(true), mem, srv, stat: () => ({ locks, calls }), late: () => { t += 12_000; release() } } };
  // 无锁：复现问题（先红的证据）
  let x = tabs(false); let pa = x.A.fresh(), pb = x.B.fresh(); await pa; x.late(); const [ra, rb] = [await pa, await pb];
  T('无锁（现状）：A 先刷新成功，B 的请求晚 12 秒才到 → 被判重放，整条会话撤销', ra && ra.access_token === 'AT1' && x.srv.revoked === true && rb === null && x.A.session() === null, { ra, rb, rev: x.srv.revoked });
  // 有锁：两个标签只刷新一次，都保持登录
  x = tabs(true); pa = x.A.fresh(); pb = x.B.fresh(); await pa; x.late(); const [la, lb] = [await pa, await pb];
  T('有锁：两个标签并发刷新只向服务端发 1 次，会话没被撤销', x.stat().calls === 1 && x.srv.revoked === false, x.stat());
  T('有锁：A、B 都拿到有效登录，且是同一个新令牌（B 进锁后重读了存储，没用旧令牌）', la && lb && la.refresh_token === 'RT1' && lb.refresh_token === 'RT1' && lb.access_token === 'AT1', { la, lb });
  T('有锁：存储里是新令牌，没被清', JSON.parse(x.mem.nbq_sb).refresh_token === 'RT1');
  // 没过期：快路径不进锁
  x = tabs(true); x.mem.nbq_sb = JSON.stringify({ access_token: 'AT0', refresh_token: 'RT0', expires_at: Math.floor(1_800_000_000_000 / 1000) + 3000, uid: 'u-1', phone: '' });
  T('有锁：登录态没过期时不进锁、不发请求（零额外开销）', (await x.B.fresh()).access_token === 'AT0' && x.stat().locks === 0 && x.stat().calls === 0);
  // 锁拿不到 / 超时（页面接线返回 undefined）：不清登录、不发请求，只要还没真过期就继续用
  x = tabs(true, async () => undefined); let r0 = await x.B.fresh();
  T('拿不到锁（超时）：不清登录、不刷新；还没真过期就继续用现有登录', r0 && r0.access_token === 'AT0' && x.stat().calls === 0 && !!x.mem.nbq_sb, { r0, st: x.stat() });
  x = tabs(true, async () => undefined); x.mem.nbq_sb = JSON.stringify({ ...JSON.parse(x.mem.nbq_sb), expires_at: Math.floor(1_800_000_000_000 / 1000) - 5 });
  T('拿不到锁且已真过期：返回空，但不删存储（下次打开再试，不白白掉登录）', (await x.B.fresh()) === null && !!x.mem.nbq_sb);
  // 锁里抛错：不把登录弄丢
  x = tabs(true, async () => { throw new Error('lock boom') });
  T('锁实现抛错：不抛给调用方、不清存储', (await x.B.fresh().catch(() => 'THROW')) !== 'THROW' && !!x.mem.nbq_sb);
  // own 会话（交接码签发）刷新令牌不轮换：不进锁，路径不动
  { let locks = 0; const mem = { nbq_sb: JSON.stringify({ access_token: 'O', refresh_token: 'OR', expires_at: Math.floor(1_800_000_000_000 / 1000) + 10, uid: 'u1', own: true }) };
    const A = sbAuthMake(CFG, { now: () => 1_800_000_000_000, store: { get: k => mem[k] ?? null, set: (k, v) => { mem[k] = v }, del: k => { delete mem[k] } }, lock: fn => { locks++; return fn() },
      fetch: async () => ({ ok: true, status: 200, json: async () => ({ access_token: 'O2', refresh_token: 'OR', expires_in: 3600 }) }) });
    const s2 = await A.fresh(); T('own 会话：不进锁，照常续期且仍是 own', locks === 0 && s2.access_token === 'O2' && s2.own === true, { locks, s2 }) }
}

// ---- login_lost 钩子（#732 2-5）：只有服务端明确撤销（400 / 401 / 403）才通知 onLost('revoked')；断网 / 429 / 5xx 保留登录、不通知；通知抛错不影响结果 ----
{
  const mk = (replies, onLost) => { const mem = {}; let t = 1_800_000_000_000; const io = { now: () => t, store: { get: k => mem[k] ?? null, set: (k, v) => { mem[k] = v }, del: k => { delete mem[k] } },
      fetch: async () => { const r = replies.shift(); if (r === 'net') throw new Error('x'); return { ok: r.s < 300, status: r.s, json: async () => r.d } }, onLost };
    mem.nbq_sb = JSON.stringify({ access_token: 'A', refresh_token: 'R', expires_at: Math.floor(t / 1000) + 5, uid: 'u', phone: '' }); return { A: sbAuthMake(CFG, io), mem } };
  for (const [name, rep, want] of [['400 撤销', { s: 400, d: { error_code: 'refresh_token_not_found' } }, 1], ['401', { s: 401, d: {} }, 1], ['403', { s: 403, d: {} }, 1], ['断网', 'net', 0], ['429 限流', { s: 429, d: {} }, 0], ['500', { s: 500, d: {} }, 0]]) {
    const got = []; const x = mk([rep], r => got.push(r)); await x.A.fresh();
    T(`onLost：续期 ${name} → 通知 ${want} 次${want ? '（revoked）' : '，登录保留'}`, got.length === want && (!want || got[0] === 'revoked') && (!!x.mem.nbq_sb) === !want, got) }
  const y = mk([{ s: 400, d: {} }], () => { throw new Error('boom') }); T('onLost 抛错：不影响结果（仍清登录、返回空）', (await y.A.fresh()) === null && !y.mem.nbq_sb);
  const z = mk([{ s: 400, d: {} }], undefined); T('没传 onLost：照常', (await z.A.fresh()) === null);
}
console.log(`\nsb_auth: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
