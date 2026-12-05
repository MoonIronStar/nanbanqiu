// Issue #963：真实球场简称与内置演示球场表 COURTS 同名（Kooyong、NTC）时，标签不能变成「Kooyong · Kooyong」。
// 先红后绿：旧 courtOf 把无 vid 的内置演示项当成「别的球场」去消歧。
// 同时守住：两家真实球场同简称仍要消歧（后遇到的那家带「 · 区名」），键值 = 标签。
const { chromium } = require('playwright'); const { SB_FIXTURE_JS } = require('../lib/side_fixture.js'); const M = require('../lib/side_net_mock.js'); const path = require('path');
const DIR = process.env.NBQ_DIR || path.join(__dirname, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 500) : '')) };
const u = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const VK = u(911), VN = u(912), VS1 = u(913), VS2 = u(914), MIA = M.U('b'), JAY = M.U('c');
const mk = (id, name, short_name, suburb, lat, lng) => ({ id, name, short_name, suburb, surfaces: ['hard'], courts: 4, lights: true, indoor: false, booking_url: null, lat, lng });
const venues = [
  mk(VK, 'Kooyong Lawn Tennis Club', 'Kooyong', 'Kooyong', -37.84, 145.03),          // 简称 = COURTS 内置键，区名也相同
  mk(VN, 'National Tennis Centre (Tennis World)', 'NTC', 'Melbourne CBD', -37.82, 144.98),   // 简称 = 内置键，区名不同
  mk(VS1, 'St James Tennis Club', 'St James TC', 'Brighton', -37.91, 145.0),
  mk(VS2, 'St James Tennis Club', 'St James TC', 'Coburg North', -37.72, 144.97)];
const now = M.NOW, iso = m => new Date(now - m * 60e3).toISOString();
const post = (n, o) => Object.assign({ id: u(n), user_id: n % 2 ? MIA : JAY, city: 'melb', body: '文字帖 ' + n, topic_id: null, floor: 0, venue_id: null, photo_count: 0, photos: [], tone: '', replies: 0, balls: 0, created_at: iso(5 + n) }, o);
const posts = [post(1, { body: '草地今天很干', venue_id: VK }), post(2, { body: '室内场有空位', venue_id: VN }), post(3, { body: '同名第一家', venue_id: VS1 }), post(4, { body: '同名第二家', venue_id: VS2 })];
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
  const L = await q(`r=>[...r.querySelectorAll('[data-ln]')].map(ln=>{const p=ln.querySelector('.pl[data-court]');return {tx:ln.querySelector('.tx').textContent,pl:p?p.textContent:null,key:p?p.dataset.court:null}})`);
  const by = s => L.find(x => x.tx.includes(s)) || {};
  T('渲染了 4 张卡', L.length === 4, L);
  T('Kooyong 简称撞内置演示球场：标签就是「Kooyong」，不是「Kooyong · Kooyong」', by('草地').key === 'Kooyong' && !/·/.test(by('草地').pl || ''), by('草地'));
  T('NTC 简称撞内置演示球场：键是「NTC」，不带区名', by('室内场').key === 'NTC', by('室内场'));
  const k3 = by('同名第一家').key, k4 = by('同名第二家').key;
  T('两家真实球场同简称：键不同（仍消歧）', !!k3 && !!k4 && k3 !== k4, [k3, k4]);
  T('消歧的那家带区名', [k3, k4].some(k => /St James TC · (Brighton|Coburg North)/.test(k || '')), [k3, k4]);
  T('没有页面错误', errs.length === 0, errs);
  console.log(`side_court_label: ${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
})();
