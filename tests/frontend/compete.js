// 比赛页（ADR 0041，0660 规则 / 0661 外壳 / 0662 内容 / 0663 入口 / 0664 两端）：真实模式 + 假的 /compete.json，手机和电脑各走一遍。数据是虚构的，日期围着测试时钟 2026-10-14。
// 要证明的事：① 开关关 / 后台熄灭 = 没入口、没页面、不取数据；② 五块都在，缺的行不留空；③ 过期的值消失、快过期的注明、俱乐部交队不写成报名；
// ④ 详情、返回、直接打开链接；⑤ 筛选；⑥ 读不到能重试；⑦ 小卡关一次不再出现、「我的」一行还在；⑧ 换天重算；⑨ 没有脚本错误、没有横向溢出。
const { chromium } = require('playwright'); const M = require('../lib/side_net_mock.js'); const path = require('path');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x).slice(0, 500))) };
const f = (v, on = '2026-10-10', by = 'p') => ({ v, on, by });
const DOC = () => ({ v: 1,
  types: [
    { id: 'flex', name: '灵活联赛', en: 'Flex League', link: 'https://a.example.org/flex', facts: { team: f('solo'), clock: f('self'), solo: f('能，自己报', '2026-10-10', 'h'), when: f('全年多季'), cost: f('每季 $30 起', '2026-10-10', 'h'), fit: f('时间不固定的人', '2026-10-10', 'c'), how: f(['自己约对手']), months: f([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) } },
    { id: 'association', name: '协会联赛', en: 'Association Competition', link: 'https://a.example.org/assoc', facts: { team: f('club'), clock: f('weekly'), when: f('周末下午'), months: f([10, 11, 12, 1, 2, 3]), cost: f('早就过期的价钱', '2026-01-01', 'h') } },
    { id: 'tournament', name: '公开赛', en: 'Tournament', link: 'https://a.example.org/t', facts: { fit: f('想打淘汰赛的人', '2026-10-10', 'c') } }],
  terms: [{ id: 'ladder', name: 'Ladder', facts: { text: f('积分榜<b>x</b>', '2026-10-10', 'c') } }, { id: 'utr', name: 'UTR', identity: true, facts: { text: f('水平评分') } }],
  organisers: [{ id: 'o1', name: 'Demo East Tennis', area: 'east', link: 'https://a.example.org/' }, { id: 'o2', name: 'Demo City Club', area: 'inner', link: 'https://b.example.org/' }],
  competitions: [
    { id: 'c1', type: 'association', organiser: 'o1', name: '演示周末赛', link: 'https://a.example.org/c1', facts: { running: f('on', '2026-10-10', 'h'), entry: f('club', '2026-10-10', 'h'), days: f(['sat'], '2026-10-10', 'h'), fee: f({ min: 55, max: 70, per: 'team' }, '2026-10-10', 'h') } },
    { id: 'c2', type: 'flex', organiser: 'o2', name: '演示灵活赛', link: 'https://b.example.org/c2', facts: { running: f('on', '2026-06-10'), entry: f('solo', '2026-06-10'), days: f(['tue', 'thu'], '2026-06-10') } },
    { id: 'c3', type: 'flex', organiser: 'o2', name: '早过期的比赛', link: 'https://b.example.org/c3', facts: { running: f('on', '2026-01-10') } },
    { id: 'c4', type: 'flex', organiser: 'o2', name: '往年月份的比赛', link: 'https://b.example.org/c4', facts: { running: f('on'), entry_months: f([2, 3]) } }],
  seasons: [{ id: 's1', competition: 'c1', name: '2026 夏季', facts: { starts: f('2026-11-07', '2026-10-10', 'h') }, windows: [{ kind: 'entry', audience: 'club', facts: { opens: f('2026-10-01', '2026-10-10', 'h'), closes: f('2026-10-16', '2026-10-10', 'h') } }] }, { id: 's0', competition: 'c1', name: '已开打的一季', facts: { starts: f('2026-10-01', '2026-10-10', 'h') }, windows: [] }] });
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] }), errs = [];
  const open = async ({ web, url = '/#/', flag = '1', off = null, user = null, fails = 0, doc = DOC() }) => {
    const ctx = await b.newContext(web ? { viewport: { width: 1440, height: 900 } } : { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await ctx.addInitScript(a => { localStorage.setItem('nbq_ff_avail', '0'); if (a.flag !== null && !localStorage.getItem('nbq_ff_compete')) localStorage.setItem('nbq_ff_compete', a.flag); localStorage.setItem('nbq_ff_social', '1'); if (a.off) localStorage.setItem('nbq_off', JSON.stringify(a.off)) }, { flag, off });
    const pg = await ctx.newPage(), S = { n: 0, fails }; pg.on('pageerror', e => errs.push((web ? 'Web ' : 'PWA ') + e.message));
    const html = web ? '南伴球_Web.html' : '南伴球_PWA.html'; await M.install(pg, { DIR, html, ...(user ? { user } : {}) });
    await pg.route('https://nanbanqiu.app/compete.json', r => { S.n++; if (S.fails > 0) { S.fails--; return r.fulfill({ status: 200, contentType: 'text/html', body: '<html>首页</html>' }) } return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(doc) }) });
    await pg.goto('https://nanbanqiu.app' + url); await pg.settle(900); return { pg, ctx, S } };
  const E = (pg, fn, a) => pg.evaluate(fn, a), wait = (pg, fn, a) => pg.waitForFunction(fn, a, { timeout: 8000, polling: 50 }).then(() => true, () => false);
  const shown = pg => E(pg, () => { const e = document.getElementById('cpPage'); return !!(e && !e.hidden && e.offsetHeight > 200) }), text = pg => E(pg, () => document.getElementById('cpPage').innerText), ready = pg => wait(pg, () => !!document.querySelector('#cpPage .cp-in'));
  const clean = pg => E(pg, () => { LOC.asked = true; try { closeSheet() } catch (_) { } try { closeModal() } catch (_) { } });
  for (const web of [false, true]) {
    const P = web ? 'Web ' : 'PWA ';
    for (const [n, o] of [['开关关', { flag: '0' }], ['正式站不设开关（默认关）', { flag: null }], ['后台 off_compete 熄灭', { off: ['off_compete'] }]]) {
      const { pg, ctx, S } = await open({ web, url: '/#/compete', ...o });
      T(P + n + '：没有页面、没有入口、不取数据', await E(pg, () => !document.querySelector('#cpPage,.cp-entry,[data-cp]')) && S.n === 0, S.n); await ctx.close() }

    const { pg, ctx, S } = await open({ web }); await clean(pg); await pg.settle(300);
    T(P + '没打开前不取数据', S.n === 0, S.n);
    await pg.click('.cp-entry [data-cp="open"]'); await ready(pg); let t = await text(pg);
    T(P + '从发现页小卡进来：地址 #/compete，五块都在', await shown(pg) && /#\/compete$/.test(pg.url()) && ['一张图看懂', '六类比赛', '一年的节奏', '墨尔本有哪些', '名词和身份'].every(x => t.includes(x)), t);
    const map = await E(pg, () => [...document.querySelectorAll('.cp-map tbody tr')].map(r => r.innerText.replace(/\s+/g, ' ').trim()));
    T(P + '一张图：两类各在一格，没有的一行不出，没核对的写在下面', map.length === 2 && /时间自己约 灵活联赛/.test(map[0]) && /打一季 协会联赛/.test(map[1]) && /还在核对：公开赛/.test(t), map);
    const cards = await E(pg, () => [...document.querySelectorAll('.cp-card')].map(r => r.innerText.replace(/\s+/g, ' ')));
    T(P + '卡片：过期的价钱不显示，也不留空行；整块注明还在核对', cards.length === 3 && /每季 \$30 起/.test(cards[0]) && !/过期|大概多少钱/.test(cards[1]) && !/一个人能报吗/.test(cards[2]) && /没写出来的还在核对，以官方页面为准/.test(t) && !/undefined|null|NaN/.test(t), cards);
    const list = () => E(pg, () => [...document.querySelectorAll('.cp-comp')].map(r => r.innerText.replace(/\s+/g, ' ')));
    let L = await list();
    T(P + '名录：过期的整条不出；人看过的写「核对」，程序读的写「从官网读取」', L.length === 3 && !L.join().includes('早过期') && /10 月 10 日核对/.test(L[0]) && /6 月 10 日从官网读取/.test(L[1]), L);
    T(P + '快过期的注明「可能有变」，新的不注', /可能有变/.test(L[1]) && !/可能有变/.test(L[0]), L);
    T(P + '俱乐部交队不写成报名截止；要先找俱乐部；费用带单位', /10 月 16 日 2?0?2?6?.*俱乐部交队截止 · 快到了/.test(L[0]) && /要先找俱乐部/.test(L[0]) && /\$55–70 \/ 队/.test(L[0]) && !/报名截止|已开打的一季/.test(L[0]), L[0]);
    T(P + '没有今年日期的：只说往年月份，不说没公布', /往年约 2–3 月报名/.test(L[2]) && !/未公布|没公布/.test(t), L[2]);
    T(P + '官方链接在新窗口打开、不带来路', await E(pg, () => [...document.querySelectorAll('#cpPage a')].length > 2 && [...document.querySelectorAll('#cpPage a')].every(a => a.target === '_blank' && /noopener/.test(a.rel) && /^https:/.test(a.href))));
    T(P + '页脚写明非官方；数据里的标签当文字', /非官方整理，以主办方为准/.test(t) && await E(pg, () => !document.querySelector('.cp-terms p b')));
    T(P + '没有横向溢出；按钮够 44 高', await E(pg, () => { const q = document.querySelector('.cp-body'); return q.scrollWidth <= q.clientWidth && [...document.querySelectorAll('#cpPage button,#cpPage summary')].every(x => x.offsetHeight >= 44) }), await E(pg, () => [...document.querySelectorAll('#cpPage button,#cpPage summary')].filter(x => x.offsetHeight < 44).map(x => x.outerHTML.slice(0, 90))));
    await pg.click('.cp-fl [data-k="day"][data-v="sat"]'); await pg.settle(200); L = await list();
    T(P + '按星期筛：只剩周六的', L.length === 1 && /演示周末赛/.test(L[0]) && await E(pg, () => document.querySelector('[data-k="day"][data-v="sat"]').getAttribute('aria-pressed') === 'true'), L);
    await pg.click('.cp-fl [data-k="area"][data-v="inner"]'); await pg.settle(200);
    T(P + '两个条件对不上：说清楚，不是空白', (await list()).length === 0 && /这个条件下还没有/.test(await text(pg)));
    await pg.click('.cp-fl [data-k="area"][data-v="inner"]'); await pg.click('.cp-fl [data-k="day"][data-v="sat"]'); await pg.settle(200); T(P + '再点一次取消', (await list()).length === 3);
    // 详情与返回
    await E(pg, () => { document.querySelector('.cp-body').scrollTop = 400 }); const y = await E(pg, () => document.querySelector('.cp-body').scrollTop);
    await E(pg, () => document.querySelector('.cp-card[data-v="flex"]').click()); await pg.settle(300); t = await text(pg);
    T(P + '详情：标题、怎么打、这一类的比赛，从头看起', /#\/compete\/flex$/.test(pg.url()) && /怎么打/.test(t) && /演示灵活赛/.test(t) && !/演示周末赛/.test(t) && await E(pg, () => document.querySelector('.cp-body').scrollTop === 0), t);
    await pg.click('[data-cp="back"]'); await wait(pg, () => location.hash === '#/compete'); await pg.settle(200);
    T(P + '返回：回到名录刚才的位置', await shown(pg) && Math.abs(await E(pg, () => document.querySelector('.cp-body').scrollTop) - y) < 3, y);
    await pg.click('[data-a="contact"] >> visible=true >> nth=-1'); await pg.settle(400);
    T(P + '「告诉我们」弹出联系方式，盖在页面上面', await E(pg, w => { const e = document.querySelector(w ? '#modal' : '#sheet'), r = e.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(r.height, 300) / 2); return r.height > 50 && !!h && e.contains(h) }, web));
    await pg.keyboard.press('Escape'); await clean(pg); await pg.settle(400);
    T(P + '关弹层不连带关页面', await shown(pg));
    // 换天：截止过了就不再出现
    await E(pg, () => { const n = Date.now.bind(Date); Date.now = () => n() + 4 * 864e5; document.dispatchEvent(new Event('visibilitychange')) }); await pg.settle(400); L = await list();
    T(P + '放到 10 月 18 日再看：过了的截止日没了，开赛日还在', !/俱乐部交队截止/.test(L[0]) && /11 月 7 日/.test(L[0]), L[0]);
    await pg.click('[data-cp="back"]'); await wait(pg, () => document.getElementById('cpPage').hidden); T(P + '再返回：回到发现页', !(await shown(pg)) && !/compete/.test(pg.url()), pg.url());
    await pg.click('.cp-entry [data-cp="hide"]'); await pg.reload(); await pg.settle(800); T(P + '小卡关掉：刷新也不再出现', await E(pg, () => !document.querySelector('.cp-entry')));
    await ctx.close();
    // 直接打开链接 + 第一次读不到（站点把首页当成了数据）
    { const { pg, ctx } = await open({ web, url: '/#/compete/association', fails: 1 }); await wait(pg, () => !!document.querySelector('[data-cp="retry"]'));
      T(P + '读不到：说没加载出来，给重试', await shown(pg) && /没加载出来/.test(await text(pg)));
      T(P + '直接打开链接：没有被别的弹层盖住', await E(pg, () => !document.querySelector('.sheet.show,.mbg.show')));
      await pg.click('[data-cp="retry"]'); await ready(pg); T(P + '重试后是协会联赛的详情', /协会联赛/.test(await text(pg)) && /演示周末赛/.test(await text(pg)));
      await pg.click('[data-cp="back"]'); await pg.settle(300); T(P + '没有上一页时返回：先到名录', await shown(pg) && /#\/compete$/.test(pg.url()), pg.url());
      await pg.keyboard.press('Escape'); await pg.settle(300); T(P + '再返回：到首页，不离开网站', !(await shown(pg)) && /nanbanqiu\.app\/#\/$/.test(pg.url()), pg.url()); await ctx.close() }
    { const { pg, ctx } = await open({ web, url: '/#/compete/nosuch', doc: { v: 1, types: [], terms: [], organisers: [], competitions: [], seasons: [] } }); await ready(pg); t = await text(pg);
      T(P + '没这一类、数据全空：页面照样成立', /还在逐家核对/.test(t) && /墨尔本有哪些/.test(t) && /非官方整理/.test(t) && !/一张图看懂|一年的节奏/.test(t), t); await ctx.close() }
    { const { pg, ctx } = await open({ web }); await M.signIn(pg); await clean(pg); await E(pg, w => { w ? toggleUmenu() : go('me') }, web); await pg.settle(500);
      const sel = (web ? '#umenu' : '#meBody') + ' [data-cp="open"]', n = await E(pg, q => document.querySelectorAll(q).length, sel);
      if (n) await pg.click(sel); await ready(pg); T(P + '登录后「我的」里有一行（只有一行），点开就是比赛页', n === 1 && await shown(pg) && await E(pg, () => !document.querySelector('.umenu.show')), n); await ctx.close() }
  }
  T('没有脚本错误', errs.length === 0, errs); await b.close(); console.log(`\ncompete: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0) })();
