// nbq-allow: demo-mode #1339（演示模式旧测试：迁到真实模式后删这行）
// 各搜索框接上输入法统一层（0156）后的「接线」契约（ADR 0023，PR-2）：球场（ivQ / ngQ）、俱乐部 clQ、区域（ngAU / ivAU）、位置选择 sbQ。
// 真输入法（CDP Input.imeSetComposition + insertText）：拼音没确认 → 不搜；确认后搜一次且是汉字；平时逐字照搜（同步，与旧写法一致）；
// 程序清空输入框后再粘贴同样的词 → 仍然会搜（这几处用 dedupe:false，不被「值没变」吞掉）。
// 渲染函数 / 状态用桩替换，只测「接线」；真实界面流程由 club_search / verify / side_real 等原有测试覆盖。键盘 / 真机另见 owner_todos: ime-device-check。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const SITES = [  // [名称, 输入框 id, 搭台脚本（造输入框 + 状态 + 桩；桩每次被调用 N++）, 读状态的表达式, 只在手机端]
  ['球场 ivQ', 'ivQ', `IVF=Object.assign(window.IVF||{},{q:''});window.IVF=IVF;venueResults=()=>{N++;return ''};document.body.insertAdjacentHTML('beforeend','<input id="ivQ"><div id="ivRes"></div>')`, 'IVF.q'],
  ['球场 ngQ', 'ngQ', `NG=Object.assign(window.NG||{},{q:''});window.NG=NG;ngVenueList=()=>{N++;return ''};document.body.insertAdjacentHTML('beforeend','<input id="ngQ"><div id="ngRes"></div>')`, 'NG.q'],
  ['俱乐部 clQ', 'clQ', `CLQ='';clubRows=()=>{N++;return ''};document.body.insertAdjacentHTML('beforeend','<input id="clQ"><div id="clList"></div>')`, 'CLQ'],
  ['区域 ngAU', 'ngAU', `NG=Object.assign(window.NG||{},{q:'',adding:{suburb:'',pc:1}});window.NG=NG;auSugg=()=>{N++;return ''};document.body.insertAdjacentHTML('beforeend','<input id="ngAU"><div id="ngAUs"></div>')`, 'NG.adding.suburb'],
  ['区域 ivAU', 'ivAU', `IVF=Object.assign(window.IVF||{},{q:'',adding:{suburb:'',pc:1}});window.IVF=IVF;auSugg=()=>{N++;return ''};document.body.insertAdjacentHTML('beforeend','<input id="ivAU"><div id="ivAUs"></div>')`, 'IVF.adding.suburb'],
];
(async () => {
  for (const [name, file] of [['PWA', '南伴球_PWA.html'], ['Web', '南伴球_Web.html']]) {
    const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
    const ctx = await b.newContext({ viewport: name === 'PWA' ? { width: 390, height: 844 } : { width: 1280, height: 800 }, hasTouch: name === 'PWA', isMobile: name === 'PWA' });
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, file)) }));
    await pg.route('https://nanbanqiu.test/vendor/**', r => r.fulfill({ status: 200, contentType: r.request().url().endsWith('.css') ? 'text/css' : 'application/javascript', body: '' }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto('https://nanbanqiu.test/'); await pg.waitForTimeout(900);
    const cdp = await ctx.newCDPSession(pg);
    const ev = e => pg.evaluate(e);
    const compose = async (id, steps, commit) => { await pg.focus('#' + id); for (const s of steps) await cdp.send('Input.imeSetComposition', { text: s, selectionStart: s.length, selectionEnd: s.length }); if (commit !== undefined) await cdp.send('Input.insertText', { text: commit }) };
    const plain = (id, v) => pg.evaluate(([id, v]) => { const i = document.getElementById(id); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })) }, [id, v]);
    for (const [label, id, setup, read] of SITES) {
      const tag = s => `${name} ${label} ${s}`;
      await ev(`window.N=0;${setup}`);
      await compose(id, ['ni', 'nihao']);
      T(tag('拼音没确认 → 不搜、状态不变'), (await ev('N')) === 0 && (await ev(read)) === '', { n: await ev('N'), q: await ev(read) });
      await pg.evaluate(() => 0); await cdp.send('Input.insertText', { text: '你好' });
      T(tag('确认后搜一次，值是汉字'), (await ev('N')) === 1 && (await ev(read)) === '你好', { n: await ev('N'), q: await ev(read) });
      await plain(id, 'abc');
      T(tag('平时逐字照搜（同步，与旧写法一致）'), (await ev('N')) === 2 && (await ev(read)) === 'abc', { n: await ev('N'), q: await ev(read) });
      await ev(`(()=>{const i=document.getElementById('${id}');i.value='';${read}='';})()`); await plain(id, 'abc');
      T(tag('程序清空后再粘贴同样的词 → 仍然会搜（不被「值没变」吞掉）'), (await ev('N')) === 3 && (await ev(read)) === 'abc', { n: await ev('N'), q: await ev(read) });
      await ev(`document.getElementById('${id}').remove()`);
    }
    if (name === 'PWA') {   // 位置选择 sbQ：真的打开弹层（搜索框每次打开都是新元素，用 bind）
      await ev(`ME=USERS.jason;openSuburbPicker();window.M=0;new MutationObserver(m=>{M+=m.length}).observe(document.getElementById('sbBody'),{childList:true})`);
      await pg.waitForTimeout(400); await compose('sbQ', ['bo', 'box']);
      T('PWA 位置 sbQ 拼音没确认 → 不重画、SBS.q 不变', (await ev('M')) === 0 && (await ev('SBS.q')) === '', { m: await ev('M'), q: await ev('SBS.q') });
      await cdp.send('Input.insertText', { text: '箱山' });
      T('PWA 位置 sbQ 确认后搜一次', (await ev('M')) > 0 && (await ev('SBS.q')) === '箱山', { m: await ev('M'), q: await ev('SBS.q') });
      const m1 = await ev('M'); await plain('sbQ', 'Box Hill');
      T('PWA 位置 sbQ 平时照搜', (await ev('SBS.q')) === 'Box Hill' && (await ev('M')) > m1, { q: await ev('SBS.q') });
      await ev('closeSheet()');
    }
    T(name + ' 没有页面错误', errs.length === 0, errs);
    await b.close();
  }
  console.log(`\nime_sites: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('ERR', e.stack || e.message); process.exit(1) });
