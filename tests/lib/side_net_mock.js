// 场边前台「真实模式」的假网络（只给测试用，#369 D2c-1）：假 Supabase + 有状态的假 /api/*（动态流 / 详情 / 回复 / 网球 / 发布 / 删除 / 配置）。
// 从 tests/frontend/side_real.js 抽出，让其它场边测试也能在真实模式（nanbanqiu.app，页面里 SBA.on()）下跑，不再靠 NBQ_SB_FIXTURE 的假分支。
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
// 用法：const m = require('../lib/side_net_mock.js'); const { S, ids } = m.install(pg, { DIR });   // S = 可改的服务端状态；pg 要先 goto('https://nanbanqiu.app/')
//   网页端：install(pg, { DIR, html: '南伴球_Web.html' })（上下文用桌面宽度，不要 isMobile）。
//   夹具转接口：m.fixtureToApi(SB_FIXTURE_JS 里的 seed) → { posts, profiles, venues }，可作 install 的 opts.data。
const path = require('path'); const fs = require('fs');
const SBU = 'https://xosrdkrkfxkdrwldfhac.supabase.co';
const U = c => `${c.repeat(8)}-${c.repeat(4)}-4${c.repeat(3)}-8${c.repeat(3)}-${c.repeat(12)}`;
const V1 = U('1'), ME = U('a'), MIA = U('b'), JAY = U('c'), P1 = U('d'), P2 = U('e'), P3 = U('f'), P4 = U('9'), P5 = U('8');
const card = (id, n, no, color) => ({ id, member_no: no, nickname: n, last_initial: 'W', utr: 5.5, avatar_kind: 'letter', avatar_animal: null, avatar_color: color || 'paper', seal_roll: 3, card_theme: 'court', played: 4, hosted: 1, kudos: 2, level: 'fresh', gone: false });
const VENUES = [{ id: V1, name: 'Test Tennis Club', short_name: 'Test TC', suburb: 'Malvern', surfaces: ['hard'], courts: 4, lights: true, indoor: false, booking_url: null, lat: -37.86, lng: 145.03 }];
const NOW = +new Date('2026-10-14T15:10:00+11:00');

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
async function install(pg, o) {
  const DIR = o.DIR, iso = m => new Date(NOW - m * 60e3).toISOString();
  const S = { log: [], bodies: {}, idk: {}, cfgV: 2, feedDown: false, cfg: null, pendingNew: null, failPost: null, failBall: false, failReply: false, detailGets: 0, feedGets: 0,
    me: { id: ME, member_no: 1288, nickname: 'Sam', last_initial: 'L', utr: 5, utr_estimated: false, avatar_kind: 'letter', avatar_animal: null, avatar_color: 'paper', card_theme: 'court', created_at: new Date().toISOString(), gender: null, club_ids: [], pact_accepted_at: new Date().toISOString(), seal_roll: 1, home_club_ids: [] } };
  const prof = { [ME]: card(ME, 'Sam', 1288), [MIA]: card(MIA, 'Mia', 1200, 'rose'), [JAY]: card(JAY, '阿杰', 1201, 'sky') };
  S.posts = [
    { id: P1, user_id: MIA, city: 'melb', body: '红土 3、4 号空着，快来', topic_id: null, floor: 0, venue_id: V1, photo_count: 0, photos: [], tone: '', replies_open: true, publish_at: iso(2), balls: 4, replies: 1, mine: false, my_ball: false },
    { id: P2, user_id: JAY, city: 'melb', body: '看了十遍教学视频，反手还是不听话', topic_id: 'brain', floor: 31, venue_id: null, photo_count: 0, photos: [], tone: '', replies_open: true, publish_at: iso(25), balls: 0, replies: 0, mine: false, my_ball: false },
    { id: P3, user_id: ME, city: 'melb', body: '今晚有人打夜场吗', topic_id: null, floor: 0, venue_id: V1, photo_count: 0, photos: [], tone: '', replies_open: true, publish_at: iso(70), balls: 1, replies: 0, mine: true, my_ball: false },
    { id: P4, user_id: JAY, city: 'melb', body: '旧的下线话题里的一条', topic_id: 'ootd', floor: 12, venue_id: null, photo_count: 0, photos: [], tone: '', replies_open: true, publish_at: iso(200), balls: 2, replies: 0, mine: false, my_ball: true }];
  S.replies = { [P1]: [{ id: 501, user_id: JAY, to_user: null, body: '我晚点到', created_at: iso(1), mine: false, hidden: false }] };
  const J = (r, s, d, h) => r.fulfill({ status: s, contentType: 'application/json', headers: h || {}, body: JSON.stringify(d) });
  const feedOut = () => ({ posts: S.posts, next: null, topics: S.topics || { brain: { id: 'brain', title: '脑子会了，身体没会', kind: 'evergreen' } }, profiles: prof });
  S.venues = VENUES;
  if (o.data) { S.posts = o.data.posts; S.replies = o.data.replies; S.venues = o.data.venues; Object.assign(prof, o.data.profiles); Object.assign(S.topics = {}, o.data.topics || {}) }
  await pg.route('https://nanbanqiu.app/**', async r => {
    const u = new URL(r.request().url()), m = r.request().method(), p = u.pathname, pd = r.request().postData(), body = pd && !p.startsWith('/api/sideline/photos/') ? JSON.parse(pd) : null;
    if (p.startsWith('/vendor/')) return r.fulfill({ status: 200, contentType: p.endsWith('.css') ? 'text/css' : 'application/javascript', body: '' });   // 网页端会取 /vendor 下的第三方脚本：给空文件，别回 HTML
    if (!p.startsWith('/api/')) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, o.html || '南伴球_PWA.html')) });
    if (p === '/api/events') return J(r, 200, { ok: true });
    if (p.startsWith('/api/sideline/') && m !== 'GET') { const k = m + ' ' + p.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, x => ({ [P1]: 'P1', [P2]: 'P2', [P3]: 'P3', [P4]: 'P4', [P5]: 'P5' })[x] || x); S.log.push(k); S.bodies[k] = body; (S.idk[k] ||= []).push(r.request().headers()['idempotency-key'] || null) }
    if (m === 'GET') {
      if (p === '/api/venues') return J(r, 200, { venues: S.venues });
      if (p === '/api/switches') return J(r, 200, { switches: { photos_paused: !!S.paused } });
      if (S.phMock && p.startsWith('/api/sideline/photo/')) { const dly = S.phDelayBy ? (S.phDelayBy[p.split('/').pop().replace(/-[tfb]$/, '')] || 0) : S.phDelay; if (dly) await new Promise(q => setTimeout(q, dly)); const old = u.searchParams.get('x') === 'old'; (S.phGets ||= []).push(p.split('/').pop() + '?x=' + u.searchParams.get('x') + ' ' + (old ? 410 : 200)); return old ? J(r, 410, { error: 'photo_expired' }) : r.fulfill({ status: 200, contentType: 'image/jpeg', body: S.jpg }) }
      if (p === '/api/me') return J(r, 200, { registered: true, user: S.me });
      if (p === '/api/notifications') { S.ntfGets = (S.ntfGets || 0) + 1; return J(r, 200, { notifications: S.notifs || [], profiles: prof }) }   // 通知列表（场边三种由测试往 S.notifs 放服务器合并好的行，名片同 feed 的 profiles）
      if (p === '/api/games') return J(r, 200, { games: [] });
      if (p === '/api/games/mine') return J(r, 200, { games: [], participants: [], profiles: { [ME]: S.me } });
      if (p === '/api/invites') return J(r, 200, { invites: [], profiles: {} });
      if (p === '/api/profiles') return J(r, 200, { profiles: {} });
      if (p === '/api/sideline/config') { const v = +u.searchParams.get('v') || 0; S.cfgGets = (S.cfgGets || 0) + 1; if (v >= S.cfgV) return J(r, 200, { version: S.cfgV, same: true }); return J(r, 200, { version: S.cfgV, published_at: iso(60), config: S.cfg }) }
      if (p === '/api/sideline/feed') { S.feedGets++; if (S.feedDown) return r.abort(); if (S.onFeed) S.onFeed(S);   // 测试钩子：每次读 feed 时可往 S.posts 塞「别人的新动态」（代替旧的 INCOMING 推送模拟）
      if (S.pendingNew) { S.posts = [S.pendingNew, ...S.posts]; S.pendingNew = null }
      if (!S.pageSize) return J(r, 200, feedOut());
      // 翻页（只在设了 S.pageSize 时）：游标 = 上一页最后一条的 id；支持 topic / venue 筛选，同真接口
      const q = u.searchParams, all = S.posts.filter(x => (!q.get('topic') || x.topic_id === q.get('topic')) && (!q.get('venue') || x.venue_id === q.get('venue'))), from = q.get('before') ? all.findIndex(x => x.id === q.get('before')) + 1 : 0, page = all.slice(from, from + S.pageSize);
      (S.feedQ ||= []).push(u.search); if (S.failMore && q.get('before')) return J(r, 500, { error: 'server' });
      return J(r, 200, { ...feedOut(), posts: page, next: from + S.pageSize < all.length ? page[page.length - 1].id : null }) }
      if (p === '/api/sideline/mine') { S.log.push('GET /api/sideline/mine'); return J(r, 200, { posts: S.mine || [], next: null, topics: feedOut().topics, profiles: prof }) }
      const mm = p.match(/^\/api\/sideline\/posts\/([0-9a-f-]{36})$/);
      if (mm) { S.detailGets++; if (S.detailDelay) await new Promise(q => setTimeout(q, S.detailDelay));   /* 详情晚回（点开通知时回复还没读进来） */ const x = S.posts.find(q => q.id === mm[1]) || (S.extra || []).find(q => q.id === mm[1]); if (!x) return J(r, 404, { error: 'not_found' }); const px = S.freshPh ? { ...x, photos: (x.photos || []).map(q => Object.fromEntries(Object.entries(q).map(([k, v]) => [k, typeof v === 'string' ? v.replace('x=old', 'x=new') : v]))) } : x; return J(r, 200, { post: { ...px, status: 'visible', public: !x.old }, replies: S.replies[x.id] || [], topics: feedOut().topics, profiles: prof }) }
      return J(r, 404, { error: 'not_found' }) }
    if (p.startsWith('/api/sideline/photos/') && m === 'PUT') { S.putN = (S.putN || 0) + 1; if (S.putDelay) await new Promise(q => setTimeout(q, S.putDelay)); if (S.putFail) return J(r, 400, { error: 'photo_bad' }); return J(r, 200, { key: p.split('/').pop(), size: 1 }) }
    if (p === '/api/me/pact') return J(r, 200, { ok: true });
    if (p === '/api/notifications/read' && m === 'POST') { (S.reads ||= []).push(...(body.ids || [])); for (const x of S.notifs || []) if (body.all || (body.ids || []).includes(x.id)) x.read_at ||= new Date().toISOString(); return J(r, 200, { read: (body.ids || []).length }) }
    if (p === '/api/sideline/posts' && m === 'POST') { if (S.drop === 'POST ' + p) { S.drop = null; return r.abort() } if (S.postDelay) await new Promise(q => setTimeout(q, S.postDelay)); if (S.failPost) return J(r, 429, { error: S.failPost, detail: 600 }); const x = { id: P5, user_id: ME, city: 'melb', body: body.body, topic_id: body.topic_id || null, floor: body.topic_id ? 32 : 0, venue_id: body.venue_id || null, photo_count: 0, photos: [], tone: '', replies_open: true, publish_at: new Date(NOW).toISOString(), balls: 0, replies: 0, mine: true, my_ball: false }; S.posts = [x, ...S.posts]; return J(r, 200, { id: P5, topic_id: x.topic_id, floor: x.floor, new_topic: false, publish_at: x.publish_at }) }
    if ((p === '/api/reports' || p === '/api/blocks') && m === 'POST') { S.log.push(m + ' ' + p); S.bodies[m + ' ' + p] = body; if (S.failSafe) return J(r, 429, { error: 'rate_limited' }); return J(r, 200, { ok: true }) }
    if (/\/hide$/.test(p) && m === 'POST') { if (S.failSafe) return J(r, 429, { error: 'rate_limited' }); return J(r, 200, { ok: true }) }
    let mm = p.match(/^\/api\/sideline\/posts\/([0-9a-f-]{36})\/ball$/);
    if (mm) { if (S.failBall) return J(r, 429, { error: 'rate_limited' }); const x = S.posts.find(q => q.id === mm[1]); if (m === 'PUT' && !x.my_ball) { x.my_ball = true; x.balls++ } if (m === 'DELETE' && x.my_ball) { x.my_ball = false; x.balls-- } return J(r, 200, { balls: x.balls }) }
    mm = p.match(/^\/api\/sideline\/posts\/([0-9a-f-]{36})\/replies$/);
    if (mm && m === 'POST') { if (S.drop === 'POST /replies') { S.drop = null; return r.abort() } if (S.failReply) return J(r, 409, { error: 'replies_closed' }); const x = S.posts.find(q => q.id === mm[1]); x.replies++; (S.replies[x.id] ||= []).push({ id: 900 + x.replies, user_id: ME, to_user: body.to || null, body: body.body, created_at: new Date(NOW).toISOString(), mine: true, hidden: false }); return J(r, 200, { id: 900 + x.replies }) }
    mm = p.match(/^\/api\/sideline\/posts\/([0-9a-f-]{36})$/);
    if (mm && m === 'DELETE') { S.posts = S.posts.filter(q => q.id !== mm[1]); return J(r, 200, { ok: true }) }
    return J(r, 404, { error: 'not_found' }) });
  await pg.route(SBU + '/**', async r => { const v = r.request().url().includes('/verify'); await new Promise(z => setTimeout(z, 600));   // 故意晚回，让下面 signIn 里那个时序每次都跑到
    await r.fulfill({ status: v ? 200 : 204, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: v ? JSON.stringify({ access_token: 'AT', refresh_token: 'RT', expires_in: 3600, user: { id: 'sb-1', phone: '61412345678' } }) : '' }).catch(() => { }) });
  await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
  return { S, prof, feedOut, iso, ids: { V1, ME, MIA, JAY, P1, P2, P3, P4, P5 }, VENUES, NOW, J };
}
// 登录：用假手机号 + 假验证码走真实登录流程（假 Supabase 放行），登录后关掉定位弹层。pg 已装好 install 的路由。
async function signIn(pg, url) {
  await pg.goto(url || 'https://nanbanqiu.app/'); await pg.settle(600);
  await pg.evaluate(() => { openAuth(null) }); await pg.settle(300); await pg.fill('#ph', '0412 345 678'); await pg.click('[data-a="sendCode"]');
  // 验码框出现后过一会儿才绑 oninput，而且 settle 不等网络请求（#884 同一类）：绑上之前填的码没人收，ME 一直是 null
  if (!await pg.until(() => pg.evaluate(() => !!document.querySelector('#otp')?.oninput), 20000)) throw new Error('signIn 失败：20 秒内验码框没出现或没绑上输入事件');
  await pg.fill('#otp', '123456');
  await pg.waitForFunction(() => ME && ME.name === 'Sam', null, { timeout: 20000 }).catch(async e => {
    const me = await pg.evaluate(() => ME ? ME.name : null).catch(() => '读不到');
    throw new Error(`signIn 失败：填码后 20 秒没登上（ME = ${me}）：${e.message.split('\n')[0]}`) });
  await pg.settle(300);
  await pg.evaluate(() => { LOC.asked = true; closeSheet() }); await pg.settle(300);
}
module.exports = { signIn, install, fixtureToApi, SBU, U, NOW, ids: { ME, MIA, JAY, LILY: U('7') } };
