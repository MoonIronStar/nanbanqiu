// 手机端球局详情：底部操作栏 #dAct 不能盖住申请行的「接受 / 婉拒」（12-18 逃逸缺陷）。
// 起因：.pscroll 底部留白写死 150px，而 #dAct 高度会变——发起人在开打前 2 小时内、有待处理申请时，
//   底栏叠了「分享球局 + 修改/取消 + X 的申请 … 前没处理会自动失效 + 还缺 1 位卡」，约 330px，
//   最后一个申请行滚到底还在底栏下面：看得见（往上滑）但点不到。
// 查什么：发起人 + 开打前 10 分钟 + 缺 1 人 + 1 / 4 个待处理申请，滚到底后，最后一个申请行的接受 / 婉拒按钮
//   ① 矩形整体在 #dAct 顶部之上；② 按钮中心 elementFromPoint 命中的就是它自己。再量 320 / 375 / 390 宽、普通状态（开打前 2 天）。
const { chromium } = require('playwright');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const cases = [['快开打 1 个申请', 10 * 6e4, 1], ['快开打 4 个申请', 10 * 6e4, 4], ['普通状态 1 个申请', 48 * 36e5, 1], ['普通状态 4 个申请', 48 * 36e5, 4]];
  for (const w of [320, 375, 390]) {
    const ctx = await b.newContext({ viewport: { width: w, height: 760 }, hasTouch: true, isMobile: true });
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.goto('file:///mnt/user-data/outputs/南伴球_PWA.html'); await pg.settle(800);
    for (const [name, ahead, n] of cases) {
      const r = await pg.evaluate(async ([ahead, n]) => {
        const wait = ms => window.__nbqSettle ? __nbqSettle(ms) : new Promise(r => setTimeout(r, ms));
        const now = Date.now(), id = 'da' + (++NID);
        GAMES.push({ id, share_code: 'DA' + NID, status: 'open', game_type: 'singles', capacity: 2, duration_min: 90, venue_id: 'v1', note: '场地已订好', tags: [], host_id: 'han', ntrp_min: 1, ntrp_max: 16, starts_at: new Date(now + ahead).toISOString(), created_at: now - 40 * 6e4, join_mode: 'approve' });
        partUpsert({ game_id: id, user_id: 'han', role: 'host', status: 'approved', message: '', created_at: now - 40 * 6e4 });
        const others = (Array.isArray(USERS) ? USERS.map(u => u.id) : Object.keys(USERS)).filter(i => i !== 'han').slice(0, n);
        others.forEach((u, i) => partUpsert({ game_id: id, user_id: u, role: 'player', status: 'pending', message: i === 0 ? '想约一场' : '', created_at: now - (i + 3) * 6e4 }));
        setWho('han', true); closeSheet && closeSheet(); openDetail(id); await wait(500);
        const body = document.getElementById('dBody'), bar = document.getElementById('dAct');
        body.scrollTop = body.scrollHeight; await wait(200);
        const btns = [...body.querySelectorAll('.req [data-a="approve"], .req [data-sx="softNo"]')];
        const barTop = bar.getBoundingClientRect().top, out = [];
        btns.forEach(x => { const q = x.getBoundingClientRect(), cx = q.left + q.width / 2, cy = q.top + q.height / 2, hit = document.elementFromPoint(cx, cy);
          out.push({ lab: x.textContent, bottom: Math.round(q.bottom), hit: !!hit && (hit === x || x.contains(hit)) }) });
        const info = { n: btns.length, barTop: Math.round(barTop), barH: Math.round(bar.getBoundingClientRect().height), out };
        document.getElementById('detail').classList.remove('show'); return info;
      }, [ahead, n]);
      await pg.settle(200);
      const tag = `${w}px ${name}`;
      T(tag + '：量得到 ' + n * 2 + ' 个接受 / 婉拒按钮', r.n === n * 2, r);
      T(tag + '：按钮整体在底栏上方（底栏高 ' + r.barH + '）', r.out.every(o => o.bottom <= r.barTop), r);
      T(tag + '：点按钮中心点到的就是按钮', r.out.every(o => o.hit), r);
    }
    T(w + 'px 无页面报错', errs.length === 0, errs);
    await ctx.close();
  }
  await b.close();
  console.log(`dact_overlap: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})();
