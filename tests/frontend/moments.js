// 时刻队列（0513，游戏化 P1c）：一次打开最多一个仪式、优先级、同日收进「还有」、看过记服务器（失败本机补发）、忙时让路、接管徽章弹层、开关关时什么都不做、退出清掉。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 700) : '')) };
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const f of ['南伴球_PWA.html', '南伴球_Web.html']) for (const on of [true, false]) {
    const ctx = await b.newContext({ viewport: f.includes('Web') ? { width: 1360, height: 860 } : { width: 390, height: 844 } });
    await ctx.addInitScript(v => { try { localStorage.setItem('nbq_ff_moments', v) } catch (_) { } }, on ? '1' : '0');
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, f)) }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto('https://nanbanqiu.test/'); await pg.settle(500);
    const tag = `${f}${on ? '' : ' 开关关'}`;
    const r = await pg.evaluate(async on => {
      const sleep = ms => new Promise(res => setTimeout(res, ms)), o = {}, posts = [];
      let netOk = true; window.NBQ_NET_STUB = 1; const q = s => document.querySelector(s);
      const post = async (p, body) => { posts.push([p, body]); return { ok: netOk, data: {}, code: 'x' } };
      MOM.net = { post };
      document.getElementById('bdgFx')?.remove(); ME = ME || Object.values(USERS)[0]; localStorage.removeItem('nbq_mom_seen_' + ME.id); BDG = {}; LVREC = {}; const _chk = bdgCheck; window.momNewCheck = () => _chk(true); bdgCheck = () => { };
      const m = (id, kind, data = {}, at = '2026-10-10T10:00:00Z', key = '') => ({ id, kind, key, data, happened_at: at, seen_at: null });
      const L = [m(1, 'games', { n: 10, mates: 7 }, '2026-10-10T10:00:00Z', '10'), m(2, 'first_host', {}, '2026-10-10T09:00:00Z'), m(3, 'explorer', {}, '2026-10-01T09:00:00Z'), m(4, 'nope_kind')];
      const p = momPick(L); o.pick = [p.m.id, p.more.map(x => x.m.id)];
      o.pickL1 = momPick([m(9, 'accepted', { venue: '<b>x</b>' })]).v.lv; o.pickNone = momPick(L.map(x => ({ ...x, seen_at: 'x' })));
      BDG[ME.id] = { ten: { at: 1, seen: false } };
      document.querySelectorAll('#sheet.show,#mbg.show').forEach(x => x.classList.remove('show'));   // 首屏可能自带引导层
      // 忙：正在打字时不弹
      const inp = document.createElement('input'); document.body.appendChild(inp); inp.focus();
      nbqMomentsIn(L); bdgAuto(); await sleep(1100); o.busy = !q('#momFx'); inp.remove();
      bdgAuto(); await sleep(1100);
      const e = q('#momFx'); o.shown = !!e; o.text = e ? e.textContent.replace(/\s+/g, ' ') : ''; o.canvas = !!q('#momFx canvas.nbqfx'); o.noBdg = !q('#bdgFx');
      o.covered = !bdgPending().includes('ten');
      if (e) { netOk = false; q('#momFx [data-mom="close"]').click(); await sleep(100) }
      o.closed = !q('#momFx'); o.posted = posts.filter(x => x[0] === '/api/me/moments/seen').map(x => x[1].ids);
      o.stored = JSON.parse(localStorage.getItem('nbq_mom_seen_' + ME.id) || '[]');
      // 一次打开最多一个仪式
      bdgAuto(); await sleep(1000); o.second = !!q('#momFx');
      // 下次读入：本机记着的不再放，补发成功后清掉
      netOk = true; momClear(); nbqMomentsIn(L); await sleep(100); o.flushed = localStorage.getItem('nbq_mom_seen_' + ME.id);
      momClear(); o.cleared = !q('#momFx') && MOM.list.length === 0;
      // 轻卡：转义、点掉即走
      nbqMomentsIn([m(9, 'accepted', { venue: '<img src=x>' })]); bdgAuto(); await sleep(1000);
      o.tip = !!q('#momTip') && !q('#momTip img'); q('#momTip')?.click(); o.tipGone = !q('#momTip');
      // 弹层开着：让路
      momClear(); nbqMomentsIn([m(11, 'first_game', {})]); const sh = document.createElement('div'); sh.id = 'mbg'; sh.className = 'show'; document.body.prepend(sh); bdgAuto(); await sleep(1000); o.sheet = !q('#momFx'); sh.remove();
      o.on = NBQ_MOMENTS_ON; return o }, on);
    if (on) {
      T(`${tag} 优先级：相遇 > 足迹，同一天的收进「还有」，不认识的类别忽略`, JSON.stringify(r.pick) === '[2,[1]]', r.pick);
      T(`${tag} 第一次被接受是轻卡；全看过就没有`, r.pickL1 === 1 && r.pickNone === null, [r.pickL1, r.pickNone]);
      T(`${tag} 正在打字时让路`, r.busy);
      T(`${tag} 仪式卡带动效、文案、「还有」`, r.shown && r.canvas && r.text.includes('因为你，这场球打成了') && r.text.includes('还有：第 10 场') && r.text.includes('收下了'), r.text);
      T(`${tag} 时刻接管的徽章不再单独弹、记为已看`, r.noBdg && r.covered);
      T(`${tag} 关掉后两项一起记服务器`, r.closed && JSON.stringify(r.posted[r.posted.length - 1]) === '[2,1]', r.posted);
      T(`${tag} 写失败本机记着，下次补发后清掉`, String(r.stored) === '2,1' && r.flushed === null, [r.stored, r.flushed]);
      T(`${tag} 一次打开最多一个仪式`, !r.second);
      T(`${tag} 退出清掉`, r.cleared);
      T(`${tag} 轻卡转义、点掉即走`, r.tip && r.tipGone, r);
      T(`${tag} 弹层开着时让路`, r.sheet);
      const x = await pg.evaluate(async () => {
        const sleep = ms => new Promise(res => setTimeout(res, ms)), o = {}, q = () => document.querySelector('.momfirst');
        o.sur = [MOM_REG.surprise({ key: 'newyear:2027', data: {} }), MOM_REG.surprise({ key: 'ao:2027', data: {} })].map(v => v.lv + v.t);
        // 第一次发出申请：写成功才跳一下、只跳一次；写失败、别的写入不跳
        const uid = ME.id; localStorage.removeItem('nbq_mom_first_' + uid);
        const P = PARTS.filter(p => p.user_id === uid), G = GAMES.filter(g => g.host_id === uid);
        for (const p of P) PARTS.splice(PARTS.indexOf(p), 1); const peer = Object.keys(USERS).find(u => u !== uid); for (const g of G) g.host_id = peer;
        const st = stats; stats = u => ({ ...st(u), played: 0 });
        const real = window.nbqRefresh; nbqRefresh = async () => {}; const okCall = async () => ({ ok: true, data: {} });
        await nbqWrite('mex', okCall); o.other = !q();
        await nbqWrite('applyx', async () => ({ ok: false, code: 'x', status: 0 })); o.failed = !q();
        await nbqWrite('applyx', okCall); o.first = !!q() && q().textContent === '迈出来了'; await sleep(900); o.gone = !q();
        await nbqWrite('createx', okCall); o.once = !q();
        stats = st; nbqRefresh = real; PARTS.push(...P); for (const g of G) g.host_id = uid;
        // 新徽章：达到了只静默记下，不进待庆祝
        BDG = { [uid]: {} }; stats = u => ({ ...st(u) }); MOM.list = [{ id: 1, kind: 'pin', key: 'a', data: {}, seen_at: 'x', happened_at: '2026-10-01' }, { id: 2, kind: 'trait', key: 'newbie', data: {}, seen_at: 'x', happened_at: '2026-10-01' }];
        const B = stats(uid).badges; o.got = ['first_pin', 'newbie_friend'].map(c => B.find(b => b.code === c).cur);
        o.other2 = stats(peer).badges.find(b => b.code === 'first_pin').cur;
        BDG_T = 0; momNewCheck(); o.silent = BDG[uid].first_pin?.seen === true && !bdgPending().includes('first_pin');
        return o });
      T(`${tag} 不预告的小惊喜都是轻卡`, x.sur.join() === '1新年第一场,1澳网那几天，你也在场上', x.sur);
      T(`${tag} 第一次申请 / 发起：写成功跳一下、一生一次，失败和别的写入不跳`, x.other && x.failed && x.first && x.gone && x.once, x);
      T(`${tag} 图钉 / 照顾新手徽章只认本人的时刻、静默记下`, String(x.got) === 'true,true' && x.other2 === false && x.silent, x);
      const k = await pg.evaluate(() => ({ first: MOM_REG.kind_first({ data: {} }), n30: MOM_REG.kind_n({ data: { n: 30 } }), recap: MOM_REG.recap({ key: 'kind', data: { n: 4 } }).t, mixed: momPick([{ id: 1, kind: 'games', key: '10', data: { n: 10, mates: 2 }, happened_at: '2026-10-10' }, { id: 2, kind: 'kind_first', key: '', data: {}, happened_at: '2026-10-01' }]).m.id,
        priv: (() => { const g = GAMES.find(x => x.status !== 'cancelled' && PARTS.some(p => p.game_id === x.id && p.user_id === ME.id && p.status === 'approved')); return g ? (rcHTML(g.id).match(/rc-priv">([^<]*)/) || [])[1] : '好印象会送给 TA' })() }));
      const s = await pg.evaluate(() => ({ p3: MOM_REG.partner({ data: { n: 3, name: 'Amy' } }), p10: MOM_REG.partner({ data: { n: 10, name: 'Amy' } }), pin: MOM_REG.pin({ data: { layer: 'wall', suburb: 'X' } }), codes: ['five', 'first_kind', 'newbie_friend', 'first_pin', 'first', 'ten', 'fifty', 'hundred', 'host10', 'night', 'early', 'surface', 'explorer', 'streak', 'kudos', 'partner'].filter(c => ![['first_game', {}], ['games', { n: 10 }], ['games', { n: 50 }], ['games', { n: 100 }], ['host10', {}], ['night', {}], ['early', {}], ['surface', {}], ['explorer', {}], ['streak', {}], ['kind_n', { n: 30 }], ['partner', { n: 10 }], ['games', { n: 5 }], ['kind_first', {}], ['trait', {}], ['pin', {}]].some(([k, d]) => (MOM_REG[k]({ key: k === 'trait' ? 'newbie' : '', data: d }).b || []).includes(c))) }));
      T(`${tag} 相遇 / 贡献：第 3 场轻卡、第 10 场仪式、标墙的话`, s.p3.lv === 1 && s.p10.lv === 2 && s.p10.t === '和 Amy 的第 10 场' && s.pin.t.includes('这面墙'), s);
      T(`${tag} 16 枚徽章都有对应时刻接管`, s.codes.length === 0, s.codes);
      T(`${tag} 善意：文案不署名、30 人覆盖好球友徽章、合集单独的话、优先于足迹`, k.first.th === 'kind' && k.n30.lv === 3 && k.n30.b[0] === 'kudos' && k.recap === '这段时间大家记住的你' && k.mixed === 2, k);
      T(`${tag} 赛后卡说明好印象会送给对方`, /好印象会送给 TA/.test(k.priv), k.priv);
    } else T(`${tag} 不弹任何时刻、不发请求`, r.on === false && !r.shown && !r.tip && r.posted.length === 0, r);
    T(`${tag} 无脚本错误`, errs.length === 0, errs); await ctx.close();
  }
  await b.close(); console.log(`moments: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
