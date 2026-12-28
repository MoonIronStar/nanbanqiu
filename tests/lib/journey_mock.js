// 提醒系统 v2 三个浏览器测试（frontend/journey*.js）共用的真实模式页面：net_mock + 预置登录态 + 一组假球局。
// 要登录的场景用 login:true（本机预置 nbq_sb，页面启动时自己读回账号），不走验证码流程——登录后钩子不触发，只看「打开应用」这条路。
const net = require('./net_mock.js'); const { U, card, me, NOW, ids } = net;
const G = n => `cccccccc-cccc-4ccc-8ccc-${String(n).padStart(12, '0')}`, iso = h => new Date(NOW + h * 3600e3).toISOString();
const PROFILES = { [ids.MIA]: card(ids.MIA, 'Mia', 1201), [ids.JAY]: card(ids.JAY, 'Jay', 1202), [ids.LILY]: card(ids.LILY, 'Lily', 1203) };
const game = (n, host, h, approved) => ({ id: G(n), share_code: 'Ab' + n + 'k', host_id: host, host_nickname: 'Host', host_utr: 5.5, venue_id: ids.V1, venue_name: 'Test Tennis Club', short_name: 'Test TC', starts_at: iso(h), duration_min: 120,
  game_type: 'doubles', capacity: 4, utr_min: 4, utr_max: 6.5, note: '周六双打', status: 'open', tags: [], visibility: 'public', filled: 0, join_mode: 'approve', city: 'melb', approved_count: approved, pending_count: 0, spots_left: 4 - approved });
const NEXT = game(1, ids.MIA, 30, 1), PAST = [game(2, ids.ME, -72, 4), game(3, ids.MIA, -240, 4)];
const part = (g, user_id, role) => ({ game_id: g.id, user_id, role, status: 'approved', created_at: iso(-300), message: '' });
const PARTS = [part(NEXT, ids.MIA, 'host'), ...PAST.flatMap(g => [part(g, g.host_id, 'host'), ...[ids.ME, ids.MIA, ids.JAY, ids.LILY].filter(u => u !== g.host_id).map(u => part(g, u, 'player'))])];
const SB_SESSION = JSON.stringify({ access_token: 'AT', refresh_token: 'RT', expires_at: 4e9, uid: 'sb-1', phone: '61412345678' });
// 领域接口：球局两条。开关关时的基准（journey_off）也靠这份数据，改了要重生成基准
function games(c) {
  const { m, p, S, J } = c; if (m !== 'GET') return;
  if (p === '/api/games') return J(200, { games: [NEXT] });
  if (p === '/api/games/mine') return J(200, { games: PAST, participants: PARTS, profiles: { [S.me.id]: S.me, ...PROFILES } });
}
// pg 装好路由；login=true 时在页面启动前写入登录态。返回后自己 goto 'https://nanbanqiu.app/'，再用 ready() 等账号读回来
async function install(pg, DIR, login) {
  await pg.route(u => !u.href.startsWith('https://nanbanqiu.app'), r => r.abort());   // 先登记 = 优先级最低：net_mock 之外的外部请求一律掐掉
  await pg.context().route('https://nanbanqiu.app/**', r => r.abort());   // 页面级路由之外漏出去的（关页面时的埋点上报）：掐掉，别打到正式站
  await net.install(pg, { DIR, handlers: [games] });
  if (login) await pg.addInitScript(s => { try { if (!sessionStorage.getItem('t_sb')) { sessionStorage.setItem('t_sb', '1'); localStorage.setItem('nbq_sb', s) } } catch (_) { } }, SB_SESSION);
}
async function ready(pg) {
  if (!await pg.until(() => pg.evaluate(() => typeof ME !== 'undefined' && !!ME && typeof NBQ_STALE !== 'undefined' && !NBQ_STALE && GAMES.length > 0), 20000)) throw new Error('预置登录态后 20 秒没读回账号和球局');
}
module.exports = { install, ready, ids, MY_ID: ids.ME, OTHER_ID: ids.JAY };
