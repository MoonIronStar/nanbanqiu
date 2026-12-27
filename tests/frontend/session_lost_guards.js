// #906 第 6 项补测：「我的举报」重读成功返回时登录已经失效，不能写回（删掉 nbqReportsPull 里的 !ME，本文件变红）。
//   另两处：重复举报读回在 session_lost.js（#1878）；送印象那处删掉后看不出区别（kudosHTML 自己查 !ME，写失败不弹提示），不造假测试。
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const SB = 'https://xosrdkrkfxkdrwldfhac.supabase.co', ME = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', HOST = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', V1 = '11111111-1111-4111-8111-111111111111', G1 = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', G2 = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const VENUES = [{ id: V1, name: 'Test Tennis Club', short_name: 'Test TC', suburb: 'Malvern', surfaces: ['hard'], courts: 4, lights: true, indoor: false, booking_url: null, lat: -37.86, lng: 145.03 }];
const USER = { id: ME, member_no: 1288, nickname: 'Samantha', last_initial: 'L', utr: 5, utr_estimated: false, avatar_kind: 'letter', avatar_animal: null, avatar_color: 'paper', card_theme: 'court', created_at: new Date(Date.now() - 864e5).toISOString(), gender: 'f', club_ids: [V1], pact_accepted_at: new Date().toISOString() };
const LOST = '登录已失效，请重新登录';
(async () => {
  const b = await chromium.launch({ executablePath: process.env.NBQ_CHROMIUM || '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  for (const f of ['南伴球_PWA.html', '南伴球_Web.html']) {
    const W = f.includes('Web'), tag = s => `${W ? 'Web' : 'PWA'} ${s}`;
    const ctx = await b.newContext({ viewport: W ? { width: 1360, height: 860 } : { width: 390, height: 844 } });
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message + ' @ ' + String(e.stack).split('\n').slice(1, 3).join('|')));
    const S = { now: 0, refresh: 'ok' };
    const game = () => ({ id: G1, share_code: 'Ab3k', host_id: HOST, host_nickname: 'Host', host_utr: 5.5, venue_id: V1, venue_name: 'Test Tennis Club', short_name: 'Test TC', starts_at: new Date(S.now + 30 * 3600e3).toISOString(), duration_min: 120, game_type: 'doubles', capacity: 4,
      utr_min: 4, utr_max: 6.5, note: '周六双打', status: 'open', tags: [], visibility: 'public', filled: 0, join_mode: 'approve', city: 'melb', approved_count: 1, pending_count: 0, spots_left: 3 });
    const ended = () => ({ ...game(), id: G2, share_code: 'Zz9q', starts_at: new Date(S.now - 5 * 3600e3).toISOString() });
    await pg.route('https://nanbanqiu.app/**', async r => { const u = new URL(r.request().url()), m = r.request().method(), p = u.pathname; if (!p.startsWith('/api/')) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(DIR, f)) });
      const J = (s, d) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(d) });
      if (S.hold === m + ' ' + p) { S.hold = null; await new Promise(res => { S.release = res }) }
      if (S.leave401 && m === 'DELETE') return J(401, { error: 'session_revoked' });
      if (m !== 'GET') return J(200, { ok: true, id: 'srv-1' });
      if (p === '/api/me' && !r.request().headers().authorization) return J(401, { error: 'login_required' });
      if (p === '/api/venues') return J(200, { venues: VENUES });
      if (p === '/api/me') return J(200, { registered: true, user: USER });
      if (p === '/api/games') return J(200, { games: [game()] });
      if (p === '/api/games/mine' && S.api401) return J(401, { error: 'session_revoked' });
      if (p === '/api/games/mine') return J(200, { games: [ended()], participants: [[HOST, 'host'], [ME, 'player']].map(([id, role]) => ({ game_id: G2, user_id: id, role, status: 'approved' })), profiles: { [HOST]: { ...USER, id: HOST, member_no: 1200, nickname: 'Host' } } });
      if (p === '/api/reports/mine') return J(200, { reports: [] });
      if (p === '/api/invites') return J(200, { invites: [], profiles: {} });
      return J(404, { error: 'not_found' }) });
    await pg.route(SB + '/**', r => { const u = r.request().url(), H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
      const J = (s, d) => r.fulfill({ status: s, contentType: 'application/json', headers: H, body: JSON.stringify(d) });
      if (u.includes('grant_type=refresh_token') && r.request().method() === 'POST') { if (S.refresh === 'net') return r.abort(); if (S.refresh !== 'ok') return J(S.refresh, { error: 'x' }) }
      if (u.includes('/verify') || u.includes('grant_type=refresh_token')) return J(200, { access_token: 'AT', refresh_token: 'RT', expires_in: 3600, user: { id: 'sb-1', phone: '61412345678' } });
      return r.fulfill({ status: 204, headers: H, body: '' }) });
    await pg.route(u => !/^https:\/\/(nanbanqiu\.app|xosrdkrkfxkdrwldfhac\.supabase\.co)\//.test(u.toString()), r => r.abort());
    const ready = async () => { await pg.waitForFunction(() => typeof openAuth === 'function' && typeof nbqApply === 'function'); await pg.settle(800) };
    const toMe = () => pg.evaluate(w => { if (w) { UI.tab = 'me'; render() } else go('me') }, W);
    const login = async () => { await pg.evaluate(() => { try { sessionStorage.setItem('nbq_a2hs_first', '1') } catch (_) { } bdgClose(true); document.getElementById('imgSaveBox')?.remove(); openAuth(null) }); await pg.settle(300); await pg.fill('#ph', '0412 345 678'); await pg.click('[data-a="sendCode"]'); await pg.waitForFunction(() => { const o = document.getElementById('otp'); return !!o && typeof o.oninput === 'function' }); await pg.fill('#otp', '123456');
      await pg.waitForFunction(() => typeof ME !== 'undefined' && !!ME, null, { timeout: 10000 }).catch(e => { throw new Error('登录后等 ME 就绪超时（R003）：' + e.message) }); await pg.settle(800); await toMe(); await pg.evaluate(() => nbqSnapSave()); await pg.settle(300) };
    const expire = () => pg.evaluate(() => { const k = JSON.parse(localStorage.getItem('nbq_sb')); k.expires_at = Math.floor(Date.now() / 1000) - 7200; localStorage.setItem('nbq_sb', JSON.stringify(k)) });
    const clearToast = () => pg.evaluate(() => { const t = document.getElementById('toast'); t.textContent = ''; t.classList.remove('show') });
    const st = () => pg.evaluate(g => ({ text: document.body.innerText, mine: /我的 Club|samantha/i.test(document.body.innerText), loginBtn: [...document.querySelectorAll('[data-a="login"]')].some(e => e.checkVisibility()), me: !!ME,
      sb: localStorage.getItem('nbq_sb') !== null, snap: localStorage.getItem('nbq_snap') !== null, ho: localStorage.getItem('nbq_ho') !== null, toast: (document.getElementById('toast') || {}).textContent || '', games: GAMES.filter(x => x.id === g).length }), G1);
    const brief = s => ({ ...s, text: s.text.slice(0, 160) });
    const loggedOut = s => !s.mine && s.loginBtn && !s.me;

    await pg.goto('https://nanbanqiu.app/'); await ready(); S.now = await pg.evaluate(() => Date.now()); await pg.reload(); await ready();
    await login();
    const run = js => () => pg.evaluate(js => { eval(js) }, js);
    for (const c of [
      { n: '重查举报', hold: 'GET /api/reports/mine', go: run(`REPORTS.push({reporter_id:ME.id,target_type:'user',target_id:'${HOST}',status:'open'});repOpen('user','${HOST}','card')`) },
    ]) {
      S.refresh = 'ok'; await login(); await clearToast(); await pg.settle(300); const n0 = errs.length;
      S.hold = c.hold; S.release = null; await c.go(); if (!(await pg.until(() => !!S.release, 5000))) throw new Error('等挂起的请求发出（' + c.n + '）超时（R003）');
      await expire(); S.refresh = 400; await pg.evaluate(() => nbqFresh(true)); await pg.settle(600); S.release(); await pg.settle(1200);
      const s = await st();
      T(tag(`${c.n}返回前登录已失效：不报脚本错误，停在未登录，提示是「登录已失效」`), errs.length === n0 && !s.me && s.toast.includes(LOST), [errs.slice(n0), s.toast]);
    }
    await ctx.close();
  }
  await b.close(); console.log(`session_lost_guards: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1) });
