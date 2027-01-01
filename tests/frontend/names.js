// 写个名字就加入（#2181，NBQ_NAMES_ON）：/b/<码> 两端——不登录看座位 · 写名字加入 · 第二场不再问 · 撤销 · 重名改名 · 取消 · 群主移出 / 发到微信群 · 开关关时还是旧清单
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..'), SHOT = process.env.NBQ_SHOT;
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const SB = 'https://xosrdkrkfxkdrwldfhac.supabase.co', U = c => `${c.repeat(8)}-${c.repeat(4)}-4${c.repeat(3)}-8${c.repeat(3)}-${c.repeat(12)}`;
const V1 = U('1'), ME = U('a'), P1 = U('b'), G1 = U('c'), G2 = U('e'), G3 = U('f'), N1 = U('9'), CODE = 'abc123def456';
const VENUES = [{ id: V1, name: 'Test Tennis Club', short_name: 'Test TC', suburb: 'Malvern', surfaces: ['hard'], courts: 4, lights: true, indoor: false, booking_url: null, lat: -37.86, lng: 145.03 }];
const me = { id: ME, member_no: 1288, nickname: 'Sam Lee', last_initial: 'L', utr: 5, utr_estimated: false, avatar_kind: 'letter', avatar_animal: null, avatar_color: 'paper', card_theme: 'court', created_at: new Date().toISOString(), gender: null, club_ids: [V1], pact_accepted_at: new Date().toISOString() };
const acc = (n, x) => ({ name: n, avatar_kind: 'letter', avatar_animal: null, avatar_color: 'paper', seal_roll: 3, ...x });
// 服务器桩：座位和名字按真接口的形状；mine / own 由「谁在看」决定
function world(own) { const now = Date.now(), at = h => new Date(now + h * 3600e3).toISOString();
  const S = { own, name: null, down: false, slow: 0, lost: false, gone: false, log: [], codes: 0, evil: '', games: [
    { id: G1, h: 30, cap: 4, seats: [acc('Han Liu', { host: true }), acc('Amy Chen', { uid: P1 }), { name: '老王', nid: N1 }] },
    { id: G2, h: 56, cap: 4, seats: [acc('Han Liu', { host: true }), { name: null }] },
    { id: G3, h: 80, cap: 2, seats: [acc('Han Liu', { host: true }), { name: '老王', nid: N1 }] }] };
  S.view = () => ({ host: acc(S.evil || 'Han Liu'), own: S.own, name: S.name, games: S.games.map(g => ({ id: g.id, starts_at: at(g.h), duration_min: 90, capacity: g.cap, venue: S.evil || 'Test Tennis Club', city: 'melb', left: g.cap - g.seats.length,
    seats: g.seats.map(s => { const o = { ...s, name: s.name && S.evil ? S.evil : s.name }; if (!S.own) { delete o.uid; delete o.nid } return o }) })) });
  S.rows = () => S.games.map(g => ({ id: g.id, share_code: 'Ab' + g.h, host_id: ME, host_nickname: 'Sam Lee', host_utr: 5, venue_id: V1, venue_name: 'Test Tennis Club', short_name: 'Test TC', starts_at: at(g.h), duration_min: 90, game_type: 'doubles', capacity: g.cap, utr_min: 4, utr_max: 6, note: '', status: 'open', tags: [], visibility: 'public', filled: 0, join_mode: 'approve', city: 'melb', approved_count: 1, pending_count: 0, spots_left: 1 }));
  return S }
async function open(b, f, { own = false, ff = '1' } = {}) { const W = f.includes('Web'), S = world(own), ctx = await b.newContext({ viewport: W ? { width: 1360, height: 860 } : { width: 390, height: 844 }, deviceScaleFactor: SHOT ? 2 : 1 });
  await ctx.addInitScript(v => { try { localStorage.setItem('nbq_ff_names', v); localStorage.setItem('nbq_ff_board', '1'); localStorage.setItem('nbq_ff_avail', '0'); localStorage.setItem('nbq_ff_pn_bar', '0') } catch (_) { } }, ff);
  const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route('https://nanbanqiu.app/**', async r => { const u = new URL(r.request().url()), p = u.pathname; if (!p.startsWith('/api/')) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, f)) });
    const m = r.request().method(), pd = r.request().postData(), body = pd ? JSON.parse(pd) : {}, J = (s, d) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(d) }), g = S.games.find(x => x.id === body.game_id || p.includes(x.id));
    if (m !== 'GET' && p !== '/api/events') S.log.push({ k: m + ' ' + p, body, auth: !!r.request().headers().authorization });
    if (m === 'GET') {
      if (p === '/api/names' && S.down) return r.abort();
      if (p === '/api/names') return S.gone ? J(404, { error: 'not_found' }) : J(200, S.view());
      if (p === '/api/board') return J(200, { host: { id: P1, nickname: 'Han Liu', avatar_kind: 'letter', avatar_color: 'paper', avatar_animal: null, seal_roll: 3 }, own: false, joiner: null, games: [] });
      if (p === '/api/venues') return J(200, { venues: VENUES });
      if (p === '/api/me') return J(200, { registered: true, user: me });
      if (p === '/api/games') return J(200, { games: own ? S.rows() : [] });
      if (p === '/api/games/mine') return J(200, { games: own ? S.rows() : [], participants: own ? S.games.map(x => ({ game_id: x.id, user_id: ME, role: 'host', status: 'approved', created_at: new Date().toISOString(), message: '' })) : [], profiles: { [ME]: me } });
      if (p === '/api/invites') return J(200, { invites: [], profiles: {} });
      return J(404, { error: 'not_found' }) }
    if (p === '/api/me/board') { S.codes++; return J(200, { code: CODE }) }
    if (p === '/api/names/join') { if (S.slow) await new Promise(x => setTimeout(x, S.slow)); if (S.lost) return r.abort(); if (g.seats.some(s => s.name === body.name)) return J(409, { error: 'name_taken' }); if (g.seats.length >= g.cap) return J(409, { error: 'full' }); S.name = body.name; g.seats.push({ name: body.name, mine: 'name' }); return J(200, { name: body.name }) }
    if (p === '/api/names/leave') { g.seats = g.seats.filter(s => !s.mine); return J(200, { left: true }) }
    if (/\/remove$/.test(p)) { const id = p.split('/').slice(-2)[0]; g.seats = g.seats.filter(s => s.nid !== id && s.uid !== id); return J(200, { ok: true }) }
    return J(404, { error: 'not_found' }) });
  await pg.route(SB + '/**', r => { const v = r.request().url().includes('/verify'); r.fulfill({ status: v ? 200 : 204, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: v ? JSON.stringify({ access_token: 'AT', refresh_token: 'RT', expires_in: 3600, user: { id: 'sb-1', phone: '61412345678' } }) : '' }) });
  for (const h of ['cdnjs.cloudflare.com', 'basemaps.cartocdn.com']) await pg.route(`https://${h}/**`, r => r.abort());
  const P = { W, S, pg, errs, ctx, until: (fn, n = 24) => pg.until(fn, n * 300), text: () => pg.evaluate(() => (document.querySelector('#names') || {}).innerText || ''),
    card: k => pg.evaluate(i => { const c = document.querySelectorAll('#names .nm-g')[i]; return c ? { txt: c.innerText, mine: c.querySelectorAll('.nm-s.me').length, join: c.querySelectorAll('[data-nm="join"]').length, on: !!c.querySelector('.nm-h button') } : null }, k),
    toast: () => pg.evaluate(() => document.querySelector('#toast').textContent), sheet: () => pg.evaluate(() => nbqLayer.isOpen() && !!document.querySelector('#nmName')), shot: async n => { if (SHOT) { await pg.settle(400); await pg.screenshot({ path: path.join(SHOT, (W ? 'web-' : 'pwa-') + n + '.png') }) } },
    yes: async t => { await pg.locator('[id^="nbqask"]').getByRole('button', { name: t, exact: true }).click({ timeout: 5000 }) } };
  return P }
async function guest(b, f) { const P = await open(b, f), { pg, S, until } = P, tag = s => `${f} ${s}`;
  await pg.goto('https://nanbanqiu.app/b/' + CODE); await until(async () => !!(await P.card(2)));
  const t = await P.text(), c0 = await P.card(0);
  T(tag('不登录看到三场：标题、座位上的名字、满员、线下补位'), /Han 的球局/.test(t) && /Han/.test(c0.txt) && /Amy/.test(c0.txt) && /老王/.test(c0.txt) && /加入/.test(c0.txt) && /满员/.test((await P.card(2)).txt) && /已有/.test((await P.card(1)).txt), t);
  T(tag('页面不放水平、导航，也没有「发到微信群」'), !/UTR|水平/.test(t) && !/发到微信群/.test(t) && !await pg.evaluate(() => !!document.querySelector('#board')), t);
  T(tag('没有弹层挡着、没去要登录'), !await pg.evaluate(() => !!document.querySelector('.sheet.show,.sheet.on,#ph')));
  await P.shot('1-guest');
  await pg.click(`#names .go[data-g="${G1}"]`); await until(P.sheet);
  T(tag('第一次点空座：要名字，框已聚焦，空名字点不了'), await pg.evaluate(() => document.activeElement.id === 'nmName' && document.querySelector('[data-nm="ok"]').disabled));
  await pg.fill('#nmName', '老王'); await P.shot('2-name'); await pg.press('#nmName', 'Enter'); await until(async () => pg.evaluate(() => !!(document.querySelector('#nmErr') || {}).textContent));
  T(tag('同场重名：弹层还在、写明原因、名字全选、可再点'), await pg.evaluate(() => { const n = document.querySelector('#nmName'); return n.value === '老王' && n.selectionStart === 0 && n.selectionEnd === 2 && !document.querySelector('[data-nm="ok"]').disabled }), await pg.evaluate(() => document.querySelector('#nmErr').textContent));
  await pg.fill('#nmName', '小林'); await pg.click('[data-nm="ok"]'); await until(async () => ((await P.card(0)) || {}).mine === 1);
  const j = S.log.filter(x => x.k === 'POST /api/names/join').pop(), c1 = await P.card(0);
  T(tag('加入：座位上是我、右上「已加入」、这场不能再加'), /小林/.test(c1.txt) && c1.on && c1.join === 0 && !await P.sheet() && j.body.code === CODE && !j.auth, { c1, j });
  T(tag('提示「已加入 · 撤销」'), /已加入/.test(await P.toast()) && /撤销/.test(await P.toast()), await P.toast()); await pg.settle(400); await P.shot('3-joined');
  if (!P.W) T(tag('收起的名字弹层没有露在屏幕顶上'), await pg.evaluate(() => document.querySelector('#sheet').getBoundingClientRect().bottom <= 0), await pg.evaluate(() => document.querySelector('#sheet').getBoundingClientRect().bottom));
  await pg.click(`#names .go[data-g="${G2}"]`); await until(async () => ((await P.card(1)) || {}).mine === 1);
  T(tag('第二场直接进，不再问名字'), !await P.sheet() && S.log.filter(x => x.k === 'POST /api/names/join').pop().body.name === '小林');
  await until(async () => /撤销/.test(await P.toast())); await pg.evaluate(() => [...document.querySelectorAll('#toast button')].find(x => /撤销/.test(x.textContent)).click()); await until(async () => ((await P.card(1)) || {}).mine === 0);
  T(tag('撤销：退出刚加入的那一场，另一场还在'), (await P.card(1)).mine === 0 && (await P.card(0)).mine === 1);
  await pg.goto('https://nanbanqiu.app/b/' + CODE); await until(async () => !!(await P.card(2)));
  T(tag('下次打开还认得我'), (await P.card(0)).mine === 1);
  await pg.click(`#names .nm-s.me[data-g="${G1}"]`); await pg.settle(300); await P.shot('4-cancel'); await P.yes('再想想'); await pg.settle(300);
  T(tag('取消参加先确认：点「再想想」什么都没变'), (await P.card(0)).mine === 1);
  await pg.click(`#names .nm-h button[data-g="${G1}"]`); await pg.settle(300); await P.yes('取消参加'); await until(async () => ((await P.card(0)) || {}).mine === 0);
  T(tag('取消参加：座位空出来'), (await P.card(0)).join === 1 && /已取消参加/.test(await P.toast()), await P.toast());
  S.evil = '<img src=x onerror="window.__xss=1">'; await pg.goto('https://nanbanqiu.app/b/' + CODE); await until(async () => !!(await P.card(2))); await pg.settle(300);
  T(tag('名字 / 昵称 / 球场名里的标签只当文字'), await pg.evaluate(() => !window.__xss && !document.querySelector('#names img') && /<img/.test(document.querySelector('#names').innerText))); S.evil = '';
  S.gone = true; await pg.goto('https://nanbanqiu.app/b/' + CODE); await until(async () => /打不开/.test(await P.text()));
  T(tag('链接停用：说明打不开'), /这个链接打不开了/.test(await P.text()));
  await pg.click('#names [data-nm="home"]'); await pg.settle(400);
  T(tag('回首页：页面收起、地址换成城市页'), await pg.evaluate(() => !document.querySelector('#names') && /^\/melb/.test(location.pathname)));
  T(tag('访客全程没有页面报错'), !P.errs.length, P.errs); await P.ctx.close() }
async function host(b, f) { const P = await open(b, f, { own: true }), { pg, S, until } = P, tag = s => `${f} 群主 ${s}`;
  await pg.goto('https://nanbanqiu.app/'); await pg.settle(600); await pg.evaluate(() => openAuth(null)); await pg.settle(300); await pg.fill('#ph', '0412 345 678'); await pg.click('[data-a="sendCode"]'); await pg.settle(400); await pg.waitForFunction(() => typeof document.querySelector('#otp')?.oninput === 'function');
  await pg.fill('#otp', '123456'); await pg.waitForFunction(() => typeof ME !== 'undefined' && ME && ME.name, null, { timeout: 20000 }); await until(async () => pg.evaluate(() => !!NM.mine));
  T(tag('有球局：名单链接先取好'), S.codes === 1, S.codes);
  if (!P.W) { const got = await pg.evaluate(async id => { const o = []; Object.defineProperty(navigator, 'share', { configurable: true, value: async d => o.push(d) }); wxShare(id); await new Promise(r => setTimeout(r, 900)); return o }, G1);
    T(tag('单场「发到微信群」还是这一场的链接和标题，不换成名单'), got[0] && got[0].url.includes('/g/Ab30') && /Test TC/.test(got[0].title), got) }
  else { const u = await pg.evaluate(id => { const f = shareURL, o = []; shareURL = (x, y) => { o.push(x); return f(x, y) }; try { openShare(id) } finally { shareURL = f } return o }, G1);
    T(tag('网页端单场分享二维码还是这一场的链接'), u.some(x => x.includes('/g/Ab30')) && !u.some(x => x.includes('/b/')), u) }
  await pg.evaluate(() => { if (typeof closeSheet === 'function') closeSheet(); else closeModal(); if (typeof go === 'function') go('mine', true); else { UI.tab = 'mine'; render() } }); await pg.settle(500); await P.shot('5-entry');
  await pg.click('[data-nm="own"]'); await until(async () => !!(await P.card(2)));
  T(tag('「我的球局」进名单页：自己那页、底部「发到微信群」、空位不能点'), /我的球局/.test(await P.text()) && /发到微信群/.test(await P.text()) && (await P.card(0)).join === 0, await P.text()); await P.shot('6-host');
  await pg.click(`#names [data-nm="kick"][data-g="${G1}"][data-k="2"]`); await pg.settle(300); await P.yes('移出'); await until(async () => !/老王/.test(((await P.card(0)) || {}).txt || '老王'));
  await pg.click(`#names [data-nm="kick"][data-g="${G1}"][data-k="1"]`); await pg.settle(300); await P.yes('移出'); await until(async () => !/Amy/.test(((await P.card(0)) || {}).txt || 'Amy'));
  const ks = S.log.filter(x => /remove$/.test(x.k)).map(x => x.k);
  T(tag('移出写名字的人和有账号的人：各走各的接口'), ks.join() === [`POST /api/games/${G1}/names/${N1}/remove`, `POST /api/games/${G1}/players/${P1}/remove`].join(), ks);
  const sent = await pg.evaluate(async () => { const o = []; Object.defineProperty(navigator, 'share', { configurable: true, value: async d => o.push(d) }); document.querySelector('#names [data-nm="send"]').click(); await new Promise(r => setTimeout(r, 900)); return o });
  T(tag('底部按钮发出同一个链接'), sent[0] && sent[0].url.includes('/b/' + CODE), sent);
  await pg.click('#names [data-nm="home"]'); await pg.settle(300); T(tag('返回：回到我的球局，地址没变过'), await pg.evaluate(() => !document.querySelector('#names') && !/\/b\//.test(location.pathname)));
  T(tag('全程没有页面报错'), !P.errs.length, P.errs); await P.ctx.close() }
// 提示里的「撤销」不靠页面数据：回了首页、重读失败、另一笔还没完，都要真的退掉；弹层关掉后失败要有提示
async function undo(b, f) { const P = await open(b, f), { pg, S, until } = P, tag = s => `${f} 撤销 ${s}`;
  const click = async () => { await until(async () => /撤销/.test(await P.toast())); await pg.evaluate(() => [...document.querySelectorAll('#toast button')].find(x => /撤销/.test(x.textContent)).click()) };
  const seat = k => S.games[k].seats.some(s => s.mine), left = id => S.log.some(x => x.k === 'POST /api/names/leave' && x.body.game_id === id), join = k => pg.click(`#names .go[data-g="${S.games[k].id}"]`);
  const visit = async () => { await pg.goto('https://nanbanqiu.app/b/' + CODE); await until(async () => !!(await P.card(2))) };
  await visit(); await join(0); await until(P.sheet); await pg.fill('#nmName', '小林'); S.slow = 1200; S.lost = true; await pg.click('[data-nm="ok"]'); await pg.evaluate(() => nbqLayer.close());
  T(tag('等回应时关掉弹层、没加成：提示条说明'), await until(async () => { const t = await P.toast(); return !!t && !/已加入/.test(t) }) && !seat(0), await P.toast()); S.slow = 0; S.lost = false;
  await join(0); await until(P.sheet); await pg.fill('#nmName', '小林'); await pg.click('[data-nm="ok"]'); await until(async () => seat(0) && /撤销/.test(await P.toast())); await pg.click('#names [data-nm="home"]'); await click();
  T(tag('回首页后点也退得掉'), await until(async () => left(G1) && !seat(0)) && await until(async () => /已取消参加/.test(await P.toast())), await P.toast());
  await visit(); S.log.length = 0; S.down = true; await join(0); await click(); T(tag('加入后重读断网，点也退得掉'), await until(async () => left(G1) && !seat(0)), S.log); S.down = false;
  await visit(); S.log.length = 0; await join(0); await until(async () => ((await P.card(0)) || {}).mine === 1 && /撤销/.test(await P.toast())); S.slow = 1200; await join(1); await click();
  T(tag('另一场正在加入时点：等它完再退第一场'), await until(async () => left(G1) && !seat(0) && seat(1)), S.log); T(tag('没有页面报错'), !P.errs.length, P.errs); await P.ctx.close() }
async function off(b, f) { const P = await open(b, f, { ff: '0' }), { pg } = P;
  await pg.goto('https://nanbanqiu.app/b/' + CODE); const up = await P.until(async () => pg.evaluate(() => !!document.querySelector('#board')));
  T(`${f} 开关关着：还是旧清单页，没有新页面和新入口`, up && await pg.evaluate(() => !!document.querySelector('#board') && !document.querySelector('#names') && !/微信群名单/.test(bhEntry() || ''))); await P.ctx.close() }
(async () => { const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  await Promise.all(['南伴球_PWA.html', '南伴球_Web.html'].map(async f => { for (const fn of [guest, host, undo, off]) try { await fn(b, f) } catch (e) { T(`${f} ${fn.name} 跑完`, false, String(e.stack).slice(0, 500)) } }));
  await b.close(); console.log(`\nnames: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0) })();
