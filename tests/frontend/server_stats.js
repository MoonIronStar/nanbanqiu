// 游戏化 P0a：真实模式的场次 / 组局 / 好评人数用服务器的数（超过 60 天的历史也算），别人的球员卡 = 服务器；
//   数字变大后一次解锁的老徽章、老等级静默记为已看（不弹仪式、不发通知）；真正新达成的照常庆祝；稀有度只在演示模式显示。
//   和「庆祝延后 48 小时」（0544，nbq_ff_cel48=1）一起：服务器数里含的 48 小时内场次不算进庆祝判断，也不能记成已看。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 700) : '')) };
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const f of ['南伴球_PWA.html', '南伴球_Web.html']) {
    const W = f.includes('Web'), ctx = await b.newContext({ viewport: W ? { width: 1360, height: 860 } : { width: 390, height: 844 } });
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, f)) }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto('https://nanbanqiu.test/'); await pg.settle(500);
    const r = await pg.evaluate(async () => {
      const o = {}, sleep = ms => new Promise(res => setTimeout(res, ms));
      // 演示模式：数字只来自本地数据，和原来一样
      const du = Object.keys(USERS)[0]; o.demoNoSrv = !Number.isFinite(USERS[du].played);
      o.demoRare = bdgRarity('first');
      const log = []; nbqBadgeClaim = async c => { log.push('claim:' + c.join()) }; nbqBadgeSeen = async c => { log.push('seen:' + c) };
      const venues = Object.values(VEN), vid = venues[0].id;
      const card = (id, st) => nbqFromUser({ id, member_no: 9, nickname: id, utr: 5, club_ids: [], ...st });
      const game = (id, hoursAgo) => ({ g: nbqFromGame({ id, host_id: 'me', venue_id: vid, starts_at: Date.now() - hoursAgo * 36e5, duration_min: 60, status: 'open', game_type: 'singles', capacity: 2, utr_min: 4, utr_max: 6 }),
        p: ['me', 'pal'].map(u => nbqFromPart({ game_id: id, user_id: u, role: u === 'me' ? 'host' : 'player', status: 'approved' })) });
      const apply = (meSt, { badges = [], games = [], palSt = { played: 40, hosted: 3, kudos: 7 } } = {}) => { nbqClear();
        const gs = games.map(x => game(...x));
        nbqApply({ ok: true, registered: true, me: 'me', users: { me: card('me', meSt), pal: card('pal', palSt) }, venues, games: gs.map(x => x.g), parts: gs.flatMap(x => x.p), badges, invites: [], blocked: [] }) };
      const fresh = () => { localStorage.clear(); BDG = {}; BDG_SRV = false; BDG_FAIL = false; BDG_T = 0; BDG_SHOWN = new Set(); LVREC = {}; RCQ.length = 0; log.length = 0; bdgClose(true) };
      const popped = () => ({ pending: bdgPending(), lvQ: RCQ.filter(x => x.uid === 'me' && (x.kind === 'levelup' || x.kind === 'badge')).map(x => x.kind + ':' + x.from) });
      const nums = u => { const s = stats(u); return [s.played, s.hosted, s.kudos] };
      BDG_PERSIST = true; renderPanel = () => {};   // 演示面板只画演示球局，真实模式本来就不画
      const OLD = { played: 57, hosted: 12, kudos: 33 };

      // 超过 60 天的历史：本机一场也没有，数字仍是服务器的
      fresh(); apply(OLD);
      o.old = nums('me'); o.lv = stats('me').lv;
      render(); await sleep(1100); await BDG_Q;
      o.quiet = popped(); o.fx = !!document.getElementById('bdgFx');
      o.claimed = ['first', 'ten', 'fifty', 'host10', 'kudos'].filter(c => !log.some(l => l.startsWith('claim:') && l.includes(c)) || !log.includes('seen:' + c));
      o.rare = bdgRarity('fifty'); bdgShow('me', 'fifty'); o.rareText = document.getElementById('bdgFx').textContent.includes('% 的球友'); bdgClose(true);
      // 读入之后才结束的球局：在服务器数上加 1；读入之前结束的不重复算
      apply(OLD, { games: [['g1', 30]] }); o.noDouble = nums('me')[0];
      USERS.me.stats_at = Date.now() - 40 * 36e5; o.plusOne = nums('me')[0];
      // 别人的球员卡 = 服务器（本机只认识 1 场一起打的）
      apply(OLD, { games: [['g1', 30]] }); o.pal = nums('pal');
      // 静默过一次之后，真正新达成的照常庆祝
      const had = ['first', 'ten', 'fifty', 'host10', 'kudos'].map(code => ({ code, earned_at: '2026-12-01T00:00:00Z', seen_at: '2026-12-01T00:01:00Z' }));
      bdgClose(true); BDG_T = 0; apply({ ...OLD, played: 100 }, { badges: had }); o.newOne = bdgPending();
      // 服务器徽章记录读失败：历史的也不弹
      fresh(); apply(OLD, { badges: null }); o.readFail = popped().pending;
      // 新球友的第一场（本机就看得到）：照常庆祝，不能被静默
      fresh(); apply({ played: 1, hosted: 1, kudos: 0 }, { games: [['g1', 3]] }); o.firstEver = bdgPending();
      // 先用旧快照（没有服务器数字）画过，再读到最新：不补弹升级和老徽章
      fresh(); apply({}); BDG_T = 0; bdgCheck(true); RCQ.length = 0; BDG_T = 0; apply(OLD); o.afterSnap = popped();
      // 接口没带这些字段（旧服务器）：退回本地算法
      fresh(); apply({}, { games: [['g1', 30]] }); o.noField = nums('me');
      // P0b：库里算好的全量成就和等级
      const ST = { played: 57, hosted: 12, night: 6, early: 2, surfaces: 3, clubs: 7, top_venue_id: vid, partner: 11, mates: 20, streak: 5, kudos: 33, noshow: 1, noshow_recent: 0, late: 1, level: 3 };
      fresh(); apply(OLD); BDG_T = 0; bdgCheck(true); RCQ.length = 0;
      BDG_T = 0; apply({ ...OLD, level: 3, stats: ST }); render(); await sleep(1100);
      const t = stats('me'); o.p0b = [t.night, t.early, t.surfaces, t.clubs, t.partner, t.streak, t.noshow, t.late, t.mates, t.lv, t.topClub === vid];
      o.p0bQuiet = popped(); o.p0bFx = !!document.getElementById('bdgFx');
      BDG_T = 0; apply({ ...OLD, level: 4, stats: { ...ST, level: 4 } }, { badges: had }); o.levelUp = popped().lvQ;
      o.palLv = (apply(OLD, { palSt: { played: 200, hosted: 1, kudos: 60, level: 5 } }), stats('pal').lv);
      BDG_PERSIST = false; return o });
    T(`${f} 演示数据没有服务器字段，稀有度照常`, r.demoNoSrv && r.demoRare >= 1 && r.demoRare <= 100, r);
    T(`${f} 超过 60 天历史：场次 / 组局 / 好评 = 服务器`, String(r.old) === '57,12,33', r.old);
    T(`${f} 等级：卡片没带等级时最高 Lv2（不因好评数变大而虚高）`, r.lv === 1, r.lv);
    T(`${f} 老成就不补弹（徽章、升级、仪式层都没有）`, r.quiet.pending.length === 0 && r.quiet.lvQ.length === 0 && !r.fx, [r.quiet, r.fx, r.lv]);
    T(`${f} 老徽章写回服务器：获得 + 已看`, r.claimed.length === 0, r.claimed);
    T(`${f} 真实模式不显示稀有度`, r.rare === 100 && !r.rareText, r.rare);
    T(`${f} 读入后才结束的球局加 1，读入前的不重复`, r.noDouble === 57 && r.plusOne === 58, [r.noDouble, r.plusOne]);
    T(`${f} 别人的球员卡 = 服务器`, String(r.pal) === '40,3,7', r.pal);
    T(`${f} 之后新达成的照常庆祝`, String(r.newOne) === 'hundred', r.newOne);
    T(`${f} 服务器记录读失败：历史的不弹`, r.readFail.length === 0, r.readFail);
    T(`${f} 新球友第一场照常庆祝`, r.firstEver.includes('first'), r.firstEver);
    T(`${f} 旧快照之后读到最新：不补弹`, r.afterSnap.pending.length === 0 && r.afterSnap.lvQ.length === 0, r.afterSnap);
    T(`${f} 接口没带字段：按本地算`, String(r.noField) === '1,1,0', r.noField);
    T(`${f} 全量成就和等级用库算的`, String(r.p0b) === '6,2,3,7,11,5,1,1,33,2,true', r.p0b);
    T(`${f} 第一次读到全量成就：不补弹`, r.p0bQuiet.pending.length === 0 && r.p0bQuiet.lvQ.length === 0 && !r.p0bFx, [r.p0bQuiet, r.p0bFx]);
    T(`${f} 之后库里升级：庆祝一次`, r.levelUp.includes('levelup:3'), r.levelUp);
    T(`${f} 别人的等级 = 卡片上的`, r.palLv === 4, r.palLv);
    T(`${f} 无脚本错误`, errs.length === 0, errs); await ctx.close();
  }
  // 开着 nbq_ff_cel48=1（PR #1713 复核：服务器的数含刚结束的球局）
  for (const f of ['南伴球_PWA.html', '南伴球_Web.html']) {
    const W = f.includes('Web'), ctx = await b.newContext({ viewport: W ? { width: 1360, height: 860 } : { width: 390, height: 844 } });
    await ctx.addInitScript(() => { try { localStorage.setItem('nbq_ff_cel48', '1') } catch (_) { } });
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, f)) }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto('https://nanbanqiu.test/'); await pg.settle(500);
    const r = await pg.evaluate(async () => {
      // 页面里还没有 0544（它在另一个 PR）时，装一份同样的 48 小时截断；合并后用的是真的
      if (typeof NBQ_CEL48_ON === 'undefined') { let cut = 0;
        const p0 = grPlayed; grPlayed = (uid, now) => p0(uid, cut || now);
        const c0 = bdgCheck; bdgCheck = force => { cut = Date.now() - GR.NS_WIN; try { return c0(force) } finally { cut = 0 } } }
      const o = {};
      nbqBadgeClaim = async () => { }; nbqBadgeSeen = async () => { };
      const vid = Object.values(VEN)[0].id;
      const card = (id, st) => nbqFromUser({ id, member_no: 9, nickname: id, utr: 5, club_ids: [], ...st });
      const apply = (meSt, hoursAgo) => { nbqClear();
        const g = hoursAgo === undefined ? [] : [nbqFromGame({ id: 'g1', host_id: 'me', venue_id: vid, starts_at: Date.now() - hoursAgo * 36e5, duration_min: 60, status: 'open', game_type: 'singles', capacity: 2, utr_min: 4, utr_max: 6 })];
        const p = g.length ? ['me', 'pal'].map(u => nbqFromPart({ game_id: 'g1', user_id: u, role: u === 'me' ? 'host' : 'player', status: 'approved' })) : [];
        nbqApply({ ok: true, registered: true, me: 'me', users: { me: card('me', meSt), pal: card('pal', { played: 40, hosted: 3, kudos: 7 }) }, venues: Object.values(VEN), games: g, parts: p, badges: [], invites: [], blocked: [] });
        BDG_T = 0; bdgCheck(true) };
      const fresh = () => { localStorage.clear(); BDG = {}; BDG_SRV = false; BDG_FAIL = false; BDG_T = 0; BDG_SHOWN = new Set(); LVREC = {}; RCQ.length = 0; bdgClose(true) };
      const got = c => !!(BDG.me && BDG.me[c]);
      const lvQ = () => RCQ.filter(x => x.uid === 'me' && x.kind === 'levelup').map(x => x.from);
      BDG_PERSIST = true; renderPanel = () => { };

      // 静默基线已做过，之后刚打完第 10 场：先不庆祝，满 48 小时再弹
      fresh(); apply({ played: 9, hosted: 9, kudos: 0 }); o.base = bdgPending();
      apply({ played: 10, hosted: 10, kudos: 0 }, 3); o.soon = bdgPending(); o.shown = [stats('me').played, stats('me').hosted];
      apply({ played: 10, hosted: 10, kudos: 0 }, 50); o.later = bdgPending();
      // 静默基线那一次，刚结束第一场：不能记成已看
      fresh(); apply({ played: 1, hosted: 1, kudos: 0 }, 3); o.firstSoon = [got('first'), bdgPending()];
      apply({ played: 1, hosted: 1, kudos: 0 }, 50); o.firstLater = bdgPending();
      // 基线那一次：早就达成的照常静默
      fresh(); apply({ played: 57, hosted: 12, kudos: 33 }, 3); o.old = [bdgPending(), got('fifty'), got('host10')];
      // 球友等级同口径
      fresh(); apply({ played: 19, hosted: 0, kudos: 33 }); RCQ.length = 0;
      apply({ played: 20, hosted: 1, kudos: 33 }, 3); o.lvSoon = lvQ();
      apply({ played: 20, hosted: 1, kudos: 33 }, 50); o.lvLater = lvQ();
      // 库里算好的其余数字（P0b 的 u.stats）和等级同口径：含 48 小时内的球，也要扣掉再判断
      const v2 = Object.values(VEN).find(v => v.surface !== 'synthetic').id;
      const full = (played, level, n) => ({ played, hosted: 0, kudos: 33, level, stats: { played, hosted: 0, kudos: 33, level, night: n - 5, early: n - 5, surfaces: n - 7, clubs: n - 5, partner: n, streak: n - 6, noshow: 0, noshow_recent: 0, late: 0, mates: 20, top_venue_id: v2 } });
      const applyG = (meSt, ago) => { nbqClear();
        const games = ago.map((h, i) => nbqFromGame({ id: 'k' + i, host_id: 'pal', venue_id: v2, starts_at: Date.now() - h * 36e5, duration_min: 60, status: 'open', game_type: 'singles', capacity: 2, utr_min: 4, utr_max: 6 }));
        const parts = ago.flatMap((h, i) => ['me', 'pal'].map(u => nbqFromPart({ game_id: 'k' + i, user_id: u, role: u === 'pal' ? 'host' : 'player', status: 'approved' })));
        nbqApply({ ok: true, registered: true, me: 'me', users: { me: card('me', meSt), pal: card('pal', { played: 40, hosted: 3, kudos: 7 }) }, venues: Object.values(VEN), games, parts, badges: [], invites: [], blocked: [] });
        BDG_T = 0; bdgCheck(true) };
      const EXTRA = ['night', 'early', 'surface', 'explorer', 'partner', 'streak'], extra = () => EXTRA.filter(c => bdgPending().includes(c));
      fresh(); applyG(full(18, 1, 9), []); RCQ.length = 0;
      applyG(full(20, 2, 10), [20, 32]); o.exSoon = [extra(), lvQ(), EXTRA.filter(got)];   // 20 小时前 = 晚场，32 小时前 = 早场
      o.exShown = [stats('me').night, stats('me').streak, stats('me').lv];
      applyG(full(20, 2, 10), [68, 80]); o.exLater = [extra(), lvQ()];
      BDG_PERSIST = false; return o });
    T(`${f} cel48：刚打完不按服务器数字弹徽章`, r.base.length === 0 && r.soon.length === 0, [r.base, r.soon]);
    T(`${f} cel48：显示的场次照常`, String(r.shown) === '10,10', r.shown);
    T(`${f} cel48：满 48 小时后庆祝`, r.later.includes('ten') && r.later.includes('host10'), r.later);
    T(`${f} cel48：基线那次 48 小时内的不记为已看`, !r.firstSoon[0] && r.firstSoon[1].length === 0, r.firstSoon);
    T(`${f} cel48：基线那次的第一场满 48 小时后照常庆祝`, r.firstLater.includes('first'), r.firstLater);
    T(`${f} cel48：基线那次老成就仍静默`, r.old[0].length === 0 && r.old[1] && r.old[2], r.old);
    T(`${f} cel48：等级庆祝也延后`, r.lvSoon.length === 0 && String(r.lvLater) === '1', [r.lvSoon, r.lvLater]);
    T(`${f} cel48：库里的连续周、晚场等六项和等级，48 小时内的球不算`, r.exSoon.every(x => x.length === 0), r.exSoon);
    T(`${f} cel48：上面这些的显示数字照常`, String(r.exShown) === '5,4,1', r.exShown);
    T(`${f} cel48：满 48 小时后六项和等级照常庆祝`, r.exLater[0].length === 6 && String(r.exLater[1]) === '1', r.exLater);
    T(`${f} cel48：无脚本错误`, errs.length === 0, errs); await ctx.close();
  }
  await b.close(); console.log(`server_stats: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
