// 打完「下周同一时间？」（NBQ_NEXTWK_ON + NBQ_WANT_ON）：赛后记录点「好了」后问一句；点「好」记进想打时间；「这次先不」什么都不记；任一开关关着就不问。手机 + 电脑。
const { openApp, counter } = require('./helpers/ux');
(async () => {
  const { T, done } = counter('ux_nextwk');
  const cases = [[true, true], [false, true], [true, false]];
  for (const web of [false, true]) for (const [nextwk, want] of cases) {
    const tag = (web ? '电脑' : '手机') + ` nextwk=${+nextwk} want=${+want}`, on = nextwk && want;
    const { b, pg, errs } = await openApp({ flags: { nextwk, want }, web });
    // 造一局昨天打完、我参加过的单打，打开赛后记录
    const ok = await pg.evaluate(() => {
      ME.pact_at = Date.now(); const id = 'nw1', other = Object.keys(USERS).find(u => u !== ME.id);
      GAMES.push({ id, share_code: 'NW01', host_id: ME.id, venue_id: Object.keys(VEN)[0], starts_at: new Date(+NOW - 20 * 36e5).toISOString(), duration_min: 90, game_type: 'singles', ntrp_min: 1, ntrp_max: 16.5, capacity: 2, status: 'completed', visibility: 'public', join_mode: 'approve', tags: [], created_at: +NOW - 3 * 864e5 });
      for (const u of [ME.id, other]) PARTS.push({ game_id: id, user_id: u, status: 'approved', role: u === ME.id ? 'host' : 'player', created_at: +NOW - 3 * 864e5 });
      rcOpen(id); return !!document.querySelector('[data-rc="done"]');
    });
    T(tag + '：赛后记录打开', ok);
    await pg.click('[data-rc="done"]'); await pg.settle(800);
    // 还有第二步（记手帐）时先不打扰；关掉那张卡片后才问
    if (await pg.evaluate(() => !!document.querySelector('#sheet.show .rc2,#mbg.show .rc2'))) {
      T(tag + '：第二步开着时不问', (await pg.$$('[data-nw]')).length === 0);
      await pg.evaluate(() => { typeof closeSheet === 'function' && closeSheet(); typeof closeModal === 'function' && closeModal() });
    }
    await new Promise(r => setTimeout(r, 900)); await pg.settle(500);
    T(tag + '：问不问', (await pg.$$('[data-nw]')).length === (on ? 2 : 0));
    if (on) {
      T(tag + '：写明是下周几', /下周[一二三四五六日]/.test(await pg.evaluate(() => document.body.innerText)));
      await pg.click('[data-nw]:not([data-nw=""])'); await pg.settle(900);
      const r = await pg.evaluate(() => [...(WANT.demo ? WANT.demo.mine : [])]);
      const exp = await pg.evaluate(() => { const s = nextWkSlot(GAMES.find(g => g.id === 'nw1')); return s.day + '|' + s.part });
      T(tag + '：记下了那个时间', r.includes(exp), [r, exp]);
      await pg.evaluate(() => { typeof closeSheet === 'function' && closeSheet(); typeof closeModal === 'function' && closeModal(); WANT.demo = null; WANT.dirty = false; nextWkAsk('nw1') }); await pg.settle(600);
      await pg.click('[data-nw=""]'); await pg.settle(500);
      T(tag + '：这次先不 → 不记', await pg.evaluate(() => !WANT.demo || !WANT.demo.mine.size));
    }
    T(tag + '：无脚本错误', errs.length === 0, errs);
    await b.close();
  }
  done();
})();
