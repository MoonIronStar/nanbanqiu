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
  const open = async (n, size) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(e.message));
    const { S } = await M.install(pg, { DIR, data: { posts: Array.from({ length: n }, (_, i) => post(i + 1)), replies: {}, venues, profiles: base.profiles } }); S.pageSize = size;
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

  T('没有页面报错', !errs.length, errs);
  await b.close(); console.log(`side_paging: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
