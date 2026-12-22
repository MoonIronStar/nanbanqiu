// 未登录「我的」球员卡预览（Issue #1676 功能 5，开关 NBQ_MEPV_ON）：开 = 有淡卡且不进用户表；关 = 只有登录卡；登录后不出现。手机、网页各一遍。
const { openApp, counter } = require('./helpers/ux.js');
(async () => {
  const { T, done } = counter('ux_mepv');
  for (const web of [false, true]) for (const on of [true, false]) {
    const tag = (web ? '网页' : '手机') + (on ? '开' : '关');
    const { b, pg, errs } = await openApp({ flags: { mepv: on }, web });
    const see = () => pg.evaluate(web => { const root = web ? document.querySelector('#colL') : document.querySelector('#meBody'), c = root.querySelector('.me-pv'); return { card: !!(c && c.querySelector('.pc')), op: c && getComputedStyle(c).opacity, pe: c && getComputedStyle(c).pointerEvents, login: !!root.querySelector('[data-a="login"]'), left: !!(window.USERS || typeof USERS !== 'undefined') && typeof USERS['pv-me'] !== 'undefined' } }, web);
    await pg.evaluate(() => { setWho('guest', true); typeof closeSheet === 'function' && closeSheet(); UI.tab = 'me'; typeof go === 'function' ? go('me') : (location.hash = '#/me'); render() }); await pg.settle(600);
    const r = await see();
    T(tag + '：登录入口还在', r.login, r);
    T(tag + (on ? '：有淡淡的示例卡、不可点、假用户画完就删' : '：没有示例卡'), on ? r.card && +r.op < 0.6 && r.pe === 'none' && !r.left : !r.card, r);
    await pg.evaluate(() => { setWho('jason', true); typeof closeSheet === 'function' && closeSheet(); render() }); await pg.settle(400);
    T(tag + '：登录后不出现', !(await see()).card);
    T(tag + '：没有页面报错', errs.length === 0, errs);
    await b.close();
  }
  done();
})();
