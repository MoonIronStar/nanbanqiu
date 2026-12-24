// 带二维码的邀请图（NBQ_SHAREQR_ON）：分享里多一个入口，图上有时间 / 球场 / 还差几人 / 二维码；小红书球票照旧不带二维码；关着时没有入口。手机 + 电脑。
const path = require('path');
const { openApp, counter } = require('./helpers/ux');
(async () => {
  const { T, done } = counter('ux_shareqr');
  for (const web of [false, true]) for (const on of [false, true]) {
    const tag = (web ? '电脑' : '手机') + (on ? '开' : '关');
    const { b, pg, errs } = await openApp({ flags: { shareqr: on }, web });
    const id = await pg.evaluate(() => (GAMES.map(g => api.get(g.id)).find(c => c && c.start > NOW && c.spots === 1) || {}).id);
    T(tag + '：有一场差一人的局', !!id);
    await pg.addScriptTag({ path: path.join(__dirname, '../../vendor/qrcode.min.js') });   // 测试环境默认拦 /vendor/：不补上的话二维码是装饰图案
    await pg.evaluate(id => openShare(id), id); await pg.settle(500);
    T(tag + '：入口', (await pg.$$(`[data-inv="${id}"]`)).length === (on ? 1 : 0));
    if (on) {
      const r = await pg.evaluate(id => {
        const c = api.get(id), d = document.createElement('div'); d.innerHTML = inviteHTML(c); document.body.appendChild(d);
        const e = d.firstElementChild, x = d.textContent, img = d.querySelector('img');
        const o = { x, qr: !!img && /^data:image\/png/.test(img.src), venue: x.includes(c.v.short), ticketHasQr: /<img|data-qr/.test(ticketHTML(c)),
          w: e.offsetWidth, h: e.offsetHeight, over: e.scrollHeight - e.clientHeight };
        d.remove(); return o;
      }, id);
      T(tag + '：差一人的大字', r.x.includes('还差一个人'), r.x);
      T(tag + '：有球场和二维码', r.venue && r.qr, r);
      T(tag + '：小红书球票不带二维码', !r.ticketHasQr);
      T(tag + '：二维码库没加载时不放假码', await pg.evaluate(id => { const q = window.QRCode; window.QRCode = undefined; const h = inviteHTML(api.get(id)); window.QRCode = q; return !h.includes('<img') }, id));
      T(tag + '：固定尺寸且内容没溢出', r.w === 300 && r.h === 440 && r.over <= 0, r);
      if (!web) {
        await pg.click(`[data-inv="${id}"]`); await pg.settle(1200);
        T(tag + '：打开分享浮层', await pg.evaluate(() => !!NbqShare.current()));
      }
    }
    T(tag + '：无脚本错误', errs.length === 0, errs);
    await b.close();
  }
  done();
})();
