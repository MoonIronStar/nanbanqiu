// 键盘弹出时，每个弹层里的每个输入框都必须「看得见、点得到」（11-05 约 TA 表单连着出了三次这类问题）。
// 模拟：手机窄矮视口 + 外壳加 .kb（和 0285 视口守卫弹键盘时一样）→ 逐个聚焦输入框 → 像 iOS 那样滚到可见 → 断言：
//   ① 没有被折起 / 隐藏（display:none）② 焦点还在（没被重画弄丢）③ 在可见区内 ④ 它所在的位置最上层就是它自己（没被浮层盖住）。
// 新增弹层表单：把打开它的办法加到 FLOWS，就会自动被检查。
const { chromium } = require('playwright'); const { pinOldProfile } = require('../lib/np_profile.js');   // 本文件按旧弹层的输入框（npName / npLast 草稿）测键盘可见性；新整页见 np_profile_v3
 const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
const SELS0 = (() => { const S = JSON.parse(fs.readFileSync(path.join(DIR, 'tests/spec/inputs.json'), 'utf8')); return [...Object.entries(S), ...Object.entries(S['无id输入'] || {})].filter(([, v]) => v && typeof v.open === 'string' && !/^免[:：]/.test(v.open)).map(([k, v]) => v.sel || (/^data-/.test(k) ? `[${k}]` : '#' + k)) })();   // 临时：#1350 删 FLOWS 前核对覆盖
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const FLOWS = [
  ['约 TA 表单', `newInvite('han')`],
  ['约 TA · 其他场地（搜索 / 自己填）', `newInvite('han'); document.querySelector('[data-iv="more"]').click()`],
  ['发布球局', `openCreate()`],
  ['发布球局 · 其他场地', `openCreate(); setTimeout(()=>{const b=document.querySelector('[data-ng="more"]'); b&&b.click()},50)`],
  ['申请加入', `openApply(GAMES.find(g=>g.host_id!==ME.id&&g.status!=='cancelled').id)`],
  ['举报', `repOpen('user','han','card')`],
  ['登录', `openAuth(null)`],
  ['新用户资料', `openNewProfile()`],
  ['位置 / 区域搜索', `openSuburbPicker()`],
  ['邮件提醒设置', `emSettings()`],
  ['我的球拍 · 搜索', `Object.assign(RK,{i:0,mode:'add',brand:null,ser:null,q:'',other:'',view:'brand',touched:false,keepNick:null,curKey:null});rkRender()`],
  ['我的球拍 · 其他（拍子名称）', `Object.assign(RK,{i:0,mode:'add',brand:'*',ser:null,q:'',other:'',view:'text',touched:false,keepNick:null,curKey:null});rkRender()`],
  ['婉拒申请（说一句）', `SOFT_OPEN(softNoHTML(GAMES.find(g=>g.host_id===ME.id)?GAMES.find(g=>g.host_id===ME.id).id:GAMES[0].id,'han'))`],
];
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 600 }, hasTouch: true, isMobile: true });
  await pinOldProfile(ctx);
  const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, '南伴球_PWA.html')) }));
  await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
  await pg.goto('https://nanbanqiu.test/'); await pg.waitForTimeout(700);
  await pg.evaluate(() => { setWho('jason', true) }); await pg.waitForTimeout(500);
  let total = 0;
  for (const [name, js] of FLOWS) {
    await pg.setViewportSize({ width: 390, height: 600 }); await pg.evaluate(() => { const d = document.querySelector('.device'); d && d.classList.remove('kb'); try { closeSheet() } catch (_) { } });
    await pg.waitForTimeout(250);
    const ok = await pg.evaluate(j => { try { (0, eval)(j); return true } catch (e) { return String(e) } }, js); await pg.waitForTimeout(500);
    if (ok !== true) { T(`${name}：能打开`, false, ok); continue }
    await pg.setViewportSize({ width: 390, height: 330 }); await pg.waitForTimeout(150);
    const n = await pg.evaluate(() => [...document.querySelectorAll('#sheet input, #sheet textarea')].filter(e => !/^(hidden|checkbox|radio|range|file)$/.test(e.type)).length);
    T(`${name}：弹层里有输入框（找不到就是打开方式失效）`, n > 0, n);
    for (let i = 0; i < n; i++) {
      const r = await pg.evaluate(async ([idx, SELS]) => {
        const el = [...document.querySelectorAll('#sheet input, #sheet textarea')].filter(e => !/^(hidden|checkbox|radio|range|file)$/.test(e.type))[idx]; if (!el) return { gone: true, idx, c: document.querySelectorAll('#sheet input').length };
        const label = el.id || el.placeholder || el.name || ('#' + i);
        el.focus(); document.querySelector('.device').classList.add('kb');   // 先点输入框、键盘随后才弹出（0285 视口守卫晚 60~350ms 才加 .kb）
        await new Promise(r => setTimeout(r, 250)); const el2 = document.getElementById(el.id) || el;
        el2.scrollIntoView({ block: 'center' }); await new Promise(r => setTimeout(r, 80));
        const rc = el2.getBoundingClientRect(), vh = innerHeight, cs = getComputedStyle(el2), top = document.elementFromPoint(rc.left + rc.width / 2, rc.top + rc.height / 2);
        const focused = document.activeElement === el2;
        document.querySelector('.device').classList.remove('kb'); try { document.activeElement.blur() } catch (_) { }
        return { label, cov: SELS.some(q => { try { return el2.matches(q) } catch (_) { return false } }), shown: cs.display !== 'none' && rc.height > 0, focused, inView: rc.top >= 0 && rc.bottom <= vh + 1, onTop: !!top && (top === el2 || el2.contains(top) || top.contains(el2) && top.tagName === 'LABEL') } }, [i, SELS0]);
      T(`临时覆盖核对 ${name} · ${r.label}：登记了 open（生成用例会测它）`, !r.gone && r.cov, r.label);
      total++; T(`${name} · ${r.label}：键盘弹出时看得见、点得到`, !r.gone && r.shown && r.focused && r.inView && r.onTop, r);
    }
  }
  // 我的球拍弹层（11-18 真机：点输入框就滚到不知哪里）：弹层和里面各有一层滚动、内容比弹层高，iOS 聚焦时两层一起滚。
  // 键盘弹出（.kb 钉住，免得 0285 视口守卫在模拟里又把它摘掉）后：弹层自己不许有滚动、保存按钮在弹层里面、正在填的输入框不靠 scrollIntoView 就在弹层可见区内。
  for (const [name, js, id] of [['拍子名称', `Object.assign(RK,{i:0,mode:'add',brand:'*',ser:null,q:'',other:'',view:'text',touched:false,keepNick:null,curKey:null});rkRender()`, 'rkName'], ['搜索', `Object.assign(RK,{i:0,mode:'add',brand:null,ser:null,q:'',other:'',view:'brand',touched:false,keepNick:null,curKey:null});rkRender()`, 'rkQ']]) {
    await pg.setViewportSize({ width: 390, height: 844 }); await pg.evaluate(() => { const d = document.querySelector('.device'); d.classList.remove('kb'); d.style.removeProperty('--vvh'); d.style.removeProperty('--sb'); try { closeSheet() } catch (_) { } }); await pg.waitForTimeout(300);
    await pg.evaluate(j => (0, eval)(j), js); await pg.waitForTimeout(500); await pg.setViewportSize({ width: 390, height: 330 });
    await pg.evaluate(i => document.getElementById(i).focus(), id); await pg.waitForTimeout(100);
    await pg.evaluate(() => { const d = document.querySelector('.device'); d.classList.add('kb'); d.style.setProperty('--vvh', '330px'); d.style.setProperty('--sb', '50px'); new MutationObserver(() => { if (!d.classList.contains('kb')) d.classList.add('kb') }).observe(d, { attributes: true, attributeFilter: ['class'] }) }); await pg.waitForTimeout(300);
    const r = await pg.evaluate(i => { const s = document.querySelector('#sheet'), sr = s.getBoundingClientRect(), e = document.getElementById(i).getBoundingClientRect();
      return { sheetScroll: s.scrollHeight - s.clientHeight, fieldIn: e.top >= sr.top && e.bottom <= sr.bottom + 1 && e.top >= 0 && e.bottom <= innerHeight + 1 } }, id);
    T(`我的球拍 · ${name}：键盘弹出时弹层自己不滚、输入框在可见区`, r.sheetScroll <= 1 && r.fieldIn, r);
    await pg.evaluate(() => { const d = document.querySelector('.device'); d.classList.remove('kb'); d.style.removeProperty('--vvh'); d.style.removeProperty('--sb'); try { document.activeElement.blur() } catch (_) { } });
  }
  // 同屏重画保草稿：新用户资料里先打「姓氏首字母」，再点 UTR 按钮（整张重画），字还在；表单故意清空 / 改值的不被盖回去
  await pg.setViewportSize({ width: 390, height: 600 }); await pg.evaluate(() => { document.querySelector('.device').classList.remove('kb'); closeSheet() }); await pg.waitForTimeout(250);
  await pg.evaluate(() => openNewProfile()); await pg.waitForTimeout(500);
  await pg.fill('#npLast', 'W'); await pg.fill('#npName', 'Tom'); await pg.evaluate(() => document.querySelector('[data-nlv]').click()); await pg.waitForTimeout(300);
  const dr = await pg.evaluate(() => ({ last: document.getElementById('npLast').value, name: document.getElementById('npName').value }));
  T('同屏重画（点 UTR 按钮）：已打的「姓氏首字母」和「昵称」还在', dr.last === 'W' && dr.name === 'Tom', dr);
  const dr2 = await pg.evaluate(() => { openSheet('<div class="x1"><b>草稿测试</b><input id="dd" data-keep value="abc"></div>'); const i = document.getElementById('dd'); i.value = 'abcdef'; openSheet('<div class="x1"><b>草稿测试</b><input id="dd" data-keep value="abc"></div>'); const keep = document.getElementById('dd').value; i.value = 'zzz'; openSheet('<div class="x1"><b>草稿测试</b><input id="dd" data-keep value=""></div>'); const cleared = document.getElementById('dd').value; openSheet('<div class="x1"><b>草稿测试</b><input id="de" value=""></div>'); document.getElementById('de').value='发出去了'; openSheet('<div class="x1"><b>草稿测试</b><input id="de" value=""></div>'); return { keep, cleared, plain: document.getElementById('de').value } });
  T('同屏重画：写了 data-keep 且没改默认值 → 保留；故意清空 → 不盖回；没写 data-keep（如聊天发送后清空）→ 一律不恢复', dr2.keep === 'abcdef' && dr2.cleared === '' && dr2.plain === '', dr2);
  T('检查到的输入框数量合理（防止检查失效）', total >= 14, total);
  T('无脚本错误', errs.length === 0, errs);
  // （标记和真实聊天一致：外面包 .cxsheet；之前少了这层，测不到 70vh 把输入栏挤出去）聊天弹层 + 键盘：可视区矮到 300 时，输入栏也必须在外壳可见区内（11-16 真机：消息区最小高度把输入栏挤出去）
  for (const h of [470, 300]) {
    const c3 = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); await pinOldProfile(c3); const p3 = await c3.newPage();
    await p3.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, '南伴球_PWA.html')) }));
    await p3.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await p3.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await p3.goto('https://nanbanqiu.test/'); await p3.waitForTimeout(700);
    await p3.evaluate(() => { let m = ''; for (let i = 0; i < 14; i++)m += `<div class="cx-m"><p>消息 ${i}</p></div>`; openSheet(`<div class="cxsheet"><div class="cx-th"><div class="cx-hd"><div><b>标题</b><small>2 人</small></div></div><div class="cx-msgs">${m}</div><div class="cx-quick"><button>我到了</button></div><div class="cx-in"><input id="cxIn" placeholder="开始聊天"><button>发送</button></div><div class="cx-foot">说明</div></div></div>`, true) }); await p3.waitForTimeout(500);
    await p3.setViewportSize({ width: 390, height: h }); await p3.focus('#cxIn'); await p3.waitForTimeout(800);
    const r = await p3.evaluate(() => { const q = e => document.querySelector(e).getBoundingClientRect(), sh = document.querySelector('.sheet'); return { dev: Math.round(q('.device').bottom), inp: Math.round(q('.cx-in').bottom), top: Math.round(q('.cx-in').top), hd: Math.round(q('.cx-hd').top), over: sh.scrollHeight - sh.clientHeight, sc: sh.scrollTop } });
    T(`聊天弹层 + 键盘（可视区 ${h}）：不需要滚动（标题和输入栏同时可见），输入栏在外壳内`, r.over <= 1 && r.sc === 0 && r.inp <= r.dev && r.hd > 0, r); await c3.close();
  }
  // ---- R004（12-11 复盘 §6 第 1、2 项）：用例从 tests/spec/inputs.json 生成，登记即覆盖（open 是打开脚本；「免：理由」只许 D / E 类，input_audit 核）----
  // {未滚动, 滚到底, 框贴底} × {560, 699, 844}：先滚好，像真人一样点（focus 带 preventScroll，不替 iOS 滚）→ 只缩可视视口，让 0285 自己加 .kb
  // → INV-1：聚焦框完整在弹层与可视区内、两角最上层都是它；再输入两行仍看得见。点之前就不在屏上的组合跳过（真人点不到）；只读框不弹键盘，不算。
  // 类别属实：A 在 .sheet.top；B 的弹层有 .kbhide 或 data-kb-scroller；C 在 .nbqflow；D 在 #sheet 里但不是 A–C；E 不在 #sheet 也不在 .nbqflow。CAT_BASELINE 是存量不属实（只许减，属实了就从这里删）。
  const SPEC = JSON.parse(fs.readFileSync(process.env.NBQ_INPUTS || path.join(DIR, 'tests/spec/inputs.json'), 'utf8'));
  const CASES = [...Object.entries(SPEC), ...Object.entries(SPEC['无id输入'] || {})].filter(([, v]) => v && typeof v.open === 'string' && !/^免[:：]/.test(v.open))
    .map(([k, v]) => ({ k, js: v.open, sel: v.sel || (/^data-/.test(k) ? `[${k}]` : '#' + k), cat: v.键盘, pick: v.pick, picked: v.picked, picks: v.picks }));
  const CAT_BASELINE = ['szPts', 'data-zci', '${id}'];   // #1320：A 登记不在 .sheet.top 的 8 条改 D，otp / ph 改 A，已删；剩手帐三条保留 B，弹层 / 书写页加 data-kb-scroller 改手帐文件要「已对照」，拆到后续 PR
  // 可见性存量缺陷（只许减）：键在这里 = 已知看不见，另有 Issue；这几条失败只记数、不算红，一条都不再失败了就要从这里删
  const VIS_BASELINE = [];   // #1319（发起球局「添加新球场」${a}AN / AS / AU / Q）已修：0180 聚焦期间盯弹层高度露出，从基线删掉
  const c4 = await b.newContext({ viewport: { width: 390, height: 699 }, hasTouch: true, isMobile: true });
  await c4.addInitScript(() => { localStorage.setItem('nbq_ff_growth', '1'); Object.defineProperty(visualViewport, 'height', { configurable: true, get: () => window.__kbh || innerHeight }) });
  const p4 = await c4.newPage(); p4.on('pageerror', e => errs.push(e.message));
  await p4.route('https://nanbanqiu.test/**', r => new URL(r.request().url()).pathname === '/' ? r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, '南伴球_PWA.html')) }) : r.fulfill({ status: 404, body: '' }));
  await p4.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await p4.route('https://basemaps.cartocdn.com/**', r => r.abort());
  await p4.goto('https://nanbanqiu.test/'); await p4.waitForTimeout(700);
  const kbd = h => p4.evaluate(h => { window.__kbh = h; visualViewport.dispatchEvent(new Event('resize')) }, h);   // 0 = 键盘收起
  const open = (c, i, from) => p4.evaluate(async ([js, sel, i, from]) => {
    try { document.activeElement.blur() } catch (_) { } try { closeSheet() } catch (_) { } try { NbqFlow.close(true) } catch (_) { } try { szWrClose() } catch (_) { } try { if (SZ.open) { SZ.open = false; go('disc') } } catch (_) { } setWho('jason', true); await new Promise(r => setTimeout(r, 150));
    try { await (0, eval)('(async()=>{' + js + '\n})()') } catch (e) { return { err: String(e) } } await new Promise(r => setTimeout(r, 450));
    const L = [...document.querySelectorAll(sel)].filter(e => e.getClientRects().length && !/^(hidden|checkbox|radio|range|file)$/.test(e.type) && !e.readOnly), el = L[i]; if (!el) return { n: L.length, sheet: (document.querySelector("#sheet") || {}).className, h: ((document.querySelector("#sheet h3,#sheet b") || {}).textContent || "").slice(0, 20), all: document.querySelectorAll(sel).length, kb: document.querySelector(".device").className, hid: !!document.querySelector(sel).closest(".kbhide") };
    let sc = el.parentElement; while (sc && !(/(auto|scroll)/.test(getComputedStyle(sc).overflowY) && sc.scrollHeight > sc.clientHeight)) sc = sc.parentElement; sc = sc || document.scrollingElement;
    const bot = () => Math.min(sc === document.scrollingElement ? innerHeight : sc.getBoundingClientRect().bottom, innerHeight);
    if (from === '滚到底') sc.scrollTop = 1e5; else if (from === '框贴底') sc.scrollTop += el.getBoundingClientRect().bottom - bot(); else sc.scrollTop = 0;
    const c = el.getBoundingClientRect(), tappable = c.top >= 0 && c.bottom <= bot() + 1, sh = el.closest('#sheet');
    const cat = { A: !!el.closest('.sheet.top'), B: !!(sh && sh.querySelector('.kbhide,[data-kb-scroller]')) || !!el.closest('[data-kb-scroller]'), C: !!el.closest('.nbqflow,#nbqflow') };
    cat.D = !!sh && !cat.A && !cat.B && !cat.C; cat.E = !sh && !cat.C;   // #1350：D = 没接 A–C 版面的普通弹层；E = 不在弹层里（页内 / 独立浮层）。桌面网页的 D 不在这里测
    if (tappable) el.focus({ preventScroll: true }); return { n: L.length, tappable, cat } }, [c.js, c.sel, i, from]);
  const seen = (sel, vis) => p4.evaluate(([sel, vis]) => { const el = document.activeElement; if (!el || !el.matches(sel)) return { lost: true };
    const c = el.getBoundingClientRect(), s = (el.closest('.sheet') || document.documentElement).getBoundingClientRect(), on = (x, y) => { const h = document.elementFromPoint(x, y); return !!h && (h === el || el.contains(h) || h.tagName === 'LABEL' && h.contains(el)) };
    return { t: Math.round(c.top), b: Math.round(c.bottom), s: [Math.round(s.top), Math.round(s.bottom)], vis, kb: document.querySelector('.device').classList.contains('kb'),
      ok: document.querySelector('.device').classList.contains('kb') && c.top >= Math.max(0, s.top) - 1 && c.bottom <= Math.min(s.bottom, vis) + 1 && on(c.left + 4, c.top + 3) && on(c.left + 4, c.bottom - 3) } }, [sel, vis]);
  // ---- R019（12-13 键盘线复盘「生命周期四段」）：上面只测 ① 聚焦、② 输入变高；#1319 出在 ③ 收起那一刻、④ 点选后重画，修复前测试是绿的 ----
  // 测行为不绑实现（R005 会把 0180 / 0507 / data-reveal 三份露出合成一个公共函数，这里不调、不看它们）：只看「用户此刻看得见吗」。
  // __shown：元素完整落在每一层会裁切它的祖先（overflow 非 visible）和屏幕里、上下沿中点最上层都是它，且外壳已摘 .kb（键盘真收了）。rel = 离弹层顶多远（只记录，不断言：内容到底时弹层变高会把滚动夹回，框下移但仍可见是对的）
  // 横向同样算（芯片行横向滚动时选中的芯片可能在行外）；hit = 上下两点最上层是谁，失败时好查是被什么盖住
  await p4.evaluate(() => { window.__shown = el => { const c = el.getBoundingClientRect(), R = /(auto|scroll|hidden|clip)/; let t = 0, b = innerHeight, l = 0, r = innerWidth;
    for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) { const cs = getComputedStyle(a), x = a.getBoundingClientRect();
      if (R.test(cs.overflowY)) { t = Math.max(t, x.top); b = Math.min(b, x.bottom) } if (R.test(cs.overflowX)) { l = Math.max(l, x.left); r = Math.min(r, x.right) } }
    const at = (x, y) => document.elementFromPoint(x, y), on = h => !!h && (h === el || el.contains(h) || h.tagName === 'LABEL' && h.contains(el)), nm = h => h ? (h.tagName + '.' + [...h.classList].join('.')).slice(0, 40) : null;
    // 取横向中点：芯片圆角 12px 时左角 (4,3) 刚好落在圆角外，命中给到父元素（#1381 首轮误报）
    const mx = (c.left + c.right) / 2, h1 = at(mx, c.top + 3), h2 = at(mx, c.bottom - 3), kb = document.querySelector('.device').classList.contains('kb'), sh = el.closest('.sheet');
    return { t: Math.round(c.top), b: Math.round(c.bottom), l: Math.round(c.left), r: Math.round(c.right), clip: [Math.round(t), Math.round(b), Math.round(l), Math.round(r)], kb, rel: sh ? Math.round(c.top - sh.getBoundingClientRect().top) : null,
      hit: on(h1) && on(h2) ? undefined : [nm(h1), nm(h2)], ok: !kb && c.height > 0 && c.top >= t - 1 && c.bottom <= b + 1 && c.left >= l - 1 && c.right <= r + 1 && on(h1) && on(h2) } } });
  // ③ 收起：键盘开着、框聚焦（已打了字）→ 失焦（点键盘上的 ✓）→ 150ms 后可视视口恢复（0285 随后摘 .kb）→ 700ms 后量。框被重画就按同一选择器的第 i 个重新找
  const collapse = (sel, i) => p4.evaluate(async ([sel, i]) => { let el = document.activeElement; if (!el || !el.matches(sel)) return { lost: true };
    const sh = el.closest('.sheet'), before = sh ? Math.round(el.getBoundingClientRect().top - sh.getBoundingClientRect().top) : null;
    el.blur(); await new Promise(r => setTimeout(r, 150)); window.__kbh = 0; visualViewport.dispatchEvent(new Event('resize')); await new Promise(r => setTimeout(r, 700));
    if (!el.isConnected) el = [...document.querySelectorAll(sel)].filter(e => e.getClientRects().length && !/^(hidden|checkbox|radio|range|file)$/.test(e.type) && !e.readOnly)[i];
    return el ? { before, ...window.__shown(el) } : { gone: true } }, [sel, i]);
  // 收起存量缺陷（只许减，同 VIS_BASELINE）：键在这里 = 已知收起后看不见，另有 Issue；修好一条 → 从名单删、上限一起改小
  const CLOSE_BASELINE = [], CLOSE_MAX = 0; let gen3 = 0;
  T(`R019③ CLOSE_BASELINE 只许减：不超过 ${CLOSE_MAX} 条`, CLOSE_BASELINE.length <= CLOSE_MAX, CLOSE_BASELINE);
  // #1350 第 4 项：两份基线「只许减」由断言管，不只靠注释。修好一条 → 从名单删、把上限一起改小；上限只许改小
  const CAT_MAX = 3, VIS_MAX = 0;
  T(`CAT_BASELINE 只许减：不超过 ${CAT_MAX} 条（新的类别不属实要修登记或实现，不往名单加）`, CAT_BASELINE.length <= CAT_MAX, CAT_BASELINE);
  T(`VIS_BASELINE 只许减：不超过 ${VIS_MAX} 条（新的看不见要修，不往名单加）`, VIS_BASELINE.length <= VIS_MAX, VIS_BASELINE);
  let gen = 0, lastH = 0;
  for (const c of CASES) {
    let n = 1, catOk = null, visBad = 0, tested = 0, openBad = false, close3Bad = 0;
    for (let i = 0; i < n; i++) for (const [full, vis] of [[560, 300], [699, 369], [844, 460]]) for (const from of ['未滚动', '滚到底', '框贴底']) {
      await kbd(0); if (full !== lastH) { await p4.setViewportSize({ width: 390, height: full }); await p4.evaluate(() => dispatchEvent(new Event('orientationchange'))); await p4.waitForTimeout(450); lastH = full }   // 换机型：844→560 布局矮了 284，0285 会当成键盘（真机不会这样缩）→ 让它像转屏一样重记基准
      const o = await open(c, i, from); n = o.n || 0;
      if (!o.cat) { T(`登记 ${c.k}（${full} 从${from}）：open 打开后找得到「${c.sel}」（找不到就是打开方式失效）`, false, o); openBad = true; i = n = 0; break }
      if (catOk === null) catOk = c.cat in o.cat ? o.cat[c.cat] : true;
      if (!o.tappable) continue;
      await kbd(vis); await p4.waitForTimeout(280);
      // E 类（页内输入，app 不接管露出）：键盘弹出后 iOS 自己把页面滚到框露出，这里照做一次；之后测 app 管得着的：没被浮层 / 底栏盖住、焦点没丢、输入两行仍看得见
      if (c.cat === 'E') { await p4.evaluate(sel => { const a = document.activeElement; if (a && a.matches(sel)) a.scrollIntoView({ block: 'nearest' }) }, c.sel); await p4.waitForTimeout(80) }
      const r = await seen(c.sel, vis); await p4.evaluate(() => document.execCommand('insertText', false, '第一行\n第二行')); await p4.waitForTimeout(150); const r2 = await seen(c.sel, vis);
      gen++; tested++; const vok = r.ok && r2.ok; if (!vok) visBad++;
      if (!VIS_BASELINE.includes(c.k)) T(`登记 ${c.k}#${i} ${full}→${vis} 从${from}：键盘弹出后看得见、输入两行后仍看得见`, vok, [r, r2]);
      if (from === '框贴底' && r.ok) {   // R019 ③：接着同一次聚焦，像点键盘上的 ✓：失焦 → 键盘收起
        const r3 = await collapse(c.sel, i); gen3++; if (!r3.ok) close3Bad++;
        if (!CLOSE_BASELINE.includes(c.k)) T(`R019③ 登记 ${c.k}#${i} ${full}→${vis} 框贴底：打完字失焦、键盘收起后，刚填的框仍在可见处（不跳走、没被盖住）`, r3.ok, r3);
      }
    }
    // #1350 第 1 项：9 个组合都点不到 = 这条登记 0 次可见性检查，不能悄悄算过（全局 gen ≥ 150 能吞掉好几条）
    if (!openBad) T(`登记 ${c.k}：至少测到 1 个组合（都点不到 = 打开方式或布局变了，这条等于没测）`, tested > 0, { k: c.k, sel: c.sel });
    if (CLOSE_BASELINE.includes(c.k)) { console.log(`  收起基线 ${c.k}：${close3Bad} 个组合收起后看不见`); T(`R019③ 登记 ${c.k}：仍在收起基线里就该还有看不见的组合（全好了就从 CLOSE_BASELINE 删）`, close3Bad > 0, close3Bad) }
    if (VIS_BASELINE.includes(c.k)) { console.log(`  基线 ${c.k}：${visBad} 个组合看不见`); T(`登记 ${c.k}：仍在可见性基线里就该还有看不见的组合（全好了就从 VIS_BASELINE 删）`, visBad > 0, visBad) }
    if (catOk !== null) T(`登记 ${c.k}：类别 ${c.cat} 属实${CAT_BASELINE.includes(c.k) ? '（基线：仍不属实，属实了就从 CAT_BASELINE 删）' : ''}`, CAT_BASELINE.includes(c.k) ? !catOk : catOk, c);
  }
  // #1319 真机二轮（12-12）：添加新球场填完点键盘上的 ✓，框失焦、键盘收起后弹层跳回顶部，看不到刚填的框。Safari 没有 overflow-anchor，关掉 Chromium 自带的补偿，像 iOS 一样
  await p4.addStyleTag({ content: '.sheet{overflow-anchor:none!important}' });
  for (const c of CASES.filter(c => /^\$\{a\}A[NSU]$/.test(c.k))) for (const [full, vis] of [[699, 369], [844, 460]]) {
    await kbd(0); if (full !== lastH) { await p4.setViewportSize({ width: 390, height: full }); await p4.evaluate(() => dispatchEvent(new Event('orientationchange'))); await p4.waitForTimeout(450); lastH = full }
    const o = await open(c, 0, '框贴底'); if (!o.tappable) { T(`#1319 收起键盘：${c.k} ${full} 框贴底点得到`, false, o); continue }
    await kbd(vis); await p4.waitForTimeout(280); await p4.evaluate(() => document.activeElement.blur()); await p4.waitForTimeout(150); await kbd(0); await p4.waitForTimeout(500);
    const r = await p4.evaluate(sel => { const el = document.querySelector(sel), sh = el && el.closest('.sheet'); if (!sh) return { gone: true }; const c = el.getBoundingClientRect(), s = sh.getBoundingClientRect(), kb = document.querySelector('.device').classList.contains('kb');
      return { t: Math.round(c.top), b: Math.round(c.bottom), s: [Math.round(s.top), Math.round(s.bottom)], kb, ok: !kb && c.top >= s.top - 1 && c.bottom <= s.bottom + 1 } }, c.sel);
    T(`#1319 收起键盘：${c.k} ${full}→${vis} 框贴底填完失焦、键盘收起后，刚填的框还在弹层可见处`, r.ok, r);
  }
  // ---- R019 ④ 点选后重画：登记里带 pick（键盘开着、框聚焦时点选的脚本，像 iOS 点结果那样先让框失焦再点）和 picked（选中后该看得见的那一项）的，
  // {未滚动, 滚到底, 框贴底} × {560, 699, 844}：点框 → 键盘弹出 → pick（表单重画、框没了）→ 键盘收起 → 选中项完整在眼前。pick 里设 window.__pk 时还核对选中的就是它（data-v）
  let gen4 = 0;
  // 一个框有几种点选（选中结果 / 点「添加球场」展开表单）时登记成 picks:[{名, pick, picked}]，逐条测（12-14 #1380 真机：点「添加球场」后表单在下方）
  const PICKS = CASES.flatMap(c => [...(c.pick ? [c] : []), ...(Array.isArray(c.picks) ? c.picks : []).map(p => ({ ...c, k: `${c.k}「${p.名 || '?'}」`, pick: p.pick, picked: p.picked }))]);
  for (const c of PICKS) { let tested = 0;
    for (const [full, vis] of [[560, 300], [699, 369], [844, 460]]) for (const from of ['未滚动', '滚到底', '框贴底']) {
      await kbd(0); if (full !== lastH) { await p4.setViewportSize({ width: 390, height: full }); await p4.evaluate(() => dispatchEvent(new Event('orientationchange'))); await p4.waitForTimeout(450); lastH = full }
      const o = await open(c, 0, from); if (!o.cat) { T(`R019④ 登记 ${c.k}（${full} 从${from}）：open 打开后找得到「${c.sel}」`, false, o); continue } if (!o.tappable) continue;
      await kbd(vis); await p4.waitForTimeout(280);
      const r = await p4.evaluate(async ([pick, picked, sel]) => { window.__pk = null;
        try { await (0, eval)('(async()=>{' + pick + '\n})()') } catch (e) { return { err: String(e) } }
        const a = document.activeElement; if (a && a.matches && a.matches(sel)) a.blur();   // pick 没让框失焦，也按收键盘处理
        await new Promise(r => setTimeout(r, 150)); window.__kbh = 0; visualViewport.dispatchEvent(new Event('resize')); await new Promise(r => setTimeout(r, 1200));
        const el = document.querySelector(picked); if (!el) return { gone: true, picked, pk: window.__pk };
        const s = window.__shown(el), same = window.__pk == null || el.dataset.v === window.__pk; return { ...s, pk: window.__pk, v: el.dataset.v, ok: s.ok && same } }, [c.pick, c.picked, c.sel]);
      gen4++; tested++; T(`R019④ 登记 ${c.k} ${full}→${vis} 从${from}：点选后表单重画、键盘收起，选中的那一项完整在眼前`, r.ok, r);
    }
    T(`R019④ 登记 ${c.k}：至少测到 1 个组合（都点不到 = 这条等于没测）`, tested > 0, c.k);
  }
  T('R019③ 收起检查数量合理（防止检查失效）', gen3 >= 20, gen3);
  T('R019④ 点选检查数量合理（防止检查失效：inputs.json 里至少一条带 pick，且测到）', gen4 >= 3, gen4);
  T('登记生成的可见性检查数量合理（防止检查失效）', gen >= 150, gen);
  await b.close();
  console.log(`input_visible: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
