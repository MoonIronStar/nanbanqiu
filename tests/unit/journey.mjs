// 提醒系统 v2（方案 docs/design/提醒系统v2_方案.md §2 旅程表）：nbqJourney 表驱动。空沙盒载入，只给 nbqFF / localStorage 假件。
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.argv[2] || process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))); };
const src = fs.readFileSync(path.join(DIR, 'src/shared/script/0495-旅程决定.js'), 'utf8');
const load = (env, ls = {}) => { const c = vm.createContext({ nbqFF: (k, v) => v, NBQ_ENV: env, localStorage: { getItem: k => ls[k] ?? null } }); vm.runInContext(src, c); return c; };
const c = load('prod'), J = (s, now = NOW) => c.nbqJourney(s, now), NOW = 1e12, D = 864e5, H = 36e5;
const is = (n, s, step, surface, reason) => { const r = J(s); T(n, r.step === step && r.surface === surface && (!reason || r.reason === reason), r); };
T('开关：正式站默认关、测试库默认开、本机键可强制', vm.runInContext('NBQ_JOURNEY_ON', c) === false && vm.runInContext('NBQ_JOURNEY_ON', load('staging')) === true
  && vm.runInContext('NBQ_JOURNEY_ON', load('prod', { nbq_ff_journey: '1' })) === true && vm.runInContext('NBQ_JOURNEY_ON', load('staging', { nbq_ff_journey: '0' })) === false);
const web = { env: 'safari', kind: 'ios_safari', installed: false, loggedIn: false, a2hsOk: true, opens: 3, moment: 'open' };
const app = { env: 'pwa', kind: 'ios_safari', installed: true, loggedIn: true, push: 'ask', opens: 3, moment: 'open' };
// ---- 微信 ----
is('微信：打开不弹（横条常驻）', { ...web, env: 'wechat' }, 'none', 'none', 'wechat_wait');
for (const m of ['need_login', 'applied', 'invited', 'published']) is('微信：' + m + ' → 换浏览器整屏', { ...web, env: 'wechat', moment: m }, 'browser_switch', 'full');
is('微信：0262 说不出（封顶 / 已自述）→ 不出', { ...web, env: 'wechat', moment: 'applied', a2hsOk: false }, 'none', 'none', 'a2hs_blocked');
// ---- 浏览器未装 ----
is('未装浏览器：首访第 1 次打开不弹', { ...web, opens: 1 }, 'none', 'none', 'first_visit');
is('未装浏览器：第 2 次打开 → 放到桌面', { ...web, opens: 2 }, 'install', 'sheet');
is('未装浏览器：0262 挡着（退避 / 封顶）→ 不出', { ...web, a2hsOk: false }, 'none', 'none', 'a2hs_blocked');
is('未装浏览器：申请后 → 卡片（页面内容，不算弹层）', { ...web, moment: 'applied' }, 'install', 'card');
is('未装浏览器：登录前 → 放到桌面（拦截）', { ...web, moment: 'need_login' }, 'install', 'sheet');
is('未装浏览器：登录前拦不动（已看过）→ 直接登录', { ...web, moment: 'need_login', a2hsOk: false }, 'login', 'full');
is('安卓未装、没有安装事件（a2hsOk=false）→ 不主动出', { ...web, kind: 'android', a2hsOk: false }, 'none', 'none');
is('电脑浏览器 → 从不提示放到桌面', { ...web, kind: 'desktop' }, 'none', 'none', 'desktop');
is('深链进来：打开时不弹', { ...web, isDeepLink: true }, 'none', 'none', 'deeplink');
is('正忙（打字 / 看详情 / 聊天）不弹', { ...web, busy: true }, 'none', 'none', 'busy');
is('这次打开已放过一个 → 不弹第二个', { ...web, shownThisOpen: true }, 'none', 'none', 'session_budget');
is('24 小时内主动弹过别的 → 让', { ...web, lastAutoAt: NOW - 23 * H }, 'none', 'none', 'gap');
is('超过 24 小时 → 可以', { ...web, lastAutoAt: NOW - 25 * H }, 'install', 'sheet');
// ---- 已装 ----
is('已装未登录：打开什么都不出', { ...app, loggedIn: false }, 'none', 'none', 'not_logged_in');
is('已装未登录：要登录的动作 → 只走登录', { ...app, loggedIn: false, moment: 'need_login' }, 'login', 'full');
is('标签页里但服务器说装过（installed=true）→ 不再说放到桌面', { ...web, installed: true, loggedIn: true, push: 'installed' }, 'none', 'none', 'push_unavailable');
is('已装已登录、通知没问过、第 2 次起打开 → 软提示', app, 'push', 'sheet');
is('已装已登录、第 1 次打开 → 先看内容', { ...app, opens: 1 }, 'none', 'none', 'first_visit');
for (const m of ['applied', 'invited', 'published']) is('已装：' + m + ' 后优先开通知（第 1 次打开也行）', { ...app, opens: 1, moment: m }, 'push', 'card');
is('通知已开 → 什么都不出', { ...app, push: 'on' }, 'none', 'none', 'done');
is('通知被系统拒绝：打开 / 申请后都不弹', { ...app, push: 'denied', moment: 'applied' }, 'none', 'none', 'push_denied');
is('通知被系统拒绝：通知页常驻细条', { ...app, push: 'denied', moment: 'notif' }, 'push', 'chip');
// ---- 频率 ----
const h = (n, ago) => ({ shown_count: n, last_shown_at: NOW - ago * D });
const due = (n, ago) => c.nbqJnPushDue(h(n, ago), NOW);
T('退避 3 / 14 / 45 天：1 次后 2 天不问、3 天可问', !due(1, 2) && due(1, 3));
T('退避：2 次后 13 天不问、14 天可问', !due(2, 13) && due(2, 14));
T('终身 3 次：出过 3 次，100 天后也不问', !due(3, 100));
T('「以后再说」比出现更近时按它起算', !c.nbqJnPushDue({ shown_count: 1, last_shown_at: NOW - 9 * D, last_dismissed_at: NOW - 2 * D }, NOW));
is('名额用完时 → 不出', { ...app, pushHist: h(3, 100) }, 'none', 'none', 'push_budget');
// ---- 定位 ----
is('点附近 / 地图、没给过 → 问', { ...app, moment: 'near_tap', geo: 'prompt' }, 'geo', 'sheet', 'ok');
is('点附近、已给 → 不问', { ...app, moment: 'near_tap', geo: 'granted' }, 'none', 'none', 'geo_ok');
is('点附近、被拒 → 只给指引', { ...app, moment: 'near_tap', geo: 'denied' }, 'geo', 'sheet', 'geo_denied');
is('点附近不受深链限制（用户自己点的）', { ...web, moment: 'near_tap', geo: 'prompt', isDeepLink: true }, 'geo', 'sheet');
is('打开应用永远不自动问定位', { ...app, push: 'on', geo: 'prompt' }, 'none', 'none');
T('发现页那一行：没给过 / 给过但不是自己选的地点 → 显示；已按定位排 / 给过且手动选了地点 / 被拒 → 不显示', c.nbqGeoRow({ geo: 'prompt', source: 'manual' }) && c.nbqGeoRow({ geo: 'unknown' })
  && !c.nbqGeoRow({ geo: 'prompt', source: 'gps' }) && c.nbqGeoRow({ geo: 'granted', source: 'default' }) && c.nbqGeoRow({ geo: 'granted', source: 'club' }) && !c.nbqGeoRow({ geo: 'granted', source: 'manual' }) && !c.nbqGeoRow({ geo: 'granted', source: 'gps' }) && !c.nbqGeoRow({ geo: 'denied' }));
// ---- 账号级状态合并 ----
const m = c.nbqJnMerge({ shown_count: 1, last_shown_at: NOW - 5 * D }, { shown_count: 2, dismiss_count: 1, last_shown_at: NOW - 9 * D }, NOW);
T('合并取更多 / 更新，不回退', m.shown_count === 2 && m.dismiss_count === 1 && m.last_shown_at === NOW - 5 * D, m);
T('脏数据 / 将来时间按现在算', c.nbqJnClean({ shown_count: 500, last_shown_at: NOW + 9 * D, done_at: 'x' }, NOW).last_shown_at === NOW && c.nbqJnClean({ shown_count: 500 }, NOW).shown_count === 99);
const a = c.nbqJnApply(c.nbqJnApply({}, 'shown', NOW), 'dismiss', NOW + 1);
T('事件：shown 加次数记时间、dismiss 单独记、done 记时间', a.shown_count === 1 && a.dismiss_count === 1 && c.nbqJnApply(a, 'done', NOW + 2).done_at === NOW + 2, a);
// ---- 统一文案表（环境 × 步骤）----
const CP = vm.runInContext('NBQ_JN_COPY', c), keys = o => Object.keys(o).sort().join();
T('文案表：分 iOS / 安卓的几项两边字段一致', ['wx', 'inapp'].every(k => keys(CP[k].ios) === keys(CP[k].android)) && !!CP.wxbar.ios && !!CP.wxbar.android);
T('文案表：安卓的话里没有 Safari', !/Safari/.test(JSON.stringify([CP.wx.android, CP.inapp.android, CP.wxbar.android])));
T('文案表：放到桌面 / 分享 / 通知 / 定位都有标题', [CP.install, CP.share, CP.push.soft, CP.push.denied, CP.geo.soft, CP.geo.denied].every(x => x.t));
// ---- 服务器写失败 / 读不到账号记录：接线文件放进假环境跑 ----
for (const [name, post] of [['接口拒绝（网络错）', () => Promise.reject(new Error('x'))], ['接口回失败', () => Promise.resolve({ ok: false, status: 500 })]]) {
  const store = {}, ls = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v) } };
  const w = vm.createContext({ nbqFF: () => true, NBQ_ENV: 'staging', localStorage: ls, sessionStorage: ls, navigator: { userAgent: 'iPhone' }, document: { addEventListener() { }, querySelectorAll: () => [], querySelector: () => null, documentElement: { classList: { add() { } } } }, Image: class { }, setTimeout: () => 0, ME: { id: 'u1' }, NBQ_NET: { post }, track: () => { }, NBQ_PROMPT_OPEN: 'o' });
  vm.runInContext(src, w); vm.runInContext(fs.readFileSync(path.join(DIR, 'src/pwa/script/0264-旅程接线.js'), 'utf8'), w);
  vm.runInContext("nbqJnEvent('push','shown');nbqJnEvent('push','dismiss')", w); await new Promise(r => setTimeout(r, 20));
  const h = vm.runInContext("nbqJnHist('push')", w), me = vm.runInContext('ME.prompts.push', w);
  T(name + '：次数仍记在本机和内存，不回退', h.shown_count === 1 && h.dismiss_count === 1 && me.shown_count === 1 && JSON.parse(store.nbq_jn_prompts).push.dismiss_count === 1, h);
  vm.runInContext('ME=null', w); T(name + '：账号读不到时用本机记录，不会又当首次', vm.runInContext("nbqJnPushDue(nbqJnHist('push'),Date.now())", w) === false);
}
// ---- 账号级读写（复核第 6 条）：写到服务器、读服务器记录、被拒不再催 ----
{
  const mkW = (me, post) => { const store = {}, ls = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v) } };
    const w = vm.createContext({ nbqFF: () => true, NBQ_ENV: 'staging', localStorage: ls, sessionStorage: ls, navigator: { userAgent: 'iPhone' }, document: { addEventListener() { }, querySelectorAll: () => [], querySelector: () => null, documentElement: { classList: { add() { } } } }, Image: class { }, setTimeout: () => 0, ME: me, NBQ_NET: { post }, track: () => { }, NBQ_PROMPT_OPEN: 'o', AN_BUILD: 'pwa', pushState: () => w.__st });
    vm.runInContext('var pushNudgeHTML=function(){return "<card>"}', w); vm.runInContext(src, w); vm.runInContext(fs.readFileSync(path.join(DIR, 'src/pwa/script/0264-旅程接线.js'), 'utf8'), w); return w; };
  const calls = []; let w = mkW({ id: 'u1' }, (u, b) => { calls.push([u, b]); return Promise.resolve({ ok: true, data: { push: { shown_count: 3, last_shown_at: Date.now() } } }) });
  vm.runInContext("nbqJnEvent('push','shown')", w); await new Promise(r => setTimeout(r, 20));
  T('每次记数都写到 /api/me/prompts', calls.length === 1 && calls[0][0] === '/api/me/prompts' && calls[0][1].prompt === 'push' && calls[0][1].event === 'shown', calls);
  T('服务器回的账号记录盖回内存', vm.runInContext("nbqJnHist('push').shown_count", w) === 3);
  w = mkW({ id: 'u1', prompts: { push: { shown_count: 3, last_shown_at: Date.now() - 90 * D } } }, () => Promise.resolve({ ok: true })); w.__st = 'ask';
  T('换设备（本机空）：账号上问满 3 次就不再问', vm.runInContext("nbqJnPushDue(nbqJnHist('push'),Date.now())", w) === false && vm.runInContext("pushNudgeHTML('game')", w) === '');
  w = mkW({ id: 'u1' }, () => Promise.resolve({ ok: true })); w.__st = 'ask';
  T('对照：没有账号记录时卡片照出', vm.runInContext("pushNudgeHTML('game')", w) === '<card>');
  w = mkW({ id: 'u1' }, () => Promise.resolve({ ok: true })); w.__st = 'denied';
  T('系统拒绝过通知：卡片不再催', vm.runInContext("pushNudgeHTML('game')", w) === '');
  T('/api/me 读回的 prompts 接到 ME 上', /,prompts:u\.prompts&&/.test(fs.readFileSync(path.join(DIR, 'src/shared/script/0495-接口调用.js'), 'utf8')));
}
console.log(`journey: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
