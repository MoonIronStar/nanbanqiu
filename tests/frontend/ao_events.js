// 一起看澳网埋点（0618）：打开 via、换位置记 ao_view、关注 / 我要去 / 投票结果带 ok 和 reason、不记内容、看球页 screen 独立。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
const aoSrv = require('../lib/ao_srv.js');
let pass = 0, fail = 0;
const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const NOW = new Date('2027-01-05T10:00:00+11:00');
const DOC = { event: { id: 'ao27', start: '2027-01-11', mainStart: '2027-01-17', end: '2027-01-31' },
  players: [{ key: 'zhe', name: '郑钦文', short: '郑' }, { key: 'sin', name: '辛纳', short: '辛' }],
  sessions: [{ key: '2027-01-18:d', stage: '第一轮', dayTime: '11:00' }],
  slots: [{ player: 'zhe', sure: 'confirmed', dates: ['2027-01-18'] }, { player: 'sin', dates: ['2027-01-19'] }],
  matches: [], cards: [], polls: [], places: [], guide: [] };
(async () => {
  const b = await chromium.launch({}); const errs = [];
  for (const f of ['PWA', 'Web']) {
    const W = f === 'Web', HTML = fs.readFileSync(path.join(DIR, '南伴球_' + f + '.html')), SH = W ? '#modal' : '#sheet';
    const ctx = await b.newContext({ viewport: { width: W ? 1360 : 390, height: 844 } });
    await ctx.addInitScript(t => { Date.now = () => t }, NOW.getTime());
    await ctx.addInitScript(() => localStorage.setItem('nbq_ff_ao', '1'));
    await ctx.addInitScript(() => { window.AN_LOG = [] });
    const srv = await aoSrv(ctx);
    const open = async () => { const p = await ctx.newPage(); p.on('pageerror', x => errs.push(f + ' ' + x.message));
      await p.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: HTML }));
      await p.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await p.route('https://basemaps.cartocdn.com/**', r => r.abort()); await p.route('https://*.supabase.co/**', r => r.abort());
      await p.route('**/api/watch/content*', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ version: 1, doc: DOC }) }));
      await p.goto('https://nanbanqiu.test/#/ao'); await p.settle(900); await srv.use(p); return p };
    const dot = (p, d) => p.$eval('#aoDay [data-d="' + d + '"] .ao-dot', e => e.className).catch(() => null);
    const shut = async p => { await p.evaluate(W => W ? closeModal() : closeSheet(), W); await p.settle(400) };
    const btn = p => p.$eval(SH + ' .ao-follow', e => e.textContent + e.getAttribute('aria-pressed')).catch(() => null);

    const evs = (p, n) => p.evaluate(n => (window.AN_LOG || []).filter(e => e.ev === n).map(e => ({ ...e.props, scr: e.scr })), n);
    let p = await open();
    await p.evaluate(() => { ME = { id: 'u1' }; const _o = aoApi; aoApi = async (...a) => { const r = await _o(...a); aoTrackWrite(a[0], a[1], a[2], r); return r } });   // 测试桩换掉了 aoApi：补上埋点那层
    { const o = await evs(p, 'ao_open'); T(f + ' 直接打开 #/ao：记一次 ao_open via=link', o.length === 1 && o[0].via === 'link', o); }
    { const v = await evs(p, 'ao_view'); T(f + ' 首页记 ao_view page=home', v.length >= 1 && v[0].page === 'home', v); }
    await p.click('#aoPlayers [data-k="zhe"]'); await p.settle(300);
    await p.click(SH + ' .ao-follow'); await p.settle(400);
    { const o = await evs(p, 'ao_follow'); T(f + ' 关注成功：ao_follow ok、带球员键、不带别的', o.length === 1 && o[0].ok === true && o[0].player === 'zhe' && o[0].on === true && !('reason' in o[0]), o); }
    await shut(p);
    await p.evaluate(() => { const _o = aoApi; aoApi = async (m, pa, b) => { const r = { ok: false, code: 'db_unavailable' }; aoTrackWrite(m, pa, b, r); return r } });
    await p.click('#aoPlayers [data-k="zhe"]'); await p.settle(300); await p.click(SH + ' .ao-follow'); await p.settle(400); await shut(p);
    { const o = await evs(p, 'ao_follow'); T(f + ' 取消关注失败：ao_follow ok=false reason=db_unavailable on=false', o.length === 2 && o[1].ok === false && o[1].reason === 'db_unavailable' && o[1].on === false, o); }
    await p.evaluate(() => { aoApi = async (m, pa, b) => { const r = { ok: true, data: {} }; aoTrackWrite(m, pa, b, r); return r } });
    await p.click('#aoDay [data-d="2027-01-18"]'); await p.settle(200);
    await p.evaluate(() => { aoViewOpen('s', '2027-01-18:d') }); await p.settle(400);
    { const v = await evs(p, 'ao_view'); const l = v[v.length - 1]; T(f + ' 进场次页：ao_view page=session key=场次键', l && l.page === 'session' && l.key === '2027-01-18:d', v); }
    { const pv = await evs(p, 'page_view'); const l = pv[pv.length - 1]; T(f + ' 场次页 page_view 的 screen = ao_session', l && l.scr === 'ao_session', pv); }
    await p.evaluate(() => aoAttend('2027-01-18:d', true)); await p.settle(300);
    { const o = await evs(p, 'ao_attend'); T(f + ' 我要去：ao_attend 带场次键 ok', o.length === 1 && o[0].session === '2027-01-18:d' && o[0].ok === true, o); }
    await p.evaluate(() => aoApi('POST', '/api/watch/posts', { text: '这是帖子正文不应出现', session: '2027-01-18:d', meet: { at: 1, place: 'x', capacity: 3 } })); await p.settle(200);
    { const o = await evs(p, 'ao_post_submit'); T(f + ' 发帖：只记 kind/where/ok，不含正文', o.length === 1 && o[0].kind === 'meet' && o[0].where === 'session' && !JSON.stringify(o).includes('正文'), o); }
    await p.evaluate(() => aoApi('PUT', '/api/watch/vote', { poll: 'p1', choice: 2 })); await p.evaluate(() => aoApi('POST', '/api/watch/posts', { wall: true, text: '' })); await p.settle(200);
    { const v = (await evs(p, 'ao_vote')).pop(), w = (await evs(p, 'ao_post_submit')).pop(); T(f + ' 投票不带选项；墙帖 kind=wall', v && v.poll === 'p1' && !('choice' in v) && w.kind === 'wall', [v, w]); }
    await p.evaluate(() => history.back()); await p.settle(400);
    await p.evaluate(() => aoDrop()); await p.settle(300);
    await p.evaluate(() => { location.hash = '#/ao'; aoSync() }); await p.settle(300);
    { const o = await evs(p, 'ao_open'); T(f + ' 退出后再进：再记一次 ao_open', o.length === 2, o); }
    // 现场墙（开关打开时）：切到「现场」记 page=wall，大图 / 放映各记一次；送球记 ao_wall_ball，不带照片号
    await ctx.addInitScript(() => localStorage.setItem('nbq_ff_ao_wall', '1'));
    const WP = { id: '00000000-0000-4000-8000-000000000001', user_id: 'u2', body: '', balls: 0, replies: 0, publish_at: new Date(NOW.getTime() - 60e3).toISOString(), photos: [{ t: 'https://img.test/1', url: 'https://img.test/1', w: 800, h: 1000 }] };
    await ctx.route('**/api/watch/wall**', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(r.request().url().includes('/head') ? { v: '1', today: 1 } : { posts: [WP], next: null, profiles: {} }) }));
    await ctx.route('https://img.test/**', r => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="10"/>' }));
    const q = await open();
    await q.click('.aow-seg [data-k="live"]'); await q.settle(600);
    const vw = async () => ({ all: (await evs(q, 'ao_view')).map(e => e.page), hash: await q.evaluate(() => location.hash), tab: await q.evaluate(() => AOW.tab) });
    { const v = (await evs(q, 'ao_view')).pop(); T(f + ' 现场墙：切到「现场」记 ao_view page=wall', v && v.page === 'wall', await vw()); }
    // 大图 / 放映：这份桩没给墙里的照片，打开后会自己退回 #/ao（下面也核对退回时记回 wall）
    await q.evaluate(id => aowOpen('#/ao/i/' + id), WP.id); await q.settle(500);
    { const a = (await vw()).all; T(f + ' 现场墙：开大图记 page=wall_photo，退回墙再记 wall', a.slice(-2).join() === 'wall_photo,wall', await vw()); }
    await q.evaluate(() => { location.hash = '#/ao/play' }); await q.settle(500);
    { const a = (await vw()).all; T(f + ' 现场墙：放映记 page=wall_play', a.includes('wall_play'), await vw()); }
    await q.evaluate(id => { aoApi = async (m, pa, b) => { const r = { ok: true, data: {} }; aoTrackWrite(m, pa, b, r); return r }; return aoApi('PUT', '/api/sideline/posts/' + id + '/ball') }, WP.id); await q.settle(200);
    { const o = await evs(q, 'ao_wall_ball'); T(f + ' 送球：ao_wall_ball on=true ok，不带照片号', o.length === 1 && o[0].on === true && o[0].ok === true && !JSON.stringify(o).includes(WP.id), o); }
    await ctx.close();
  }
  T('没有页面报错', !errs.length, errs);
  await b.close(); console.log(`\nao_events: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
