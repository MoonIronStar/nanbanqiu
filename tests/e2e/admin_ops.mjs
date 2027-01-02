// #27 第 4 步起：后台真数据页的处理操作，端到端（浏览器里的真实后台页面 ↔ 真实 server/admin/api.mjs ↔ 真实 PostgreSQL + schema.sql）。
//   每一块一节；每个写操作都验证「点 → 服务器 → 刷新页面后还在」，以及不能做的人按钮置灰、服务端也拦。
//   夹具同 admin_login.mjs：Node http 挂页面和 /admin/api；可控时钟给验证码。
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

  // ================= 1. 球友详情与处理 =================
  {
    const A = await user('小甲'), B = await user('小乙');
    const { p, pe, ctx } = await session('ops@x.com');
    await goPage(p, 'users');
    T('1.1 球友列表的行可以点开', await until(() => p.evaluate(no => !!document.querySelector(`tr[data-rud="${no}"]`), A.no)));
    await p.click(`tr[data-rud="${A.no}"]`);
    T('1.2 抽屉打开，显示昵称和编号（来自 /users/detail）', await until(async () => /小甲/.test(await txt(p, '#ud .ud')) && /#0*1\b/.test(await txt(p, '#ud .ud'))));
    T('1.3 运营：「封禁」和「看完整号码」置灰并说明需要谁', await p.evaluate(() => document.querySelector('[data-rux="st"][data-v="banned"]').disabled && document.querySelector('[data-rux="phone"]').disabled && /超级管理员/.test(document.querySelector('[data-rux="phone"]').title)));
    await p.click('[data-rux="st"][data-v="suspended"]');
    await p.click('[data-rux="go"]'); T('1.4 不选原因不能提交', /原因/.test(await txt(p, '#rudErr')));
    await p.click('[data-rux="rc"][data-v="harass"]'); await p.click('[data-rux="days"][data-v="3"]');
    await p.fill('#rudWhy', '短'); await p.click('[data-rux="go"]'); T('1.5 理由太短不能提交', /至少 4 个字/.test(await txt(p, '#rudErr')));
    await p.fill('#rudWhy', '聊天里多次骚扰，已核实'); await p.click('[data-rux="go"]');
    T('1.6 提交后：抽屉重读，显示「暂停」和状态记录（谁、几天）', await until(async () => { const t = await txt(p, '#ud .ud'); return /暂停 3 天/.test(t) && /Amy/.test(t) && /聊天里多次骚扰/.test(t) }));
    T('1.7 库里真的改了', (await one(`select status from users where id=$1`, [A.id])).status === 'suspended');
    await reload(p); await goPage(p, 'users');
    T('1.8 刷新页面后列表里还是「暂停」', await until(() => p.evaluate(no => /暂停/.test(document.querySelector(`tr[data-rud="${no}"]`)?.innerText || ''), A.no)));
    await p.click(`tr[data-rud="${B.no}"]`); await until(async () => /小乙/.test(await txt(p, '#ud .ud')));
    await p.click('[data-rux="op"][data-v="nickname"]'); await p.fill('#admRin', '昵称含广告链接'); await p.click('[data-admrok]');
    T('1.9 重置昵称：填理由 → 抽屉重读显示「球友+编号」', await until(async () => (await txt(p, '#ud .ud')).includes('球友' + B.no)));
    await p.keyboard.press('Escape'); T('1.10 Esc 关闭抽屉', await until(async () => !(await p.evaluate(() => document.getElementById('ud').classList.contains('show')))));
    T('1.11 运营全程没有页面错误', !pe.length, pe); await ctx.close();

    const o = await session('han@x.com'); await goPage(o.p, 'users');
    await until(() => o.p.evaluate(no => !!document.querySelector(`tr[data-rud="${no}"]`), B.no)); await o.p.click(`tr[data-rud="${B.no}"]`);
    await until(async () => !(await o.p.evaluate(() => document.querySelector('[data-rux="phone"]')?.disabled ?? true)));
    await o.p.click('[data-rux="phone"]'); await o.p.fill('#admRin', '警方协查函 123'); await o.p.click('[data-admrok]');
    T('1.12 owner 看完整号码：填理由后显示，并记进操作日志', await until(async () => /\+6142\d{7}/.test(await txt(o.p, '#ud .ud'))) && !!(await one(`select 1 from admin_audit_log where action='phone.reveal' and target=$1`, [B.id])));
    await o.p.click('[data-rux="st"][data-v="banned"]'); await o.p.click('[data-rux="rc"][data-v="spam"]'); await o.p.fill('#rudWhy', '批量发广告封禁'); await o.p.click('[data-rux="go"]');
    T('1.13 owner 封禁 → 库里封禁', await until(async () => (await one(`select status from users where id=$1`, [B.id])).status === 'banned'));
    await o.p.click('#ud [data-rux="x"]');
    T('1.14 owner 全程没有页面错误', !o.pe.length, o.pe); await o.ctx.close();
  }
  // ================= 2. 风险用户 =================
  {
    const R = await user('风险丙');
    const al = (await one(`insert into risk_alerts(user_id,rule_code,value,score,window_from,window_to,suggested) values ($1,'no_show',2,50,now()-interval '30 days',now(),'review') returning id::text`, [R.id])).id;
    const { p, pe, ctx } = await session('ops@x.com');
    await goPage(p, 'safety');
    T('2.1 风险用户页：不再是占位，列出提醒（规则名、球友）', await until(async () => { const t = await txt(p, '#page'); return /爽约/.test(t) && /风险丙/.test(t) && !/还没接真数据/.test(t) }));
    T('2.2 运营看得到规则，但没有「改」按钮', await until(() => p.evaluate(() => /频率限制/.test(document.getElementById('page').innerText) && !document.querySelector('[data-rsk="edit"]'))));
    await p.click(`[data-rsk="watch"][data-id="${al}"]`);
    T('2.3 观察 7 天 → 待处理里没了，库里是观察中', await until(async () => !(await p.evaluate(id => !!document.querySelector(`[data-rsk="watch"][data-id="${id}"]`), al)) && (await one(`select status from risk_alerts where id=$1`, [al])).status === 'watching'));
    await reload(p); await goPage(p, 'safety'); await until(() => p.evaluate(() => !!document.querySelector('[data-rsk="view"][data-v="watching"]')));
    await p.click('[data-rsk="view"][data-v="watching"]');
    T('2.4 刷新后在「观察中」还在，显示处理人', await until(async () => { const t = await txt(p, '#page'); return /风险丙/.test(t) && /Amy/.test(t) }));
    await p.click(`[data-rsk="user"]`);
    T('2.5 点球友名字打开详情抽屉', await until(async () => /风险丙/.test(await txt(p, '#ud .ud'))));
    T('2.6 运营全程没有页面错误', !pe.length, pe); await ctx.close();

    const o = await session('han@x.com'); await goPage(o.p, 'safety');
    T('2.7 owner 有「改」按钮', await until(() => o.p.evaluate(() => !!document.querySelector('[data-rsk="edit"][data-kind="risk"][data-v="no_show"]'))));
    await o.p.click('[data-rsk="edit"][data-kind="risk"][data-v="no_show"]'); await o.p.fill('#rkW', '35'); await o.p.fill('#rkWhy', '上线首月调高');
    await o.p.click('[data-rsk="save"]');
    T('2.8 owner 改权重 → 库里是 35', await until(async () => (await one(`select weight from risk_rules where code='no_show'`)).weight === 35));
    await reload(o.p); await goPage(o.p, 'safety');
    T('2.9 刷新后规则表显示 35', await until(() => o.p.evaluate(() => [...document.querySelectorAll('#page tr')].some(tr => /no_show/.test(tr.innerText) && /\b35\b/.test(tr.innerText)))));
    T('2.10 owner 全程没有页面错误', !o.pe.length, o.pe); await o.ctx.close();
  }
  // ================= 3. 待审核 · 场边举报 =================
  {
    const W = await user('场边丁'), X = await user('举报戊');
    const P = (await one(`insert into sb_posts(user_id,city,body) values ($1,'melb','场边不当发布') returning id`, [W.id])).id;
    await q(`begin; set local session_replication_role = replica; insert into reports(reporter_id,target_type,target_id,reason,source,via) values ('${X.id}','sb_post','${P}','harass','in_app','sideline'); commit;`);
    const { p, pe, ctx } = await session('ops@x.com');
    await goPage(p, 'review');
    T('3.1 待审核页下面有「场边举报」，列出内容、作者、举报原因', await until(async () => { const t = await txt(p, '#page'); return /场边举报/.test(t) && /场边不当发布/.test(t) && /场边丁/.test(t) && /骚扰或冒犯/.test(t) }));
    await p.click(`[data-sq="hide"][data-id="${P}"]`); await p.fill('#admRin', '骚扰内容已核实'); await p.click('[data-admrok]');
    T('3.2 隐藏：填理由 → 库里发布已隐藏、举报已处理', await until(async () => (await one(`select status from sb_posts where id=$1`, [P])).status === 'hidden' && (await one(`select status from reports where target_id=$1`, [P])).status === 'actioned'));
    await reload(p); await goPage(p, 'review');
    T('3.3 刷新后：这条显示「已隐藏」，按钮变成「恢复显示」', await until(() => p.evaluate(id => !!document.querySelector(`[data-sq="show"][data-id="${id}"]`), P)) && /已隐藏/.test(await txt(p, '#page')));
    T('3.4 没有页面错误', !pe.length, pe); await ctx.close();
  }
  // ================= 3b. 待审核 · 地图已上线的地点（20270111：重复点后台直接合并、有问题的直接下线，不用写迁移）=================
  {
    const mk = async (nm, lng) => one(`insert into map_places(layer, kind, name, location, city, status) values ('court', 'court', $1, st_setsrid(st_makepoint($2, -37.8), 4326)::geography, 'melb', 'verified') returning id, no::int`, [nm, lng]);
    const K = await mk('球友标的 Carlson', 144.98), D = await mk('导入的 Carlson', 144.9825), H = await mk('要下线的球场', 145.05);   // D 离 K 约 220 米
    await q(`insert into map_place_sources(source, ref, place_id, tier) values ('osm', 'osm:way/9', $1, 'A')`, [D.id]);
    const { p, pe, ctx } = await session('ops@x.com');
    await goPage(p, 'review');
    T('3b.1 待审核页最下面有「地图已上线的地点」，默认公共球场、列出已上线的点和附近的点', await until(async () => { const t = await txt(p, '#page'); return /地图已上线的地点/.test(t) && /导入的 Carlson/.test(t) && /附近已上线：球友标的 Carlson/.test(t) }));
    p.on('dialog', d => d.accept());
    const row = async nm => p.evaluate(nm => { const tr = [...document.querySelectorAll('[data-mpm="hide"]')].map(b => b.closest('tr')).find(tr => tr.innerText.includes(nm)); return tr ? +tr.querySelector('[data-mpm="hide"]').dataset.i : -1 }, nm);
    let i = await row('导入的 Carlson');
    await p.selectOption(`[data-mpm-into="${i}"]`, K.id); await p.click(`[data-mpm="merge"][data-i="${i}"]`);
    T('3b.2 合并：库里是已合并、指向球友标的那个，来源编号还挂在被合并的点上', await until(async () => { const r = await one(`select status, merged_into from map_places where id=$1`, [D.id]); return r.status === 'merged' && r.merged_into === K.id })
      && (await one(`select place_id from map_place_sources where ref='osm:way/9'`)).place_id === D.id);
    T('3b.3 合并后列表重读：导入的那个不在已上线里了', await until(async () => { const t = await txt(p, '#page'); return /球友标的 Carlson/.test(t) && !/导入的 Carlson/.test(t) }));
    await p.fill('#mpmQ', '下线'); await p.click('[data-mpm="find"]');
    T('3b.4 筛选：只剩名字里有「下线」的', await until(async () => { const t = await txt(p, '#page'); return /要下线的球场/.test(t) && !/球友标的 Carlson/.test(t) }));
    i = await row('要下线的球场'); await p.click(`[data-mpm="hide"][data-i="${i}"]`);
    // 操作后除了查库还要等页面读回列表（#2122）：晚到的重画会把下面清掉的筛选词写回输入框，改名后的行被筛掉；或清掉刚填的表单
    T('3b.5 下线：库里是已下线，列表里不再有它', await until(async () => (await one(`select status from map_places where id=$1`, [H.id])).status === 'hidden') && await until(async () => /没有符合的地点/.test(await txt(p, '#page'))));
    await p.fill('#mpmQ', ''); await p.click('[data-mpm="find"]'); await p.click('[data-mpm="status"][data-v="hidden"]');
    T('3b.6 「已下线」里能看到它，有「重新上线」', await until(() => p.evaluate(() => /要下线的球场/.test(document.getElementById('page').innerText) && !!document.querySelector('[data-mpm="verify"]'))));
    await p.click('[data-mpm="verify"]');
    T('3b.7 重新上线：库里回到已上线，「已下线」里没有了', await until(async () => (await one(`select status from map_places where id=$1`, [H.id])).status === 'verified') && await until(async () => /这里还没有地点/.test(await txt(p, '#page'))));
    // 12-23（20270130）：改信息、撤销合并，点了直接生效
    await p.route(/admin\/api\/map\/review\?.*status=verified/, async r => { await sleep(1500); await r.continue() });
    await p.click('[data-mpm="status"][data-v="verified"]');
    await until(async () => /球友标的 Carlson/.test(await txt(p, '#page')));   // 等「已上线」列表读回：旧列表里也有这一行，晚回来的重画会清掉刚填的表单
    const erow = async nm => p.evaluate(nm => { const tr = [...document.querySelectorAll('[data-mpm="edit"]')].map(b => b.closest('tr')).find(tr => tr.innerText.includes(nm)); return tr ? +tr.querySelector('[data-mpm="edit"]').dataset.i : -1 }, nm);
    await until(async () => (await erow('要下线的球场')) >= 0); i = await erow('要下线的球场'); await p.click(`[data-mpm="edit"][data-i="${i}"]`);
    await p.fill(`[data-mpm-form="${i}"] [data-mpm-f="name"]`, 'Princes Park 球场'); await p.selectOption(`[data-mpm-form="${i}"] [data-mpm-f="fee"]`, 'free');
    await p.selectOption(`[data-mpm-form="${i}"] [data-mpm-f="light"]`, 'yes'); await p.fill(`[data-mpm-form="${i}"] [data-mpm-f="courts"]`, '4');
    await p.click(`[data-mpm="save"][data-i="${i}"]`);
    T('3b.8 改信息：名字、费用、灯光、片数存进库里，状态不变', await until(async () => { const r = await one(`select name, attrs, status from map_places where id=$1`, [H.id]); return r.name === 'Princes Park 球场' && r.attrs.fee === 'free' && r.attrs.light === 'yes' && r.attrs.courts === '4' && r.status === 'verified' })
      && await until(async () => /Princes Park 球场/.test(await txt(p, '#page')) && /免费/.test(await txt(p, '#page'))));
    await p.click('[data-mpm="status"][data-v="merged"]');
    T('3b.9 「已合并」里能看到合并过的点和合并到哪个点', await until(async () => { const t = await txt(p, '#page'); return /导入的 Carlson/.test(t) && /已合并到「球友标的 Carlson」/.test(t) && !!(await p.$('[data-mpm="unmerge"]')) }));
    await p.click('[data-mpm="unmerge"]');
    T('3b.10 撤销合并：库里回到已上线、不再指向目标，来源编号还挂在它身上', await until(async () => { const r = await one(`select status, merged_into from map_places where id=$1`, [D.id]); return r.status === 'verified' && r.merged_into === null })
      && (await one(`select place_id from map_place_sources where ref='osm:way/9'`)).place_id === D.id);
    T('3b.11 撤销后「已合并」里没有了', await until(async () => /这里还没有地点/.test(await txt(p, '#page'))));
    await reload(p); await goPage(p, 'review');
    T('3b.11a 整页刷新后：改过的名字、费用还在，撤销合并的点回到已上线', await until(async () => { const t = await txt(p, '#page'); return /Princes Park 球场/.test(t) && /免费/.test(t) && /导入的 Carlson/.test(t) }));
    { const o = await session('han@x.com'); await goPage(o.p, 'review');
      T('3b.11b 换一个管理员账号、换一个浏览器登录：看到的也是改过的信息和撤销后的点', await until(async () => { const t = await txt(o.p, '#page'); return /Princes Park 球场/.test(t) && /4 片/.test(t) && /导入的 Carlson/.test(t) }));
      T('3b.11c 换账号那边没有页面错误', !o.pe.length, o.pe); await o.ctx.close() }
    await p.click('[data-mpm="layer"][data-v="wall"]');
    T('3b.12 切到网球墙：重读、没有地点时说明', await until(async () => /这里还没有地点/.test(await txt(p, '#page'))));
    T('3b.13 没有页面错误', !pe.length, pe); await ctx.close();
  }
  // ================= 5. 城市 =================
  {
    await q(`insert into area_demand(kind, city, email) values ('city_waitlist','melb','w1@x.com')`);
    const { p, pe, ctx } = await session('han@x.com'); await goPage(p, 'cities');
    T('5.1 城市页：6 个城市卡片，墨尔本开放、带检查清单', await until(async () => { const t = await txt(p, '#page'); return /墨尔本/.test(t) && /珀斯/.test(t) && /开放/.test(t) && /区数据已导入/.test(t) }));
    await p.click('[data-rc2="st"][data-c="syd"][data-v="prep"]'); await p.fill('#admRin', '开始准备悉尼'); await p.click('[data-admrok]');
    T('5.2 悉尼改为准备中 → 库里是 prep', await until(async () => (await one(`select status from cities where key='syd'`)).status === 'prep'));
    await until(() => p.evaluate(() => !!document.querySelector('[data-rc2="edit"][data-c="syd"]')));
    await p.click('[data-rc2="edit"][data-c="syd"]'); await p.fill('#rcUrl', 'https://example.com/syd-group'); await p.fill('#rcWhy', '补社群链接'); await p.click('[data-rc2="save"][data-c="syd"]');
    T('5.3 改资料 → 库里是新链接', await until(async () => (await one(`select community_url from cities where key='syd'`)).community_url === 'https://example.com/syd-group'));
    const dl = p.waitForEvent('download', { timeout: 6000 }).catch(() => null);
    await until(() => p.evaluate(() => !!document.querySelector('[data-rc2="wl"][data-c="melb"]'))); await p.click('[data-rc2="wl"][data-c="melb"]'); await p.fill('#admRin', '墨尔本开放通知'); await p.click('[data-admrok]');
    const f = await dl; T('5.4 导出名单：下载 CSV，里面有邮箱', !!f && /w1@x\.com/.test(fs.readFileSync(await f.path(), 'utf8')));
    await reload(p); await goPage(p, 'cities');
    T('5.5 刷新后悉尼显示「准备中」', await until(() => p.evaluate(() => [...document.querySelectorAll('#page .card')].some(c => /悉尼/.test(c.innerText) && /准备中/.test(c.innerText)))));
    T('5.6 没有页面错误', !pe.length, pe); await ctx.close();
  }
  // ================= 6. 统计页（白名单接口 + 通用卡片） =================
  {
    await q(`insert into daily_metrics(day,metric,dims,value,additive) values (current_date - 1,'new_users','{}',4,true),(current_date - 2,'new_users','{}',5,true) on conflict do nothing`);
    const H = await user('统计发起人');
    await q(`insert into suburbs(name,postcode,centroid) values ('Brighton','3186','POINT(145 -37.9)') on conflict do nothing`).catch(() => { });
    const V = (await one(`insert into venues(name,short_name,suburb,postcode,location,surfaces,status,city) values ('E2E Court','E2E','Brighton','3186','POINT(145 -37.9)','{hard}','active','melb') returning id`)).id;
    await q(`insert into games(share_code,host_id,venue_id,starts_at,duration_min,game_type,capacity,utr_min,utr_max,status,visibility) values ('E2E01',$1,$2,now()-interval '1 day',90,'singles',2,3,6,'open','public')`, [H.id, V]);
    const { p, pe, ctx } = await session('ops@x.com'); await goPage(p, 'overview');
    // 12-30：每次打开默认「24 小时」（顶栏第一个、已选中，范围文案写近 24 小时）；下面的种子数据（前天 + 昨天）按 30 天核对
    T('6.0 打开后台默认「24 小时」', await until(async () => (await p.evaluate(() => { const b = document.querySelector('#rng button'); return !!b && b.dataset.rg === '0' && b.classList.contains('on') && /24 小时/.test(b.textContent) })) && /近 24 小时/.test(await txt(p, '#page'))));
    await p.click('#rng [data-rg="30"]');
    T('6.1 概览：真数据卡片（活跃、人齐、今天、每天、最活跃的球友），新注册合计 9', await until(async () => { const t = await txt(p, '#page'); return /活跃球友/.test(t) && /开打时人齐/.test(t) && /今天还没开打/.test(t) && /最活跃的球友/.test(t) && /新注册\s*9\b/.test(t) && !/还没接真数据/.test(t) }));
    T('6.2 概览里出现前面几节建的真球友（最活跃的球友表）或「还没有数据」，没有「读不出来」', !/暂时读不出来|读不出来/.test(await txt(p, '#page')));
    for (const k of ['cards', 'regions', 'traffic', 'growth', 'platform', 'env', 'life', 'after', 'grow', 'sb', 'map_wall', 'map_court']) {
      await p.evaluate(k => { S.page = k; render() }, k);
      const ok = await until(async () => { const t = await txt(p, '#page'); return !/读取中/.test(t) }); const t = await txt(p, '#page');
      T(`6.3 ${k}：读完、没有「暂时读不出来」的卡片`, ok && !/暂时读不出来/.test(t) && !/还没接真数据/.test(t), t.slice(0, 300));
    }
    await p.evaluate(() => { S.page = 'overview'; render() }); await p.click('#rng [data-rg="7"]');
    T('6.4 切到近 7 天：重新读', await until(async () => /新注册\s*9\b/.test(await txt(p, '#page'))));
    await until(() => p.evaluate(() => !!document.querySelector('[data-stx="export"][data-fn="venue_activity"]')));
    const dl = p.waitForEvent('download', { timeout: 6000 }).catch(() => null); await p.click('[data-stx="export"][data-fn="venue_activity"]'); const f = await dl;
    T('6.5a 导出：下载 CSV（中文表头），并记进操作日志', !!f && /球场/.test(fs.readFileSync(await f.path(), 'utf8')) && !!(await one(`select 1 from admin_audit_log where action='data.export' and target='venue_activity'`)));
    T('6.5b 运营没有「含编号昵称导出」', !(await p.evaluate(() => !!document.querySelector('[data-stx="exportids"]'))));
    await p.evaluate(() => { S.page = 'events'; render() });
    T('6.5c 数据口径页：事件定义（库里的）+ 每张卡片的口径', await until(async () => { const t = await txt(p, '#page'); return /事件定义/.test(t) && /每张卡片的口径/.test(t) && /app_open|page_view|signup/.test(t) }));
    T('6.5 没有页面错误', !pe.length, pe); await ctx.close();
    await q(`update admin_users set role='viewer', disabled=false where email='view@x.com'`);
    const v = await session('view@x.com'); await goPage(v.p, 'overview');
    T('6.6 只读：最活跃的球友那张卡说明看不到，其他照常', await until(async () => { const t = await txt(v.p, '#page'); return /你的角色看不到这一项/.test(t) && /新注册/.test(t) }));
    T('6.6b 只读的侧栏：只有能看的统计页（没有球友、管理员、待审核），也没有空的分组标题', await v.p.evaluate(() => { const ks = [...document.querySelectorAll('#nav [data-pg]')].map(b => b.dataset.pg), hs = [...document.querySelectorAll('#nav > *')]; return ks.includes('overview') && !ks.includes('users') && !ks.includes('admin') && !ks.includes('review') && hs.every((e, i) => !e.classList.contains('navh') || (hs[i + 1] && !hs[i + 1].classList.contains('navh'))) }));
    T('6.7 只读没有页面错误', !v.pe.length, v.pe); await v.ctx.close();
  }
  // ================= 7. 场边配置（草稿 → 发布 → 退回） =================
  {
    const { p, pe, ctx } = await session('ops@x.com'); await goPage(p, 'stopic');
    const v0 = (await one(`select max(version)::int v from sb_config_versions`)).v;
    T('7.1 话题页：版本号、话题表（上线开关）', await until(async () => { const t = await txt(p, '#page'); return new RegExp('场边配置 v' + v0).test(t) && /上线中/.test(t) && !/还没接真数据/.test(t) }));
    await p.click('[data-sc="toggle"][data-i="0"]');
    T('7.2 关掉第一个话题 → 草稿里「话题」已改，前台还没变（库里话题仍上线）', await until(async () => /草稿里改了：话题/.test(await txt(p, '#page'))) && (await one(`select count(*)::int n from sb_config_draft`)).n === 1);
    await reload(p); await p.evaluate(() => { S.page = 'stopic'; render() });
    T('7.3 刷新后草稿还在', await until(async () => /草稿里改了：话题/.test(await txt(p, '#page'))));
    await p.fill('#scNote', '先下线一个话题'); await p.click('[data-sc="publish"]');
    T('7.4 发布 → 新版本，草稿清空', await until(async () => (await one(`select max(version)::int v from sb_config_versions`)).v === v0 + 1 && /没有未发布的改动/.test(await txt(p, '#page'))));
    await p.evaluate(() => { S.page = 'sguide'; render() });
    await until(() => p.evaluate(() => !!document.querySelector('[data-sc="edit"][data-k="hints"]'))); await p.click('[data-sc="edit"][data-k="hints"]');
    T('7.5a 编辑默认是表单：引导提示一行一条（文字输入框、启用开关）', await until(() => p.evaluate(() => !!document.querySelector('[data-scf="0.text"]') && document.querySelector('[data-scf="0.active"]')?.type === 'checkbox')));
    await p.fill('[data-scf="0.text"]', '表单改的提示'); await p.click('[data-sc="rowadd"]');
    T('7.5b 加一行后，刚才输入的内容还在（改的是副本、不丢）', await p.evaluate(() => document.querySelector('[data-scf="0.text"]').value === '表单改的提示'));
    await p.click('[data-sc="rowdel"]:last-of-type >> nth=-1'); await p.click('[data-sc="savef"][data-k="hints"]');
    T('7.5c 表单保存 → 草稿里提示第一条是新文字', await until(async () => (await one(`select config->'hints'->0->>'text' t from sb_config_draft`))?.t === '表单改的提示'));
    await until(() => p.evaluate(() => !!document.querySelector('[data-sc="edit"][data-k="starters"]'))); await p.click('[data-sc="edit"][data-k="starters"]');
    T('7.5d 开头句（对象里是列表）：每个键一个多行框', await until(() => p.evaluate(() => !!document.querySelector('[data-scf="court"][data-sclines]'))));
    await p.click('[data-sc="json"]'); await p.fill('#scJson', '{坏的'); await p.click('[data-sc="save"]'); T('7.5 高级 JSON 写坏：页面先拦下', /不是合法的 JSON/.test(await txt(p, '#scErr')));
    await p.click('[data-sc="unedit"]'); await p.evaluate(() => { document.querySelector('[data-sc="discard"]') && (window.confirm = () => true) }); await p.click('[data-sc="discard"]');
    T('7.5e 丢弃草稿 → 草稿表空', await until(async () => (await one(`select count(*)::int n from sb_config_draft`)).n === 0));
    // 丢弃后页面会重读配置（按钮先变成禁用、折叠区重画收起）：等它读完、按钮可用了再展开去点——只等数据库会抢跑（11-13 高负载下 7.6 超时）
    T('7.5f 丢弃后页面读完：「没有未发布的改动」、退回按钮可用', await until(() => p.evaluate(v => /没有未发布的改动/.test(document.getElementById('page').innerText) && !!document.querySelector(`[data-sc="rollback"][data-v="${v}"]:not([disabled])`), v0), 15000));
    await p.evaluate(() => { document.querySelector('[data-sc="rollback"]')?.closest('details')?.setAttribute('open', '') });
    await p.click(`[data-sc="rollback"][data-v="${v0}"]`); await p.fill('#admRin', '撤回下线'); await p.click('[data-admrok]');
    T('7.6 退回旧版 → 又一个新版本，记着从哪版退回', await until(async () => (await one(`select from_version from sb_config_versions order by version desc limit 1`)).from_version === v0));
    T('7.7 没有页面错误', !pe.length, pe); await ctx.close();
  }
  // ================= 8. 爽约申诉（风险用户页） =================
  {
    const Hh = await user('申诉局发起人'), Aa = await user('申诉人丙');
    await q(`insert into suburbs(name,postcode,centroid) values ('Brighton','3186','POINT(145 -37.9)') on conflict do nothing`).catch(() => { });
    const Vv = (await one(`insert into venues(name,short_name,suburb,postcode,location,surfaces,status,city) values ('Appeal E2E','AE','Brighton','3186','POINT(145 -37.9)','{hard}','active','melb') returning id`)).id;
    const Gg = (await one(`insert into games(share_code,host_id,venue_id,starts_at,duration_min,game_type,capacity,utr_min,utr_max,status,visibility) values ('AE001',$1,$2,now()-interval '2 days',90,'doubles',4,3,6,'open','public') returning id`, [Hh.id, Vv])).id;
    await q(`insert into game_participants(game_id,user_id,role,status,decided_at) values ($1,$2,'player','approved',now()-interval '3 days')`, [Gg, Aa.id]);
    await q(`insert into noshow_reports(game_id,target_id,reporter_id) values ($1,$2,$3)`, [Gg, Aa.id, Hh.id]);
    await q(`insert into noshow_appeals(game_id,user_id,reason) values ($1,$2,'came')`, [Gg, Aa.id]);
    const { p, pe, ctx } = await session('ops@x.com'); await goPage(p, 'safety');
    T('8.1 风险用户页最上面是爽约申诉：申诉人、理由、反馈人（发起人）', await until(async () => { const t = await txt(p, '#page'); return /爽约申诉/.test(t) && /申诉人丙/.test(t) && /我到场了/.test(t) && /申诉局发起人（发起人）/.test(t) }));
    p.once('dialog', d => d.accept('聊天记录显示到了'));
    await p.click('[data-ap="up"][data-i="0"]');
    T('8.2 判申诉成立 → 库里 upheld、带备注', await until(async () => (await one(`select status, admin_note from noshow_appeals where game_id=$1`, [Gg]))?.admin_note === '聊天记录显示到了'));
    await reload(p); await goPage(p, 'safety'); await until(() => p.evaluate(() => !!document.querySelector('[data-ap="view"][data-v="done"]'))); await p.click('[data-ap="view"][data-v="done"]');
    T('8.3 刷新后在「最近处理」：成立、处理人、备注', await until(async () => { const t = await txt(p, '#page'); return /申诉人丙/.test(t) && /成立/.test(t) && /Amy/.test(t) && /聊天记录显示到了/.test(t) }));
    T('8.4 没有页面错误', !pe.length, pe); await ctx.close();
  }
  // ================= 8b. 手机宽度（390）：有导航入口、审核表格变卡片、按钮不出屏（后台诊断 A3） =================
  {
    const U = await user('手机举报人'), V = await user('名字比较长的被举报球友'), long = '这个人在群聊里反复发广告链接https://example.com/' + 'a'.repeat(50);
    await q(`insert into reports(reporter_id,target_type,target_id,reason,note,source,via) values ($1,'user',$2,'harass',$3,'in_app','chat')`, [U.id, V.id, long]);
    const P = (await one(`insert into sb_posts(user_id,city,body) values ($1,'melb','手机审核的照片') returning id`, [V.id])).id;
    await q(`insert into sb_photos(post_id,idx,storage_key,review,flagged_by) values ($1,0,$2,'blurred','report')`, [P, `sb/${V.id}/${'0'.repeat(20)}.jpg`]);
    await q(`insert into reports(reporter_id,target_type,target_id,reason,source,via) values ($1,'sb_post',$2,'photo','in_app','sideline')`, [U.id, P]);
    await q(`insert into map_places(layer,kind,name,location,city,status) values ('wall','wall','手机待审的墙',st_setsrid(st_makepoint(145.1,-37.8),4326)::geography,'melb','pending')`);
    await q(`update noshow_appeals set status='pending', decided_at=null, decided_by=null`);
    const { p, pe, ctx } = await session('ops@x.com'); await p.setViewportSize({ width: 390, height: 844 });
    const open = () => p.evaluate(() => { const r = document.getElementById('nav').getBoundingClientRect(); return r.width > 0 && r.left >= 0 && r.right <= innerWidth });
    T('8b.1 390 宽：侧栏收起，顶栏有「打开菜单」按钮（至少 40×40）', !(await open()) && await p.evaluate(() => { const r = document.getElementById('navBtn')?.getBoundingClientRect(); return !!r && r.width >= 40 && r.height >= 40 && r.left >= 0 && r.right <= innerWidth }));
    await p.click('#navBtn', { timeout: 3000 });
    T('8b.2 点按钮：菜单打开，焦点在菜单里，读屏状态是已展开', await open() && await p.evaluate(() => document.getElementById('nav').contains(document.activeElement) && document.getElementById('navBtn').getAttribute('aria-expanded') === 'true'));
    await p.keyboard.press('Escape');
    T('8b.3 Esc 关闭，焦点回到按钮', !(await open()) && await p.evaluate(() => document.activeElement.id === 'navBtn' && document.activeElement.getAttribute('aria-expanded') === 'false'));
    await p.click('#navBtn'); await p.mouse.click(370, 500); T('8b.4 点菜单外面关闭', !(await open()));
    const go = async k => { await p.click('#navBtn'); await p.click(`#nav [data-pg="${k}"]`) };
    // 出屏的可操作元素（含页面整体横向溢出）；空 = 合格
    const out = () => p.evaluate(() => [...(document.documentElement.scrollWidth > innerWidth ? ['页面宽 ' + document.documentElement.scrollWidth] : []), ...[...document.querySelectorAll('#page button,#page select,#page input,#page a,.top button')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth || r.left < 0) }).map(e => e.innerText.slice(0, 20) + ' ' + Math.round(e.getBoundingClientRect().right))]);
    for (const [k, sels] of [['review', ['[data-rp="ok"]', `[data-sq="hide"][data-id="${P}"]`, '[data-sph="keep"]', '[data-mpr="verify"]', '[data-mpm="hide"]']], ['safety', ['[data-ap="up"]']], ['venues', []], ['watchposts', []]]) {
      await go(k); const ok = await until(() => p.evaluate(s => !/读取中/.test(document.getElementById('page').innerText) && s.every(x => document.querySelector(x)), sels)), o = await out();
      T(`8b.5 ${k}：点菜单能到、菜单自动收起、按钮都在屏内`, ok && !(await open()) && !o.length, { ok, o });
      if (process.env.NBQ_SHOT) await p.screenshot({ path: `${process.env.NBQ_SHOT}/${k}.png`, fullPage: true });
      if (k === 'review') T('8b.6 举报变成卡片：不显示表头，每格带列名', await p.evaluate(() => { const tr = document.querySelector('[data-rp="ok"]').closest('tr'), td = tr.children[4]; return getComputedStyle(tr).display === 'block' && tr.closest('table').tHead.offsetHeight === 0 && getComputedStyle(td, '::before').content.includes('原因') }));
    }
    await go('review'); await until(() => vis(p, '[data-rp="ok"]')); await p.click('[data-rp="ok"]');
    T('8b.7 手机上点「处理」：库里这条举报已处理', await until(async () => (await one(`select status from reports where target_id=$1`, [V.id])).status === 'actioned'));
    await p.setViewportSize({ width: 1360, height: 900 });
    T('8b.8 电脑宽度不变：侧栏常驻、没有菜单按钮、表格还是表格', await open() && !(await vis(p, '#navBtn')) && await p.evaluate(() => getComputedStyle(document.querySelector('#page tbody tr')).display === 'table-row'));
    T('8b.9 没有页面错误', !pe.length, pe); await ctx.close();
  }
  // ================= 9. 球场别名（球场页的别名卡片：搜 → 加 → 刷新还在 → 删） =================
  {
    await q(`insert into suburbs(name,postcode,centroid) values ('Brighton','3186','POINT(145 -37.9)') on conflict do nothing`).catch(() => { });
    const Va = (await one(`insert into venues(name,short_name,suburb,postcode,location,surfaces,status,city) values ('Alias E2E Court','AEC','Brighton','3186','POINT(145 -37.9)','{hard}','active','melb') returning id`)).id;
    const { p, pe, ctx } = await session('ops@x.com'); await goPage(p, 'venues');
    T('9.1 球场页有「球场别名」卡片和搜索框', await until(() => p.evaluate(() => !!document.querySelector('[data-alq]') && /球场别名/.test(document.getElementById('page').innerText))));
    await p.fill('[data-alq]', 'alias e2e');
    T('9.2 搜球场名 → 出现这个球场，旁边有「加一个叫法」', await until(() => p.evaluate(id => !!document.querySelector(`[data-alin="${id}"]`), Va)));
    await p.fill(`[data-alin="${Va}"]`, '别名测试场'); await p.selectOption(`[data-alk="${Va}"]`, 'zh'); await p.click(`[data-al="add"][data-id="${Va}"]`);
    T('9.3 加别名 → 库里有一条（中文名、approved、admin），页面上出现它', await until(async () => { const r = await one(`select alias, kind, status, source from venue_aliases where venue_id=$1`, [Va]); return r && r.alias === '别名测试场' && r.kind === 'zh' && r.status === 'approved' && r.source === 'admin' && /别名测试场/.test(await txt(p, '#page')) }));
    await reload(p); await goPage(p, 'venues'); await p.fill('[data-alq]', 'alias e2e');
    T('9.4 刷新后重新搜：别名还在', await until(async () => /别名测试场/.test(await txt(p, '#page'))));
    await p.click(`[data-al="rm"]`);
    T('9.5 点 × 删除 → 库里没了，页面上也没了', await until(async () => !(await one(`select 1 from venue_aliases where venue_id=$1`, [Va])) && !/别名测试场/.test(await txt(p, '#page'))));
    T('9.6 没有页面错误', !pe.length, pe); await ctx.close();
  }
  // ================= 10. 看球内容（赛程与球员表单：改 → 存草稿 → 发布 → 退回） =================
  {
    const { p, pe, ctx } = await session('ops@x.com'); await goPage(p, 'watch');
    T('10.1 还没发布过：给空表单', await until(async () => /还没发布过/.test(await txt(p, '#page')) && await vis(p, '[data-wtc="add"][data-s="players"]')));
    for (const [f, v] of [['start', '2027-01-11'], ['mainStart', '2027-01-17'], ['end', '2027-01-31']]) await p.fill(`[data-wtcf="event.0.${f}.date"]`, v);
    await p.click('[data-wtc="add"][data-s="players"]'); await p.fill('[data-wtcf="players.0.key."]', '郑'); await p.fill('[data-wtcf="players.0.name."]', '郑钦文');
    await p.click('[data-wtc="save"]');
    T('10.2 有错也能存草稿，页面说哪里不对', await until(async () => /players\[0\]\.key/.test(await txt(p, '#page'))));
    await p.fill('#wtcNote', '首版'); await p.click('[data-wtc="publish"]');
    T('10.3 有错发布不了', await until(async () => /还有错/.test(await p.evaluate(() => document.body.innerText))) && !(await one('select 1 from watch_content')));
    await p.fill('[data-wtcf="players.0.key."]', 'zheng');
    await p.click('[data-wtc="add"][data-s="sessions"]'); await p.fill('[data-wtcf="sessions.0.key."]', '2027-01-18:d');
    await p.click('[data-wtc="add"][data-s="matches"]'); await p.fill('[data-wtcf="matches.0.id."]', 'm1'); await p.selectOption('[data-wtcf="matches.0.session.session"]', '2027-01-18:d');
    await p.fill('[data-wtcf="matches.0.source."]', 'https://ausopen.com/schedule');
    await p.click('[data-wtc="save"]'); await until(async () => !/处要改/.test(await txt(p, '#page')) && await vis(p, '#wtcNote'));
    await reload(p); await goPage(p, 'watch');
    T('10.4 刷新后草稿还在', await until(async () => await p.inputValue('[data-wtcf="players.0.key."]') === 'zheng'));
    await p.fill('#wtcNote', '首版'); await p.click('[data-wtc="publish"]');
    T('10.5 发布 → 版本 1', await until(async () => /看球内容 v1/.test(await txt(p, '#page'))));
    await p.fill('[data-wtcf="players.0.name."]', '改过的名字'); await p.click('[data-wtc="save"]'); await until(() => vis(p, '#wtcNote'));
    await p.fill('#wtcNote', '二版'); await p.click('[data-wtc="publish"]'); await until(async () => /看球内容 v2/.test(await txt(p, '#page')));
    await p.click('#page details summary'); await p.click('[data-wtc="rollback"][data-v="1"]'); await p.fill('#admRin', '名字改错了'); await p.click('[data-admrok]');
    T('10.6 退回 v1 → 版本 3，名字回来了', await until(async () => /看球内容 v3/.test(await txt(p, '#page')) && await p.inputValue('[data-wtcf="players.0.name."]') === '郑钦文'));
    await p.click('[data-wtck="add"]'); await p.fill('[data-wtcf="cards.0.title."]', '正赛开打');
    T('10.7 加一张大卡：边打字边出现在预览里', await until(async () => /正赛开打/.test(await txt(p, '[data-wtcpv="0"]'))));
    await p.selectOption('[data-wtcf="cards.0.big/kind.big"]', 'countdown'); await p.fill('[data-wtcf="cards.0.big/value.date"]', '2027-01-17');
    await p.fill('[data-wtcf="cards.0.body/text."]', '墨尔本公园'); await p.click('[data-wtck="addbtn"]'); await p.fill('[data-wtcf="cards.0.buttons/0/label."]', '看赛程');
    await p.fill('[data-wtcf="cards.0.buttons/0/to/value.date"]', '2027-01-18'); await p.click('[data-wtc="save"]'); await until(() => vis(p, '#wtcNote'));
    await p.fill('#wtcNote', '加大卡'); await p.click('[data-wtc="publish"]'); await until(async () => /看球内容 v4/.test(await txt(p, '#page')));
    const card = (await one('select doc from watch_content order by version desc limit 1'))?.doc?.cards?.[0];
    T('10.8 发布后库里的大卡字段齐全', card?.tone === 1 && card.order === 1 && card.big.value === '2027-01-17' && card.body.text === '墨尔本公园' && card.buttons[0].to.kind === 'day' && card.buttons[0].to.value === '2027-01-18', card);
    T('10.9 没有页面错误', !pe.length, pe); await ctx.close();
  }

  // ================= 14. 切走再回来不清空正在写的内容（后台诊断 A1） =================
  {
    const H = await user('切走发起人');
    await q(`insert into games(share_code,host_id,venue_id,starts_at,duration_min,game_type,capacity,utr_min,utr_max,status,visibility) values ('KEEP1',$1,(select id from venues where status='active' limit 1),now()+interval '2 days',90,'singles',2,3,6,'open','public')`, [H.id]);
    const { p, pe, ctx } = await session('han@x.com');
    // 模拟离开超过 20 秒再切回来：等 /me 回来、并给重画留出时间
    const back = async () => { const me = p.waitForResponse(r => r.url().endsWith('/admin/api/me')); await p.evaluate(() => { RL.touchAt = 0; document.dispatchEvent(new Event('visibilitychange')) }); await me; await sleep(300) };
    const val = s => p.evaluate(s => document.querySelector(s)?.value, s);
    await goPage(p, 'games'); await until(() => p.evaluate(() => !!document.querySelector('[data-gpa="cancel"][data-code="KEEP1"]')));
    await p.click('[data-gpa="cancel"][data-code="KEEP1"]'); await sleep(50); await p.fill('#gpWhy', '发起人受伤要求取消'); await back();
    T('14.1 球局取消理由写到一半，切走再回来还在，光标也还在', await val('#gpWhy') === '发起人受伤要求取消' && await p.evaluate(() => document.activeElement?.id === 'gpWhy'), await val('#gpWhy'));
    await goPage(p, 'cities'); await until(() => p.evaluate(() => !!document.querySelector('[data-rc2="edit"][data-c="syd"]')));
    await p.click('[data-rc2="edit"][data-c="syd"]'); await p.fill('#rcTag', '#悉尼网球'); await p.fill('#rcWhy', '改话题'); await back();
    T('14.2 城市编辑表单写到一半，切走再回来还在', await val('#rcTag') === '#悉尼网球' && await val('#rcWhy') === '改话题', [await val('#rcTag'), await val('#rcWhy')]);
    await goPage(p, 'review'); await until(() => p.evaluate(() => RP.list !== null && !RP.loading));
    const again = async () => { let n = 0; const f = r => { if (r.url().endsWith('/admin/api/reports')) n++ }; p.on('request', f); await p.evaluate(() => { RP.loadedAt = 0 }); await back(); p.off('request', f); return n };
    T('14.3 待审核队列过期了，切回来照样自动重读', await again() === 1);
    await until(() => p.evaluate(() => !RP.loading)); await p.evaluate(() => { document.getElementById('page').insertAdjacentHTML('beforeend', '<textarea id="tKeep"></textarea>') }); await p.fill('#tKeep', '写到一半');
    T('14.4 待审核页有没提交的输入时不重画', await again() === 0 && await val('#tKeep') === '写到一半');
    await goPage(p, 'games'); await q(`update admin_users set role='viewer' where email='han@x.com'`); await back();
    T('14.5 权限变了照旧重画（侧栏只剩只读能看的）', await p.evaluate(() => S.role === 'viewer' && !document.querySelector('#nav [data-pg="review"]')));
    await q(`update admin_users set role='owner' where email='han@x.com'`);
    T('14.6 没有页面错误', !pe.length, pe); await ctx.close();
  }

  // ================= 4. 管理员与操作日志（放最后：会改管理员角色） =================
  {
    const op = await session('ops@x.com'); await goPage(op.p, 'admin');
    T('4.1 运营：看得到操作日志（前面几节的处理都在），看不到管理员名单', await until(async () => { const t = await txt(op.p, '#page'); return /操作日志/.test(t) && /只有超级管理员能看/.test(t) && /Amy/.test(t) && /user\.status/.test(t) }));
    T('4.1b 系统状态读的是真数据：列出检查项和阈值', await until(async () => { const t = await txt(op.p, '#page .rmon'); return /定时任务没在跑/.test(t) && !/演示数据/.test(t) }));
    await op.p.click('[data-ra="cat"][data-v="risk"]');
    T('4.2 日志按类别筛：只剩风险类', await until(() => op.p.evaluate(() => { const rows = [...document.querySelectorAll('#page .card:not(.rmon) table tbody tr')]; return rows.length > 0 && rows.every(r => /risk\./.test(r.innerText)) })));
    T('4.3 运营没有页面错误', !op.pe.length, op.pe); await op.ctx.close();

    const { p, pe, ctx } = await session('han@x.com'); await goPage(p, 'admin');
    T('4.4 owner：管理员名单 3 位，提示超级管理员少于 2 位', await until(async () => { const t = await txt(p, '#page'); return /Leo/.test(t) && /Amy/.test(t) && /超级管理员只有 1 位/.test(t) }));
    const leo = (await one(`select id from admin_users where email='view@x.com'`)).id;
    await p.selectOption(`[data-rarole="${leo}"]`, 'operator'); await p.fill('#admRin', '升为运营'); await p.click('[data-admrok]');
    T('4.5 改角色：选「运营」+ 填理由 → 库里是运营', await until(async () => (await one(`select role from admin_users where id=$1`, [leo])).role === 'operator'));
    await p.click(`[data-ra="city"][data-id="${leo}"]`); await p.check('[data-racity="melb"]'); await p.fill('#raWhy', '只负责墨尔本'); await p.click(`[data-ra="savecity"][data-id="${leo}"]`);
    T('4.6 改负责城市 → 库里是 melb', await until(async () => JSON.stringify((await one(`select cities from admin_users where id=$1`, [leo])).cities) === '["melb"]'));
    await p.click(`[data-ra="disable"][data-id="${leo}"]`); await p.fill('#admRin', '测试停用'); await p.click('[data-admrok]');
    T('4.7 停用 → 库里已停用', await until(async () => (await one(`select disabled from admin_users where id=$1`, [leo])).disabled));
    await reload(p); await goPage(p, 'admin');
    T('4.8 刷新后：Leo 显示已停用和理由、负责城市是墨尔本；日志里有这三次操作', await until(async () => { const t = await txt(p, '#page'); return /已停用：测试停用/.test(t) && /墨尔本/.test(t) && (t.match(/admin\.manage/g) || []).length >= 3 }));
    T('4.9 owner 没有页面错误', !pe.length, pe); await ctx.close();
  }
} catch (e) { fail++; console.log('FAIL 异常 ' + (e.stack || e).toString().slice(0, 800)) }
finally { try { await br?.close() } catch (_) { } try { srv?.close() } catch (_) { } try { await su?.end() } catch (_) { } c.stop() }
console.log(`admin_ops: ${pass} 通过, ${fail} 失败`); process.exit(fail ? 1 : 0);
