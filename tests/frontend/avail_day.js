// 「留下时间」方向 B：空日卡点亮这一天（NBQ_AVAIL_DAY_ON，方案 docs/design/方案_留下时间体验_v2.md）。只测手机端页面行为，接口用假的。
//   所有者 01-02 真机反馈写成断言：第一眼就完整、停多久都不换字；选项就是这一天的时段；点亮当场存、结果留在卡里、不弹提示条。
const { chromium } = require('playwright');
const { openSeeded } = require('../lib/real_seeded.js');
const fs = require('fs'), path = require('path');
let pass = 0, fail = 0;
const t = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };

async function open(day, dpr) {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: dpr || 1 });
  await ctx.addInitScript(f => { localStorage.setItem('nbq_ff_avail', '1'); localStorage.setItem('nbq_ff_avday', f); localStorage.setItem('nbq_ff_a2hs_policy', '0') }, day ? '1' : '0');
  const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
  await openSeeded(pg, false);
  await pg.evaluate(() => {
    window.FAKE = { state: { off: false, slots: [], last: [], intro: null, gone: null }, log: [], fail: false, match: null };
    AV.net = {
      get: async () => ({ ok: true, status: 200, data: JSON.parse(JSON.stringify(FAKE.state)) }),
      post: async (p, body) => { if (p === '/api/avail/peers') return { ok: true, data: { peers: FAKE.peers || [] } }; (FAKE.posts = FAKE.posts || []).push([p, body]); if (body && body.answer && body.answer !== 'yes') FAKE.state.intro = null; return { ok: true, data: {} } },
      put: async (p, body) => { FAKE.log.push(body.slots); if (FAKE.fail) return { ok: false, status: 500, code: 'server' }; FAKE.state.slots = body.slots; if (FAKE.match) { FAKE.state.intro = FAKE.match; return { ok: true, data: { matched: 1 } } } return { ok: true, data: { matched: 0 } } },
    };
    window.TOASTS = []; const t0 = toast; toast = (...a) => { TOASTS.push(a[0]); return t0(...a) };
    window.PARTS0 = PARTS.slice(); for (let i = PARTS.length - 1; i >= 0; i--) if (PARTS[i].user_id === ME.id) PARTS.splice(i, 1);
    api.list = () => []; pactGate = f => f();
  });
  const load = async () => { await pg.evaluate(async () => { AV.at = 0; await avLoad(true); render() }); await pg.settle(400) };
  const txt = sel => pg.evaluate(s => { const e = document.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : null }, sel);
  const tap = async k => { await pg.evaluate(k => document.querySelector(`.av-row[data-k="${k}"]`).click(), k); await pg.settle(500) };
  return { b, pg, errs, load, txt, tap };
}

(async () => {
  try {
    // —— 开关关：还是原来的空日卡 ——
    let { b, pg, errs, load, txt, tap } = await open(false);
    await load();
    t('开关关：旧空日卡，没有时段行', !!(await pg.$('.av-empty')) && !(await pg.$('.av-day,.av-row')), await txt('.av-host'));
    await b.close();

    ({ b, pg, errs, load, txt, tap } = await open(true));
    await pg.evaluate(() => { UI.day = 1; AV.woke = 0; localStorage.removeItem('nbq_avail') }); await load();
    const first = await txt('.av-day');
    t('第一眼就完整：标题、一句话、这天的时段、发起一局', /明天还没有球局留下方便的时段，遇到同样有空的球友就告诉你/.test(first || '') && /上午.*下午.*傍晚.*晚上/.test(first) && /发起一局$/.test(first), first);
    t('明天四个时段都能选', await pg.evaluate(() => document.querySelectorAll('.av-day .av-row').length) === 4);
    t('没有「还有一种遇见方式」、没有预设按钮', !/还有一种遇见方式|下班以后|周末白天/.test(first || ''));
    t('第一次打开：灯依次醒来', await pg.evaluate(() => document.querySelector('.av-day').classList.contains('wake') && getComputedStyle(document.querySelector('.av-day .av-dot')).animationName === 'av-wake'));
    await pg.settle(3600);
    t('停 3.6 秒：字和按钮都没变', (await txt('.av-day')) === first, await txt('.av-day'));

    // —— 点亮：当场存，结果留在卡里 ——
    const k = await pg.evaluate(() => nbqAvailKey(avDay(1), 2));
    await tap(k);
    t('点亮：这一格亮起、写「已留」', await pg.evaluate(k => { const r = document.querySelector(`.av-row[data-k="${k}"]`); return r.classList.contains('on') && r.getAttribute('aria-pressed') === 'true' && r.textContent.includes('已留') }, k));
    t('点亮：存的正是这一格', JSON.stringify(await pg.evaluate(() => FAKE.log.at(-1))) === JSON.stringify([{ day: await pg.evaluate(() => avDay(1)), part: 2 }]), await pg.evaluate(() => FAKE.log));
    t('点亮：不弹层、不出提示条', !(await pg.$('#sheet.show,#mbg.show')) && (await pg.evaluate(() => TOASTS.length)) === 0, await pg.evaluate(() => TOASTS));
    t('点亮：灯有亮起动画', await pg.evaluate(k => getComputedStyle(document.querySelector(`.av-row[data-k="${k}"] .av-dot`)).animationName.startsWith('av-on'), k));
    t('第一次点亮：只教一次「只有你自己看得到 · 再点一下取消」', /只有你自己看得到 · 再点一下取消/.test(await txt('.av-day') || '') && await pg.evaluate(() => avMem().taught === 1), await txt('.av-day'));
    t('日期条：明天的小点换成小绿环', await pg.evaluate(() => !!document.querySelector('.wd[data-day="1"].av-ring') && !document.querySelector('.wd[data-day="2"].av-ring')));
    await pg.emulateMedia({ reducedMotion: 'reduce' });
    t('减少动态效果：灯静止', await pg.evaluate(k => getComputedStyle(document.querySelector(`.av-row[data-k="${k}"] .av-dot`)).animationName === 'none', k));
    await pg.emulateMedia({ reducedMotion: 'no-preference' });

    // —— 下次打开：先用本机记的那份画出来，不先暗后亮 ——
    await pg.evaluate(() => { AV.st = null; AV.sel = new Set(); render() }); await pg.settle(200);
    t('还没读到服务器：已留的那格照样亮着', await pg.evaluate(k => !!document.querySelector(`.av-row.on[data-k="${k}"]`), k));
    await load();
    t('重画后不再演醒来', await pg.evaluate(() => !document.querySelector('.av-day').classList.contains('wake')));

    // —— 再点熄灭；连点两格都存上 ——
    await tap(k);
    t('熄灭：回到原样并存空', await pg.evaluate(k => !document.querySelector(`.av-row[data-k="${k}"]`).classList.contains('on') && FAKE.log.at(-1).length === 0, k));
    const k2 = await pg.evaluate(() => nbqAvailKey(avDay(1), 3));
    await pg.evaluate(([a, c]) => { document.querySelector(`.av-row[data-k="${a}"]`).click(); document.querySelector(`.av-row[data-k="${c}"]`).click() }, [k, k2]); await pg.settle(800);
    t('连点两格：最后存的是两格', await pg.evaluate(() => FAKE.log.at(-1).length === 2 && FAKE.state.slots.length === 2), await pg.evaluate(() => FAKE.log));

    // —— 没存上：退回原样，卡里一行小字 ——
    await pg.evaluate(() => { FAKE.fail = true });
    const k3 = await pg.evaluate(() => nbqAvailKey(avDay(1), 4));
    await tap(k3); await pg.settle(700);
    t('没存上：那一格退回、写「没存上，再点一下」', await pg.evaluate(k => !document.querySelector(`.av-row[data-k="${k}"]`).classList.contains('on'), k3) && /没存上，再点一下/.test(await txt('.av-day') || ''), await txt('.av-day'));
    t('没存上：已经存上的两格还亮着', await pg.evaluate(() => document.querySelectorAll('.av-row.on').length === 2));
    await pg.evaluate(() => { FAKE.fail = false }); await tap(k3);
    t('再点一下：存上，小字消失', await pg.evaluate(() => FAKE.state.slots.length === 3) && !/没存上/.test(await txt('.av-day') || ''));

    // —— 小惊喜：附近真有人也留了那一段，那一行写「有人也空着」——
    await pg.evaluate(() => { FAKE.state.slots = []; FAKE.peers = [{ day: avDay(1), part: 3 }]; UI.day = 1; AV.sel = new Set() }); await load(); await pg.settle(300);
    const kp = await pg.evaluate(() => nbqAvailKey(avDay(1), 3));
    t('有人也留了傍晚：那一行标出来', await pg.evaluate(k => { const r = document.querySelector(`.av-row[data-k="${k}"]`); return r.classList.contains('peer') && r.textContent.includes('有人也空着') && document.querySelectorAll('.av-row.peer').length === 1 }, kp));
    await tap(kp); t('点亮那一行：写「已留」', await pg.evaluate(k => document.querySelector(`.av-row[data-k="${k}"] em`).textContent === '已留', kp));
    await tap(kp); t('再点熄灭：回到「有人也空着」', await pg.evaluate(k => document.querySelector(`.av-row[data-k="${k}"] em`).textContent === '有人也空着', kp));
    await pg.evaluate(() => { FAKE.peers = [] });

    // —— 小心思：上周同一天同一段留过，轻轻写「上周也留过」——
    await pg.evaluate(() => { const [y, m, d] = avDay(1).split('-').map(Number); FAKE.state.slots = []; FAKE.state.last = [{ day: new Date(Date.UTC(y, m - 1, d - 7)).toISOString().slice(0, 10), part: 1 }]; UI.day = 1 }); await load();
    t('上周留过上午：那一行写「上周也留过」', await pg.evaluate(() => { const r = document.querySelector(`.av-row[data-k="${nbqAvailKey(avDay(1), 1)}"]`); return r.classList.contains('prev') && r.textContent.includes('上周也留过') && document.querySelectorAll('.av-row.prev').length === 1 }));
    await pg.evaluate(() => { FAKE.state.last = [] });

    // —— 配上以后（F2）：同一行亮起第二盏灯 ——
    const mk = async (o) => pg.evaluate(o => { const other = Object.keys(USERS).find(x => x !== ME.id); FAKE.state.slots = [{ day: avDay(1), part: 2 }]; FAKE.state.intro = { id: 'i-f2', day: avDay(1), part: 2, starts_at: new Date(+dayAt(1, '14:00')).toISOString(), game_id: null, mine: null, area: 'Glen Iris', courts: [], other: { id: other, nickname: '阿明', utr: 5.5 }, ...o }; UI.day = 1 }, o);
    const km = await pg.evaluate(() => nbqAvailKey(avDay(1), 2)), row = () => pg.evaluate(k => { const r = document.querySelector(`.av-row[data-k="${k}"]`); return r && { cls: r.className, t: r.textContent, dots: r.querySelectorAll('.av-dot').length, a2: r.querySelector('.av-dot2') && getComputedStyle(r.querySelector('.av-dot2')).animationName } }, km);
    await pg.evaluate(() => { localStorage.removeItem('nbq_avail') }); await mk({}); await load();
    let rw = await row();
    t('配上：那一格写「有人也空着」、亮两盏灯、第二盏亮起', /\bmatch\b/.test(rw.cls) && /met-now/.test(rw.cls) && rw.t.includes('有人也空着') && rw.dots === 2 && rw.a2 === 'av-wake', rw);
    t('配上：记下是哪一格', await pg.evaluate(k => avMem().met && avMem().met.k === k, km));
    await pg.evaluate(() => { AV.metAt = null }); await load(); rw = await row(); t('再看到：不再演第二盏灯亮起', !/met-now/.test(rw.cls) && rw.dots === 2, rw);
    await pg.evaluate(k => document.querySelector(`.av-row[data-k="${k}"]`).click(), km); await pg.settle(600);
    t('点那一格：先揭晓时间', /有人也空着/.test(await txt('#sheet.show .av-sheet') || '') && /看看是谁/.test(await txt('#sheet.show .av-sheet') || ''), await txt('#sheet.show'));
    await pg.evaluate(() => avOpenSheet('intro')); await pg.settle(300);
    await pg.evaluate(() => document.querySelector('.av-sheet [data-av="decline"]').click()); await pg.settle(400);
    const dec = await txt('#sheet.show .av-sheet') || '';
    t('这次先不了：分「时间不巧」「不太合适」，写明对方不会知道', /对方不会知道/.test(dec) && /时间不巧/.test(dec) && /不太合适.*以后不再为你们配对/.test(dec), dec);
    await pg.evaluate(() => document.querySelector('.av-sheet [data-av="noTime"]').click()); await pg.settle(600);
    t('时间不巧：发的是 time', JSON.stringify(await pg.evaluate(() => FAKE.posts.at(-1))) === JSON.stringify(['/api/avail/intros/i-f2', { answer: 'time' }]), await pg.evaluate(() => FAKE.posts));
    await pg.evaluate(() => { avClose() }); await mk({ mine: 'yes' }); await load(); rw = await row();
    t('回了想打：写「等回应 · 12:00 前」，对方那盏浅浅呼吸', /\bwait\b/.test(rw.cls) && rw.t.includes('等回应 · 12:00 前') && rw.a2 === 'av-far', rw);
    await pg.evaluate(() => { FAKE.state.intro = null }); await load(); rw = await row();
    t('没成：第二盏灯慢慢熄掉，不配文字', /met-gone/.test(rw.cls) && rw.a2 === 'av-out' && rw.t.includes('已留') && !/没约上|对方/.test(rw.t), rw);
    await pg.evaluate(() => { AV.goneAt = null }); await load(); rw = await row(); t('熄过一次：之后只有一盏灯', rw.dots === 1 && !/met-gone/.test(rw.cls), rw);
    await pg.evaluate(() => { FAKE.state.paused = true }); await load();
    t('暂停：卡里轻轻说明，给「继续」', /最近两次引荐没回应，匹配先停一下继续/.test(await txt('.av-day') || ''), await txt('.av-day'));
    await pg.evaluate(() => { FAKE.log.length = 0; document.querySelector('.av-day [data-av="resume"]').click() }); await pg.settle(600);
    t('继续：重新保存一次时间', await pg.evaluate(() => FAKE.log.length === 1 && FAKE.log[0].length === 1));
    await pg.evaluate(() => { FAKE.state.paused = false }); await mk({ mine: 'yes', game_id: 'g-f2' }); await load();
    await pg.evaluate(() => avOpenSheet('done')); await pg.settle(300);
    t('约好：两盏灯合成网球', await pg.evaluate(() => !!document.querySelector('#sheet.show .av-merge .av-ball') && getComputedStyle(document.querySelector('.av-merge .av-ball')).animationName === 'av-pop' && /已约好/.test(document.querySelector('#sheet.show .av-sheet').textContent)));
    await pg.emulateMedia({ reducedMotion: 'reduce' });
    t('减少动态效果：直接是最后一帧（缝线画好、没有两盏灯）', await pg.evaluate(() => getComputedStyle(document.querySelector('.av-ball path')).strokeDashoffset === '0px' && getComputedStyle(document.querySelector('.av-merge .l')).display === 'none'));
    await pg.emulateMedia({ reducedMotion: 'no-preference' });
    await pg.evaluate(() => { avClose(); FAKE.state.intro = null; FAKE.state.slots = []; localStorage.removeItem('nbq_avail') }); await pg.settle(300);

    // —— 失望之后（F3）：满了 / 没排上 / 取消了，返回后问那一天的时段 ——
    await pg.evaluate(() => { const f0 = aviFacts; aviFacts = n => ({ ...f0(n), hour: 12, acctAge: 1e12, otherPrompt: false }); FAKE.state.slots = []; FAKE.state.intro = null; localStorage.removeItem('nbq_avail') }); await load();   // 白天、老账号、没亮灯：只看这一条规则
    const mg = await pg.evaluate(() => { const g = GAMES.find(x => +new Date(x.starts_at) > +NOW && x.host_id !== ME.id && avOff(avIso(new Date(x.starts_at))) >= 1 && avDayParts(avOff(avIso(new Date(x.starts_at)))).length);
      return g && { id: g.id, o: avOff(avIso(new Date(g.starts_at))), p: nbqAvailPartOf(avHour(new Date(g.starts_at))) } });
    t('有一场可以拿来测的局', !!mg, mg);
    const sheet = () => txt('#sheet.show .av-sheet[data-sheet="miss"]');
    await pg.evaluate(id => { window.MEND = []; const e0 = avMissEnd; avMissEnd = d => { MEND.push(new Error('end').stack.split('\n').slice(1, 6).join(' | ')); return e0(d) }; avMeetSpot = () => 'full:' + id; avMeetTry('full:' + id) }, mg.id); await pg.settle(500);
    let ms = await sheet();
    const why = await pg.evaluate(id => { const g = GAMES.find(x => x.id === id); return { d: nbqAvailInvite('miss', avMissFacts(g), aviMem(), Date.now()), cov: avCovered(), take: typeof nbqPromptTake === 'function' } }, mg.id);
    t('失望之后：问那一天，不再是三个预设', !!ms && /你还有哪段有空？/.test(ms) && /(这场满了|这场没排上|那场取消了)。/.test(ms) && !(await pg.$('#sheet.show .av-opt')) && !/还有一种遇见方式/.test(ms), { ms, why });
    if (!ms) throw new Error('失望浮层没出来 ' + JSON.stringify(why));
    { const me = await pg.evaluate(() => ({ miss: !!AV.miss, sheet: AV.sheet, end: MEND })); if (!me.miss) throw new Error('AV.miss 被清掉 ' + JSON.stringify(me)) }
    t('失望之后：列的是那一天能选的时段', await pg.evaluate(o => document.querySelectorAll('#sheet.show .av-sheet[data-sheet="miss"] .av-row').length === avDayParts(o).length, mg.o));
    t('失望之后：那场所在的一段排第一、灯微微亮一下，不替他点亮', await pg.evaluate(p => { const r = document.querySelector('#sheet.show [data-sheet="miss"] .av-row'); if (!avDayParts(AV.miss.o).includes(p)) return !document.querySelector('.av-hint');
      return !!r && r.classList.contains('av-hint') && !r.classList.contains('on') && nbqAvailUnkey(r.dataset.k).part === p && getComputedStyle(r.querySelector('.av-dot')).animationName === 'av-hint' }, mg.p));
    t('失望之后：记下出现', await pg.evaluate(() => (aviMem().at || 0) > 0));
    for (const [st, want] of [['full', '这场满了。'], ['rejected', '这场没排上。'], ['cancelled', '那场取消了。']]) {
      await pg.evaluate(st => { AV.miss.st = st; avRedraw() }, st); t(`失望之后：${want}`, (await sheet() || '').includes(want), await sheet()) }
    await pg.evaluate(() => { FAKE.log.length = 0; document.querySelector('#sheet.show [data-sheet="miss"] .av-row').click() }); await pg.settle(600);
    ms = await sheet();
    t('点亮一格：当场存，底部换成已留和回到球局', await pg.evaluate(() => FAKE.log.length === 1 && FAKE.log[0].length === 1) && /已留 .*只有你自己看得到/.test(ms) && /回到球局/.test(ms) && !/先不用/.test(ms), ms);
    await pg.evaluate(() => document.querySelector('#sheet.show [data-av="missDone"]').click()); await pg.settle(400);
    t('回到球局：关掉，不记关掉', !(await sheet()) && await pg.evaluate(() => !(aviMem().closes > 0)));
    // 那一天已经亮着：不追问
    await pg.evaluate(() => { localStorage.removeItem('nbq_avail') }); await load();
    await pg.evaluate(id => avMissTry(id), mg.id); await pg.settle(400);
    t('那一天已亮着灯：不出', !(await sheet()));
    // 没亮：出一次，「先不用」关掉后 7 天内不再出
    await pg.evaluate(() => { FAKE.state.slots = []; localStorage.removeItem('nbq_avail') }); await load();
    await pg.evaluate(id => avMissTry(id), mg.id); await pg.settle(400);
    t('没亮：出', !!(await sheet()));
    await pg.evaluate(() => document.querySelector('#sheet.show [data-av="missNo"]').click()); await pg.settle(400);
    t('先不用：关掉、记一次关掉', !(await sheet()) && await pg.evaluate(() => aviMem().closes === 1));
    await pg.evaluate(id => avMissTry(id), mg.id); await pg.settle(400);
    t('刚关掉：这次不再出', !(await sheet()));
    // × 关掉也算
    await pg.evaluate(() => { localStorage.removeItem('nbq_avail') });
    await pg.evaluate(id => avMissTry(id), mg.id); await pg.settle(400);
    await pg.evaluate(() => closeSheet()); await pg.settle(400);
    t('× / 下滑关掉：也记一次关掉', await pg.evaluate(() => aviMem().closes === 1 && !AV.miss));
    await pg.emulateMedia({ reducedMotion: 'reduce' });
    await pg.evaluate(() => { localStorage.removeItem('nbq_avail') }); await pg.evaluate(id => avMissTry(id), mg.id); await pg.settle(400);
    t('减少动态效果：那盏灯不闪', await pg.evaluate(() => { const d = document.querySelector('#sheet.show .av-hint .av-dot'); return !d || getComputedStyle(d).animationName === 'none' }));
    await pg.emulateMedia({ reducedMotion: 'no-preference' });
    await pg.evaluate(() => { closeSheet(); FAKE.state.slots = []; localStorage.removeItem('nbq_avail') }); await pg.settle(300);

    // —— 当场配上：灯亮稳了再揭晓 ——
    await pg.evaluate(() => { const other = Object.keys(USERS).find(x => x !== ME.id); FAKE.state.slots = []; FAKE.match = { id: 'i-day', day: avDay(2), part: 2, starts_at: new Date(+dayAt(2, '14:00')).toISOString(), game_id: null, mine: null, area: 'Glen Iris', courts: [], other: { id: other, nickname: '阿明', utr: 5.5 } }; UI.day = 2; localStorage.removeItem('nbq_avail') });
    await load();
    await tap(await pg.evaluate(() => nbqAvailKey(avDay(2), 2)));
    t('配上：不马上弹', !(await pg.$('#sheet.show .av-sheet')));
    await pg.settle(1400);
    t('配上：约 1.2 秒后揭晓', /有人也空着/.test(await txt('#sheet.show .av-sheet') || ''), await txt('#sheet.show'));

    // 新加的动画名不能和已有的撞（撞名后写的会盖掉前面的：揭晓 / 等回应两格的 av-breathe 曾被盖掉）
    t('留个时间的动画名都不重名', await pg.evaluate(() => { const n = {}; for (const sh of document.styleSheets) { let rs; try { rs = sh.cssRules } catch (_) { continue } for (const r of rs) if (r.type === 7 && /^av-/.test(r.name)) n[r.name] = (n[r.name] || 0) + 1 } return Object.values(n).every(v => v === 1) && n['av-breathe'] === 1 }));
    t('页面没有报错', !errs.length, errs.slice(0, 4));
    await b.close();

    // —— 动效留档：出现和点亮两段逐帧截图（暂停所有动画、按毫秒拨到那一帧），放进报告目录，评审动效用（CI 报告里可下载）——
    ({ b, pg, errs, load, txt, tap } = await open(true, 2));
    const out = path.join(__dirname, '..', 'reports', 'avail_day_frames'); fs.mkdirSync(out, { recursive: true });
    const at = ms => pg.evaluate(ms => document.getAnimations().forEach(a => { a.pause(); a.currentTime = ms }), ms);
    const shot = async (name, ms) => { await at(ms); await pg.waitForTimeout(30); await pg.screenshot({ path: path.join(out, name + '.png') }) };
    await pg.evaluate(() => { UI.day = 0; AV.woke = 0; localStorage.removeItem('nbq_avail'); FAKE.state.slots = []; FAKE.match = null; FAKE.peers = [{ day: avDay(0), part: 2 }]; window.scrollTo(0, 0) });
    await pg.evaluate(async () => { AV.at = 0; await avLoad(true); await avPeersLoad() });
    await pg.evaluate(() => { AV.woke = 0; render(); void document.body.offsetHeight; document.getAnimations().forEach(a => a.pause()) });
    for (let ms = 0; ms <= 2800; ms += 40) await shot('a_' + String(ms).padStart(4, '0'), ms);
    await pg.evaluate(() => document.getAnimations().forEach(a => { try { a.finish() } catch (_) { a.play() } })); await pg.settle(300);
    const kt = await pg.evaluate(() => { const r = document.querySelectorAll('.av-day .av-row')[1]; return r && r.dataset.k });
    if (kt) {
      await pg.evaluate(k => { const r = document.querySelector(`.av-row[data-k="${k}"]`); r.click(); void getComputedStyle(r, '::before').clipPath; void document.body.offsetHeight; document.getAnimations().forEach(a => a.pause()) }, kt);
      for (let ms = 0; ms <= 720; ms += 40) await shot('b_' + String(ms).padStart(4, '0'), ms);
      await pg.evaluate(() => document.getAnimations().forEach(a => { try { a.finish() } catch (_) { a.play() } })); await pg.settle(300); await pg.screenshot({ path: path.join(out, 'b_9999.png') });
    }
    t('动效留档：两段帧都存下', fs.readdirSync(out).filter(f => f.endsWith('.png')).length >= 40, fs.readdirSync(out).length);
    await b.close();
  } catch (e) { t('脚本异常', false, e.message) }
  console.log(`avail_day: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})();
