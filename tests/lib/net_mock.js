// 前台「真实模式」的通用假网络（只给测试用，#1338；从场边假服务 side_net_mock.js 抽出）：假 Supabase + 假登录 + 路由器 + 通用只读 /api/*。
// 领域接口（场边、约局……）各写一个处理函数挂上来，不要再每个测试手写 page.route。
// 用法：const net = require('../lib/net_mock.js'); const { S } = await net.install(pg, { DIR, html, state, handlers: [fn] });
//        await net.signIn(pg);
//   state = 可改的服务端状态 S（默认字段见下；S.me 必给或用默认的 Sam）。
//   handlers：按顺序调用 fn(c)；调了 c.r.fulfill / c.r.abort（c.J 就是 fulfill）= 处理完了，什么都没调 = 不归它管，交给下一个，最后落到通用接口。
//     c = { r, u, m, p, body（用到时才按 JSON 解析；二进制上传别读它）, S, profiles, J(状态码, 数据, 头) }
//   通用接口：/vendor/*、页面本身、/api/events、GET venues / switches / me / notifications / games / games/mine / invites / profiles、
//     POST me/pact、notifications/read、reports、blocks；其余 404 not_found。
// 迁移旧测试（夹具 → 真实模式）时踩过的坑（#369 D2c-2c，别重踩）：
//   ① 解构别叫 S（旧测试常有自己的 S 取值函数）：const { S: MS } = await M.install(...)；上下文要 isMobile + hasTouch，否则 signIn 登不上（ME 为 null）。
//   ② 真实模式首页没有相机（.real [data-cam]{display:none}），点输入框（.bar .box / [data-open]）进写页；照片入口在写页里，点它是弹系统选图（pg.waitForEvent('filechooser')），输入框会失焦。
//   ③ 球场芯片 / 「我的球场」来自 ME.home_club_ids（登录后在页面里设：ME.home_club_ids=[Object.keys(VEN)[0]]），不是夹具自带的常驻球场；今日推荐话题来自配置（夹具里的 u2 没了，周三是 brain）。
//   ④ 消息红点来自通知表：页面里 NOTIFS.unshift({id:++NID,user_id:ME.id,kind:'approved',game_id:null,from:null,at:Date.now()-1000,read:false}) 后 renderBadge()。
//   ⑤ 别人的新动态 = 轮询 feed（每 3 秒一拍、30 秒一读）：设 MS.pendingNew 再 SBV.lastPoll=0 触发，攒着 + 亮胶囊；「看不见就不轮询」要先 SBV.wasVis=false 把「到点该读」的条件造出来，否则漏测。
//   ⑥ 气泡 .bb（birth）只给自己刚发的帖；别人的新动态点胶囊走 entNew（不带 .bb）。整行被换掉时 .bb 不会单独通知移除，看 isConnected。
//   ⑧ 场边通知（#369 D2c-2f）：合并在数据库里，前台只读 GET /api/notifications。测试往 S.notifs 放「服务器合并好的行」（id 数字、sb_post_id、sb_count…），
//      页面里 await nbqPullNotifs() 读进来；名片用 prof（Mia / 阿杰 / Lily / Sam）。已读同步记在 S.reads。
//   ⑦ 迁完必做反向验证（临时改 src 让功能坏掉，测试必须红，再改回）：曾经因为「观察到 0 个也算通过」（max<4000 在 0 个时恒真）和「窗口短于一拍」两处空转，靠反向验证才抓到；断言要同时要求「看到了」。
const path = require('path'); const fs = require('fs');
const SBU = 'https://xosrdkrkfxkdrwldfhac.supabase.co';
const U = c => `${c.repeat(8)}-${c.repeat(4)}-4${c.repeat(3)}-8${c.repeat(3)}-${c.repeat(12)}`;
const NOW = +new Date('2026-10-14T15:10:00+11:00');
const ME = U('a'), MIA = U('b'), JAY = U('c'), LILY = U('7'), V1 = U('1');
const card = (id, n, no, color) => ({ id, member_no: no, nickname: n, last_initial: 'W', utr: 5.5, avatar_kind: 'letter', avatar_animal: null, avatar_color: color || 'paper', seal_roll: 3, card_theme: 'court', played: 4, hosted: 1, kudos: 2, level: 'fresh', gone: false });
const VENUES = [{ id: V1, name: 'Test Tennis Club', short_name: 'Test TC', suburb: 'Malvern', surfaces: ['hard'], courts: 4, lights: true, indoor: false, booking_url: null, lat: -37.86, lng: 145.03 }];
const me = () => ({ id: ME, member_no: 1288, nickname: 'Sam', last_initial: 'L', utr: 5, utr_estimated: false, avatar_kind: 'letter', avatar_animal: null, avatar_color: 'paper', card_theme: 'court', created_at: new Date().toISOString(), gender: null, club_ids: [], pact_accepted_at: new Date().toISOString(), seal_roll: 1, home_club_ids: [] });
// 演示夹具 → 接口形状：把 side_fixture.js 的 seed（App 内部格式）转成 feed 的 posts / profiles / venues / replies。
// 作者：夹具里 u 有名字的用 Lily，其余轮流用 Mia / 阿杰，mine:true 的归 Sam（ME）。球场按 w 名字现造。照片对象（pic/pics）保留成 photos。
function fixtureToApi(fixtureJs) {
  const win = {}; new Function('window', fixtureJs)(win);
  const M = 60e3, H = 3600e3, h = { NOW, M, H, CITY: { zh: '墨尔本' }, R: (x, ago, o) => ({ x, t: NOW - ago, ...(o || {}) }), norm: a => a };
  const id = n => `00000000-0000-4000-8000-${String(n).replace(/\D/g, '0').padStart(12, '0')}`;
  const LILY = U('7'), venues = [], vid = {}, replies = {}, profiles = { [LILY]: card(LILY, 'Lily', 1300, 'sand') };
  const posts = win.NBQ_SB_FIXTURE.seed(h).map((x, i) => {
    let v = null; if (x.w) { v = vid[x.w] = vid[x.w] || U('4').slice(0, 24) + String(venues.length + 1).padStart(12, '0'); if (!venues.some(q => q.id === v)) venues.push({ id: v, name: x.w, short_name: x.w, suburb: x.w, surfaces: ['hard'], courts: 4, lights: true, indoor: false, booking_url: null, lat: -37.86, lng: 145.03 }) }
    const photos = (x.pics || (x.pic ? [x.pic] : [])).map((p, k) => ({ key: 'fx' + x.id + '-' + k, w: p.w, h: p.h }));
    replies[id(x.id)] = (x.r || []).map((r, k) => ({ id: x.id * 100 + k, user_id: x.mine ? JAY : MIA, to_user: null, body: r.x, created_at: new Date(r.t).toISOString(), mine: false, hidden: false }));
    return { id: id(x.id), user_id: x.mine ? ME : x.u ? LILY : [MIA, JAY][i % 2], city: 'melb', body: x.x, topic_id: x.topic || null, floor: x.floor || 0, venue_id: v, photo_count: photos.length, photos, tone: x.tone || '', replies_open: true, publish_at: new Date(x.t).toISOString(), balls: x.b || 0, replies: (x.r || []).length, mine: !!x.mine, my_ball: false };
  });
  return { posts, replies, venues, profiles };
}
// 通用接口。没有匹配返回 404（和原场边假服务一致）。
function common(c) {
  const { r, m, p, S, J, profiles } = c;
  if (p === '/api/events') return J(200, { ok: true });
  if (m === 'GET') {
    if (p === '/api/venues') return J(200, { venues: S.venues });
    if (p === '/api/switches') return J(200, { switches: { maintenance: false, photos_paused: !!S.paused } });
    if (p === '/api/me') return J(200, { registered: true, user: S.me });
    if (p === '/api/notifications') { S.ntfGets = (S.ntfGets || 0) + 1; return J(200, { notifications: S.notifs || [], profiles }) }   // 通知列表（场边三种由测试往 S.notifs 放服务器合并好的行，名片同 feed 的 profiles）
    if (p === '/api/games') return J(200, { games: [] });
    if (p === '/api/games/mine') return J(200, { games: [], participants: [], profiles: { [S.me.id]: S.me } });
    if (p === '/api/invites') return J(200, { invites: [], profiles: {} });
    if (p === '/api/profiles') return J(200, { profiles: {} });
    return J(404, { error: 'not_found' }) }
  if (p === '/api/me/pact') return J(200, { ok: true });
  if (p === '/api/notifications/read' && m === 'POST') { const body = c.body; (S.reads ||= []).push(...(body.ids || [])); for (const x of S.notifs || []) if (body.all || (body.ids || []).includes(x.id)) x.read_at ||= new Date().toISOString(); return J(200, { read: (body.ids || []).length }) }
  if ((p === '/api/reports' || p === '/api/blocks') && m === 'POST') { S.log.push(m + ' ' + p); S.bodies[m + ' ' + p] = c.body; if (S.failSafe) return J(429, { error: 'rate_limited' }); return J(200, { ok: true }) }
  return J(404, { error: 'not_found' });
}
async function install(pg, o) {
  const DIR = o.DIR, iso = m => new Date(NOW - m * 60e3).toISOString();
  const S = o.state || {}; S.log ||= []; S.bodies ||= {}; S.venues ||= VENUES; S.me ||= me();   // 用调用方传进来的同一个对象：测试改 S 立刻生效
  const profiles = o.profiles || { [S.me.id]: card(S.me.id, S.me.nickname, S.me.member_no) };
  await pg.route('https://nanbanqiu.app/**', async route => {
    let done = false; const r = { request: () => route.request(), fulfill: x => { done = true; return route.fulfill(x) }, abort: x => { done = true; return route.abort(x) } };
    const u = new URL(r.request().url()), m = r.request().method(), p = u.pathname;
    if (p.startsWith('/vendor/')) return r.fulfill({ status: 200, contentType: p.endsWith('.css') ? 'text/css' : 'application/javascript', body: '' });   // 网页端会取 /vendor 下的第三方脚本：给空文件，别回 HTML
    if (!p.startsWith('/api/')) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, o.html || '南伴球_PWA.html')) });
    let parsed; const c = { r, u, m, p, S, profiles, J: (s, d, h) => r.fulfill({ status: s, contentType: 'application/json', headers: h || {}, body: JSON.stringify(d) }),
      get body() { if (parsed === undefined) { const pd = r.request().postData(); parsed = pd ? JSON.parse(pd) : null } return parsed } };
    for (const h of o.handlers || []) { await h(c); if (done) return }
    await common(c) });
  await pg.route(SBU + '/**', async r => { const v = r.request().url().includes('/verify'); await new Promise(z => setTimeout(z, 600));   // 故意晚回，让下面 signIn 里那个时序每次都跑到
    await r.fulfill({ status: v ? 200 : 204, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: v ? JSON.stringify({ access_token: 'AT', refresh_token: 'RT', expires_in: 3600, user: { id: 'sb-1', phone: '61412345678' } }) : '' }).catch(() => { }) });
  await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
  return { S, iso };
}
// 登录：用假手机号 + 假验证码走真实登录流程（假 Supabase 放行），登录后关掉定位弹层。pg 已装好 install 的路由。
async function signIn(pg, url, name = 'Sam') {
  await pg.goto(url || 'https://nanbanqiu.app/'); await pg.settle(600);
  await pg.evaluate(() => { openAuth(null) }); await pg.settle(300); await pg.fill('#ph', '0412 345 678'); await pg.click('[data-a="sendCode"]');
  // 验码框出现后过一会儿才绑 oninput，而且 settle 不等网络请求（#884 同一类）：绑上之前填的码没人收，ME 一直是 null
  if (!await pg.until(() => pg.evaluate(() => !!document.querySelector('#otp')?.oninput), 20000)) throw new Error('signIn 失败：20 秒内验码框没出现或没绑上输入事件');
  await pg.fill('#otp', '123456');
  await pg.waitForFunction(n => ME && ME.name === n, name, { timeout: 20000 }).catch(async e => {
    const me = await pg.evaluate(() => ME ? ME.name : null).catch(() => '读不到');
    throw new Error(`signIn 失败：填码后 20 秒没登上（ME = ${me}）：${e.message.split('\n')[0]}`) });
  await pg.settle(300);
  await pg.evaluate(() => { LOC.asked = true; if (typeof closeSheet === 'function') closeSheet() }); await pg.settle(300);   // 网页端没有 closeSheet
}
module.exports = { install, signIn, fixtureToApi, card, me, VENUES, SBU, U, NOW, ids: { ME, MIA, JAY, LILY, V1 } };
