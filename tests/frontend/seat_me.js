// nbq-allow: demo-mode #1339（演示模式旧测试：迁到真实模式后删这行）
// 球局列表的座位与状态字（12-01 方案定稿）：我在的局（发起 / 已加入）第一个座位是深绿底白色「我」，
// 别人是普通圆点、空位是空心圈；文案「缺N」（不带空格，≤3 字）；我的局不再整行变绿。
// 手机端 .gr、网页端 .gc 两份样式各写各的，两端都量。
const { chromium } = require('playwright');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const [f, vp] of [['南伴球_PWA.html', { width: 390, height: 844 }], ['南伴球_Web.html', { width: 1440, height: 900 }]]) {
    const W = f.includes('Web'), tag = s => (W ? 'Web ' : 'PWA ') + s, sel = W ? '.gc' : '.gr';
    const ctx = await b.newContext({ viewport: vp, hasTouch: !W, isMobile: !W }); const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.goto('file:///mnt/user-data/outputs/' + f); await pg.settle(800);
    await pg.evaluate(() => { typeof closeSheet === 'function' && closeSheet(); setWho('jason', true); typeof closeSheet === 'function' && closeSheet() }); await pg.settle(300);
    const r = await pg.evaluate(([SEL, WEBM]) => {
      const all = api.list().filter(c => !c.past && (c.isHost || c.mine === 'approved'));
      if (!all.length) return { none: 1 };
      const c = all[0]; UI.tab = 'disc'; UI.mode = typeof UI.mode === 'string' && UI.mode === 'map' ? (document.querySelector('[data-mode="agenda"]') ? 'agenda' : 'cal') : UI.mode;
      if (typeof UI.day === 'number') UI.day = dOff(c.start); if (typeof UI.page === 'number') UI.page = Math.max(0, Math.min(2, dOff(c.start)));
      try { BANDS.forEach(b => UI.exp && UI.exp.add && UI.exp.add(UI.day + '-' + b[0])) } catch (e) {}
      render();
      const el = document.querySelector(SEL + '[data-' + (WEBM ? 'sel' : 'open') + '="' + c.id + '"]');
      if (!el) return { missing: c.id };
      const dots = el.querySelector('.dots'), is = [...dots.children], me = is[0], cs = e => getComputedStyle(e);
      const others = [...document.querySelectorAll(SEL)].filter(x => x !== el && !x.classList.contains('mine') && x.querySelector('.dots'));
      const dimBg = {}; for (const k of ['full', 'past']) { el.classList.add(k); dimBg[k] = cs(me).backgroundColor; el.classList.remove(k) }
      const hol = el.querySelector('.dots i.o'); let holDim = null; if (hol) { const a = getComputedStyle(hol).borderTopColor; el.classList.add('full'); holDim = [a, getComputedStyle(hol).borderTopColor]; el.classList.remove('full') }
      return { holDim, dimBg, cap: c.capacity, n: is.length, meTxt: me.textContent, meCls: me.className, meW: me.getBoundingClientRect().width, dotW: (is[1] || me).getBoundingClientRect().width,
        meBg: cs(me).backgroundColor, meFg: cs(me).color, meCount: dots.querySelectorAll('i.me').length, rowBg: cs(el).backgroundColor, tag: (el.querySelector('.tagx') || {}).textContent,
        otherMe: others.reduce((s, x) => s + x.querySelectorAll('i.me').length, 0), otherN: others.length, allTags: [...document.querySelectorAll(SEL + ' .tagx')].map(x => x.textContent),
        meMid: me.getBoundingClientRect().top + me.getBoundingClientRect().height / 2, dotMid: is[1] ? is[1].getBoundingClientRect().top + is[1].getBoundingClientRect().height / 2 : null };
    }, [sel, W]).catch(e => ({ err: String(e) }));
    T(tag('取到我的局并画出来'), r && !r.none && !r.missing && !r.err, r);
    if (r && r.n) {
      T(tag('座位总数 = 容量'), r.n === r.cap, [r.n, r.cap]);
      T(tag('第一个座位是「我」，只有一个'), r.meTxt === '我' && r.meCount === 1, [r.meTxt, r.meCount]);
      T(tag('「我」是深绿底白字，不是透明'), r.meBg !== 'rgba(0, 0, 0, 0)' && r.meBg !== 'rgb(255, 255, 255)' && r.meFg === 'rgb(255, 255, 255)', [r.meBg, r.meFg]);
      T(tag('「我」是圆点的倍数（网页端 2 倍；手机端 12/8 = 1.5 倍，12-02 定稿），且在同一条中线上'), r.dotW > 0 && Math.abs(r.meW / r.dotW - (W ? 2 : 1.5)) < .1 && (r.dotMid == null || Math.abs(r.meMid - r.dotMid) <= 1), [r.meW, r.dotW, r.meMid, r.dotMid]);
      T(tag('已满 / 已结束 / 进行中的局里，「我」仍是深绿底（不被灰点规则盖掉）'), r.dimBg.full === r.meBg && r.dimBg.past === r.meBg, [r.dimBg, r.meBg]);
      T(tag('灰色行（已满 / 没排上 / 已结束）里空心圈也变淡，不再暗示还有位置'), !r.holDim || r.holDim[0] !== r.holDim[1], r.holDim);
      T(tag('我的局整行不再是绿底'), r.rowBg !== 'rgb(23, 107, 77)', r.rowBg);
      T(tag('别人的局没有「我」'), r.otherMe === 0, [r.otherMe, r.otherN]);
      T(tag('状态字：没有「我发起 / 已加入」，「缺」后不带空格'), r.allTags.length > 0 && !r.allTags.some(t => /我发起|已加入|缺 /.test(t)), r.allTags);
      T(tag('状态字最多 3 个字（「N 个申请」除外）'), r.allTags.every(t => /个申请/.test(t) || [...t.trim()].length <= 3), r.allTags);
    }
    if (!W) {   // 12-01 方案第 2 步（手机端）：每个时段是一个白色圆角容器，行之间一条细线，状态字是灰色文字而不是胶囊
      const q = await pg.evaluate(() => {
        const l = document.querySelector('.glist'), g = l && l.querySelectorAll('.gr'), cs = (e, p) => getComputedStyle(e, p);
        if (!l || !g.length) return { none: 1 };
        const second = g[1], tg = g[0].querySelector('.tagx'), tb = g[0].querySelector('.gr-t b'), ls = cs(l);
        return { lBg: ls.backgroundColor, lR: parseFloat(ls.borderTopLeftRadius), lOv: ls.overflow, rowBg: cs(g[0]).backgroundColor, rowR: parseFloat(cs(g[0]).borderTopLeftRadius), rowH: g[0].getBoundingClientRect().height,
          line: second ? [cs(second, '::before').height, cs(second, '::before').backgroundColor] : null, first: cs(g[0], '::before').display, tagBg: cs(tg).backgroundColor, tagFs: cs(tg).fontSize, tagW: cs(tg).fontWeight, timeFs: cs(tb).fontSize, timeW: cs(tb).fontWeight, venW: cs(g[0].querySelector('.gr-m b')).fontWeight, tile: [...l.querySelectorAll('.gr-t:not(:has(.lt))')].map(e => { const r = e.getBoundingClientRect(), b = e.querySelector('b').getBoundingClientRect(), d = e.querySelector('span').getBoundingClientRect(), c = getComputedStyle(e);
          const base = el => { const p = document.createElement('i'); p.style.cssText = 'display:inline-block;width:0;height:0'; el.appendChild(p); const y = p.getBoundingClientRect().bottom; p.remove(); return y };
          const row = e.closest('.gr'), v = row.querySelector('.gr-m b'), m = row.querySelector('.gr-m span');
          return { w: Math.round(r.width), bg: c.backgroundColor, ta: c.textAlign, dr: Math.abs((b.left + b.width) - (d.left + d.width)), dr2: Math.abs((b.right) - (r.right - parseFloat(c.paddingRight))), b1: Math.abs(base(e.querySelector('b')) - base(v)), b2: Math.abs(base(e.querySelector('span')) - base(m)) } }), l2: [...g].slice(0, 4).map(row => { const base = el => { const p = document.createElement('i'); p.style.cssText = 'display:inline-block;width:0;height:0'; el.appendChild(p); const y = p.getBoundingClientRect().bottom; p.remove(); return y };
          const a = row.querySelector('.gr-t > span'), b = row.querySelector('.gr-m > span'), c = row.querySelector('.tagx'), d = row.querySelector('.dots'), cs = e => getComputedStyle(e), ys = [base(a), base(b), base(c)];
          return { spread: Math.max(...ys) - Math.min(...ys), fs: [...new Set([a, b, c].map(e => cs(e).fontSize))], fw: [...new Set([a, b, c].map(e => cs(e).fontWeight))], rr: Math.abs(d.getBoundingClientRect().right - c.getBoundingClientRect().right), l1: Math.abs((d.getBoundingClientRect().top + d.getBoundingClientRect().height / 2) - (row.querySelector('.gr-m b').getBoundingClientRect().top + row.querySelector('.gr-m b').getBoundingClientRect().height / 2)) } }), wrap: [...l.querySelectorAll('.gr-t > span:not(.lt)')].filter(e => e.getBoundingClientRect().height > 20).map(e => e.textContent), trunc: [...l.querySelectorAll('.gr-m b')].filter(e => e.scrollWidth > e.clientWidth).map(e => e.textContent), names: [...l.querySelectorAll('.gr-m b')].map(e => e.textContent.length), n: g.length, gap: second ? second.getBoundingClientRect().top - g[0].getBoundingClientRect().bottom : null };
      });
      T(tag('列表容器：卡片底色 --card（#FAFBFA，介于白和页面底之间）、圆角 20、裁切'), !q.none && q.lBg === 'rgb(250, 251, 250)' && q.lR === 20 && q.lOv === 'hidden', q);
      T(tag('行本身没有底色和圆角，行与行之间没有缝'), !q.none && q.rowBg === 'rgba(0, 0, 0, 0)' && q.rowR === 0 && (q.gap === null || q.gap === 0), q);
      T(tag('行之间一条 1px 细线，第一行上面没有'), !q.none && (q.line === null || q.line[0] === '1px') && q.first === 'none', q);
      T(tag('状态字是灰色文字：无底色、13px、400'), !q.none && q.tagBg === 'rgba(0, 0, 0, 0)' && q.tagFs === '13px' && q.tagW === '400', q);
      T(tag('时间 16px / 500（比场馆名轻，不抢视觉重心），行高不小于 76'), !q.none && q.timeFs === '16px' && q.timeW === '500' && +q.venW > +q.timeW && q.rowH >= 76, q);
      T(tag('时间栏：所有行同宽，没有底色，右对齐（时间和时长的右边缘在同一条竖线上）'), !q.none && q.tile.length > 0 && q.tile.every(t => t.w === q.tile[0].w && t.bg === 'rgba(0, 0, 0, 0)' && t.ta === 'right' && t.dr <= 1), q.tile);
      T(tag('基线对齐：时间与场馆名、时长与副信息各在同一条基线上（差 ≤ 1px）'), !q.none && q.tile.length > 0 && q.tile.every(t => t.b1 <= 1 && t.b2 <= 1), q.tile);
      T(tag('第二行三个字（时长 / 玩法 · UTR / 缺N）在同一条基线上（差 ≤ 1px）'), !q.none && q.l2.length > 0 && q.l2.every(r => r.spread <= 1), q.l2);
      T(tag('第二行三个字同字重 400、不加粗；时长 12px，玩法 · UTR 与状态字 13px（12-02 所有者定稿：时长改 12px）'), !q.none && q.l2.length > 0 && q.l2.every(r => r.fs.slice().sort().join() === '12px,13px' && r.fw.length === 1 && r.fw[0] === '400'), q.l2);
      T(tag('座位和状态字右边缘在同一条竖线上；座位与场馆名同一行中线'), !q.none && q.l2.length > 0 && q.l2.every(r => r.rr <= 1 && r.l1 <= 2), q.l2);
      T(tag('时长（1.5 小时）不换行'), !q.none && q.wrap.length === 0, q.wrap);
      T(tag('场馆名在 390 宽下不被截成「…」'), !q.none && q.trunc.length === 0, q.trunc);
      {   // 12-02 Issue #971 PR1：座位点缩小、「我」圆 12px 且字用 scale 缩小不溢出、时长「1.5小时」、三栏间距
        const z = await pg.evaluate(() => {
          const l = document.querySelector('.glist'), cs = e => getComputedStyle(e), rc = e => e.getBoundingClientRect();
          const mine = [...l.querySelectorAll('.gr')].find(x => x.querySelector('.dots i.me')); if (!mine) return { none: 1 };
          const me = mine.querySelector('.dots i.me'), inner = me.firstElementChild, dots = mine.querySelector('.dots'), plain = dots.querySelector('i:not(.me):not(.o)') || dots.querySelector('i:not(.me)');
          const hol = l.querySelector('.dots i.o'), mr = rc(me), ir = inner ? rc(inner) : null;
          const row = mine, t = row.querySelector('.gr-t'), tb = t.querySelector('b'), ts = t.querySelector(':scope > span:not(.lt)'), m = row.querySelector('.gr-m'), rs = cs(row);
          const nowrap = ts ? cs(ts).whiteSpace : null;
          return { meW: mr.width, meH: mr.height, meOv: cs(me).overflow, meScroll: [me.scrollWidth, me.clientWidth], innerFs: inner ? cs(inner).fontSize : null, innerTf: inner ? cs(inner).transform : null,
            innerBox: ir && [ir.left - mr.left, mr.right - ir.right, ir.top - mr.top, mr.bottom - ir.bottom].map(v => Math.round(v * 10) / 10), innerGlyphW: ir && ir.width,
            dotW: plain ? rc(plain).width : null, gap: cs(dots).columnGap, holBorder: (() => { for (const ss of document.styleSheets) { let rs; try { rs = ss.cssRules } catch (_) { continue } for (const r of rs) if (r.selectorText && /\.glist \.dots i\.o(,|$)/.test(r.selectorText) && r.style.borderWidth) return r.style.borderWidth } return null })(),
            durTxt: ts && ts.textContent, durFs: ts && cs(ts).fontSize, nowrap, durR: ts && rc(ts).right, timeR: rc(tb).right, durL: ts && rc(ts).left, timeL: rc(tb).left, durW: ts && rc(ts).width, timeW: rc(tb).width,
            padL: rs.paddingLeft, padR: rs.paddingRight, rowGap: rs.columnGap, tm: rc(t).right, mL: rc(m).left, rightEdge: rc(dots).right, rowRight: rc(row).right - parseFloat(rs.paddingRight), rFlex: cs(row.querySelector('.gr-r')).flexGrow + ' ' + cs(row.querySelector('.gr-r')).flexShrink };
        });
        T(tag('座位点 8px、间距 4px、空位描边 1.25px'), !z.none && Math.abs(z.dotW - 8) < .1 && z.gap === '4px' && z.holBorder === '1.25px', z);
        T(tag('「我」圆 12px（普通点的 1.5 倍），裁切 overflow:hidden'), !z.none && Math.abs(z.meW - 12) < .1 && Math.abs(z.meH - 12) < .1 && z.meOv === 'hidden', z);
        T(tag('「我」字：12px 渲染 + scale(.54)，视觉约 6.5px，不溢出圆（四边都留白、scrollWidth 不超）'), !z.none && z.innerFs === '12px' && z.innerTf !== 'none' && Math.abs(z.innerGlyphW - 6.5) < 1 && z.innerBox.every(v => v >= -.01) && z.meScroll[0] <= z.meScroll[1] + 1, z);
        T(tag('时长「1.5小时」：去空格、12px、不换行'), !z.none && /^[\d.]+小时$/.test(z.durTxt || '') && z.durFs === '12px' && z.nowrap === 'nowrap', z);
        T(tag('时间与时长右边缘对齐（≤1px），宽度相差 ≤ 8px（左边缘随之基本对齐；PingFang 真机再量）'), !z.none && Math.abs(z.durR - z.timeR) <= 1 && Math.abs(z.durW - z.timeW) <= 8, z);
        T(tag('三栏间距：时间栏→球场栏 22px；卡片左右内边距 18px；座位列靠右贴内边距'), !z.none && z.rowGap === '22px' && z.padL === '18px' && z.padR === '18px' && Math.abs(z.rightEdge - z.rowRight) <= 1, z);
      }
    }
    {   // 待确认：淡绿，不是琥珀（12-01 所有者要求）；状态字两端都没有胶囊底色
      const pq = await pg.evaluate(([SEL]) => {
        const el = document.querySelector(SEL + ' .tagx') && document.querySelector(SEL); if (!el) return { none: 1 };
        const cs = e => getComputedStyle(e), tg = el.querySelector('.tagx'), out = {}; el.style.transition = 'none'; tg.style.transition = 'none';
        for (const k of ['pending', 'hot', 'full']) { el.classList.remove('mine', 'pending', 'hot', 'full', 'past', 'live'); el.classList.add(k); out[k] = [cs(el).backgroundColor, cs(tg).backgroundColor, cs(tg).color] }
        return out;
      }, [sel]);
      const green = c => { const m = /rgb\((\d+), (\d+), (\d+)\)/.exec(c); return !!m && +m[2] > +m[1] && +m[2] >= +m[3] };
      if (!W) T(tag('待确认的行是淡绿底，字是绿色（不是琥珀 / 黄）'), !pq.none && green(pq.pending[0]) && green(pq.pending[2]), pq.pending);
      else T(tag('待确认的卡片字是绿色，不是琥珀'), !pq.none && green(pq.pending[2]), pq.pending);
      T(tag('缺N / 待确认 / 已满 的状态字没有底色（不是胶囊）'), !pq.none && ['pending', 'hot', 'full'].every(k => pq[k][1] === 'rgba(0, 0, 0, 0)'), pq);
    }
    if (!W) {   // 12-01 同意的方向：已结束的局默认折叠成当天底部一行「已结束 N 局」，点开才显示
      const e = await pg.evaluate(() => {
        const day = typeof UI.day === 'number' ? UI.day : 0, L = api.list().filter(c => dOff(c.start) === day && !c.past);
        if (L.length < 2) return { none: 1 };
        const c = L[0], ol = api.list; api.list = () => ol().map(x => x.id === c.id ? { ...x, past: true } : x); UI.mode = 'cal'; UI.exp = new Set(); render();
        const q = () => ({ rows: document.querySelectorAll('.gend .gr').length, btn: (document.querySelector('.gend .morebtn') || {}).textContent || '', pastInMain: [...document.querySelectorAll('.glist:not(.gend) .gr')].filter(x => x.dataset.open === c.id).length });
        const a = q(); UI.exp.add(day + '-ended'); render(); const o = q(); UI.exp = new Set(); api.list = ol; render();
        return { a, o, n: [...a.btn.matchAll(/\d+/g)][0] };
      });
      T(tag('已结束的局默认折叠成「已结束 N 局」，不在时段列表里'), !e.none && e.a.rows === 0 && /已结束 \d+ 局/.test(e.a.btn) && e.a.pastInMain === 0 && [...e.a.btn.trim()].length <= 7, e);
      T(tag('点开「已结束 N 局」后显示已结束的局，并有「收起」'), !e.none && e.o.rows >= 1 && /收起/.test(e.o.btn), e);
    }
    {   // 申请中（待确认）：「我」是浅绿底深绿字，占一个空位（复核员 12-01 指出此前无测试覆盖）
      const pd = await pg.evaluate(([SEL, WEBM]) => {
        const base = api.list().filter(c => !c.past && !c.isHost && !c.mine && c.spots > 0);
        if (!base.length) return { none: 1 };
        const c = base[0], ol = api.list; api.list = () => ol().map(x => x.id === c.id ? { ...x, mine: 'pending', isHost: false } : x);
        UI.tab = 'disc'; if (typeof UI.day === 'number') UI.day = dOff(c.start); if (typeof UI.page === 'number') UI.page = Math.max(0, Math.min(2, dOff(c.start)));
        try { BANDS.forEach(b => UI.exp && UI.exp.add && UI.exp.add(UI.day + '-' + b[0])) } catch (e) {}
        render();
        const el = document.querySelector(SEL + '[data-' + (WEBM ? 'sel' : 'open') + '="' + c.id + '"]'), dots = el && el.querySelector('.dots'); api.list = ol;
        if (!dots) return { missing: c.id };
        const is = [...dots.children], me = dots.querySelector('i.me'), cs = getComputedStyle(me);
        return { n: is.length, cap: c.capacity, meN: dots.querySelectorAll('i.me').length, first: is[0] === me, txt: me.textContent, cls: me.className, bg: cs.backgroundColor, fg: cs.color, tag: (el.querySelector('.tagx') || {}).textContent };
      }, [sel, W]);
      const rgb = c => (/rgb\((\d+), (\d+), (\d+)\)/.exec(c) || []).slice(1).map(Number);
      T(tag('申请中：第一个座位是「我」（仅一个），座位总数仍 = 容量，占一个空位'), !pd.none && !pd.missing && pd.first && pd.meN === 1 && pd.txt === '我' && pd.n === pd.cap, pd);
      T(tag('申请中的「我」是浅绿底（不是深绿）、深绿字，状态字「待确认」'), !pd.none && !pd.missing && rgb(pd.bg).length === 3 && rgb(pd.bg).reduce((a, b) => a + b) > 600 && rgb(pd.bg)[1] > rgb(pd.bg)[0] && rgb(pd.fg)[1] > rgb(pd.fg)[0] && rgb(pd.fg).reduce((a, b) => a + b) < 400 && pd.tag === '待确认', pd);
    }
    {   // 12-01 发现页精修：分割线两头对称缩进、行右边距 = 左边距、球局卡片统一用 --card 底色（网页端 .gc 同）
      const ln = await pg.evaluate(([WEBM]) => {
        const cs = (e, p) => getComputedStyle(e, p), card = getComputedStyle(document.documentElement).getPropertyValue('--card').trim();
        if (WEBM) { const g = document.querySelector('.gc:not(.row)'); return g ? { card, bg: cs(g).backgroundColor } : { none: 1 } }
        const l = document.querySelector('.glist'), rows = l && l.querySelectorAll('.gr'); if (!l || rows.length < 2) return { none: 1 };
        const r = rows[1], b = cs(r, '::before'), rr = r.getBoundingClientRect(), lr = l.getBoundingClientRect(), bd = parseFloat(cs(l).borderTopWidth);
        const tg = r.querySelector('.tagx').getBoundingClientRect(), pad = parseFloat(cs(r).paddingRight), padL = parseFloat(cs(r).paddingLeft);
        return { card, L: parseFloat(b.left), R: parseFloat(b.right), padR: pad, padL, border: bd, borderColor: cs(l).borderTopColor, lineBg: b.backgroundColor, tagRight: Math.round(rr.right - tg.right), lineH: b.height };
      }, [W]);
      T(tag('令牌 --card = #FAFBFA'), ln.card === '#FAFBFA', ln);
      if (W) T(tag('网页端球局卡片用 --card 底色'), !ln.none && ln.bg === 'rgb(250, 251, 250)', ln);
      else {
        T(tag('分割线两头对称缩进 18（12-02 由 16 改 18），行左右内边距相等（线的终点正好落在座位 / 状态字右边缘）'), !ln.none && ln.L === 18 && ln.R === 18 && ln.padL === 18 && ln.padR === 18 && ln.tagRight === ln.R, ln);
        T(tag('分割线 1px，用 --line2（#EFF1EF）；容器有 1px --line 描边'), !ln.none && ln.lineH === '1px' && ln.lineBg === 'rgb(239, 241, 239)' && ln.border === 1 && ln.borderColor === 'rgb(229, 232, 229)', ln);
      }
    }
    {   // 球局详情卡片（.pass）也用 --card 底色，和列表里的球局卡片一致
      const pb = await pg.evaluate(([WEBM]) => {
        const c = api.list().find(x => !x.past); if (!c) return { none: 1 };
        if (WEBM) { UI.sel = c.id; render() } else { closeDetail && closeDetail(); openDetail(c.id) }
        const p = document.querySelector('.pass'); return p ? { bg: getComputedStyle(p).backgroundColor } : { missing: 1 };
      }, [W]);
      T(tag('球局详情卡片 .pass 底色是 --card'), !pb.none && !pb.missing && pb.bg === 'rgb(250, 251, 250)', pb);
    }
    if (W) {   // 网页端窄格（容器 ≤118px 隐藏座位）与紧凑行里「我的局」的标识（12-01 所有者选方案 A：只留第一个座位「我」）
      const nr = await pg.evaluate(() => {
        render(); const mineC = api.list().find(c => !c.past && (c.isHost || c.mine === 'approved')), othC = (e => e && api.get(e.dataset.sel))([...document.querySelectorAll('.gc:not(.row)')].find(e => !e.querySelector('i.me') && e.querySelector('.dots i')));
        const vis = e => e && getComputedStyle(e).display !== 'none';
        const narrow = id => { const el = document.querySelector('.gc[data-sel="' + id + '"]'); if (!el) return null; el.style.width = '110px'; const me = el.querySelector('.gc-f .dots i.me'), oth = [...el.querySelectorAll('.gc-f .dots i:not(.me)')]; const r = { me: vis(me), othersShown: oth.filter(vis).length, w: Math.round(el.getBoundingClientRect().width), tag: vis(el.querySelector('.gc-f .tagx')) }; el.style.width = ''; return r };
        const row = c => { const h = document.createElement('div'); h.style.cssText = 'position:fixed;left:0;top:0;width:260px;z-index:99'; h.innerHTML = gcRow(c); document.body.appendChild(h); const r = h.querySelector('.gc.row'), me = r.querySelector('.dots i.me'), t = r.querySelector('.l'); const out = { me: !!me, txt: me && me.textContent, w: me && Math.round(me.getBoundingClientRect().width), right: me && t ? me.getBoundingClientRect().right <= t.getBoundingClientRect().left + 1 : null, overflow: r.scrollWidth > r.clientWidth + 1 }; h.remove(); return out };
        return { nMine: narrow(mineC.id), nOth: narrow(othC.id), rMine: row(mineC), rOth: row(othC) };
      });
      T(tag('窄格（≤118px）：我的局保留「我」座位，别的座位仍隐藏，状态字还在'), !nr.none && nr.nMine && nr.nMine.w <= 118 && nr.nMine.me === true && nr.nMine.othersShown === 0 && nr.nMine.tag, nr);
      T(tag('窄格：别人的局没有「我」，座位全隐藏'), !nr.none && nr.nOth && !nr.nOth.me && nr.nOth.othersShown === 0, nr);
      T(tag('紧凑行：我的局在状态字左边有「我」，别人的局没有，行不溢出'), !nr.none && nr.rMine.me && nr.rMine.txt === '我' && nr.rMine.right === true && !nr.rMine.overflow && !nr.rOth.me, nr);
    }
    {   // 详情页「球友」一栏同步（12-01 所有者选方案 A）：「还缺 N 位」→「缺N」，申请中写「待确认」
      const dc = await pg.evaluate(([WEBM]) => {
        const open = id => { if (WEBM) { UI.sel = id; render() } else { closeDetail && closeDetail(); openDetail(id) } };
        const chip = () => { const e = document.querySelector('.pp-h span'); return e ? e.textContent : null };
        const L = api.list().filter(c => !c.past && !c.isHost && !c.mine && c.spots > 0); if (!L.length) return { none: 1 };
        const c = L[0]; open(c.id); const a = chip();
        const og = api.get; api.get = i => { const x = og.call(api, i); return x && x.id === c.id ? { ...x, mine: 'pending', isHost: false } : x }; open(c.id); const p = chip(); api.get = og;
        return { a, p, spots: c.spots };
      }, [W]);
      T(tag('详情页球友一栏：没加入时写「缺N」，不再是「还缺 N 位」'), !dc.none && dc.a === '缺' + dc.spots, dc);
      T(tag('详情页球友一栏：申请中写「待确认」'), !dc.none && dc.p === '待确认', dc);
    }
    T(tag('无页面报错'), errs.length === 0, errs);
    await ctx.close();
  }
  await b.close(); console.log('seat_me: ' + pass + ' 通过, ' + fail + ' 失败'); process.exit(fail ? 1 : 0);
})();
