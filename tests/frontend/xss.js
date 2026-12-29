// nbq-allow: demo-mode #1339（演示模式旧测试：迁到真实模式后删这行）
// 第五批 5a-3：页面注入（XSS）。把「用户写的内容」全部换成恶意字符串（昵称、姓氏首字母、微信号、球局说明、申请留言、婉拒说明、
// 邀约附言 / 场地、私信、球场名、举报说明），然后跑两端的各个页面、每个球局详情、每张球员卡、每个对话和全部演示，
// 检查：页面里没有多出任何元素或属性（.xssp / [data-xss]），图片 onerror 没有执行（window.__X），没有报错。
const { chromium } = require('playwright'); const path = require('path');
const { FRONT, KEYS } = require('../lib/xss_fields.js');   // 投毒字段清单：接口文字字段在那里登记（tests/pg/xss_fields.mjs 对照接口）
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
const ONLY = process.env.XSS_ONLY;   // 调试用：只跑一端
(async () => {
  if (ONLY && !['PWA', 'Web'].includes(ONLY)) { console.log('FAIL xss：XSS_ONLY 只能是 PWA 或 Web，收到 ' + ONLY + '（取错值会一端都不跑、却判通过）'); process.exit(1) }
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] }); let bad = 0, checks = 0; const leaks = new Map();
  for (const [p, vp] of [['PWA', { width: 390, height: 844 }], ['Web', { width: 1360, height: 860 }]]) {
    if (ONLY && ONLY !== p) continue;
    const ctx = await b.newContext({ viewport: vp }); await ctx.addInitScript(() => { window.AN_LOG = []; window.__X = 0 });
    const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', x => errs.push(x.message)); pg.on('dialog', d => { window.__dlg = 1; d.dismiss() });
    const url = 'file://' + path.join(DIR, '南伴球_' + p + '.html');
    // 在页面里：投毒 + 跑一遍各个界面，每一步之后检查
    const install = () => pg.evaluate(keys => {
      const P = ` <i class="xssp"></i><img src="x:" class="xssp" onerror="window.__X++">" data-xss="1" ' data-xss='1' `;
      const KEYS = new Set(keys); window.__hit = new Set();
      const hit = o => { if (!o || typeof o !== 'object') return; for (const k of Object.keys(o)) { const v = o[k]; if (k === 'aliases' || k === 'rackets' || k === 'aop') (v || []).forEach(hit);   // 嵌在里面的：球场别名、球拍、看球通知里的球员（aop）
        if (typeof v === 'string' && KEYS.has(k) && (k !== 't' || 'k' in o)) { __hit.add(k); if (!v.includes('xssp')) o[k] = v + P } } };   // t 只认别名 {t,k}（邀约的 t 是开打时间）
      // 接口有、演示数据没有的字段补上假值，投毒才落得到
      const fill = (o, d) => { for (const k in d) if (!o[k]) o[k] = d[k] };
      const extra = () => {
        try { Object.values(USERS).forEach(u => fill(u, { rackets: [{ slot: 1, brand: 'Head', series: 'Speed', nickname: '拍' }, { slot: 2, series: '旧拍', other_text: '型号', other_brand_text: '牌子' }] })) } catch (e) { }
        try { Object.values(VEN).forEach(v => fill(v, { aliases: [{ t: '别名', k: 'alias' }], booking_url: 'https://x.test/' })) } catch (e) { }
        try { GAMES.forEach(g => fill(g, { host_nickname: '发起人', venue_name: '自填场', short_name: '简称' })) } catch (e) { }
        try { if (!INVITES.length) INVITES.push({ id: 'xss', from: 'han', to: 'jason', o: 1, t: '18:00', e: '19:30', venue_id: Object.keys(VEN)[0], game_type: 'singles', note: '约', status: 'declined', no: 'pass', at: Date.now() }); INVITES.forEach(i => fill(i, { noNote: '下次' })) } catch (e) { }
        try { for (const who of ['han', 'jason']) for (const kind of ['sb_ball', 'sb_reply']) if (!NOTIFS.some(n => n.id === kind + who)) NOTIFS.push({ id: kind + who, user_id: who, kind, sb_post_id: 'xss', sb_reply_id: 1, sb_count: 1, an: '球友', ac: '#E6E3DC', pb: '原帖', rb: '回复', at: Date.now() }) } catch (e) { }
        try { for (const who of ['han', 'jason']) if (!NOTIFS.some(n => n.id === 'wp' + who)) NOTIFS.push({ id: 'wp' + who, user_id: who, kind: 'watch_player', aop: [{ k: 'zqw', n: '郑钦文', s: '2027-01-18:d' }, { k: 'sin', n: '辛纳', s: '2027-01-18:n' }], at: Date.now() }) } catch (e) { }   // 看球（E4）：关注球员有比赛
      };
      window.__poison = () => {
        extra();
        try { Object.values(USERS || {}).forEach(hit) } catch (e) { }
        for (const n of ['GAMES', 'PARTS', 'INVITES', 'MSGS', 'THREADS', 'REPORTS', 'NOTIFS']) try { const a = eval(n); if (Array.isArray(a)) a.forEach(hit) } catch (e) { }
        try { Object.values(VEN).forEach(hit) } catch (e) { }
      };
      window.__check = (step) => {
        const els = [...document.querySelectorAll('.xssp,[data-xss]')];
        return { step, n: els.length, x: window.__X, ex: els.slice(0, 2).map(e => (e.parentElement || e).outerHTML.slice(0, 220)) };
      };
      const os = seed; window.seed = function () { const r = os.apply(this, arguments); __poison(); return r };
      if (typeof seedChat === 'function') { const oc = seedChat; window.seedChat = function () { const r = oc.apply(this, arguments); __poison(); return r } }
      __poison();
    }, KEYS);
    const tour = (label, full) => pg.evaluate(async ([label, full]) => {
      let skipped = 0; const out = [], W = typeof openModal === 'function', detail = typeof openDetail === 'function' ? openDetail : select, wait = ms => new Promise(r => setTimeout(r, ms));
      const close = () => { try { W ? closeModal() : closeSheet() } catch (e) { } };
      const step = async (name, f) => { const x0 = window.__X; try { __poison(); await f(); await wait(40); } catch (e) { skipped++ } const c = __check(label + ' · ' + name); c.x -= x0; if (c.n || c.x) out.push(c); close() };
      for (const who of full ? ['han', 'jason'] : ['han']) {
        setWho(who, true);
        for (const t of ['disc', 'mine', 'notif', 'me']) await step(who + ' 页签 ' + t, () => { const x = document.querySelector(`[data-tab="${t}"]`); x && x.click(); render() });
        await step(who + ' 通知列表', () => { UI.msgTab = 'ntf'; if (typeof togglePop === 'function') { togglePop(true); UI.popTab = 'ntf'; renderPop(); return } const x = document.querySelector('[data-tab="notif"]'); x && x.click(); render() });   // 默认停在聊天分段，通知列表要单独点开
        if (!full) { for (const g of GAMES.filter(g => !/^[hk]\d/.test(g.id)).slice(-4)) await step(who + ' 球局 ' + g.id, () => detail(g.id)); continue }
        for (const g of GAMES.slice(0, 40)) { await step(who + ' 球局 ' + g.id, () => detail(g.id)); if (typeof openApplied === 'function') await step(who + ' 已申请 ' + g.id, () => openApplied(g.id)) }
        for (const u of Object.keys(USERS)) await step(who + ' 球员卡 ' + u, () => openCard(u));
        if (typeof THREADS !== 'undefined') for (const t of THREADS) await step(who + ' 对话 ' + t.id, () => openThread(t.id));
        for (const f of ['openCommunity', 'openBlocklist', 'openClubs', 'openSafety', 'openCustom', 'openNewProfile', 'openFilter', 'openCreate']) if (typeof window[f] === 'function') await step(who + ' ' + f, () => window[f]());
        for (const g of GAMES.slice(0, 12)) { if (typeof openShare === 'function') await step(who + ' 分享 ' + g.id, () => openShare(g.id)); if (typeof openApply === 'function') await step(who + ' 申请 ' + g.id, () => openApply(g.id)) }
        for (const u of Object.keys(USERS).slice(0, 6)) if (typeof openInvite === 'function') await step(who + ' 约球 ' + u, () => openInvite(u));
        if (typeof INVITES !== 'undefined') for (const i of INVITES) await step(who + ' 邀约通知 ' + i.id, () => { setWho(i.to_user || who, true); const x = document.querySelector('[data-tab="notif"]'); x && x.click(); render() });
      }
      return out;
    }, [label, full]);
    // 1) 基本数据
    await pg.goto(url); await pg.settle(700); await install(); await pg.evaluate(() => { seed(); if (typeof seedChat === 'function') seedChat(); render() });
    for (const r of await tour('基本', true)) { leaks.set(p + ' · ' + r.step, r) } checks++;
    // 1b) 地址栏参数：推送打开（n / k）、分享来源（s / f）、球局 / 球员卡路径
    { const PQ = encodeURIComponent(`"><i class="xssp"></i><img src="x:" class="xssp" onerror="window.__X++">' data-xss='1`);
      for (const tail of [`?n=${PQ}&k=${PQ}&s=${PQ}&f=${PQ}`, `#/g/${PQ}`, `#/p/${PQ}`, `#/?n=${PQ}&k=request`, `?s=xhs&f=${PQ}#/g/7Kq2`]) {
        await pg.goto(url + tail); await pg.settle(700);
        const c = await pg.evaluate(t => { const els = [...document.querySelectorAll('.xssp,[data-xss]')]; return { step: '地址栏 ' + t.slice(0, 40), n: els.length, x: window.__X } }, tail);
        if (c.n || c.x) leaks.set(p + ' · ' + c.step, c); checks++ } }
    // 2) 每个演示：重新加载 → 投毒 → 点演示 → 当前画面检查 → 再走一遍
    const demos = await pg.evaluate(() => [...document.querySelectorAll('[data-demo]')].map(x => x.dataset.demo));
    for (const d of demos) {
      await pg.goto(url); await pg.settle(400); await install();
      await pg.evaluate(p => { p === 'PWA' ? closeSheet() : closeModal() }, p);
      await pg.evaluate(d => { document.querySelector(`[data-demo="${d}"]`).click() }, d); await pg.settle(1200);
      await pg.evaluate(() => { __poison(); try { render() } catch (e) { } });
      const c = await pg.evaluate(d => __check('演示 ' + d + ' 当前画面'), d); if (c.n || c.x) leaks.set(p + ' · ' + c.step, c);
      for (const r of await tour('演示 ' + d, false)) leaks.set(p + ' · ' + r.step, r); checks++;
    }
    const miss = await pg.evaluate(k => k.filter(x => !__hit.has(x)), FRONT);   // 登记了却一次没投到 = 这个字段等于没测
    if (miss.length) { console.log('NEVER', p, '这些字段没投到毒（在上面 extra() 里补假数据）：', miss.join()); bad++ }
    if (errs.length) { console.log('PAGEERROR', p, [...new Set(errs)].slice(0, 5)); bad++ }
    console.log(p, '演示', demos.length, '个');
    await ctx.close();
  }
  // 汇总：同一处漏洞只列一次
  const uniq = new Map(); for (const [k, v] of leaks) { const key = (v.ex || [v.err]).join('|').replace(/g\d+|h\d+|k\d+|u\d+/g, '#').slice(0, 160); if (!uniq.has(key)) uniq.set(key, [k, v]) }
  for (const [, [k, v]] of uniq) console.log('LEAK', k, JSON.stringify(v).slice(0, 500));
  if (leaks.size) bad++;
  console.log(`xss: 检查 ${checks} 轮，发现 ${leaks.size} 处（去重 ${uniq.size}）`);
  console.log(bad ? 'FAIL xss' : 'PASS xss'); await b.close(); process.exit(bad ? 1 : 0);
})();
