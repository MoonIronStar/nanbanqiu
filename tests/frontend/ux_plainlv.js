// 水平大白话（NBQ_PLAINLV_ON）：列表 / 详情 / 分享文案 / 筛选 / 发局表单用三档说法；链接卡片标题仍是数字（和服务端一致）；关着时一字不变。手机 + 电脑。
const { openApp, counter } = require('./helpers/ux');
(async () => {
  const { T, done } = counter('ux_plainlv');
  for (const web of [false, true]) for (const on of [false, true]) {
    const tag = (web ? '电脑' : '手机') + (on ? '开' : '关');
    const { b, pg, errs } = await openApp({ flags: { plainlv: on }, web });
    const r = await pg.evaluate(() => {
      const c = GAMES.map(g => api.get(g.id)).find(c => c && c.start > NOW && c.ntrp_min === 3 && c.ntrp_max === 3.5) || GAMES.map(g => api.get(g.id)).find(c => c && c.start > NOW && c.ntrp_min > 1);
      ngInit(); NG.venue_id = NG.venue_id || Object.keys(VEN)[0]; NG.search = false; const d = document.createElement('div'); d.innerHTML = ngFormHTML();
      return { lvl: lvl(c), share: shareText(c), og: ogTitle({ ...c, spots: 1 }), ticket: ticketHTML(c), bands: UB.map(b => b[2]), form: d.querySelector('.iv-lv').textContent,
        ends: [lvl({ ntrp_min: 1, ntrp_max: 16.5 }), lvl({ ntrp_min: 3, ntrp_max: 5 })] };
    });
    const words = /刚入门|能对拉|能打比赛/;
    if (on) {
      T(tag + '：水平是大白话', words.test(r.lvl) && !/\d/.test(r.lvl), r.lvl);
      T(tag + '：分享文案和球票不带 UTR 数字', words.test(r.share) && !/UTR/.test(r.share) && !/UTR/.test(r.ticket), r.share);
      T(tag + '：筛选三档', r.bands.join() === '刚入门,能对拉,能打比赛', r.bands);
      T(tag + '：发局表单', words.test(r.form) && !/UTR/.test(r.form), r.form);
      T(tag + '：不限和跨档', r.ends[0] === '不限' && r.ends[1] === '能对拉–能打比赛', r.ends);
    } else {
      T(tag + '：原样', /^\d/.test(r.lvl) && /UTR \d/.test(r.share) && r.bands.length === 5 && /UTR \d/.test(r.form), [r.lvl, r.form]);
    }
    const pre = await pg.evaluate(() => (document.body.textContent.match(/UTR\s*(刚入门|能对拉|能打比赛)/g) || []).length);
    T(tag + '：页面上没有「UTR + 大白话」', pre === 0, pre);
    T(tag + '：链接卡片标题仍是数字', /UTR (\d|不限)/.test(r.og), r.og);
    // 打开筛选，标签跟着换
    const lab = await pg.evaluate(web => { if (web) return [...document.querySelectorAll('.flab')].map(e => e.textContent); openFilter(); return [...document.querySelectorAll('#sheet .lab')].map(e => e.textContent) }, web);
    T(tag + '：筛选标题', lab.includes(on ? '水平' : 'UTR'), lab);
    T(tag + '：无脚本错误', errs.length === 0, errs);
    await b.close();
  }
  done();
})();
