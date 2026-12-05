// 新用户资料页（#778 步骤 0）：真实模式（nanbanqiu.app + 假 Supabase + 有状态的假 /api），两端走真实按钮。
//   问题 A：「姓」填中文（张）→ 当作没填、照常注册（不拦、不 422）；填 z / Zhang → 发 Z；服务端 422 invalid 时有人话提示、按钮恢复可点。
//   问题 B：新用户注册（含没点档位用默认）→ 请求里 utr_estimated 为真（注册页只有自选档位，不是「正式」水平）。
// 先红后绿：本文件的 A、B 组断言在修复前实测为红（填「张」会发出 last_initial="张"、只显示笼统报错），见 PR 描述。
const { chromium } = require('playwright'); const { pinOldProfile } = require('../lib/np_profile.js');   // 本文件专测旧弹层（#778 步骤 3 起 PWA 默认整页，新页见 np_profile_v3）
 const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
const SB = 'https://xosrdkrkfxkdrwldfhac.supabase.co', ME = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', V1 = '11111111-1111-4111-8111-111111111111';
const VENUES = [{ id: V1, name: 'Test Tennis Club', short_name: 'Test TC', suburb: 'Malvern', surfaces: ['hard'], courts: 4, lights: true, indoor: false, booking_url: null, lat: -37.86, lng: 145.03 }];
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const f of ['南伴球_PWA.html', '南伴球_Web.html']) {
    const W = f.includes('Web'), tag = s => `${W ? 'Web' : 'PWA'} ${s}`;
    const ctx = await b.newContext({ viewport: W ? { width: 1360, height: 860 } : { width: 390, height: 844 } });
    await pinOldProfile(ctx);
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
    pg.settle = ms => new Promise(r => setTimeout(r, ms));
    const S = { registered: false, regs: [], failNext: null, me: null };
    const J = (r, s, d) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(d) });
    await pg.route('https://nanbanqiu.app/**', r => { const u = new URL(r.request().url()); if (!u.pathname.startsWith('/api/')) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, f)) });
      const m = r.request().method(), p = u.pathname, pd = r.request().postData(), body = pd ? JSON.parse(pd) : null;
      if (p === '/api/venues') return J(r, 200, { venues: VENUES });
      if (p === '/api/games') return J(r, 200, { games: [] });
      if (p === '/api/games/mine') return J(r, 200, { games: [], participants: [], profiles: {} });
      if (p === '/api/me' && m === 'GET') return J(r, 200, S.registered ? { registered: true, user: S.me } : { registered: false });
      if (p === '/api/me/register') { S.regs.push(body);   // 和 server/api/handler.mjs 同一套校验：last_initial 只收单个英文字母
        if (S.failNext) { const e = S.failNext; S.failNext = null; return J(r, 422, { error: e }) }
        if (body.last_initial != null && !/^[A-Za-z]$/.test(body.last_initial)) return J(r, 422, { error: 'invalid', detail: 'last_initial' });
        S.registered = true; S.me = { id: ME, member_no: 1288, nickname: body.nickname, last_initial: body.last_initial, utr: body.utr, utr_estimated: body.utr_estimated, avatar_kind: 'letter', avatar_animal: null, avatar_color: 'paper', card_theme: 'court', created_at: new Date().toISOString(), club_ids: [] };
        return J(r, 200, { registered: true, user: S.me }) }
      if (p === '/api/events') return J(r, 200, { ok: true });
      if (p === '/api/push/key') return J(r, 404, { error: 'push_unavailable' });
      return J(r, 404, { error: 'not_found' }) });
    await pg.route(SB + '/**', r => { const u = r.request().url(), H = { 'access-control-allow-origin': '*' };
      const x = u.includes('/otp') ? {} : u.includes('/verify') ? { access_token: 'AT', refresh_token: 'RT', expires_in: 3600, user: { id: 'sb-1', phone: '61412345678' } } : null;
      r.fulfill({ status: x ? 200 : 204, contentType: 'application/json', headers: H, body: x ? JSON.stringify(x) : '' }) });
    await pg.route('https://cdnjs.cloudflare.com/**', r => r.abort()); await pg.route('https://basemaps.cartocdn.com/**', r => r.abort());
    // 登录到「填资料」这一步（新号码）
    const toProfile = async () => { S.registered = false;
      await pg.goto('https://nanbanqiu.app/'); await pg.settle(800); await pg.evaluate(() => localStorage.clear()); await pg.reload(); await pg.settle(800);
      await pg.evaluate(() => { openAuth(null) }); await pg.settle(300); await pg.fill('#ph', '0412 345 678'); await pg.click('[data-a="sendCode"]'); await pg.settle(400); await pg.waitForFunction(() => typeof document.querySelector('#otp')?.oninput === 'function'); await pg.fill('#otp', '123456');
      await pg.waitForSelector('#npName', { timeout: 10000 }); await pg.settle(300) };
    const submit = async (name, last, pick) => {   // pick：点一档水平（null = 不点，用默认）
      await pg.fill('#npName', name); await pg.fill('#npLast', last);
      if (pick != null) { await pg.click(`[data-nlv="${pick}"]`); await pg.settle(200); await pg.fill('#npName', name); await pg.fill('#npLast', last) }   // 点档位会整张重画，草稿靠 data-keep 保留
      await pg.check('#npAdult'); await pg.click('[data-a="npDone"]'); await pg.settle(900) };

    // ---- 问题 A ----
    await toProfile();
    T(tag('A：「姓」输入框：标签「姓」、占位写 Zhang、能打完整个姓'), await pg.evaluate(() => { const i = document.getElementById('npLast'); return !!i && (i.placeholder.includes('Zhang') && i.maxLength >= 10) }), 0);
    await submit('Newbie', '张', null);
    const a1 = { regs: S.regs.slice(), err: await pg.evaluate(() => (document.getElementById('npErr') || {}).textContent || ''), btn: await pg.evaluate(() => { const x = document.querySelector('[data-a="npDone"]'); return x ? !x.disabled : null }) };
    T(tag('A：「姓」填中文 → 照常注册成功，当作没填（last_initial 为空），不弹「姓」的报错'), S.regs.length === 1 && S.regs[0].last_initial == null && S.registered === true && !a1.err.includes('英文'), [S.regs, a1.err]);
    await toProfile(); S.regs.length = 0;
    await submit('Newbie', 'Zhang', null);
    T(tag('A：「姓」填 Zhang → 发的是 Z'), S.regs.length === 1 && S.regs[0].last_initial === 'Z', S.regs);
    await toProfile(); S.regs.length = 0;
    await submit('Newbie', 'z', null);
    T(tag('A：「姓」填 z → 发的是 Z'), S.regs.length === 1 && S.regs[0].last_initial === 'Z', S.regs);
    await toProfile(); S.regs.length = 0;
    await submit('Newbie', '', null);
    T(tag('A：「姓」留空 → 照常注册，last_initial 为空'), S.regs.length === 1 && S.regs[0].last_initial == null, S.regs);

    // ---- 问题 B ----
    await toProfile(); S.regs.length = 0; S.registered = false;
    await submit('Newbie', 'z', null);
    T(tag('B：没点水平（默认）→ utr_estimated 为真'), S.regs.length >= 1 && S.regs[S.regs.length - 1].utr_estimated === true, S.regs);
    await toProfile(); S.regs.length = 0; S.registered = false;
    await submit('Newbie', '', 1.5);
    T(tag('B：点了「刚开始学」一档 → utr_estimated 为真'), S.regs.length >= 1 && S.regs[S.regs.length - 1].utr_estimated === true, S.regs);

    // ---- 服务端 422 invalid：人话提示 + 按钮恢复 ----
    await toProfile(); S.regs.length = 0; S.registered = false; S.failNext = 'invalid';
    await submit('Newbie', 'z', null);
    const e1 = { err: await pg.evaluate(() => (document.getElementById('npErr') || {}).textContent || ''), btn: await pg.evaluate(() => { const x = document.querySelector('[data-a="npDone"]'); return x ? !x.disabled : null }) };
    T(tag('服务端 422 invalid → 提示不是笼统的「出了点问题」'), e1.err !== '' && !e1.err.includes('出了点问题'), e1);
    T(tag('服务端 422 失败后 → 按钮恢复可点'), e1.btn === true, e1);
    T(tag('全程没有页面报错'), errs.length === 0, errs);
    await ctx.close();
  }
  await b.close(); console.log(`\nnp_profile: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})();
