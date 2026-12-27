// nbq-allow: demo-mode #1339（演示模式旧测试：迁到真实模式后删这行）
// 一月看球外壳（#1006 §9 #5）：开关默认关时两端没有任何看球节点、#/ao 不起作用；开关开时有入口、能进空页、返回键能退出、直接打开链接能进。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0;
const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
(async () => {
  const b = await chromium.launch({});
  const errs = [];
  for (const f of ['PWA', 'Web']) {
    const W = f === 'Web', HTML = fs.readFileSync(path.join(DIR, '南伴球_' + f + '.html'));
    const open = async ({ flag = true, ls, off = false, hash = '', width, host = 'nanbanqiu.test' } = {}) => {
      const ctx = await b.newContext({ viewport: { width: width || (W ? 1360 : 390), height: 844 } });
      if (flag || ls) await ctx.addInitScript(v => localStorage.setItem('nbq_ff_ao', v), ls || '1');
      if (off) await ctx.addInitScript(() => localStorage.setItem('nbq_off', '["off_ao"]'));
      const p = await ctx.newPage(); p.on('pageerror', x => errs.push(f + ' ' + x.message));
      await p.route('https://' + host + '/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: HTML }));
      await p.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await p.route('https://basemaps.cartocdn.com/**', r => r.abort()); await p.route('https://*.supabase.co/**', r => r.abort());
      await p.goto('https://' + host + '/' + hash); await p.settle(900); return p };
    const nodes = p => p.evaluate(() => document.querySelectorAll('[data-ao],#aoPage').length);
    const shown = p => p.evaluate(() => { const e = document.getElementById('aoPage'); return !!(e && !e.hidden && e.offsetHeight > 200) });
    const hash = p => p.evaluate(() => location.hash);
    const close = p => p.context().close();

    // 12-17 所有者同意正式站默认开；本机 nbq_ff_ao=0 / 后台 off_ao 能关
    let p = await open({ flag: false });
    T(f + ' 正式站默认开：有入口', (await nodes(p)) > 0, await nodes(p)); await close(p);
    p = await open({ flag: false, ls: '0' });
    T(f + ' 开关关：没有任何看球节点', (await nodes(p)) === 0, await nodes(p)); await close(p);
    p = await open({ flag: false, ls: '0', hash: '#/ao' });
    T(f + ' 开关关：打开 #/ao 链接还是原来的首页', (await nodes(p)) === 0); await close(p);
    // 测试库预览站（*.nanbanqiu-preview.pages.dev）默认开，本机 nbq_ff_ao=0 能关（方案 §8.2）
    const STG = 'ao-shell.nanbanqiu-preview.pages.dev';
    p = await open({ flag: false, host: STG });
    T(f + ' 预览站默认开：有入口', (await nodes(p)) > 0, await nodes(p)); await close(p);
    p = await open({ flag: false, ls: '0', host: STG });
    T(f + ' 预览站本机 nbq_ff_ao=0：关掉', (await nodes(p)) === 0, await nodes(p)); await close(p);
    p = await open({ off: true, hash: '#/ao' });
    T(f + ' 远程熄灭 off_ao：本机开了也不出现', (await nodes(p)) === 0); await close(p);

    p = await open();
    T(f + ' 开关开：有看得见的入口', await p.isVisible('[data-ao="open"]'));
    T(f + ' 开关开：没点之前页面不出现', !(await shown(p)));
    // 手机第一次打开会弹位置授权，先关掉再点入口
    await p.evaluate(() => { if (typeof closeSheet === 'function') closeSheet() }); await p.settle(500);
    await p.click('[data-ao="open"]'); await p.settle(300);
    T(f + ' 点入口：进看球页，地址是 #/ao', (await shown(p)) && (await hash(p)) === '#/ao', await hash(p));
    T(f + ' 页上写明不是赛事官方', /非赛事官方/.test(await p.innerText('#aoPage')));
    await p.goBack(); await p.settle(300);
    T(f + ' 浏览器返回：回到原页', !(await shown(p)) && (await hash(p)) !== '#/ao', await hash(p));
    await p.click('[data-ao="open"]'); await p.settle(300);
    await p.click('[data-ao="back"]'); await p.settle(300);
    T(f + ' 页内返回：回到原页', !(await shown(p)) && (await hash(p)) !== '#/ao', await hash(p));
    if (W) {
      await p.click('[data-ao="open"]'); await p.settle(300);
      await p.click('#tabs [data-tab="mine"]'); await p.settle(300);
      T(f + ' 点别的导航：看球页收起', !(await shown(p)) && (await hash(p)) !== '#/ao', await hash(p));
    }
    await close(p);

    p = await open({ hash: '#/ao' });
    T(f + ' 直接打开链接：进看球页', await shown(p));
    if (!W) T(f + ' 直接打开链接：不弹位置授权盖住', !/发现附近的球局/.test(await p.innerText('body')));
    await p.click('[data-ao="back"]'); await p.settle(300);
    T(f + ' 直接进来的返回：留在站内首页', !(await shown(p)) && p.url().startsWith('https://nanbanqiu.test/'), p.url()); await close(p);

    // 320 宽：和开关关着时比，加了入口不让页面变得更宽
    const overflow = async flag => { const q = await open({ width: 320, flag }); const n = await q.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); await close(q); return n };
    const [w0, w1] = [await overflow(false), await overflow(true)];
    T(f + ' 320 宽：加了入口页面没有变宽', w1 <= w0, [w0, w1]);
  }
  T('没有页面报错', !errs.length, errs);
  await b.close(); console.log(`\nao_shell: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
