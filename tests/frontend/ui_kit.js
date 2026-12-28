// 前端统一模块（ADR 0037，src/shared/script/0158）：nbqLayer 两端分派、nbqConfirm / nbqActions 只结算一次、按端版式、焦点、关闭路径。
// 真实模式（net_mock，页面开在 nanbanqiu.app），手机端 PWA 与网页端 Web 各跑一遍。
// 变异验证（12-27 手动做过）：去掉 MutationObserver → 「被别的弹层顶掉」一条超时红；按钮顺序两端互换 → 版式一条红；去掉 setTimeout 里的「节点还在才关」→ 「同步开了新弹层不关」一条红。
const { chromium } = require('playwright'); const net = require('../lib/net_mock.js'); const path = require('path');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const web of [false, true]) {
    const tag = web ? '网页端' : '手机端';
    const ctx = await b.newContext(web ? { viewport: { width: 1360, height: 860 } } : { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    await net.install(pg, { DIR, html: web ? '南伴球_Web.html' : '南伴球_PWA.html' });
    await pg.goto('https://nanbanqiu.app/'); await pg.settle(800);
    // 开头可能有自动提示：先收干净
    const clean = () => pg.evaluate(() => { UI.sheetBack = UI.modalBack = null; nbqLayer.close() }).then(() => pg.settle(400));
    await clean();
    const shut = () => pg.evaluate(() => !nbqLayer.isOpen());
    // 在页面里开一个确认框，返回一个能读结果的句柄（window.__r：undefined = 还没结算）
    const ask = (o, then) => pg.evaluate(([o, then]) => { window.__r = undefined; nbqConfirm(o).then(v => { window.__r = v; if (then) nbqLayer.open('<div id="after">下一屏</div>') }) }, [o, !!then]).then(() => pg.settle(300));
    const res = () => pg.until(() => pg.evaluate(() => window.__r !== undefined), 3000).then(() => pg.evaluate(() => window.__r === undefined ? 'hang' : window.__r));

    T(`${tag}：shell 分派`, (await pg.evaluate(() => nbqLayer.shell())) === (web ? 'modal' : 'sheet'));

    await ask({ title: '删除球友 <b>小王</b>？', body: 'TA 不会收到通知', ok: '删除', cancel: '先不删', danger: true });
    const d = await pg.evaluate(() => { const n = document.querySelector('.nbq-cf'), bs = [...n.querySelectorAll('.nbq-cf-bt button')];
      return { inRoot: !!nbqLayer.root().contains(n), role: n.getAttribute('role'), lab: !!document.getElementById(n.getAttribute('aria-labelledby')), desc: !!document.getElementById(n.getAttribute('aria-describedby')),
        order: bs.map(x => x.textContent), danger: bs.find(x => x.dataset.nbqcf === '1').classList.contains('btn-d'), focus: document.activeElement && document.activeElement.textContent,
        title: n.querySelector('.nbq-cf-t').textContent, hasB: !!n.querySelector('.nbq-cf-t b'), open: nbqLayer.isOpen(),
        dir: getComputedStyle(n.querySelector('.nbq-cf-bt')).flexDirection } });
    T(`${tag}：确认框画在弹层里，role=alertdialog，有标题 / 说明关联`, d.inRoot && d.open && d.role === 'alertdialog' && d.lab && d.desc, d);
    T(`${tag}：按端版式（手机竖排操作在上，网页横排取消在左）`, web ? (d.order.join() === '先不删,删除' && d.dir === 'row') : (d.order.join() === '删除,先不删' && d.dir === 'column'), d);
    T(`${tag}：危险操作是红色按钮`, d.danger, d);
    T(`${tag}：打开后焦点在取消`, d.focus === '先不删', d);
    T(`${tag}：标题是纯文字（转义，不当 HTML）`, d.title === '删除球友 <b>小王</b>？' && !d.hasB, d);
    await pg.click('.nbq-cf [data-nbqcf="1"]'); T(`${tag}：点操作 → true`, (await res()) === true); await pg.settle(400); T(`${tag}：点操作后弹层收起`, await shut());

    await ask({ title: '人齐了？', ok: '人齐了' }); await pg.click('.nbq-cf [data-nbqcf="0"]');
    T(`${tag}：点取消 → false`, (await res()) === false); await pg.settle(400); T(`${tag}：点取消后弹层收起`, await shut());

    await ask({ title: 'Esc', ok: '删除' }); await pg.keyboard.press('Escape');
    T(`${tag}：Esc → false`, (await res()) === false); await pg.settle(400); T(`${tag}：Esc 后弹层收起`, await shut());

    await ask({ title: '遮罩', ok: '删除' });
    if (web) await pg.mouse.click(20, 20); else await pg.evaluate(() => document.getElementById('sbg').click());
    T(`${tag}：点遮罩 → false`, (await res()) === false); await pg.settle(400); T(`${tag}：点遮罩后弹层收起`, await shut());

    await ask({ title: '被顶掉', ok: '删除' }); await pg.evaluate(() => nbqLayer.open('<div id="other">别的弹层</div>')); await pg.settle(300);
    T(`${tag}：被别的弹层顶掉 → false（不挂起）`, (await res()) === false);
    await pg.settle(300); T(`${tag}：顶掉它的弹层还开着`, await pg.evaluate(() => nbqLayer.isOpen() && !!document.getElementById('other')));
    await clean();

    await ask({ title: '接着开下一屏', ok: '删除' }, true); await pg.click('.nbq-cf [data-nbqcf="1"]');
    T(`${tag}：结算后调用方同步开了新弹层 → 不关`, (await res()) === true && await pg.settle(400).then(() => pg.evaluate(() => nbqLayer.isOpen() && !!document.getElementById('after'))));
    await clean();

    T(`${tag}：prev：点取消回到上一屏（同步重开，不关）；点遮罩直接关`, await pg.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms));
      nbqLayer.open('<div id="prev1">上一屏</div>'); await w(30); const p1 = nbqConfirm({ title: 'x', ok: '删除', prev: () => nbqLayer.open('<div id="prev1">上一屏</div>') }); await w(30);
      document.querySelector('.nbq-cf [data-nbqcf="0"]').click(); const v1 = await p1; await w(60); const back = nbqLayer.isOpen() && !!document.getElementById('prev1');
      let hit = 0; const p2 = nbqConfirm({ title: 'y', ok: '删除', prev: () => { hit++ } }); await w(30); nbqLayer.close(); const v2 = await p2; await w(60);
      return v1 === false && back && v2 === false && hit === 0 && !nbqLayer.isOpen() }));
    await clean();
    T(`${tag}：重复点也只结算一次`, await pg.evaluate(async () => { let n = 0; const p = nbqConfirm({ title: 'x', ok: '删除' }).then(() => n++); await new Promise(r => requestAnimationFrame(r));
      const ok = document.querySelector('.nbq-cf [data-nbqcf="1"]'); ok.click(); ok.click(); await p; await new Promise(r => setTimeout(r, 50)); return n === 1 }));
    await clean();

    await pg.evaluate(() => { window.__r = undefined; nbqActions({ title: '这张照片', items: [{ id: 'report', label: '举报' }, { id: 'del', label: '删除', danger: true }] }).then(v => { window.__r = v }) }); await pg.settle(300);
    const a = await pg.evaluate(() => { const n = document.querySelector('.nbq-ac'); return { role: n.getAttribute('role'), items: [...n.querySelectorAll('[role=menuitem]')].map(x => x.textContent), red: getComputedStyle(n.querySelector('.nbq-ac-i.d')).color, focus: document.activeElement && document.activeElement.textContent } });
    T(`${tag}：操作菜单 role=menu、条目 menuitem、危险条红字、焦点在取消`, a.role === 'menu' && a.items.join() === '举报,删除' && a.red === 'rgb(209, 67, 67)' && a.focus === '取消', a);
    await pg.click('.nbq-ac [data-nbqac="del"]'); T(`${tag}：操作菜单点条目 → 它的 id`, (await res()) === 'del'); await pg.settle(400); T(`${tag}：操作菜单收起`, await shut());
    await pg.evaluate(() => { window.__r = undefined; nbqActions({ items: [{ id: 'a', label: '甲' }] }).then(v => { window.__r = v }) }); await pg.settle(300);
    await pg.click('.nbq-ac [data-nbqac=""]'); T(`${tag}：操作菜单点取消 → null`, (await res()) === null); await pg.settle(400);

    T(`${tag}：nbqLayer.open 的 back 接管用户关闭`, await pg.evaluate(async () => { let hit = 0; nbqLayer.open('<p>x</p>', { back: () => { hit++; nbqLayer.dismiss() } }); await new Promise(r => setTimeout(r, 50)); nbqLayer.close(); await new Promise(r => setTimeout(r, 50)); return hit === 1 && !nbqLayer.isOpen() }));
    T(`${tag}：没有页面报错`, !errs.length, errs);
    await ctx.close();
  }
  await b.close(); console.log(`ui_kit: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})();
