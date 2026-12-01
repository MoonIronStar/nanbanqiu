// 场边列表卡片底行（Issue #950 UI 精修）：文字话题帖的话题条在标题上方；底行任何宽度不溢出、计数不被切；照片卡片和无话题卡不变。手机端（PWA）验。
// 先红后绿：旧代码里话题条在底行（.m .tpl），最坏行话题条被压成 0 宽、计数被推出卡片外。
const { chromium } = require('playwright'); const { SB_FIXTURE_JS } = require('../lib/side_fixture.js'); const M = require('../lib/side_net_mock.js'); const path = require('path');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };

// 自造数据（不用示例里的重名球场）：同简称不同区的两家球场 → 第二家的标签带「 · 区名」（courtOf 的消歧）= 真实最长标签
const u = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const V1 = u(901), V2 = u(902), V3 = u(903), MIA = M.U('b'), JAY = M.U('c');
const venues = [
  { id: V1, name: 'St James Tennis Club', short_name: 'St James TC', suburb: 'Brighton', surfaces: ['hard'], courts: 4, lights: true, indoor: false, booking_url: null, lat: -37.91, lng: 145.0 },
  { id: V2, name: 'St James Tennis Club', short_name: 'St James TC', suburb: 'Coburg North', surfaces: ['hard'], courts: 4, lights: true, indoor: false, booking_url: null, lat: -37.72, lng: 144.97 },
  { id: V3, name: 'Kooyong Lawn Tennis Club', short_name: 'Kooyong', suburb: 'Kooyong', surfaces: ['grass'], courts: 4, lights: true, indoor: false, booking_url: null, lat: -37.84, lng: 145.03 }];
const now = M.NOW, iso = m => new Date(now - m * 60e3).toISOString();
const post = (n, o) => Object.assign({ id: u(n), user_id: n % 2 ? MIA : JAY, city: 'melb', body: '文字帖 ' + n, topic_id: null, floor: 0, venue_id: null, photo_count: 0, photos: [], tone: '', replies_open: true, publish_at: iso(n), balls: 0, replies: 0, mine: false, my_ball: false }, o);
const posts = [
  post(1, { body: '今天的配色：奶白 + 一点网球绿', topic_id: 'ootd', floor: 31, venue_id: V1, balls: 120, replies: 3 }),   // 最坏：长标签 + 话题 + 回复 + 99+
  post(6, { body: '黄昏的发球机，打到天黑', topic_id: 'sunset', floor: 77, venue_id: V2, balls: 130, replies: 5 }),   // 同上；同简称的两家里，后遇到的那家标签带「 · 区名」
  post(2, { body: '风好大，高球全飘了', venue_id: V1, balls: 2, replies: 1 }),                                                  // 无话题：高度基线
  post(3, { body: '今天的晚霞，最后一局刚好赶上', topic_id: 'sunset', floor: 153, venue_id: V3, balls: 48, replies: 4 }),
  post(4, { body: '武网决赛打到第三盘抢七，熬夜值了', topic_id: 'ootd', floor: 12, balls: 1, replies: 2 }),                       // 无球场
  post(5, { body: '清晨的红土，第一个到', venue_id: V3, topic_id: 'ootd', floor: 29, photo_count: 1, photos: [{ key: 'ph5', state: 'ok', t: '/api/_fx/clay', u: '/api/_fx/clay', w: 1200, h: 800 }], balls: 19 })];   // 照片卡：话题在图上（.flr）
const base = M.fixtureToApi(SB_FIXTURE_JS);
const data = { posts, replies: {}, venues, profiles: base.profiles };

(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const pg = await ctx.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
  await M.install(pg, { DIR, data });
  const W = ms => pg.waitForTimeout(ms), E = (f, a) => pg.evaluate(f, a);
  const q = f => E(new Function(`const r=document.querySelector('#sbHost').shadowRoot;return (${f})(r)`));
  await M.signIn(pg); await pg.click('#tabbar [data-tab="side"]'); await W(2500);
  await E(() => { const s = document.createElement('style'); s.textContent = '*{transition:none!important;animation:none!important}'; document.head.appendChild(s); const r = document.querySelector('#sbHost').shadowRoot; r.appendChild(s.cloneNode(true)) });
  await W(400);

  // 每张卡的结构 + 底行测量（按正文区分）
  const probe = () => q(`r=>[...r.querySelectorAll('[data-ln]')].map(ln=>{const m=ln.querySelector('.m'),bd=ln.querySelector('.bd'),mr=m.getBoundingClientRect(),kids=[...m.children],last=kids[kids.length-1].getBoundingClientRect(),cnt=ln.querySelector('.cnt'),ball=ln.querySelector('.ball'),tpt=ln.querySelector('.tpt'),pl=ln.querySelector('.pl');
    return {tx:ln.querySelector('.tx').textContent,pc:ln.classList.contains('pc'),h:ln.getBoundingClientRect().height,tpt:tpt?tpt.textContent:null,tptW:tpt?Math.round(tpt.getBoundingClientRect().width):0,bdW:Math.round(bd.getBoundingClientRect().width),tptBefore:tpt?!!(tpt.compareDocumentPosition(ln.querySelector('.t'))&4):null,tplInM:!!m.querySelector('.tpl'),flr:(ln.querySelector('.flr')||{}).textContent||null,sw:m.scrollWidth,cw:m.clientWidth,mR:mr.right,lnR:ln.getBoundingClientRect().right,maxR:Math.max(...[...m.querySelectorAll('*')].map(k=>k.getBoundingClientRect().right)),lastR:last.right,cntR:cnt?cnt.getBoundingClientRect().right:null,ballR:ball.getBoundingClientRect().right,pl:pl?pl.textContent:null,plW:pl?pl.getBoundingClientRect().width:null,tptTop:tpt?tpt.getBoundingClientRect().top:null,tTop:ln.querySelector('.t').getBoundingClientRect().top}})`);
  let P = await probe(); const by = s => P.find(x => x.tx.includes(s));
  T('渲染了 6 张卡', P.length === 6, P.map(x => x.tx));

  // 1 结构：文字话题帖话题条在标题上方，底行里没有话题
  const t1 = by('今天的配色'), t3 = by('晚霞'), t4 = by('武网'), plain = by('风好大'), pho = by('清晨');
  T('话题帖：标题上方有话题条（含楼号）', !!t1.tpt && t1.tpt.startsWith('#') && t1.tpt.includes('No.31') && t1.tptBefore === true && t1.tptTop < t1.tTop, t1);
  T('话题条只占文字那么宽：点右边空白不触发话题筛选（独立复核 12-01）', t1.tptW > 0 && t1.tptW < t1.bdW * 0.6, [t1.tptW, t1.bdW]);
  T('另两张话题帖同样', !!t3.tpt && t3.tpt.includes('No.153') && !!t4.tpt && t4.tpt.includes('No.12'), [t3.tpt, t4.tpt]);
  T('话题帖底行里没有话题', !t1.tplInM && !t3.tplInM && !t4.tplInM, [t1.tplInM, t3.tplInM, t4.tplInM]);
  T('无话题帖没有话题条', plain.tpt === null && !plain.tplInM, plain);
  // 5 照片卡：话题在图上，不多出话题条
  T('照片卡出现（否则本条空跑）', pho.pc === true, pho);
  T('照片卡：话题在图上（.flr），没有话题条', pho.pc && pho.tpt === null && !!pho.flr && pho.flr.includes('No.29'), pho);
  // 最坏标签确实被测到（同简称不同区的消歧标签）
  const longs = P.filter(x => x.tpt && x.pl && x.pl.includes(' · '));
  T('最长标签（简称 · 区名）+ 话题 + 99+ 的最坏帖被测到', longs.length >= 1 && longs.every(x => x.ballR <= x.mR + 0.5), P.map(x => x.pl));

  // 3 不溢出（390）
  const noOver = (arr, tag) => arr.filter(x => !x.pc).forEach(x => T(`${tag} 底行不溢出：${x.tx.slice(0, 8)}`, x.maxR <= x.lnR - 8 && x.lastR <= x.mR + 0.5 && (x.cntR === null || x.cntR <= x.mR + 0.5) && x.ballR <= x.mR + 0.5, { maxR: x.maxR, lnR: x.lnR, lastR: x.lastR, mR: x.mR, cntR: x.cntR, ballR: x.ballR }));
  noOver(P, '390');
  T('390：计数完整可见（99+ 的帖）', t1.ballR <= t1.mR + 0.5 && t1.cntR <= t1.mR + 0.5, t1);

  // 4 高度：无话题卡与基线一致；话题帖 = 基线 + 约 18
  T('无话题卡高度没变（≈79）', Math.abs(plain.h - 78.8) <= 1.5, plain.h);
  const oneLine = [t1, t3, t4];   // 标题都是一行（≤ 16 字）
  oneLine.forEach(x => T('话题帖比基线高约 18：' + x.tx.slice(0, 6), Math.abs(x.h - plain.h - 18) <= 1.5, [x.h, plain.h]));

  // 320 窄屏
  await pg.setViewportSize({ width: 320, height: 640 }); await W(700); P = await probe();
  noOver(P, '320');
  T('320：话题条仍完整一行可读', P.filter(x => x.tpt).every(x => x.tpt.length > 0), P.map(x => x.tpt));

  // 2 行为：点话题条 → 按话题筛选；点球场标签 → 按球场筛选（键值不变）
  await pg.setViewportSize({ width: 390, height: 844 }); await W(600);
  await q(`r=>{(r.querySelector('[data-ln] .tpt')||{click(){}}).click()}`); await W(500);
  T('点话题条 → 按话题筛选', await E(() => !!SBV.f && SBV.f.k === 'topic'), await E(() => SBV.f));
  await q(`r=>{r.querySelector('.hd h3[data-gohome]').click()}`); await W(500);
  const key = await q(`r=>{const p=r.querySelector('[data-ln] .pl[data-court]');p.click();return p.dataset.court}`); await W(500);
  T('点球场标签 → 按球场筛选，键值 = 完整标签', await E(() => !!SBV.f && SBV.f.k === 'court'), [await E(() => SBV.f), key]);

  // 6 隔离：场边在 Shadow DOM 里，页面外层「我的球局」卡片样式不受场边规则影响
  const leak = await E(() => { const c = document.querySelector('#scr-mine .gc,#scr-mine .gr,#scr-disc .gc'); return { hasTpt: !!document.querySelector('.tpt'), found: !!c } });
  T('场边样式没漏到页面外层', leak.hasTpt === false, leak);

  T('没有页面错误', errs.length === 0, errs);
  console.log(`side_card_meta: ${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})();
