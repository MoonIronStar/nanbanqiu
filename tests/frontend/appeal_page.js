// 盘查 P1-5 / 已定 7：申诉页问「你到了吗」+ 球局卡片、后果点开看、一句话说明框、提交前确认、按状态显示结果；开关关 = 原样。
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x) : '')) };
(async () => {
  const b = await chromium.launch({});
  for (const f of ['PWA', 'Web']) for (const on of ['1', '0']) {
    const ctx = await b.newContext({ viewport: f === 'PWA' ? { width: 390, height: 844 } : { width: 1360, height: 860 } });
    await ctx.addInitScript(v => { try { localStorage.setItem('nbq_ff_appeal2', v) } catch (_) { } }, on);
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', x => errs.push(x.message));
    await p.goto('file:///mnt/user-data/outputs/南伴球_' + f + '.html'); await p.settle(900);
    const r = await p.evaluate(async () => {
      const wait = ms => window.__nbqSettle ? __nbqSettle(ms) : new Promise(r => setTimeout(r, ms));
      const q = s => document.querySelector(`#sheet.show ${s}, #mbg.show ${s}`);
      const txt = () => q('.uf') ? q('.uf').innerText : '';
      const click = s => { const e = q(s); if (e) e.click(); return !!e };
      setWho('han', true); const gid = uxDemo('recap'), k = nsKey(gid, 'han'), o = {}; const open = async () => { try { UF_CLOSE() } catch (_) { } await wait(150); nsAppeal(gid); await wait(300) };
      NS[k] = new Set([rcOthers(GAMES.find(x => x.id === gid), 'han')[0]]);
      await open(); o.first = txt(); o.input = !!q('[data-apl="why"]');
      if (!o.input) return o;
      o.card = q('.uf-g').innerText; o.costHidden = !q('#aplCost').offsetParent; click('[data-apl="cost"]'); await wait(200); o.cost = txt();
      const g = GAMES.find(x => x.id === gid), was = [g.game_type, g.capacity]; g.game_type = 'doubles'; g.capacity = 4; await open(); o.doubles = q('.uf-g').innerText; [g.game_type, g.capacity] = was; await open();
      click('[data-apl="why"][data-v="other"]'); await wait(200); o.step2 = txt(); o.early = !!NS_APPEAL[k];
      click('[data-apl="send"]'); await wait(200); o.otherEmpty = !!q('#aplNote') && !NS_APPEAL[k];
      q('#aplNote').value = '路上堵车'; click('[data-apl="back"]'); await wait(200); click('[data-apl="why"][data-v="other"]'); await wait(200); o.kept = q('#aplNote') && q('#aplNote').value;
      click('[data-apl="send"]'); await wait(400); o.rec = NS_APPEAL[k] && { ...NS_APPEAL[k] };
      await open(); o.pending = txt();
      NS_APPEAL[k].status = 'upheld'; await open(); o.upheld = txt();
      NS_APPEAL[k].status = 'rejected'; await open(); o.rejected = txt(); o.mail = !!q('a[href="mailto:safety@nanbanqiu.app"]');
      delete NS_APPEAL[k]; await open(); click('.uf-q[data-apl="close"]'); await wait(300); o.closed = !q('.uf') && !NS_APPEAL[k];
      return o;
    });
    if (on === '0') T(f + ' 开关关：原来的申诉页', !r.input && /没有误会/.test(r.first), r.first);
    else {
      T(f + ' 第一步：问到没到、三个选项、后果默认收起', /你到了吗/.test(r.first) && /我到了/.test(r.first) && /申诉期间不算爽约/.test(r.first) && /我确实没去/.test(r.first) && r.costHidden && !/Lv3|联系你|通知你|暂停/.test(r.first), r.first);
      T(f + ' 点开看次数和等级后果', /不计入你的场次/.test(r.cost) && /赴约率/.test(r.cost) && /Lv3/.test(r.cost) && /Lv2/.test(r.cost), r.cost);
      T(f + ' 球局卡片：单打点名、双打只写人数', /单打 · 和 /.test(r.card) && /双打 · 4 人/.test(r.doubles) && !/和 /.test(r.doubles), [r.card, r.doubles]);
      T(f + ' 提交前有一步确认；「其他」要写说明；返回保留说明', /提交后不能修改/.test(r.step2) && !r.early && r.otherEmpty && r.kept === '路上堵车', r);
      T(f + ' 确认后记下原因和说明', r.rec && r.rec.reason === 'other' && r.rec.note === '路上堵车' && r.rec.status === 'pending', r.rec);
      T(f + ' 按状态显示', /正在核实/.test(r.pending) && /申诉成立/.test(r.upheld) && /记为爽约/.test(r.rejected) && r.mail && !/通知/.test(r.pending), [r.pending, r.upheld, r.rejected]);
      T(f + ' 「我确实没去」只关掉、不记东西', r.closed, r.closed);
    }
    T(f + ' ' + on + ' 没有页面错误', errs.length === 0, errs);
    await ctx.close();
  }
  console.log(`appeal_page: ${pass} 通过, ${fail} 失败`); await b.close(); process.exit(fail ? 1 : 0);
})();
