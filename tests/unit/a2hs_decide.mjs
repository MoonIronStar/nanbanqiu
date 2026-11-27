// 「添加到桌面」该不该提示（src/pwa/script/0262，纯函数）：放进空沙盒载入（证明不依赖页面 / 存储 / 时钟）。
//   ① 逐条规则  ② 状态清洗（脏数据 / 时钟回拨）③ 状态迁移与合并  ④ 全组合不变量  ⑤ 退避序列模拟  ⑥ 纯度与「与版本无关」
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.argv[2] || process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))); };
const FILE = path.join(DIR, 'src/pwa/script/0262-添加到桌面_提示规则.js'), src = fs.readFileSync(FILE, 'utf8');
const ctx = vm.createContext({ Date, Math, Object, Number, Array, isFinite }); vm.runInContext(src + '\n;this.X={nbqA2hsDecide,nbqA2hsApply,nbqA2hsMerge,nbqA2hsClean,NBQ_A2HS_REASONS,NBQ_A2HS_PASSIVE,NBQ_A2HS_EXPLICIT,NBQ_A2HS_PERSIST,NBQ_A2HS_BACKOFF,NBQ_A2HS_LIFE_CAP};', ctx);
const X = ctx.X, D = X.nbqA2hsDecide, DAY = 864e5, NOW = Date.UTC(2026, 10, 27);
const base = { entry: 'card', env: 'safari', kind: 'ios_safari', standalone: false, hasInstallEvent: false, st: {}, now: NOW, sessionShown: false };
const d = (o) => D({ ...base, ...o }), r = (o) => d(o).reason, sh = (o) => d(o).show;

// ① 逐条规则
T('什么都没有：被动入口显示演示（ok / guide）', JSON.stringify(d({})) === JSON.stringify({ show: true, reason: 'ok', screen: 'guide' }), d({}));
T('在桌面图标里（standalone 或 env=pwa）：任何入口都不提示', r({ standalone: true }) === 'in_app' && r({ env: 'pwa' }) === 'in_app' && r({ entry: 'settings', env: 'pwa' }) === 'in_app');
T('服务器已确认：被动入口不提示', r({ st: { confirmed: true } }) === 'confirmed');
T('服务器已确认：设置页显示「已放到桌面」状态，不是添加流程', JSON.stringify(d({ entry: 'settings', st: { confirmed: true } })) === JSON.stringify({ show: true, reason: 'installed', screen: 'installed' }));
T('自述已添加 59 天：被动入口不提示；设置页给「已有了吗」确认屏', r({ st: { claimed_at: NOW - 59 * DAY } }) === 'claimed' && d({ entry: 'settings', st: { claimed_at: NOW - 59 * DAY } }).screen === 'ask');
T('自述已添加 61 天（过期）：被动入口只问一次「桌面已有了吗」，不直接教怎么加', JSON.stringify(d({ st: { claimed_at: NOW - 61 * DAY } })) === JSON.stringify({ show: true, reason: 'ask_expired', screen: 'ask' }));
T('恰好 60 天：已过期（边界）；59 天 23 小时仍有效', sh({ st: { claimed_at: NOW - 60 * DAY } }) === true && sh({ st: { claimed_at: NOW - 60 * DAY + 3600e3 } }) === false);
T('回答「已经有了」：有效期 180 天', sh({ st: { claimed_at: NOW - 179 * DAY, claim_ttl_days: 180 } }) === false && sh({ st: { claimed_at: NOW - 181 * DAY, claim_ttl_days: 180 } }) === true);
T('安卓没有安装事件：被动入口不提示；有事件才提示；显式入口照给菜单步骤', r({ kind: 'android' }) === 'no_install_event' && sh({ kind: 'android', hasInstallEvent: true }) === true && d({ kind: 'android', entry: 'settings' }).screen === 'guide');
T('iOS 其他浏览器 / App 内置浏览器：被动入口照常（引导里会让先换 Safari）', sh({ kind: 'ios_other' }) === true && sh({ kind: 'inapp', env: 'wechat', entry: 'wx' }) === true);
T('点过「以后再说」1 次：3 天内不提示，3 天后可以（边界）', r({ st: { dismiss_count: 1, last_dismissed_at: NOW - 2 * DAY } }) === 'backoff' && sh({ st: { dismiss_count: 1, last_dismissed_at: NOW - 3 * DAY } }) === true);
T('退避 3 → 7 → 30 → 90 天', [[1, 3], [2, 7], [3, 30], [4, 90]].every(([n, g]) => sh({ st: { dismiss_count: n, last_dismissed_at: NOW - g * DAY + 1 } }) === false && sh({ st: { dismiss_count: n, last_dismissed_at: NOW - g * DAY } }) === true));
T('点了 5 次以上：退避不再变长，封顶 90 天', sh({ st: { dismiss_count: 9, last_dismissed_at: NOW - 89 * DAY } }) === false && sh({ st: { dismiss_count: 9, last_dismissed_at: NOW - 90 * DAY } }) === true);
T('终身被动提示 4 次封顶；设置页不受限', r({ st: { passive_count: 4 } }) === 'lifetime_cap' && sh({ st: { passive_count: 3 } }) === true && sh({ entry: 'settings', st: { passive_count: 50 } }) === true);
T('同一页面会话已出过被动提示：不再出', r({ sessionShown: true }) === 'session_budget');
T('全入口合计 3 天 1 次：2 天前出过不出，3 天前出过可以', r({ st: { last_passive_at: NOW - 2 * DAY } }) === 'budget' && sh({ st: { last_passive_at: NOW - 3 * DAY } }) === true);
T('登录前拦截：本机只出一次（出过就不再拦）', r({ entry: 'gate', st: { passive_count: 1, last_passive_at: NOW - 40 * DAY } }) === 'gate_seen' && sh({ entry: 'gate' }) === true && sh({ entry: 'card', st: { passive_count: 1, last_passive_at: NOW - 40 * DAY } }) === true);
T('不认识的入口：不提示（关闭失败）', r({ entry: 'x' }) === 'bad_entry' && r({ entry: undefined }) === 'bad_entry' && D() .reason === 'bad_entry' && D({}).show === false);
T('设置页永远能点（只要不在图标里）：被动封顶 / 退避 / 本会话都不影响', sh({ entry: 'settings', sessionShown: true, st: { passive_count: 9, dismiss_count: 9, last_dismissed_at: NOW } }) === true);

// ② 清洗
const C = (o, now = NOW) => X.nbqA2hsClean(o, now);
T('清洗：非对象 / null / 字符串 → 空状态', ['x', null, 5, undefined, []].every(v => JSON.stringify(C(v)) === '{}'));
T('清洗：未来的时间（时钟回拨 / 脏数据）按「现在」算 → 保守抑制，不会多提示', C({ last_passive_at: NOW + 9 * DAY }).last_passive_at === NOW && r({ st: { last_passive_at: NOW + 9 * DAY } }) === 'budget' && r({ st: { dismiss_count: 1, last_dismissed_at: NOW + 9 * DAY } }) === 'backoff');
T('清洗：负数 / NaN / Infinity / 字符串数字 / 小数 / 超大 → 丢弃或收敛', JSON.stringify(C({ dismiss_count: -1, passive_count: 'x', claimed_at: NaN, last_passive_at: Infinity })) === '{}' && C({ passive_count: 2.9 }).passive_count === 2 && C({ passive_count: 1e9 }).passive_count === 99);
T('清洗：confirmed 只认布尔 true（"true" / 1 都不算）；claim_ttl_days 只认 1~365', C({ confirmed: 'true' }).confirmed === undefined && C({ confirmed: 1 }).confirmed === undefined && C({ confirmed: true }).confirmed === true && C({ claim_ttl_days: 0 }).claim_ttl_days === undefined && C({ claim_ttl_days: 999 }).claim_ttl_days === undefined && C({ claim_ttl_days: 180 }).claim_ttl_days === 180);
T('清洗：多余字段丢弃（不把脏键带进存储）', JSON.stringify(Object.keys(C({ confirmed: true, evil: 1, __proto__: { a: 1 } }))) === '["confirmed"]');

// ③ 迁移与合并
const A = X.nbqA2hsApply;
T('迁移：shown 记次数和时间；dismiss 记次数和时间', JSON.stringify(A({}, 'shown', NOW)) === JSON.stringify({ passive_count: 1, last_passive_at: NOW }) && JSON.stringify(A({}, 'dismiss', NOW)) === JSON.stringify({ dismiss_count: 1, last_dismissed_at: NOW }));
T('迁移：claim → 60 天；ask_yes → 180 天；ask_no 清掉自述（不动退避计数）', A({}, 'claim', NOW).claim_ttl_days === 60 && A({}, 'ask_yes', NOW).claim_ttl_days === 180 && JSON.stringify(A({ claimed_at: NOW - DAY, claim_ttl_days: 60, dismiss_count: 2 }, 'ask_no', NOW)) === JSON.stringify({ dismiss_count: 2 }));
T('迁移：confirm 后，任何事件都不会清掉 confirmed', ['shown', 'dismiss', 'claim', 'ask_yes', 'ask_no', 'zzz'].every(e => A({ confirmed: true }, e, NOW).confirmed === true));
T('迁移：不改传入的对象；未知事件原样返回（已清洗）', (() => { const o = Object.freeze({ passive_count: 1 }); const n = A(o, 'shown', NOW); return o.passive_count === 1 && n.passive_count === 2 && JSON.stringify(A(o, 'zzz', NOW)) === '{"passive_count":1}' })());
T('迁移：计数封顶 99', A({ passive_count: 99 }, 'shown', NOW).passive_count === 99);
const M = X.nbqA2hsMerge;
T('合并：confirmed 取或；计数、时间取大；自述取较新的那条（连同它的有效期）', (() => { const m = M({ confirmed: true, passive_count: 1, claimed_at: NOW - 5 * DAY, claim_ttl_days: 60 }, { passive_count: 3, last_passive_at: NOW - DAY, claimed_at: NOW - DAY, claim_ttl_days: 180 }, NOW); return m.confirmed === true && m.passive_count === 3 && m.last_passive_at === NOW - DAY && m.claimed_at === NOW - DAY && m.claim_ttl_days === 180 })());
T('合并：与顺序无关；空 + 空 = 空；一边脏数据不影响另一边', JSON.stringify(M({ passive_count: 2 }, { dismiss_count: 1 }, NOW)) === JSON.stringify(M({ dismiss_count: 1 }, { passive_count: 2 }, NOW)) && JSON.stringify(M(null, 'x', NOW)) === '{}' && M('x', { confirmed: true }, NOW).confirmed === true);

// ④ 全组合不变量
const ENTRIES = [...X.NBQ_A2HS_PASSIVE, ...X.NBQ_A2HS_EXPLICIT, ...X.NBQ_A2HS_PERSIST], ENVS = ['safari', 'wechat', 'pwa'], KINDS = ['ios_safari', 'ios_other', 'inapp', 'android', 'desktop'];
const STS = [{}, { confirmed: true }, { claimed_at: NOW - DAY }, { claimed_at: NOW - 90 * DAY }, { claimed_at: NOW - 90 * DAY, claim_ttl_days: 180 }, { dismiss_count: 1, last_dismissed_at: NOW - DAY }, { dismiss_count: 4, last_dismissed_at: NOW - 100 * DAY }, { passive_count: 1, last_passive_at: NOW - DAY }, { passive_count: 4, last_passive_at: NOW - 400 * DAY }, { confirmed: true, claimed_at: NOW, dismiss_count: 9, passive_count: 9 }, { last_passive_at: NOW + DAY }, { claimed_at: 'x', dismiss_count: -3 }];
let n = 0, bad = {};
const flag = (k, c, o) => { (bad[k] = bad[k] || []).length < 2 && bad[k].push([c, o]) };
for (const entry of ENTRIES) for (const env of ENVS) for (const kind of KINDS) for (const standalone of [false, true]) for (const hasInstallEvent of [false, true]) for (const st of STS) for (const sessionShown of [false, true]) {
  const c = { entry, env, kind, standalone, hasInstallEvent, st, now: NOW, sessionShown }, o = D(c), passive = X.NBQ_A2HS_PASSIVE.includes(entry), persist = X.NBQ_A2HS_PERSIST.includes(entry), explicit = X.NBQ_A2HS_EXPLICIT.includes(entry); n++;
  if (!X.NBQ_A2HS_REASONS.includes(o.reason)) flag('原因不在清单里', c, o);
  if (typeof o.show !== 'boolean' || (o.show && !['guide', 'ask', 'installed'].includes(o.screen) && !(persist && o.screen === '')) || (!o.show && o.screen !== '')) flag('输出形状不对', c, o);
  if ((standalone || env === 'pwa') && o.show) flag('在图标里不该提示', c, o);
  if (passive && st && st.confirmed === true && o.show) flag('已确认后被动提示', c, o);
  if (passive && sessionShown && o.show) flag('同会话第二次被动提示', c, o);
  if (passive && st && st.passive_count >= 4 && o.show && !(env === 'wechat' && ['applied', 'invite'].includes(entry) && (!st.last_passive_at || NOW - st.last_passive_at >= 30 * DAY))) flag('超过终身封顶', c, o);
  if (persist && st && st.confirmed === true && o.show) flag('已确认后常驻入口还在', c, o);
  if (persist && o.show && (o.reason !== 'ok' || o.screen !== '')) flag('常驻入口输出不对', c, o);
  if (passive && o.screen === 'installed') flag('被动入口出了「已安装」屏', c, o);
  if (explicit && !standalone && env !== 'pwa' && !o.show) flag('设置页该永远能点', c, o);
  if (JSON.stringify(D(c)) !== JSON.stringify(o)) flag('同输入不同输出', c, o);
}
T(`不变量：${n} 个组合全部满足（原因合法 / 输出形状 / 图标里不提示 / 已确认不提示 / 会话预算 / 终身封顶 / 设置页常开 / 确定性）`, Object.keys(bad).length === 0, bad);

// ④b 微信（#808 PR C）：横条常驻不占预算；终身上限用完后「申请 / 邀约已发送」每 30 天放行 1 次；其余入口仍静音
{ const W = { env: 'wechat', kind: 'inapp' };
  T('微信横条（wxbar）：什么状态都没有 → 显示，且不要求演示屏（screen 空）', JSON.stringify(d({ ...W, entry: 'wxbar' })) === JSON.stringify({ show: true, reason: 'ok', screen: '' }), d({ ...W, entry: 'wxbar' }));
  T('微信横条：不受预算影响（本会话已出过 / 3 天内出过 / 终身 4 次 / 点过以后再说都照常显示）', sh({ ...W, entry: 'wxbar', sessionShown: true, st: { passive_count: 9, last_passive_at: NOW - 1000, dismiss_count: 3, last_dismissed_at: NOW - 1000 } }) === true);
  T('微信横条：已确认 / 自述有效期内撤掉；自述过期（60 天后）又回来；在图标里不显示', r({ ...W, entry: 'wxbar', st: { confirmed: true } }) === 'confirmed' && r({ ...W, entry: 'wxbar', st: { claimed_at: NOW - DAY } }) === 'claimed' && sh({ ...W, entry: 'wxbar', st: { claimed_at: NOW - 61 * DAY } }) === true && r({ ...W, entry: 'wxbar', standalone: true }) === 'in_app');
  T('微信序列：首次「申请已发送」ok → 同会话再来 session_budget → 1 天后 budget → 4 天后 ok', sh({ ...W, entry: 'applied' }) === true && r({ ...W, entry: 'applied', sessionShown: true, st: { passive_count: 1, last_passive_at: NOW } }) === 'session_budget' && r({ ...W, entry: 'applied', st: { passive_count: 1, last_passive_at: NOW - DAY } }) === 'budget' && sh({ ...W, entry: 'applied', st: { passive_count: 1, last_passive_at: NOW - 4 * DAY } }) === true);
  const cap = (o, ago) => ({ ...W, ...o, st: { passive_count: 4, last_passive_at: NOW - ago * DAY } });
  T('终身 4 次后：申请 / 邀约已发送 29 天内静音，30 天后放行 1 次', r(cap({ entry: 'applied' }, 29)) === 'lifetime_cap' && sh(cap({ entry: 'applied' }, 30)) === true && r(cap({ entry: 'invite' }, 29)) === 'lifetime_cap' && sh(cap({ entry: 'invite' }, 31)) === true);
  T('终身 4 次后：其余微信入口（wx / notif / card / gate）永久静音，Safari 里的申请 / 邀约也不放行', ['wx', 'notif', 'card', 'gate'].every(e => r(cap({ entry: e }, 400)) === 'lifetime_cap') && r(cap({ entry: 'applied', env: 'safari', kind: 'ios_safari' }, 400)) === 'lifetime_cap');
  { const o = { passive_count: 4, last_passive_at: NOW - 40 * DAY }, e = x => ({ ...W, entry: 'applied', st: { ...o, ...x } });
    T('封顶后放行仍守其他规则：已确认 / 自述有效 / 点过以后再说退避中不放行', r(e({ confirmed: true })) === 'confirmed' && r(e({ claimed_at: NOW - DAY })) === 'claimed' && r(e({ dismiss_count: 1, last_dismissed_at: NOW - DAY })) === 'backoff' && sh(e({})) === true) }
  // 两年模拟：微信里每次「申请已发送」都出现，用户都点「以后再说」之外不操作 → 封顶后一年最多 ≈12 次，不是每次
  let st = {}, shown = 0; for (let t = NOW; t < NOW + 730 * DAY; t += DAY) { if (D({ ...base, ...W, entry: 'applied', st, now: t }).show) { shown++; st = A(st, 'shown', t) } }
  T(`微信两年模拟（每天一次申请已发送、从不点任何按钮）：共出现 ${shown} 次——前 4 次按 3 天间隔，之后每 30 天 1 次（≤ 4 + 24）`, shown > 4 && shown <= 4 + 24, shown);
  T('「桌面上已经有了」= ask_yes：自述 180 天，之后微信被动入口静音、横条撤掉', (() => { const s2 = A({}, 'ask_yes', NOW); return s2.claim_ttl_days === 180 && r({ ...W, entry: 'applied', st: s2 }) === 'claimed' && r({ ...W, entry: 'wxbar', st: s2 }) === 'claimed' && sh({ ...W, entry: 'wxbar', st: s2, now: NOW + 181 * DAY }) === true })());
}

// ⑤ 退避序列：用户每次都点「以后再说」，时间一天天走两年
{ let st = {}, t = NOW, shown = []; const end = NOW + 730 * DAY;
  for (; t < end; t += DAY) { const o = D({ ...base, entry: 'card', st, now: t }); if (o.show) { shown.push(t); st = A(A(st, 'shown', t), 'dismiss', t) } }
  const gaps = shown.slice(1).map((x, i) => (x - shown[i]) / DAY);
  T(`退避模拟（每次都点以后再说，两年）：只出现 ${shown.length} 次（≤ 4），间隔 ${gaps.join(' / ')} 天，单调不减且都 ≥ 3 天`, shown.length <= X.NBQ_A2HS_LIFE_CAP && shown.length === 4 && gaps.every((g, i) => g >= 3 && (i === 0 || g >= gaps[i - 1])), { shown: shown.length, gaps });
  T('退避模拟：封顶之后设置页仍可点', D({ ...base, entry: 'settings', st, now: end }).show === true); }
// 用户一直不管（不点以后再说，只是看到）：也受 3 天预算和终身封顶限制
{ let st = {}, k = 0; for (let t = NOW; t < NOW + 365 * DAY; t += DAY) if (D({ ...base, entry: 'notif', st, now: t }).show) { k++; st = A(st, 'shown', t) }
  T(`只看不点（一年）：出现 ${k} 次，不超过终身封顶`, k === 4, k); }
// 随机事件序列：confirmed 只增不减；输出始终合法
{ let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff; let okAll = true, st = {}, t = NOW, seenConfirmed = false;
  const evs = ['shown', 'dismiss', 'claim', 'ask_yes', 'ask_no', 'confirm', 'noop'];
  for (let i = 0; i < 3000 && okAll; i++) { t += Math.floor(rnd() * 5 * DAY); st = A(st, evs[Math.floor(rnd() * evs.length)], t); if (st.confirmed) seenConfirmed = true; const o = D({ ...base, entry: ENTRIES[i % ENTRIES.length], st, now: t }); if (seenConfirmed && (st.confirmed !== true || (X.NBQ_A2HS_PASSIVE.includes(ENTRIES[i % ENTRIES.length]) && o.show))) okAll = false; if (!X.NBQ_A2HS_REASONS.includes(o.reason)) okAll = false }
  T('随机 3000 步事件序列：confirmed 一旦为真永不回退、不再被动提示，输出始终合法', okAll && seenConfirmed); }

// ⑥ 纯度与「与版本无关」
{ const c = JSON.parse(JSON.stringify({ ...base, st: { claimed_at: NOW - 70 * DAY, passive_count: 1 } })), before = JSON.stringify(c); D(c);
  T('纯度：不改传入的输入', JSON.stringify(c) === before); }
const code = src.split('\n').filter(l => !/^\s*(\/\*|\*)/.test(l)).join('\n').replace(/\/\/.*$/gm, '');
T('与发版无关：规则代码里没有构建号 / 版本号 / Service Worker 版本 / 存储 / 时钟（调用方传入）', !/\b(NBQ_BUILD|BUILD|VERSION|APP_VER|build_id|nbq-v\d|localStorage|sessionStorage|Date\.now|new Date|navigator|document|window)\b/.test(code), code.match(/\b(NBQ_BUILD|BUILD|VERSION|localStorage|sessionStorage|Date\.now|new Date|navigator|document|window)\b/g));
T('规则只通过 reason 暴露原因，且清单无重复', new Set(X.NBQ_A2HS_REASONS).size === X.NBQ_A2HS_REASONS.length);

console.log(`a2hs_decide: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
