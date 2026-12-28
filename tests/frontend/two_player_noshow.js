// 盘查 P2-6：「两人局」= 球局名额为 2（和服务端 v_confirmed_noshow 一致），不按实到人数；申诉没通过的爽约重新计入。
const { chromium } = require('playwright');
let pass = 0, fail = 0;
const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x) : '')) };
(async () => {
  const b = await chromium.launch({});
  for (const f of ['PWA', 'Web']) {
    const ctx = await b.newContext({ viewport: f === 'PWA' ? { width: 390, height: 844 } : { width: 1360, height: 860 } });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', x => errs.push(x.message));
    await p.goto('file:///mnt/user-data/outputs/南伴球_' + f + '.html'); await p.settle(900);
    const r = await p.evaluate(() => {
      setWho('han', true); const gid = uxDemo('recap'), g = GAMES.find(x => x.id === gid), u = rcOthers(g, 'han')[0], k = nsKey(gid, 'han'), o = {};
      NS[k] = new Set([u]); o.singles = nsConfirmed(gid, 'han');   // 单打：对方一人反馈就算
      g.capacity = 4; g.game_type = 'doubles'; o.doublesTwo = nsConfirmed(gid, 'han');   // 名额 4、只来了 2 人：一人反馈（非发起人被反馈的是发起人）不算
      g.capacity = 2; NS_APPEAL[k] = { status: 'pending' }; o.pending = nsConfirmed(gid, 'han');
      NS_APPEAL[k] = { status: 'upheld' }; o.upheld = nsConfirmed(gid, 'han');
      NS_APPEAL[k] = { status: 'rejected' }; o.rejected = nsConfirmed(gid, 'han');
      return o;
    });
    T(f + ' 单打一人反馈即确认', r.singles === true, r);
    T(f + ' 双打只来两人：一人反馈不算确认', r.doublesTwo === false, r);
    T(f + ' 申诉中 / 成立不计，没通过重新计入', r.pending === false && r.upheld === false && r.rejected === true, r);
    T(f + ' 没有页面错误', errs.length === 0, errs);
    await ctx.close();
  }
  console.log(`two_player_noshow: ${pass} 通过, ${fail} 失败`); await b.close(); process.exit(fail ? 1 : 0);
})();
