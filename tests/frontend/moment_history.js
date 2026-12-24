// 我的时刻（0515）：只在自己的徽章墙给入口；清单按时间倒序、转义；收下的好意只有人数和计数；读不到不出这一块；退出清掉；开关关时没入口。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 700) : '')) };
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const f of ['南伴球_PWA.html', '南伴球_Web.html']) for (const on of ['1', '0']) {
    const ctx = await b.newContext({ viewport: f.includes('Web') ? { width: 1360, height: 860 } : { width: 390, height: 844 } });
    await ctx.addInitScript(v => { try { localStorage.setItem('nbq_ff_moments', v) } catch (_) { } }, on);
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, f)) }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto('https://nanbanqiu.test/'); await pg.settle(500);
    const tag = `${f}${on === '1' ? '' : ' 开关关'}`;
    const r = await pg.evaluate(async () => {
      const sleep = ms => new Promise(res => setTimeout(res, ms)), q = s => document.querySelector(s), o = {};
      ME = ME || Object.values(USERS)[0]; const other = Object.values(USERS).find(u => u.id !== ME.id);
      const has = uid => bdgWall(stats(uid), uid).includes('data-momh="open"');
      o.mine = has(ME.id); o.other = has(other.id);
      if (!NBQ_MOMENTS_ON) return o;
      const m = (id, kind, data, at, key = '') => ({ id, kind, key, data, happened_at: at, seen_at: 'x' });
      MOM.list = [m(1, 'first_host', {}, '2026-09-01T10:00:00Z'), m(2, 'buddy', { name: '<img src=x>' }, '2026-10-01T10:00:00Z'), m(3, 'nope', {}, '2026-10-02T10:00:00Z')];
      MOM.net = { get: async () => ({ ok: true, data: { kindness: { people: 3, kinds: [{ k: 'kind', n: 2 }, { k: 'zzz', n: 1 }] } } }) };
      const btn = document.createElement('button'); btn.dataset.momh = 'open'; document.body.appendChild(btn); btn.click(); await sleep(50);
      o.rows = [...document.querySelectorAll('#momHist .momh-r b')].map(x => x.textContent); o.img = !!q('#momHist img');
      o.kind = (q('#momHist .momh-k') || {}).textContent || ''; o.chips = document.querySelectorAll('#momHist .momh-k span').length; o.busy = momBusy();
      q('#momHist [data-momh="share"]').click(); o.poster = !!q('#momHist img.bfx-img'); o.data = momPosterData(); o.others = Object.values(USERS).filter(u => u.id !== ME.id).some(u => JSON.stringify(o.data).includes(cardName(u)));
      o.stillOpen = !!q('#momHist'); q('#momHist .bfx-c').click(); o.stay = !!q('#momHist'); q('#momHist [data-momh="close"]').click(); o.closed = !q('#momHist');
      const yr = () => grYearReview([{ played_on: '2026-05-01', kind: 'play', notes: [] }], 2026);
      const fr = yr().frames.map(f => f.k); o.frames = fr.slice(-2).join(); o.yf = szYvFrame(yr().frames.find(f => f.k === 'moments') || {}, 2026, 0, 1);
      MOM.list = []; o.noFrame = !yr().frames.some(f => f.k === 'moments'); MOM.net = { get: async () => ({ ok: false }) }; btn.click(); await sleep(50);
      o.empty = !!q('#momHist .momh-e') && !q('#momHist .momh-k'); momClear(); o.cleared = !q('#momHist'); return o });
    if (on === '1') {
      T(`${tag} 只在自己的徽章墙给入口`, r.mine && !r.other, r);
      T(`${tag} 清单倒序、忽略不认识的类别、转义`, r.rows && r.rows.join('|') === '你们现在是球友了|因为你，这场球打成了' && !r.img, r);
      T(`${tag} 收下的好意：人数 + 认识的印象`, r.kind.includes('3 位球友') && r.chips === 1, r);
      T(`${tag} 分享图：生成、只有自己的名字和大于 0 的数字`, r.poster && r.stillOpen && !r.others && r.data.rows.every(x => x[0] > 0), r.data);
      T(`${tag} 年度回顾多一帧（在结尾前）；没有时刻就不加`, r.frames === 'moments,bye' && r.yf.includes('因为你，这场球打成了') && r.noFrame, [r.frames, r.yf]);
      T(`${tag} 开着时算忙；点卡片里不关、点关闭才关`, r.busy && r.stay && r.closed, r);
      T(`${tag} 空清单有一句话、读不到好意就不出；退出清掉`, r.empty && r.cleared, r);
    } else T(`${tag} 没有入口`, !r.mine && !r.other, r);
    T(`${tag} 无脚本错误`, errs.length === 0, errs); await ctx.close();
  }
  await b.close(); console.log(`moment_history: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
