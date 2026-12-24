// 一月看球：场次、球员的那一场加到手机日历（梳理 v2 §4.2 E1，开关 NBQ_AO_CAL_ON，正式站默认关）。
// .ics 内容：墨尔本时间换成 UTC、有时间带提前 2 小时提醒、没公布时间写成全天、地点逗号转义、UID 固定；按钮：场次页 / 球员圈下一场下面，点了下载 .ics；过去的场次、开关关、后台熄灭都不画。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0;
const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
const DOC = { event: { id: 'ao27', start: '2027-01-11', mainStart: '2027-01-17', end: '2027-01-31' },
  players: [{ key: 'zqw', name: '郑钦文', short: '郑', color: '#B4472F' }, { key: 'alc', name: '阿卡', short: '阿', color: '#8A5A1E' }],
  sessions: [{ key: '2027-01-18:d', dayTime: '11:00' }, { key: '2027-01-19:n', nightTime: '19:00' }, { key: '2027-01-20:n' }, { key: '2026-01-18:d', dayTime: '11:00' }],
  slots: [{ player: 'zqw', sure: 'confirmed', dates: ['2027-01-19'] }], matches: [{ session: '2027-01-19:n', a: 'zqw', b: 'alc', court: 'Rod Laver Arena', notBefore: '19:30' }] };
(async () => {
  const b = await chromium.launch({}), errs = [];
  for (const f of ['PWA', 'Web']) for (const mode of ['on', 'off', 'remote-off']) {
    const HTML = fs.readFileSync(path.join(DIR, '南伴球_' + f + '.html'));
    const ctx = await b.newContext({ viewport: { width: f === 'Web' ? 1360 : 390, height: 800 }, acceptDownloads: true });
    await ctx.addInitScript(m => { localStorage.setItem('nbq_ff_ao', '1'); localStorage.setItem('nbq_ff_ao_cal', m === 'off' ? '0' : '1'); if (m === 'remote-off') localStorage.setItem('nbq_off', '["off_ao_cal"]') }, mode);
    const p = await ctx.newPage(); p.on('pageerror', x => errs.push(f + ' ' + x.message));
    await p.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: HTML }));
    for (const h of ['cdnjs.cloudflare.com', 'basemaps.cartocdn.com', '*.supabase.co']) await p.route('https://' + h + '/**', r => r.abort());
    const json = o => r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
    await p.route('**/api/watch/content*', json({ version: 1, doc: DOC }));
    await p.route('**/api/watch/posts*', json({ posts: [], next: null, profiles: {} }));
    await p.route('**/api/watch/summary*', json({ going: {}, fans: {} }));
    await p.goto('https://nanbanqiu.test/#/ao'); await p.settle(900);
    const tag = f + ' ' + mode + '：';
    if (mode === 'on') {
      const r = await p.evaluate(now => ({ day: aoIcs(AO.doc, '2027-01-18:d', null, now), m: aoIcs(AO.doc, '2027-01-19:n', 'zqw', now), all: aoIcs(AO.doc, '2027-01-20:n', null, now), none: aoIcs(AO.doc, '2027-02-30:d'), jul: aoUtc('2027-07-01', '10:00') === Date.UTC(2027, 6, 1, 0, 0), jan: aoUtc('2027-01-18', '11:00') === Date.UTC(2027, 0, 18, 0, 0) }), Date.UTC(2027, 0, 1));
      T(tag + '墨尔本时间换 UTC（夏令时 +11、冬令时 +10）', r.jan && r.jul, r);
      T(tag + '日场：11:00 开场 = 00:00Z，6 小时，提前 2 小时提醒', /\r\nDTSTART:20270118T000000Z\r\nDTEND:20270118T060000Z\r\n/.test(r.day) && /TRIGGER:-PT2H/.test(r.day) && /^BEGIN:VCALENDAR\r\n/.test(r.day) && /END:VCALENDAR$/.test(r.day), r.day);
      T(tag + '日场：标题、地点、UID 固定、带场次页链接', /SUMMARY:🎾 澳网 · 18 日日场\r\n/.test(r.day) && /LOCATION:Melbourne Park\r\n/.test(r.day) && /UID:ao-2027-01-18-d@nanbanqiu\.app/.test(r.day) && /URL:https:\/\/nanbanqiu\.app\/#\/ao\/s\/2027-01-18:d/.test(r.day), r.day);
      T(tag + '球员那一场：按「不早于」算、3 小时、写对阵和球场（逗号转义）', /DTSTART:20270119T083000Z\r\nDTEND:20270119T113000Z/.test(r.m) && /SUMMARY:🎾 澳网 · 郑钦文 对 阿卡 · 19 日夜场/.test(r.m) && /LOCATION:Rod Laver Arena\\, Melbourne Park/.test(r.m) && /不早于 19:30 开打/.test(r.m) && /UID:ao-2027-01-19-n-zqw@/.test(r.m), r.m);
      T(tag + '没公布时间：全天、不提醒', /DTSTART;VALUE=DATE:20270120\r\nDTEND;VALUE=DATE:20270121/.test(r.all) && !/VALARM/.test(r.all) && /开场时间还没公布/.test(r.all), r.all);
      T(tag + '内容里没有的场次：不给', r.none === null, r.none);
    }
    await p.evaluate(() => { location.hash = '#/ao/s/2027-01-18:d' }); await p.settle(600);
    const row = () => p.evaluate(() => { const e = document.querySelector('#aoView [data-ao="cal"]'); return e && e.innerText });
    let t = await row();
    if (mode !== 'on') T(tag + '场次页没有加到日历', t === null, t);
    else {
      T(tag + '场次页有一行加到日历、写开场时间', /加到日历/.test(t) && /11:00 开场/.test(t), t);
      const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#aoView [data-ao="cal"]')]);
      const body = fs.readFileSync(await dl.path(), 'utf8');
      T(tag + '点了下载 .ics', dl.suggestedFilename() === 'nanbanqiu-ao-2027-01-18-d.ics' && /DTSTART:20270118T000000Z/.test(body), [dl.suggestedFilename(), body.slice(0, 200)]);
      await p.settle(200); T(tag + '提示提前 2 小时提醒', /提前 2 小时提醒/.test(await p.innerText('#toast')));
      await p.evaluate(() => { location.hash = '#/ao/s/2027-01-20:n' }); await p.settle(600);
      T(tag + '没公布时间的场次写清楚', /开场时间还没公布/.test(await row() || ''), await row());
      await p.evaluate(() => { location.hash = '#/ao/s/2026-01-18:d' }); await p.settle(600);
      T(tag + '过去的场次不画', (await row()) === null, await row());
      await p.evaluate(() => { location.hash = '#/ao/c/zqw' }); await p.settle(600);
      t = await row();
      T(tag + '球员圈下一场下面有一行', /加到日历/.test(t || '') && await p.evaluate(() => { const e = document.querySelector('#aoView [data-ao="cal"]'); return e.dataset.s === '2027-01-19:n' && e.dataset.k === 'zqw' && e.previousElementSibling.dataset.ao === 'vday' }), t);
      const [d2] = await Promise.all([p.waitForEvent('download'), p.click('#aoView [data-ao="cal"]')]);
      T(tag + '球员圈下载的是这一场', d2.suggestedFilename() === 'nanbanqiu-ao-2027-01-19-n-zqw.ics' && /郑钦文 对 阿卡/.test(fs.readFileSync(await d2.path(), 'utf8')), d2.suggestedFilename());
    }
    await ctx.close();
  }
  T('没有页面报错', errs.length === 0, errs);
  await b.close();
  console.log(`ao_cal: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})();
