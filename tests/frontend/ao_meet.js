// 一月看球约一起看表单（#1006 §9 #26）：场次页 / 球员圈入口、默认值、内容配置优先、发出去的形状、成功进详情、失败留字。接口一律 page.route 喂。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0;
const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const DOC = { event: { id: 'ao27', start: '2027-01-11', mainStart: '2027-01-17', end: '2027-01-31' }, players: [{ key: 'zqw', name: '郑钦文', short: '郑', color: '#B4472F' }], sessions: [{ key: '2027-01-18:d', dayTime: '11:00' }, { key: '2027-01-19:d', dayTime: '11:00' }, { key: '2027-01-20:d', dayTime: '11:00' }], slots: [{ player: 'zqw', sure: 'likely', dates: ['2027-01-19'] }] };
(async () => {
  const b = await chromium.launch({}), errs = [];
  for (const f of ['PWA', 'Web']) {
    const HTML = fs.readFileSync(path.join(DIR, '南伴球_' + f + '.html'));
    const ctx = await b.newContext({ viewport: { width: f === 'Web' ? 1360 : 320, height: 700 } });
    await ctx.addInitScript(() => localStorage.setItem('nbq_ff_ao', '1'));
    const p = await ctx.newPage(); p.on('pageerror', x => errs.push(f + ' ' + x.message));
    await p.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: HTML }));
    for (const h of ['cdnjs.cloudflare.com', 'basemaps.cartocdn.com', '*.supabase.co']) await p.route('https://' + h + '/**', r => r.abort());
    const json = o => r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
    await p.route('**/api/watch/content*', json({ version: 1, doc: DOC }));
    await p.route('**/api/watch/posts*', json({ posts: [], next: null, profiles: {} }));
    await p.route('**/api/watch/summary*', json({ going: {}, fans: {} }));
    await p.goto('https://nanbanqiu.test/#/ao'); await p.settle(900);
    await p.evaluate(() => { ME = { id: 'u1' }; AOM.uid = 'u1'; AOM.attend = ['2027-01-18:d']; window.__sent = []; window.__res = { ok: false, code: 'watch_meet_closed' };
      aoApi = async (m, path, b) => { if (m === 'POST') { window.__sent.push([path, b]); return window.__res } return { ok: true, data: { me: { follows: [], attends: ['2027-01-18:d'] } } } }; location.hash = '#/ao/s/2027-01-18:d' });
    await p.settle(600);
    await p.click('#aoView [data-ao="yue"]'); await p.settle(400);
    const sheet = () => p.innerText('.ao-ps');
    const on = () => p.$$eval('.ao-chips button.on', l => l.map(x => x.textContent));
    T(f + ' 场次页：不用选场次，默认中间时间、第一个地点、4 人', !/哪一场/.test(await sheet()) && JSON.stringify(await on()) === JSON.stringify(['10:45', 'Garden Square 入口', '4 人']), await on());
    T(f + ' 选项不撑宽', await p.evaluate(() => [...document.querySelectorAll('.ao-chips')].every(e => e.scrollWidth <= e.clientWidth + 1)));
    T(f + ' 没写字不能发', await p.$eval('[data-aop="pub"]', e => e.disabled));
    await p.fill('#aoText', '一起进场');
    await p.click('[data-aop="opt"][data-val="09:45"]'); await p.click('[data-aop="opt"][data-key="max"][data-val="0"]');
    await p.click('[data-aop="pub"]'); await p.settle(300);
    let s = await p.evaluate(() => window.__sent[0]);
    T(f + ' 发出去的形状；不限 = null', s[0] === '/api/watch/posts' && s[1].session === '2027-01-18:d' && s[1].meet.at === '09:45' && s[1].meet.place === 'Garden Square 入口' && s[1].meet.capacity === null, s);
    T(f + ' 失败：提示、字和选项留着', /取消或结束/.test(await p.innerText('#toast')) && (await p.inputValue('#aoText')) === '一起进场' && (await on())[0] === '09:45');
    await p.evaluate(() => { window.__res = { ok: true, data: { id: 'new1' } } });
    await p.click('[data-aop="pub"]'); await p.settle(600);
    T(f + ' 成功直接进详情', p.url().endsWith('#/ao/t/new1'), p.url());
    await p.evaluate(() => { AO.doc.meetTimes = { d: ['10:00', '10:30'] }; AO.doc.places = [{ key: 'a', label: '东门' }]; location.hash = '#/ao/c/zqw' }); await p.settle(600);
    await p.click('#aoView [data-ao="yue"]'); await p.settle(400);
    T(f + ' 球员圈：挑他出场那天；时间地点用内容配置', /哪一场/.test(await sheet()) && JSON.stringify(await on()) === JSON.stringify(['19 日日场', '10:30', '东门', '4 人']), await on());
    await p.fill('#aoText', '看郑钦文'); await p.click('[data-aop="pub"]'); await p.settle(600);
    s = await p.evaluate(() => window.__sent[window.__sent.length - 1]);
    T(f + ' 球员圈发起带球员和场次', s[1].player === 'zqw' && s[1].session === '2027-01-19:d' && s[1].meet.capacity === 4, s);
    await ctx.close();
  }
  T('没有脚本错误', !errs.length, errs);
  console.log(`\nao_meet: ${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0) })();
