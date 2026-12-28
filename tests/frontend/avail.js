// 「留个时间」前台（Issue #1676，NBQ_AVAIL_ON）：两端各走一遍。接口用假的（AV.net 换掉），只验页面行为；
//   撮合和权限在 tests/pg/avail，时段与现成局的规则在 tests/unit/avail_rules。查不到：真机触摸手感、iOS 键盘、真推送。
const { chromium } = require('playwright');
const { openSeeded } = require('../lib/real_seeded.js');
let pass = 0, fail = 0;
const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };

async function open(web, flag) {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: web ? { width: 1440, height: 900 } : { width: 390, height: 844 }, hasTouch: !web, isMobile: !web });
  await ctx.addInitScript(f => { localStorage.setItem('nbq_ff_avail', f); localStorage.setItem('nbq_ff_a2hs_policy', '0') /* 放到桌面的频率规则另有测试；这里的 UA 是电脑，开着会一律判成桌面 */ }, flag ? '1' : '0');
  const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
  await openSeeded(pg, web);
  // 球局聊天：演示会话在真实模式下是「本地临时会话」，点开要先在服务器建好
  await pg.route('https://nanbanqiu.app/api/threads**', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(r.request().method() === 'POST' ? { id: 'srv-th' } : { threads: [], messages: [] }) }));
  return { b, pg, errs };
}
// 页面里装假接口：FAKE.state 就是 GET /api/avail 的返回；FAKE.log 记下写请求
const fake = () => {
  window.FAKE = { state: { off: false, slots: [], last: [], intro: null, gone: null }, peers: [], log: [], fail: false };
  AV.net = {
    get: async () => ({ ok: true, status: 200, data: JSON.parse(JSON.stringify(FAKE.state)) }),
    post: async (p, body) => {
      if (p === '/api/avail/peers') return { ok: true, data: { peers: FAKE.peers } };
      FAKE.log.push(['post', p, body]); const i = FAKE.state.intro;
      if (body.answer === 'yes') i.mine = 'yes'; else { FAKE.state.intro = null }
      return { ok: true, data: body.answer === 'yes' ? { game_id: null } : {} };
    },
    put: async (p, body) => { FAKE.log.push(['put', p, body]); if (p === '/api/avail/notify') { if (FAKE.fail) return { ok: false, status: 500, code: 'server' }; FAKE.state.notify = body.on; return { ok: true, data: { notify: body.on } } } if (FAKE.fail) return { ok: false, status: 500, code: 'server' }; FAKE.state.slots = body.slots; if (FAKE.match) { FAKE.state.intro = FAKE.match; return { ok: true, data: { matched: 1 } } } return { ok: true, data: { matched: 0 } } },
  };
};

async function run(web) {
  const E = web ? '网页端' : '手机端', t = (n, ok, x) => T(E + ' ' + n, ok, x);
  // —— 开关关着：页面上什么都不多 ——
  let { b, pg, errs } = await open(web, false);
  await pg.evaluate(fake); await pg.evaluate(() => render()); await pg.settle(400);
  t('开关关：没有任何新卡片', !(await pg.$('.av-card,.av-host')));
  t('开关关：函数没有被包装', await pg.evaluate(() => !/avOn\(\)/.test(String(renderDisc))));
  await b.close();

  ({ b, pg, errs } = await open(web, true));
  await pg.evaluate(async () => { avReset(); await avLoad(true); render() }); await pg.settle(400);   // 假网络没有 /api/avail（404）
  t('开着但接口读不到：不出现', !(await pg.$('.av-card')));
  await pg.evaluate(fake); await pg.evaluate(() => { window.W0 = { ...AV_WAIT }; Object.assign(AV_WAIT, { empty: 1e7, again: 1e7, full: 1e7 }) });
  const load = async () => { await pg.evaluate(async () => { await avLoad(true); render() }); await pg.settle(400) };
  const click = async sel => { await pg.evaluate(s => { const e = document.querySelector(s); if (!e) throw new Error('没有 ' + s); e.click() }, sel); await pg.settle(500) };
  const txt = sel => pg.evaluate(s => { const e = document.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : null }, sel);
  const reset = () => pg.evaluate(() => { localStorage.removeItem('nbq_avail'); FAKE.log.length = 0; FAKE.peers = []; FAKE.state = { off: false, slots: [], last: [], intro: null, gone: null }; avClose() });
  const keep = await pg.evaluate(() => { window.ALL = GAMES.slice(); return ALL.length });
  // 不删球局（演示数据别处按 id 引用）：不要的挪到 60 天后
  // 「我的」里打开整张时间格
  const openPick = async () => { await pg.evaluate(() => avPick('me')); await pg.settle(400) };
  // —— 首页只管发现球局：空日就是原来的空状态 ——
  await pg.evaluate(() => { window.L = api.list; api.list = () => [] }); await load();
  t('没局日：首页没有任何相关卡片', !(await pg.$('.av-card,.av-host,[data-av]')) && !!(await pg.$('.none')));
  await reset(); await pg.evaluate(() => { api.list = L; FAKE.state.slots = [{ day: avDay(1), part: 3 }]; FAKE.state.last = [{ day: avDay(-1), part: 2 }] }); await load();
  t('留着时间、上周也留过：首页仍没有状态行 / 下周继续', !(await pg.$('.av-card,.av-host')), await txt('.av-host'));

  // —— 整张时间格：选、划、没存上、保存、停止匹配 ——
  await reset(); await load(); await openPick();
  t('选时间弹层：7 天 × 5 段', await pg.evaluate(() => document.querySelectorAll('.av-sheet .av-cell').length) === 35);
  t('还没选：保存按钮灰着', await pg.evaluate(() => document.querySelector('[data-av="save"]').disabled));
  const cells = await pg.$$('.av-sheet .av-cell:not([disabled])');
  await cells[cells.length - 1].click(); await cells[cells.length - 2].click(); await pg.settle(200);
  t('点两格 → 按钮写明个数', /2 个时间/.test(await txt('[data-av="save"]')), await txt('[data-av="save"]'));
  await cells[cells.length - 2].click(); t('再点一次取消', /1 个时间/.test(await txt('[data-av="save"]')));
  // 划选：从一格拖到同一行的下一格
  const row = await pg.$$('.av-sheet .av-cell:not([disabled])[data-k$="|2"]');
  const a1 = await row[1].boundingBox(), a2 = await row[2].boundingBox();
  await pg.mouse.move(a1.x + a1.width / 2, a1.y + a1.height / 2); await pg.mouse.down(); await pg.mouse.move(a2.x + a2.width / 2, a2.y + a2.height / 2, { steps: 6 }); await pg.mouse.up(); await pg.settle(200);
  t('划一下选中两格', /3 个时间/.test(await txt('[data-av="save"]')), await txt('[data-av="save"]'));
  await pg.evaluate(() => { FAKE.fail = true }); await click('[data-av="save"]');
  t('没保存上：选的还在、按钮变重试', /重试/.test(await txt('[data-av="save"]') || '') && await pg.evaluate(() => AV.draft.size) === 3);
  await pg.evaluate(() => { FAKE.fail = false }); await click('[data-av="save"]');
  t('保存后不弹浮层，轻提示', !(await pg.$('#sheet.show .av-sheet,#mbg.show .av-sheet')) && /已记下，有消息通知你/.test(await txt('#toast') || ''), await txt('#toast'));
  t('请求里是 3 个时段', await pg.evaluate(() => FAKE.log.filter(x => x[0] === 'put').pop()[2].slots.length) === 3);
  await openPick();
  t('点开能改：主按钮「保存修改」，次按钮「停止匹配」', /保存修改/.test(await txt('[data-av="save"]')) && /停止匹配/.test(await txt('.av-sheet [data-av="clear"]') || ''), await txt('.av-sheet'));
  await click('.av-sheet [data-av="clear"]');
  t('停止匹配：服务器收到空时间', await pg.evaluate(() => FAKE.log.filter(x => x[0] === 'put').pop()[2].slots.length === 0));

  // —— 引荐：看 → 想打 → 撤回 ——
  await reset(); await pg.evaluate(() => { api.list = L; render() });
  const intro = await pg.evaluate(() => { const other = Object.keys(USERS).find(k => k !== ME.id); const day = avDay(2);
    return { id: 'i1', day, part: 1, starts_at: new Date(+dayAt(2, '09:00')).toISOString(), game_id: null, mine: null, area: 'Glen Iris', courts: [], other: { id: other, nickname: '阿明', utr: 5.5 } } });
  await pg.evaluate(i => { FAKE.state.intro = i; FAKE.state.slots = [{ day: i.day, part: 1 }] }, intro); await load();
  t('首页：匹配到一位球友', /匹配到一位球友 · .*查看/.test(await txt('[data-av="intro"]') || ''), await txt('.av-host'));
  await click('[data-av="intro"]');
  const sheet = await txt('.av-sheet') || '';
  t('引荐弹层：时间、单打、区、两个按钮', /9:00|09:00/.test(sheet) && /单打/.test(sheet) && /Glen Iris/.test(sheet) && /约这场/.test(sheet) && /略过/.test(sheet) && /查看资料/.test(sheet), sheet);
  t('引荐弹层：写明到几点有效、略过对方不知道', /略过不会通知对方 · .*07:00 前有效/.test(sheet), sheet);
  t('引荐弹层：开始时间可商量', /开始时间可另行商定/.test(sheet), sheet);
  t('引荐弹层：一行见面理由（打过优先，没打过看水平差）', await pg.evaluate(() => { const w = document.querySelectorAll('.av-sheet .av-why'); return w.length <= 1 && avWhy({ id: 'nobody', utr: ME.ntrp + 0.3 }) === '水平相近' && avWhy({ id: 'nobody', utr: ME.ntrp + 1.2 }) === '' }));
  t('引荐弹层：不给距离公里数', !/km|公里/.test(sheet), sheet);
  await click('.av-sheet [data-av="yes"]');
  if (await pg.$('#sheet.show .pactsh,#mbg.show .pactsh')) t('球友约定弹层（演示账号）', false);
  t('想打 → 发出 yes', await pg.evaluate(() => FAKE.log.some(x => x[0] === 'post' && x[2].answer === 'yes')));
  t('回复后不弹层，首页卡「已回复想打」', !(await pg.$('#sheet.show .av-sheet,#mbg.show .av-sheet')) && /已回复想打.*详情/.test(await txt('[data-av="wait"]') || ''), await txt('.av-host'));
  await click('[data-av="wait"]');
  t('详情里只有撤回（外加右上角关闭）', await pg.evaluate(() => [...document.querySelectorAll('.av-sheet button:not(.av-x)')].map(b => b.dataset.av).join()) === 'withdraw');
  t('业务浮层里没有装桌面 / 开通知按钮', !(await pg.$('.av-sheet [data-a="a2hs"],.av-sheet [data-a="enablePush"],.av-sheet .pnudge')));
  await click('.av-sheet [data-av="withdraw"]');
  t('撤回后卡片没了', !(await pg.$('[data-av="wait"],[data-av="intro"]')));

  // —— 通知文字与点进来 ——
  await pg.evaluate(i => { FAKE.state.intro = { ...i, mine: null } }, intro); await load();
  const nt = await pg.evaluate(i => ntfText({ kind: 'avail_intro', from: i.other.id }).join(' / '), intro);
  t('通知文字：引荐', /匹配到一位球友/.test(nt) && /这个时间有空/.test(nt), nt);
  t('通知文字：约好了 / 有一局', await pg.evaluate(() => /已约好/.test(ntfText({ kind: 'avail_game' })[0]) && /可加入的球局/.test(ntfText({ kind: 'avail_hit' })[0])));
  await pg.evaluate(i => nrOpen({ kind: 'avail_intro', from: i.other.id }), intro); await pg.settle(800);
  t('点通知打开引荐', /约这场/.test(await txt('.av-sheet') || ''));
  await pg.evaluate(() => { avClose(); FAKE.state.intro = null }); await pg.evaluate(i => nrOpen({ kind: 'avail_intro', from: i.other.id }), intro); await pg.settle(800);
  t('引荐没了：不弹层、不说没约上', !(await pg.$('#sheet.show .av-sheet,#mbg.show .av-sheet')) && !/没约上/.test(await pg.evaluate(() => document.body.innerText)));

  // —— 整页数据刷新会把 USERS 换成服务器那一批人，引荐对象（还没打过球）不在里面：资料要补回来 ——
  await reset();
  await pg.evaluate(i => { FAKE.state.intro = { ...i, mine: null, other: { id: 'av-stranger', nickname: '阿明', utr: 5.5 } } }, intro); await load();
  await pg.evaluate(() => { delete USERS['av-stranger']; render() }); await pg.settle(300); await click('[data-av="intro"]');
  t('刷新数据后：引荐弹层还有头像', !!(await pg.$('.av-sheet .av-who > :first-child:not(div)')) && await pg.evaluate(() => U('av-stranger')?.name === '阿明'));
  t('刷新数据后：通知文字还有名字', await pg.evaluate(() => { avClose(); delete USERS['av-stranger']; return /阿明这个时间有空/.test(ntfText({ kind: 'avail_intro', from: 'av-stranger' }).join(' ')) }));

  // —— 对方能写的文字只当文字显示（tests/lib/xss_fields.js 里 GET /api/avail 的覆盖在这里） ——
  await reset();
  await pg.evaluate(i => { const bad = '<img src=x onerror="window.__xss=1">'; FAKE.state.intro = { ...i, mine: null, area: bad, courts: [bad], other: { id: 'av-evil', nickname: bad, utr: 5.5 } }; FAKE.state.slots = [{ day: i.day, part: i.part }] }, intro); await load();
  await click('[data-av="intro"]'); await pg.settle(300);
  t('对方昵称 / 区名里的标签原样显示、不执行', /<img src=x/.test(await txt('.av-sheet') || '') && !(await pg.$('.av-sheet img[src="x"],.av-host img[src="x"]')) && !(await pg.evaluate(() => window.__xss)), await txt('.av-sheet'));
  await pg.evaluate(() => { avClose(); delete USERS['av-evil'] });

  // —— 没约上不另说 ——
  await reset(); await pg.evaluate(() => { FAKE.state.gone = { id: 'g9' }; FAKE.state.slots = [{ day: avDay(3), part: 1 }] }); await load();
  t('没约上：首页什么都不出', !(await pg.$('.av-card')) && !/没约上/.test(await pg.evaluate(() => document.body.innerText)));

  // —— 和上次一样：只填进格子，不自动存 ——
  await reset(); await pg.evaluate(() => { FAKE.state.last = [{ day: avDay(-1), part: 2 }] }); await load(); await pg.evaluate(() => avPick('status')); await pg.settle(400);
  t('格子上方：沿用上次 · 周几哪段', /沿用上次 · .+下午/.test(await txt('.av-again') || ''), await txt('.av-sheet'));
  await click('.av-again');
  t('点了只填进格子，不写服务器', await pg.evaluate(() => AV.draft.size === 1 && !FAKE.log.some(x => x[0] === 'put')) && !(await pg.$('.av-again')));
  await pg.evaluate(() => avClose()); await pg.settle(300);
  await reset(); await pg.evaluate(() => { FAKE.state.slots = [{ day: avDay(3), part: 1 }]; FAKE.state.last = [{ day: avDay(-1), part: 2 }] }); await load(); await pg.evaluate(() => avPick('status')); await pg.settle(400);
  t('已经有留着的时间：不出「和上次一样」', !(await pg.$('.av-again')));
  await pg.evaluate(() => avClose()); await pg.settle(300);
  // —— 推荐提醒开关 ——
  await reset(); await pg.evaluate(() => { api.list = L; FAKE.state.slots = [{ day: avDay(2), part: 1 }]; FAKE.state.notify = true }); await load();
  await openPick();
  const sw = () => pg.evaluate(() => { const e = document.querySelector('.av-switch'); return e && e.getAttribute('aria-checked') });
  t('提醒开关默认开', await sw() === 'true');
  await click('.av-switch'); t('点一下关掉并写给服务器', await sw() === 'false' && await pg.evaluate(() => FAKE.state.notify === false), await sw());
  t('关开关不动已选的时间', await pg.evaluate(() => AV.draft.size) === 1);
  await pg.evaluate(() => { FAKE.fail = true }); await click('.av-switch');
  t('没改成：开关弹回原样', await sw() === 'false');
  await pg.evaluate(() => { FAKE.fail = false; avClose() }); await reset(); await load(); await pg.evaluate(() => avPick('status')); await pg.settle(400);
  t('服务器没给 notify（旧接口）：不显示开关', !!(await pg.$('.av-sheet .av-grid')) && !(await pg.$('.av-switch')));
  await pg.evaluate(() => avClose()); await pg.settle(300);

  // —— 开通知 / 放到桌面归全站引导模块：存完出底部条，和业务内容分开 ——
  for (const [st, label] of [['ask', '开启通知'], ['need_install', '放到'], ['wechat', '在浏览器打开'], ['denied', '开启通知'], ['subscribed', '']]) {
    await reset(); await pg.evaluate(s => { window.PST = window.PST || pushState; pushState = () => s; PN_BAR_SHOWN = false; pnBarClose(); localStorage.removeItem('nbq_pnbar'); localStorage.removeItem('nbq_a2hs_v2'); localStorage.removeItem('nbq_a2hs_at'); if (typeof A2P !== 'undefined') { A2P.grant = {}; A2P.session = false; if (ME) ME.a2hs = null } NBQ_PROMPT.ctxUsed = false; NBQ_PROMPT_CTX = null }, st); await load();
    await pg.evaluate(async () => { await avPut(new Set([nbqAvailKey(avDay(2), 0)])) }); await pg.settle(500);
    const bar = await txt('#pnbar');
    t(`存完（${st}）：${web || !label ? '不出引导条' : '出引导条'}`, web || !label ? !bar : !!bar && bar.includes(label), bar);
    if (bar) t(`存完（${st}）：轻提示不压引导条`, await pg.evaluate(() => { const a = document.querySelector('#toast').getBoundingClientRect(), b = document.querySelector('#pnbar').getBoundingClientRect(); return a.bottom <= b.top + 1 || a.top >= b.bottom - 1 }));
    t(`存完（${st}）：没有浮层`, !(await pg.$('#sheet.show .av-sheet,#mbg.show .av-sheet')));
    await pg.evaluate(() => { pnBarClose(); pushState = PST }); await pg.settle(200);
  }
  if (!web) {
    await reset(); await pg.evaluate(() => { window.PST = pushState; pushState = () => 'ask'; PN_BAR_SHOWN = false; NBQ_PROMPT.ctxUsed = false; NBQ_PROMPT_CTX = null }); await load();
    await pg.evaluate(() => pnBar('avail')); await click('#pnbar .pnbar-x');
    t('引导条点 × 关掉并静默', !(await pg.$('#pnbar')) && await pg.evaluate(() => { PN_BAR_SHOWN = false; return pnBar('avail') === false }));
    await pg.evaluate(() => { localStorage.removeItem('nbq_pnbar'); pushState = PST });
  }

  // —— 当场配上：直接给引荐，不说「有合适的告诉你」 ——
  await reset(); await pg.evaluate(() => { api.list = L }); await load();
  await pg.evaluate(async i => { FAKE.match = { ...i, mine: null }; await avPut(new Set([nbqAvailKey(i.day, i.part)])) }, intro); await pg.settle(600);
  let m = await txt('.av-sheet') || '';
  t('存完当场配上：直接打开引荐', /匹配到一位球友/.test(m) && /约这场/.test(m), m);
  await pg.evaluate(() => { avClose(); FAKE.match = null }); await pg.settle(300);
  // —— 点了想打：浮层关掉，引导条另出 ——
  await reset(); await pg.evaluate(() => { window.PST = window.PST || pushState; pushState = () => 'ask'; PN_BAR_SHOWN = false; NBQ_PROMPT.ctxUsed = false; NBQ_PROMPT_CTX = null; localStorage.removeItem('nbq_pnbar') });
  await pg.evaluate(i => { FAKE.state.intro = { ...i, mine: null } }, intro); await load();
  await click('[data-av="intro"]'); await click('.av-sheet [data-av="yes"]');
  t('想打之后：浮层关掉', !(await pg.$('#sheet.show .av-sheet,#mbg.show .av-sheet')));
  t(`想打之后：${web ? '电脑端不出引导条' : '引导条另出'}`, web ? !(await pg.$('#pnbar')) : !!(await pg.$('#pnbar [data-a="enablePush"]')), await txt('#pnbar'));
  await pg.evaluate(() => { pnBarClose(); pushState = PST }); await pg.settle(300);
  // —— 现成局优先：记下出现和点看看 ——
  await reset(); await load();
  const ev = await pg.evaluate(async () => { const got = []; const T0 = track; track = (n, p) => got.push(n + ':' + (p && p.act || '')); const F0 = nbqAvailFit; nbqAvailFit = () => GAMES[0];
    await avPut(new Set([nbqAvailKey(avDay(3), 2)])); document.querySelector('.av-sheet [data-av="view"]').click(); track = T0; nbqAvailFit = F0; return got });
  t('现成局弹层：出现和点看看都记', ev.includes('avail_found:shown') && ev.includes('avail_found:view'), ev);
  await pg.evaluate(() => { avClose(); typeof closeDetail === 'function' && UI.detail && closeDetail() }); await pg.settle(400);
  // —— 点推送直达：不停在通知页 ——
  if (!web) {
    await reset(); await pg.evaluate(i => { FAKE.state.intro = { ...i, mine: null } }, intro); await load();
    await pg.evaluate(i => { NOTIFS.unshift({ id: 9901, user_id: ME.id, kind: 'avail_intro', from: i.other.id, at: Date.now() }); go('me'); nbqOpenFromPush(true, null, 9901) }, intro); await pg.settle(900);
    t('点推送：直接打开引荐', /匹配到一位球友/.test(await txt('.av-sheet') || '') && await pg.evaluate(() => UI.tab === 'disc'), await txt('.av-sheet'));
    await pg.evaluate(() => { avClose(); NOTIFS.splice(NOTIFS.findIndex(n => n.id === 9901), 1) }); await pg.settle(300);
  }
  // —— 约好以后：进过聊天就不再催 ——
  await reset(); await pg.evaluate(i => { window.N0 = GAMES[0].note; GAMES[0].note = GAME_TBD; FAKE.state.intro = { ...i, mine: 'yes', game_id: GAMES[0].id } }, intro); await load();
  t('约好了：场地未订先聊天确认', /已约好.*场地未订，聊天确认.*去确认/.test(await txt('[data-av="chat"].av-card') || ''), await txt('.av-host'));
  await click('[data-av="chat"].av-card'); await pg.evaluate(() => { typeof closeSheet === 'function' && closeSheet(); UI.detail && closeDetail(); render() }); await load();
  t('进过聊天：场地待定 · 进聊天，不再催', /场地待定.*进聊天/.test(await txt('[data-av="chat"].av-card') || '') && !/未订/.test(await txt('[data-av="chat"].av-card') || ''), await txt('.av-host'));
  await pg.evaluate(() => { GAMES[0].note = ''; render() }); await load();
  t('订好场地后：卡片写球场名', !/场地待定|未订/.test(await txt('[data-av="chat"].av-card') || ''), await txt('.av-host'));
  await pg.evaluate(() => { GAMES[0].note = N0 });

  // —— 没登录：先选时间，保存时才要登录，选的不丢 ——
  await reset(); await load();
  await pg.evaluate(() => { window.WHO = ME; window.OA = openAuth; openAuth = (cb, why) => { window.AVAUTH = { cb, why } }; ME = null; AV.draft = new Set([nbqAvailKey(avDay(2), 3)]) });
  await pg.evaluate(() => avPut(new Set(AV.draft)));
  t('未登录保存：弹登录、没写服务器', await pg.evaluate(() => !!window.AVAUTH && /保存这些时间/.test(AVAUTH.why) && !FAKE.log.some(x => x[0] === 'put')));
  await pg.evaluate(async () => { ME = WHO; openAuth = OA; await AVAUTH.cb() }); await pg.settle(600);
  t('登录后接着存，时段没丢', await pg.evaluate(() => FAKE.log.some(x => x[0] === 'put' && x[2].slots.length === 1 && x[2].slots[0].part === 3)));
  await pg.evaluate(() => avClose()); await pg.settle(300);

  // —— 读失败：页面安静 ——
  await reset(); await pg.evaluate(() => { window.G0 = AV.net.get; AV.net.get = async () => ({ ok: false, status: 503, code: 'db_unavailable' }); avReset(); api.list = () => [] });
  await load();
  t('读不到：没有任何卡片', !(await pg.$('.av-card')));
  await pg.evaluate(() => { AV.net.get = G0; api.list = L; render() });

  // —— 熄灭 ——
  await reset(); await pg.evaluate(() => { FAKE.state.off = true; api.list = () => [] }); await load();
  t('后台熄灭：首页没有任何卡片', !(await pg.$('.av-card')));
  await pg.evaluate(() => { const b = document.querySelector('[data-a="create"]'); b && b.click() }); await pg.settle(700);
  t('后台熄灭：发起球局页没有任何入口', !(await pg.$('[data-av]')));
  await pg.evaluate(() => { avClose(); typeof closeSheet === 'function' && closeSheet() }); await pg.settle(400);

  // —— 我的 / 发起球局 ——
  await reset(); await load();
  await pg.evaluate(() => { typeof go === 'function' ? go('me') : (UI.tab = 'me'); render() }); await pg.settle(600);
  t('我的：随缘约球入口', /随缘约球/.test(await txt('.av-megroup') || ''), await txt('.av-megroup'));
  t('入口只有一个', await pg.evaluate(() => document.querySelectorAll('.av-megroup').length) === 1);
  t('入口排在列表里面（不掉到别的栏）', await pg.evaluate(() => { const g = document.querySelector('.av-megroup'); return !document.querySelector('.me2') || !!g.closest('.me2') }));
  t('入口不排第一', await pg.evaluate(() => { const g = document.querySelector('.me2 .av-megroup'); return !g || !!g.previousElementSibling }));
  await pg.evaluate(() => { typeof go === 'function' ? go('disc') : (UI.tab = 'disc'); render() }); await pg.settle(300);
  await pg.evaluate(() => { const b = document.querySelector('[data-a="create"]'); b && b.click() }); await pg.settle(700);
  t('发起球局页不放有空时间入口（功能独立，不耦合）', !(await pg.$('.av-sheet,[data-av="pick"]')) && !/选择有空时间/.test(await pg.evaluate(() => document.body.innerText)));
  await pg.evaluate(() => { avClose(); typeof closeSheet === 'function' && closeSheet() }); await pg.settle(400);

  // —— 失望后的偶遇：空日停一会才浮上来，只一次 ——
  const shown = () => pg.$('#sheet.show .av-sheet,#mbg.show .av-sheet');
  const fresh = async (waits = {}) => { await reset(); await pg.evaluate(w => { typeof closeSheet === 'function' && closeSheet(); typeof closeModal === 'function' && closeModal(); UI.detail && closeDetail(); if (avWebShell()) { UI.sel = null; UI.page = 0 } else UI.day = 0;
    PN_BAR_SHOWN = true; pnBarClose(); clearTimeout(AV.timer); AV.spot = ''; AV.picked = null; AV.empties.clear(); NBQ_PROMPT.any = false; NBQ_PROMPT.held = null; UI.landing = null; if (typeof NBQ_INTRO !== 'undefined') NBQ_INTRO.deep = false;
    Object.assign(AV_WAIT, { empty: 600, again: 150, full: 200 }, w) }, waits) };
  t('默认停留约 3 秒', await pg.evaluate(() => W0.empty === 3000));
  const EV = () => pg.evaluate(() => window.EVS.splice(0));
  await pg.evaluate(() => { window.EVS = []; window.TRACK0 = track; track = (n, p) => n.startsWith('avail_') && EVS.push(n + ':' + (p && (p.act || p.from) || '')) });
  await pg.evaluate(() => { window.PS = PARTS.slice(); for (let i = PARTS.length - 1; i >= 0; i--) if (PARTS[i].user_id === ME.id) PARTS.splice(i, 1) });   // 未来 7 天没有球局的人
  const empty = async () => { await pg.evaluate(() => { api.list = () => [] }); await load() };
  await fresh({ empty: 2000 }); await empty();
  t('空日：先照常是原来的空状态，不马上弹', !(await shown()) && !!(await pg.$('.none')));
  await pg.settle(2000);
  const first = await txt('.av-sheet') || '';
  t('停一会：浮层「还有一种遇见方式」，两个按钮', /还有一种遇见方式/.test(first) && /留下时间/.test(first) && /暂不需要/.test(first), first);
  t('浮层不用赌运气字眼、不催人', !/运气|碰|撒网|找球友/.test(first), first);
  t('记下出现', (await EV()).includes('avail_nudge:shown'));
  await click('.av-sheet [data-av="meetNo"]');
  t('暂不需要：关掉、记下', !(await shown()) && (await EV()).includes('avail_nudge:dismiss'));
  await pg.evaluate(() => { AV.spot = ''; NBQ_PROMPT.any = false; render() }); await pg.settle(1000);
  t('只此一次：再停多久也不出', !(await shown()));

  // 第二个空日：不用再等那么久
  await fresh({ empty: 20000 }); await empty(); await pg.settle(300);
  t('第一个空日还在等', !(await shown()));
  await pg.evaluate(() => { if (avWebShell()) UI.page = 1; else UI.day = 1; render() }); await pg.settle(800);
  t('看到第二个空日：很快浮上来', /还有一种遇见方式/.test(await txt('.av-sheet') || ''), await txt('.av-sheet'));
  await pg.evaluate(() => avClose()); await pg.settle(300); await EV();

  // 点一项就存（现成局那条路另有用例，这里固定没有）
  await pg.evaluate(() => { window.FIT0 = nbqAvailFit; nbqAvailFit = () => null });
  for (const [preset, label, ok] of [['after', '下班以后', s => s.part >= 3 && s.dow > 0 && s.dow < 6], ['weekend', '周末白天', s => s.part <= 2 && (s.dow === 0 || s.dow === 6)]]) {
    await fresh(); await empty(); await pg.settle(1000);
    await click('.av-sheet [data-av="meetGo"]');
    const two = await txt('.av-sheet') || '';
    t(`${label}：第二屏三个选择，没有保存按钮`, /哪些时间方便打球/.test(two) && /下班以后/.test(two) && /周末白天/.test(two) && /自己挑/.test(two) && !(await pg.$('.av-sheet [data-av="save"]')), two);
    await click(`.av-sheet [data-p="${preset}"]`);
    const slots = await pg.evaluate(() => (FAKE.log.filter(x => x[0] === 'put').pop()?.[2].slots || []).map(s => ({ part: s.part, dow: new Date(s.day + 'T00:00:00Z').getUTCDay() })));
    t(`${label}：一点就存上，时段都对`, slots.length > 0 && slots.every(ok), slots);
    t(`${label}：浮层收起，轻提示`, !(await shown()) && /已记下，有消息通知你/.test(await txt('#toast') || ''), [await txt('#toast'), await txt('#sheet.show,#mbg.show'), await pg.evaluate(() => [AV.sheet, AV.saving])]);
    const ev = await EV(); t(`${label}：记下点开和保存`, ev.includes('avail_nudge:tap') && ev.includes('avail_save:meet_' + preset), ev);
    await pg.settle(1200); t(`${label}：飞向「我的」的小图标自己消失`, !(await pg.$('.av-fly')));
  }
  await pg.evaluate(() => { nbqAvailFit = FIT0 });
  await fresh(); await empty(); await pg.settle(1000); await click('.av-sheet [data-av="meetGo"]'); await click('.av-sheet [data-av="own"]');
  t('自己挑：整张时间格', await pg.evaluate(() => document.querySelectorAll('.av-sheet .av-cell').length) === 35);

  // 不该出的时候
  for (const [why, set] of [['已经留过时间', () => { FAKE.state.slots = [{ day: avDay(3), part: 1 }] }], ['从链接 / 推送进来', () => { NBQ_INTRO.deep = true }], ['这次出过别的提示', () => { NBQ_PROMPT.any = true }],
    ['以前手动关过提示条', () => { localStorage.setItem('nbq_avail', JSON.stringify({ nudge: { dismissed: 1 } })) }], ['未来 7 天有球局', () => { const g = GAMES.find(x => x.status === 'open' && +new Date(x.starts_at) > +NOW && dOff(V(x).start) < 7); PARTS.push({ game_id: g.id, user_id: ME.id, status: 'approved', role: 'player' }) }]]) {
    await fresh(); await pg.evaluate(() => { window.PZ = PARTS.slice() }); await pg.evaluate(set); await empty(); await pg.settle(1000);
    t('不出：' + why, !(await shown()), await txt('.av-sheet'));
    await pg.evaluate(() => { PARTS.length = 0; PARTS.push(...PZ) });
  }
  if (!web) {   // 开着 Club Social 时，没有球友局的那天是另一种空行
    await fresh(); await empty(); await pg.evaluate(() => { clearTimeout(AV.timer); AV.spot = ''; const n = document.querySelector('#calView .none'); if (n) n.className = 'csn-nogame'; avMeetWatch() }); await pg.settle(1000);
    t('Club Social 开着：没有球友局的那天同样浮上来', /还有一种遇见方式/.test(await txt('.av-sheet') || ''), await txt('.av-sheet'));
    await pg.evaluate(() => avClose()); await pg.settle(300);
  }
  if (web) {   // 电脑端开着 Club Social：这几天没有球友局时是一张空格子，俱乐部场次在下面单独一块
    await fresh(); await empty(); await pg.evaluate(() => { clearTimeout(AV.timer); AV.spot = ''; const n = document.querySelector('#colC .none'); if (n) n.outerHTML = '<div class="card ag"><div class="ag-grid"></div></div><div class="card ag csn-box"><button class="gc row-csn"></button></div>'; avMeetWatch() }); await pg.settle(1000);
    t('电脑端 Club Social 开着：这几天没有球友局同样浮上来', /还有一种遇见方式/.test(await txt('.av-sheet') || ''), await txt('.av-sheet'));
    await pg.evaluate(() => avClose()); await pg.settle(300);
  }
  await fresh(); await pg.evaluate(() => { const d = document.createElement('div'); d.id = 'mpPage'; d.className = 't-cover'; document.body.appendChild(d) }); await empty(); await pg.evaluate(() => { clearTimeout(AV.timer); AV.spot = ''; avMeetWatch() }); await pg.settle(1000);
  t('地图页开着：浮层不盖上去', !(await shown()), await txt('.av-sheet'));
  await pg.evaluate(() => { document.querySelectorAll('.t-cover').forEach(x => x.remove()); clearTimeout(AV.timer) });
  await fresh(); await pg.evaluate(() => { api.list = L }); await load(); await pg.settle(900);
  t('不出：这天有球局', !(await shown()) && await pg.evaluate(() => avDayGames(0).length === 0 || !document.querySelector('.none')));

  // —— 点开进不去的局 ——
  for (const [st, want] of [['full', true], ['cancelled', true], ['rejected', true], ['host', false]]) {
    await fresh(); await pg.evaluate(() => { api.list = L }); await load();
    const id = await pg.evaluate(k => { window.PZ = PARTS.slice(); window.GS = GAMES.map(g => ({ ...g }));
      const g = GAMES.find(x => x.host_id !== ME.id && x.status === 'open'); g.starts_at = new Date(+dayAt(2, '14:00')).toISOString();
      if (k === 'full') { const n = g.spots || 1; for (let i = 0; i < 4; i++) if (V(g).spots > 0) PARTS.push({ game_id: g.id, user_id: Object.keys(USERS).filter(u => u !== ME.id && u !== g.host_id)[i], status: 'approved', role: 'player' }) }
      else if (k === 'rejected') PARTS.push({ game_id: g.id, user_id: ME.id, status: 'rejected', role: 'player' }); else { g.status = 'cancelled'; if (k === 'host') g.host_id = ME.id; else PARTS.push({ game_id: g.id, user_id: ME.id, status: 'approved', role: 'player' }) }
      render(); avOpenGame(g.id); return g.id }, st);
    await pg.settle(900);
    t(`点开局（${st}）：详情里不再塞卡片`, !(await pg.$('.av-full')));
    t(`点开局（${st}）：${want ? '浮层出现' : '自己取消的不出'}`, !!(await shown()) === want, [id, await pg.evaluate(() => [stateOf(V(GAMES.find(g => g.id === AV.picked))), avMeetWhy()])]);
    await pg.evaluate(() => { avClose(); UI.detail && closeDetail(); if (avWebShell()) UI.sel = null; PARTS.length = 0; PARTS.push(...PZ); GAMES.forEach((x, i) => Object.assign(x, GS[i])); render() }); await pg.settle(400);
  }
  await pg.evaluate(() => { PARTS.length = 0; PARTS.push(...PS); track = TRACK0; api.list = L; Object.assign(AV_WAIT, { empty: 1e7, again: 1e7, full: 1e7 }); clearTimeout(AV.timer) });

  // —— 约好了：聊天里两个球场 ——
  await reset();
  const gid = await pg.evaluate(() => { const th = THREADS.find(x => x.game_id && GAMES.some(g => g.id === x.game_id) && (c => (c.isHost || c.mine === 'approved') && !c.past && c.status !== 'cancelled')(V(GAMES.find(g => g.id === x.game_id)))); if (!th) return null;
    for (let i = MSGS.length - 1; i >= 0; i--) if (MSGS[i].tid === th.id && MSGS[i].from === ME.id) MSGS.splice(i, 1); const g = GAMES.find(x => x.id === th.game_id); window.TBDG = g; g.note = GAME_TBD; render(); return th.game_id });
  if (gid) {
    await pg.evaluate(([i, g]) => { FAKE.state.intro = { ...i, game_id: g, courts: ['甲球场', '乙球场'] } }, [intro, gid]); await load();
    t('首页：场地未订', /场地未订/.test(await txt('[data-av="chat"]') || ''), await txt('.av-host'));
    t('各处场名显示场地待定', await pg.evaluate(g => V(GAMES.find(x => x.id === g)).v.short === '场地待定', gid));
    await click('[data-av="chat"]'); await pg.settle(900);
    const has = await pg.$('.cx-msgs .av-courts');
    if (!has) console.log('chat', JSON.stringify(await pg.evaluate(g => ({ th: !!document.querySelector('.cx-th'), btn: !!document.querySelector(`[data-cx="game"][data-g="${g}"]`), i: avIntro() && [avIntro().game_id, avIntro().courts], mine: THREADS.filter(t => t.game_id === g).map(t => tMsgs(t).filter(m => m.from === ME.id).length) }), gid)));
    t('聊天里提一句附近球场', !!has, await txt('.av-courts'));
    if (has) { t('球场只是背景提示：没有按钮，输入框不预填', await pg.evaluate(() => !document.querySelector('.av-courts button, .av-courts [data-av]') && (document.getElementById('cxIn') || {}).value === '')); t('两个球场都写出来', /甲球场.*乙球场/.test(await txt('.av-courts') || ''));
      t('聊天：说清怎么订场', /场地未定，请商量订场。订好后由.*在球局中更新球场/.test(await txt('.av-courts') || ''), await txt('.av-courts'));
      t('聊天短句换成订场的话', /我来订场.*你订方便吗？.*这个时间可以改一下吗？/.test(await txt('.cx-quick') || ''), await txt('.cx-quick'));
      t('聊天标题：场地待定', /场地待定/.test(await txt('.cx-hd') || ''), await txt('.cx-hd')) }
  }
  // —— 场地待定的球局详情：不给导航和地图链接；发起人可以一下确认就订这里 ——
  await pg.evaluate(() => { typeof closeSheet === 'function' && closeSheet(); typeof closeModal === 'function' && closeModal() }); await reset(); await pg.settle(400);
  const hid = await pg.evaluate(() => { const g = window.TBDG; window.H0 = g.host_id; g.host_id = ME.id; render(); avOpenGame(g.id); return g.id }); await pg.settle(900);
  const place = await pg.evaluate(() => { const e = document.querySelector(avWebShell() ? '#colR .pass-place' : '#dBody .pass-place'); return e && { t: e.textContent, href: e.getAttribute('href') } });
  t('详情：场地待定、没有地图链接', !!place && /场地待定.*还没订场/.test(place.t) && !place.href, place);
  t('详情：发起人有「确认场地：…」', /确认场地：/.test(await txt('.av-booked') || ''), await txt('.av-booked'));
  const edits = [];   // 改球局走服务器：记下发了什么；写完的重读在这里当作「服务器已改好」
  await pg.route('https://nanbanqiu.app/api/games/*', r => { edits.push([r.request().method(), r.request().url().split('/').pop(), r.request().postDataJSON()]); return r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }) });
  await pg.evaluate(g => { nbqRefresh = async () => { GAMES.find(x => x.id === g).note = ''; return true } }, hid);
  await click('.av-booked [data-av="booked"]'); await pg.settle(600);
  t('确认场地：发给服务器的是清掉占位说明', JSON.stringify(edits) === JSON.stringify([['PATCH', hid, { note: '' }]]), edits);
  await pg.evaluate(() => { nbqRefresh = async () => false });
  t('确认后场名回来', await pg.evaluate(g => { const c = V(GAMES.find(x => x.id === g)); return !c.v.tbd && c.v.short !== '场地待定' }, hid));
  t('确认后按钮消失', !(await pg.$('.av-booked')));
  await pg.evaluate(() => { TBDG.host_id = H0; typeof closeDetail === 'function' && UI.detail && closeDetail() }); await pg.settle(300);
  // —— 两次读交错：先发的后到，不能盖掉后发的结果 ——
  await reset();
  t('旧的读晚到不盖新的', await pg.evaluate(async () => { const get = AV.net.get, old = { day: avDay(2), part: 2 }; let release;
    AV.net.get = () => new Promise(r => { release = () => r({ ok: true, data: { off: false, slots: [old], last: [], intro: null, gone: null } }) });
    const first = avLoad(true); AV.net.get = get; FAKE.state.slots = []; await avLoad(true); release(); await first; return AV.sel.size === 0 }));
  t('球局数据没少', await pg.evaluate(() => GAMES.length) >= keep);
  t('页面没有报错', !errs.length, errs.slice(0, 4));
  await b.close();
}
(async () => {
  for (const web of [false, true]) try { await run(web) } catch (e) { T((web ? '网页端' : '手机端') + ' 脚本异常', false, e.message) }
  console.log(`avail: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})();
