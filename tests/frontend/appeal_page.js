// 盘查 P1-5 / 已定 7：申诉页写明后果与现状、一句话说明框、提交前确认、按状态显示结果、「知道了」；开关关 = 原样。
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
      click('[data-apl="why"][data-v="other"]'); await wait(200); o.step2 = txt(); o.early = !!NS_APPEAL[k];
      click('[data-apl="send"]'); await wait(200); o.otherEmpty = !!q('#aplNote') && !NS_APPEAL[k];
      q('#aplNote').value = '路上堵车'; click('[data-apl="back"]'); await wait(200); click('[data-apl="why"][data-v="other"]'); await wait(200); o.kept = q('#aplNote') && q('#aplNote').value;
      click('[data-apl="send"]'); await wait(400); o.rec = NS_APPEAL[k] && { ...NS_APPEAL[k] };
      await open(); o.pending = txt();
      NS_APPEAL[k].status = 'upheld'; await open(); o.upheld = txt();
      NS_APPEAL[k].status = 'rejected'; await open(); o.rejected = txt();
      delete NS_APPEAL[k]; await open(); click('[data-apl="close"]'); await wait(300); o.closed = !q('.uf') && !NS_APPEAL[k];
      return o;
    });
    if (on === '0') T(f + ' 开关关：原来的申诉页', !r.input && /没有误会/.test(r.first), r.first);
    else {
      T(f + ' 写明后果和现状', /不计入你的场次/.test(r.first) && /赴约率/.test(r.first) && /Lv3/.test(r.first) && /知道了/.test(r.first) && /我们会看你写的说明/.test(r.first) && !/联系你|没有误会|通知你|暂停/.test(r.first), r.first);
      T(f + ' 提交前有一步确认；「其他」要写说明；返回保留说明', /不能修改或撤回/.test(r.step2) && !r.early && r.otherEmpty && r.kept === '路上堵车', r);
      T(f + ' 确认后记下原因和说明', r.rec && r.rec.reason === 'other' && r.rec.note === '路上堵车' && r.rec.status === 'pending', r.rec);
      T(f + ' 按状态显示', /正在核实/.test(r.pending) && /申诉成立/.test(r.upheld) && /没有通过/.test(r.rejected) && /safety@nanbanqiu\.app/.test(r.rejected), [r.pending, r.upheld, r.rejected]);
      T(f + ' 「知道了」只关掉、不记东西', r.closed, r.closed);
    }
    T(f + ' ' + on + ' 没有页面错误', errs.length === 0, errs);
    await ctx.close();
  }
  console.log(`appeal_page: ${pass} 通过, ${fail} 失败`); await b.close(); process.exit(fail ? 1 : 0);
})();
