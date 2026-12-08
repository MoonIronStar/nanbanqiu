// 升级链（ADR 0016 修订 1 第 9、10 条 · Issue #720 P1）：上一个 deploy-* 构建 → 待测构建 → 回到上一版，三项断言：仍登录、草稿在、不白屏。
//   场景：冷启动 · 两个标签 · 离线 · 弱网 · 旧页面 + 新 Service Worker；另有历史夹具（tests/spec/storage_history.json）每条都读成已登录态。
//   观察档：默认失败只打印「OBSERVE-FAIL」、退出码 0（不进 pr_merge --check）；NBQ_UPGRADE_ENFORCE=1 才红。NBQ_UPGRADE_BREAK=1 = 故意把待测构建的登录存储键改掉，证明测得到。
//   引擎：Chromium；本机装了 WebKit 才加跑（NBQ_UPGRADE_ENGINES=chromium,webkit 可指定）。上一版 = git tag -l 'deploy-*' 最新一个，git archive 到临时目录构建，不动工作区。
const pw = require('playwright'); const path = require('path'), fs = require('fs'), os = require('os'), cp = require('child_process');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..'), ENF = !!process.env.NBQ_UPGRADE_ENFORCE, BRK = !!process.env.NBQ_UPGRADE_BREAK;
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log((ENF ? 'FAIL ' : 'OBSERVE-FAIL ') + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const sh = (c, o) => cp.execSync(c, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...o }).trim();
const HIST = JSON.parse(fs.readFileSync(path.join(DIR, 'tests/spec/storage_history.json'), 'utf8'));
const ME = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', SB = 'https://xosrdkrkfxkdrwldfhac.supabase.co', DRAFT = '升级链草稿：周六双打';
const meUser = { id: ME, member_no: 1288, nickname: 'Sam', last_initial: 'L', utr: 5, utr_estimated: false, avatar_kind: 'letter', avatar_animal: null, avatar_color: 'paper', card_theme: 'court', created_at: '2026-01-01T00:00:00Z', gender: 'f', club_ids: [] };
(async () => {
  let tag = sh('git tag -l "deploy-*"', { cwd: DIR }).split('\n').filter(Boolean).sort().pop();
  const OKT = t => /^deploy-[\w.-]+$/.test(t || '') ? t : '';   // 标签名只许这些字符（要拼进 shell）
  if (!tag) try { tag = sh('git ls-remote --tags origin "deploy-*"', { cwd: DIR }).split('\n').map(l => l.split('refs/tags/')[1]).filter(Boolean).sort().pop(); tag = OKT(tag); if (tag) sh(`git fetch -q --depth=1 origin tag ${tag}`, { cwd: DIR }) } catch (_) { tag = '' }   // CI 浅克隆没有标签：现拉最近一个
  tag = OKT(tag); if (!tag) { console.log('upgrade_chain: 没有可用的 deploy-* 标记（浅克隆没拉到标签？）' + (ENF ? '' : '—— 观察档跳过')); console.log(`upgrade_chain: 0 通过, ${ENF ? 1 : 0} 失败`); process.exit(ENF ? 1 : 0) }
  const OLD = fs.mkdtempSync(path.join(os.tmpdir(), 'nbq-old-'));
  sh(`git archive ${tag} | tar -x -C ${OLD} && node tools/build.mjs`, { cwd: DIR, shell: '/bin/bash' }); sh('node tools/build.mjs', { cwd: OLD });
  const read = (root, f) => fs.readFileSync(path.join(root, f), 'utf8'), swNew = read(DIR, 'sw.js');
  const html = (root, f) => { let t = read(root, f); if (root === DIR && BRK) t = t.split("K='nbq_sb',").join("K='nbq_sb_x',"); return t };
  const engines = (process.env.NBQ_UPGRADE_ENGINES || 'chromium,webkit').split(',').filter(e => e === 'chromium' || (fs.existsSync(pw[e].executablePath() || '')));
  console.log(`upgrade_chain: 上一版 ${tag}，引擎 ${engines.join('+')}${ENF ? '' : '（观察档）'}`);
  for (const eng of engines) for (const f of ['南伴球_PWA.html', '南伴球_Web.html']) {
    const b = await pw[eng].launch(eng === 'chromium' ? { executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] } : {}), W = f.includes('Web'), tg = s => `${eng} ${f} ${s}`;
    const ctx = await b.newContext({ viewport: W ? { width: 1360, height: 860 } : { width: 390, height: 844 } }); let cur = 'old', net = 'ok', swFrom = 'new'; const errs = [];
    const J = (r, s, d) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(d) });
    await ctx.route('https://nanbanqiu.app/**', async r => { const u = new URL(r.request().url()), p = u.pathname;
      if (p === '/sw.js') return r.fulfill({ status: 200, contentType: 'application/javascript', body: swFrom === 'new' ? swNew : read(OLD, 'sw.js') });
      if (/^\/(vendor|icons)\//.test(p)) return r.fulfill({ status: 404, body: '' });
      if (!p.startsWith('/api/')) return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html(cur === 'old' ? OLD : DIR, f) });
      if (net === 'off') return r.abort(); if (net === 'slow') await new Promise(k => setTimeout(k, 1500));
      return J(r, 200, p === '/api/me' ? { registered: true, user: meUser } : { games: [], venues: [], notifications: [], participants: [], profiles: {}, switches: {}, invites: [], threads: [], blocks: [] }) });
    await ctx.route(SB + '/**', r => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{}' }));
    const open = async (pg, which) => { cur = which; pg.on('pageerror', e => errs.push(e.message)); await pg.goto('https://nanbanqiu.app/' + (W ? '' : 'pwa.html')); await pg.settle(1200) };
    const st = pg => pg.evaluate(() => ({ me: typeof ME !== 'undefined' && ME ? ME.name : null, sb: !!localStorage.getItem('nbq_sb'), body: document.body.innerText.length, draft: (() => { try { return JSON.parse(localStorage.getItem('nbq_sb_draft') || 'null') } catch (_) { return null } })() }));
    const want = async (pg, s) => { const up = await pg.until(() => pg.evaluate(() => typeof ME !== 'undefined' && !!ME), 8000); const x = await st(pg); T(tg(`${s}：仍登录`), up && x.me === 'Sam' && x.sb, x); T(tg(`${s}：不白屏`), x.body > 40 && !errs.length, [x.body, errs]); if (!W) T(tg(`${s}：草稿在`), !!x.draft && x.draft.text === DRAFT, x.draft); errs.length = 0 };
    const reload = async (pg, which) => { cur = which; await pg.reload(); await pg.settle(1200) };

    // 夹具：历史上每种存储样本，当前构建都要读成已登录态（nbq_sb / nbq_ho 看内存里的登录；nbq_snap 看离线时用快照画出来）
    const fx = await ctx.newPage(); await open(fx, 'new');
    for (const h of HIST.samples.filter(h => h.value)) { net = h.key === 'nbq_snap' ? 'off' : 'ok'; await fx.evaluate(([h, uid]) => { localStorage.clear(); const now = Date.now(), v = JSON.parse(JSON.stringify(h.value));
        if (h.key === 'nbq_sb') { v.expires_at = Math.floor(now / 1000) + 3600; v.uid = uid } localStorage.setItem('nbq_sb', JSON.stringify(h.key === 'nbq_sb' ? v : { access_token: 'AT', refresh_token: 'RT', expires_at: Math.floor(now / 1000) + 3600, uid, phone: '61412345678' }));
        if (h.key === 'nbq_ho') { v.exp = now + 864e5 * 5; v.uid = uid; localStorage.setItem('nbq_ho', JSON.stringify(v)) }
        if (h.key === 'nbq_snap') { v.at = now; v.uid = uid; v.r.me = uid; localStorage.setItem('nbq_snap', JSON.stringify(v)) } }, [h, ME]);
      await fx.reload(); await fx.settle(1500); const x = await st(fx);
      T(tg(`夹具 ${h.key}@${h.since}（${h.name}）：读成已登录态`), x.me !== null && x.sb && (h.key !== 'nbq_ho' || await fx.evaluate(() => !!localStorage.getItem('nbq_ho'))), x) }
    await fx.close(); net = 'ok';

    // 上一版里登录、写草稿
    const pg = await ctx.newPage(); await open(pg, 'old');
    await pg.evaluate(([uid, d]) => { localStorage.clear(); localStorage.setItem('nbq_sb', JSON.stringify({ access_token: 'AT', refresh_token: 'RT', expires_at: Math.floor(Date.now() / 1000) + 3600, uid, phone: '61412345678' })); localStorage.setItem('nbq_sb_draft', JSON.stringify({ text: d, tone: '', topic: null, loc: null, ups: [], u: uid, at: Date.now() })) }, [ME, DRAFT]);
    await reload(pg, 'old'); await want(pg, '上一版');
    await reload(pg, 'new'); await want(pg, '冷启动 N-1→N'); await reload(pg, 'old'); await want(pg, '回滚 N→N-1');
    // 两个标签：旧标签一直开着，新标签载入待测构建，再刷新旧标签
    const p2 = await ctx.newPage(); await open(p2, 'new'); await want(p2, '两个标签（新标签）'); await want(pg, '两个标签（旧标签未刷新）'); await reload(pg, 'new'); await want(pg, '两个标签（旧标签刷新后）'); await p2.close();
    // 离线 / 弱网：接口不通 / 很慢，仍靠本机的登录记录和快照显示已登录
    for (const [n, s] of [['off', '离线'], ['slow', '弱网']]) { net = n; await reload(pg, 'new'); await want(pg, `${s} N`); await reload(pg, 'old'); await want(pg, `${s} 回滚 N-1`); net = 'ok' }
    // 旧页面 + 新 Service Worker（ADR 未决项）：页面是上一版，注册待测构建的 sw.js，激活并接管后页面仍正常
    await reload(pg, 'old'); const swOk = await pg.evaluate(async () => { try { const r = await navigator.serviceWorker.register('/sw.js'); await navigator.serviceWorker.ready; await new Promise(k => setTimeout(k, 800)); return !!r.active } catch (e) { return String(e) } });
    T(tg('旧页面 + 新 SW：注册并激活'), swOk === true, swOk); await want(pg, '旧页面 + 新 SW');
    await b.close() }
  console.log(`upgrade_chain: ${pass} 通过, ${ENF ? fail : 0} 失败${ENF || !fail ? '' : `（观察档：${fail} 项未过，不拦）`}`); process.exit(ENF && fail ? 1 : 0);
})().catch(e => { console.log('upgrade_chain 异常：' + e.message); console.log('upgrade_chain: 0 通过, ' + (ENF ? 1 : 0) + ' 失败'); process.exit(ENF ? 1 : 0) });
