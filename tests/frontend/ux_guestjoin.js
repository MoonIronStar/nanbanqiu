// 扫码先看局（NBQ_GUESTJOIN_ON）：没登录看得到整局，按钮是「我去」；点了才要手机号；登录后该申请才弹申请框。关着时照旧「申请加入」。手机 + 电脑。
const { openApp, counter } = require('./helpers/ux');
(async () => {
  const { T, done } = counter('ux_guestjoin');
  for (const web of [false, true]) for (const on of [false, true]) {
    const tag = (web ? '电脑' : '手机') + (on ? '开' : '关');
    const { b, pg, errs } = await openApp({ flags: { guestjoin: on }, web, who: null });
    const id = await pg.evaluate(web => {
      typeof closeSheet === 'function' && closeSheet(); ME = null; render();
      const c = GAMES.map(g => api.get(g.id)).find(c => c && c.start > NOW && stateOf(c) === 'open' && !isW(c) && !ugInstant(c));
      web ? select(c.id) : openDetail(c.id, true); return c.id;
    }, web);
    await pg.settle(600);
    const sel = (web ? '#colR ' : '#dAct ') + '[data-a="apply"]';
    const label = await pg.evaluate(s => { const b = document.querySelector(s); return b && b.textContent.trim() }, sel);
    T(tag + '：按钮', label === (on ? '我去' : '申请加入'), label);
    T(tag + '：没登录就看得到球场和时间', await pg.evaluate(id => document.body.innerText.includes(api.get(id).v.short) || document.body.innerText.includes(api.get(id).v.name), id));
    T(tag + '：安心话只在开着时', (await pg.$$('.gj-note')).length === (on ? 1 : 0));
    await pg.click(sel); await pg.settle(600);
    T(tag + '：点了才要手机号', await pg.evaluate(() => /手机号/.test(document.body.innerText) && typeof AUTH.next === 'function'));
    if (on) {
      // 登录回来：自己发的局不再弹申请框；别人的局照常弹
      const r = await pg.evaluate(id => {
        const c = api.get(id), shut = () => { typeof closeSheet === 'function' && closeSheet(); typeof closeModal === 'function' && closeModal() };
        const open = () => !!document.querySelector('#applyMsg');
        shut(); const box = document.querySelector('#applyMsg'); if (box) box.remove();
        setWho(c.host_id, true); shut(); openApply(id); const mine = open(); shut();
        return { mine };
      }, id);
      T(tag + '：自己的局登录后不弹申请框', r.mine === false, r);
    }
    T(tag + '：无脚本错误', errs.length === 0, errs);
    await b.close();
  }
  done();
})();
