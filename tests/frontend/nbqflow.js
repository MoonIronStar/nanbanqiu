// NbqFlow 登录整页流程（#689 第 1 个 PR，开关 NBQ_FLOW_LOGIN_ON）：步骤切换 / 返回 / 防重复 / 错误清空 / 键盘高度下输入框仍在可视区；关开关 = 旧弹层。
// iOS 真键盘本地复现不了：这里只做「模拟键盘高度（缩小视口）」的量化断言，真机项由所有者 ?dbg 数值确认。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const on of [true, false]) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, userAgent: IOS, hasTouch: true, isMobile: true });
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    if (on) await pg.addInitScript(() => { try { localStorage.setItem('nbq_ff_flow', '1') } catch (_) {} });
    await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, '南伴球_PWA.html')) }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto('https://nanbanqiu.test/'); await pg.settle(500);
    const tag = on ? '开关开' : '开关关';
    T(`${tag}：开关值`, (await pg.evaluate(() => NBQ_FLOW_LOGIN_ON)) === on);
    await pg.evaluate(() => openAuth(null, '登录后即可发起球局')); await pg.settle(500);
    const st = await pg.evaluate(() => ({ flow: !!document.querySelector('#nbqflow'), sheet: !!document.querySelector('#sheet #ph'), ph: !!document.querySelector('#ph') }));
    if (!on) { T('关：仍是旧登录弹层，没有整页', !st.flow && st.sheet && st.ph, st); T(`${tag}：无脚本错误`, !errs.length, errs); await ctx.close(); continue }
    const r = await pg.evaluate(() => { const f = document.querySelector('#nbqflow').getBoundingClientRect(), i = document.querySelector('#ph').getBoundingClientRect(), c = document.querySelector('.nf-cta').getBoundingClientRect();
      return { w: f.width, h: f.height, top: i.top, ctaGap: c.top - i.bottom, focus: document.activeElement && document.activeElement.id, title: document.querySelector('.nf-t').textContent, sub: document.querySelector('.nf-s').textContent, sheet: !!document.querySelector('#sheet #ph') } });   // 启动时的「允许定位」弹层可能还开着（在整页下面），只看登录输入框不在弹层里
    T('开：整页铺满、手机号不在旧弹层里', r.w === 390 && r.h === 844 && !r.sheet, r);
    T('开：标题 + 原因副标题；手机号输入框上对齐（顶部 < 220px），主按钮紧跟输入框下方', r.title === '用手机号继续' && /登录后即可发起球局/.test(r.sub) && r.top < 220 && r.ctaGap > 0 && r.ctaGap < 40, r);
    T('开：自动聚焦手机号', r.focus === 'ph', r);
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
    await pg.fill('#ph', '0412 345 678'); await pg.click('.nf-cta'); await pg.settle(600);
    const o = await pg.evaluate(() => ({ step: NbqFlow.step(), otp: !!document.querySelector('#otp'), st: !!document.querySelector('#otpSt'), resend: !!document.querySelector('#resend'), dots: document.querySelectorAll('.nf-dots i').length, focus: document.activeElement && document.activeElement.id, back: !!document.querySelector('[data-nf=back]') }));
    T('下一步：验证码页，有状态行 / 重发 / 返回；进度点 2 个；聚焦验证码', o.step === 'otp' && o.otp && o.st && o.resend && o.back && o.dots === 2 && o.focus === 'otp', o);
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
    T(`${tag}：无脚本错误`, !errs.length, errs); await ctx.close();
  }
  await b.close(); console.log(`nbqflow: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
