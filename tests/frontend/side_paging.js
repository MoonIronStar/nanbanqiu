// 场边翻页（取消 24 小时时效，20261208）：滚到底接着读；新一批只接在下面、看过的不挪；失败可重试；到底有说明；
// 按球场看时能取到首页还没翻到的帖，而且不打乱首页顺序；轮询不删已翻出的；数据少时一个多余请求都不发。
const { chromium } = require('playwright'); const { SB_FIXTURE_JS } = require('../lib/side_fixture.js'); const M = require('../lib/side_net_mock.js'); const path = require('path');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const u = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, V1 = M.U('1');
const post = n => ({ id: u(n), user_id: M.U('b'), city: 'melb', body: '帖子' + n, topic_id: null, floor: 0, venue_id: [3, 125, 128].includes(n) ? V1 : null, photo_count: 0, photos: [], tone: '', replies_open: true, publish_at: new Date(M.NOW - n * 5 * 60e3).toISOString(), balls: n % 7, replies: 0, mine: false, my_ball: false });
const base = M.fixtureToApi(SB_FIXTURE_JS), venues = [{ id: V1, name: 'Kooyong Lawn Tennis Club', short_name: 'Kooyong', suburb: 'Kooyong', surfaces: ['grass'], courts: 4, lights: true, indoor: false, booking_url: null, lat: -37.84, lng: 145.03 }];

(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const errs = [];
  const open = async (n, size, mk = post) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message));
    const { S } = await M.install(pg, { DIR, data: { posts: Array.from({ length: n }, (_, i) => mk(i + 1)), replies: {}, venues, profiles: base.profiles } }); S.pageSize = size;
    await M.signIn(pg); await pg.click('#tabbar [data-tab="side"]'); await pg.waitForTimeout(2500);
    const q = f => pg.evaluate(new Function(`const r=document.querySelector('#sbHost').shadowRoot;return (${f})(r)`));
    const ids = () => q(`r=>[...r.querySelectorAll('.home [data-s] [data-ln], .home .scroll > div [data-ln]')].map(e=>e.dataset.ln).filter((x,i,a)=>a.indexOf(x)===i)`);
    const bottom = async () => { await q(`r=>{const s=r.querySelector('.home .scroll');s.scrollTop=s.scrollHeight}`); await pg.waitForTimeout(900) };
    const foot = () => q(`r=>{const e=r.querySelector('.home .sbpg');return e?e.textContent:null}`);
    return { ctx, pg, S, q, ids, bottom, foot };
  };

  let a = await open(4, 20);
  T('数据少：只读一页、底部什么都不加', a.S.feedQ.length === 1 && await a.foot() === null, [a.S.feedQ, await a.foot()]); await a.ctx.close();

  a = await open(130, 20);
  const first = await a.ids();
  T('开场读到 5 页 = 100 条', first.length === 100 && a.S.feedQ.length === 5, [first.length, a.S.feedQ.length]);
  a.S.failMore = true; await a.bottom();
  T('读下一页失败：底部给重试，已有的还在', (await a.foot() || '').includes('重试') && (await a.ids()).length === 100, await a.foot());
  const n0 = a.S.feedQ.length; await a.pg.waitForTimeout(1200);
  T('失败后不自己反复打接口', a.S.feedQ.length === n0, [n0, a.S.feedQ.length]);
  a.S.failMore = false; await a.q(`r=>r.querySelector('.home [data-pgre]').click()`); await a.pg.waitForTimeout(900);
  let now = await a.ids();
  T('重试后接上第 6 页，前 100 条原样原位', now.length === 120 && JSON.stringify(now.slice(0, 100)) === JSON.stringify(first), now.length);
  await a.bottom(); now = await a.ids();
  T('滚到底接上最后一页：130 条、不重复、写明没有更早的了', now.length === 130 && new Set(now).size === 130 && await a.foot() === '没有更早的了', [now.length, await a.foot()]);
  await a.pg.evaluate(() => { SBV.wasVis = false; SBV.lastPoll = 0 }); await a.pg.waitForTimeout(4000);
  T('轮询最新一页后，翻出来的老帖还在', (await a.ids()).length === 130, (await a.ids()).length); await a.ctx.close();

  a = await open(130, 20);
  await a.q(`r=>r.querySelector('.home [data-court]').click()`); await a.pg.waitForTimeout(1800);
  now = await a.ids();
  T('按球场看：首页还没翻到的第 125、128 条也出来了（带 venue 参数）', JSON.stringify(now) === JSON.stringify([u(3), u(125), u(128)]) && a.S.feedQ.some(s => s.includes('venue=')), [now, a.S.feedQ.slice(5)]);
  await a.q(`r=>r.querySelector('.home [data-fx]').click()`); await a.pg.waitForTimeout(1000);
  now = await a.ids();
  T('回到首页：单独取来的老帖不插进首页顺序', now.length === 100 && !now.includes(u(125)), [now.length, now.includes(u(125))]);
  await a.bottom(); await a.bottom(); now = await a.ids();
  T('首页翻到底后它们按正常位置出现', now.length === 130 && now.indexOf(u(125)) >= 120, [now.length, now.indexOf(u(125))]); await a.ctx.close();

  // 取消时效（界面）：很久以前的帖照常显示、能翻到；顶上只数今天的；球场页不再限 3 小时；发帖带 forever
  const days = n => { const x = post(n); if (n > 3) x.publish_at = new Date(M.NOW - (n - 3) * 3 * 864e5).toISOString(); return x };
  a = await open(50, 20, days);
  const head = () => a.q(`r=>r.querySelector('[data-cnt]').textContent`);
  T('开场只读一页（更早的滚到再读）', a.S.feedQ.length === 1 && (await a.ids()).length === 20, [a.S.feedQ.length, (await a.ids()).length]);
  T('顶上写「今天 N 条」只数 24 小时内的，不再说只公开 24 小时', /^今天 3 条$/.test((await head()).trim()), await head());
  T('页面里没有 24h 字样、卡片不按年龄变淡', await a.q(`r=>!r.querySelector('.hd').textContent.includes('24')&&[...r.querySelectorAll('.home [data-ln]')].every(e=>!(e.getAttribute('style')||'').includes('--a:'))`));
  await a.bottom(); await a.bottom(); await a.bottom();
  T('几个月前的帖能翻到', (await a.ids()).length === 50 && (await a.ids()).includes(u(50)), (await a.ids()).length);
  await a.ctx.close();
  a = await open(10, 20, days); await a.pg.locator('#sbHost [data-open]').first().click(); await a.pg.waitForTimeout(900);
  await a.pg.locator('#sbHost [data-ctext]').fill('长期的一条'); await a.pg.locator('#sbHost [data-cgo]').click(); await a.pg.waitForTimeout(1800);
  T('发帖请求带 forever: true', a.S.bodies['POST /api/sideline/posts']?.forever === true, a.S.bodies); await a.ctx.close();

  // 相册 = 我发过的全部（公开的也在）；只有别人看不到的标「仅自己」
  a = await open(5, 20); a.S.mine = [{ ...post(1), mine: true, status: 'visible', public: true, body: '公开的那条' }, { ...post(200), mine: true, status: 'visible', public: false, body: '过期的老帖' }];
  await a.pg.evaluate(() => SBV.api.album()); await a.pg.waitForTimeout(1200);
  const al = await a.q(`r=>[...r.querySelectorAll('.album .at')].map(e=>e.textContent)`);
  T('相册：公开的和只剩自己看得到的都在，只有后者标「仅自己」；没有「公开中」倒计时', al.length === 2 && al.some(x => x.includes('公开的那条') && !x.includes('仅自己')) && al.some(x => x.includes('过期的老帖') && x.includes('仅自己')) && !(await a.q(`r=>r.querySelector('.album').textContent`)).includes('小时'), al); await a.ctx.close();

  T('没有页面报错', !errs.length, errs);
  await b.close(); console.log(`side_paging: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
