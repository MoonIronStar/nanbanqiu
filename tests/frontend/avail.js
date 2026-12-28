// 「留个时间」前台（Issue #1676，NBQ_AVAIL_ON）：两端各走一遍。接口用假的（AV.net 换掉），只验页面行为；
//   撮合和权限在 tests/pg/avail，展示时机的规则在 tests/unit/avail_rules。查不到：真机触摸手感、iOS 键盘、真推送。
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
  await pg.evaluate(fake);
  const load = async () => { await pg.evaluate(async () => { await avLoad(true); render() }); await pg.settle(400) };
  const click = async sel => { await pg.evaluate(s => { const e = document.querySelector(s); if (!e) throw new Error('没有 ' + s); e.click() }, sel); await pg.settle(500) };
  const txt = sel => pg.evaluate(s => { const e = document.querySelector(s); return e ? e.textContent.replace(/\s+/g, ' ').trim() : null }, sel);
  const reset = () => pg.evaluate(() => { localStorage.setItem('nbq_avail', JSON.stringify({ done: GAMES.map(V).filter(c => c.end < NOW).map(c => 'played:' + c.id) }));   /* 演示数据里前两天打过的局不在各条用例里问「还打吗」 */ AV.moment = null; AV.nudgeDay = null; AV.seen = new Set(); AV.opened = false; FAKE.log.length = 0; FAKE.peers = []; FAKE.state = { off: false, slots: [], last: [], intro: null, gone: null }; avClose() });
  const keep = await pg.evaluate(() => { window.ALL = GAMES.slice(); return ALL.length });
  // 不删球局（演示数据别处按 id 引用）：不要的挪到 60 天后
  const games = fn => pg.evaluate(f => { const test = new Function('g', 'c', 'return ' + f); GAMES.forEach(g => { g.__at = g.__at || g.starts_at; g.starts_at = g.__at; if (!test(g, V(g))) g.starts_at = new Date(+new Date(g.__at) + 60 * 864e5).toISOString() }); render() }, fn);
  // —— 这天没局 ——
  await pg.evaluate(() => { window.L = api.list; api.list = () => [] }); await load();
  t('没局日：给「选择有空时间」', /选择有空时间/.test(await txt('.av-empty') || ''), await txt('.av-empty'));
  t('没局日：标题上方的点阵图标保留', !!(await pg.$('.av-empty > .av-glyph')));
  const lamp = await pg.evaluate(() => { const l = [...document.querySelectorAll('.av-empty .av-lamp')]; return { x: l.map(e => e.getAttribute('x')), y: l.map(e => e.getAttribute('y')), anim: l.map(e => getComputedStyle(e).animationName + ' ' + getComputedStyle(e).animationDelay), defs: document.querySelectorAll('#av-core').length } });
  t('图标：上下两格同一列、同时亮（两个人的同一段时间）', lamp.x.length === 2 && lamp.x[0] === lamp.x[1] && lamp.y[0] !== lamp.y[1] && lamp.anim[0] === lamp.anim[1] && /^av-lamp /.test(lamp.anim[0]) && lamp.defs === 1, lamp);
  t('没局日：文案不说「找球友」', !/帮我找|正在找|找球友/.test(await txt('.av-empty') || ''), await txt('.av-empty'));
  const bt = await pg.evaluate(() => { const c = document.querySelector('.av-empty').getBoundingClientRect(), r = e => document.querySelector(e).getBoundingClientRect(), p = r('.av-empty [data-av="pickDay"]'), a = r('.av-empty .av-alt'); return { card: c.width, pw: p.width, ph: p.height, ah: a.height } });
  t('没局日：主按钮随字宽不撑满，两个按钮点按高度 ≥ 44', bt.pw < bt.card * .8 && bt.ph >= 44 && bt.ah >= 44, bt);
  t('没局日：原来的空状态收起', await pg.evaluate(() => [...document.querySelectorAll('.none')].every(e => e.classList.contains('av-hidden'))));
  await click('.av-empty [data-av="pickDay"]');
  t('从空日卡片进来只问这一天：5 段一排', await pg.evaluate(() => document.querySelectorAll('.av-sheet .av-part').length === 5 && !document.querySelector('.av-sheet .av-grid')) && /今天什么时间有空？/.test(await txt('.av-sheet') || ''), await txt('.av-sheet'));
  t('还没选：主按钮灰着', await pg.evaluate(() => document.querySelector('[data-av="save"]').disabled));
  await pg.evaluate(() => [...document.querySelectorAll('.av-part:not([disabled])')].pop().click()); await pg.settle(200);
  t('点一段 → 按钮写明留下哪段', /保存 · 今天晚上/.test(await txt('[data-av="save"]') || ''), await txt('[data-av="save"]'));
  await click('.av-sheet [data-av="more"]');
  t('选择其他日期：展开整张格子，已选的带过去', await pg.evaluate(() => !!document.querySelector('.av-sheet .av-grid') && AV.draft.size === 1));
  await pg.evaluate(() => { document.querySelector('.av-cell.on').click() }); await pg.settle(200);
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
  t('保存后不弹浮层，轻提示', !(await pg.$('#sheet.show .av-sheet,#mbg.show .av-sheet')) && /记下了/.test(await txt('#toast') || ''), await txt('#toast'));
  t('请求里是 3 个时段', await pg.evaluate(() => FAKE.log.filter(x => x[0] === 'put').pop()[2].slots.length) === 3);
  t('首页：一行等待状态', /替你留意着/.test(await txt('.av-status') || ''), await txt('.av-host'));
  t('不再出现「帮你留意 / 找球友」', !/帮你留意着|找球友/.test(await txt('.av-host') || ''));
  await click('.av-status .av-hit');
  t('点开能改：主按钮「保存修改」，次按钮「停止匹配」', /保存修改/.test(await txt('[data-av="save"]')) && /停止匹配/.test(await txt('.av-sheet [data-av="clear"]') || ''), await txt('.av-sheet'));
  await click('.av-sheet [data-av="clear"]');
  t('清除后卡片消失', !(await pg.$('.av-status')));

  // —— 只问一天：和别的天已留的时间合并，不覆盖 ——
  await reset(); await pg.evaluate(() => { api.list = () => []; FAKE.state.slots = [{ day: avDay(3), part: 1 }] }); await load();
  await click('.av-empty [data-av="pickDay"]');
  await pg.evaluate(() => [...document.querySelectorAll('.av-part:not([disabled])')].pop().click()); await click('.av-sheet [data-av="save"]');
  t('只问一天的保存：别的天的时间还在', await pg.evaluate(() => { const p = FAKE.log.filter(x => x[0] === 'put').pop()[2].slots; return p.length === 2 && p.some(s => s.day === avDay(3) && s.part === 1) && p.some(s => s.day === avDay(0) && s.part === 4) }), await pg.evaluate(() => FAKE.log));

  // —— 有人也想打 ——
  await reset(); await pg.evaluate(() => { FAKE.peers = [{ day: avDay(avHomeDay()), part: 4 }] }); await load();
  t('没局日且有人想打：标题说出来，不给人数和是谁', /有球友有空/.test(await txt('.av-empty') || '') && !/\d 人/.test(await txt('.av-empty')), await txt('.av-empty'));
  await click('.av-empty [data-av="pickDay"]');
  t('「我也有空」：那个时段已经选上，一下就能存', await pg.evaluate(() => AV.draft.size === 1 && !document.querySelector('[data-av="save"]').disabled));
  await pg.evaluate(() => avClose()); await pg.settle(300);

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

  // —— 没约上不另说 / 临近 / 没碰上 / 事后 ——
  await reset(); await pg.evaluate(() => { FAKE.state.gone = { id: 'g9' }; FAKE.state.slots = [{ day: avDay(3), part: 1 }] }); await load();
  t('没约上：只回到等待行，不出卡不出层', /替你留意着/.test(await txt('.av-status') || '') && !/没约上/.test(await txt('.av-host') || ''), await txt('.av-host'));
  await reset(); await pg.evaluate(() => { FAKE.state.slots = [{ day: avDay(1), part: 3 }] }); await load();
  t('临近还没配上：仍是等待行，只多一个发起球局', /替你留意着.*发起球局/.test(await txt('.av-status') || '') && !/修改/.test(await txt('.av-status') || ''), await txt('.av-host'));
  t('临近的卡点时间仍能改', !!(await pg.$('.av-status .av-hit[data-av="edit"]')));
  await reset(); await pg.evaluate(() => { FAKE.state.slots = [{ day: avDay(4), part: 3 }] }); await load();
  t('还早：只有一句话', /替你留意着/.test(await txt('.av-status') || '') && !/发起球局/.test(await txt('.av-status') || ''), await txt('.av-host'));
  await reset(); await pg.evaluate(() => { FAKE.state.last = [{ day: avDay(-1), part: 2 }] }); await load();
  t('这周没碰上', /下周继续匹配？.*沿用到下周.*发起球局.*暂不/.test(await txt('.av-lapse') || ''), await txt('.av-host'));
  await click('[data-av="notNext"]'); await load(); t('先不用 → 不再出', !(await pg.$('.av-lapse')));
  await reset(); await load(); await pg.evaluate(() => { AV.moment = { ev: 'cancelled', key: nbqAvailKey(avDay(2), 2) }; render() }); await pg.settle(300);
  t('局取消卡', /已取消/.test(await txt('.av-moment') || ''), await txt('.av-host'));
  await click('.av-moment [data-av="take"]');
  t('我有空 → 存上这个时间', await pg.evaluate(() => FAKE.log.some(x => x[0] === 'put' && x[2].slots.length === 1 && x[2].slots[0].part === 2)));

  // —— 下周照旧：上一次没配上的时间，挪到下一个同一天 ——
  await reset(); await pg.evaluate(() => { FAKE.state.last = [{ day: avDay(-1), part: 2 }] }); await load();
  await click('[data-av="again"]');
  t('沿用到下周 → 存上下一个同一天同一段', await pg.evaluate(() => { const p = FAKE.log.filter(x => x[0] === 'put').pop(); return !!p && JSON.stringify(p[2].slots) === JSON.stringify([{ day: avDay(6), part: 2 }]) }), await pg.evaluate(() => FAKE.log));
  await pg.evaluate(() => avClose()); await pg.settle(300);

  // —— 和上次一样：只填进格子，不自动存 ——
  await reset(); await pg.evaluate(() => { FAKE.state.last = [{ day: avDay(-1), part: 2 }] }); await load(); await pg.evaluate(() => avPick('status')); await pg.settle(400);
  t('格子上方：沿用上次 · 周几哪段', /沿用上次 · .+下午/.test(await txt('.av-again') || ''), await txt('.av-sheet'));
  await click('.av-again');
  t('点了只填进格子，不写服务器', await pg.evaluate(() => AV.draft.size === 1 && !FAKE.log.some(x => x[0] === 'put')) && !(await pg.$('.av-again')));
  await pg.evaluate(() => avClose()); await pg.settle(300);
  await reset(); await pg.evaluate(() => { FAKE.state.slots = [{ day: avDay(3), part: 1 }]; FAKE.state.last = [{ day: avDay(-1), part: 2 }] }); await load(); await pg.evaluate(() => avPick('status')); await pg.settle(400);
  t('已经有留着的时间：不出「和上次一样」', !(await pg.$('.av-again')));
  await pg.evaluate(() => avClose()); await pg.settle(300);
  // —— 打完两天内都问，第三天不问 ——
  for (const [ago, want] of [[-2, 'played'], [-3, null]]) {
    await reset(); await load();
    const got = await pg.evaluate(a => { const PS = PARTS.slice(), GS = GAMES.map(g => ({ ...g }));
      for (let i = PARTS.length - 1; i >= 0; i--) if (PARTS[i].user_id === ME.id) PARTS.splice(i, 1);
      GAMES.forEach(g => { g.starts_at = new Date(+new Date(g.starts_at) + 60 * 864e5).toISOString() });
      const g = GAMES.find(x => x.host_id !== ME.id && x.status === 'open'); g.starts_at = new Date(+dayAt(a, '14:00')).toISOString();
      PARTS.push({ game_id: g.id, user_id: ME.id, status: 'approved', role: 'player' }); if (!PARTS.some(p => p.game_id === g.id && p.user_id === g.host_id && p.status === 'approved')) PARTS.push({ game_id: g.id, user_id: g.host_id, status: 'approved', role: 'host' });
      localStorage.removeItem('nbq_avail'); AV.moment = null; NBQ_PROMPT.any = false; render(); const ev = AV.moment && AV.moment.ev;
      PARTS.length = 0; PARTS.push(...PS); GAMES.forEach((x, i) => Object.assign(x, GS[i])); AV.moment = null; render(); return ev }, ago);
    t(`打完 ${-ago} 天：${want ? '还问' : '不问了'}`, got === want, got);
  }

  // —— 事后问一次：按球局现状自己算出来（申请没排上 / 局取消 / 昨天打完）；本次出过别的提示就不问 ——
  for (const [name, ev, set] of [['申请没排上', 'declined', 'rejected'], ['局取消', 'cancelled', 'cancelled'], ['昨天打完', 'played', 'played']]) {
    await reset(); await load();
    const got = await pg.evaluate(async kind => {
      window.PS = PARTS.slice(); window.GS = GAMES.map(g => ({ ...g }));
      for (let i = PARTS.length - 1; i >= 0; i--) if (PARTS[i].user_id === ME.id) PARTS.splice(i, 1);
      GAMES.forEach(g => { g.starts_at = new Date(+new Date(g.starts_at) + 60 * 864e5).toISOString() });
      const g = GAMES.find(x => x.host_id !== ME.id && x.status === 'open'), mine = st => PARTS.push({ game_id: g.id, user_id: ME.id, status: st, role: 'player' });
      g.starts_at = new Date(+dayAt(kind === 'played' ? -1 : 2, '14:00')).toISOString();
      if (kind === 'rejected') mine('rejected');
      if (kind === 'cancelled') { mine('approved'); g.status = 'cancelled' }
      if (kind === 'played') { mine('approved'); if (!PARTS.some(p => p.game_id === g.id && p.user_id === g.host_id && p.status === 'approved')) PARTS.push({ game_id: g.id, user_id: g.host_id, status: 'approved', role: 'host' }) }
      const run = other => { localStorage.removeItem('nbq_avail'); AV.moment = null; NBQ_PROMPT.any = other; render(); return AV.moment && AV.moment.ev };
      const blocked = run(true), shown = run(false), again = (AV.moment = null, render(), AV.moment && AV.moment.ev);
      PARTS.length = 0; PARTS.push(...PS); GAMES.forEach((x, i) => Object.assign(x, GS[i])); AV.moment = null; NBQ_PROMPT.any = false; render();
      return { blocked, shown, again } }, set);
    t(`事后：${name} → 问一次`, got.shown === ev && !got.again, got);
    t(`事后：${name}，本次出过别的提示就不问`, !got.blocked, got);
  }

  // —— 推荐提醒开关 ——
  await reset(); await pg.evaluate(() => { api.list = L; FAKE.state.slots = [{ day: avDay(2), part: 1 }]; FAKE.state.notify = true }); await load();
  await click('.av-status .av-hit');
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

  // —— 提示条 ——
  await reset(); await pg.evaluate(() => { api.list = L }); await games('!(c.isHost||c.mine)');
  // 演示数据里有两场固定的「我的」球局（h11 / h12）：把我从参与记录里拿掉，才是「未来 7 天没有球局」的人
  await pg.evaluate(() => { window.PS = PARTS.slice(); for (let i = PARTS.length - 1; i >= 0; i--) if (PARTS[i].user_id === ME.id) PARTS.splice(i, 1); render() });
  const day = await pg.evaluate(() => { for (let o = 1; o < 7; o++) if (avDayGames(o).length) return o; return -1 });
  if (day >= 0) {
    await load();
    await pg.evaluate(o => { if (typeof NBQ_PROMPT !== 'undefined') { NBQ_PROMPT.any = false; NBQ_PROMPT.held = null } UI.landing = null; if (typeof NBQ_INTRO !== 'undefined') NBQ_INTRO.deep = false; AV.opened = false; AV.seen = new Set([0, 1, 2]); AV.nudgeDay = null; if (avWebShell()) UI.page = o; else UI.day = o; render() }, day);
    await pg.settle(400);
    const shown = await pg.$('.av-nudge');
    const info = await pg.evaluate(() => ({ intro: typeof nbqIntroShowing === 'function' && nbqIntroShowing(), has: avHasGame(), seen: AV.seen.size, mem: avMem().nudge }));
    info.mine = await pg.evaluate(() => GAMES.map(V).filter(c => !c.past && c.status !== 'cancelled' && (c.isHost || c.mine) && dOff(c.start) < 7).map(c => [c.id, c.isHost, c.mine]));
    t('看过几天没约上：出提示条', !!shown || info.intro, info);
    if (shown) {
      const fl = await pg.evaluate(() => { const e = document.querySelector('.av-float'); if (!e) return null; const r = e.getBoundingClientRect(), bar = document.getElementById('tabbar'), top = bar ? bar.getBoundingClientRect().top : innerHeight; return { pos: getComputedStyle(e).position, on: r.height > 0 && r.top >= 0 && r.bottom <= top + 1, r: [r.top, r.bottom], top } });
      t('提示条浮在首页底部：不用滚到列表末尾就看得见，不压底栏', !!fl && fl.pos === 'sticky' && fl.on, fl);
      for (const [why, set, unset] of [['从链接 / 推送进来', 'NBQ_INTRO.deep = true', 'NBQ_INTRO.deep = false'], ['这次点开过球局', 'AV.opened = true', 'AV.opened = false'], ['出过别的提示', 'NBQ_PROMPT.any = true', 'NBQ_PROMPT.any = false']]) {
        await pg.evaluate(([s, o]) => { localStorage.removeItem('nbq_avail'); eval(s); AV.nudgeDay = null; if (avWebShell()) UI.page = o; else UI.day = o; render() }, [set, day]); await pg.settle(300);
        t('提示条不出：' + why, !(await pg.$('.av-nudge')));
        await pg.evaluate(s => eval(s), unset);
      }
      await pg.evaluate(o => { localStorage.removeItem('nbq_avail'); AV.nudgeDay = null; if (avWebShell()) UI.page = o; else UI.day = o; render() }, day); await pg.settle(300);
      await click('[data-av="dismiss"]'); t('关掉就没了', !(await pg.$('.av-nudge'))); t('静默记下了', await pg.evaluate(() => avMem().nudge.quietUntil > avToday())) }
  }

  await pg.evaluate(() => { PARTS.length = 0; PARTS.push(...PS) });

  // —— 我的 / 发起球局 ——
  await reset(); await games('true'); await load();
  await pg.evaluate(() => { typeof go === 'function' ? go('me') : (UI.tab = 'me'); render() }); await pg.settle(600);
  t('我的：随缘约球入口', /随缘约球/.test(await txt('.av-megroup') || ''), await txt('.av-megroup'));
  t('入口只有一个', await pg.evaluate(() => document.querySelectorAll('.av-megroup').length) === 1);
  t('入口排在列表里面（不掉到别的栏）', await pg.evaluate(() => { const g = document.querySelector('.av-megroup'); return !document.querySelector('.me2') || !!g.closest('.me2') }));
  t('入口不排第一', await pg.evaluate(() => { const g = document.querySelector('.me2 .av-megroup'); return !g || !!g.previousElementSibling }));
  await pg.evaluate(() => { typeof go === 'function' ? go('disc') : (UI.tab = 'disc'); render() }); await pg.settle(300);
  await pg.evaluate(() => { const b = document.querySelector('[data-a="create"]'); b && b.click() }); await pg.settle(700);
  t('发起球局页不放有空时间入口（功能独立，不耦合）', !(await pg.$('.av-sheet,[data-av="pick"]')) && !/选择有空时间/.test(await pg.evaluate(() => document.body.innerText)));
  await pg.evaluate(() => { avClose(); typeof closeSheet === 'function' && closeSheet() }); await pg.settle(400);

  // —— 满员局 ——
  const full = await pg.evaluate(() => { const c = GAMES.map(V).find(c => stateOf(c) === 'full' && avOff(avIso(c.start)) >= 0 && nbqAvailPartOf(avHour(c.start)) !== null && avSlotOpen(avOff(avIso(c.start)), nbqAvailPartOf(avHour(c.start))) && !c.isHost && !c.mine && !blockedPair(ME.id, c.host_id)); return c ? c.id : null });
  if (full) {
    await pg.evaluate(id => avOpenGame(id), full); await pg.settle(900);
    t('满员局详情：我有空', /本场已满.*我有空/.test(await txt('.av-full') || ''), await txt('.av-full'));
    await click('.av-full [data-av="take"]');
    t('点了就存上', await pg.evaluate(() => FAKE.log.some(x => x[0] === 'put' && x[2].slots.length === 1)));
    await pg.evaluate(() => { avClose(); typeof closeDetail === 'function' && closeDetail() }); await pg.settle(500);
  }

  // —— 局取消 / 没排上：详情里当场记一下 ——
  for (const [st, word] of [['cancelled', '球局已取消'], ['rejected', '未能加入球局'], ['host', '']]) {
    await reset(); await load();
    await pg.evaluate(k => { window.PS = PARTS.slice(); window.GS = GAMES.map(g => ({ ...g }));
      for (let i = PARTS.length - 1; i >= 0; i--) if (PARTS[i].user_id === ME.id) PARTS.splice(i, 1);
      GAMES.forEach(g => { g.starts_at = new Date(+new Date(g.starts_at) + 60 * 864e5).toISOString() });
      const g = GAMES.find(x => x.host_id !== ME.id && x.status === 'open'); g.starts_at = new Date(+dayAt(2, '14:00')).toISOString();
      if (k === 'rejected') PARTS.push({ game_id: g.id, user_id: ME.id, status: 'rejected', role: 'player' }); else { g.status = 'cancelled'; if (k === 'host') g.host_id = ME.id; else PARTS.push({ game_id: g.id, user_id: ME.id, status: 'approved', role: 'player' }) }
      NBQ_PROMPT.any = true; render(); avOpenGame(g.id) }, st); await pg.settle(900);
    const h = await txt('.av-full');
    t(`详情当场记：${word || '自己取消的局不出'}`, word ? !!h && h.includes(word) && /下午我有空.*选择其他时间/.test(h) : !h, h);
    if (word) { await click('.av-full [data-av="take"]'); t(`${word}：点一下就存上`, await pg.evaluate(() => FAKE.log.some(x => x[0] === 'put' && x[2].slots.length === 1 && x[2].slots[0].part === 2))) }
    await pg.evaluate(() => { avClose(); typeof closeDetail === 'function' && UI.detail && closeDetail(); if (avWebShell()) UI.sel = null; PARTS.length = 0; PARTS.push(...PS); GAMES.forEach((x, i) => Object.assign(x, GS[i])); NBQ_PROMPT.any = false; render() }); await pg.settle(400);
  }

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
