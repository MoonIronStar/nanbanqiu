// 分享链接 /g/码：球局读回来之前用户已经去别处，不能再把那一局盖上来（11-29，同类：扫码球员卡 #896）。
//   为什么：真实模式的球局异步读进来（还可能要按分享码单独取），读完直接打开详情 / 落地页，不看用户这期间点到了哪。
//   查什么（两端，把接口卡住）：① 等待中换到「我的」：停在原处，给可点入口；点入口打开那一局  ② 按分享码单独取的途中换页：同样
//     ③ 看不到的局（未登录 404）且换了页：不自动弹登录框；点入口 → 登录 → 回到球局  ④ 等待中没离开首页：照旧自动打开
//     ⑤ 用快照先打开、用户关掉后最新数据才回来：不重新打开  ⑥ 没换页时走链接的登录面板登录 → 回到球局
//     ⑦ iPhone Safari（登录前先过「添加到主屏幕」引导）：换没换页，登录后都回到球局
//     ⑧ 弹层 / 弹窗（含带「上一层」的、消息浮层）开着时点入口：全部收起，看得到这一局
//   查不到什么：微信内置浏览器、真机（真机清单）。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const V1 = '11111111-1111-4111-8111-111111111111', HOST = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', ME = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const G1 = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', G2 = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', G3 = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const SB = 'https://xosrdkrkfxkdrwldfhac.supabase.co';
const VENUES = [{ id: V1, name: 'Test Tennis Club', short_name: 'Test TC', suburb: 'Malvern', surfaces: ['hard'], courts: 4, lights: true, indoor: false, booking_url: null, lat: -37.86, lng: 145.03 }];
const game = (id, code, now) => ({ id, share_code: code, host_id: HOST, host_nickname: 'Host', host_utr: 5.5, venue_id: V1, venue_name: 'Test Tennis Club', short_name: 'Test TC', starts_at: new Date(now + 30 * 3600e3).toISOString(), duration_min: 120, game_type: 'doubles', capacity: 4, utr_min: 4, utr_max: 6.5,
  note: '', status: 'open', tags: [], visibility: 'public', filled: 0, join_mode: 'approve', city: 'melb', approved_count: 1, pending_count: 0, spots_left: 3 });
const card = (id, nick, no) => ({ id, member_no: no, nickname: nick, last_initial: 'L', utr: 5, utr_estimated: false, avatar_kind: 'letter', avatar_animal: null, avatar_color: 'green', card_theme: 'court', created_at: '2026-01-01T00:00:00Z' });
const gate = () => { let open; const p = new Promise(r => open = r); return { p, open } };
(async () => {
  const b = await chromium.launch({ executablePath: process.env.NBQ_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const f of ['南伴球_PWA.html', '南伴球_Web.html']) {
    const W = f.includes('Web'), tag = s => `${f} ${s}`;
    // S.hold = { '/api/games': promise, ... }：让某个接口停住，模拟打开链接后要等几秒
    const open = async (code, S = {}) => {
      S.hold = S.hold || {}; S.api = [];
      const ctx = await b.newContext({ viewport: W ? { width: 1360, height: 860 } : { width: 390, height: 844 }, userAgent: S.ua }), pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
      await pg.route('https://nanbanqiu.app/**', async r => { const u = new URL(r.request().url()), p = u.pathname; if (!p.startsWith('/api/')) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, f)) });
        const J = (s, d) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(d) }), authed = !!r.request().headers()['authorization']; S.api.push(p + u.search);
        if (S.hold[p]) await S.hold[p];
        const now = S.now || Date.now();
        if (p === '/api/venues') return J(200, { venues: VENUES });
        if (p === '/api/games') return J(200, { games: [game(G1, 'Ab3k', now)], anon: !authed });
        if (p === '/api/game') { const c = u.searchParams.get('code'); if (c === 'Zz9q') return J(200, { game: game(G2, 'Zz9q', now) });
          if (c === 'Priv1' && authed) return J(200, { game: game(G3, 'Priv1', now) }); return J(404, { error: 'not_found' }) }   // Priv1：登录后才看得到
        if (r.request().method() === 'GET') {
          const me = { ...card(ME, 'Sam', 1288), gender: null, club_ids: [], pact_accepted_at: '2026-01-01T00:00:00Z' };
          if (p === '/api/me') return J(200, { registered: true, user: me });
          if (p === '/api/games/mine') return J(200, { games: [], participants: [], profiles: { [ME]: me, [HOST]: card(HOST, 'Host', 1200) } });
          if (p === '/api/invites') return J(200, { invites: [], profiles: {} }) }
        return J(404, { error: 'not_found' }) });
      await pg.route(u => !/^https:\/\/nanbanqiu\.app\//.test(u.toString()), r => r.abort());
      await pg.route(SB + '/**', r => { const v = r.request().url().includes('/verify');
        r.fulfill({ status: v ? 200 : 204, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: v ? JSON.stringify({ access_token: 'AT', refresh_token: 'RT', expires_in: 3600, user: { id: 'sb-1', phone: '61412345678' } }) : '' }) });
      if (S.init) await ctx.addInitScript(S.init.fn, S.init.arg);
      await pg.goto('https://nanbanqiu.app/g/' + code); S.now = await pg.evaluate(() => Date.now()); await pg.settle(400);
      const until = async (fn, n = 40) => { const t0 = Date.now(); while (Date.now() - t0 < n * 200) { try { if (await fn()) return true } catch (_) { } await new Promise(r => setTimeout(r, 100)) } return false };
      const shown = () => pg.evaluate(() => { const d = document.querySelector('#detail'); if (d) return d.classList.contains('show') ? UI.detail : null; if (!UI.landing) return UI.sel; const c = api.byCode(UI.landing); return c ? c.id : null });
      const tab = () => pg.evaluate(() => UI.tab);
      const goTab = t => pg.click(`${W ? '#tabs' : '#tabbar'} [data-tab="${t}"]`);
      const chip = () => pg.evaluate(() => { const c = document.getElementById('lateChip'); return c ? c.innerText.replace(/\s+/g, ' ') : '' });
      const clickChip = () => pg.click('#lateChip');
      const noFx = () => pg.evaluate(() => { const x = document.getElementById('bdgFx'); if (x) x.remove() });
      const login = async () => { await until(async () => !!(await pg.$('#ph'))); await pg.fill('#ph', '0412 345 678'); await noFx(); await pg.click('[data-a="sendCode"]'); await pg.settle(400);
        await pg.waitForFunction(() => typeof document.querySelector('#otp')?.oninput === 'function'); await pg.fill('#otp', '123456'); await pg.waitForFunction(() => typeof ME !== 'undefined' && !!ME, null, { timeout: 10000 }).catch(e => { throw new Error('登录后等 ME 就绪超时（R003）' + '：' + e.message) }) };
      return { pg, ctx, errs, S, until, shown, tab, goTab, chip, clickChip, login };
    };
    const idle = () => new Promise(r => setTimeout(r, 1500));
    const hold = (S, p) => { const g = gate(); S.hold = { ...S.hold, [p]: g.p }; return () => { delete S.hold[p]; g.open() } };

    // ① / ②：公开列表还没回来 / 按分享码单独取的途中，用户换到「我的」
    for (const [name, code, id, path_] of [['① 公开列表读取中换页', 'Ab3k', G1, '/api/games'], ['② 按分享码单独取的途中换页', 'Zz9q', G2, '/api/game']]) {
      const S = {}, release = hold(S, path_), s = await open(code, S);
      if (path_ === '/api/game') if (!(await s.until(async () => S.api.some(a => a.startsWith('/api/game?'))))) throw new Error('等 /api/game 请求发出超时（R003）');
      await s.goTab('mine'); await s.pg.settle(200); release();
      if (!(await s.until(async () => !!(await s.chip()) || (await s.shown()) === id))) throw new Error(tag(name + '：等入口出现或直接打开超时（R003）')); await idle();
      T(tag(name + '：不自动打开，人还在「我的」'), await s.shown() == null && await s.tab() === 'mine', { shown: await s.shown(), tab: await s.tab() });
      T(tag(name + '：给可点的入口'), /球局/.test(await s.chip()), await s.chip());
      if (await s.chip()) { await s.clickChip();
        T(tag(name + '：点入口打开这一局，入口收起'), await s.until(async () => await s.shown() === id) && !(await s.chip()), { shown: await s.shown(), chip: await s.chip() }) }
      T(tag(name + '：没有页面报错'), !s.errs.length, s.errs); await s.ctx.close();
    }
    // ③：看不到的局 + 换了页：不弹登录框打断；点入口 → 登录 → 回到球局
    { const S = {}, release = hold(S, '/api/game'), s = await open('Priv1', S);
      if (!(await s.until(async () => S.api.some(a => a.startsWith('/api/game?'))))) throw new Error('等 /api/game 请求发出超时（R003）'); await s.goTab('mine'); await s.pg.settle(200); release();
      if (!(await s.until(async () => !!(await s.chip()) || !!(await s.pg.$('#ph'))))) throw new Error('等入口或登录框出现超时（R003）'); await idle();
      T(tag('③ 换页后：不自动弹登录框'), !(await s.pg.$('#ph')), await s.chip());
      T(tag('③ 换页后：给「登录后查看」入口'), /登录后查看/.test(await s.chip()), await s.chip());
      if (await s.chip()) { await s.clickChip(); await s.login();
        T(tag('③ 点入口登录后：打开这一局'), await s.until(async () => await s.shown() === G3), { shown: await s.shown(), chip: await s.chip() }) }
      T(tag('③ 没有页面报错'), !s.errs.length, s.errs); await s.ctx.close() }
    // ④：等待中只点了当前所在的首页：照旧自动打开
    { const S = {}, release = hold(S, '/api/games'), s = await open('Ab3k', S);
      await s.goTab('disc'); await s.pg.settle(200); release();
      T(tag('④ 没离开首页：照旧自动打开，不出入口'), await s.until(async () => await s.shown() === G1) && !(await s.chip()), { shown: await s.shown(), chip: await s.chip() }); await s.ctx.close() }
    // ⑥：没换页：链接弹的登录面板登录 → 回到球局
    { const s = await open('Priv1', {});
      if (!(await s.until(async () => !!(await s.pg.$('#ph'))))) throw new Error('等链接的登录框出现超时（R003）'); await s.login();
      T(tag('⑥ 链接的登录面板登录后：打开这一局'), await s.until(async () => await s.shown() === G3), { shown: await s.shown(), chip: await s.chip(), api: s.S.api });
      T(tag('⑥ 没有页面报错'), !s.errs.length, s.errs); await s.ctx.close() }
    // ⑧：别的弹层开着时点入口：收起后打开，不能画在弹层底下
    { const S = {}, release = hold(S, '/api/games'), s = await open('Ab3k', S);
      await s.pg.evaluate(W => { if (W) { openModal('<div class="m-b">别的弹窗</div>'); document.querySelector('#pop').classList.add('show') } else { openSheet('<div>别的弹层</div>'); UI.sheetBack = () => openSheet('<div>上一层</div>') } }, W); release();
      if (!(await s.until(async () => !!(await s.chip())))) throw new Error('等入口出现超时（R003）'); await s.clickChip(); await s.pg.settle(600);
      const left = await s.pg.evaluate(() => [...document.querySelectorAll('#sbg.show,#sheet.show,#mbg.show,#pop.show')].map(e => e.id));
      T(tag('⑧ 弹层开着时点入口：弹层全部收起，看得到这一局'), !left.length && await s.shown() === G1, { left, shown: await s.shown() }); await s.ctx.close() }
    // ⑦：iPhone Safari 登录前多一层引导（引导也是登录的一步）
    if (!W) for (const move of [false, true]) { const name = '⑦ Safari 引导' + (move ? '（换页后点入口）' : '（没换页）');
      const S = { ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' }, release = hold(S, '/api/game'), s = await open('Priv1', S);
      if (!(await s.until(async () => S.api.some(a => a.startsWith('/api/game?'))))) throw new Error('等 /api/game 请求发出超时（R003）'); if (move) await s.goTab('mine'); release();
      if (move) { if (!(await s.until(async () => !!(await s.chip())))) throw new Error('等入口出现超时（R003）'); await s.clickChip() }
      await s.pg.click('[data-a="authAnyway"]'); await s.login();
      T(tag(name + '：登录后打开这一局'), await s.until(async () => await s.shown() === G3), { shown: await s.shown(), chip: await s.chip() }); await s.ctx.close() }
    // ⑤：已登录且有快照：先画出快照里的这一局，用户关掉后最新数据才回来 → 不重新打开
    { const S = {}, s = await open('Ab3k', S);
      await s.login().catch(() => { }); if (!(await s.pg.evaluate(() => !!ME))) { await s.pg.evaluate(() => openAuth(null)); await s.login() }
      if (!(await s.until(async () => await s.pg.evaluate(() => !!localStorage.getItem('nbq_snap'))))) throw new Error('等快照写入超时（R003）');
      const release = hold(S, '/api/games/mine'); await s.pg.reload(); await s.pg.settle(600);
      if (!(await s.until(async () => await s.shown() === G1))) throw new Error('等链接的球局打开超时（R003）');
      T(tag('⑤ 快照先画出这一局'), await s.shown() === G1, { shown: await s.shown() });
      await s.pg.click(W ? '#landRoot [data-a="home"]' : '#detail [data-a="explore"], #detail [data-a="back"]'); await s.goTab('mine'); await s.pg.settle(200); release();
      T(tag('⑤ 最新数据读回来了'), await s.until(async () => await s.pg.evaluate(() => !NBQ_STALE))); await idle();
      T(tag('⑤ 关掉后最新数据回来：不重新打开'), await s.shown() == null && await s.tab() === 'mine', { shown: await s.shown(), tab: await s.tab() });
      T(tag('⑤ 没有页面报错'), !s.errs.length, s.errs); await s.ctx.close() }
  }
  await b.close();
  console.log(`share_link_late: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
