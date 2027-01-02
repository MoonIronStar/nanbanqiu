// 场边前台「真实模式」的假网络（只给测试用，#369 D2c-1）：假 Supabase + 有状态的假 /api/*（动态流 / 详情 / 回复 / 网球 / 发布 / 删除 / 配置）。
// 从 tests/frontend/side_real.js 抽出，让其它场边测试也能在真实模式（nanbanqiu.app，页面里 SBA.on()）下跑，不再靠 NBQ_SB_FIXTURE 的假分支。
// 通用部分（假 Supabase、路由器、登录、通用只读接口、踩坑说明）在 net_mock.js（#1338）；这里只放场边自己的接口和数据。
// 用法：const m = require('../lib/side_net_mock.js'); const { S, ids } = m.install(pg, { DIR });   // S = 可改的服务端状态；pg 要先 goto('https://nanbanqiu.app/')
//   网页端：install(pg, { DIR, html: '南伴球_Web.html' })（上下文用桌面宽度，不要 isMobile）。
//   夹具转接口：m.fixtureToApi(SB_FIXTURE_JS 里的 seed) → { posts, profiles, venues }，可作 install 的 opts.data。
const net = require('./net_mock.js');
const { SBU, U, NOW, card, VENUES, fixtureToApi, signIn } = net;
const { ME, MIA, JAY, V1 } = net.ids;
const P1 = U('d'), P2 = U('e'), P3 = U('f'), P4 = U('9'), P5 = U('8');

async function install(pg, o) {
  const iso = m => new Date(NOW - m * 60e3).toISOString();
  const S = { log: [], bodies: {}, idk: {}, cfgV: 2, feedDown: false, cfg: null, pendingNew: null, failPost: null, failBall: false, failReply: false, detailGets: 0, feedGets: 0, me: net.me() };
  const prof = { [ME]: card(ME, 'Sam', 1288), [MIA]: card(MIA, 'Mia', 1200, 'rose'), [JAY]: card(JAY, '阿杰', 1201, 'sky') };
  S.posts = [
    { id: P1, user_id: MIA, city: 'melb', body: '红土 3、4 号空着，快来', topic_id: null, floor: 0, venue_id: V1, photo_count: 0, photos: [], tone: '', replies_open: true, publish_at: iso(2), balls: 4, replies: 1, mine: false, my_ball: false },
    { id: P2, user_id: JAY, city: 'melb', body: '看了十遍教学视频，反手还是不听话', topic_id: 'brain', floor: 31, venue_id: null, photo_count: 0, photos: [], tone: '', replies_open: true, publish_at: iso(25), balls: 0, replies: 0, mine: false, my_ball: false },
    { id: P3, user_id: ME, city: 'melb', body: '今晚有人打夜场吗', topic_id: null, floor: 0, venue_id: V1, photo_count: 0, photos: [], tone: '', replies_open: true, publish_at: iso(70), balls: 1, replies: 0, mine: true, my_ball: false },
    { id: P4, user_id: JAY, city: 'melb', body: '旧的下线话题里的一条', topic_id: 'ootd', floor: 12, venue_id: null, photo_count: 0, photos: [], tone: '', replies_open: true, publish_at: iso(200), balls: 2, replies: 0, mine: false, my_ball: true }];
  S.replies = { [P1]: [{ id: 501, user_id: JAY, to_user: null, body: '我晚点到', created_at: iso(1), mine: false, hidden: false }] };
  const feedOut = () => ({ posts: S.posts, next: null, topics: S.topics || { brain: { id: 'brain', title: '脑子会了，身体没会', kind: 'evergreen' } }, profiles: prof });
  S.venues = VENUES;
  if (o.data) { S.posts = o.data.posts; S.replies = o.data.replies; S.venues = o.data.venues; Object.assign(prof, o.data.profiles); Object.assign(S.topics = {}, o.data.topics || {}) }
  const side = async c => {
    const { r, u, m, p, J } = c;
    const body = p.startsWith('/api/sideline/photos/') ? null : c.body;
    if (p.startsWith('/api/sideline/') && m !== 'GET') { const k = m + ' ' + p.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, x => ({ [P1]: 'P1', [P2]: 'P2', [P3]: 'P3', [P4]: 'P4', [P5]: 'P5' })[x] || x); S.log.push(k); S.bodies[k] = body; (S.idk[k] ||= []).push(r.request().headers()['idempotency-key'] || null) }
    if (m === 'GET') {
      if (S.phMock && p.startsWith('/api/sideline/photo/')) { const dly = S.phDelayBy ? (S.phDelayBy[p.split('/').pop().replace(/-[tfb]$/, '')] || 0) : S.phDelay; if (dly) await new Promise(q => setTimeout(q, dly)); const old = u.searchParams.get('x') === 'old'; (S.phGets ||= []).push(p.split('/').pop() + '?x=' + u.searchParams.get('x') + ' ' + (old ? 410 : 200)); return old ? J(410, { error: 'photo_expired' }) : r.fulfill({ status: 200, contentType: 'image/jpeg', body: S.jpg }) }
      if (p === '/api/sideline/config') { const v = +u.searchParams.get('v') || 0; S.cfgGets = (S.cfgGets || 0) + 1; if (v >= S.cfgV) return J(200, { version: S.cfgV, same: true }); return J(200, { version: S.cfgV, published_at: iso(60), config: S.cfg }) }
      if (p === '/api/sideline/feed') { S.feedGets++; if (S.feedDown) return r.abort(); if (S.onFeed) S.onFeed(S);   // 测试钩子：每次读 feed 时可往 S.posts 塞「别人的新动态」（代替旧的 INCOMING 推送模拟）
      if (S.pendingNew) { S.posts = [S.pendingNew, ...S.posts]; S.pendingNew = null }
      if (!S.pageSize) return J(200, feedOut());
      // 翻页（只在设了 S.pageSize 时）：游标 = 上一页最后一条的 id；支持 topic / venue 筛选，同真接口
      const q = u.searchParams, all = S.posts.filter(x => (!q.get('topic') || x.topic_id === q.get('topic')) && (!q.get('venue') || x.venue_id === q.get('venue'))), from = q.get('before') ? all.findIndex(x => x.id === q.get('before')) + 1 : 0, page = all.slice(from, from + S.pageSize);
      (S.feedQ ||= []).push(u.search); if (S.failMore && q.get('before')) return J(500, { error: 'server' });
      return J(200, { ...feedOut(), posts: page, next: from + S.pageSize < all.length ? page[page.length - 1].id : null }) }
      if (p === '/api/sideline/mine') { S.log.push('GET /api/sideline/mine'); return J(200, { posts: S.mine || [], next: null, topics: feedOut().topics, profiles: prof }) }
      const mm = p.match(/^\/api\/sideline\/posts\/([0-9a-f-]{36})$/);
      if (mm) { S.detailGets++; if (S.detailDelay) await new Promise(q => setTimeout(q, S.detailDelay));   /* 详情晚回（点开通知时回复还没读进来） */ const x = S.posts.find(q => q.id === mm[1]) || (S.extra || []).find(q => q.id === mm[1]); if (!x) return J(404, { error: 'not_found' }); const px = S.freshPh ? { ...x, photos: (x.photos || []).map(q => Object.fromEntries(Object.entries(q).map(([k, v]) => [k, typeof v === 'string' ? v.replace('x=old', 'x=new') : v]))) } : x; return J(200, { post: { ...px, status: 'visible', public: !x.old }, replies: S.replies[x.id] || [], topics: feedOut().topics, profiles: prof }) }
    }
    if (p.startsWith('/api/sideline/photos/') && m === 'PUT') { S.putN = (S.putN || 0) + 1; if (S.putDelay) await new Promise(q => setTimeout(q, S.putDelay)); if (S.putFail) return J(400, { error: 'photo_bad' }); return J(200, { key: p.split('/').pop(), size: 1 }) }
    if (p === '/api/sideline/posts' && m === 'POST') { if (S.drop === 'POST ' + p) { S.drop = null; return r.abort() } if (S.postDelay) await new Promise(q => setTimeout(q, S.postDelay)); if (S.failPost) return J(429, { error: S.failPost, detail: 600 }); const x = { id: P5, user_id: ME, city: 'melb', body: body.body, topic_id: body.topic_id || null, floor: body.topic_id ? 32 : 0, venue_id: body.venue_id || null, photo_count: 0, photos: [], tone: '', replies_open: true, publish_at: new Date(NOW).toISOString(), balls: 0, replies: 0, mine: true, my_ball: false }; S.posts = [x, ...S.posts]; return J(200, { id: P5, topic_id: x.topic_id, floor: x.floor, new_topic: false, publish_at: x.publish_at }) }
    if (/\/hide$/.test(p) && m === 'POST') { if (S.failSafe) return J(429, { error: 'rate_limited' }); return J(200, { ok: true }) }
    let mm = p.match(/^\/api\/sideline\/posts\/([0-9a-f-]{36})\/ball$/);
    if (mm) { if (S.failBall) return J(429, { error: 'rate_limited' }); const x = S.posts.find(q => q.id === mm[1]); if (m === 'PUT' && !x.my_ball) { x.my_ball = true; x.balls++ } if (m === 'DELETE' && x.my_ball) { x.my_ball = false; x.balls-- } return J(200, { balls: x.balls }) }
    mm = p.match(/^\/api\/sideline\/posts\/([0-9a-f-]{36})\/replies$/);
    if (mm && m === 'POST') { if (S.drop === 'POST /replies') { S.drop = null; return r.abort() } if (S.failReply) return J(409, { error: 'replies_closed' }); const x = S.posts.find(q => q.id === mm[1]); x.replies++; (S.replies[x.id] ||= []).push({ id: 900 + x.replies, user_id: ME, to_user: body.to || null, body: body.body, created_at: new Date(NOW).toISOString(), mine: true, hidden: false }); return J(200, { id: 900 + x.replies }) }
    mm = p.match(/^\/api\/sideline\/posts\/([0-9a-f-]{36})$/);
    if (mm && m === 'DELETE') { S.posts = S.posts.filter(q => q.id !== mm[1]); return J(200, { ok: true }) }
  };
  await net.install(pg, { DIR: o.DIR, html: o.html, state: S, profiles: prof, handlers: [side] });
  return { S, prof, feedOut, iso, ids: { V1, ME, MIA, JAY, P1, P2, P3, P4, P5 }, VENUES, NOW, J: (r, s, d, h) => r.fulfill({ status: s, contentType: 'application/json', headers: h || {}, body: JSON.stringify(d) }) };
}
module.exports = { signIn, install, fixtureToApi, SBU, U, NOW, ids: { ME, MIA, JAY, LILY: net.ids.LILY } };
