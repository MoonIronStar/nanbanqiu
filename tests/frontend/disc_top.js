// nbq-allow: demo-mode #1339（演示模式旧测试：迁到真实模式后删这行）
// 首页顶部（12-02 所有者定稿，Issue 971 PR2）：定位行 + 一个筛选图标；有筛选时下一行是单色摘要（最多 3 项，超出放三个小圆点）；铃铛 99+。
// 三种状态各一条：未筛选 / 已筛选 / 超过 3 个选项。图标滑块「大小样式与未筛选完全一样」只改位置和颜色。
const { chromium } = require('playwright');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file:///mnt/user-data/outputs/南伴球_PWA.html'); await pg.settle(800);
  await pg.evaluate(() => { typeof closeSheet === 'function' && closeSheet(); setWho('jason', true); typeof closeSheet === 'function' && closeSheet(); UI.tab = 'disc'; UI.mode = 'cal' }); await pg.settle(300);
  const snap = (setup) => pg.evaluate((setup) => {
    F.levels.clear(); F.types.clear(); F.tags && F.tags.clear(); eval(setup); render();
    const cs = e => getComputedStyle(e), rc = e => e.getBoundingClientRect(), q = s => document.querySelector('#chips ' + s);
    const fic = q('.fic'), fsum = q('.fsum'), kb = [...fic.querySelectorAll('.kb')], tr = fic.querySelector('.tr'), lt = q('.lt1'), ft = q('.fs-t'), fx = q('.fx'), md = q('.mdot');
    return { caps: document.querySelectorAll('#chips .chip').length, loc: !!q('[data-a="loc"]'), locTxt: lt.textContent, fic: !!fic, ficOn: fic.classList.contains('on'), ficColor: cs(fic).color, trStroke: cs(tr).stroke,
      kb: kb.map(k => [k.getAttribute('r'), k.getAttribute('cx'), Math.round(rc(k).width * 100) / 100, cs(k).fill, cs(k).strokeWidth]),
      sum: fsum ? ft.textContent.replace(/\s+/g, '') : null, ftColor: ft && cs(ft).color, ftFs: ft && cs(ft).fontSize, ftFw: ft && cs(ft).fontWeight, fxTxt: fx && fx.textContent, fxColor: fx && cs(fx).color, fxH: fx && rc(fx).height, fxFs: fx && cs(fx).fontSize,
      mdot: md ? [...md.children].map(i => [rc(i).width, rc(i).height]) : null, plus: fsum ? /\+\d|…/.test(ft.textContent) : null,
      x1: rc(lt).left, x2: ft ? rc(ft).left : null, mdMid: md ? rc(md).top + rc(md).height / 2 : null, ftMid: ft ? rc(ft).top + rc(ft).height / 2 : null, sumDots: fsum ? [...fsum.querySelectorAll('.sp')].length : null };
  }, setup);
  const off = await snap('0'), on1 = await snap("F.levels.add(2);F.types.add('doubles');F.tags=F.tags||new Set();F.tags.add('newbie')"), many = await snap("F.levels.add(2);F.types.add('doubles');F.types.add('singles');F.tags=F.tags||new Set();F.tags.add('newbie');F.tags.add('women')");
  T('未筛选：只有定位行 + 一个筛选图标（没有快捷胶囊、没有摘要行）', off.caps === 0 && off.loc && off.fic && !off.ficOn && off.sum === null, off);
  T('定位行文字是「球场 · 距离」', /\S+ · \d+ km/.test(off.locTxt), off.locTxt);
  T('已筛选：摘要是「UTR 3–5 · 双打 · 新手友好」，整行单色品牌绿 #176B4D、13px / 500', on1.sum === 'UTR3–5·双打·新手友好' && on1.ftColor === 'rgb(23, 107, 77)' && on1.ftFs === '13px' && on1.ftFw === '500' && on1.fxColor === 'rgb(23, 107, 77)' && on1.fxFs === '13px', on1);
  T('右端同色「× 清除」，点击区高 28px', on1.fxTxt === '× 清除' && on1.fxH >= 28, on1);
  T('已筛选：图标变绿、轨道绿；滑块大小样式与未筛选完全一样（半径 / 渲染宽 / 填充 / 描边宽相同，只有位置变）', on1.ficOn && on1.ficColor === 'rgb(23, 107, 77)' && on1.trStroke === 'rgb(23, 107, 77)' && JSON.stringify(on1.kb.map(k => [k[0], k[2], k[3], k[4]])) === JSON.stringify(off.kb.map(k => [k[0], k[2], k[3], k[4]])), [off.kb, on1.kb, on1.trStroke]);
  T('已筛选：两个滑块都推到右端（同一个 cx，且大于未筛选时的位置）', on1.kb.length === 2 && on1.kb[0][1] === on1.kb[1][1] && +on1.kb[0][1] > Math.max(+off.kb[0][1], +off.kb[1][1]), [off.kb, on1.kb]);
  T('超过 3 个选项：显示前 3 个 + 三个 3px 小圆点（不是「+N」也不是「…」字符），圆点与文字同一条中线', many.sum.startsWith('UTR3–5·双打·单打·') && many.mdot && many.mdot.length === 3 && many.mdot.every(d => d[0] === 3 && d[1] === 3) && !many.plus && Math.abs(many.mdMid - many.ftMid) <= 2 && many.sumDots === 3, many);
  T('3 个选项时不出圆点', !on1.mdot, on1.mdot);
  T('摘要左缘对齐定位文字起点（x=42）', Math.abs(on1.x1 - on1.x2) <= 1 && Math.abs(on1.x1 - 42) <= 1, [on1.x1, on1.x2]);
  // 12-02 PR3 排版整理：右脊（铃铛与筛选图标同一列、同尺寸）、左脊（logo / 定位图标 / 日期同一条线）、徽标缩小贴角、logo 减重
  const lay = await pg.evaluate(() => { const rc = e => e.getBoundingClientRect(), cs = e => getComputedStyle(e), q = s => document.querySelector(s);
    const bell = rc(q('#scr-disc .tbell svg')), fic = rc(q('#chips .fic svg')), bd = rc(q('#scr-disc .tbell .badge')), bellBtn = rc(q('#scr-disc .tbell')), logo = rc(q('#scr-disc .logo svg')), lp = rc(q('#chips .lp')), wd = rc(q('#week .wd'));
    return { bw: bell.width, fw: fic.width, cx: [bell.left + bell.width / 2, fic.left + fic.width / 2], bd: [bd.width, bd.height], bdOver: bd.left - (bell.left + bell.width / 2), logoL: logo.left, lpL: lp.left, logoW: logo.width, logoFw: cs(q('#scr-disc .logo')).fontWeight, segFs: cs(q('#modeSeg button')).fontSize, locH: rc(q('#chips .locrow')).height };
  });
  T('右脊：铃铛与筛选图标同尺寸 23px，竖直中心线对齐（≤1px）', lay.bw === 23 && lay.fw === 23 && Math.abs(lay.cx[0] - lay.cx[1]) <= 1, lay);
  T('左脊：logo 图标与定位图标左缘对齐（≤1px）', Math.abs(lay.logoL - lay.lpL) <= 1, lay);
  T('铃铛徽标 ≤ 16px 且只压在铃铛右半边（不盖住铃铛主体）', lay.bd[0] <= 17 && lay.bd[1] === 16 && lay.bdOver >= 0, lay);
  T('logo 图标 26px、字重 700（减重，让位给内容）；分段按钮 13px；定位行高 36px', lay.logoW === 26 && lay.logoFw === '700' && lay.segFs === '13px' && lay.locH === 36, lay);
  // 交互：点图标 / 点摘要行 → openFilter；点「× 清除」→ 清空且不开弹层
  const act = await pg.evaluate(async () => {
    F.levels.clear(); F.types.clear(); F.tags && F.tags.clear(); F.types.add('doubles'); F.levels.add(2); F.tags = F.tags || new Set(); F.tags.add('women'); F.utr = [3, 5]; F.radius = 10; render();
    const orig = window.openFilter; let n = 0; window.openFilter = () => { n++ }; const out = {};
    document.querySelector('#chips .fic').click(); out.icon = n; n = 0;
    document.querySelector('#chips .fsum').click(); out.row = n; n = 0;
    document.querySelector('#chips .fx').click(); out.clearOpens = n; out.cleared = F.types.size === 0 && F.levels.size === 0 && F.tags.size === 0 && F.utr == null && !document.querySelector('#chips .fsum'); out.radiusKept = F.radius === 10; F.radius = RADIUS_DEFAULT;
    document.querySelector('#chips [data-a="loc"]').click(); out.locOpensFilter = n; window.openFilter = orig; return out;
  });
  T('点图标打开 openFilter；点摘要行也打开；点「× 清除」清空水平 / 玩法 / UTR / 标签、不动距离、不开弹层（也不能调到 UI.redrawFilter：弹层没开时它会把弹层打开）；定位仍是 data-a="loc"（不开筛选）', act.icon === 1 && act.row === 1 && act.clearOpens === 0 && act.cleared && act.radiusKept && act.locOpensFilter === 0, act);
  // 复核补的断言：定位名含 HTML 字符按文字显示（esc）；图标 aria-label 带「已选 N 项」；摘要行不嵌套可点元素；99+ 时徽标不超出按钮
  const ex = await pg.evaluate(() => { const o = LOC.label; LOC.label = '<b>x</b>&'; F.levels.clear(); F.types.clear(); F.tags && F.tags.clear(); F.types.add('doubles'); render();
    const lt = document.querySelector('#chips .lt1'), r = { txt: lt.textContent, kids: lt.children.length, aria: document.querySelector('#chips .fic').getAttribute('aria-label'), role: document.querySelector('#chips .fsum').getAttribute('role'), nested: document.querySelectorAll('#chips .fsum [role=button]').length };
    LOC.label = o; F.types.clear(); render(); return r });
  T('定位名含 <b>& 原样显示为文字；图标 aria-label 带已选项数；摘要行没有嵌套的 role=button', ex.txt.startsWith('<b>x</b>&') && ex.kids === 0 && /已选 1 项/.test(ex.aria) && ex.role === null && ex.nested === 0, ex);
  const bg = await pg.evaluate(() => { const saved = NOTIFS, c = chatUnread(); NOTIFS = Array.from({ length: 250 - c }, (_, i) => ({ id: 'zz' + i, user_id: ME.id, read: false })); renderBadge(); const b = document.querySelector('#scr-disc .tbell .badge').getBoundingClientRect(), t = document.querySelector('#scr-disc .tbell').getBoundingClientRect(), s = document.querySelector('#scr-disc .tbell svg').getBoundingClientRect(); NOTIFS = saved; renderBadge(); return { txt: '99+', bw: b.width, inside: b.right <= t.right + 1 && b.left >= t.left - 1, over: b.left - (s.left + s.width / 2) } });
  T('99+ 时徽标仍在铃铛按钮内，向左加宽但不越过铃铛中心 10px 以上', bg.inside && bg.over >= -10, bg);
  // 铃铛
  const bell = await pg.evaluate(() => { const o = {}, saved = NOTIFS, c = chatUnread(); for (const n of [5, 99, 100, 250]) { NOTIFS = Array.from({ length: n - c }, (_, i) => ({ id: 'zz' + i, user_id: ME.id, read: false })); renderBadge(); o[n] = [document.querySelector('#nBadge').hidden, document.querySelector('#nBadge').textContent] } NOTIFS = saved.slice(); NOTIFS.length = 0; renderBadge(); o.zero = [document.querySelector('#nBadge').hidden, c]; NOTIFS = saved; return o });
  T('铃铛：5 显示 5；99 显示 99；100 以上显示 99+', (bell.zero[1] > 0 || bell.zero[0] === true) && bell[5][1] === '5' && bell[99][1] === '99' && bell[100][1] === '99+' && bell[250][1] === '99+', bell);
  // 空日子（12-28 定稿 A1·P1）：场地图 + 一句话 + 发起一局；不给别的日期的跳转；有筛选时保持原样
  const emptyDay = () => pg.evaluate(() => { const list = api.list, day = UI.day; const read = () => { render(); const n = document.querySelector('#calView .none'), g = n.querySelector('.none-go'), s = n.closest('.scr');
      return { txt: n.textContent.replace(/\s+/g, ''), svg: !!n.querySelector('svg'), alt: !!n.querySelector('[data-day],.none-alt'), reset: !!n.querySelector('[data-a="fReset"]'), ngday: g.dataset.ngday, btn: g.getBoundingClientRect().bottom, bar: document.querySelector('.tabbar').getBoundingClientRect().top, scroll: s.scrollHeight - s.clientHeight } };
    UI.mode = 'cal'; UI.day = 2; F.levels.clear(); F.types.clear(); F.tags && F.tags.clear(); api.list = () => list.call(api).filter(c => dOff(c.start) !== 2);
    const plain = read(); F.types.add('doubles'); const filtered = read(); F.types.clear(); api.list = list; UI.day = day; render(); return { plain, filtered } });
  for (const [w, h] of [[390, 844], [375, 667]]) {
    await pg.setViewportSize({ width: w, height: h }); await pg.settle(300);
    const e = await emptyDay(), x = e.plain;
    T(`${w}×${h} 空日子：场地图 +「这天还没有球局」+「发起一局」（带这天），没有跳别的日期`, x.svg && x.txt === '这天还没有球局发起一局' && x.ngday === '2' && !x.alt, x);
    T(`${w}×${h} 空日子：按钮在首屏（底栏之上），空页不滚动`, x.btn < x.bar && x.scroll <= 1, x);
    T(`${w}×${h} 有筛选的空日子保持原样（没有场地图，有「查看全部」或别的日期）`, !e.filtered.svg && e.filtered.txt.startsWith('当前条件下，这天没有球局') && (e.filtered.alt || e.filtered.reset), e.filtered);
  }
  await pg.setViewportSize({ width: 390, height: 844 });
  T('没有页面报错', errs.length === 0, errs);
  console.log(`disc_top: ${pass} 通过, ${fail} 失败`); await b.close(); process.exit(fail ? 1 : 0);
})();
