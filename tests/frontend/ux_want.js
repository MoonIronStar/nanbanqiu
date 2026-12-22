// 「想打」时间格（NBQ_WANT_ON，演示模式）：首页最上面一张格子；点时间 → 保存 → 出现「有人一起」→「我去」；没登录点保存要先登录；关着时完全没有。手机 + 电脑。
const { openApp, counter } = require('./helpers/ux');
(async () => {
  const { T, done } = counter('ux_want');
  for (const web of [false, true]) for (const on of [false, true]) {
    const tag = (web ? '电脑' : '手机') + (on ? '开' : '关');
    const { b, pg, errs } = await openApp({ flags: { want: on }, web });
    await pg.evaluate(web => { typeof closeSheet === 'function' && closeSheet(); ME.pact_at = Date.now(); UI.tab = 'disc'; if (web) UI.mode = 'agenda'; else UI.mode = 'cal'; render() }, web);
    await pg.settle(600);
    T(tag + '：格子', (await pg.$$('.want')).length === (on ? 1 : 0));
    if (on) {
      // 库里的城市键是 melb，网址里的 melbourne 会被接口拒掉（测试站实测 422）
      T(tag + '：接口传城市键', await pg.evaluate(() => CITY.key === 'melb' && !/city:\s*CITY\.slug/.test(String(wantLoad) + String(wantSave))));
      T(tag + '：3 行 × 7 天', (await pg.$$('.want-g button')).length === 21);
      T(tag + '：有人想打的格子是浅绿', (await pg.$$('.want-g button.has')).length === 2);
      T(tag + '：一开始没有保存按钮', (await pg.$$('[data-want-save]')).length === 0);
      const slot = await pg.evaluate(() => wantDay(1) + '|am');
      await pg.click(`[data-want="${slot}"]`); await pg.settle(200);
      T(tag + '：点一下变深绿、出现保存', (await pg.$$('.want-g button.on')).length === 1 && (await pg.textContent('[data-want-save]')).includes('1 个时间'));
      await pg.click(`[data-want="${slot}"]`); await pg.settle(200);
      T(tag + '：再点取消', (await pg.$$('.want-g button.on')).length === 0);
      await pg.click(`[data-want="${slot}"]`); await pg.click('[data-want-save]'); await pg.settle(600);
      T(tag + '：保存后出现有人一起', (await pg.$$('.want-m')).length === 1);
      T(tag + '：按钮是我去', (await pg.textContent('.want-m [data-wm-go]')).trim() === '我去');
      await pg.click('[data-wm-go]'); await pg.settle(600);
      T(tag + '：点了以后等对方确认', (await pg.textContent('.want-m')).includes('对方也确认后') && (await pg.$$('[data-wm-go]')).length === 0);
      T(tag + '：已保存的时间还是深绿', (await pg.$$('.want-g button.on')).length === 1);
      // 取消时间 → 配对跟着消失
      await pg.click(`[data-want="${slot}"]`); await pg.click('[data-want-save]'); await pg.settle(600);
      T(tag + '：取消时间后配对消失', (await pg.$$('.want-m')).length === 0);
      T(tag + '：通知能点回首页', await pg.evaluate(() => { const n = { id: 9001, user_id: ME.id, kind: 'want_match', game_id: null, from: null, at: Date.now() }; const [t] = ntfText(n); (typeof nrOpen === 'function' ? nrOpen : ntfOpen)(n); return t.includes('对上') && UI.tab === 'disc' }));
      // 没登录：点保存要先登录
      await pg.evaluate(web => { ME = null; WANT.key = ''; UI.tab = 'disc'; render() }, web); await pg.settle(400);
      await pg.click(`[data-want="${slot}"]`); await pg.click('[data-want-save]'); await pg.settle(500);
      T(tag + '：没登录先要手机号', await pg.evaluate(() => /手机号/.test(document.body.innerText)));
    }
    T(tag + '：无脚本错误', errs.length === 0, errs);
    await b.close();
  }
  // 刚约上时群聊还在加载，输入框会重画一次；预填的话不能因此丢掉（测试站实测丢了）
  for (const web of [false, true]) {
    const tag = web ? '电脑' : '手机';
    const { b, pg, errs } = await openApp({ flags: { want: true }, web });
    const gid = await pg.evaluate(web => {
      typeof closeSheet === 'function' && closeSheet();
      const g = GAMES.find(x => { web ? select(x.id) : openDetail(x.id); return document.querySelector(`[data-cx="game"][data-g="${x.id}"]`) });
      return g && g.id }, web);
    T(tag + '：找到一局能聊天的', !!gid);
    const kept = await pg.evaluate(async gid => {
      const nap = ms => new Promise(r => setTimeout(r, ms)), box = () => document.getElementById('cxIn');
      wantOpenGame(gid, true); await nap(1400);
      if (!box()) return 'no-input';
      const n = box().cloneNode(); n.value = ''; box().replaceWith(n); await nap(800);
      const v = box().value;
      box().value = ''; await nap(600);
      return [v, box().value];
    }, gid);
    T(tag + '：重画后预填还在，自己删掉不会再填回来', Array.isArray(kept) && kept[0] === '我带球，你呢？' && kept[1] === '', kept);
    T(tag + '：预填无脚本错误', errs.length === 0, errs);
    await b.close();
  }
  done();
})();
