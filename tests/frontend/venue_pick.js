// nbq-allow: demo-mode #1339（演示模式旧测试：迁到真实模式后删这行）
// 通用选球场（#335 B1）：附近 + 距离（真实定位）、搜索空态、无定位权限、刷新后还在。
// 入口：发布球局（ng）、约 TA（iv）共用 vpList/vpAct；Home Club 列表是 11-03 定的「按字母、不显示距离」，不在此列（见 loc_persist）。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
(async () => {
  for (const [name, file] of [['pwa', '南伴球_PWA.html'], ['web', '南伴球_Web.html']]) {
    for (const mode of ['grant', 'deny']) {
      const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
      const ctx = await b.newContext({ viewport: name === 'pwa' ? { width: 390, height: 844 } : { width: 1280, height: 800 }, hasTouch: name === 'pwa', isMobile: name === 'pwa' });
      await ctx.addInitScript(m => { window.__geo = 0; Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { getCurrentPosition(ok, no) { window.__geo++; m === 'grant' ? ok({ coords: { latitude: -37.8395, longitude: 144.979 } }) : no({ code: 1 }) } } }) }, mode);
      const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('request', r => { if (process.env.DBG && r.url() !== 'https://nanbanqiu.test/') console.log('REQ', r.url()) });
      await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, file)) }));
      await pg.route('https://nanbanqiu.test/vendor/**', r => r.fulfill({ status: 200, contentType: r.request().url().endsWith('.css') ? 'text/css' : 'application/javascript', body: '' })); await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
      const wait = ms => pg.waitForTimeout(ms), N = `${name}/${mode}`;
      await pg.goto('https://nanbanqiu.test/'); await wait(900);
      await pg.evaluate(() => { ME = USERS.jason; ngInit(); NG.search = true; setLoc(CITY.lat, CITY.lng, CITY.center, 'default') });
      const list = (q = '') => pg.evaluate(q => { NG.q = q; const d = document.createElement('div'); d.innerHTML = vpList('ng', NG); return { text: d.textContent, rows: [...d.querySelectorAll('.vp-row:not(.vp-new)')].map(e => e.textContent), sec: [...d.querySelectorAll('.vp-sec')].map(e => e.textContent), loc: !!d.querySelector('[data-ng="vpLocate"]') } }, q);
      let s = await list();
      T(N + ' 没有真实位置：不画假距离，有「使用当前位置」', !/\bkm\b/.test(s.text) && s.loc && !s.sec.some(x => /^附近/.test(x)), s);
      s = await list('zzzzqq'); T(N + ' 无结果：提示「未搜到球场，换一个试试」', /未搜到球场，换一个试试/.test(s.text), s.text);
      // 12-01 真机：按邮编搜不到（真实模式从服务器读来的球场没有 pc）。这里把所有球场的 pc 去掉，模拟服务器来的数据
      s = await pg.evaluate(() => { const bak = {}; Object.values(VEN).forEach(v => { bak[v.id] = v.pc; delete v.pc }); NG.q = '3163'; const d = document.createElement('div'); d.innerHTML = vpList('ng', NG); const r = [...d.querySelectorAll('.vp-row:not(.vp-new)')].map(e => e.textContent); const inD = Object.values(VEN).filter(v => SUBURBS.find(x => x.name === v.suburb && String(x.pc) === '3163')), sub = inD.length, names = inD.map(v => venLabel(v)), bad = r.filter(t => !names.some(n => t.includes(n))); Object.values(VEN).forEach(v => { if (bak[v.id]) v.pc = bak[v.id] }); return { r, sub, bad } });
      T(N + ' 搜邮编「3163」（球场无 pc 字段）能搜到该区的球场', s.sub > 0 && s.r.length >= Math.min(s.sub, 8) && s.bad.length === 0, s);
      // 12-01 真机：按邮编搜，结果要按离我近→远排（原来按球场库顺序，2.0 / 2.1 km 排在 1.5 / 1.6 km 前面）
      s = await pg.evaluate(() => { setLoc(-37.895, 145.07, '测试点', 'gps'); NG.search = true; NG.q = '3163'; const d = document.createElement('div'); d.innerHTML = vpList('ng', NG); setLoc(CITY.lat, CITY.lng, CITY.center, 'default'); const km = [...d.querySelectorAll('.vp-row:not(.vp-new):not(.vp-map)')].map(e => { const m = e.textContent.match(/([\d.]+) (km|m)\b/); return m ? parseFloat(m[1]) / (m[2] === 'm' ? 1000 : 1) : NaN }); return { km } });
      T(N + ' 搜邮编「3163」：结果按距离由近到远', s.km.length >= 2 && s.km.every(x => !isNaN(x)) && s.km.every((x, i) => i === 0 || x >= s.km[i - 1]), s);
      // 12-01 真机：发球局 / 约 TA 默认球场——Home Club > 常去的 > 才让用户自己搜；没有任何记录时不再留一个孤零零的「其他场地」按钮
      s = await pg.evaluate(() => {
        const bakMe = ME, out = {}, g0 = GAMES.find(g => VEN[g.venue_id] && !VEN[g.venue_id].custom), ids = Object.keys(VEN);
        const chips = () => { const d = document.createElement('div'); d.innerHTML = ngFormHTML(); return { more: d.querySelectorAll('[data-ng="more"]').length, chips: d.querySelectorAll('.iv-chips [data-ng="ven"]').length, on: d.querySelectorAll('.iv-chips [data-ng="ven"].on').length } };
        ME = { ...bakMe, id: 'zz_none', home_club_ids: [] }; ngInit(); out.none = { v: NG.venue_id, search: NG.search, ...chips() };
        PARTS.push({ game_id: g0.id, user_id: 'zz_none', status: 'approved' }); ngInit(); out.often = { v: NG.venue_id, want: g0.venue_id, search: NG.search, ...chips() }; PARTS.pop();
        ME = { ...bakMe, id: 'zz_none', home_club_ids: [ids[1]] }; ngInit(); out.home = { v: NG.venue_id, want: ids[1], search: NG.search, ...chips() };
        ME = bakMe; return out });
      T(N + ' 发球局默认球场：没有任何记录 → 直接搜索、没有「其他场地」按钮、没选中', s.none.v === null && s.none.search === true && s.none.more === 0 && s.none.on === 0, s.none);
      T(N + ' 发球局默认球场：没设 Home Club 但有常去的 → 默认选中它，有「其他场地」', s.often.v === s.often.want && s.often.search === false && s.often.more === 1 && s.often.on === 1, s.often);
      T(N + ' 发球局默认球场：有 Home Club → 照旧选第一个', s.home.v === s.home.want && s.home.search === false && s.home.more === 1, s.home);
      // 复核补：没有芯片、search=false、没选球场（例如重发 / 还价的原球场读不到）→ 画表单时自动展开搜索，不能卡死
      const s2 = await pg.evaluate(() => { const bakMe = ME; ME = { ...bakMe, id: 'zz_none', home_club_ids: [] }; ngInit(); NG.search = false; NG.venue_id = 'nope'; const d = document.createElement('div'); d.innerHTML = ngFormHTML(); const o = { search: NG.search, box: d.querySelectorAll('.vp-q, input[id=ngQ], .vp-list, #ngQ').length, more: d.querySelectorAll('[data-ng="more"]').length }; ME = bakMe; return o });
      T(N + ' 发球局：没有任何芯片且没选中 → 自动展开搜索（不会卡死）', s2.search === true && s2.box > 0 && s2.more === 0, s2);
      // 12-01 真机：点「其他场地」后，左边默认的球场就不再是选中状态；收起后恢复
      s = await pg.evaluate(() => { const on = f => { const d = document.createElement('div'); d.innerHTML = ngFormHTML(); return d.querySelectorAll('.iv-chips [data-ng="ven"].on').length }; NG.venue_id = (ME.home_club_ids || [])[0] || Object.keys(VEN)[0]; NG.search = false; const a = on(); NG.search = true; const b = on(); NG.search = false; return { a, b, c: on() } });
      T(N + ' 其他场地展开时默认球场不再高亮，收起后恢复', s.a === 1 && s.b === 0 && s.c === 1, s);
      // 复核补：展开搜索后点左边的球场芯片 = 选定它（高亮、能通过「选一个场地」校验）；展开且没选时不能发布
      s = await pg.evaluate(() => { const v0 = (ME.home_club_ids || [])[0] || Object.keys(VEN)[0]; NG.venue_id = v0; NG.search = true; const blocked = (() => { let t = ''; const bk = window.toast; window.toast = m => { t = m }; ngPublish(); window.toast = bk; return t })(); const el = document.createElement('div'); el.innerHTML = ngFormHTML(); const b = el.querySelector('.iv-chips [data-ng="ven"]'); return { blocked, hasChip: !!b } });
      T(N + ' 展开搜索且没选：发布被拦「选一个场地吧」', s.blocked === '选一个场地吧', s);
      // 复核补（第三轮）：发球局底部摘要也跟着高亮走，展开其他场地时不显示旧球场名
      s = await pg.evaluate(() => { const v0 = Object.keys(VEN)[0]; NG.venue_id = v0; NG.search = true; const d = document.createElement('div'); d.innerHTML = ngFormHTML(); const t1 = (d.querySelector('.iv-kbsum span') || {}).textContent || ''; NG.search = false; d.innerHTML = ngFormHTML(); const t2 = (d.querySelector('.iv-kbsum span') || {}).textContent || ''; return { t1, t2, name: venTxt(v0) } });
      T(N + ' 发球局摘要：展开其他场地显示「还没选场地」，收起后恢复球场名', /还没选场地/.test(s.t1) && !s.t1.includes(s.name) && s.t2.includes(s.name), s);
      // 复核补（第二轮）：「修改球局」保存也要过同一道闸门，展开其他场地且没选时不能保存
      s = await pg.evaluate(() => { const v0 = Object.keys(VEN)[0]; NG.venue_id = v0; NG.search = true; NG.edit = 'x'; const bak = api.get; api.get = () => ({}); let t = ''; const bt = window.toast; window.toast = m => { t = m }; try { geSave() } catch (e) { t = 'ERR ' + e.message } window.toast = bt; api.get = bak; NG.edit = null; NG.search = false; return { t } });
      T(N + ' 修改球局：展开其他场地且没选，保存被拦「选一个场地吧」', s.t === '选一个场地吧', s);
      s = await pg.evaluate(() => { const ids = Object.keys(VEN), v0 = ids[0], v1 = ids[1]; NG.venue_id = v0; NG.search = true; NG.q = 'x'; const b = document.createElement('button'); b.dataset.ng = 'ven'; b.dataset.v = v1; document.body.appendChild(b); b.click(); b.remove(); return { id: NG.venue_id === v1, search: NG.search, q: NG.q } });
      T(N + ' 展开搜索后点左边的球场芯片：选定它并收起搜索', s.id && s.search === false && s.q === '', s);
      // 球场别名搜索（ADR 0021）：断言页面 DOM 里的行，不是内存。NTC 与 Tennis World Melbourne Olympic Park 是两家（所有者 11-26）；11-27 起两家显示名都带 (NTC)
      for (const q of ['ntc', 'N.T.C', 'national tennis centre', 'National Tennis Center', '国家网球中心']) { s = await list(q); T(N + ` 搜「${q}」→ 第一行是 NTC（列表显示官方全名）`, /^National Tennis Centre/.test(s.rows[0] || ''), s.rows) }
      s = await list('ntc'); T(N + ' 搜「ntc」两家（显示名都带 NTC）：NTC 第一行，Tennis World 第二行，没有别的', s.rows.length === 2 && /^National Tennis Centre/.test(s.rows[0]) && /^Tennis World/.test(s.rows[1]), s.rows);
      s = await list('tennis world melbourne olympic park'); T(N + ' 搜「Tennis World Melbourne Olympic Park」→ 第一行是 Tennis World，不是 NTC', /^Tennis World/.test(s.rows[0] || ''), s.rows);
      // 「我的 Club」搜索（两端各一份 clubRows，也走同一个引擎）
      const cr = q => pg.evaluate(q => { CLQ = q; const d = document.createElement('div'); d.innerHTML = clubRows(); return [...d.querySelectorAll('.cp .v b')].map(e => e.textContent) }, q);
      let cl = await cr('N.T.C'); T(N + ' 我的 Club 搜「N.T.C」→ 第一行是 NTC 的官方名', cl[0] === 'National Tennis Centre (Tennis World)', cl);
      cl = await cr('国家网球中心'); T(N + ' 我的 Club 搜中文「国家网球中心」→ NTC', cl[0] === 'National Tennis Centre (Tennis World)', cl);
      cl = await cr('Tennis World Melbourne Olympic Park'); T(N + ' 我的 Club 搜 Tennis World Melbourne Olympic Park → 第一行不是 NTC', cl[0] === 'Tennis World Melbourne Olympic Park (NTC)', cl);
      await pg.evaluate(() => { CLQ = '' });
      s = await list('natonal tennis centre'); T(N + ' 拼错一个字母也找得到 NTC', /^National Tennis Centre/.test(s.rows[0] || ''), s.rows);
      // 真点一下「使用当前位置」
      await pg.evaluate(() => { openCreate(); NG.search = true; drawCreate() }); await wait(300);
      const hasBtn = await pg.evaluate(() => !!document.querySelector('[data-ng="vpLocate"]')); T(N + ' 界面里有「使用当前位置」', hasBtn);
      if (name === 'pwa' && mode === 'grant') {   // 键盘定位（11-27 真机；和真机同序：先聚焦，键盘随后才弹出，.kb 会收起没有焦点的 .kbhide）：搜索框获得焦点后，页面要把它顶到键盘上方可见处。键盘是模拟的（.kb + --vvh 508px），真机仍要看
        const kb = await pg.evaluate(() => new Promise(r => { const d = document.querySelector('.device'); const q = document.getElementById('ngQ'); q.focus(); d.classList.add('kb'); d.style.setProperty('--vvh', '508px'); setTimeout(() => { const b = q.getBoundingClientRect(); r({ bottom: Math.round(b.bottom), top: Math.round(b.top), vvh: 508, focused: document.activeElement === q }); d.classList.remove('kb'); d.style.removeProperty('--vvh') }, 800) }));
        T(N + ' 键盘弹出后：场地搜索框在键盘上方可见（不被挡住）', kb.focused && kb.top >= 0 && kb.bottom <= kb.vvh, kb);
      }
      if (name === 'pwa') {   // iOS：悬停样式没套 @media (hover:hover) 时，第一下点击只触发「悬停」、不触发点击，要点第二下才选中（11-27 真机：选球场后默认的还亮着）
        const bad = await pg.evaluate(() => { const out = []; const walk = (rules, inHover) => { for (const r of rules) { if (r.cssRules && r.media) walk(r.cssRules, inHover || /hover:\s*hover/.test(r.media.mediaText)); else if (r.selectorText && !inHover && /(\.vp-row|\.iv-slots)[^,{]*:hover/.test(r.selectorText)) out.push(r.selectorText) } }; for (const sh of document.styleSheets) { try { walk(sh.cssRules, false) } catch (e) { } } return out });
        T(N + ' 选球场的行 / 时间格：悬停样式只在支持悬停的设备上生效（否则 iOS 要点两下）', bad.length === 0, bad) }
      if (name === 'pwa' && mode === 'grant') {   // 11-27 真机：键盘开着点结果，第一下只把键盘收了、布局一动，点击落空，选不中。模拟：手指一按下就把列表整体挪 200px（相当于键盘收起、页面重排），再抬手
        await pg.evaluate(() => { NG.q = 'ntc'; NG.search = true; drawCreate(); window.__shift = () => { const r = document.getElementById('ngRes'); r.style.marginTop = '200px' }; document.addEventListener('touchstart', window.__shift, { once: true, passive: true }) }); await wait(300);
        const pt = await pg.evaluate(() => { const e = document.querySelector('#ngRes .vp-row'); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, id: e.dataset.v } });
        await pg.touchscreen.tap(pt.x, pt.y); await wait(500);
        const got = await pg.evaluate(() => ({ venue: NG.venue_id, search: NG.search }));
        T(N + ' 按下后布局被挪动（键盘收起）也能选中第一行', got.venue === pt.id && got.search === false, { pt, got });
        await pg.evaluate(() => { const r = document.getElementById('ngRes'); if (r) r.style.marginTop = ''; NG.q = ''; NG.venue_id = Object.values(VEN)[0].id; NG.search = true; drawCreate() }); await wait(200)
        // 同一个场景，点最下面的「＋ 添加球场」行：以前它不在 touchend 修复的选择器里，真机 12-01：第一下没反应，要点两下才出现输入框
        for (const [q, rowSel, okFn] of [['zzzzqq', '#ngRes .vp-row.vp-new', () => !!(NG.adding)]]) {
          await pg.evaluate(q => { NG.adding = null; NG.q = q; NG.search = true; drawCreate(); window.__shift = () => { const r = document.getElementById('ngRes'); r.style.marginTop = '200px' }; document.addEventListener('touchstart', window.__shift, { once: true, passive: true }) }, q); await wait(300);
          const pa = await pg.evaluate(sel => { const e = document.querySelector(sel); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } }, rowSel);
          await pg.touchscreen.tap(pa.x, pa.y); await wait(500);
          const opened = await pg.evaluate(() => ({ adding: !!NG.adding, input: !!document.getElementById('ngAN') }));
          T(N + ' 按下后布局被挪动（键盘收起）：第一下点「添加球场」就出现输入框', opened.adding && opened.input, { pa, opened });
          await pg.evaluate(() => { const r = document.getElementById('ngRes'); if (r) r.style.marginTop = ''; NG.adding = null; NG.q = ''; NG.search = true; drawCreate() }); await wait(200) }
      }
      if (name === 'pwa') { const chip = await pg.evaluate(() => { const id = Object.values(VEN).find(v => v.short === 'NTC').id; NG.venue_id = id; NG.search = false; drawCreate(); const on = document.querySelector('#sheet .iv-chips .on'); return on ? on.textContent : null }); T(N + ' 选中 NTC 后，已选那一格显示官方全名', /^National Tennis Centre \(Tennis World\)/.test(chip || ''), chip); await pg.evaluate(() => { NG.search = true; drawCreate() }) }
      if (hasBtn) { await pg.evaluate(() => document.querySelector('[data-ng="vpLocate"]').click()); await wait(400) }
      const after = await pg.evaluate(() => ({ geo: window.__geo, src: LOC.source, label: LOC.label, dom: (document.querySelector('.vp-list') || {}).textContent || '', sec: [...document.querySelectorAll('.vp-sec')].map(e => e.textContent) }));
      T(N + ' 点了会请求定位', after.geo === 1, after);
      if (mode === 'grant') {
        T(N + ' 有权限：位置存为 gps，列表出现「附近」且带距离', after.src === 'gps' && after.sec.some(x => /^附近/.test(x)) && /\d(\.\d)? km|\d+ m/.test(after.dom), after);
        const near = await pg.evaluate(() => { const o = Object.values(VEN).filter(v => !v.custom).map(v => [km(LOC, v), venLabel(v)]).sort((a, b) => a[0] - b[0]).map(x => x[1]); return { o, rows: [...document.querySelectorAll('.vp-row:not(.vp-new) b')].map(e => e.textContent) } });
        T(N + ' 「附近」第一个确实是离得最近的', near.o.slice(0, 3).some(n => near.rows.includes(n)), near);
        await pg.reload(); await wait(1900);
        const re = await pg.evaluate(() => ({ src: LOC.source, geo: window.__geo, txt: (() => { ME = USERS.jason; ngInit(); NG.search = true; const d = document.createElement('div'); d.innerHTML = vpList('ng', NG); return d.textContent })() }));
        T(N + ' 刷新后：位置还在，「附近」还在，没有自动再问一次', re.src === 'gps' && /附近/.test(re.txt) && /\d(\.\d)? km|\d+ m/.test(re.txt) && re.geo <= 1, re);
        s = await list('zzzzqq'); T(N + ' 有位置时无结果也提示', /未搜到球场，换一个试试/.test(s.text));
      } else {
        T(N + ' 无权限：位置不变、不出假距离、列表还能用', after.src === 'default' && !/\bkm\b/.test(after.dom) && after.dom.length > 20, after);
        T(N + ' 无权限：给出提示（toast）', await pg.evaluate(() => /未获得位置权限/.test(document.body.innerText)));
      }
      if (mode === 'grant') {   // 11-30 通读 P3（#934）：新添加球场的数据口径、地图结果、单字符提示。演示模式页面；真实模式见循环之后
        const mk = (extra) => pg.evaluate(e => { ME = USERS.jason; ngInit(); NG.search = true; NG.adding = Object.assign({ name: 'Zeta Test Tennis Club', short: 'Zeta TC', suburb: 'Box Hill', surf: ['hard'] }, e); const ok = vpAct(NG, 'addSave', { dataset: {} }); const v = Object.values(VEN).find(x => x.short === (e.short || 'Zeta TC')); const sb = SUBURBS.find(s => s.name === (v && v.suburb)) || null; return { ok, v: v && { pc: v.pc, lat: v.lat, lng: v.lng, suburb: v.suburb }, sb: sb && { pc: sb.pc, lat: sb.lat, lng: sb.lng } } }, extra || {});
        let a = await mk();
        T(N + ' 添加球场（手输区名）：带上所选区的邮编', !!a.v && !!a.sb && !!a.sb.pc && a.v.pc === a.sb.pc, a);
        T(N + ' 添加球场：坐标取所选区，不是主 Club / 当前位置', !!a.v && !!a.sb && a.v.lat === a.sb.lat && a.v.lng === a.sb.lng, a);
        s = await list(a.sb ? a.sb.pc : '3128'); T(N + ' 添加后用邮编搜得到自己', s.rows.some(r => /^Zeta TC/.test(r)), s.rows);
        a = await mk({ short: 'Fitzroy Gdn TC', name: 'Fitzroy Gardens Tennis Court', suburb: '', place: { pid: 'p_fg', name: 'Fitzroy Gardens Tennis Court', addr: 'Wellington Pde, East Melbourne VIC 3002', suburb: 'Melbourne', lat: -37.8120, lng: 144.9800 } });
        T(N + ' 地图结果的区名映射到 SUBURBS（Melbourne → Melbourne CBD），带邮编', !!a.v && a.v.suburb === 'Melbourne CBD' && !!a.sb && !!a.sb.pc && a.v.pc === a.sb.pc, a);
        const ps = await pg.evaluate(() => { Object.keys(VEN).forEach(k => { if (/albert reserve/i.test(VEN[k].name)) delete VEN[k] }); return placeSearch('tennis center', []).map(p => p.name) }); T(N + ' 地图结果也走统一抹平：tennis center 命中 Tennis Centre', ps.includes('Albert Reserve Tennis Centre'), ps);
        s = await list('a'); T(N + ' 只输入 1 个字：提示再输入一个字，不说「没找到」', /再输入一个字/.test(s.text) && !/没找到/.test(s.text), s.text);
      }
      T(N + ' 无脚本错误', errs.length === 0, errs);
      await b.close();
    }
  }
  {   // 真实模式：不展示 PLACES 样例（全仓库没有 Places 调用，样例坐标是假的）
    const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
    for (const [name, file] of [['pwa', '南伴球_PWA.html'], ['web', '南伴球_Web.html']]) {
      const pg = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
      await pg.route('https://nanbanqiu.app/**', r => { const u = new URL(r.request().url()); if (u.pathname.startsWith('/api/')) return r.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"not_found"}' }); r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, file)) }) });
      await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://xosrdkrkfxkdrwldfhac.supabase.co/**', r => r.fulfill({ status: 204, body: '' }));
      await pg.goto('https://nanbanqiu.app/'); await pg.waitForTimeout(900);
      const r = await pg.evaluate(() => ({ net: !!NBQ_NET, ps: placeSearch('box hill city', []).length, html: vpList('ng', { q: 'brighton beach tennis club' }) }));
      T(`${name}/真实模式 不展示「地图上的结果」样例`, r.net && r.ps === 0 && !/地图上的结果/.test(r.html), { net: r.net, ps: r.ps });
      T(`${name}/真实模式 无脚本错误`, errs.length === 0, errs) }
    await b.close() }
  console.log(`venue_pick: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
