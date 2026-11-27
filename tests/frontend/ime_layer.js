// 输入法统一层（ADR 0023，src/shared/script/0156）：nbqIme / nbqText / nbqPaint。
// 用 CDP 的 Input.imeSetComposition + Input.insertText 驱动 Chromium 的「真输入法」（会产生真的 compositionstart / update / input(isComposing) / compositionend），
// 另外手写两种别的浏览器的事件顺序（Safari：compositionend 在最后一次 input 之前；Android 部分输入法：根本没有 composition 事件）——三种顺序结果必须一样。
// 模拟的部分只证明「事件来了怎么处理」，不证明真机；iOS / 搜狗 / 微信内置浏览器仍要真机（owner_todos: ime-device-check）。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
const SRC = fs.readFileSync(path.join(DIR, 'src/shared/script/0156-输入法统一层.js'), 'utf8');
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const pg = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.setContent('<body><input id="q"><input id="r"><div id="box"></div><div id="dyn"></div></body>');
  await pg.addScriptTag({ content: SRC });
  const cdp = await pg.context().newCDPSession(pg);
  const ev = e => pg.evaluate(e);
  const calls = () => ev('window.C.map(c=>c.v+"/"+c.why)');
  const reset = async () => { await ev('window.C=[]; document.getElementById("q").value=""; document.getElementById("r").value=""') };
  // 真输入法：拼音 steps 一步步「组字」，最后提交 commit
  const compose = async (sel, steps, commit) => { await pg.focus(sel); for (const s of steps) await cdp.send('Input.imeSetComposition', { text: s, selectionStart: s.length, selectionEnd: s.length }); if (commit !== undefined) await cdp.send('Input.insertText', { text: commit }) };

  T('接口都在', await ev('typeof nbqIme.busy==="function"&&typeof nbqText.bind==="function"&&typeof nbqText.onDoc==="function"&&typeof nbqPaint==="function"&&typeof nbqPaint.reset==="function"'));
  T('busy(null / 文本节点 / 没出现过的元素) 不报错、为 false', await ev('nbqIme.busy(null)===false&&nbqIme.busy(document.createTextNode("x"))===false&&nbqIme.busy(document.getElementById("q"))===false'));

  // ---- 1. Chromium 真输入法 ----
  await ev('window.C=[];window.EV=[];const q=document.getElementById("q");for(const t of ["compositionstart","input","compositionend"])q.addEventListener(t,e=>EV.push(t+":"+(e.isComposing===undefined?"-":e.isComposing)+":"+q.value));window.H=nbqText.bind(q,(v,o)=>C.push({v,why:o.why}))');
  await compose('#q', ['y', 'yi', 'yizuo']);
  T('真输入法：拼音还没确认（y / yi / yizuo）→ 一次都不发', (await calls()).length === 0, await calls());
  T('真输入法：拼写中 busy = true', await ev('nbqIme.busy(document.getElementById("q"))'));
  await cdp.send('Input.insertText', { text: '易佐' });
  T('真输入法：提交后只发一次，值是汉字，来源 end', JSON.stringify(await calls()) === '["易佐/end"]', await calls());
  T('真输入法：提交后 busy = false', await ev('nbqIme.busy(document.getElementById("q"))') === false);
  // 本机实测的前提也守住：Chromium 的最后一次 input 带 isComposing=true，且先于 compositionend。浏览器行为变了这里会红，提醒回头看 0156 的假设
  const evs = await ev('EV'); const lastInput = evs.map((x, i) => [x, i]).filter(([x]) => x.startsWith('input:')).pop(), endAt = evs.findIndex(x => x.startsWith('compositionend'));
  T('前提：Chromium 最后一次 input 是 isComposing=true，且在 compositionend 之前（只看 isComposing 会丢它）', !!lastInput && lastInput[0].startsWith('input:true:易佐') && lastInput[1] < endAt, evs);

  // ---- 2. 去重 / 清空 / reset / 空白 ----
  await ev('window.C=[]'); await pg.focus('#q');
  await ev('(()=>{const q=document.getElementById("q");q.value="易佐";q.dispatchEvent(new InputEvent("input"))})()');
  T('同一个值再来一次 input → 不重复发', (await calls()).length === 0, await calls());
  await ev('(()=>{const q=document.getElementById("q");q.value="  易佐  ";q.dispatchEvent(new InputEvent("input"))})()');
  T('只多了首尾空白 → 清洗后没变 → 不发', (await calls()).length === 0, await calls());
  await ev('(()=>{const q=document.getElementById("q");q.value="";q.dispatchEvent(new InputEvent("input"))})()');
  T('清空 → 发一次空串', JSON.stringify(await calls()) === '["/input"]', await calls());
  await ev('window.C=[];(()=>{const q=document.getElementById("q");q.value="head";H.reset("head");q.dispatchEvent(new InputEvent("input"))})()');
  T('程序自己改值并 reset → 不当成用户输入', (await calls()).length === 0, await calls());

  // ---- 3. Safari 的顺序：compositionend 先、最后一次 input（isComposing=false）后 ----
  await ev('window.C=[];(()=>{const q=document.getElementById("q");q.value="";H.reset("")})()');
  await ev('(()=>{const q=document.getElementById("q");q.dispatchEvent(new CompositionEvent("compositionstart"));q.value="ra";q.dispatchEvent(new InputEvent("input",{isComposing:true}));q.value="radical";q.dispatchEvent(new InputEvent("input",{isComposing:true}))})()');
  T('Safari 序：拼写中不发', (await calls()).length === 0, await calls());
  await ev('(()=>{const q=document.getElementById("q");q.dispatchEvent(new CompositionEvent("compositionend"));q.dispatchEvent(new InputEvent("input",{isComposing:false}))})()');
  T('Safari 序：compositionend 后只发一次（后面那个 input 因为值没变被去重）', JSON.stringify(await calls()) === '["radical/end"]', await calls());

  // ---- 4. Android 部分输入法：没有 composition 事件，逐字 input（isComposing=false）----
  await ev('window.C=[];(()=>{const q=document.getElementById("q");q.value="";H.reset("")})()');
  await ev('(()=>{const q=document.getElementById("q");for(const v of ["r","ra","rad"]){q.value=v;q.dispatchEvent(new InputEvent("input"))}})()');
  T('无 composition 事件：逐字照发（同步，和旧写法时序一致）', JSON.stringify(await calls()) === '["r/input","ra/input","rad/input"]', await calls());
  await ev('window.C=[];window.H2=nbqText.bind(document.getElementById("r"),(v,o)=>C.push({v,why:o.why}),{wait:80});(()=>{const q=document.getElementById("r");for(const v of ["r","ra","rad"]){q.value=v;q.dispatchEvent(new InputEvent("input"))}})()');
  T('wait=80：连输三个字，防抖前一个都没发', (await calls()).length === 0, await calls());
  await pg.waitForTimeout(160);
  T('wait=80：停下来之后只发最后一次', JSON.stringify(await calls()) === '["rad/input"]', await calls());

  // ---- 5. 失焦补发 / flush / off ----
  await ev('window.C=[];H2.off();(()=>{const q=document.getElementById("q");q.value="";H.reset("")})()');
  await ev('(()=>{const q=document.getElementById("q");q.focus();q.dispatchEvent(new CompositionEvent("compositionstart"));q.value="wil";q.dispatchEvent(new InputEvent("input",{isComposing:true}))})()');
  await ev('document.getElementById("q").blur()');
  T('拼写中失焦（compositionend 没来）→ 失焦时补发一次', JSON.stringify(await calls()) === '["wil/blur"]', await calls());
  await ev('window.C=[];(()=>{const q=document.getElementById("q");q.value="wilson";})()'); await ev('H.flush()');
  T('flush() 补发当前值', JSON.stringify(await calls()) === '["wilson/flush"]', await calls());
  await ev('window.C=[];H.off();(()=>{const q=document.getElementById("q");q.value="x";q.dispatchEvent(new InputEvent("input"))})()');
  T('off() 之后不再发', (await calls()).length === 0, await calls());

  // ---- 6. 文档级委托（输入框每次重画都会换新元素）----
  await ev('window.C=[];window.OFF=nbqText.onDoc(".dd",(v,o)=>C.push({v,why:o.why,id:o.el.id}));document.getElementById("dyn").innerHTML=\'<input class="dd" id="d1" value="ab">\'');
  await compose('#d1', ['ni', 'nihao']);
  T('委托：拼音没确认 → 不发', (await calls()).length === 0, await calls());
  await cdp.send('Input.insertText', { text: '你好' });
  T('委托：提交后发一次（带元素 id；插在光标处，所以是「你好ab」）', JSON.stringify(await ev('C.map(c=>c.id+":"+c.v)')) === '["d1:你好ab"]', await ev('C.map(c=>c.id+":"+c.v)'));
  await ev('window.C=[];document.getElementById("dyn").innerHTML=\'<input class="dd" id="d2" value="">\'');
  await ev('(()=>{const e=document.getElementById("d2");e.value="head";e.dispatchEvent(new InputEvent("input",{bubbles:true}))})()');
  T('委托：元素被换成新的之后仍然有效', JSON.stringify(await ev('C.map(c=>c.id+":"+c.v)')) === '["d2:head"]', await ev('C.map(c=>c.id+":"+c.v)'));
  await ev('window.C=[];(()=>{const o=document.createElement("input");o.id="other";document.body.appendChild(o);o.value="zzz";o.dispatchEvent(new InputEvent("input",{bubbles:true}))})()');
  T('委托：不匹配选择器的输入框不受影响', (await calls()).length === 0, await calls());
  await ev('OFF()'); await ev('window.C=[];(()=>{const e=document.getElementById("d2");e.value="head2";e.dispatchEvent(new InputEvent("input",{bubbles:true}))})()');
  T('委托：撤销后不再发', (await calls()).length === 0, await calls());

  // ---- 7. 两个输入框互不串 ----
  await ev('window.C=[];window.Ha=nbqText.bind(document.getElementById("q"),v=>C.push({v:"q:"+v,why:""}));window.Hb=nbqText.bind(document.getElementById("r"),v=>C.push({v:"r:"+v,why:""}));document.getElementById("q").value="";document.getElementById("r").value="";Ha.reset("");Hb.reset("")');
  await compose('#q', ['a', 'ab']);
  await ev('(()=>{const r=document.getElementById("r");r.value="plain";r.dispatchEvent(new InputEvent("input"))})()');
  T('一个框在拼写、另一个框照常发（状态按元素分开）', JSON.stringify(await ev('C.map(c=>c.v)')) === '["r:plain"]', await ev('C.map(c=>c.v)'));

  // ---- 8. nbqPaint ----
  await ev('window.BX=document.getElementById("box");window.P1=nbqPaint(BX,"<div id=\\"row\\" style=\\"width:100px;overflow:auto\\"><div style=\\"width:400px\\">a</div></div><i id=\\"mark\\"></i>");BX.querySelector("#mark").__m=1');
  T('paint：第一次写入返回 true', await ev('P1===true&&!!BX.querySelector("#row")'));
  T('paint：html 相同 → 返回 false，节点没被换', await ev('nbqPaint(BX,BX.__nbqH)===false&&BX.querySelector("#mark").__m===1'));
  await ev('BX.querySelector("#row").scrollLeft=120');
  const keep = await ev('(()=>{const r=nbqPaint(BX,"<div id=\\"row\\" style=\\"width:100px;overflow:auto\\"><div style=\\"width:400px\\">b</div></div>",{keep:["#row"]});return [r,BX.querySelector("#row").scrollLeft,BX.querySelector("#mark")]})()');
  T('paint：html 不同 → 重画；keep 恢复横滑位置', keep[0] === true && keep[1] === 120 && keep[2] === null, keep);
  await ev('nbqPaint.reset(BX)');
  T('paint.reset 之后同样的 html 也会重画', await ev('nbqPaint(BX,BX.innerHTML)===true'));
  T('paint(null) 不报错', await ev('nbqPaint(null,"x")===false'));

  // ---- 9. 失焦不能凭空重发（dedupe:false 的搜索框：点结果的瞬间失焦，若重画结果列表，按钮被换掉，点击就丢了）----
  await ev('window.C=[];window.D1=nbqText.bind(document.getElementById("q"),v=>C.push({v,why:"b"}),{dedupe:false});window.D2=nbqText.onDoc("#dyn input",v=>C.push({v:"d:"+v,why:"d"}),{dedupe:false});document.getElementById("dyn").innerHTML="<input id=\\"dq\\">";document.getElementById("q").value="abc"');
  await pg.focus('#q'); await pg.focus('#r');
  T('失焦（没有待补发的内容）→ bind 不重发', !(await calls()).some(x => x.endsWith('/b')), await calls());
  await pg.focus('#dq'); await pg.focus('#r');
  T('失焦（没有待补发的内容）→ onDoc 不重发', !(await calls()).some(x => x.startsWith('d:')), await calls());
  await ev('D1.off();D2()');

  // ---- 10. 拼写中失焦、compositionend 没来（iOS 元素被换掉）：onDoc 靠 focusout 捕获阶段记下的 lost 才补发得出这一次（11-27 复核发现此路径没有断言）----
  await ev('window.C=[];document.getElementById("dyn").innerHTML="<input id=\\"lq\\">";window.D3=nbqText.onDoc("#dyn input",v=>C.push({v,why:"l"}),{dedupe:false})');
  // 用手写事件而不是 CDP：真 Chromium 失焦时会自己补一个 compositionend，盖住这条路径；iOS 元素被换掉时不会补
  await ev('(()=>{const e=document.getElementById("lq");e.focus();e.dispatchEvent(new CompositionEvent("compositionstart",{bubbles:true}));e.value="nihao";e.dispatchEvent(new InputEvent("input",{bubbles:true,isComposing:true}))})()');
  T('拼写中（onDoc）→ 还没发', (await calls()).length === 0, await calls());
  await pg.focus('#r');
  T('拼写中失焦、没有 compositionend → onDoc 失焦补发一次', JSON.stringify(await calls()) === '["nihao/l"]', await calls());
  await ev('D3()');

  T('全程没有页面错误', errs.length === 0, errs);
  await b.close();
  console.log(`\nime_layer: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('ERR', e.message); process.exit(1) });
