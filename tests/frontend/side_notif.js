// 第八批 F2：场边通知进消息列表 + 场边埋点。
// #369 D2c-2f（12-12）：迁到真实模式（nanbanqiu.app + 假接口 side_net_mock，夹具转成 feed 形状）。真实模式下合并在数据库里（sb_notify_ball / sb_notify_reply，
//   规则由 tests/pg/sb_api.mjs、tests/unit/side_rules.mjs 测），前台只读 GET /api/notifications：这里往假接口放「服务器合并好的行」，验
//   进消息列表、文字 = server/notify/rules.mjs、头像、不紧急、已不在 / 屏蔽、点开去处（回复滚到那条）、已读同步、前台不再自造、退出后清空。
// 网页端（文件末尾一段，12-12 从 web_side.js 搬来，同批迁真实模式）：通知弹层、导航红点、桌面横幅点开、点开去处、已不在。
// 埋点：12 个场边事件 + 举报 / 屏蔽 都按字典的 props 发出（键名逐个一致）。
const { chromium } = require('playwright'); const { SB_FIXTURE_JS } = require('../lib/side_fixture.js'); const M = require('../lib/side_net_mock.js'); const path = require('path'), fs = require('fs'), url = require('url');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x).slice(0, 400))) };
const FAKE = M.NOW + 60e3;   // 和假接口同一个「现在」（墨尔本下午三点多，白天，不在夜间顺延）
const SPEC = {}; for (const l of fs.readFileSync(path.join(__dirname, '..', 'spec', 'events_spec.md'), 'utf8').split('\n')) {
  const c = l.match(/^\| ([a-z0-9_]+) \| ([^|]+) \| ([CS]) \| [^|]+ \| ([^|]+) \|$/); if (c) SPEC[c[1]] = { cat: c[2].trim(), props: c[4].trim() === '—' ? [] : c[4].replace(/\([^)]*\)/g, '').split(',').map(s => s.trim()) } }
const PID = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;   // 夹具第 n 条在假接口里的 id（M.fixtureToApi 同一写法）
(async () => {
  const { pushText } = await import(url.pathToFileURL(path.join(__dirname, '..', '..', 'server', 'notify', 'rules.mjs')).href);
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await ctx.addInitScript(ts => { const off = ts - Date.now(), D = Date; class FD extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + off) } static now() { return D.now() + off } } window.Date = FD; window.AN_LOG = [] }, FAKE);
  const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
  const data = M.fixtureToApi(SB_FIXTURE_JS);
  // 夹具照片换成真实模式的照片对象（有图地址才画成照片：详情大图、分享要用）
  for (const x of data.posts) x.photos = x.photos.map((q, k) => ({ idx: k, w: q.w || 1200, h: q.h || 1600, state: 'ok', t: `/api/sideline/photo/${q.key}-t?x=1`, url: `/api/sideline/photo/${q.key}-f?x=1`, b: '' }));
  // 夹具里我的发布都带照片：加一条我自己的纯文字帖，给「重新发布」用
  data.posts.splice(3, 0, { id: PID(990), user_id: M.ids.ME, city: 'melb', body: '今晚有人打夜场吗，三号场', topic_id: null, floor: 0, venue_id: null, photo_count: 0, photos: [], tone: '', replies_open: true, publish_at: new Date(M.NOW - 30 * 60e3).toISOString(), balls: 0, replies: 0, mine: true, my_ball: false });
  const { S: MS } = await M.install(pg, { DIR, data });
  await M.signIn(pg);
  const W = ms => pg.settle(ms), E = (f, a) => pg.evaluate(f, a);   // E2：W = 页面安静了就继续，最多等原来那么久
  MS.jpg = Buffer.from(await E(() => { const c = document.createElement('canvas'); c.width = 60; c.height = 80; const g = c.getContext('2d'); g.fillStyle = '#c60'; g.fillRect(0, 0, 60, 80); return c.toDataURL('image/jpeg', .9).split(',')[1] }), 'base64'); MS.phMock = true;
  const sr = s => pg.locator('#sbHost').locator(s);
  await E(() => { LOC.asked = true; closeSheet();
    window._tt = []; const ot = toast; toast = function (m) { _tt.push(m); return ot.apply(this, arguments) } });
  await pg.click('#tabbar [data-tab="side"]');
  await pg.waitForFunction(() => { const r = document.querySelector('#sbHost')?.shadowRoot; return r && r.querySelectorAll('[data-s="home"] .ln').length > 5 }, null, { timeout: 15000, polling: 50 }); await W(300);
  const { MIA, JAY } = M.ids;
  // 服务器合并好的一行（GET /api/notifications 的形状）；pull = 换成这些行再让页面读一次
  let NID = 1000; const row = (kind, post, o = {}) => ({ id: ++NID, kind, game_id: null, invite_id: null, actor_id: o.actor || MIA, read_at: o.read ? new Date(FAKE).toISOString() : null, created_at: new Date(o.at || FAKE - 60e3).toISOString(),
    sb_post_id: typeof post === 'string' ? post : PID(post), sb_reply_id: o.rid ?? null, sb_count: o.count || 1, sb_post_body: o.pb ?? null, sb_photos: o.ph || 0, sb_reply_body: o.rb ?? null, sb_gone: !!o.gone });
  const pull = async rows => { MS.notifs = rows; return E(() => nbqPullNotifs()) };
  const SB = () => E(() => NOTIFS.filter(n => n.kind.startsWith('sb_')).map(n => ({ id: n.id, kind: n.kind, post: n.sb_post_id, count: n.sb_count, an: n.an, read: n.read, rid: n.sb_reply_id, t: ntfText(n) })));

  // ---- 网球 ----
  T('服务器的场边通知读进来：有新的未读', await pull([row('sb_ball', 21, { pb: '下午四点的影子，比我打得好看' })]) === true);
  let L = await SB();
  T('别人点我的发布 → 一条 sb_ball，给我', L.length === 1 && L[0].kind === 'sb_ball' && L[0].post === PID(21) && await E(() => NOTIFS.find(n => n.kind === 'sb_ball').user_id === ME.id), L);
  T('文字：「Mia 给你点了赞」+ 引用发布（名字 = 场边名片）', L[0].t[0] === 'Mia 给你点了赞' && L[0].t[1] === '「下午四点的影子，比我打得好看」', L[0].t);
  T('消息红点算上场边的未读', await E(() => NOTIFS.filter(n => !n.read).length) === 1 && await E(() => typeof nrUnread === 'function' ? nrUnread() : 1) >= 1);
  await pull([row('sb_ball', 21, { actor: JAY, count: 3, pb: '下午四点的影子，比我打得好看' })]); L = await SB();
  T('数据库合并好的（人数 3、名字 = 最近的人）→「阿杰 和另外 2 人给你点了赞」', L.length === 1 && L[0].count === 3 && L[0].an === '阿杰' && L[0].t[0] === '阿杰 和另外 2 人给你点了赞', L);

  // ---- 回复 ----
  await pull([row('sb_reply', 21, { rid: 2102, rb: '这张构图我喜欢' })]); L = await SB();
  T('回复我的发布 → sb_reply，正文是回复内容', L.length === 1 && L[0].kind === 'sb_reply' && L[0].t[0] === 'Mia 回复了你' && L[0].t[1] === '这张构图我喜欢' && L[0].rid === 2102, L);
  await pull([row('sb_reply', 21, { actor: JAY, count: 2, rid: 2102, rb: '明天还去吗' })]); L = await SB();
  T('合并后的文字「阿杰 等 2 人回复了你」', L[0].t[0] === '阿杰 等 2 人回复了你' && L[0].t[1] === '明天还去吗', L[0].t);
  await pull([row('sb_reply_to', 4, { rid: 401, rb: '好，我也差不多那个点到' })]); L = await SB();
  T('别人的发布下回复我 → sb_reply_to', L.length === 1 && L[0].kind === 'sb_reply_to' && L[0].t[1] === '好，我也差不多那个点到', L);
  await pull([row('sb_reply_to', 4, { actor: '99999999-9999-4999-8999-999999999999', rb: '注销的人' }), { ...row('sb_reply', 4), sb_post_id: null }]); L = await SB();
  T('触发的人没有名片（注销）→「一位球友」；没有发布 id 的行不显示', L.length === 1 && L[0].an === '一位球友', L);

  // 看球帖的通知（ADR 0035）：点开回看球页的帖子详情，不进场边
  await pull([{ ...row('sb_reply', 21, { rid: 2102, rb: '看台见' }), sb_scene: 'ao27' }]);
  const hash = await E(async () => { nrOpen(NOTIFS.find(n => n.sc === 'ao27')); await new Promise(r => setTimeout(r, 100)); const h = location.hash; location.hash = '#/'; return h });
  T('看球帖的回复通知 → #/ao/t/<帖子>（场边帖不受影响）', hash === '#/ao/t/' + PID(21), hash);
  await W(300);

  // ---- 前台不再自造（真实模式下通知只由服务器生成） ----
  T('真实模式：场边前台的本机合并不动作（不和服务器那条重复）', await E(id => { const k = NOTIFS.length; sbNtf({ kind: 'sb_reply', post: { id }, reply: { id: 1, x: '本机', t: Date.now() }, actor: { n: 'Z', c: '#000' } }); sbNtf({ kind: 'sb_ball', post: { id }, on: true, actor: { n: 'Z', c: '#000' } }); return NOTIFS.length === k }, PID(21)));

  // ---- 文字 = server/notify/rules.mjs ----
  await pull([row('sb_ball', 22, { ph: 1 }), row('sb_ball', 21, { actor: JAY, count: 2, pb: '今天的夜场灯特别亮，打到十点半都不想走，大家明天还来吗？' }),
    row('sb_reply', 21, { rid: 2101, rb: '一定来！明天七点半我在三号场等你们，带上新买的球，顺便试试新拍子，打完一起去吃宵夜怎么样' }), row('sb_reply_to', 4, { rid: 401, rb: '收到' })]);
  const cmp = await E(() => NOTIFS.filter(n => n.kind.startsWith('sb_')).map(n => ({ n: { kind: n.kind, sb_count: n.sb_count }, ctx: { actorName: n.an, sb: { post_body: n.pb, photos: n.ph, reply_body: n.rb } }, t: ntfText(n) })));
  const bad = cmp.filter(c => { const r = pushText(c.n, c.ctx); return r.title !== c.t[0] || r.body !== c.t[1] });
  T(`4 条（网球 只有照片 / 长文字合并 2 人、回复 长内容、回复我）的文字和推送（rules.mjs）逐字一致`, cmp.length === 4 && bad.length === 0, bad.map(c => [c.t, pushText(c.n, c.ctx)]));
  T('只有照片 →「你的照片」；长内容截断带 …', cmp.some(c => c.t[1] === '你的照片') && cmp.some(c => /…」$/.test(c.t[1])) && cmp.some(c => c.t[1].length === 41 && c.t[1].endsWith('…')), cmp.map(c => c.t));

  // ---- 不紧急、不发邮件、过时 ----
  T('不紧急（夜里顺延，NR_LOW）、不发邮件（EM_KIND 没有）', await E(() => ['sb_ball', 'sb_reply', 'sb_reply_to'].every(k => NR_LOW.has(k) && !EM_KIND[k] && nrPri({ kind: k }) === 2)));
  T('列表头像：场边的字母头像（不是南伴球标识）', await E(() => { const n = NOTIFS.find(n => n.kind === 'sb_ball' && n.an === '阿杰'); return /class="av sbav"/.test(nrAv(n, {})) && nrAv(n, {}).includes('>' + [...n.an][0] + '<') }));
  T('夜里 23 点的场边提醒会顺延（城市 quiet）', await E(() => { const t = Date.now() + 9 * 36e5; return nrQuiet(t) > t }));
  await pull([row('sb_ball', 21, { pb: 'x' }), row('sb_ball', 'aaaaaaaa-0000-4000-8000-000000000001', { gone: true })]);
  T('服务器判的已不在（sb_gone）→ 过时；没判的不过时（本机没读进来的发布不算不在）', await E(() => nrStale(NOTIFS.find(n => n.sb_gone)) === '发布已不在' && nrStale(NOTIFS.find(n => !n.sb_gone)) === null));
  await E(() => SBV.bl.add('Mia'));
  T('屏蔽了对方 → 不提醒', await E(() => nrStale(NOTIFS.find(n => !n.sb_gone)) === '有屏蔽关系'));
  await E(() => SBV.bl.clear());
  const gone = await E(() => NOTIFS.find(n => n.sb_gone).id);
  await E(() => { go('notif'); UI.msgTab = 'ntf'; renderNotif() }); await W(300);
  T('消息页列表里有场边通知（文字 + 场边头像）', await pg.locator(`[data-ntfo="${gone}"]`).count() === 1 && /给你点了赞/.test(await pg.locator(`[data-ntfo="${gone}"]`).innerText()) && await pg.locator(`[data-ntfo="${gone}"] .sbav`).count() === 1);
  // 超过一天的通知按天显示（12-03 逃逸「70 小时前」）：看页面上的字
  await E(id => { NOTIFS.find(n => n.id === id).at = Date.now() - 70 * 36e5; renderNotif() }, gone);
  const tm = await pg.locator(`[data-ntfo="${gone}"] .tm`).innerText();
  T('70 小时前的通知显示「3 天前」', tm === '3 天前', tm);
  await pg.locator(`[data-ntfo="${gone}"]`).click(); await W(900);
  T('点开已不在的（详情读不到）→ 「这条已经不在了」，留在消息页，标为已读', (await E(() => _tt)).includes('这条已经不在了') && await E(() => UI.tab) === 'notif' && await E(id => NOTIFS.find(n => n.id === id).read, gone), await E(() => _tt));
  await E(() => nbqFlushReads());
  T('已读同步给服务器（POST /api/notifications/read 带这条 id）', (MS.reads || []).includes(gone), MS.reads);
  // 只删了回复、发布还在（12-13，#1318 复核）：服务器判 sb_gone，但发布正文还给（看得到）→ 原因是「回复已不在」；点开 → 打开那条发布、提示「这条回复已经不在了」，不去找那条回复
  await pull([row('sb_reply', 21, { rid: 2199, pb: '下午四点的影子，比我打得好看', gone: true })]); const rg = await E(() => NOTIFS.find(n => n.kind === 'sb_reply'));
  T('只删了回复 → 过时原因「回复已不在」（发布不在才是「发布已不在」）', await E(id => nrStale(NOTIFS.find(n => n.id === id)), rg.id) === '回复已不在' && await E(() => nrStale({ ...NOTIFS.find(n => n.kind === 'sb_reply'), pb: '', ph: 0 })) === '发布已不在');
  await E(() => { _tt.length = 0; go('notif'); UI.msgTab = 'ntf'; renderNotif() }); await W(300);
  await pg.locator(`[data-ntfo="${rg.id}"]`).click(); await W(900);
  const rgo = await E(() => ({ tab: UI.tab, open: String(SBV.open), tt: _tt.slice() }));
  T('点开回复已删的 → 打开那条发布 + 提示「这条回复已经不在了」', rgo.tab === 'side' && rgo.open === PID(21) && rgo.tt.includes('这条回复已经不在了') && !rgo.tt.includes('这条已经不在了'), rgo);
  await E(() => document.querySelector('#sbHost').shadowRoot.querySelector('[data-shut]').click()); await W(300); MS.notifs = [];

  // ---- 点开去处 ----
  await E(() => { AN_LOG.length = 0 });
  await pull([row('sb_reply', 21, { actor: JAY, count: 2, rid: 2102, rb: '我也想去拍' })]); const nr = await E(() => NOTIFS.find(n => n.kind === 'sb_reply'));
  await E(() => { go('notif'); UI.msgTab = 'ntf'; renderNotif() }); await W(300);
  MS.detailDelay = 1200;   // 详情比弹层（380ms）晚回：回复要等读进来再定位
  await pg.locator(`[data-ntfo="${nr.id}"]`).click(); await W(900);
  T('点开回复通知 → 场边页，打开那条发布', await E(() => UI.tab) === 'side' && await E(() => String(SBV.open)) === PID(21) && await E(() => document.querySelector('#sbHost').shadowRoot.querySelector('.dev').classList.contains('sheeting')), { tab: await E(() => UI.tab), open: await E(() => SBV.open) });
  await pg.waitForFunction(() => { const sh = document.querySelector('#sbHost').shadowRoot, rs = sh.querySelector('.sheet .rs'); return rs && rs.children.length >= 3 && [...rs.children].some(r => { const b = r.getBoundingClientRect(), c = sh.querySelector('.sh-sc').getBoundingClientRect(); return r.getAnimations().length && b.top >= c.top && b.top <= c.bottom }) }, null, { timeout: 5000, polling: 50 }).catch(e => { throw new Error("等回复读进来并闪一下超时：" + e.message) });
  const hl = await E(rid => { const x = SBV.L.find(x => x.id === SBV.open), i = x.r.findIndex(r => r.id === rid), sh = document.querySelector('#sbHost').shadowRoot, row = sh.querySelector('.sheet .rs').children[i], c = sh.querySelector('.sh-sc');
    return { i, txt: row && row.textContent, want: x.r[i] && x.r[i].x, top: row && row.getBoundingClientRect().top, ch: c.getBoundingClientRect(), anim: row ? row.getAnimations().length : -1 } }, nr.sb_reply_id);
  T('滚到那条回复并闪一下（在可见范围内）', hl.i >= 0 && hl.want && (hl.txt || '').includes(hl.want) && hl.top >= hl.ch.top && hl.top <= hl.ch.bottom && hl.anim === 1, hl);
  await W(1800);
  MS.detailDelay = 0;
  T('闪完不留动画', await E(() => document.querySelector('#sbHost').shadowRoot.querySelector('.sheet .rs').getAnimations({ subtree: true }).length === 0));
  T('点开记 notif_open（list）+ sb_post_view（via notif）', await E(id => AN_LOG.some(e => e.ev === 'notif_open' && e.props.kind === 'sb_reply' && e.props.from === 'list') && AN_LOG.some(e => e.ev === 'sb_post_view' && e.props.via === 'notif' && String(e.props.post_id) === id), PID(21)), await E(() => AN_LOG.map(e => [e.ev, e.props])));
  await E(() => document.querySelector('#sbHost').shadowRoot.querySelector('[data-shut]').click()); await W(300);
  await E(() => { SBV.api.album() }); await W(300);
  await pull([row('sb_ball', 22, { ph: 1 })]);
  await E(() => nrOpen(NOTIFS.find(n => n.kind === 'sb_ball'))); await W(900);   // 横幅、列表、系统推送点开都走 nrOpen
  T('在场边页（相册盖着）点开 → 相册收起，打开那条发布', await E(() => String(SBV.open)) === PID(22) && !(await E(() => SBV.album)), { open: await E(() => SBV.open), album: await E(() => SBV.album) });
  await E(() => document.querySelector('#sbHost').shadowRoot.querySelector('[data-shut]').click()); await W(300);
  MS.notifs = [];

  // ---- 埋点 ----
  await E(() => { AN_LOG.length = 0 }); const sh = s => E(s => document.querySelector('#sbHost').shadowRoot.querySelector(s)?.click(), s);
  const first = await E(() => String(SBV.L.find(x => !x.mine && !x.closed && Date.now() - x.t < 864e5 && !(SBV.pend || []).includes(x)).id));
  await sr(`[data-s="home"] [data-ball="${first}"]`).first().click(); await W(500);
  await sh(`[data-s="home"] [data-ln="${first}"]`); await W(500); if (!(await E(() => SBV.open))) await E(id => SBV.api.open(id), first); await W(300);
  await sr('.sheet [data-rin]').fill('我也去'); await W(100); await sr('.sheet [data-rsend]').click(); await W(400);
  await sr('.sheet [data-menu]').click(); await W(300); await sr('[data-act="report"]').click(); await W(300); await sr('[data-rr="photo"]').click(); await W(300);
  await sh('[data-shut]'); await W(300);
  await sr('[data-in]').fill('风好大'); await W(100); await sr('[data-send]').click(); await W(600);
  const mine = await E(() => SBV.lastMine.id);
  await E(id => SBV.api.open(id), mine); await W(500); await sr('.sheet [data-menu]').click(); await W(300); await sr('[data-act="mute"]').click(); await W(300);
  await sr('.sheet [data-menu]').click(); await W(300); await sr('[data-act="del"]').click(); await W(400);
  const pic = await E(() => String(SBV.L.find(x => x.pics && x.pics.length && !x.mine).id));
  await E(id => SBV.api.open(id), pic); await W(500); await sr('.sheet [data-pic]').first().click(); await W(400); await sh('[data-close]'); await W(200);
  // #450：发布后「重新发布」= 用原文字开发布页；新帖发出去之后才删旧帖（中途取消不丢内容）
  await E(() => { const x = SBV.L.find(x => x.mine && !x.pic && !(x.pics && x.pics.length) && x.x); window._rd = { id: x.id, x: x.x }; SBV.api.open(x.id) }); await W(500);
  await sr('.sheet [data-menu]').click(); await W(300); await sr('[data-act="redo"]').click(); await W(700);
  const rd0 = await E(() => ({ v: document.querySelector('#sbHost').shadowRoot.querySelector('[data-ctext]').value, still: SBV.L.some(x => x.id === _rd.id) }));
  T('重新发布：发布页带着原文字，旧帖还在', rd0.v === await E(() => _rd.x) && rd0.still, rd0);
  await sr('[data-cgo]').click(); await W(1200);
  const rd1 = await E(() => ({ old: SBV.L.some(x => x.id === _rd.id), dup: SBV.L.filter(x => x.mine && x.x === _rd.x).length }));
  T('重新发布：发出后旧帖没了、新帖有 1 条', !rd1.old && rd1.dup === 1, rd1);
  // #450：多图帖子，点详情页第 N 张，大图必须是第 N 张（hero 分支曾漏设 viewI，点谁都是第一张）
  await E(id => SBV.api.open(id), PID(20)); await W(500);
  const vi = []; for (const i of [0, 1, 2]) { await sr(`.sheet .hero .hp[data-pi="${i}"]`).click(); await W(450); vi.push(await E(() => { const im = document.querySelector('#sbHost').shadowRoot.querySelector('.viewer .img'); return Math.round(im.scrollLeft / im.clientWidth) })); await sh('[data-close]'); await W(200) }
  T('详情点第 2、3 张 = 各自的大图（不是第一张）', vi.join() === '0,1,2', vi);
  // 大图里可左右滑：从第 2 张进入，滑到第 3 张，圆点跟着走；再点进去仍是该张
  await sr('.sheet .hero .hp[data-pi="1"]').click(); await W(450);
  const sw = await E(async () => { const R = document.querySelector('#sbHost').shadowRoot, im = R.querySelector('.viewer .img'), on = () => [...R.querySelectorAll('.viewer .vd i')].findIndex(i => i.classList.contains('on')); const a = { n: im.children.length, k0: Math.round(im.scrollLeft / im.clientWidth), d0: on() }; im.scrollTo({ left: 2 * im.clientWidth }); await new Promise(r => setTimeout(r, 500)); a.d1 = on(); return a });
  T('大图左右滑：3 张、从第 2 张进入、滑到第 3 张圆点跟着走', sw.n === 3 && sw.k0 === 1 && sw.d0 === 1 && sw.d1 === 2, sw);
  await sh('[data-close]'); await W(200);
  await E(id => SBV.api.open(id), pic); await W(500);
  await sr('.sheet [data-menu]').click(); await W(300); await sr('[data-act="hide"]').click().catch(() => {}); await W(200);
  const hid = await E(() => AN_LOG.some(e => e.ev === 'sb_hide')); if (!hid) await sr('[data-act="less"]').click().catch(() => {}); await W(300);
  await sr('[data-act="lf"]').click().catch(() => {}); await W(300);
  await E(() => { const x = SBV.L.find(x => x.mine && x.pics && x.pics.length); SBV.api.open(x.id) }); await W(500);
  await sr('.sheet [data-share]').click(); await W(400); await sr('[data-sv]').first().click(); await W(300); await sh('[data-sx]'); await W(300); await sh('[data-shut]'); await W(300);
  await sr('[data-s="home"] [data-topic]').first().click().catch(() => {}); await W(300);
  await E(() => SBV.api.open(SBV.L.find(x => x.w && !x.area && Date.now() - x.t < 864e5).id)); await W(500); await sr('.sheet [data-court]').first().click(); await W(400);
  await E(() => SBV.api.album()); await W(300);
  const LOG = await E(() => AN_LOG.map(e => ({ ev: e.ev, props: e.props })));
  const sbEv = Object.keys(SPEC).filter(k => SPEC[k].cat === '场边'), seen = new Set(LOG.map(e => e.ev));
  T('字典里有 12 个场边事件', sbEv.length === 12, sbEv);
  T('场边事件都发出过（' + sbEv.length + ' 个）', sbEv.every(k => seen.has(k)), sbEv.filter(k => !seen.has(k)));
  const keyBad = LOG.filter(e => SPEC[e.ev] && (e.ev.startsWith('sb_') || /^report_|^user_block/.test(e.ev)) && JSON.stringify(Object.keys(e.props || {}).sort()) !== JSON.stringify([...SPEC[e.ev].props].sort()));
  T('props 键名 = 字典（逐个事件）', keyBad.length === 0, keyBad);
  const g = n => LOG.filter(e => e.ev === n).map(e => e.props);
  T('举报：target_type sb_post、via sideline、原因代码', g('report_open').some(p => p.target_type === 'sb_post' && p.via === 'sideline') && g('report_submit').some(p => p.reason === 'photo' && p.via === 'sideline' && p.target_type === 'sb_post'), [g('report_open'), g('report_submit')]);
  T('发布：via bar、photos 0、topic_kind 在范围里', g('sb_post_submit').some(p => p.via === 'bar' && ['none', 'official', 'user', 'new'].includes(p.topic_kind) && p.photos === 0 && p.later === false), g('sb_post_submit'));
  T('取值都在字典写的范围里', [['sb_ball', 'via', ['tap', 'double']], ['sb_post_view', 'via', ['feed', 'court', 'topic', 'album', 'notif']], ['sb_hide', 'reason', ['none', 'topic', 'user', 'far']], ['sb_share', 'to', ['save', 'instagram', 'xhs']], ['sb_court_view', 'via', ['filter', 'page']]].every(([e, k, vs]) => g(e).every(p => vs.includes(p[k]))), LOG.filter(e => e.ev.startsWith('sb_')));
  T('不记内容（回复、发布的文字不出现在事件里）', !JSON.stringify(LOG).includes('我也去') && !JSON.stringify(LOG).includes('风好大'));

  // ---- 退出登录 ----
  MS.notifs = [row('sb_ball', 21, { pb: 'x' })]; await E(() => nbqPullNotifs());
  await E(() => { sbaLogout(); ME = null; render() }); await W(300);
  T('退出登录：不读通知、本机不留场边通知', await E(() => nbqPullNotifs()) === false && (await E(() => NOTIFS.filter(n => n.kind.startsWith('sb_')).length)) === 0, await SB());

  T('没有脚本错误', errs.length === 0, errs);

  // ---- 网页端（真实模式，网页端 html）：场边通知进通知弹层、导航红点；横幅 / 弹层点开都走 nrOpen；已不在 ----
  // 真实模式下读到新通知只更新红点、不弹页面横幅（球局通知同样如此）：横幅这里用 nrShow（nrDeliver 判定要提醒时调的就是它）验文字和点开去处。
  { const wctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
    await wctx.addInitScript(ts => { const off = ts - Date.now(), D = Date; class FD extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + off) } static now() { return D.now() + off } } window.Date = FD; window.AN_LOG = [] }, FAKE);
    const wp = await wctx.newPage(), werrs = []; wp.on('pageerror', e => werrs.push(e.message));
    const { S: WS } = await M.install(wp, { DIR, html: '南伴球_Web.html', data: M.fixtureToApi(SB_FIXTURE_JS) });
    await wp.goto('https://nanbanqiu.app/'); await wp.settle(800);
    const W = ms => wp.settle(ms), E = (f, a) => wp.evaluate(f, a);
    const sh = s => E(s => document.querySelector('#sbHost').shadowRoot.querySelector(s)?.click(), s);
    const ev = n => E(n => AN_LOG.filter(e => e.ev === n).map(e => e.props), n);
    await E(() => { LOC.asked = true; closeModal(); openAuth(null) }); await W(300);   // 真实登录流程（假 Supabase 放行，/api/me 已注册 → 直接是 Sam）
    await wp.fill('#ph', '0412 345 678'); await wp.locator('[data-a="sendCode"]').first().click();
    if (!await wp.until(() => E(() => !!document.querySelector('#otp')?.oninput), 20000)) throw new Error('网页端登录失败：验码框没出现或没绑上输入事件');
    await wp.fill('#otp', '123456'); await wp.waitForFunction(() => ME && ME.name === 'Sam', null, { timeout: 20000 }); await W(800);
    await E(() => { LOC.asked = true; closeModal(); window._tt = []; const ot = toast; toast = function (m) { _tt.push(m); return ot.apply(this, arguments) } });
    await wp.click('#tabs [data-tab="side"]'); await wp.waitForFunction(() => { const r = document.querySelector('#sbHost')?.shadowRoot; return r && r.querySelectorAll('[data-s="home"] .ln').length > 5 }, null, { timeout: 15000, polling: 50 }); await W(300);
    await wp.click('#tabs [data-tab="mine"]'); await W(300);
    let WID = 5000; const wrow = (kind, post, o = {}) => ({ ...row(kind, post, o), id: ++WID });
    const wpull = async rows => { WS.notifs = rows; return E(() => nbqPullNotifs()) };
    T('网页端：服务器的场边回复通知读进来，有新的未读', await wpull([wrow('sb_reply', 21, { rid: 2102, rb: '这张光影绝了' })]) === true);
    const nid = await E(() => NOTIFS.find(n => n.kind === 'sb_reply').id);
    T('网页端：导航铃铛红点算上场边通知', await E(() => !document.querySelector('#nBadge').hidden && +document.querySelector('#nBadge').textContent >= 1));
    await E(() => togglePop(true)); await W(200);
    const prow = async id => E(id => { const x = document.querySelector(`#pop [data-wn="${id}"]`); return x ? { txt: x.textContent, av: !!x.querySelector('.av.sbav') } : null }, id);
    let pr = await prow(nid);
    T('网页端：通知弹层里有这条：文字同手机端、场边的字母头像', pr && /Mia 回复了你/.test(pr.txt) && /这张光影绝了/.test(pr.txt) && pr.av, pr);
    await E(() => togglePop(false)); WS.notifs[0] = { ...WS.notifs[0], actor_id: M.ids.JAY, sb_count: 2, sb_reply_body: '我也想去拍' }; await E(() => nbqPullNotifs());
    await E(() => togglePop(true)); await W(200); pr = await prow(nid);
    T('网页端：服务器合并后再打开弹层 → 同一条、文字换成「阿杰 等 2 人回复了你」+ 最近一条的内容', pr && /阿杰 等 2 人回复了你/.test(pr.txt) && /我也想去拍/.test(pr.txt), pr);
    await E(() => { AN_LOG.length = 0 });
    await wp.locator(`#pop [data-wn="${nid}"]`).click(); await W(900);
    const op = await E(() => ({ shown: !document.querySelector('#sbScr').hidden && document.querySelector('#layout').hidden, tab: UI.tab, open: String(SBV.open), cls: document.querySelector('#sbHost').shadowRoot.querySelector('.wb>div').className, pop: document.querySelector('#pop').classList.contains('show') }));
    T('网页端：点开 → 弹层收起，切到场边，打开那条发布', op.shown && op.tab === 'side' && op.open === PID(21) && /sheeting/.test(op.cls) && !op.pop, op);
    T('网页端：点开记 sb_post_view（via notif）', (await ev('sb_post_view')).some(p => p.via === 'notif' && String(p.post_id) === PID(21)), await ev('sb_post_view'));
    await sh('[data-shut]'); await W(600);
    await wp.click('#tabs [data-tab="disc"]'); await W(300);
    await wpull([wrow('sb_ball', 22, { actor: JAY, ph: 1 })]);
    await E(() => nrShow(NOTIFS.find(n => n.kind === 'sb_ball'))); await W(300);
    const dn = await E(() => { const d = document.querySelector('#dn'); return d.classList.contains('show') ? d.textContent : '' });
    T('网页端：桌面横幅文字同手机端（阿杰 给你点了赞 / 你的照片）', /阿杰 给你点了赞/.test(dn) && /你的照片/.test(dn), dn);
    await E(() => document.querySelector('#dn').click()); await W(900);
    T('网页端：点桌面横幅 → 场边那条', await E(() => UI.tab) === 'side' && await E(() => String(SBV.open)) === PID(22), { tab: await E(() => UI.tab), open: await E(() => SBV.open) });
    await sh('[data-shut]'); await W(600);
    await wpull([wrow('sb_ball', 'aaaaaaaa-0000-4000-8000-000000000001', { actor: JAY, gone: true })]);
    const gone = await E(() => NOTIFS.find(n => n.sb_gone).id);
    await E(() => togglePop(true)); await W(200); await wp.locator(`#pop [data-wn="${gone}"]`).click(); await W(900);
    T('网页端：点开已不在的 → 「这条已经不在了」', (await E(() => _tt)).includes('这条已经不在了'), await E(() => _tt));
    T('网页端：没有脚本错误', werrs.length === 0, werrs); await wctx.close() }
  console.log(`\n${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
