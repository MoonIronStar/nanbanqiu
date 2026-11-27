// 网页端新用户资料 v3（#778 网页端；开关 NBQ_FLOW_PROFILE_ON 与手机端共用，档位 NP_LV 共用）。
//   开关关（nbq_ff_profile=0）：仍是旧弹层（18 岁复选框 + Home Club / 性别 / UTR，不带 pact）——旧路径行为守卫。
//   开关开（正式站默认）：居中弹窗里换成 v3 内容，与手机端整页同字段 / 同档位 / 同提交：昵称 + 姓 + 三档水平 + 「开始约球」，
//          18 岁 / 条款 / 球友约定改小字；提交 adult:true + pact:true；一律 utr_estimated；姓填中文当没填；失败后按钮恢复、输入不丢。
//   仍是弹窗（网页端登录就是弹窗）：不出现 #nbqflow 整页。
// 先红后绿：本文件在没有 nbqWebProfile 时全红（见 PR 描述）。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
const SB = 'https://xosrdkrkfxkdrwldfhac.supabase.co', ME = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', V1 = '11111111-1111-4111-8111-111111111111';
const VENUES = [{ id: V1, name: 'Test Tennis Club', short_name: 'Test TC', suburb: 'Malvern', surfaces: ['hard'], courts: 4, lights: true, indoor: false, booking_url: null, lat: -37.86, lng: 145.03 }];
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const on of [false, true]) {
    const tag = s => `网页端 ${on ? '开' : '关'} ${s}`;
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript(() => { try { localStorage.setItem('nbq_ff_intro', '1') } catch (_) {} });
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    pg.settle = ms => new Promise(r => setTimeout(r, ms));

    const S = { registered: false, regs: [], failNext: null, me: null };
    const J = (r, s, d) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(d) });
    await pg.route('https://nanbanqiu.app/**', r => { const u = new URL(r.request().url()); if (u.pathname.startsWith('/vendor/')) return r.fulfill({ status: 200, contentType: u.pathname.endsWith('.css') ? 'text/css' : 'application/javascript', body: '' });   // 网页端会取 /vendor 下的第三方脚本：给空文件，别回 HTML（否则报 Unexpected token '<'）
      if (!u.pathname.startsWith('/api/')) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, '南伴球_Web.html')) });
      const m = r.request().method(), p = u.pathname, pd = r.request().postData(), body = pd ? JSON.parse(pd) : null;
      if (p === '/api/venues') return J(r, 200, { venues: VENUES });
      if (p === '/api/games') return J(r, 200, { games: [] });
      if (p === '/api/games/mine') return J(r, 200, { games: [], participants: [], profiles: {} });
      if (p === '/api/me' && m === 'GET') return J(r, 200, S.registered ? { registered: true, user: S.me } : { registered: false });
      if (p === '/api/me/register') { S.regs.push(body);   // 和 server/api/handler.mjs 同一套：adult 必须为 true；pact 可选，为 true 时记 pact_accepted_at
        if (S.failNext) { const e = S.failNext; S.failNext = null; return J(r, 422, { error: e }) }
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
      await pg.evaluate(o => { localStorage.clear(); localStorage.setItem('nbq_ff_intro', '1'); if (!o) localStorage.setItem('nbq_ff_profile', '0') }, on); await pg.reload(); await pg.settle(800);
      await pg.evaluate(() => { openAuth(null) }); await pg.settle(300);
      await pg.fill('#ph', '0412 345 678'); await pg.click('[data-a="sendCode"]'); await pg.waitForSelector('#otp'); let ok = false;
      for (let k = 0; k < 4 && !ok; k++) { await pg.settle(500); await pg.fill('#otp', '').catch(() => {}); await pg.fill('#otp', '123456').catch(() => {}); ok = await pg.waitForSelector('#modal #npName', { timeout: 3000 }).then(() => true, () => false) }
      await pg.settle(300); return ok };
    const text = () => pg.evaluate(() => document.querySelector('#modal').innerText);
    const submit = async (name, last, lvLabel) => {
      await pg.fill('#npName', name); await pg.fill('#npLast', last);
      if (lvLabel) await pg.click(`#modal .opt.eq button:has-text("${lvLabel}")`);
      await pg.click('#modal [data-a="npDone"]'); await pg.settle(900) };
    if (!(await toProfile())) { T(tag('资料页按预期出现'), false); await ctx.close(); continue }
    if (!on) {
      T(tag('旧弹层：有 18 岁复选框与 Home Club / 性别 / UTR，开关值为关'), await pg.evaluate(() => !!document.querySelector('#modal #npAdult') && /Home Club/.test(document.querySelector('#modal').innerText) && /性别/.test(document.querySelector('#modal').innerText) && NBQ_FLOW_PROFILE_ON === false));
      await pg.fill('#npName', 'Old'); await pg.check('#npAdult'); await pg.click('#modal [data-a="npDone"]'); await pg.settle(900);
      T(tag('旧弹层提交：adult 为 true、不带 pact（没给用户看过球友约定，不能替他同意）'), S.regs.length === 1 && S.regs[0].adult === true && !('pact' in S.regs[0]), S.regs);
      T(tag('无脚本错误'), errs.length === 0, errs); await ctx.close(); continue;
    }
    // ---- 开：弹窗里的 v3 内容 ----
    T(tag('正式站默认（不设任何本地值）：开关为开、仍是弹窗（没有 #nbqflow 整页）'), await pg.evaluate(() => NBQ_FLOW_PROFILE_ON === true && !document.querySelector('#nbqflow') && document.querySelector('#mbg').classList.contains('show')));
    const t = await text();
    T(tag('文案：标题 / 字段 / 三档 / 按钮 / 小字'), t.includes('欢迎来到南伴球 👋') && t.includes('昵称') && t.includes('姓') && t.includes('刚入门') && t.includes('能对拉') && t.includes('能打比赛') && t.includes('开始约球') && t.includes('球友约定') && t.includes('用户协议'), t);
    T(tag('不出现：UTR 数字 / Home Club / 性别 / 复选框 / 步进按钮'), await pg.evaluate(() => { const r = document.querySelector('#modal'); return !/UTR|Home Club|性别|女生|男生/.test(r.innerText) && !r.querySelector('input[type=checkbox]') && !r.querySelector('.utrin') }));
    T(tag('默认「能对拉」选中，radiogroup aria-checked 同步'), await pg.evaluate(() => { const bs = [...document.querySelectorAll('#modal .opt.eq button')]; return bs.length === 3 && bs.filter(x => x.classList.contains('on')).map(x => x.textContent).join() === '能对拉' && bs.every(x => x.getAttribute('aria-checked') === String(x.classList.contains('on'))) }));
    T(tag('「姓」与昵称同宽对齐'), await pg.evaluate(() => { const a = document.querySelector('#npName').getBoundingClientRect(), c = document.querySelector('#npLast').getBoundingClientRect(); return Math.abs(a.width - c.width) < 1 && Math.abs(a.left - c.left) < 1 }));
    T(tag('同意小字紧跟主按钮之后'), await pg.evaluate(() => { const c = document.querySelector('#modal [data-v3]').getBoundingClientRect(), n = document.querySelector('#modal .fine'); return !!n && /同意/.test(n.textContent) && n.getBoundingClientRect().top >= c.bottom - 1 && n.getBoundingClientRect().top - c.bottom < 60 }));
    await pg.fill('#npName', '小毛'); await pg.evaluate(() => { document.querySelector('#npName').__keep = 1 });
    await pg.click('#modal .opt.eq button:has-text("能打比赛")'); await pg.settle(150);
    T(tag('点档位：不重画（昵称节点还在、值不丢），选中态与 aria-checked 同步'), await pg.evaluate(() => { const n = document.querySelector('#npName'); const on = [...document.querySelectorAll('#modal .opt.eq button')].filter(x => x.classList.contains('on')); return n.__keep === 1 && n.value === '小毛' && on.length === 1 && on[0].textContent === '能打比赛' && on[0].getAttribute('aria-checked') === 'true' && NP.ntrp === 5 }));
    T(tag('水平说明：标签行右侧随选中档变白话说明（不含数字），点档位就地更新、选「能打比赛」后为「会发球，打过比赛」'), await pg.evaluate(() => { const h = document.querySelector('#npLvHint'); return !!h && h.closest('.lab') && h.textContent === '会发球，打过比赛' && !/\d/.test(h.textContent) }));
    T(tag('水平说明：三档各一句（刚开始学… / 能稳定对拉… / 会发球…）'), await (async () => { const out = []; for (const l of ['刚入门', '能对拉', '能打比赛']) { await pg.click(`#modal .opt.eq button:has-text("${l}")`); out.push(await pg.evaluate(() => document.querySelector('#npLvHint').textContent)) } await pg.click(`#modal .opt.eq button:has-text("能打比赛")`); return out.join('|') === '刚开始学，还在练基本功|能稳定对拉几个来回|会发球，打过比赛' })());
    await pg.fill('#npName', 'Enter'); await pg.focus('#npName');
    await pg.evaluate(() => { document.querySelector('#npName').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, cancelable: true })) });
    T(tag('回车（输入法拼写中）：不跳转、不提交'), await pg.evaluate(() => document.activeElement.id === 'npName') && S.regs.length === 0);
    await pg.keyboard.press('Enter'); T(tag('回车（昵称）：焦点跳到「姓」、不提交'), await pg.evaluate(() => document.activeElement.id === 'npLast') && S.regs.length === 0);
    await pg.click('#modal [data-nfpact]'); await pg.settle(150);
    T(tag('点《球友约定》：就地展开全文，弹窗还在'), await pg.evaluate(() => !!document.querySelector('#modal .pact') && !document.querySelector('#nfPact').hidden && !!document.querySelector('#modal #npName')));
    // ---- 校验 ----
    await pg.fill('#npName', '  '); await pg.click('#modal [data-a="npDone"]'); await pg.settle(200);
    T(tag('昵称为空 → 页内红字「请填写昵称」、不发请求'), (await pg.evaluate(() => document.querySelector('#npErr').textContent)) === '请填写昵称' && S.regs.length === 0, S.regs);
    await pg.fill('#npName', 'wx12345678'); await pg.fill('#npLast', 'Zhang'); await pg.click('#modal [data-a="npDone"]'); await pg.settle(200);
    const e1 = await pg.evaluate(() => ({ err: document.querySelector('#npErr').textContent, name: document.querySelector('#npName').value, last: document.querySelector('#npLast').value }));
    T(tag('昵称含联系方式 → NICK_BAD 提示、不发请求、已输入的不清空'), e1.err !== '' && S.regs.length === 0 && e1.name === 'wx12345678' && e1.last === 'Zhang', [e1, S.regs]);
    // ---- 提交 ----
    await submit('Newbie', '张', null);
    T(tag('提交（点过「能打比赛」、姓填中文）：utr 5、estimated、adult、pact、last_initial 为空、无 gender / 球场请求'), S.regs.length === 1 && S.regs[0].utr === 5 && S.regs[0].utr_estimated === true && S.regs[0].adult === true && S.regs[0].pact === true && S.regs[0].last_initial == null && S.regs[0].nickname === 'Newbie', S.regs);
    T(tag('成功：弹窗关闭、账号已记球友约定（pactGate 不再拦）'), await pg.evaluate(() => !document.querySelector('#mbg').classList.contains('show') && !!ME && !!ME.pact_at));
    for (const [lab, v] of [['刚入门', 1.5], ['能打比赛', 5], ['能对拉', 3], [null, 3]]) {
      await toProfile(); await submit('Newbie', 'z', lab);
      T(tag(`${lab ? '选「' + lab + '」' : '不点档位（默认）'} utr ${v}、estimated、姓 z 发 Z、带 pact`), S.regs.length === 1 && S.regs[0].utr === v && S.regs[0].utr_estimated === true && S.regs[0].last_initial === 'Z' && S.regs[0].pact === true, S.regs);
    }
    // ---- 失败：按钮恢复、输入不丢、能再次提交 ----
    await toProfile(); S.failNext = 'invalid';
    await pg.fill('#npName', 'Retry'); await pg.fill('#npLast', 'Li'); await pg.click('#modal [data-a="npDone"]'); await pg.settle(900);
    const f1 = await pg.evaluate(() => ({ err: document.querySelector('#npErr').textContent, dis: document.querySelector('#modal [data-v3]').disabled, name: document.querySelector('#npName').value, last: document.querySelector('#npLast').value, cta: document.querySelector('#modal [data-v3]').textContent }));
    T(tag('服务端 422 → 人话提示（不是笼统的「出了点问题」）'), f1.err !== '' && !f1.err.includes('出了点问题'), f1);
    T(tag('失败后：按钮恢复可点、文字还是「开始约球」、昵称与姓不丢'), !f1.dis && f1.cta === '开始约球' && f1.name === 'Retry' && f1.last === 'Li', f1);
    await pg.click('#modal [data-a="npDone"]'); await pg.settle(900);
    T(tag('失败后再点：注册成功（本轮共 2 次请求：1 失败 + 1 成功）'), S.registered === true && S.regs.length === 2, S.regs.length);
    T(tag('无脚本错误'), errs.length === 0, errs);
    await ctx.close();
  }
  {   // 演示模式（NBQ_NET 为空）：走 npDone 的本地建号路径，并记球友约定
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } }), pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    pg.settle = ms => new Promise(r => setTimeout(r, ms));
    await ctx.addInitScript(() => { try { localStorage.setItem('nbq_ff_intro', '1') } catch (_) {} });
    await pg.route('https://nanbanqiu.test/**', r => { const u = new URL(r.request().url()); if (u.pathname.startsWith('/vendor/')) return r.fulfill({ status: 200, contentType: u.pathname.endsWith('.css') ? 'text/css' : 'application/javascript', body: '' }); r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, '南伴球_Web.html')) }) });
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    await pg.goto('https://nanbanqiu.test/'); await pg.settle(800);
    const tg = s => '网页端演示模式 ' + s;
    T(tg('没有 NBQ_NET、开关为开'), await pg.evaluate(() => !NBQ_NET && NBQ_FLOW_PROFILE_ON === true));
    await pg.evaluate(() => { window.__lg = null; const o = api.login; api.login = function (a) { window.__lg = a; return o.apply(this, arguments) }; NP.ntrp = 3; openNewProfile() }); await pg.settle(300);
    await pg.fill('#npName', 'Demo'); await pg.fill('#npLast', 'Zhang'); await pg.click('#modal .opt.eq button:has-text("能打比赛")'); await pg.click('#modal [data-a="npDone"]'); await pg.settle(600);
    const d = await pg.evaluate(() => ({ lg: window.__lg, open: document.querySelector('#mbg').classList.contains('show'), me: !!ME, pact: ME && !!ME.pact_at }));
    T(tg('本地建号参数：昵称 / 姓首字母 / 档位 5 / 未选性别与球场 / 同意版本都在'), !!d.lg && d.lg.name === 'Demo' && d.lg.last === 'Z' && d.lg.ntrp === 5 && d.lg.gender === null && Array.isArray(d.lg.home_club_ids) && d.lg.home_club_ids.length === 0 && !!d.lg.adult_confirmed_at, d);
    T(tg('成功：弹窗关闭、已登录、已记球友约定（pact_at）'), !d.open && d.me && d.pact, d);
    T(tg('无脚本错误'), errs.length === 0, errs); await ctx.close();
  }
  await b.close(); console.log(`\nnp_profile_web: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})();
