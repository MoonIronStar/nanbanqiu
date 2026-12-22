// nbq-allow: demo-mode #1339（演示模式旧测试：迁到真实模式后删这行）
// 新用户资料页 v3 整页（#778 步骤 3，开关 NBQ_FLOW_PROFILE_ON；只有 PWA 端有 NbqFlow）。
//   开关关：仍是旧弹层（有 18 岁复选框、不带 pact）——旧路径一个字节不变的行为守卫。
//   开关开：整页（标题「欢迎来到南伴球 👋」、昵称 + 姓 + 三档水平、按钮「开始约球」、18 岁 / 条款 / 球友约定改小字紧跟按钮）；
//          提交 adult:true + pact:true；档位 1.5 / 3 / 5（暂定，#103 统一后再改一处）、一律 utr_estimated；姓填中文当没填；
//          失败后按钮恢复、输入不丢；成功后账号已记球友约定（pactGate 不再弹）。
// 先红后绿：本文件在没有 nbqFlowProfile 时全红（见 PR 描述）。键盘 / 输入法真机项由所有者确认（owner_todos nbqflow-profile-device-check）。
const { chromium } = require('playwright'); const { pinOldProfile } = require('../lib/np_profile.js'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
const SB = 'https://xosrdkrkfxkdrwldfhac.supabase.co', ME = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', V1 = '11111111-1111-4111-8111-111111111111';
const VENUES = [{ id: V1, name: 'Test Tennis Club', short_name: 'Test TC', suburb: 'Malvern', surfaces: ['hard'], courts: 4, lights: true, indoor: false, booking_url: null, lat: -37.86, lng: 145.03 }];
const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const on of [false, true]) for (const H of [844, 667]) {
    if (!on && H !== 844) continue;
    const tag = s => `${on ? '开' : '关'}${H === 844 ? '' : '·' + H + '高'} ${s}`;
    const ctx = await b.newContext({ viewport: { width: 390, height: H }});   // 不用 iOS UA：Safari 浏览器里登录前会先弹「添加到主屏幕」（a2hs 闸），和资料页无关
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    pg.settle = ms => new Promise(r => setTimeout(r, ms));
    if (!on) await pinOldProfile(ctx);   // 开 = 不设任何本地值，测正式站默认；关 = 显式钉旧弹层（nbq_ff_profile=0）
    const S = { registered: false, regs: [], failNext: null, me: null };
    const J = (r, s, d) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(d) });
    await pg.route('https://nanbanqiu.app/**', r => { const u = new URL(r.request().url()); if (!u.pathname.startsWith('/api/')) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, '南伴球_PWA.html')) });
      const m = r.request().method(), p = u.pathname, pd = r.request().postData(), body = pd ? JSON.parse(pd) : null;
      if (p === '/api/venues') return J(r, 200, { venues: VENUES });
      if (p === '/api/games') return J(r, 200, { games: [] });
      if (p === '/api/games/mine') return J(r, 200, { games: [], participants: [], profiles: {} });
      if (p === '/api/me' && m === 'GET') return J(r, 200, S.registered ? { registered: true, user: S.me } : { registered: false });
      if (p === '/api/me/register') { S.regs.push(body);   // 和 server/api/handler.mjs 同一套：adult 必须为 true；pact 可选，为 true 时记 pact_accepted_at
        if (S.failNext) { const e = S.failNext; S.failNext = null; return typeof e === 'number' ? J(r, e, { error: 'db_unavailable' }) : J(r, 422, { error: e }) }
        if (body.adult !== true) return J(r, 422, { error: 'adult_required' });
        if (body.last_initial != null && !/^[A-Za-z]$/.test(body.last_initial)) return J(r, 422, { error: 'invalid', detail: 'last_initial' });
        S.registered = true; S.me = { id: ME, member_no: 1288, nickname: body.nickname, last_initial: body.last_initial, utr: body.utr, utr_estimated: body.utr_estimated, avatar_kind: 'letter', avatar_animal: null, avatar_color: 'paper', card_theme: 'court', pact_accepted_at: body.pact === true ? '2026-11-27T05:00:00Z' : null, club_ids: [], gender: null, created_at: new Date().toISOString() };
        return J(r, 200, { registered: true, user: S.me }) }
      if (p === '/api/invites') return J(r, 200, { invites: [], profiles: {} });
      if (p === '/api/profiles') return J(r, 200, { profiles: {} });
      if (p === '/api/me/rackets') return J(r, 200, { rackets: [] });
      if (p === '/api/blocks') return J(r, 200, { blocks: [] });
      if (p === '/api/buddies') return J(r, 200, { buddies: [], requests: [] });
      if (p === '/api/reports/mine') return J(r, 200, { reports: [] });
      if (p === '/api/me/after') return J(r, 200, { after: [] });
      if (p === '/api/me/badges') return J(r, 200, { badges: [] });
      if (p === '/api/events') return J(r, 200, { ok: true });
      if (p === '/api/push/key') return J(r, 404, { error: 'push_unavailable' });
      return J(r, 404, { error: 'not_found' }) });
    await pg.route(SB + '/**', r => { const u = r.request().url(), H2 = { 'access-control-allow-origin': '*' };
      const x = u.includes('/otp') ? {} : u.includes('/verify') ? { access_token: 'AT', refresh_token: 'RT', expires_in: 3600, user: { id: 'sb-1', phone: '61412345678' } } : null;
      r.fulfill({ status: x ? 200 : 204, contentType: 'application/json', headers: H2, body: x ? JSON.stringify(x) : '' }) });
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    const toProfile = async () => { S.registered = false; S.regs.length = 0;
      await pg.goto('https://nanbanqiu.app/'); await pg.settle(800);
      await pg.evaluate(o => { localStorage.clear(); if (!o) localStorage.setItem('nbq_ff_profile', '0') }, on); await pg.reload(); await pg.settle(800);
      await pg.evaluate(() => { openAuth(null) }); await pg.settle(300);
      await pg.fill('#ph', '0412 345 678'); await pg.click('[data-a="sendCode"]'); await pg.waitForSelector('#otp');   // 登录仍是旧弹层（登录整页开关 nbq_ff_flow 没开），只测资料页
      // 验证码框的输入监听在页面里延后 ~350ms 才挂上，机器慢时固定等待会填早：等资料页出现，没出现就清空重填（最多 4 次，不靠固定延时）
      const sel = on ? '#nbqflow #npName' : '#sheet #npName'; let ok = false;
      for (let k = 0; k < 4 && !ok; k++) { await pg.settle(500); await pg.fill('#otp', '').catch(() => {}); await pg.fill('#otp', '123456').catch(() => {}); ok = await pg.waitForSelector(sel, { timeout: 3000 }).then(() => true, () => false) }
      await pg.settle(300); return ok };
    const text = () => pg.evaluate(() => (document.querySelector('#nbqflow') || document.querySelector('#sheet') || document.body).innerText);
    const submit = async (name, last, lvLabel) => {
      await pg.fill('#npName', name); await pg.fill('#npLast', last);
      if (lvLabel) await pg.click(`.opt.eq button:has-text("${lvLabel}")`);
      await pg.click('.nf-cta'); await pg.settle(900) };

    if (!(await toProfile())) { T(tag('资料页按预期出现'), false); await ctx.close(); continue }
    if (!on) {
      // ---- 关：旧弹层不变 ----
      T(tag('旧弹层：不是整页，有 18 岁复选框与 Home Club / 性别 / UTR'), await pg.evaluate(() => !document.querySelector('#nbqflow') && !!document.querySelector('#sheet #npAdult') && /Home Club/.test(document.querySelector('#sheet').innerText) && /UTR/.test(document.querySelector('#sheet').innerText)));
      T(tag('开关值为关'), (await pg.evaluate(() => typeof NBQ_FLOW_PROFILE_ON !== 'undefined' && NBQ_FLOW_PROFILE_ON)) === false);
      await pg.fill('#npName', 'Old'); await pg.check('#npAdult'); await pg.click('[data-a="npDone"]'); await pg.settle(900);
      T(tag('旧弹层提交：adult 为 true、不带 pact（小字没给用户看过球友约定，不能替他同意）'), S.regs.length === 1 && S.regs[0].adult === true && !('pact' in S.regs[0]), S.regs);
      T(tag('无脚本错误'), errs.length === 0, errs); await ctx.close(); continue;
    }
    // ---- 开：整页 ----
    T(tag('正式站默认（不设任何本地值）：开关为开、是整页（不是旧弹层）'), await pg.evaluate(() => NBQ_FLOW_PROFILE_ON === true && !!document.querySelector('#nbqflow') && !document.querySelector('#sheet #npName') && NbqFlow.step() === 'profile'));
    T(tag('整页接在旧登录弹层之后：底下的旧验证码弹层与遮罩已收起（没有残留 show）'), await pg.evaluate(() => !document.querySelector('#sheet').classList.contains('show') && !document.querySelector('#sbg').classList.contains('show') && !UI.sheetBack));
    const t = await text();
    T(tag('文案：标题 / 字段 / 三档 / 按钮 / 小字'), t.includes('欢迎来到南伴球 👋') && t.includes('昵称') && t.includes('姓') && t.includes('刚入门') && t.includes('能对拉') && t.includes('能打比赛') && t.includes('开始约球') && t.includes('球友约定') && t.includes('用户协议') && t.includes('隐私政策') && t.includes('18'), t);
    T(tag('不出现：UTR 数字 / Home Club / 性别 / 复选框 / 步进按钮'), await pg.evaluate(() => { const r = document.querySelector('#nbqflow'); return !/UTR|Home Club|性别|女生|男生/.test(r.innerText) && !r.querySelector('input[type=checkbox]') && !r.querySelector('.utrin') && !/\d\.\d/.test(r.querySelector('.opt.eq').innerText) }));
    T(tag('默认「能对拉」选中，且是 radiogroup（aria-checked）'), await pg.evaluate(() => { const bs = [...document.querySelectorAll('#nbqflow .opt.eq button')]; return bs.length === 3 && bs.filter(x => x.classList.contains('on')).map(x => x.textContent).join() === '能对拉' && document.querySelector('#nbqflow .opt.eq').getAttribute('role') === 'radiogroup' && bs.every(x => x.getAttribute('role') === 'radio' && x.getAttribute('aria-checked') === String(x.classList.contains('on'))) }));
    T(tag('从旧弹层带来的非三档数值（如 3.5）→ 落回默认「能对拉」，NP.ntrp 同步为 3'), await (async () => { await pg.evaluate(() => { NP.ntrp = 3.5; openNewProfile() }); await pg.settle(300); return pg.evaluate(() => NP.ntrp === 3 && [...document.querySelectorAll('#nbqflow .opt.eq button.on')].map(x => x.textContent).join() === '能对拉') })());
    T(tag('昵称与姓同一行：顶部对齐、姓框 128 宽、昵称占剩余宽度；占位文字「比如 Jason」「比如 Zhang」；两个字段都有标签'), await pg.evaluate(() => { const a = document.querySelector('#npName').getBoundingClientRect(), c = document.querySelector('#npLast').getBoundingClientRect(); return Math.abs(a.top - c.top) < 1 && Math.abs(c.width - 128) < 2 && a.width > c.width && document.querySelector('#npName').placeholder === '比如 Jason' && document.querySelector('#npLast').placeholder === '比如 Zhang' && /昵称/.test(document.querySelector('#npName').parentNode.innerText) && /姓/.test(document.querySelector('#npLast').parentNode.innerText) && !/选填/.test(document.querySelector('#npLast').parentNode.innerText) }));
    const L = await pg.evaluate(() => { const t = document.querySelector('.nf-t').getBoundingClientRect(), c = document.querySelector('.nf-cta').getBoundingClientRect(), n = document.querySelector('#nbqflow .fine'), foot = document.querySelector('.nf-foot'), h = innerHeight;
      return { r: t.top / h, ctaBottom: c.bottom, h, consentInNote: !!n && /同意/.test(n.textContent) && n.getBoundingClientRect().top >= c.bottom - 1 && n.getBoundingClientRect().top - c.bottom < 60, footHasConsent: !!foot && /同意|协议|隐私|约定/.test(foot.textContent), focused: document.activeElement && document.activeElement.id } });
    T(tag('版面契约：标题在屏高 15%–40%（矮屏不加留白，只要求在 40% 内）'), H === 844 ? L.r >= .15 && L.r <= .4 : L.r <= .4, L);
    if (H === 844) T(tag('版面契约：主按钮底边 ≤ 屏高 −346pt（键盘预算）'), L.ctaBottom <= L.h - 346, L);
    else {   // 矮屏（SE / 8 一类）：三个字段放不进「屏高 −346pt」，所以要求整页可滚动 + 滚一下按钮就在可视区 + 回车能提交（见下）
      const sc = await pg.evaluate(() => { const r = document.querySelector('#nbqflow'); const ov = getComputedStyle(r).overflowY; document.querySelector('.nf-cta').scrollIntoView({ block: 'end' }); const c = document.querySelector('.nf-cta').getBoundingClientRect(); return { ov, bottom: c.bottom, h: innerHeight } });
      T(tag('矮屏：整页可滚动，滚一下主按钮完整在可视区'), sc.ov === 'auto' && sc.bottom <= sc.h, sc); await pg.evaluate(() => { document.querySelector('#nbqflow').scrollTop = 0 }) }
    T(tag('版面契约：同意文字紧跟主按钮（note），页脚里没有同意 / 条款文字'), L.consentInNote && !L.footHasConsent, L);
    T(tag('聚焦：自动聚焦昵称（第一个输入框）'), L.focused === 'npName', L);
    T(tag('实时预览：还没输入昵称时显示示例 N / Nan Ban Qiu（灰）；输入就换成自己的'), await pg.evaluate(() => { const v = document.querySelector('#npPv'); return v.classList.contains('ghost') && v.querySelector('.np-av').textContent === 'N' && v.querySelector('b').textContent === 'Nan Ban Qiu' }));
    T(tag('实时预览：昵称 Jason + 姓 Zhang → 头像 J、名字「Jason Z.」；昵称 Nan Ban Qiu（姓空）→ N / Nan Ban Qiu；中文昵称 小毛 → 头像「小」；中文姓不加后缀'), await (async () => { const rd = () => pg.evaluate(() => { const v = document.querySelector('#npPv'); return v.querySelector('.np-av').textContent + '|' + v.querySelector('b').textContent + '|' + v.classList.contains('ghost') }); const out = []; await pg.fill('#npName', 'Jason'); await pg.fill('#npLast', 'Zhang'); out.push(await rd()); await pg.fill('#npLast', ''); await pg.fill('#npName', 'Nan Ban Qiu'); out.push(await rd()); await pg.fill('#npName', '小毛'); out.push(await rd()); await pg.fill('#npLast', '张'); out.push(await rd()); await pg.fill('#npName', ''); await pg.fill('#npLast', ''); out.push(await rd()); return out.join(' ; ') === 'J|Jason Z.|false ; N|Nan Ban Qiu|false ; 小|小毛|false ; 小|小毛|false ; N|Nan Ban Qiu|true' })());
    T(tag('水平说明在三个按钮下方（不在标签行），能对拉 = 「能稳定对拉10个回合以上」，不含 UTR 数字，点档位就地更新'), await (async () => { const row = () => pg.evaluate(() => { const h = document.querySelector('#npLvHint'), g = document.querySelector('#nbqflow .np-lv'); return { below: h.getBoundingClientRect().top >= g.getBoundingClientRect().bottom, t: h.textContent, noNum: !/\d\.\d|UTR/.test(h.textContent) } }); const o = []; for (const l of ['刚入门', '能对拉', '能打比赛']) { await pg.click(`#nbqflow .np-lv button:has-text("${l}")`); o.push(await row()) } await pg.click(`#nbqflow .np-lv button:has-text("能打比赛")`); return o.every(x => x.below && x.noNum) && o.map(x => x.t).join('|') === '刚开始学，还在练基本功|能稳定对拉10个回合以上|会发球，打过比赛' })());
    // 点档位：不整页重画（输入框同一个节点、已输入的昵称与焦点不丢，中文输入法组合期不被打断）
    await pg.fill('#npName', '小毛'); await pg.evaluate(() => { document.querySelector('#npName').__keep = 1 });
    await pg.click('.opt.eq button:has-text("能打比赛")'); await pg.settle(150);
    T(tag('点档位：不重画（昵称节点还在、值不丢），选中态与 aria-checked 同步'), await pg.evaluate(() => { const n = document.querySelector('#npName'); const on = [...document.querySelectorAll('#nbqflow .opt.eq button')].filter(x => x.classList.contains('on')); return n.__keep === 1 && n.value === '小毛' && on.length === 1 && on[0].textContent === '能打比赛' && on[0].getAttribute('aria-checked') === 'true' }));
    // 回车：昵称 → 跳到「姓」；输入法拼写中的回车不跳不提交；「姓」里回车 = 提交
    await pg.fill('#npName', 'Enter'); await pg.focus('#npName');
    await pg.evaluate(() => { document.querySelector('#npName').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, cancelable: true })) });
    T(tag('回车（输入法拼写中）：不跳转、不提交'), await pg.evaluate(() => document.activeElement.id === 'npName') && S.regs.length === 0);
    await pg.keyboard.press('Enter'); T(tag('回车（昵称）：焦点跳到「姓」、不提交'), await pg.evaluate(() => document.activeElement.id === 'npLast') && S.regs.length === 0);
    // 小字里点《球友约定》：就地展开，不叠弹层（closeSheet 会把整页关掉）
    await pg.click('#nbqflow [data-nfpact]'); await pg.settle(150);
    T(tag('点《球友约定》：就地展开全文，整页还在'), await pg.evaluate(() => !!document.querySelector('#nbqflow') && !!document.querySelector('#nbqflow .pact') && NbqFlow.step() === 'profile'));
    // ---- 校验 ----
    await pg.fill('#npName', '  '); await pg.click('.nf-cta'); await pg.settle(200);
    const e0 = await pg.evaluate(() => ({ err: document.querySelector('#nfErr').textContent, step: NbqFlow.step(), last: document.querySelector('#npLast').value }));
    T(tag('昵称为空 → 页内红字「请填写昵称」、不发请求'), e0.err === '请填写昵称' && S.regs.length === 0, [e0, S.regs]);
    await pg.fill('#npName', 'wx12345678'); await pg.fill('#npLast', 'Zhang'); await pg.click('.nf-cta'); await pg.settle(200);
    const e1 = await pg.evaluate(() => ({ err: document.querySelector('#nfErr').textContent, name: document.querySelector('#npName').value, last: document.querySelector('#npLast').value }));
    T(tag('昵称含联系方式 → 沿用 NICK_BAD 提示、不发请求、已输入的不清空'), e1.err !== '' && S.regs.length === 0 && e1.name === 'wx12345678' && e1.last === 'Zhang', [e1, S.regs]);
    // ---- 提交：中文姓当没填；默认档 3；adult + pact ----
    // 姓必填：留空 / 中文姓 → 页内提示「请用英文填写姓，比如 Zhang」，不发请求，已输入的不清空
    await pg.fill('#npName', 'Newbie'); await pg.fill('#npLast', ''); await pg.click('.nf-cta'); await pg.settle(300);
    const r0 = await pg.evaluate(() => ({ err: (document.querySelector('#nfErr') || document.querySelector('#npErr')).textContent, name: document.querySelector('#npName').value }));
    T(tag('姓留空 → 提示「请用英文填写姓，比如 Zhang」、不发请求、昵称不清空'), r0.err === '请用英文填写姓，比如 Zhang' && S.regs.length === 0 && r0.name === 'Newbie', [r0, S.regs]);
    await pg.fill('#npLast', '张'); await pg.click('.nf-cta'); await pg.settle(300);
    T(tag('姓填中文 → 同样提示、不发请求'), (await pg.evaluate(() => (document.querySelector('#nfErr') || document.querySelector('#npErr')).textContent)) === '请用英文填写姓，比如 Zhang' && S.regs.length === 0, S.regs);
    await submit('Newbie', 'Zhang', null);
    T(tag('提交（前面点过「能打比赛」、姓 Zhang）：utr 5、estimated、adult、pact、last_initial 为 Z'), S.regs.length === 1 && S.regs[0].utr === 5 && S.regs[0].utr_estimated === true && S.regs[0].adult === true && S.regs[0].pact === true && S.regs[0].last_initial === 'Z' && S.regs[0].nickname === 'Newbie', S.regs);
    T(tag('成功：整页关闭、账号已记球友约定（pactGate 不再拦）'), await pg.evaluate(() => !document.querySelector('#nbqflow') && !!ME && !!ME.pact_at), await pg.evaluate(() => ({ flow: !!document.querySelector('#nbqflow'), err: (document.querySelector('#nfErr') || {}).textContent, busy: document.querySelector('.nf-cta') && document.querySelector('.nf-cta').textContent, me: ME && { pact_at: ME.pact_at } })));
    for (const [lab, v] of [['刚入门', 1.5], ['能打比赛', 5], ['能对拉', 3], [null, 3]]) {
      await toProfile(); await submit('Newbie', 'z', lab);
      T(tag(`${lab ? '选「' + lab + '」' : '不点档位（默认）'} utr ${v}、estimated、姓 z 发 Z`), S.regs.length === 1 && S.regs[0].utr === v && S.regs[0].utr_estimated === true && S.regs[0].last_initial === 'Z' && S.regs[0].pact === true, S.regs);
    }
    // ---- 失败：按钮恢复、输入不丢、能再次提交；连点只发一次 ----
    await toProfile(); S.failNext = 'invalid';
    await pg.fill('#npName', 'Retry'); await pg.fill('#npLast', 'Li'); await pg.click('.nf-cta'); await pg.settle(900);
    const f1 = await pg.evaluate(() => ({ err: document.querySelector('#nfErr').textContent, dis: document.querySelector('.nf-cta').disabled, ro: document.querySelector('#npName').readOnly, name: document.querySelector('#npName').value, last: document.querySelector('#npLast').value, cta: document.querySelector('.nf-cta').textContent, flow: !!document.querySelector('#nbqflow') }));
    T(tag('服务端 422 → 人话提示（不是笼统的「出了点问题」）、整页还在'), f1.err !== '' && !f1.err.includes('出了点问题') && f1.flow, f1);
    T(tag('失败后：按钮恢复可点、文字还是「开始约球」、输入框可改、昵称与姓不丢'), !f1.dis && !f1.ro && f1.cta === '开始约球' && f1.name === 'Retry' && f1.last === 'Li', f1);
    await pg.click('.nf-cta'); await pg.click('.nf-cta', { force: true }).catch(() => {}); await pg.settle(900);
    T(tag('失败后再点：注册成功；连点不重复提交（本轮共 2 次请求：1 失败 + 1 成功）'), S.registered === true && S.regs.length === 2, S.regs.length);
    // ---- 暂时性失败（正式站 11-27 反馈：新用户第一次点「出了点问题」，再点就过）：注册接口幂等，5xx 自动重发一次，用户只点一下 ----
    await toProfile(); S.failNext = 503; S.regs.length = 0;
    await pg.fill('#npName', 'Flaky'); await pg.fill('#npLast', 'Li'); await pg.click('.nf-cta'); await pg.settle(2500);
    T(tag('注册第一次 503：自动重发一次，用户只点一下就成功、整页关闭、无红字'), S.registered === true && S.regs.length === 2 && await pg.evaluate(() => !document.querySelector('#nbqflow') && !!ME), S.regs.length);
    // ---- 关闭：走 closeSheet，不记登录「放弃」（已过手机号 / 验证码页） ----
    await toProfile(); await pg.evaluate(() => { window.__nf = []; document.addEventListener('nbqflow', e => __nf.push(e.detail.flow + ':' + e.detail.kind)) });
    await pg.click('.nf-b[data-nf="close"]'); await pg.settle(300);
    T(tag('点 ✕：整页关闭，事件 profile:close'), await pg.evaluate(() => !document.querySelector('#nbqflow') && __nf.includes('profile:close')), await pg.evaluate(() => __nf));
    if (H === 844) {   // 衔接：登录整页（NbqFlow，nbq_ff_flow=1）→ 资料整页：同一个整页壳换内容，不叠两层、事件序列 close:otp → open:profile、旧弹层没被带出来
      await pg.evaluate(() => { localStorage.clear(); localStorage.setItem('nbq_ff_flow', '1') }); S.registered = false; S.regs.length = 0; await pg.reload(); await pg.settle(800);
      await pg.evaluate(() => { window.__ev = []; document.addEventListener('nbqflow', e => __ev.push(e.detail.flow + ':' + e.detail.kind + (e.detail.step ? ':' + e.detail.step : ''))); openAuth(null) }); await pg.settle(300);
      await pg.fill('#ph', '0412 345 678'); await pg.click('#nbqflow .nf-cta'); await pg.waitForSelector('#otp'); let ok2 = false;
      for (let k = 0; k < 4 && !ok2; k++) { await pg.settle(500); await pg.fill('#otp', '').catch(() => {}); await pg.fill('#otp', '123456').catch(() => {}); ok2 = await pg.waitForSelector('#nbqflow #npName', { timeout: 3000 }).then(() => true, () => false) }
      const j = await pg.evaluate(() => ({ n: document.querySelectorAll('#nbqflow').length, step: NbqFlow.step(), ev: __ev.join(), sheet: document.querySelector('#sheet').classList.contains('show') }));
      T(tag('登录整页 → 资料整页：只有一个整页壳、当前步 profile、旧弹层没出现'), ok2 && j.n === 1 && j.step === 'profile' && !j.sheet, j);
      T(tag('登录整页 → 资料整页：事件序列 login 整页先关、profile 再开（login_* 漏斗事件不变）'), /login:close:otp,profile:open:profile$/.test(j.ev), j.ev);
      await pg.fill('#npName', 'Combo'); await pg.fill('#npLast', 'Wu'); await pg.click('#nbqflow .nf-cta'); await pg.settle(900);
      T(tag('登录整页 → 资料整页：注册成功，整页关闭、已记球友约定'), S.regs.length === 1 && S.regs[0].pact === true && await pg.evaluate(() => !document.querySelector('#nbqflow') && !!ME && !!ME.pact_at), S.regs);
    }
    T(tag('无脚本错误'), errs.length === 0, errs);
    await ctx.close();
  }
  {   // 演示模式（NBQ_NET 为空，没连真实数据）：整页走 npFinish 的本地建号路径，参数和旧弹层一致，并记球友约定
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }), pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    pg.settle = ms => new Promise(r => setTimeout(r, ms));
    await pg.route('https://nanbanqiu.test/**', r => r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, '南伴球_PWA.html')) }));
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto('https://nanbanqiu.test/'); await pg.settle(800);
    const tg = s => '演示模式 ' + s;
    T(tg('没有 NBQ_NET、开关为开'), await pg.evaluate(() => !NBQ_NET && NBQ_FLOW_PROFILE_ON === true));
    await pg.evaluate(() => { window.__lg = null; const o = api.login; api.login = function (a) { window.__lg = a; return o.apply(this, arguments) }; NP.ntrp = 3; openNewProfile() }); await pg.settle(300);
    await pg.fill('#npName', 'Demo'); await pg.fill('#npLast', 'Zhang'); await pg.click('.opt.eq button:has-text("能打比赛")'); await pg.click('.nf-cta'); await pg.settle(600);
    const d = await pg.evaluate(() => ({ lg: window.__lg, flow: !!document.querySelector('#nbqflow'), me: !!ME, pact: ME && !!ME.pact_at }));
    T(tg('本地建号参数：昵称 / 姓首字母 / 档位 5 / 未选性别与球场 / 同意版本都在'), !!d.lg && d.lg.name === 'Demo' && d.lg.last === 'Z' && d.lg.ntrp === 5 && d.lg.gender === null && Array.isArray(d.lg.home_club_ids) && d.lg.home_club_ids.length === 0 && !!d.lg.adult_confirmed_at && !!d.lg.terms_version && !!d.lg.privacy_version, d);
    T(tg('成功：整页关闭、已登录、已记球友约定（pact_at）'), !d.flow && d.me && d.pact, d);
    T(tg('无脚本错误'), errs.length === 0, errs); await ctx.close();
  }
  await b.close(); console.log(`\nnp_profile_v3: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})();
