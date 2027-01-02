// #1621 后台「俱乐部活动待核对」：上线的能撤回（真页面 ↔ 真 server/admin/api.mjs ↔ 真 PostgreSQL）。夹具同 admin_ops.mjs。
import fs from 'fs'; import { createRequire } from 'module'; import http from 'http'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
import { startCluster, loadSchema } from '../pg/cluster.mjs';
const require = createRequire(import.meta.url), pg = require('pg'), { chromium } = require('playwright');
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.env.NBQ_DIR || path.join(HERE, '..', '..');
const AU = await import(pathToFileURL(path.join(DIR, 'server/admin/auth.mjs'))), API = await import(pathToFileURL(path.join(DIR, 'server/admin/api.mjs')));
const HTML = fs.readFileSync(path.join(DIR, '南伴球_后台.html'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 6000) => { const end = Date.now() + ms; while (Date.now() < end) { try { if (await fn()) return true } catch (_) { } await sleep(80) } return false };

const c = startCluster(); let su, br, srv;
try {
  c.createdb('nbq');
  const errs = loadSchema(c, 'nbq', path.join(DIR, 'schema.sql')); T('schema 执行无错误', !errs.length, errs.slice(0, 3));
  c.psql('nbq', `-c "alter role nbq_admin_api login"`);
  su = new pg.Pool({ host: c.host, port: c.port, user: 'postgres', database: 'nbq', max: 3 });
  const q = (s, p) => su.query(s, p), one = async (s, p) => (await q(s, p)).rows[0];
  const PW = 'correct horse battery', SEC = AU.newTotpSecret(), PH = AU.hashPassword(PW);
  for (const [e, n, r] of [['han@x.com', 'Han', 'owner'], ['ops@x.com', 'Amy', 'operator'], ['view@x.com', 'Leo', 'viewer']])
    await q(`insert into admin_users(email,name,role,password_hash,totp_secret,recovery_hashes) values ($1,$2,$3,$4,$5,'{}')`, [e, n, r, PH, SEC]);
  let un = 0; const user = async (nick, o = {}) => one(`insert into users(phone_e164,nickname,utr,gender,pact_accepted_at,home_city) values ($1,$2,5,$3,now(),'melb') returning id, member_no::int as no`, ['+6142' + String(++un).padStart(7, '0'), nick, o.gender ?? 'm']);

  let clock = 1_800_000_000_000;
  const connect = async () => { const cl = new pg.Client({ host: c.host, port: c.port, user: 'nbq_admin_api', database: 'nbq' }); await cl.connect(); return cl };
  srv = http.createServer(async (req, res) => {
    const chunks = []; for await (const b of req) chunks.push(b);
    if (!req.url.startsWith('/admin/api')) { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(HTML) }
    const h = new Headers(); for (const [k, v] of Object.entries(req.headers)) h.set(k, String(v)); h.set('CF-Connecting-IP', '203.0.113.9');
    const r = await API.handleAdmin(new Request('http://' + req.headers.host + req.url, { method: req.method, headers: h, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) }), { connect, hosts: ['127.0.0.1'], now: () => clock });
    const out = {}; r.headers.forEach((v, k) => { out[k] = v }); res.writeHead(r.status, out); res.end(await r.text());
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const URL0 = `http://127.0.0.1:${srv.address().port}/admin`;
  const exe = [process.env.NBQ_CHROMIUM, '/opt/pw-browsers/chromium'].find(x => x && fs.existsSync(x));
  br = await chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox'] });
  const vis = (p, s) => p.evaluate(s => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0 }, s);
  const txt = (p, s) => p.evaluate(s => document.querySelector(s)?.innerText || '', s);
  // 登录一个角色，返回 {p, pe}：pe 收集页面错误和未处理的异步错误（await 里抛的错不算 pageerror）
  const session = async email => {
    const ctx = await br.newContext({ viewport: { width: 1360, height: 900 }, acceptDownloads: true }), p = await ctx.newPage(), pe = [];
    p.on('pageerror', e => pe.push(e.message)); await p.addInitScript(() => addEventListener('unhandledrejection', e => console.error('UNHANDLED ' + (e.reason && e.reason.message))));
    p.on('console', m => { if (m.text().startsWith('UNHANDLED')) pe.push(m.text()) });
    await p.goto(URL0); await until(() => vis(p, '#lgEmail'));
    clock += 30e3; await p.fill('#lgEmail', email); await p.fill('#lgPw', PW); await p.fill('#lgCode', AU.totp(SEC, clock)); await p.click('.go');
    T(`${email} 登录进后台`, await until(() => vis(p, '#app')));
    return { p, pe, ctx };
  };
  const goPage = async (p, k) => { await p.click(`#nav [data-pg="${k}"]`); await until(async () => (await txt(p, '#pt')).length > 0) };
  const reload = async p => { await p.reload(); await until(() => vis(p, '#app')) };

  const V = (await one(`insert into venues(name, short_name, suburb, location, status, city) values ('Undo Test TC','Undo TC','Kew', st_setsrid(st_makepoint(145.03, -37.80), 4326)::geography, 'active', 'melb') returning id`)).id;
  const S = await one(`insert into venue_sessions(venue_id, title, kind, access, visitors) values ($1, 'Friday Night Social', 'social', 'drop_in', 'yes') returning id, no::int as no`, [V]);
  await q(`insert into venue_session_times(session_id, repeat, dow, start_time) values ($1, 'weekly', '{5}', '19:00')`, [S.id]);
  await q(`update venue_sessions set source_id = null where id=$1`, [S.id]);
  await q(`with x as (insert into venue_sources(venue_id, url, kind) values ($1, 'https://club.example.org/social', 'club_site') returning id)
    update venue_sessions set source_id = x.id from x where venue_sessions.id = $2`, [V, S.id]);
  const st = async () => (await one(`select status from venue_sessions where id=$1`, [S.id])).status;
  const { p, pe, ctx } = await session('ops@x.com');
  let ask = '', yes = true, stale = true; p.on('dialog', d => { ask = d.message(); return (/别人改过/.test(ask) ? stale : yes) ? d.accept() : d.dismiss() });
  const btn = k => `[data-svr="${k}"][data-no="${S.no}"]`, has = s => p.evaluate(s => !!document.querySelector(s), s);
  const tab = async k => { await p.click(`[data-svr="tab"][data-st="${k}"]`); return until(() => has(`[data-no="${S.no}"]`)) };
  await goPage(p, 'review');
  T('草稿页列出来', await until(() => has(btn('active'))));
  await p.click(btn('active'));
  T('上线后从草稿页消失', await until(async () => !(await has(btn('ended'))) && await st() === 'active'));
  T('「上线」页找得到，有改回草稿 / 暂停 / 结束', await tab('active') && await has(btn('draft')) && await has(btn('paused')) && await has(btn('ended')));
  yes = false; await p.click(btn('draft')); await sleep(400);
  T('撤回要确认，点取消不改', /看不到/.test(ask) && await st() === 'active', ask);
  yes = true; await p.click(btn('paused'));
  T('暂停 → 库里 paused', await until(async () => await st() === 'paused'));
  T('「暂停」页能恢复上线', await tab('paused') && await has(btn('active')));
  await p.click(btn('draft'));
  T('改回草稿 → 库里 draft', await until(async () => await st() === 'draft'));
  await reload(p); await goPage(p, 'review');
  T('刷新页面后回到草稿页、它还在', await until(() => has(btn('active'))));
  await p.click(btn('ended')); await until(async () => await st() === 'ended');
  T('「已结束」页能改回草稿', await tab('ended') && await has(btn('draft')));
  // 下面四条是 #1674 复核点名「没有测试守着」的行为
  const mkS = async (title, access) => one(`insert into venue_sessions(venue_id, title, kind, access, visitors) values ($1, $2, 'social', $3, 'yes') returning id, no::int as no`, [V, title, access]);
  const S2 = await mkS('Sunday Social', 'drop_in'), S3 = await mkS('资料不全的一场', 'unknown');
  await q(`insert into venue_session_times(session_id, repeat, dow, start_time) values ($1, 'weekly', '{7}', '10:00')`, [S2.id]);
  await q(`update venue_sessions set source_id = (select source_id from venue_sessions where id = $2) where id = $1`, [S2.id, S.id]);   // 上线要有来源（发布闸门）
  const stOf = async x => (await one(`select status from venue_sessions where id=$1`, [x.id])).status;
  const btnOf = (x, k) => `[data-svr="${k}"][data-no="${x.no}"]`;
  await p.click('[data-svr="tab"][data-st="draft"]'); await p.click('[data-svr="reload"]');
  T('两场新草稿列出来', await until(() => has(btnOf(S2, 'active')) && has(btnOf(S3, 'active'))));
  T('资料不全的一场「上线」点不了，齐的能点', await p.locator(btnOf(S3, 'active')).isDisabled() && !(await p.locator(btnOf(S2, 'active')).isDisabled()));
  // 读列表的请求先扣住：看切页瞬间有没有还挂着旧行，以及读途中再换页会不会用错结果
  const held = []; await p.route('**/admin/api/social/sessions?*', r => { held.push(r) });
  const reqSt = r => new URL(r.request().url()).searchParams.get('status');
  await p.click('[data-svr="tab"][data-st="paused"]');
  T('换状态页：旧列表立刻清掉（读取中）', await until(() => held.length === 1) && !(await has(`[data-no="${S2.no}"]`)) && /读取中/.test(await txt(p, '#view, #app')));
  await p.click('[data-svr="tab"][data-st="draft"]'); await sleep(200);
  await held.shift().continue();   // 「暂停」的结果此时回来：已经不在那一页
  T('读途中换页：旧结果丢掉、按当前页重读', await until(() => held.length === 1) && reqSt(held[0]) === 'draft' && !(await has(`[data-no="${S.no}"]`)), held.map(reqSt));
  await held.shift().continue(); await p.unroute('**/admin/api/social/sessions?*');
  T('重读后是草稿页的内容', await until(() => has(btnOf(S2, 'active'))) && await has(btnOf(S3, 'active')));
  await p.click(btnOf(S2, 'active'));
  T('按编号取行：只上线点的那一场', await until(async () => await stOf(S2) === 'active') && await stOf(S3) === 'draft' && await st() === 'ended', [await stOf(S2), await stOf(S3), await st()]);
  // 上面造的两场只为本段用，清掉，免得影响下面的指标与队列计数
  await q(`update venue_sessions set status = 'draft' where id = any($1::uuid[])`, [[S2.id, S3.id]]);   // 库里的发布闸门不让删「上线」场次的唯一时间（#1877）
  await q(`delete from venue_session_times where session_id = any($1::uuid[])`, [[S2.id, S3.id]]);
  await q(`delete from venue_sessions where id = any($1::uuid[])`, [[S2.id, S3.id]]);
  await p.click('[data-svr="tab"][data-st="ended"]'); await until(() => has(btn('draft')));

  // 版本保护（#1621 第 2 条）：页面读到之后别人改过 → 先问，点取消不改、点确定才改（最后停在草稿，接下面的保鲜流程）
  await q(`update venue_sessions set rev = rev + 1 where id=$1`, [S.id]);
  stale = false; await p.click(btn('draft')); await sleep(600);
  T('别人改过：弹确认，点取消不改', /别人改过/.test(ask) && await st() === 'ended', ask);
  await until(() => has(btn('draft'))); await q(`update venue_sessions set rev = rev + 1 where id=$1`, [S.id]);
  stale = true; await p.click(btn('draft'));
  T('点确定：按我的改', await until(async () => await st() === 'draft'));
  // 保鲜（ADR 0036）：该复核了、停一次、改电话、指标行、机器提醒
  const answers = []; p.removeAllListeners('dialog'); p.on('dialog', d => { ask = d.message(); return d.accept(d.type() === 'prompt' ? answers.shift() ?? '' : undefined) });
  await reload(p); await goPage(p, 'review'); await until(() => has(btn('active'))); await p.click(btn('active')); await until(async () => await st() === 'active');
  await q(`update venue_sessions set next_check_at = mel_today() + 3 where id=$1`, [S.id]);
  T('「该复核了」列出快到期的', await tab('due') && await has(btn('active')));
  T('指标行在', await until(async () => /14 天内要复核 1/.test(await txt(p, '#page'))), (await txt(p, '#page')).slice(0, 300));
  const today = (await one(`select mel_today()::text d`)).d;
  answers.push(today, ''); await p.click(btn('date'));
  T('停一次 → 库里记了取消、页面写出来', await until(async () => +(await one(`select count(*)::int n from venue_session_dates where change='cancel'`)).n === 1) && await until(async () => new RegExp(today + ' 停办').test(await txt(p, '#page'))));
  answers.push('03 9123 4567'); await p.click(btn('phone'));
  T('补电话 → 球场有了、行里显示', await until(async () => (await one(`select contact_phone from venues where id=$1`, [V])).contact_phone === '03 9123 4567') && await until(async () => /电话：03 9123 4567/.test(await txt(p, '#page'))));
  await p.click(btn('active'));
  T('复核过：离开「该复核了」', await until(async () => !(await has(btn('active')))));
  await q(`insert into venue_suggestions(venue_id, payload, origin, target, target_id, op, changes, evidence) values ($1, '{"v":2}', 'machine', 'venue', $1, 'flag', '{}', '{"url":"https://a.example.org","note":"页面有变化：周五 7pm"}')`, [V]);
  await reload(p); await goPage(p, 'review');
  T('机器提醒在待审核里，标「页面有变化」并带读到的字', await until(async () => /页面有变化[\s\S]*周五 7pm/.test(await txt(p, '#page'))));
  // 深读到的新场次（20270303）：标「新活动」，不露来源编号；已上线和原页对不上的（20270302）说得出是哪一种
  await q(`insert into venue_suggestions(venue_id, payload, origin, target, op, changes, evidence) values ($1, '{"v":2}', 'machine', 'session', 'create', '{"title":{"old":null,"new":"Social Tennis Wed 06:10"},"source_id":{"old":null,"new":"0a0a0a0a-0000-4000-8000-000000000000"},"times":{"old":null,"new":[{"repeat":"weekly","dow":[3],"start":"06:10"}]}}', '{"url":"https://a.example.org/new","key":"3 06:10","note":"俱乐部页面上有、库里没有"}')`, [V]);
  await q(`insert into venue_suggestions(venue_id, payload, origin, target, target_id, op, changes, evidence) select venue_id, '{"v":2}', 'machine', 'session', id, 'flag', '{}', '{"read":"conflict","url":"https://a.example.org","note":"和原页对不上（停办）"}' from venue_sessions where venue_id = $1 limit 1`, [V]);
  await p.click('[data-scr="reload"]');
  T('深读到的新场次：标「新活动（通过后是草稿）」，时间给人看，不露来源编号', await until(async () => (x => x.includes('新活动（通过后是草稿）') && x.includes('每周三 06:10') && !x.includes('0a0a0a0a'))(await txt(p, '#page'))));
  T('已上线和原页对不上：单独的说法，不混成「页面有变化」', await until(async () => /已上线，和原页对不上[\s\S]*和原页对不上（停办）/.test(await txt(p, '#page'))));
  await q(`delete from venue_suggestions where evidence->>'key' = '3 06:10' or evidence ? 'read'`); await p.click('[data-scr="reload"]');
  // 审核球友提交：改一改再通过、停这一次
  const U = await user('阿甲'), sid = (await one(`select id from venue_sessions where no=$1`, [S.no])).id;
  const sugg = (op, changes, ev, ago) => one(`insert into venue_suggestions(venue_id, user_id, payload, origin, target, target_id, op, changes, evidence, base_rev, created_at)
    values ($1, $2, '{"v":2}', 'user', 'session', $3, $4, $5, $6, (select rev from venue_sessions where id=$3), now() - $7::interval) returning id`, [V, U.id, sid, op, JSON.stringify(changes), JSON.stringify(ev), ago]);
  const g1 = await sugg('update', { fee_visitor: { old: null, new: 12 }, level_text: { old: null, new: '中级以上' } }, { kind: 'club_confirmed', note: '门口贴的价目' }, '8 days');
  await reload(p); await goPage(p, 'review');
  T('球友提交带「称已向俱乐部确认」、超 7 天标红、备注可见', await until(async () => { const t = await txt(p, '#page'); return /称已向俱乐部确认/.test(t) && /超过 7 天没处理/.test(t) && /门口贴的价目/.test(t) }), (await txt(p, '#page')).slice(0, 600));
  await p.click('[data-scr="edit"] >> nth=0');
  T('展开编辑表单：预填建议值和当前时间', await until(() => has('[data-scr-f="fee_visitor"]')) && await p.inputValue('[data-scr-f="fee_visitor"]') === '12' && await p.inputValue('[data-scr-f="start"]') === '19:00');
  await p.fill('[data-scr-f="fee_visitor"]', '15'); await p.fill('[data-scr-f="start"]', '19:30'); await p.check('[data-scr-f="verified"]');
  await p.click('[data-scr="save"]');
  const now = () => one(`select s.fee_visitor::float as fee, s.verified_at = mel_today() as today, to_char(t.start_time, 'HH24:MI') as start from venue_sessions s join venue_session_times t on t.session_id = s.id where s.id=$1`, [sid]);
  T('改后通过：费用、时间、核对日都写进活动', await until(async () => { const x = await now(); return x.fee === 15 && x.start === '19:30' && x.today }), await now());
  T('表单里没有的建议字段照样写进去', (await one(`select level_text from venue_sessions where id=$1`, [sid])).level_text === '中级以上');
  const g2 = await sugg('flag', {}, { kind: 'other', note: '时间：停这次 ' + today }, '1 hour');
  await q(`delete from venue_session_dates`); await reload(p); await goPage(p, 'review');
  await until(() => has('[data-scr="stop"]')); answers.length = 0; answers.push(today); await p.click('[data-scr="stop"] >> nth=0');
  T('停这一次：记单场停办，这条提交标成处理过', await until(async () => +(await one(`select count(*)::int n from venue_session_dates where change='cancel'`)).n === 1 && (await one(`select status from venue_suggestions where id=$1`, [g2.id])).status === 'applied'));
  const g3 = await sugg('close', {}, { kind: 'other', note: '停办' }, '1 hour');
  await q(`delete from venue_session_dates`); await reload(p); await goPage(p, 'review');
  await until(() => has('[data-scr="stop"]'));
  T('「说不办了」的提交不给「改一改」', !(await has('[data-scr="edit"]')));
  answers.length = 0; answers.push(today); await p.click('[data-scr="stop"] >> nth=0');
  T('对「说不办了」点停这一次：只记单场，活动不结束、提交还在队列', await until(async () => +(await one(`select count(*)::int n from venue_session_dates where change='cancel'`)).n === 1)
    && (await p.waitForTimeout(600), (await one(`select status from venue_sessions where id=$1`, [sid])).status !== 'ended') && (await one(`select status from venue_suggestions where id=$1`, [g3.id])).status === 'pending');
  T('补来源按网址认种类', await p.evaluate(() => ['https://www.facebook.com/x', 'https://instagram.com/x', 'https://play.tennis.com.au/x', 'https://a.org/t.pdf', 'https://www.monash.vic.gov.au/x', 'https://notfacebook.com/', 'https://club.org.au/'].map(svrKind).join()) === 'facebook,instagram,clubspark,pdf,council,club_site,club_site');
  // #1988 §12.5 第 1 项：没有待审提醒的场次也能直接改
  const ed = `[data-svr="content"][data-no="${S.no}"]`, f = k => `[data-sve="${k}"]`;
  const cur = () => one(`select s.fee_visitor::float fee, s.fee_note, s.audience, s.title, s.rev, to_char(t.start_time, 'HH24:MI') start, to_char(t.end_time, 'HH24:MI') as "end" from venue_sessions s join venue_session_times t on t.session_id = s.id where s.id = $1`, [sid]);
  await q(`update venue_sessions set status = 'draft' where id = $1`, [sid]);
  await reload(p); await goPage(p, 'review'); await until(() => has(ed));
  await p.click(ed);
  T('点「改内容」展开表单，预填现在的值', await until(() => has(f('fee_visitor'))) && await p.inputValue(f('fee_visitor')) === '15' && await p.inputValue(f('t0.start')) === '19:30');
  await p.fill(f('fee_visitor'), '18'); await p.fill(f('fee_note'), '含球和灯'); await p.fill(f('t0.end'), '21:30'); await p.fill(f('audience'), 'women, seniors'); await p.fill(f('title'), 'Friday Social Night');
  await p.click('[data-svr="save"]');
  T('保存后库里是新值', await until(async () => { const x = await cur(); return x.fee === 18 && x.fee_note === '含球和灯' && x.end === '21:30' && x.start === '19:30' && String(x.audience) === 'women,seniors' && x.title === 'Friday Social Night' }), await cur());
  T('表单收起、列表里是新值', await until(async () => !(await has(f('fee_visitor'))) && /非会员 \$18/.test(await txt(p, '#page'))));
  await p.click(ed); await until(() => has(f('fee_visitor')));
  await q(`update venue_sessions set rev = rev + 1 where id = $1`, [sid]);
  await p.fill(f('fee_visitor'), '20'); await p.click('[data-svr="save"]');
  T('别人刚改过：不覆盖，提示并收起重读', await until(async () => !(await has(f('fee_visitor'))) && /刚被别人改过/.test(await txt(p, 'body'))) && (await cur()).fee === 18, await cur());
  // 程序读到一致（#1988）：整批上线会发出全部，所以全部列出、每场带原文
  await q(`with s as (insert into venue_sessions(venue_id, title, kind, access, visitors, source_id) select $1, 'Batch ' || g, 'social', 'drop_in', 'yes', (select source_id from venue_sessions where id = $2) from generate_series(1, 35) g returning id, source_id, rev, title),
    t as (insert into venue_session_times(session_id, repeat, dow, start_time) select id, 'weekly', '{3}', '19:00' from s)
    insert into venue_session_reads(session_id, source_id, rev, rule, level, line) select id, source_id, rev, social_read_rule(), 'match', 'Wed 7pm line of ' || title from s`, [V, sid]);
  await reload(p); await goPage(p, 'review');
  const lines = async () => new Set((await txt(p, '#page')).match(/原文：Wed 7pm line of Batch \d+/g) || []).size;
  T('程序读到一致：35 场全部列出、带原文，按钮说的场数和列出的一样', await until(async () => await lines() === 35) && /35 场草稿/.test(await txt(p, '#page')), await lines());
  T('全程没有页面错误', !pe.length, pe); await ctx.close();

  // 开关页「开放新功能」（ADR 0017 修订 1，#1988）：未开放 → 开放 → 被远程关闭 → 恢复 → 收回；理由必填；失败有提示
  { const { p, pe, ctx } = await session('han@x.com'), card = () => txt(p, '[data-rswon="on_social"]'), row = k => one('select is_on from app_switches where key=$1', [k]);
    const offPill = () => p.evaluate(() => document.querySelector('[data-rsw="set"][data-k="off_social"]').closest('.card').querySelector('.pill').textContent);
    const go = async (k, reason) => { await p.click(`[data-rsw="set"][data-k="${k}"]`); await until(() => vis(p, '#admRin')); await p.fill('#admRin', reason); await p.click('[data-admrok]') };
    await goPage(p, 'switches'); await until(async () => /Club Social/.test(await card()));
    T('默认：未开放，熄灭那行也写未开放（不写正常），写明下一次打开才出现', /未开放/.test(await card()) && await offPill() === '未开放' && /下一次打开才出现/.test(await txt(p, '#page')) && !(await row('on_social')), await card());
    await go('on_social', '短'); T('理由太短：不提交', /理由/.test(await txt(p, '#admRe')) && !(await row('on_social'))); await p.click('[data-admrx]', { position: { x: 5, y: 5 } });
    await p.route('**/admin/api/switches/set', r => r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"db_unavailable"}' }));
    await go('on_social', '测试失败提示'); T('接口失败：有提示，仍显示未开放，按钮能再点', await until(async () => (await p.evaluate(() => [...document.querySelectorAll('[class*=toast],[id*=oast]')].map(e => e.textContent).join(''))).length > 2) && /未开放/.test(await card()) && !(await p.isDisabled('[data-k="on_social"]')));
    await p.unroute('**/admin/api/switches/set');
    await go('on_social', '测试开放活动'); T('开放：库里是开，卡片显示已开放，熄灭那行变正常', await until(async () => /已开放/.test(await card())) && (await row('on_social')).is_on && await offPill() === '正常', await card());
    await go('off_social', '测试远程关闭'); T('再远程关闭：卡片写明被远程关闭', await until(async () => /已开放，但被远程关闭/.test(await card())) && (await row('on_social')).is_on, await card());
    await go('off_social', '测试恢复功能'); await until(async () => !/被远程关闭/.test(await card()));
    await go('on_social', '测试收回入口'); T('收回：回到未开放', await until(async () => /未开放/.test(await card())) && !(await row('on_social')).is_on, await card());
    T('开关页没有页面错误', !pe.length, pe); await ctx.close(); }
} catch (e) { fail++; console.log('FAIL 异常 ' + (e.stack || e).toString().slice(0, 800)) }
finally { try { await br?.close() } catch (_) { } try { srv?.close() } catch (_) { } try { await su?.end() } catch (_) { } c.stop() }
console.log(`admin_social: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
