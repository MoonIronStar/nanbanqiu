// 选场地（发布球局 / 约 TA 打球 里的「其他场地」）：单独一页，选了就是选了（11-24 真机：点「其他场地」搜到 Club 点了没选上、默认 Club 还亮着；
// 点搜索框时输入框被顶出屏幕、搜索结果在键盘下面点不到）。
// 查：① 点「其他场地」进入单独一页（没有长表单）；② 键盘弹出（先聚焦、后缩视口，和真机一致，不用 scrollIntoView 帮忙）：搜索框和第一条结果都在可视区，真实手指点击第一条就选中；
//    ③ 选中后回到表单：只有被选的那个亮着（默认 Club 不亮、没有重复按钮），它滚进了屏幕；④ 返回 / 添加球场取消：不改已选场地；⑤ 切换了日期 / 时间再进再出，别的选项不丢；
//    ⑥ 电脑网页端同一套逻辑。查不到：真机 iOS 键盘本身（仍须真机看，见 真机清单.md）。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
const FLOWS = [
  { name: '发布球局', a: 'ng', open: `openCreate()`, state: 'NG', redraw: 'drawCreate()' },
  { name: '约 TA', a: 'iv', open: `newInvite('han')`, state: 'IVF', redraw: 'drawInviteForm()' },
];
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const errs = [];
  for (const plat of ['pwa', 'web']) {
    const mob = plat === 'pwa';
    const ctx = await b.newContext({ viewport: mob ? { width: 390, height: 844 } : { width: 1280, height: 800 }, hasTouch: mob, isMobile: mob });
    const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message));
    await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, mob ? '南伴球_PWA.html' : '南伴球_Web.html')) }));
    await pg.route('https://nanbanqiu.test/vendor/**', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    const W = ms => pg.waitForTimeout(ms);
    await pg.goto('https://nanbanqiu.test/'); await W(900);
    for (const F of FLOWS) {
      const N = `${plat} ${F.name}`, A = F.a;
      await pg.setViewportSize(mob ? { width: 390, height: 844 } : { width: 1280, height: 800 }); await pg.evaluate(() => { const d = document.querySelector('.device'); d && d.classList.remove('kb'); try { closeSheet() } catch (_) { } try { closeModal() } catch (_) { } }); await W(300);
      await pg.evaluate(() => { setWho ? setWho('jason', true) : (ME = USERS.jason); ME.home_club_ids = ['v2'] }); await W(300);
      await pg.evaluate(j => (0, eval)(j), F.open); await W(500);
      const chips = () => pg.evaluate(a => { const l = [...document.querySelectorAll('.iv-chips')].find(c => c.querySelector(`[data-${a}="ven"]`)); if (!l) return null; const on = [...l.querySelectorAll(`[data-${a}="ven"].on`)].map(e => e.dataset.v), all = [...l.querySelectorAll(`[data-${a}="ven"]`)].map(e => e.dataset.v), more = l.querySelector(`[data-${a}="more"]`); return { on, all, dup: all.length !== new Set(all).size, moreOn: !!more && /\bon2?\b/.test(more.className) } }, A);
      const st = () => pg.evaluate(s => (0, eval)(s).venue_id, F.state);
      const d0 = await pg.evaluate(() => { const e = document.querySelector('.iv-days button:not(.on)'); return e ? e.dataset.v : null });
      // 先改一个别的选项（日期），后面验证「进出选场地页，别的选项不丢」
      if (d0 != null) { await pg.evaluate(([a, v]) => document.querySelector(`[data-${a}="day"][data-v="${v}"]`).click(), [A, d0]); await W(250) }
      const o0 = await pg.evaluate(s => (0, eval)(s).o, F.state);
      let c = await chips(); T(`${N}：初始只有默认 Club 亮着`, c && c.on.length === 1 && c.on[0] === 'v2' && !c.moreOn, c);
      // ① 进入单独一页
      await pg.evaluate(a => document.querySelector(`[data-${a}="more"]`).click(), A); await W(400);
      const v1 = await pg.evaluate(() => ({ pick: !!document.querySelector('.vpv'), form: !!document.querySelector('.ngf, .iv-days'), q: !!document.querySelector('.vpv .vp-in input') }));
      T(`${N}：点「其他场地」进入单独一页（有搜索框，没有长表单）`, v1.pick && v1.q && !v1.form, v1);
      // ② 键盘：先聚焦、后缩视口；输入后第一条结果在可视区，真实手指点它
      if (mob) { await pg.focus(`#${A}Q`); await pg.setViewportSize({ width: 390, height: 470 }); await W(600) } else await pg.focus(`#${A}Q`);
      await pg.keyboard.type('Mcc'); await W(400);
      const m = await pg.evaluate(a => { const i = document.getElementById(a + 'Q').getBoundingClientRect(), r = document.querySelector(`#${a}Res [data-${a}="pickVen"]`); if (!r) return { none: true }; const x = r.getBoundingClientRect(), top = document.elementFromPoint(x.left + x.width / 2, x.top + x.height / 2); return { id: r.dataset.v, inT: Math.round(i.top), inB: Math.round(i.bottom), rT: Math.round(x.top), rB: Math.round(x.bottom), vh: innerHeight, cx: x.left + x.width / 2, cy: x.top + x.height / 2, onTop: !!top && r.contains(top), kb: document.querySelector('.device') ? document.querySelector('.device').classList.contains('kb') : false } }, A);
      T(`${N}：键盘弹出时搜索框在可视区`, !m.none && m.inT >= 0 && m.inB <= m.vh + 1, m);
      T(`${N}：键盘弹出时第一条结果完整在可视区、没被盖住`, !m.none && m.rT >= m.inB - 1 && m.rB <= m.vh + 1 && m.onTop, m);
      if (m.none) continue;
      if (mob) await pg.touchscreen.tap(m.cx, m.cy); else await pg.mouse.click(m.cx, m.cy); await W(700);
      // ③ 选中结果
      const picked = await st(); c = await chips();
      T(`${N}：一次点击就选中（state 是点的那个，不是默认 Club）`, picked === m.id && picked !== 'v2', { picked, want: m.id });
      T(`${N}：回到表单，只有新选的亮着，默认 Club 不亮，没有重复按钮`, c && c.on.length === 1 && c.on[0] === m.id && c.all.includes('v2') && !c.dup && !c.moreOn, c);
      const vis = await pg.evaluate(([a, id]) => { const e = document.querySelector(`[data-${a}="ven"][data-v="${id}"]`); if (!e) return null; const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1 }, [A, m.id]);
      T(`${N}：新选的按钮在屏幕里（看得见它亮着）`, vis === true, vis);
      T(`${N}：进出选场地页，别的选项（日期）没丢`, (await pg.evaluate(s => (0, eval)(s).o, F.state)) === o0, o0);
      // 选回默认 Club：只剩一个亮
      await pg.evaluate(([a]) => document.querySelector(`[data-${a}="ven"][data-v="v2"]`).click(), [A]); await W(250); c = await chips();
      T(`${N}：点回默认 Club：只有它亮着`, c && c.on.length === 1 && c.on[0] === 'v2', c);
      // ④ 返回不改已选；添加球场取消回到搜索页（不是表单）
      await pg.setViewportSize(mob ? { width: 390, height: 844 } : { width: 1280, height: 800 }); await W(300);
      await pg.evaluate(a => document.querySelector(`[data-${a}="more"]`).click(), A); await W(300);
      await pg.evaluate(a => document.querySelector(`[data-${a}="addVen"]`).click(), A); await W(300);
      const ad = await pg.evaluate(() => ({ add: !!document.querySelector('.vp-add'), form: !!document.querySelector('.ngf, .iv-days') }));
      await pg.evaluate(a => document.querySelector(`[data-${a}="addCancel"]`).click(), A); await W(300);
      const ad2 = await pg.evaluate(() => ({ list: !!document.querySelector('.vpv #' + 'ngQ, .vpv #ivQ'), add: !!document.querySelector('.vp-add') }));
      T(`${N}：添加球场是单独一页，取消回到搜索页`, ad.add && !ad.form && ad2.list && !ad2.add, { ad, ad2 });
      await pg.evaluate(a => document.querySelector(`[data-${a}="vpBack"]`).click(), A); await W(400);
      const back = await pg.evaluate(() => ({ form: !!document.querySelector('.ngf, .iv-days'), pick: !!document.querySelector('.vpv') })); c = await chips();
      T(`${N}：点「返回」回到表单，已选场地不变`, back.form && !back.pick && (await st()) === 'v2' && c && c.on.length === 1 && c.on[0] === 'v2', { back, c });
      // ⑦ 没有常用 Club 的人：先看到表单（日期 / 时间都在），场地那一栏是「选择球场」按钮；不会一打开就只剩搜索页
      await pg.evaluate(() => { try { closeSheet() } catch (_) { } try { closeModal() } catch (_) { } ME.home_club_ids = [] }); await W(300);
      await pg.evaluate(j => (0, eval)(j), F.open); await W(500);
      await pg.evaluate(([s, r]) => { (0, eval)(s).venue_id = null; (0, eval)(r) }, [F.state, F.redraw]); await W(300);   // 约 TA 会按对方的 Club 预选，这里清掉
      const nh = await pg.evaluate(a => ({ form: !!document.querySelector('.ngf, .iv-days'), pick: !!document.querySelector('.vpv'), label: (document.querySelector(`[data-${a}="more"]`) || {}).textContent }), A);
      T(`${N}：没有常用 Club：先显示表单，场地一栏是「选择球场」`, nh.form && !nh.pick && nh.label === '选择球场', nh);
    }
    await ctx.close();
  }
  // 同类排查（11-24）：其他「搜索 → 选一项」的弹层，键盘弹出后（先聚焦、后缩视口、不用 scrollIntoView 帮忙）搜索框在可视区，且至少第一条结果完整可见
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message));
    await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, '南伴球_PWA.html')) }));
    await pg.route('https://nanbanqiu.test/vendor/**', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto('https://nanbanqiu.test/'); await pg.waitForTimeout(900); await pg.evaluate(() => setWho('jason', true)); await pg.waitForTimeout(400);
    for (const [name, js, inp, row, q] of [
      ['区域搜索', `openSuburbPicker()`, '#sbQ', '#sbBody [data-suburb]', 'mal'],
      ['我的 Club', `openClubs()`, '#clQ', '#clList [data-cl]', 'mal'],
      ['球拍搜索', `Object.assign(RK,{i:0,mode:'add',brand:null,ser:null,q:'',other:'',view:'brand',touched:false,keepNick:null,curKey:null});rkRender()`, '#rkQ', '#rkLs li, #rkLs button', 'w'],
    ]) {
      await pg.setViewportSize({ width: 390, height: 844 }); await pg.evaluate(() => { document.querySelector('.device').classList.remove('kb'); try { closeSheet() } catch (_) { } }); await pg.waitForTimeout(300);
      await pg.evaluate(j => (0, eval)(j), js); await pg.waitForTimeout(500);
      await pg.focus(inp); await pg.setViewportSize({ width: 390, height: 470 }); await pg.waitForTimeout(600); await pg.keyboard.type(q); await pg.waitForTimeout(400);
      const r = await pg.evaluate(([i, rw]) => { const e = document.querySelector(i).getBoundingClientRect(), rows = [...document.querySelectorAll(rw)].map(x => x.getBoundingClientRect()).filter(x => x.height > 0), vis = rows.filter(x => x.top >= e.bottom - 1 && x.bottom <= innerHeight + 1); return { inT: Math.round(e.top), inB: Math.round(e.bottom), vh: innerHeight, rows: rows.length, vis: vis.length } }, [inp, row]);
      T(`同类 ${name}：键盘弹出时搜索框在可视区、第一条结果看得见`, r.inT >= 0 && r.inB <= r.vh + 1 && r.rows > 0 && r.vis > 0, r);
    }
    await ctx.close();
  }
  T('无脚本错误', errs.length === 0, errs);
  await b.close(); console.log(`venue_picker: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
