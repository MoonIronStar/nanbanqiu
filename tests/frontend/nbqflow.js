// nbq-allow: demo-mode #1339（演示模式旧测试：迁到真实模式后删这行）
// NbqFlow 登录整页流程（#689 第 1 个 PR，开关 NBQ_FLOW_LOGIN_ON）：步骤切换 / 返回 / 防重复 / 错误清空 / 键盘高度下输入框仍在可视区；关开关 = 旧弹层。
// iOS 真键盘本地复现不了：这里只做「模拟键盘高度（缩小视口）」的量化断言，真机项由所有者 ?dbg 数值确认。
const { chromium } = require('playwright'); const { pinOldProfile } = require('../lib/np_profile.js');   // 本文件测登录整页；登录完成后进的是旧资料弹层（新资料整页的衔接见 np_profile_v3）
 const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const on of [true, false]) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, userAgent: IOS, hasTouch: true, isMobile: true });
    await pinOldProfile(ctx);
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    if (on) await pg.addInitScript(() => { try { localStorage.setItem('nbq_ff_flow', '1') } catch (_) {} });
    await pg.addInitScript(() => { window.AN_LOG = [] });   // 埋点测试钩子（anPush 会把事件同步进来）
    await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, '南伴球_PWA.html')) }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto('https://nanbanqiu.test/'); await pg.settle(500);
    const tag = on ? '开关开' : '开关关';
    T(`${tag}：开关值`, (await pg.evaluate(() => NBQ_FLOW_LOGIN_ON)) === on);
    await pg.evaluate(() => { window.__nf = []; document.addEventListener('nbqflow', e => __nf.push(e.detail.kind + ':' + (e.detail.step || ''))); window.__nfFlow = null; document.addEventListener('nbqflow', e => { __nfFlow = e.detail.flow }) });
    await pg.evaluate(() => openAuth(null, '登录后即可发起球局')); await pg.settle(500);
    const st = await pg.evaluate(() => ({ flow: !!document.querySelector('#nbqflow'), sheet: !!document.querySelector('#sheet #ph'), ph: !!document.querySelector('#ph') }));
    if (!on) { T('关：仍是旧登录弹层，没有整页', !st.flow && st.sheet && st.ph, st); T(`${tag}：无脚本错误`, !errs.length, errs); await ctx.close(); continue }
    const r = await pg.evaluate(() => { const f = document.querySelector('#nbqflow').getBoundingClientRect(), i = document.querySelector('#ph').getBoundingClientRect(), c = document.querySelector('.nf-cta').getBoundingClientRect();
      return { w: f.width, h: f.height, top: i.top, ctaBottom: c.bottom, ctaGap: c.top - i.bottom, focus: document.activeElement && document.activeElement.id, title: document.querySelector('.nf-t').textContent, sub: document.querySelector('.nf-s').textContent, sheet: !!document.querySelector('#sheet #ph') } });   // 启动时的「允许定位」弹层可能还开着（在整页下面），只看登录输入框不在弹层里
    T('开：整页铺满、手机号不在旧弹层里', r.w === 390 && r.h === 844 && !r.sheet, r);
    // 11-26 改规则（ADR 0021）：原「输入框顶部 < 220px」是贴顶时代的口径，会逼页面贴顶；换成真正要守的「键盘预算」：iPhone 大屏键盘 + 联想条约 340pt，主按钮底边要在 innerHeight − 346 之上，键盘起来也看得见
    T('开：标题 + 原因副标题；主按钮紧跟输入框下方，且在键盘预算（innerHeight − 346）之上', r.title === '用手机号继续' && /登录后即可发起球局/.test(r.sub) && r.ctaBottom <= 844 - 346 && r.ctaGap > 0 && r.ctaGap < 40, r);
    T('开：自动聚焦手机号', r.focus === 'ph', r);
    // 版面契约（ADR 0021，11-27 修订）：标题落在屏幕 15%–40%（重心不贴顶）；head 放功能性图标方块（11-26「图标没必要」被 11-27 所有者改为「要合适的图标、不用 logo」）；同意文字紧跟主按钮（不放页脚，键盘会盖住）
    const L = await pg.evaluate(() => { const t = document.querySelector('.nf-t').getBoundingClientRect(), h = document.querySelector('.nf-head'), c = document.querySelector('.nf-cta').getBoundingClientRect(), f = document.querySelector('.nf-body .fine'); return { r: t.top / innerHeight, icon: !!h && (() => { const i = h.querySelector('.nf-ic'), r = i && i.getBoundingClientRect(); return !!r && Math.abs(r.width - 56) <= 1 && Math.abs(r.height - 56) <= 1 && r.bottom <= t.top && Math.abs(r.left + r.width / 2 - innerWidth / 2) <= 2 && i.getAttribute('aria-hidden') === 'true' && i.querySelectorAll('svg').length === 1 && !document.querySelector('#nbqflow img, #nbqflow use, .nf-ball') })(), consentNearCta: !!f && /同意/.test(f.textContent) && f.getBoundingClientRect().top - c.bottom < 40 } });
    T('版面：标题在屏幕 15%–40%；标题上方居中一个 56×56 的功能性图标方块（内联 SVG、aria-hidden，不是 logo / 装饰图）', L.icon && L.r >= .15 && L.r <= .4, L);
    T('版面：「继续即表示同意」紧跟主按钮（不放页脚）', L.consentNearCta, L);
    // 校验：手机号不合法 → 页内红字，不进下一步
    await pg.click('.nf-cta'); await pg.settle(200);
    const e1 = await pg.evaluate(() => ({ err: document.querySelector('#nfErr').textContent, step: NbqFlow.step() }));
    T('错误：手机号不合法 → 页内红字、仍在手机号步', /请输入/.test(e1.err) && e1.step === 'phone', e1);
    // 合法 → 验证码步（演示模式）
    // 手机号边输边分组（光标在末尾）：0412345678 → 0412 345 678；粘贴 +61 国际写法不改
    await pg.fill('#ph', ''); await pg.type('#ph', '0412345678'); const pf = await pg.inputValue('#ph');
    T('手机号：边输边分组 0412 345 678', pf === '0412 345 678', pf);
    await pg.fill('#ph', '+61412345678'); await pg.dispatchEvent('#ph', 'input'); const pi = await pg.inputValue('#ph');
    T('手机号：+61 国际写法不改写', pi === '+61412345678', pi);
    await pg.fill('#ph', '0412 345 678'); await pg.click('.nf-cta');
    const fm = await pg.evaluate(() => new Promise(res => { const t0 = performance.now(), f = () => { if (NbqFlow.step() === 'otp' && document.activeElement && document.activeElement.id === 'otp') res(performance.now() - t0); else if (performance.now() - t0 > 2000) res(-1); else requestAnimationFrame(f) }; f() }));
    T('聚焦：进验证码步后 ≤160ms 就聚焦（键盘跟页面一起上来，不留空白）', fm >= 0 && fm <= 160, fm);
    await pg.settle(300);
    const L2 = await pg.evaluate(() => { const h = document.querySelector('.nf-head'), ft = document.querySelector('.nf-foot'), b = document.querySelector('.nf-body').getBoundingClientRect(); return { icon: !!h && !!h.querySelector('.nf-ic svg') && !document.querySelector('#nbqflow img, #nbqflow use, .nf-ball'), foot: !!ft && ft.textContent.trim().length > 0, pinned: !!ft && Math.abs(innerHeight - ft.getBoundingClientRect().bottom) <= 40, below: !!ft && ft.getBoundingClientRect().top >= b.bottom } });
    T('版面：验证码步同样有图标方块；底部说明贴页面底部、不压住内容', L2.icon && L2.foot && L2.pinned && L2.below, L2);
    const o = await pg.evaluate(() => ({ step: NbqFlow.step(), otp: !!document.querySelector('#otp'), st: !!document.querySelector('#otpSt'), resend: !!document.querySelector('#resend'), dots: document.querySelectorAll('.nf-dots i').length, focus: document.activeElement && document.activeElement.id, back: !!document.querySelector('[data-nf=back]') }));
    T('下一步：验证码页，有状态行 / 重发 / 返回；两步流程不显示进度点；聚焦验证码', o.step === 'otp' && o.otp && o.st && o.resend && o.back && o.dots === 0 && o.focus === 'otp', o);
    // 验证码 6 格：只有一个真实输入框；输入的数字显示在格子里、当前格高亮；程序清空（验错重输）后格子同步清空
    await pg.keyboard.type('123'); await pg.settle(100);
    const oc = await pg.evaluate(() => ({ inputs: document.querySelectorAll('.nf-otp input').length, cells: [...document.querySelectorAll('.nf-cells i')].map(i => i.textContent).join(''), cur: [...document.querySelectorAll('.nf-cells i')].findIndex(i => i.className === 'cur'), n: document.querySelectorAll('.nf-cells i').length, ph: getComputedStyle(document.querySelector('#otp')).color }));
    T('验证码：6 格 + 单个真实输入框；输入 123 显示在前三格，第 4 格高亮', oc.n === 6 && oc.inputs === 1 && oc.cells === '123' && oc.cur === 3, oc);
    T('验证码：真实输入框文字透明（只显示格子里的数字）', /rgba\(0, 0, 0, 0\)|transparent/.test(oc.ph), oc.ph);
    await pg.evaluate(() => { document.querySelector('#otp').value = '' }); await pg.settle(50);
    const oc2 = await pg.evaluate(() => [...document.querySelectorAll('.nf-cells i')].map(i => i.textContent).join(''));
    T('验证码：程序清空（验错重输）后格子同步清空', oc2 === '', oc2);
    // 返回 → 手机号保留
    await pg.click('[data-nf=back]'); await pg.settle(500);
    const bk = await pg.evaluate(() => ({ step: NbqFlow.step(), v: document.querySelector('#ph').value }));
    T('返回：回到手机号步，号码还在', bk.step === 'phone' && /0412/.test(bk.v), bk);
    // 模拟键盘（可视区只剩 330 高）：输入框与主按钮仍在可视区内
    await pg.setViewportSize({ width: 390, height: 330 }); await pg.settle(300);
    const kb = await pg.evaluate(() => { const i = document.querySelector('#ph').getBoundingClientRect(), c = document.querySelector('.nf-cta').getBoundingClientRect(); return { it: i.top, ib: i.bottom, cb: c.bottom, vh: innerHeight } });
    T('模拟键盘高度（视口 330）：输入框和主按钮仍在可视区内', kb.it >= 0 && kb.ib <= kb.vh && kb.cb <= kb.vh, kb);
    await pg.setViewportSize({ width: 390, height: 844 }); await pg.settle(200);
    // 防重复 + 处理中：busy 锁输入、清错
    const bz = await pg.evaluate(() => { NbqFlow.busy(true, '正在发送…'); const c = document.querySelector('.nf-cta'), a = { dis: c.disabled, txt: c.textContent, ro: document.querySelector('#ph').readOnly, act: document.activeElement.tagName }; NbqFlow.busy(false); const d = { dis: c.disabled, txt: c.textContent, ro: document.querySelector('#ph').readOnly }; return { a, d } });
    T('处理中：按钮禁用+文案、输入锁住、键盘收起；结束后恢复', bz.a.dis && bz.a.txt === '正在发送…' && bz.a.ro && bz.a.act !== 'INPUT' && !bz.d.dis && bz.d.txt === '获取验证码' && !bz.d.ro, bz);
    // 验证码：错误清空重输；输满演示登录 → 流程关闭、键盘消失、进新用户资料
    await pg.click('.nf-cta'); await pg.settle(600);
    const er = await pg.evaluate(() => { NbqFlow.err('验证码不对'); const o = document.querySelector('#otp'); return { v: o.value, err: document.querySelector('#nfErr').textContent } });
    T('错误：页内红字 + 清空', er.v === '' && er.err === '验证码不对', er);
    await pg.fill('#otp', '123456'); await pg.settle(700);
    const dn = await pg.evaluate(() => ({ flow: !!document.querySelector('#nbqflow'), open: NbqFlow.isOpen(), act: document.activeElement.tagName, sheet: !!document.querySelector('#sheet .sh-t') }));
    T('登录完成：整页关闭、没有输入框占着键盘、进新用户资料弹层', !dn.flow && !dn.open && dn.act !== 'INPUT' && dn.sheet, dn);
    const ev = await pg.evaluate(() => ({ seq: __nf.join(','), flow: __nfFlow }));
    T('事件：open → step → 返回 step → step → close，flow 名 login（埋点只听事件）', ev.seq === 'open:phone,step:otp,step:phone,step:otp,close:otp' && ev.flow === 'login', ev);
    // 登录漏斗埋点（#297）：整页上点 ✕ 关闭也要记 login_abandon（✕ 原来直接调 NbqFlow.close，绕过 closeSheet 上的埋点包装 → 漏斗少「放弃」这一步，开关打开后数据会失真）
    await pg.evaluate(() => { AN_LOG.length = 0; openAuth(null, '登录后即可发起球局') }); await pg.settle(400);
    await pg.click('[data-nf=close]'); await pg.settle(200);
    const ab1 = await pg.evaluate(() => AN_LOG.filter(e => e.ev === 'login_abandon').map(e => e.props));
    T('埋点：手机号页点 ✕ = login_abandon{step:phone}', ab1.length === 1 && ab1[0].step === 'phone', ab1);
    await pg.evaluate(() => { AN_LOG.length = 0; openAuth(null, '登录后即可发起球局') }); await pg.settle(400);
    await pg.fill('#ph', '0412 345 678'); await pg.click('.nf-cta'); await pg.settle(500); await pg.click('[data-nf=close]'); await pg.settle(200);
    const ab2 = await pg.evaluate(() => AN_LOG.filter(e => e.ev === 'login_abandon').map(e => e.props));
    T('埋点：验证码页点 ✕ = login_abandon{step:otp}', ab2.length === 1 && ab2[0].step === 'otp', ab2);
    // 进度点规则：只有 ≥3 步的流程才显示（两步登录不需要）
    await pg.evaluate(() => { NbqFlow.close(true); NbqFlow.open({ name: 't3', steps: ['a', 'b', 'c'].map(id => ({ id, title: id, render: () => '' })) }) }); await pg.settle(200);
    const d3 = await pg.evaluate(() => ({ n: document.querySelectorAll('.nf-dots i').length, on: document.querySelectorAll('.nf-dots i.on').length, noHead: !document.querySelector('.nf-head') }));
    T('进度点：3 步流程显示 3 个点、当前 1 个', d3.n === 3 && d3.on === 1, d3);
    await pg.evaluate(() => NbqFlow.close(true));
    T(`${tag}：无脚本错误`, !errs.length, errs); await ctx.close();
  }
  await b.close(); console.log(`nbqflow: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
