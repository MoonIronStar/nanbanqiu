// 「打完之后」真实模式的假服务（只给测试用）：一场刚打完的球局 + 赛后相关接口（赛后卡 / 没来 / 申诉 / 没打成·我没去 / 球友偏好）。
// 从 tests/frontend/recap_one_real.js 的假接口抽出，挂在通用假网络 net_mock.js 上（#1339：新测试走真实模式，页面开在 nanbanqiu.app）。
// 用法：const A = require('../lib/after_net_mock.js');
//   const t = await A.open(browser, '南伴球_PWA.html', { DIR, flags: { calloff: '1' }, game: { game_type: 'doubles' }, extra: [TWO] });
//   t.pg 已登录、GAMES 里只有这一场（t.G1）；t.S = 可改的服务端状态（S.prefs / S.optouts / S.appeals / S.ns / S.imps / S.feel / S.closed / S.fail），
//   t.S.log 记写操作（「PUT /api/games/G1/recap」这种，球局和人的 id 换成 G1 / HOST / TWO / OLD），t.S.bodies[同名] = 请求体。
//   读接口 /api/me/after 按 S 现算，所以写完重新读回的就是服务器的结果；要模拟失败设 S.fail = '错误码'（所有写都回 409）。
//   页面时钟固定在 net_mock.NOW（tests/lib/preload.js），球局时间也按它算：默认 3 小时前开打、90 分钟、Sam 是发起人、单打对 Host。
const net = require('./net_mock.js');
const { U, NOW, card } = net;
const { ME, V1 } = net.ids;
const HOST = U('b'), TWO = U('c'), OLD = U('d'), THREE = U('e'), G1 = U('7');
const NAMES = { [HOST]: ['Host', 1200], [TWO]: ['Tina', 1300], [OLD]: ['Olga', 1100], [THREE]: ['Theo', 1400] };

function handler(S) {
  const nm = p => p.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, x => ({ [HOST]: 'HOST', [OLD]: 'OLD', [G1]: 'G1', [TWO]: 'TWO', [THREE]: 'THREE' })[x] || x);
  const at = () => new Date(NOW).toISOString();
  return async c => {
    const { m, p, J } = c;
    if (m !== 'GET' && p !== '/api/events' && p !== '/api/me/pact') { S.log.push(m + ' ' + nm(p)); S.bodies[m + ' ' + nm(p)] = c.body }   // 埋点、公约不算写操作
    if (m === 'GET') {
      if (p === '/api/games/mine') return J(200, { games: [S.game], participants: S.parts, profiles: S.profiles });
      if (p === '/api/profiles') return J(200, { profiles: S.profiles });
      if (p === '/api/threads') return J(200, { threads: [] });
      if (p === '/api/blocks') return J(200, { blocks: S.blocks.map(u => ({ user_id: u })), profiles: {} });
      if (p === '/api/growth') return J(200, { logs: [], assess: [], skips: [], opened: true });
      if (p === '/api/me/after') return J(200, { prefs: S.prefs, feels: S.feel || S.closed ? [{ game_id: G1, feel: S.feel, closed_at: S.closed }] : [], impressions: S.imps.map(x => ({ game_id: G1, to_id: x.to, kinds: x.kinds })),
        noshows: S.ns.map(t => ({ game_id: G1, target_id: t })), appeals: S.appeals, optouts: S.optouts.map(k => ({ game_id: G1, kind: k })) });
      return;   // 交给通用接口
    }
    if (p === '/api/events' || p === '/api/me/pact') return;
    if (S.fail) return J(409, { error: S.fail });
    const b = c.body || {};
    if (p === '/api/blocks' && m === 'POST') { S.blocks = [...new Set([...S.blocks, b.user_id])]; return J(200, { ok: true }) }
    const bk = p.match(/^\/api\/blocks\/([0-9a-f-]{36})$/);
    if (bk && m === 'DELETE') { S.blocks = S.blocks.filter(x => x !== bk[1]); return J(200, { ok: true }) }
    if (p === `/api/games/${G1}/optout`) { S.optouts = m === 'POST' ? [b.kind] : []; return J(200, { ok: true }) }
    if (p === `/api/games/${G1}/recap`) {
      if (b.prefs) Object.entries(b.prefs).forEach(([k, v]) => { const o = typeof v === 'string' ? { pref: v, mute: true } : v; S.prefs = S.prefs.filter(x => x.target_id !== k); if (o.pref !== 'ok') S.prefs.push({ target_id: k, pref: o.pref, reason: o.reason || null, mute_dm: o.pref === 'less' && !!o.mute, game_id: G1, updated_at: at() }) });
      if (b.impressions) Object.entries(b.impressions).forEach(([k, v]) => { S.imps = S.imps.filter(x => x.to !== k); if (v.length) S.imps.push({ to: k, kinds: v }) });
      if (b.feel) S.feel = b.feel; if (b.done) S.closed = at(); return J(200, { ok: true }) }
    if (p === `/api/games/${G1}/noshow`) { if (m === 'POST') S.ns = [...new Set([...S.ns, b.target_id])]; else S.ns = S.ns.filter(x => x !== b.target_id); return J(200, { ok: true, confirmed: !!S.confirmed }) }
    if (p === `/api/games/${G1}/appeal`) { S.appeals = [{ game_id: G1, reason: b.reason, note: b.note || null, status: 'pending', created_at: at() }]; return J(200, { ok: true }) }
    const pr = p.match(/^\/api\/players\/([0-9a-f-]{36})\/pref$/);
    if (pr) { S.prefs = S.prefs.filter(x => x.target_id !== pr[1]); if (b.pref !== 'ok') S.prefs.push({ target_id: pr[1], pref: b.pref, reason: b.reason || null, mute_dm: b.pref === 'less' && b.mute !== false, game_id: null, updated_at: at() }); return J(200, { ok: true }) }
    const kd = p.match(/^\/api\/players\/([0-9a-f-]{36})\/kudos$/);
    if (kd) { if (!S.imps.some(x => x.to === kd[1])) S.imps.push({ to: kd[1], kinds: ['kind'] }); return J(200, { kudos: 1 }) }
  };
}

// o.flags：localStorage 里的功能开关（nbq_ff_<键>）；o.game：改球局字段；o.extra：多拉几位进局（双打）；o.state：改 S 的初值（如 prefs、appeals）
async function open(b, f, o = {}) {
  const W = f.includes('Web');
  const ctx = await b.newContext(W ? { viewport: { width: 1360, height: 860 } } : { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript(fl => { try { Object.entries(fl).forEach(([k, v]) => localStorage.setItem('nbq_ff_' + k, v)) } catch (_) {} }, o.flags || {});
  const pg = await ctx.newPage(); pg.errs = []; pg.on('pageerror', e => pg.errs.push(e.message + ' @ ' + String(e.stack).split('\n').slice(1, 3).join('|')));
  const ago = h => new Date(NOW - h * 36e5).toISOString();
  const others = [HOST, ...(o.extra || [])];
  const S = Object.assign({ log: [], bodies: {}, prefs: [], feel: null, closed: null, imps: [], ns: [], appeals: [], optouts: [], blocks: [], confirmed: false, fail: null,
    game: { id: G1, share_code: 'ABC123', host_id: ME, venue_id: V1, venue_name: null, starts_at: ago(3), duration_min: 90, game_type: others.length > 1 ? 'doubles' : 'singles', capacity: others.length > 1 ? 4 : 2, utr_min: 3, utr_max: 7, status: 'open', visibility: 'public', join_mode: 'approval', note: '', tags: [], approved_count: others.length + 1, filled: others.length + 1, ...(o.game || {}) },
    profiles: Object.fromEntries([HOST, TWO, OLD, THREE].map(u => [u, card(u, NAMES[u][0], NAMES[u][1])])) }, o.state || {});
  S.parts ||= [{ game_id: G1, user_id: ME, role: S.game.host_id === ME ? 'host' : 'player', status: 'approved', message: '', created_at: ago(24) },
    ...others.map(u => ({ game_id: G1, user_id: u, role: S.game.host_id === u ? 'host' : 'player', status: 'approved', message: '', created_at: ago(24) }))];
  await net.install(pg, { DIR: o.DIR, html: f, state: S, profiles: S.profiles, handlers: [handler(S)] });
  await net.signIn(pg);
  if (!await pg.until(() => pg.evaluate(id => GAMES.some(g => g.id === id) && PARTS.filter(p => p.game_id === id).length > 1, G1), 20000)) throw new Error('after_net_mock：登录后 20 秒没读到球局');
  const text = sel => pg.evaluate(s => { const e = [...document.querySelectorAll(s)].pop(); return e ? e.textContent.replace(/\s+/g, ' ') : '' }, sel);
  const count = sel => pg.evaluate(s => document.querySelectorAll(s).length, sel);
  const tap = async (sel, ms = 500) => { await pg.locator(sel).first().click({ timeout: 6000 }); await pg.settle(ms) };
  const until = fn => pg.until(fn, 6000);
  return { pg, ctx, S, G1, W, ids: { ME, HOST, TWO, OLD, THREE, V1 }, text, count, tap, until, toasts: () => pg.evaluate(() => document.querySelector('#toast') && document.querySelector('#toast').textContent) };
}
module.exports = { open, handler, NOW, ids: { ME, HOST, TWO, OLD, THREE, G1, V1 } };
