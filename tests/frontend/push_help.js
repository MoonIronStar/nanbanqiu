// 开关 NBQ_PUSH_HELP_ON（12-30 iPhone SE 真机：桌面 App 点「打开通知」只闪一句「可以在系统设置里打开」，系统设置里却找不到南伴球）。
//   根源：没有推送接口（iOS 16.4 以下）时代码根本没弹系统授权窗口，iOS 只给弹过窗口的网页 App 在「设置 → 通知」里列一行。
//   查什么（真实模式，桌面 App）：① 开关开 + 没有推送接口：「我的」页细条改说「收不到通知」，点细条 / 「开启通知」都弹分步说明，不闪一句去设置
//     ② iOS 15 说系统太旧和「软件更新」；iOS 18 说用 Safari 重新放到桌面 ③ 有接口、系统窗口没点允许 → 再试一次（按钮去 enablePush）
//     ④ 点了「不允许」→ 走被拒分步指引（设置 → 通知 → 南伴球）⑤ 开关关：细条和一闪提示一字不差
//     ⑥ 照表画（NBQ_NR_ENV_ON，预览站）：提醒方式浮层手机行「查看原因」→ 同一份说明；开关关时没有按钮
//   查不到：iPhone 真机上系统授权窗口本身、设置里是否列出南伴球（真机清单）。
const { chromium } = require('playwright');
const { openSeeded } = require('../lib/real_seeded.js');
let pass = 0, fail = 0;
const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
const IOS = v => `Mozilla/5.0 (iPhone; CPU iPhone OS ${v} like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148`;
(async () => {
  const b = await chromium.launch({ executablePath: process.env.NBQ_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  try {
    // api：false = 删掉 Notification / PushManager（iOS 16.4 以下的桌面 App）；ask = requestPermission 的答案
    const open = async ({ flag, ua, api = true, ask = 'default', nr = '0' }) => {
      const ctx = await b.newContext({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true, userAgent: ua });
      await ctx.addInitScript(([flag, api, ask, nr]) => {
        localStorage.setItem('nbq_ff_push_help', flag); localStorage.setItem('nbq_ff_nr_env', nr); localStorage.setItem('nbq_ff_me2', '1'); localStorage.removeItem('nbq_me2_nr_x');
        if (!api) { try { delete window.Notification; delete window.PushManager } catch (_) { } Object.defineProperty(window, 'Notification', { value: undefined, configurable: true }); delete window.Notification; delete window.PushManager }
        else { let p = 'default'; Object.defineProperty(Notification, 'permission', { configurable: true, get: () => p }); Notification.requestPermission = () => { window.__asked = (window.__asked || 0) + 1; p = ask; return Promise.resolve(ask) } }
      }, [flag, api, ask, nr]);
      const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
      await openSeeded(pg);
      await pg.evaluate(() => { setEnv('pwa'); PUSH.enabled = false; window.__toasts = []; const o = toast; toast = function (m) { window.__toasts.push(m); return o.apply(this, arguments) }; go('me'); render() }); await pg.settle(500);
      return { ctx, pg, errs };
    };
    const strip = pg => pg.evaluate(() => { const e = document.querySelector('.me2-strip .me2-sb'); return e ? { t: e.innerText.trim(), a: e.dataset.a } : null });
    const sheet = pg => pg.evaluate(() => { const s = document.getElementById('sheet'), h = s && s.classList.contains('show') && s.querySelector('[data-pushhelp]'); return h ? { k: h.dataset.pushhelp, text: s.innerText, btns: [...s.querySelectorAll('button[data-a]')].map(x => x.dataset.a) } : null });
    const toasts = pg => pg.evaluate(() => window.__toasts);

    // ① ② iOS 15.7 桌面 App，没有推送接口
    { const { ctx, pg, errs } = await open({ flag: '1', ua: IOS('15_7'), api: false });
      T('开关开 · 没有推送接口：状态是 unsupported', await pg.evaluate(() => pushState()) === 'unsupported');
      const s = await strip(pg);
      T('「我的」页细条不再写「打开通知」，改说收不到、点了看原因', s && /收不到通知/.test(s.t) && s.a === 'pushHelp', s);
      await pg.click('.me2-strip .me2-sb'); await pg.settle(500);
      const h = await sheet(pg);
      T('点细条：弹说明（升级系统），写出 16.4、当前 15.7，路径胶囊「设置 › 通用 › 软件更新」', h && h.k === 'old_ios' && /16\.4/.test(h.text) && /15\.7/.test(h.text) && await pg.evaluate(() => [...document.querySelectorAll('#sheet .ph-path b')].map(b => b.innerText).join('/')) === '设置/通用/软件更新', h);
      T('字少：说明整屏文字不超过 50 个字（12-30 用户：字太多太吓人）', h && [...h.text.replace(/\s/g, '')].length <= 50, h && h.text);
      T('主按钮「知道了」可以关', h && h.btns.includes('close'), h);
      await pg.evaluate(() => closeSheet()); await pg.settle(300);
      await pg.evaluate(() => enablePush()); await pg.settle(500);
      T('别的入口点「开启通知」（enablePush）也弹同一份说明，不闪一句去设置', (await sheet(pg) || {}).k === 'old_ios' && !(await toasts(pg)).some(m => /系统设置/.test(m)), await toasts(pg));
      T('没有页面报错', errs.length === 0, errs);
      await ctx.close(); }
    // ② iOS 18 桌面图标却没有推送接口 → 重新用 Safari 放到桌面
    { const { ctx, pg } = await open({ flag: '1', ua: IOS('18_6'), api: false });
      await pg.evaluate(() => enablePush()); await pg.settle(500); const h = await sheet(pg);
      T('iOS 18 没有推送接口：说重新放到桌面，主按钮「查看步骤」去放到桌面图解（a2hs）', h && h.k === 'ios_not_webapp' && /重新放到桌面/.test(h.text) && h.btns.includes('a2hs'), h);
      await ctx.close(); }
    // ③ 有接口，系统窗口没选
    { const { ctx, pg } = await open({ flag: '1', ua: IOS('18_6'), ask: 'default' });
      T('有接口 · 还没问过：细条照旧「打开通知」', ((await strip(pg)) || {}).a === 'enablePush');
      await pg.click('.me2-strip .me2-sb'); await pg.settle(600);
      const h = await sheet(pg);
      T('点了真的弹系统授权窗口（requestPermission 被调）', await pg.evaluate(() => window.__asked) === 1);
      T('窗口没点允许：弹「还没开启通知」，主按钮「再试一次」去 enablePush，不闪一句去设置', h && h.k === 'not_allowed' && h.btns.includes('enablePush') && !(await toasts(pg)).some(m => /系统设置/.test(m)), [h, await toasts(pg)]);
      await ctx.close(); }
    // ④ 点了「不允许」
    { const { ctx, pg } = await open({ flag: '1', ua: IOS('18_6'), ask: 'denied' });
      await pg.click('.me2-strip .me2-sb'); await pg.settle(600);
      const txt = await pg.evaluate(() => { const s = document.getElementById('sheet'); return s.classList.contains('show') && s.querySelector('[data-a="pushRecheck"]') ? s.innerText : '' });
      T('点了「不允许」：同一版式的说明（data-pushhelp=denied），路径胶囊「设置 › 通知 › 南伴球 › 允许通知」', await pg.evaluate(() => !!document.querySelector('#sheet [data-pushhelp="denied"]') && [...document.querySelectorAll('#sheet .ph-path b')].map(b => b.innerText).join('/') === '设置/通知/南伴球/允许通知'));
      T('点了「不允许」：走被拒指引（设置 → 通知 → 南伴球），不闪一句', /通知/.test(txt) && /南伴球/.test(txt) && !(await toasts(pg)).some(m => /系统设置/.test(m)), [txt, await toasts(pg)]);
      await ctx.close(); }
    // ⑤ 开关关：原样
    { const { ctx, pg } = await open({ flag: '0', ua: IOS('15_7'), api: false });
      const s = await strip(pg);
      T('开关关：细条一字不差「打开通知，不错过球友消息」→ enablePush', s && s.t === '打开通知，不错过球友消息' && s.a === 'enablePush', s);
      await pg.click('.me2-strip .me2-sb'); await pg.settle(500);
      T('开关关：照旧一闪「没有开启通知，可以在系统设置里打开」，不弹说明', (await toasts(pg)).includes('没有开启通知，可以在系统设置里打开') && !(await sheet(pg)), await toasts(pg));
      await ctx.close(); }
    // ⑥ 预览站（通知入口照表画 NBQ_NR_ENV_ON 开）：系统太旧时「我的」页不催，设置 → 提醒方式 → 手机行有「查看原因」→ 同一份说明（12-30 用户 iOS 16.2 在预览站只看到「系统太旧」没有下一步）
    { const { ctx, pg, errs } = await open({ flag: '1', nr: '1', ua: IOS('16_2'), api: false });
      T('照表画：系统太旧时「我的」页没有细条', !(await strip(pg)));
      await pg.evaluate(() => nrSettings()); await pg.settle(500);
      const btn = await pg.$('#sheet [data-a="pushHelp"]');
      T('提醒方式浮层手机行：写「系统太旧」并有「查看原因」按钮', !!btn && /系统太旧/.test(await pg.evaluate(() => document.getElementById('sheet').innerText)) && (await btn.innerText()).trim() === '查看原因');
      if (btn) { await btn.click(); await pg.settle(500) }
      const h = await sheet(pg);
      T('点「查看原因」：弹升级系统的说明，写出 16.2', h && h.k === 'old_ios' && /16\.2/.test(h.text), h);
      T('没有页面报错（照表画）', errs.length === 0, errs);
      await ctx.close(); }
    { const { ctx, pg } = await open({ flag: '0', nr: '1', ua: IOS('16_2'), api: false });
      await pg.evaluate(() => nrSettings()); await pg.settle(500);
      T('照表画 + 开关关：手机行照旧没有按钮', !(await pg.$('#sheet [data-a="pushHelp"]')) && /系统太旧/.test(await pg.evaluate(() => document.getElementById('sheet').innerText)));
      await ctx.close(); }
  } finally { await b.close() }
  console.log(`push_help: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('FAIL 运行出错 ' + (e && e.stack || e)); process.exit(1) });
