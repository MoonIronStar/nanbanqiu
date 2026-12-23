// 登录交接的前台部分（11-14）：iPhone 的 Safari 里登录 → 页面的安装配置换成带一次性交接码的那份 → 桌面图标第一次打开（网址带 h=码）自动登录。
//   为什么：真机反馈「Safari 登录一次、添加到主屏幕后又要登录一次」。服务端的安全性质在 pg/api_handoff；这里测前台什么时候要码、什么时候换、换不成怎么办。
//   查什么：① Safari 登录后 manifest 指向 /api/manifest?h=码，码缓存在本机不重复要；退出登录后换回原样、缓存清掉
//           ② 带 h=码 打开（本机没登录）：换登录、读入「我」、地址栏里的码立刻去掉、之后续期走自家接口
//           ③ 码不对：照常是未登录的首页，不报错、不卡在「正在恢复登录」  ④ 本机已有登录：不去换
//           ⑤ 安卓不要码（浏览器和桌面图标本来共用登录）；服务器没启用（404）不影响登录
//   查不到什么：iPhone 是否真的把带码的启动网址记进桌面图标（真机清单）。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..'), F = '南伴球_PWA.html', SB = 'https://xosrdkrkfxkdrwldfhac.supabase.co';
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const AND = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';
const V1 = '11111111-1111-4111-8111-111111111111', ME = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', CODE = 'C'.repeat(43), RT = 'R'.repeat(43);
const USER = { id: ME, member_no: 1288, nickname: 'Sam', last_initial: 'L', utr: 5, utr_estimated: false, avatar_kind: 'letter', avatar_animal: null, avatar_color: 'paper', card_theme: 'court', created_at: new Date(Date.now() - 864e5).toISOString(), gender: 'f', club_ids: [], pact_accepted_at: new Date().toISOString() };
(async () => {
  const b = await chromium.launch({ executablePath: process.env.NBQ_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const _nc = b.newContext.bind(b); b.newContext = async o => { const c = await _nc(o); await c.addInitScript(() => { try { localStorage.setItem('nbq_ff_a2hs2', '0'); localStorage.setItem('nbq_ff_a2hs_policy', '0'); localStorage.setItem('nbq_ff_intro', '1') } catch (_) { } }); return c };   // 引导条：12-22 起澳网期间环境默认关（到 2027-02-01），这里显式开，测试不随日期变；本文件测的是旧引导（开关关）：2026-11-27 起正式站默认开，要显式写 0
  const open = async (ua, url, S = {}) => { const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, userAgent: ua }), pg = await ctx.newPage(), errs = [], api = []; pg.on('pageerror', e => errs.push(e.message));
    if (S.init) await (S.initRaw ? ctx.addInitScript(S.init) : ctx.addInitScript(S.init, S.initArg));
    S = Object.assign({ handoff: 200, redeem: 200, manifest: 200, n: 0, revoked: 0, check: true, checks: 0, code: CODE }, S);
    await pg.route('https://nanbanqiu.app/**', async r => { const u = new URL(r.request().url()), m = r.request().method(), p = u.pathname; if (!p.startsWith('/api/')) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, F)) });
      if (p !== '/api/events') api.push(m + ' ' + p + u.search + (r.request().headers()['authorization'] ? ' [' + r.request().headers()['authorization'].slice(7) + ']' : '')); const J = (s, d) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(d) });
      if (p === '/api/venues') return J(200, { venues: [{ id: V1, name: 'Test Tennis Club', short_name: 'Test TC', suburb: 'Malvern', surfaces: ['hard'], courts: 4, lights: true, indoor: false, booking_url: null, lat: -37.86, lng: 145.03 }] });
      if (p === '/api/me/register') { S.reg = 1; return J(200, { ok: true }) }
      if (p === '/api/me' && S.meDelay) await new Promise(d => setTimeout(d, S.meDelay));   // 慢网：读「我」要等一会儿（⑪）
      if (p === '/api/me') return J(200, S.newUser && !S.reg ? { registered: false } : { registered: true, user: USER });
      if (p === '/api/games') return J(200, { games: [] }); if (p === '/api/games/mine') return J(200, { games: [], participants: [], profiles: {} }); if (p === '/api/invites') return J(200, { invites: [], profiles: {} });
      if (p === '/api/session/handoff') { S.n++; return S.handoff === 200 ? J(200, { code: S.code, expires_at: new Date(Date.now() + 864e5).toISOString() }) : J(404, { error: 'handoff_unavailable' }) }
      if (p === '/api/session/redeem' && S.redeem === 426) return J(426, { error: 'client_outdated' });
      if (p === '/api/session/redeem') return S.redeem === 200 ? J(200, { access_token: 'OWN', refresh_token: RT, expires_in: 3600, user: { id: 'sb-1', phone: '61412345678' } }) : J(401, { error: 'handoff_invalid' });
      if (p === '/api/session/logout') return J(200, { ok: true });
      if (p === '/api/session/handoff/check' && S.gate) await S.gate;
      if (p === '/api/session/handoff/check') { S.checks++; let bc = ''; try { bc = JSON.parse(r.request().postData() || '{}').code } catch (_) { } return J(200, S.check || bc !== CODE ? { ok: true } : { ok: false }) }   // check:false = 只有旧码 CODE 作废，换来的新码有效
      if (p === '/api/session/handoff/revoke') { S.revoked++; return J(200, { ok: true, revoked: 1 }) }
      if (p === '/api/manifest') return S.manifest === 200 ? J(200, { name: '南伴球', start_url: '/melbourne/?source=pwa&h=' + u.searchParams.get('h') }) : J(404, { error: 'not_found' });
      return J(404, { error: 'not_found' }) });
    await pg.route(SB + '/**', r => { const v = r.request().url().includes('/verify'); r.fulfill({ status: v ? 200 : 204, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: v ? JSON.stringify({ access_token: 'AT', refresh_token: 'SBRT', expires_in: 3600, user: { id: 'sb-1', phone: '61412345678' } }) : '' }) });
    await pg.route(u => !/^https:\/\/(nanbanqiu\.app|xosrdkrkfxkdrwldfhac\.supabase\.co)\//.test(u.toString()), r => r.abort());
    await pg.goto(url); await pg.waitForFunction(() => typeof openAuth === 'function' && typeof nbqApply === 'function'); await pg.settle(800);
    const login = async () => { for (let i = 0; i < 8; i++) { try { await pg.evaluate(() => { try { sessionStorage.setItem('nbq_a2hs_first', '1') } catch (_) { } openAuth(null) }); await pg.fill('#ph', '0412 345 678', { timeout: 3000 }); await pg.click('[data-a="sendCode"]', { timeout: 3000 }); await pg.waitForFunction(() => { const o = document.getElementById('otp'); return !!o && typeof o.oninput === 'function' }, null, { timeout: 5000 }); await pg.fill('#otp', '123456', { timeout: 3000 }); break } catch (_) { await pg.waitForTimeout(300) } }
      await pg.waitForFunction(() => !!ME, null, { timeout: 10000 }).catch(() => { }); await pg.settle(600) };
    const man = () => pg.evaluate(() => (document.querySelector('link[rel="manifest"]') || {}).getAttribute ? document.querySelector('link[rel="manifest"]').getAttribute('href') : null);
    return { pg, ctx, errs, api, S, login, man } };

  // ① iPhone Safari：登录后安装配置带码
  let s = await open(IOS, 'https://nanbanqiu.app/');
  T('① 登录前：安装配置是原样', await s.man() === '/manifest.webmanifest', await s.man());
  await s.login();
  await s.pg.waitForFunction(() => /\/api\/manifest\?h=/.test(document.querySelector('link[rel="manifest"]').getAttribute('href')), null, { timeout: 8000 }).catch(() => { });
  T('① 登录后：安装配置换成带交接码的那份', await s.man() === '/api/manifest?h=' + CODE, await s.man());
  T('① 码缓存在本机（记着是谁的、几时过期）', await s.pg.evaluate(c => { const o = JSON.parse(localStorage.getItem('nbq_ho') || 'null'); return !!o && o.code === c && o.uid === ME.id && o.exp > Date.now() }, CODE));
  // 刚登录的这一次，页面打开时安装配置还没带码 → 打开步骤页会刷新一次再回来（#299）
  await s.pg.evaluate(() => { window.__before = true; openA2HS() });
  await s.pg.waitForFunction(() => !window.__before && typeof ME !== 'undefined' && !!ME && !!document.querySelector('#sheet.show [data-a="a2hsDone"]'), null, { timeout: 15000 }).catch(() => { }); await s.pg.settle(300);
  T('① 刚登录就打开步骤页：刷新一次、回到步骤页；不重复要码；说明写「会自动登录」', s.S.n === 1 && await s.pg.evaluate(() => document.querySelector('#sheet').innerText.includes('会自动登录')), s.S.n);
  await s.pg.evaluate(() => { closeSheet(); sbaLogout(); render() }); await s.pg.settle(600);
  T('① 退出登录：告诉服务器作废没用掉的码', s.S.revoked === 1, s.S.revoked);
  T('① 退出登录：安装配置换回原样，缓存的码清掉', await s.man() === '/manifest.webmanifest' && await s.pg.evaluate(() => localStorage.getItem('nbq_ho') === null), await s.man());
  T('① 没有页面报错', !s.errs.length, s.errs); await s.ctx.close();

  // ①b 第一次登录就能直接添加到主屏幕：登录完趁「登录中」那一下刷新一次（#299），不用用户关标签页重开
  //   查：刷新后页面「加载那一刻」的安装配置就带码（init 脚本在页面脚本之前记下 link 的 href）· 回到刚才的标签页 · 只刷新一次 · 有接着要做的事（AUTH.next）不刷新
  { const rec = () => { window.__loads = (window.__loads || 0) + 1; try { sessionStorage.setItem('__ld', String((+sessionStorage.getItem('__ld') || 0) + 1)) } catch (_) { }
      document.addEventListener('DOMContentLoaded', () => { try { const l = document.querySelector('link[rel="manifest"]'); sessionStorage.setItem('__mf' + sessionStorage.getItem('__ld'), l ? l.getAttribute('href') : 'none') } catch (_) { } }) };
    s = await open(IOS, 'https://nanbanqiu.app/', { init: rec });
    await s.pg.evaluate(() => go('me')); await s.login();
    await s.pg.waitForFunction(() => sessionStorage.getItem('__ld') === '2' && typeof ME !== 'undefined' && !!ME, null, { timeout: 15000 }).catch(() => { }); await s.pg.settle(1200);
    const st = await s.pg.evaluate(() => ({ ld: sessionStorage.getItem('__ld'), m1: sessionStorage.getItem('__mf1'), m2: sessionStorage.getItem('__mf2'), tab: UI.tab, me: !!ME, toast: (document.querySelector('#toast') || {}).innerText || '' }));
    T('①b 第一次登录后刷新了一次（第二次加载）', st.ld === '2', st);
    T('①b 第一次加载安装配置不带码，刷新后加载那一刻就带码', st.m1 === '/manifest.webmanifest' && st.m2 === '/api/manifest?h=' + CODE, st);
    T('①b 刷新后回到「我的」标签页、已登录', st.tab === 'me' && st.me, st);
    T('①b 刷新后补一句「欢迎回来」', /欢迎回来/.test(st.toast), st);
    T('①b 只要了一个码', s.S.n === 1, s.S.n);
    await s.pg.evaluate(() => { try { sessionStorage.removeItem('__x') } catch (_) { } }); await s.pg.reload(); await s.pg.settle(1500);
    T('①b 之后再打开不再多刷新', await s.pg.evaluate(() => sessionStorage.getItem('__ld')) === '3' && s.S.n === 1);
    await s.ctx.close();
    s = await open(IOS, 'https://nanbanqiu.app/', { init: rec });
    await s.pg.evaluate(() => { try { sessionStorage.setItem('nbq_a2hs_first', '1') } catch (_) { } openAuth(() => { window.__nx = 1 }) }); await s.pg.fill('#ph', '0412 345 678'); await s.pg.click('[data-a="sendCode"]'); await s.pg.waitForFunction(() => { const o = document.getElementById('otp'); return !!o && typeof o.oninput === 'function' }); await s.pg.fill('#otp', '123456');
    await s.pg.waitForFunction(() => window.__nx === 1, null, { timeout: 10000 }).catch(() => { }); await s.pg.settle(1500);
    T('①b 登录后还要接着做事：不刷新，接着做', await s.pg.evaluate(() => window.__nx === 1 && sessionStorage.getItem('__ld') === '1'));
    T('①b 没有页面报错', !s.errs.length, s.errs); await s.ctx.close() }

  // ①c 新号码：填完资料后也一样，刷新一次再进入（用户的真机：新账号填资料后添加到桌面，打开还是没登录）
  { const rec = () => { try { sessionStorage.setItem('__ld', String((+sessionStorage.getItem('__ld') || 0) + 1)); document.addEventListener('DOMContentLoaded', () => { try { const l = document.querySelector('link[rel="manifest"]'); sessionStorage.setItem('__mf' + sessionStorage.getItem('__ld'), l ? l.getAttribute('href') : 'none') } catch (_) { } }) } catch (_) { } };
    s = await open(IOS, 'https://nanbanqiu.app/', { init: rec, newUser: true });
    await s.pg.evaluate(() => go('me')); await s.login(); await s.pg.waitForFunction(() => typeof NP !== 'undefined' && !!(document.querySelector('[data-a="npDone"]') || document.querySelector('#nbqflow #npName')), null, { timeout: 10000 }).catch(() => { });
    await s.pg.evaluate(() => nbqNpDone('Sam'));
    await s.pg.waitForFunction(() => sessionStorage.getItem('__ld') === '2' && typeof ME !== 'undefined' && !!ME, null, { timeout: 15000 }).catch(() => { }); await s.pg.settle(1200);
    const st = await s.pg.evaluate(() => ({ ld: sessionStorage.getItem('__ld'), m2: sessionStorage.getItem('__mf2'), tab: UI.tab, me: !!ME, toast: (document.querySelector('#toast') || {}).innerText || '' }));
    T('①c 新号码填完资料：刷新一次，加载那一刻安装配置就带码', st.ld === '2' && st.m2 === '/api/manifest?h=' + CODE, st);
    T('①c 刷新后已登录、回到原标签页、提示「账号已创建」', st.me && st.tab === 'me' && /账号已创建/.test(st.toast), st);
    T('①c 没有页面报错', !s.errs.length, s.errs); await s.ctx.close() }

  // ①d #304 的三条加固：不打断、残留标记、保存失败的提示不被刷新吞掉
  { const rec = () => { try { sessionStorage.setItem('__ld', String((+sessionStorage.getItem('__ld') || 0) + 1)) } catch (_) { } };
    // 新号码：常去球场没存成（mock 里 /api/me/clubs 回 404）→ 不刷新，提示留在屏幕上
    s = await open(IOS, 'https://nanbanqiu.app/', { init: rec, newUser: true });
    await s.pg.evaluate(() => go('me')); await s.login(); await s.pg.waitForFunction(() => typeof NP !== 'undefined' && !!(document.querySelector('[data-a="npDone"]') || document.querySelector('#nbqflow #npName')), null, { timeout: 10000 }).catch(() => { });
    await s.pg.evaluate(v => { NP.clubs = [v]; nbqNpDone('Sam') }, V1); await s.pg.waitForFunction(() => typeof ME !== 'undefined' && !!ME, null, { timeout: 15000 }).catch(() => { }); await s.pg.settle(1500);
    T('①d 常去球场没存成：不刷新（提示不被吞掉），已登录', await s.pg.evaluate(() => sessionStorage.getItem('__ld') === '1' && !!ME), await s.pg.evaluate(() => sessionStorage.getItem('__ld')));
    T('①d 没有页面报错', !s.errs.length, s.errs); await s.ctx.close();
    // 加载时带码、之后换了新码（hoStaleReload 的各道保护）
    s = await open(IOS, 'https://nanbanqiu.app/', { init: rec }); await s.login();
    await s.pg.waitForFunction(() => /\/api\/manifest\?h=/.test(document.querySelector('link[rel="manifest"]').getAttribute('href')), null, { timeout: 8000 }).catch(() => { });
    await s.pg.reload(); await s.pg.waitForFunction(() => typeof nbqApply === 'function' && !!ME, null, { timeout: 10000 }).catch(() => { }); await s.pg.settle(800);
    const arm = () => s.pg.evaluate(() => { closeSheet(); sessionStorage.removeItem('nbq_ho_rl'); HO_READY = true; HO_CLEARED = false; hoLink('N'.repeat(43)); AUTH.next = null; document.querySelectorAll('.cxsheet,#__in').forEach(e => e.remove()); if (document.activeElement) document.activeElement.blur() });
    const ld0 = await s.pg.evaluate(() => sessionStorage.getItem('__ld'));
    await arm(); T('①d 前提：加载时带码、现在换了新码', await s.pg.evaluate(() => /^\/api\/manifest\?h=/.test(HO_AT_LOAD) && hoHref() !== HO_AT_LOAD));
    await s.pg.evaluate(() => { AUTH.next = () => { } });
    T('①d 登录后还有事要接着做（AUTH.next）：不刷新', await s.pg.evaluate(() => hoStaleReload() === false && sessionStorage.getItem('nbq_ho_rl') === null));
    await arm(); await s.pg.evaluate(() => { const d = document.createElement('div'); d.className = 'cxsheet'; document.body.appendChild(d) });
    T('①d 正在看聊天：不刷新', await s.pg.evaluate(() => hoStaleReload() === false && sessionStorage.getItem('nbq_ho_rl') === null));
    await arm(); await s.pg.evaluate(() => { const i = document.createElement('input'); i.id = '__in'; document.body.appendChild(i); i.focus() });
    T('①d 输入框有焦点：不刷新', await s.pg.evaluate(() => hoStaleReload() === false && sessionStorage.getItem('nbq_ho_rl') === null));
    await arm();   // 对照：什么都没有时会刷新（证明上面三条是被保护挡住，不是前提不成立）
    await Promise.all([s.pg.waitForNavigation({ timeout: 8000 }).catch(() => { }), s.pg.evaluate(() => hoStaleReload()).catch(() => { })]); await s.pg.settle(800);
    T('①d 对照：没有任何保护触发时刷新一次', await s.pg.evaluate(() => sessionStorage.getItem('__ld')) === String(+ld0 + 1), [ld0]);
    // nbq_ho_back 残留：过期的不再补「欢迎回来」，新的照常
    const bk = ago => s.pg.evaluate(a => { const t = []; window.toast = m => t.push(m); sessionStorage.setItem('nbq_ho_back', JSON.stringify({ at: Date.now() - a, tab: '', msg: '欢迎回来' })); hoBack(); return { t, left: sessionStorage.getItem('nbq_ho_back') } }, ago);
    const old = await bk(36e5), fresh = await bk(0);   // 用页面自己的时钟算（页面里的 Date.now 不一定等于测试进程的）
    T('①d 过期的残留标记：不补「欢迎回来」，标记清掉', old.t.length === 0 && old.left === null, old);
    T('①d 刚刷新完的标记：照常补「欢迎回来」', fresh.t.length === 1 && fresh.t[0] === '欢迎回来' && fresh.left === null, fresh);
    T('①d 没有页面报错', !s.errs.length, s.errs); await s.ctx.close() }

  // ② 桌面图标第一次打开
  s = await open(IOS, 'https://nanbanqiu.app/melbourne/?source=pwa&h=' + CODE);
  await s.pg.waitForFunction(() => !!ME, null, { timeout: 10000 }).catch(() => { }); await s.pg.settle(500);
  T('② 带码打开：自动登录，读入「我」', await s.pg.evaluate(() => !!ME && ME.name) === 'Sam', s.api);
  T('② 换码只发了一次，之后的请求带换来的令牌', s.api.filter(a => a.startsWith('POST /api/session/redeem')).length === 1 && s.api.some(a => a.startsWith('GET /api/me') && a.endsWith('[OWN]')), s.api);
  T('② 地址栏里的码已经去掉，别的参数还在', await s.pg.evaluate(() => !location.href.includes('h=') && location.search.includes('source=pwa')), await s.pg.evaluate(() => location.href));
  T('② 本机存的是 own 登录', await s.pg.evaluate(() => { const x = JSON.parse(localStorage.getItem('nbq_sb')); return x && x.own === true && x.access_token === 'OWN' }));
  T('② 换过的码记在本机', await s.pg.evaluate(c => localStorage.getItem('nbq_ho_done') === c, CODE));
  // 桌面图标每次打开都带着同一个码：退出登录后再从图标打开，不再拿它去试（不闪「正在恢复登录」、不白发请求）
  await s.pg.evaluate(() => { sbaLogout(); render() }); await s.pg.settle(500); s.api.length = 0;
  await s.pg.goto('https://nanbanqiu.app/melbourne/?source=pwa&h=' + CODE); await s.pg.waitForFunction(() => typeof openAuth === 'function' && typeof nbqApply === 'function'); await s.pg.settle(800);
  T('② 同一个码再打开：不再去换，地址栏照样去掉，是未登录的首页', !s.api.some(a => a.includes('/api/session/redeem')) && await s.pg.evaluate(() => !ME && !sbaWaiting() && !location.href.includes('h=')), s.api);
  T('② 没有页面报错', !s.errs.length, s.errs); await s.ctx.close();

  // ③ 码不对
  s = await open(IOS, 'https://nanbanqiu.app/melbourne/?h=' + CODE, { redeem: 401 }); await s.pg.settle(800);
  T('③ 码不对（用过 / 过期）：说明一句，让用户登录一次', await s.pg.evaluate(() => (document.querySelector('#toast') || {}).textContent || '').then(t => t.includes('没能自动登录')), await s.pg.evaluate(() => (document.querySelector('#toast') || {}).textContent));
  T('③ 码不对：未登录的首页，不卡在「正在恢复登录」，地址栏没有码', await s.pg.evaluate(() => !ME && !sbaWaiting() && !location.href.includes('h=') && localStorage.getItem('nbq_sb') === null));
  T('③ 没有页面报错', !s.errs.length, s.errs); await s.ctx.close();
  s = await open(IOS, 'https://nanbanqiu.app/melbourne/?h=bad%20code'); await s.pg.settle(500);
  T('③ 码格式不对：不发换码请求，地址栏照样去掉', !s.api.some(a => a.includes('/api/session/redeem')) && await s.pg.evaluate(() => !location.href.includes('h=')), s.api); await s.ctx.close();

  // 独立复核：换码遇到不确定的失败（版本太旧 426 / 限次 / 服务器忙）不能把码记成「试过」——码还没用掉
  s = await open(IOS, 'https://nanbanqiu.app/melbourne/?h=' + CODE, { redeem: 426 }); await s.pg.settle(800);
  T('③ 换码回 426：不记成试过（码没烧掉），不提示「没能自动登录」', await s.pg.evaluate(() => localStorage.getItem('nbq_ho_done') === null && !ME && !((document.querySelector('#toast') || {}).textContent || '').includes('没能自动登录')));
  s.S.redeem = 200; await s.pg.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await s.pg.waitForFunction(() => !!ME, null, { timeout: 10000 }).catch(() => { });
  T('③ 回到前台再试：换成功、自动登录', await s.pg.evaluate(() => !!ME && localStorage.getItem('nbq_ho_done') !== null), s.api); await s.ctx.close();

  // ④ 本机已有登录
  s = await open(IOS, 'https://nanbanqiu.app/'); await s.login(); await s.pg.settle(3000); s.api.length = 0;
  await s.pg.goto('https://nanbanqiu.app/melbourne/?h=' + CODE); await s.pg.waitForFunction(() => typeof ME !== 'undefined' && !!ME, null, { timeout: 10000 }).catch(() => { }); await s.pg.settle(500);
  T('④ 本机已有登录：不去换码，仍是原来的登录', !s.api.some(a => a.includes('/api/session/redeem')) && await s.pg.evaluate(() => !!ME && !JSON.parse(localStorage.getItem('nbq_sb')).own), s.api); await s.ctx.close();

  // ⑤ 安卓不要码；服务器没启用不影响登录
  s = await open(AND, 'https://nanbanqiu.app/'); await s.login(); await s.pg.settle(500);
  T('⑤ 安卓：登录后不要码，安装配置原样', s.S.n === 0 && await s.man() === '/manifest.webmanifest' && await s.pg.evaluate(() => !!ME), [s.S.n, await s.man()]); await s.ctx.close();
  s = await open(IOS, 'https://nanbanqiu.app/', { handoff: 404 }); await s.login(); await s.pg.settle(500);
  await s.pg.evaluate(() => openA2HS()); await s.pg.settle(400);
  T('⑤ 服务器没启用：这次打开只问一次，不反复要码', s.S.n === 1, s.S.n);
  T('⑤ 服务器没启用（404）：照常登录，安装配置原样，没有报错', await s.pg.evaluate(() => !!ME) && await s.man() === '/manifest.webmanifest' && !s.errs.length, [await s.man(), s.errs]); await s.ctx.close();

  // ⑦ #299：iOS 在页面加载时就读安装配置。本机已缓存没过期的码 → 页面一打开就同步写好，不等任何网络请求
  { const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, userAgent: IOS }), pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message)); let apiDone = 0, mode = 'ok';
    await ctx.addInitScript(([code, m]) => { try { if (m !== 'nosession') localStorage.setItem('nbq_sb', JSON.stringify({ access_token: 'AT', refresh_token: 'SBRT', expires_at: Math.floor(Date.now() / 1000) + 3000, uid: 'sb-1', phone: '61412345678' }));
      localStorage.setItem('nbq_ho', JSON.stringify({ code, exp: Date.now() + (m === 'expired' ? 60e3 : 20 * 3600e3), uid: 'x' })) } catch (_) { } }, [CODE, 'ok']);
    await pg.route('https://nanbanqiu.app/**', async r => { const u = new URL(r.request().url()); if (!u.pathname.startsWith('/api/')) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, F)) }); /* 接口一律挂住：证明不靠网络 */ });
    await pg.route(u => !/^https:\/\/nanbanqiu\.app\//.test(u.toString()), r => r.abort());
    await pg.goto('https://nanbanqiu.app/', { waitUntil: 'domcontentloaded' });
    const href = await pg.evaluate(() => document.querySelector('link[rel="manifest"]').getAttribute('href'));
    T('⑦ 本机有没过期的码 + 有登录：页面一打开安装配置就带码（所有接口都还挂着）', href === '/api/manifest?h=' + CODE, href);
    T('⑦ 页面脚本也认得已经换好（HO_READY），步骤页会写「会自动登录」', await pg.evaluate(() => typeof HO_READY !== 'undefined' && HO_READY === true));
    T('⑦ 没有页面报错', !errs.length, errs); await ctx.close(); }
  for (const [m, why] of [['expired', '码快过期（不到 1 小时）'], ['nosession', '本机没有登录']]) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, userAgent: IOS }), pg = await ctx.newPage();
    await ctx.addInitScript(([code, m]) => { try { if (m !== 'nosession') localStorage.setItem('nbq_sb', JSON.stringify({ access_token: 'AT', refresh_token: 'SBRT', expires_at: Math.floor(Date.now() / 1000) + 3000, uid: 'sb-1', phone: '61412345678' }));
      localStorage.setItem('nbq_ho', JSON.stringify({ code, exp: Date.now() + (m === 'expired' ? 60e3 : 20 * 3600e3), uid: 'x' })) } catch (_) { } }, [CODE, m]);
    await pg.route('https://nanbanqiu.app/**', async r => { const u = new URL(r.request().url()); if (!u.pathname.startsWith('/api/')) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, F)) }) });
    await pg.route(u => !/^https:\/\/nanbanqiu\.app\//.test(u.toString()), r => r.abort());
    await pg.goto('https://nanbanqiu.app/', { waitUntil: 'domcontentloaded' });
    T(`⑦ ${why}：不提前换，安装配置原样`, await pg.evaluate(() => document.querySelector('link[rel="manifest"]').getAttribute('href')) === '/manifest.webmanifest'); await ctx.close(); }

  // ⑧ #299 真机反馈：桌面图标把码用掉之后，Safari 里缓存的还是同一个（已作废的）码——再添加一次图标就登录不上。
  //   每次打开核对一次；作废了就换新码。打开「添加到主屏幕」步骤页时，iOS 读到的（页面打开那一刻的）安装配置若不是现在有效的这一份，就刷新一次并回到步骤页
  const NEW = 'N'.repeat(43), preset = ([code]) => { try { localStorage.setItem('nbq_sb', JSON.stringify({ access_token: 'AT', refresh_token: 'SBRT', expires_at: Math.floor(Date.now() / 1000) + 3000, uid: 'sb-1', phone: '61412345678' }));
    if (!localStorage.getItem('nbq_ho')) localStorage.setItem('nbq_ho', JSON.stringify({ code, exp: Date.now() + 20 * 3600e3, uid: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' })) } catch (_) { } };
  //   刚打开就核对出作废 → 换新码后静默刷新一次，让页面加载那一刻读到的就是新码（用 Safari 自带分享添加也对）；之后不再刷新
  const preset2 = ([code]) => { try { localStorage.setItem('nbq_sb', JSON.stringify({ access_token: 'AT', refresh_token: 'SBRT', expires_at: Math.floor(Date.now() / 1000) + 3000, uid: 'sb-1', phone: '61412345678' })); if (!localStorage.getItem('nbq_ho')) localStorage.setItem('nbq_ho', JSON.stringify({ code, exp: Date.now() + 20 * 3600e3, uid: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' })) } catch (_) { } try { sessionStorage.setItem('__ld', String((+sessionStorage.getItem('__ld') || 0) + 1)) } catch (_) { } };
  s = await open(IOS, 'https://nanbanqiu.app/', { init: preset2, initArg: [CODE], check: false, code: NEW });
  if (!(await s.pg.until(() => s.pg.evaluate(n => sessionStorage.getItem('__ld') === '2' && typeof ME !== 'undefined' && !!ME && (JSON.parse(localStorage.getItem('nbq_ho') || '{}').code === n), NEW), 20000))) throw new Error('等刷新完、已登录且新交接码存好超时（R003）'); await s.pg.settle(1000);   // 等「刷新完 + 已登录 + 新码已存」这个真正的完成信号，不靠固定时间（#304 第4条）
  T('⑧ 缓存的码已作废：换成新码，并静默刷新一次', await s.pg.evaluate(() => sessionStorage.getItem('__ld')) === '2' && s.S.n === 1 && await s.pg.evaluate(n => JSON.parse(localStorage.getItem('nbq_ho')).code === n, NEW), [s.S.n]);
  T('⑧ 刷新后页面加载那一刻就是新码（HO_AT_LOAD），不再刷新第二次', await s.pg.evaluate(n => HO_AT_LOAD === '/api/manifest?h=' + n && sessionStorage.getItem('__ld') === '2', NEW) && await s.man() === '/api/manifest?h=' + NEW, await s.man());
  await s.pg.evaluate(() => { window.__before = true; openA2HS() }); await s.pg.settle(1500);
  T('⑧ 这时开步骤页：安装配置已经是对的，不再刷新', await s.pg.evaluate(() => window.__before === true && !!document.querySelector('#sheet.show [data-a="a2hsDone"]')));
  T('⑧ 没有页面报错', !s.errs.length, s.errs); await s.ctx.close();
  s = await open(IOS, 'https://nanbanqiu.app/', { init: preset, initArg: [CODE] }); await s.pg.waitForFunction(() => typeof ME !== 'undefined' && !!ME, null, { timeout: 10000 }).catch(e => { throw new Error('开页后等 ME 恢复超时（R003）' + '：' + e.message) }); await s.pg.settle(600);
  T('⑧ 缓存的码还有效：只核对、不要新码，安装配置不变', s.S.checks === 1 && s.S.n === 0 && await s.man() === '/api/manifest?h=' + CODE, [s.S.checks, s.S.n]);
  await s.pg.evaluate(() => { window.__before = true; openA2HS() }); await s.pg.settle(1500);
  T('⑧ 缓存的码还有效：开步骤页不刷新', await s.pg.evaluate(() => window.__before === true && !!document.querySelector('#sheet.show [data-a="a2hsDone"]'))); await s.ctx.close();

  // ⑧b 本机有登录、页面打开时没带码（比如码过期了）：不静默刷新；打开「添加到主屏幕」步骤页才刷新一次，并自动回到步骤页（hoGuide，兜底）
  const bare = () => { try { localStorage.setItem('nbq_sb', JSON.stringify({ access_token: 'AT', refresh_token: 'SBRT', expires_at: Math.floor(Date.now() / 1000) + 3000, uid: 'sb-1', phone: '61412345678' })) } catch (_) { } };
  s = await open(IOS, 'https://nanbanqiu.app/', { init: bare }); await s.pg.waitForFunction(() => typeof ME !== 'undefined' && !!ME && /\/api\/manifest\?h=/.test(document.querySelector('link[rel="manifest"]').getAttribute('href')), null, { timeout: 10000 }).catch(e => { throw new Error('开页后等 ME 和带码的 manifest超时（R003）' + '：' + e.message) }); await s.pg.settle(1200);
  T('⑧b 打开时没带码：换好了新码，但页面没有自己刷新', await s.pg.evaluate(() => HO_AT_LOAD === '/manifest.webmanifest') && await s.man() === '/api/manifest?h=' + CODE, [await s.man()]);
  await s.pg.evaluate(() => { window.__before = true; openA2HS() });
  await s.pg.waitForFunction(() => !window.__before && typeof ME !== 'undefined' && !!ME && !!document.querySelector('#sheet.show [data-a="a2hsDone"]'), null, { timeout: 15000 }).catch(e => { throw new Error('刷新后等添加到桌面面板超时（R003）' + '：' + e.message) }); await s.pg.settle(300);
  T('⑧b 打开步骤页：刷新一次、自动回到步骤页，刷新后加载那一刻就带码', await s.pg.evaluate(() => !window.__before && !!document.querySelector('#sheet.show [data-a="a2hsDone"]') && /\/api\/manifest\?h=/.test(HO_AT_LOAD)));
  await s.pg.evaluate(() => { closeSheet(); window.__before = true; openA2HS() }); await s.pg.settle(1500);
  T('⑧b 安装配置已经是对的：再开步骤页不刷新', await s.pg.evaluate(() => window.__before === true)); await s.ctx.close();

  // ⑧c 同一标签页：带码打开 → 退出 → 再登录（登录后还有事要做）：不能静默刷新（刷新会吃掉要做的事）
  { const init = ([code]) => { try { sessionStorage.setItem('__ld', String((+sessionStorage.getItem('__ld') || 0) + 1)) } catch (_) { } try { localStorage.setItem('nbq_sb', JSON.stringify({ access_token: 'AT', refresh_token: 'SBRT', expires_at: Math.floor(Date.now() / 1000) + 3000, uid: 'sb-1', phone: '61412345678' })); if (!localStorage.getItem('nbq_ho')) localStorage.setItem('nbq_ho', JSON.stringify({ code, exp: Date.now() + 20 * 3600e3, uid: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' })) } catch (_) { } };
    s = await open(IOS, 'https://nanbanqiu.app/', { init, initArg: [CODE] }); await s.pg.waitForFunction(() => typeof ME !== 'undefined' && !!ME && /\/api\/manifest\?h=/.test(HO_AT_LOAD), null, { timeout: 10000 }).catch(e => { throw new Error('开页后等 ME 且载入时 manifest 带码超时（R003）' + '：' + e.message) }); await s.pg.settle(800);
    await s.pg.evaluate(() => { closeSheet(); sbaLogout(); render() }); await s.pg.settle(600); s.S.code = 'M'.repeat(43);   // 再登录要到的是另一个码（和页面打开时带的不同）
    await s.pg.evaluate(() => { try { sessionStorage.setItem('nbq_a2hs_first', '1') } catch (_) { } openAuth(() => { window.__nx = 1 }) }); await s.pg.fill('#ph', '0412 345 678'); await s.pg.click('[data-a="sendCode"]'); await s.pg.waitForFunction(() => { const o = document.getElementById('otp'); return !!o && typeof o.oninput === 'function' }); await s.pg.fill('#otp', '123456');
    await s.pg.waitForFunction(() => window.__nx === 1, null, { timeout: 10000 }).catch(e => { throw new Error('等页面置位 __nx超时（R003）' + '：' + e.message) }); await s.pg.settle(2000);
    T('⑧c 退出再登录（有接着要做的事）：不刷新，接着做', await s.pg.evaluate(() => window.__nx === 1 && sessionStorage.getItem('__ld') === '1'), await s.pg.evaluate(() => sessionStorage.getItem('__ld')));
    T('⑧c 没有页面报错', !s.errs.length, s.errs); await s.ctx.close() }

  // ⑥ 带码的安装配置取不到（接口 404 / 抖动）：保持原样，不把「添加到主屏幕」弄坏
  s = await open(IOS, 'https://nanbanqiu.app/', { manifest: 404 }); await s.login(); await s.pg.settle(800);
  T('⑥ 探测不到带码的安装配置：不换', s.S.n === 1 && await s.man() === '/manifest.webmanifest' && !s.errs.length, [s.S.n, await s.man(), s.errs]); await s.ctx.close();

  // ⑨ 设计不变量（#299 的根因，真机用 Mac Safari 检查器实测）：iOS 在页面加载时读安装配置，<link rel="manifest"> 一出现浏览器就去取，事后改 href 来不及。
  //   所以：页面加载期间（DOMContentLoaded 之前）manifest 的 link 不能被脚本改写——它出现时 href 就得是最终值；页面里只能有一个这样的 link。
  //   这条抓的是 #300 第一版（静态 link + 脚本改 href：DOM 里的 href 最终是对的，旧测试全绿，真机却取了默认那份）。
  //   查不到什么：iOS 真机的实际取用时机（Chromium 无头不取安装配置，没法在网络层观测）——仍靠真机检查器的网络面板，见 #299 的验收。
  const watch = ([code, cache]) => { try { localStorage.setItem('nbq_sb', JSON.stringify({ access_token: 'AT', refresh_token: 'SBRT', expires_at: Math.floor(Date.now() / 1000) + 3000, uid: 'sb-1', phone: '61412345678' }));
      if (cache) localStorage.setItem('nbq_ho', JSON.stringify({ code, exp: Date.now() + 20 * 3600e3, uid: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' })) } catch (_) { }
    window.__mut = []; const isMf = el => el && el.tagName === 'LINK' && /manifest/i.test(el.getAttribute('rel') || ''); let dcl = false; document.addEventListener('DOMContentLoaded', () => { dcl = true });
    const sa = Element.prototype.setAttribute; Element.prototype.setAttribute = function (k, v) { if (!dcl && isMf(this) && String(k).toLowerCase() === 'href') window.__mut.push(String(v)); return sa.apply(this, arguments) };
    const d = Object.getOwnPropertyDescriptor(HTMLLinkElement.prototype, 'href'); Object.defineProperty(HTMLLinkElement.prototype, 'href', { configurable: true, get() { return d.get.call(this) }, set(v) { if (!dcl && isMf(this)) window.__mut.push(String(v)); d.set.call(this, v) } });
    document.addEventListener('DOMContentLoaded', () => { const l = [...document.querySelectorAll('link[rel="manifest"]')]; window.__mf = { n: l.length, href: l[0] && l[0].getAttribute('href') } }) };
  for (const [why, cache, want] of [['本机有登录 + 缓存的码没过期', true, '/api/manifest?h=' + CODE], ['本机有登录、没有缓存的码', false, '/manifest.webmanifest']]) {
    s = await open(IOS, 'https://nanbanqiu.app/', { init: watch, initArg: [CODE, cache] }); await s.pg.settle(300);
    const r = await s.pg.evaluate(() => ({ mut: window.__mut, mf: window.__mf }));
    T(`⑨ ${why}：加载期间 manifest 的 link 没被改写过`, Array.isArray(r.mut) && r.mut.length === 0, r);
    T(`⑨ ${why}：页面只有一个 manifest link，它出现时就是最终值`, !!r.mf && r.mf.n === 1 && r.mf.href === want, r);
    await s.ctx.close() }

  // ⑪ 登录后乱跳（11-29 用户反馈）：自己发起的整页刷新，以前先画未登录首页、读完数据才切回原标签页，中途换了页还会被拉回去。
  //   查整个过程（每次加载每 30ms 记一次），不只查最后停在哪：刷新后第一眼就是原标签页且已登录、不弹位置授权；中途换页不被拉回；静默刷新不丢标签页
  { const seq = () => { const n = (+sessionStorage.getItem('__ld') || 0) + 1; sessionStorage.setItem('__ld', String(n)); let last = '';
      setInterval(() => { try { const t = UI.tab + '|' + (ME ? 1 : 0) + '|' + (/使用你的位置/.test((document.querySelector('#sheet.show') || {}).textContent || '') ? 1 : 0); if (t !== last) { last = t; const a = JSON.parse(sessionStorage.getItem('__seq' + n) || '[]'); a.push(t); sessionStorage.setItem('__seq' + n, JSON.stringify(a)) } } catch (_) { } }, 30) };
    const seqOf = n => s.pg.evaluate(k => JSON.parse(sessionStorage.getItem('__seq' + k) || '[]'), n);
    const fresh = () => s.pg.until(() => s.pg.evaluate(() => sessionStorage.getItem('__ld') === '2' && typeof ME !== 'undefined' && !!ME && !NBQ_STALE).catch(() => false), 20000);
    s = await open(IOS, 'https://nanbanqiu.app/', { init: seq });
    await s.pg.evaluate(() => go('me')); s.S.meDelay = 1200; await s.login(); await fresh(); await s.pg.settle(800);
    let q = await seqOf(2);
    T('⑪ 登录刷新后：从第一眼起就是「我的」、已登录、没有位置授权弹层', q.length > 0 && q.every(x => x === 'me|1|0'), q);
    await s.pg.reload(); await s.pg.settle(800);
    T('⑪ 标记只用一次：再打开照常从首页开始', await s.pg.evaluate(() => UI.tab) === 'disc'); await s.ctx.close();

    s = await open(IOS, 'https://nanbanqiu.app/', { init: seq });
    await s.pg.evaluate(() => go('me')); s.S.meDelay = 3000;
    const doing = s.login();
    if (!(await s.pg.until(() => s.pg.evaluate(() => sessionStorage.getItem('__ld') === '2' && typeof UI !== 'undefined' && typeof nbqApply === 'function').catch(() => false), 20000))) throw new Error('等刷新后页面脚本就绪超时（R003）');
    await s.pg.evaluate(() => document.querySelector('#tabbar [data-tab="mine"]').click()); await doing; await fresh(); await s.pg.settle(800);
    T('⑪ 刷新后数据回来前换到「我的球局」：不被拉回', await s.pg.evaluate(() => UI.tab) === 'mine', await seqOf(2)); await s.ctx.close();

    const stale = ([code]) => { try { if (sessionStorage.getItem('__seeded')) return; sessionStorage.setItem('__seeded', '1'); localStorage.setItem('nbq_sb', JSON.stringify({ access_token: 'AT', refresh_token: 'SBRT', expires_at: Math.floor(Date.now() / 1000) + 3000, uid: 'sb-1', phone: '61412345678' })); localStorage.setItem('nbq_ho', JSON.stringify({ code, exp: Date.now() + 20 * 3600e3, uid: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' })) } catch (_) { } };
    let go2; const gate = new Promise(r => { go2 = r });   // 核对结果先扣住：慢机器上静默刷新会抢在点标签之前（#1287）
    s = await open(IOS, 'https://nanbanqiu.app/', { init: `(${seq})();(${stale})(${JSON.stringify([CODE])})`, initRaw: true, check: false, code: 'N'.repeat(43), meDelay: 1500, gate });
    await s.pg.evaluate(() => document.querySelector('#tabbar [data-tab="mine"]').click()); go2(); await fresh(); await s.pg.settle(800);
    q = await seqOf(2);
    T('⑪ 交接码作废的静默刷新：停在原来的「我的球局」，不扔回首页、不弹位置授权', q.length > 0 && q.every(x => x === 'mine|1|0'), q);

    // 场边页的脚本在启动之后才载入：回到这一页也要能打开
    await s.pg.evaluate(() => sessionStorage.setItem('nbq_ho_back', JSON.stringify({ at: Date.now(), tab: 'side', msg: '' }))); await s.pg.reload(); await s.pg.settle(1500);
    T('⑪ 回到场边页：打开了、没报错', await s.pg.evaluate(() => UI.tab === 'side' && !document.querySelector('#scr-side').hidden && !!document.querySelector('#sbHost').shadowRoot) && !s.errs.length, s.errs);
    await s.pg.evaluate(() => sessionStorage.setItem('nbq_ho_back', JSON.stringify({ at: Date.now() - 12e4, tab: 'me', msg: '' }))); await s.pg.reload(); await s.pg.settle(800);
    T('⑪ 过期的标记：不影响启动', await s.pg.evaluate(() => UI.tab) === 'disc');
    // 刷新已发起、页面还没卸载时第二次读取回来（#1287）：不能把留给下一页的标记用掉
    const kept = await s.pg.evaluate(() => { sessionStorage.setItem('nbq_a2hs_go', '1'); hoReload('欢迎回来'); hoBack(); hoResume(); return [!!sessionStorage.getItem('nbq_ho_back'), sessionStorage.getItem('nbq_a2hs_go')] });
    T('⑪ 刷新途中晚到的读取：回到哪一页、回步骤页的标记都留给下一页', kept[0] && kept[1] === '1', kept); await s.ctx.close() }

  await b.close();
  console.log(`handoff: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
