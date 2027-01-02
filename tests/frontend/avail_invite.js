// 「留个时间」主动邀请：逛了一圈（NBQ_AVAIL_INVITE_ON，方案 docs/design/方案_留下时间_出现逻辑_v1.md §3.3、§13.7）。只测手机端页面行为，接口用假的。
//   出不出的每条规则、恰好边界在 tests/unit/avail_invite 守（纯函数）；这里守接线：浏览信号、标准浮层、点亮当场存、关掉记预算、各种「不出」。
//   为了不让测试等 20 秒，把 NBQ_AVINV.DWELL 调成 1.5 秒（阈值本身由单测钉住）。
const { chromium } = require('playwright');
const { openSeeded } = require('../lib/real_seeded.js');
let pass = 0, fail = 0;
const t = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };

async function open(on) {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await ctx.addInitScript(f => { localStorage.setItem('nbq_ff_avail', '1'); localStorage.setItem('nbq_ff_avday', '1'); localStorage.setItem('nbq_ff_avinv', f); localStorage.setItem('nbq_ff_a2hs_policy', '0') }, on ? '1' : '0');
  const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
  await openSeeded(pg, false);
  await pg.evaluate(() => {
    window.FAKE = { state: { off: false, slots: [], last: [], intro: null, gone: null }, log: [], fail: false, peers: [] };
    AV.net = {
      get: async () => ({ ok: true, status: 200, data: JSON.parse(JSON.stringify(FAKE.state)) }),
      post: async p => p === '/api/avail/peers' ? { ok: true, data: { peers: FAKE.peers } } : { ok: true, data: {} },
      put: async (p, body) => { FAKE.log.push(body.slots); if (FAKE.fail) return { ok: false, status: 500, code: 'server' }; FAKE.state.slots = body.slots; return { ok: true, data: { matched: 0 } } },
    };
    for (let i = PARTS.length - 1; i >= 0; i--) if (PARTS[i].user_id === ME.id) PARTS.splice(i, 1);
    for (let i = GAMES.length - 1; i >= 0; i--) if (GAMES[i].host_id === ME.id) GAMES.splice(i, 1);
    ME.joined_at = Date.now() - 30 * 864e5; pactGate = f => f();
    // 7 天每天都有一场（照现有的一场复制，改日子），空日的情况再单独删掉某一天的
    const src = GAMES.find(g => api.list().some(c => c.id === g.id && !c.past));
    window.CLONES = [0, 1, 2, 3, 4, 5, 6].filter(o => !avDayGames(o).length).map(o => ({ ...src, id: 'avi-x' + o, starts_at: new Date(+dayAt(o, '21:30')).toISOString() }));
    GAMES.push(...CLONES); window.GAMES0 = GAMES.slice();
    NBQ_AVINV.DWELL = 1500;
  });
  const reset = async (o = {}) => {
    await pg.evaluate(o => {
      if (document.querySelector('#sheet.show')) closeSheet();
      localStorage.removeItem('nbq_avail'); Object.assign(AVI, { days: new Set(), dwell: {}, cur: null, curAt: 0, first: 0, last: 0, mine0: -1, open: false, lit: false, away: null });
      clearTimeout(AVI.timer); AVI_WHY = ''; NBQ_PROMPT.held = null; NBQ_PROMPT.any = false; NBQ_PROMPT_SEEN = false; NBQ_SYS_ASKED = false;
      Object.assign(FAKE, { fail: false, peers: [], log: [] }); FAKE.state.slots = []; FAKE.state.last = []; GAMES.length = 0; GAMES.push(...GAMES0); AV.peers = new Set(); AV.dayErr = false;
      if (UI.detail) closeDetail(); UI.day = 0; Object.assign(window, o);
    }, o);
    await pg.evaluate(async () => { AV.at = 0; await avLoad(true); await avPeersLoad(); render() }); await pg.settle(300);
  };
  const browse = async days => { for (const d of days) { await pg.evaluate(d => document.querySelector(`.wd[data-day="${d}"]`).click(), d); await pg.settle(250) } };
  const sheet = () => pg.evaluate(() => { const e = document.querySelector('#sheet.show .av-sheet.avi'); return e ? e.textContent.replace(/\s+/g, ' ').trim() : null });
  const rec = () => pg.evaluate(() => (avMem().inv || {})[ME.id] || null);
  return { b, pg, errs, reset, browse, sheet, rec };
}

(async () => {
  try {
    // —— 开关关：逛多久都不出 ——
    let { b, pg, errs, reset, browse, sheet, rec } = await open(false);
    await reset(); await browse([1, 2, 3, 4]); await pg.waitForTimeout(2600);
    t('开关关：不出浮层', (await sheet()) === null);
    await b.close();

    ({ b, pg, errs, reset, browse, sheet, rec } = await open(true));
    t('准备：7 天每天都有球局', await pg.evaluate(() => [0, 1, 2, 3, 4, 5, 6].every(o => avDayGames(o).length > 0)), await pg.evaluate(() => [0, 1, 2, 3, 4, 5, 6].map(o => avDayGames(o).length)));
    // —— 逛了一圈：看过 3 天以上、停够、停下来 → 出标准浮层 ——
    await reset(); await browse([1, 2]); await pg.waitForTimeout(2600);
    t('今天 + 切两天 = 看过 3 天：出', (await sheet()) !== null, await sheet());
    await reset(); await browse([1]); await pg.waitForTimeout(2600);
    t('只看了 2 天：不出', (await sheet()) === null);
    await reset(); await browse([1, 2, 3]); await pg.waitForTimeout(600);
    t('还没停够：不出', (await sheet()) === null);
    await pg.waitForTimeout(2200);
    const s1 = await sheet();
    t('停下来以后：出「这周想哪天打？」', /^×?这周想哪天打？点亮有空的时段，遇到同样有空的球友就告诉你/.test(s1 || ''), s1);
    t('浮层：一排 7 天、那一天的时段行、「先不用」', await pg.evaluate(() => document.querySelectorAll('.av-sheet.avi .avi-d').length === 7 && document.querySelectorAll('.av-sheet.avi .av-row').length > 0) && /先不用$/.test(s1 || ''), s1);
    t('浮层：没有小网球、没有装饰图', await pg.evaluate(() => !document.querySelector('.av-sheet.avi svg,.av-sheet.avi img,.av-sheet.avi .av-duo')));
    t('记下「出现过」', !!(await rec()).at);

    // —— 点亮：当场存，底部换成「已留 … · 回到球局」——
    const k = await pg.evaluate(() => document.querySelector('.av-sheet.avi .av-row').dataset.k);
    await pg.evaluate(k => document.querySelector(`.av-sheet.avi .av-row[data-k="${k}"]`).click(), k); await pg.settle(600);
    t('点亮：那一格亮起、存的正是这一格', await pg.evaluate(k => document.querySelector(`.av-sheet.avi .av-row[data-k="${k}"]`).classList.contains('on') && FAKE.log.at(-1).length === 1 && nbqAvailKey(FAKE.log.at(-1)[0].day, FAKE.log.at(-1)[0].part) === k, k));
    t('点亮：底部换成「已留 … · 只有你自己看得到」和「回到球局」', /已留 .* · 只有你自己看得到回到球局$/.test((await sheet()) || ''), await sheet());
    t('点亮：记下点亮过、连续关掉清零', (await rec()).ever === 1 && (await rec()).closes === 0, await rec());
    await pg.evaluate(() => document.querySelector('[data-av="aviDone"]').click()); await pg.settle(400);
    t('回到球局：浮层关掉，不算关掉', (await sheet()) === null && (await rec()).closes === 0 && (await rec()).total === 0, await rec());
    await pg.evaluate(() => { Object.assign(AVI, { days: new Set(), first: 0, cur: null }); NBQ_PROMPT.held = null }); await browse([1, 2, 3]); await pg.waitForTimeout(2600);
    t('点亮过以后：再逛也不出', (await sheet()) === null);

    // —— 关掉：× 记一次关掉，再逛不出 ——
    await reset(); await browse([1, 2, 3]); await pg.waitForTimeout(2600);
    await pg.evaluate(() => document.querySelector('#sheet.show .av-sheet.avi [data-av="close"]').click()); await pg.settle(400);
    t('点 ×：记一次关掉', (await rec()).closes === 1 && (await rec()).total === 1, await rec());
    await pg.evaluate(() => { Object.assign(AVI, { days: new Set(), first: 0, cur: null, open: false }); NBQ_PROMPT.held = null }); await browse([1, 2, 3]); await pg.waitForTimeout(2600);
    t('关掉以后再逛：不出', (await sheet()) === null);
    await reset(); await browse([1, 2, 3]); await pg.waitForTimeout(2600);
    await pg.evaluate(() => document.querySelector('[data-av="aviNo"]').click()); await pg.settle(400);
    t('点「先不用」：也记一次关掉', (await rec()).closes === 1, await rec());

    // —— 各种不出 ——
    for (const [n, setup] of [
      ['已经亮着灯', async () => { await pg.evaluate(async () => { FAKE.state.slots = [{ day: avDay(5), part: 3 }]; AV.at = 0; await avLoad(true) }) }],
      ['这次打开放过别的提示', async () => { await pg.evaluate(() => { NBQ_PROMPT_SEEN = true }) }],
      ['正在看详情', async () => { await pg.evaluate(() => { UI.detail = 'x' }) }],
      ['最后停在空日（空日卡已经在）', async () => { await pg.evaluate(() => { for (let i = GAMES.length - 1; i >= 0; i--) if (dOff(new Date(GAMES[i].starts_at)) === 3) GAMES.splice(i, 1); render() }) }],
      ['这周能选的时段不够（把门槛调到比能选的还多）', async () => { await pg.evaluate(() => { window.__m = NBQ_AVINV.MIN_SLOTS; NBQ_AVINV.MIN_SLOTS = [0, 1, 2, 3, 4, 5, 6].reduce((n, o) => n + avDayParts(o).length, 0) + 1 }) }],
    ]) {
      await reset(); await setup(); await browse([1, 2, 3]); await pg.waitForTimeout(2600);
      t('不出：' + n, (await sheet()) === null, await sheet());
      await pg.evaluate(() => { UI.detail = null; if (window.__m) { NBQ_AVINV.MIN_SLOTS = window.__m; window.__m = null } });
    }

    // —— 小惊喜：附近真有人也留了某一段，标题说这件事，默认选那一天 ——
    await reset({}); await pg.evaluate(async () => { FAKE.peers = [{ day: avDay(4), part: 3 }]; await avPeersLoad() }); await browse([1, 2, 3]); await pg.waitForTimeout(2600);
    const s2 = await sheet(), d4 = await pg.evaluate(() => avDayName(avDay(4)));
    t('有人也留了：标题「X傍晚，附近有人也空着」', (s2 || '').includes(d4 + '傍晚，附近有人也空着'), s2);
    t('有人也留了：默认选那一天，那一行写「有人也空着」', await pg.evaluate(() => document.querySelector('.avi-d.on').dataset.o === '4' && !!document.querySelector('.av-sheet.avi .av-row.peer')));

    // —— 换一天：时段行跟着换 ——
    await pg.evaluate(() => document.querySelector('.avi-d[data-o="1"]').click()); await pg.settle(200);
    t('换到明天：时段行是明天的', await pg.evaluate(() => [...document.querySelectorAll('.av-sheet.avi .av-row')].every(r => r.dataset.k.startsWith(avDay(1)))));

    // —— 没存上：灯退回，浮层不关，浮层里一行小字 ——
    await pg.evaluate(() => { FAKE.fail = true; document.querySelector('.av-sheet.avi .av-row').click() }); await pg.settle(900);
    t('没存上：浮层还开着、灯退回、写「没存上，再点一下」', (await sheet()) !== null && await pg.evaluate(() => !document.querySelector('.av-sheet.avi .av-row.on')) && /没存上，再点一下/.test((await sheet()) || ''), await sheet());

    // —— 打完一场：赛后卡找不到想再约的人时，同一张卡问「下次什么时候想打？」——
    const after = () => pg.evaluate(() => { const e = document.querySelector('#sheet.show .avi-after'); return e ? e.textContent.replace(/\s+/g, ' ').trim() : null });
    // 弹层的 .show 在下一帧才加（openSheet 用 requestAnimationFrame）：「打开了」要等到它真的显示出来再读，不然机器忙时读到空
    const shown = () => pg.evaluate(() => new Promise(res => { const t0 = Date.now(); (function f() { const e = document.querySelector('#sheet.show .avi-after'); if (e || Date.now() - t0 > 3000) res(e ? e.textContent.replace(/\s+/g, ' ').trim() : null); else setTimeout(f, 30) })() }));
    const gid = await pg.evaluate(() => GAMES[0].id);
    await reset(); await pg.evaluate(() => { r1Pick = () => null; agBad = () => false });
    t('找不到人：接上「下次什么时候想打？」', await pg.evaluate(g => r1Next(g), gid) === true && /^(记下了|好印象送出去了)下次什么时候想打？/.test((await shown()) || ''), await after());
    t('打完一场：最近两天、最多 4 行、「这次不用」', await pg.evaluate(() => { const n = document.querySelectorAll('.avi-after .av-row').length; return n > 0 && n <= 4 && document.querySelectorAll('.avi-after .avi-dn').length <= 2 }) && /这次不用$/.test((await after()) || ''), await after());
    t('打完一场：记下问过的时间', !!(await rec()).afterAt, await rec());
    await pg.evaluate(() => { FAKE.fail = false; document.querySelector('.avi-after .av-row').click() }); await pg.settle(600);
    t('打完一场：点亮当场存，底部换成「回到球局」', await pg.evaluate(() => FAKE.log.at(-1).length === 1 && !!document.querySelector('.avi-after [data-av="aviAfterDone"]')) && (await rec()).ever === 1, await after());
    await pg.evaluate(() => document.querySelector('[data-av="aviAfterDone"]').click()); await pg.settle(300);
    t('回到球局：卡关掉，不算关掉', (await after()) === null && (await rec()).total === 0, await rec());
    await reset(); await pg.evaluate(() => { const m = avMem(); m.inv = { [ME.id]: { afterAt: Date.now() - 864e5 } }; avMemSave(m) });
    t('14 天内问过：不再问，原来的结果照旧（返回 false）', await pg.evaluate(g => r1Next(g), gid) === false && (await after()) === null);
    await pg.evaluate(() => { const m = avMem(); m.inv = { [ME.id]: { afterAt: Date.now() - 15 * 864e5 } }; avMemSave(m) });
    t('满 14 天：又可以问', await pg.evaluate(g => r1Next(g), gid) === true && (await shown()) !== null);
    await pg.evaluate(() => document.querySelector('[data-av="aviAfterNo"]').click()); await pg.settle(300);
    t('点「这次不用」：记一次关掉', (await after()) === null && (await rec()).closes === 1, await rec());
    await reset(); await pg.evaluate(() => { agBad = () => true });
    t('没打成 / 爽约：不问', await pg.evaluate(g => r1Next(g), gid) === false && (await after()) === null);
    await reset(); await pg.evaluate(async () => { agBad = () => false; FAKE.state.slots = [{ day: avDay(5), part: 3 }]; AV.at = 0; await avLoad(true) });
    t('已经亮着灯：不问', await pg.evaluate(g => r1Next(g), gid) === false && (await after()) === null);

    t('页面没有报错', !errs.length, errs.slice(0, 4));
    await b.close();
  } catch (e) { t('脚本异常', false, e.message + ' ' + (e.stack || '').split('\n')[1]) }
  console.log(`avail_invite: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
