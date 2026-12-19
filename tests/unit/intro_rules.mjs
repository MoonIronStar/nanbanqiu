// 首页引导条显示规则（11-19 改为「每天每端一次、所有人」，src/shared/script/0501）：放进空沙盒载入（证明不依赖页面）。
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.argv[2] || process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))); };
const ctx = vm.createContext({ Date, String }); vm.runInContext(fs.readFileSync(path.join(DIR, 'src/shared/script/0501-首页引导条_规则.js'), 'utf8'), ctx);
const D = c => ctx.nbqIntroDecide(c);
const base = { on: true, deep: false, surface: 'pwa', today: '2026-11-19', days: {}, audience: 'all', isNew: false };
T('今天还没看过 → 显示（手机端）', D(base) === 'show');
T('今天还没看过 → 显示（网页端）', D({ ...base, surface: 'web' }) === 'show');
T('开关关着 → 不显示', D({ ...base, on: false }) === 'off');
T('从分享 / 推送 / 球局链接进来 → 不显示', D({ ...base, deep: true }) === 'off');
T('今天这一端已经看过 → 不显示', D({ ...base, days: { pwa: '2026-11-19' } }) === 'off');
T('今天只在手机端看过，网页端仍有当天额度', D({ ...base, surface: 'web', days: { pwa: '2026-11-19' } }) === 'show');
T('今天只在网页端看过，手机端仍有当天额度', D({ ...base, days: { web: '2026-11-19' } }) === 'show');
T('昨天看过，今天又显示', D({ ...base, days: { pwa: '2026-11-18', web: '2026-11-18' } }) === 'show');
T('两端今天都看过 → 两端都不显示', D({ ...base, days: { pwa: '2026-11-19', web: '2026-11-19' } }) === 'off' && D({ ...base, surface: 'web', days: { pwa: '2026-11-19', web: '2026-11-19' } }) === 'off');
T('不认识的端（既不是 pwa 也不是 web）→ 不显示', D({ ...base, surface: '' }) === 'off' && D({ ...base, surface: 'x' }) === 'off');
T('已登录 / 主屏幕打开不再影响显示（传了也不看）', D({ ...base, loggedIn: true, standalone: true, seen: true }) === 'show');
T('什么都没传 → 不显示（开关默认关）', D() === 'off' && D({}) === 'off');
T('force（测试用 ?intro=1）：今天看过也显示', D({ ...base, force: true, days: { pwa: '2026-11-19' } }) === 'show');
T('force 不越过开关和深链', D({ ...base, force: true, on: false }) === 'off' && D({ ...base, force: true, deep: true }) === 'off');
// 以后曝光够了只给新用户看：audience = 'new'
const NEW = { ...base, audience: 'new' };
T('audience=new：新用户 → 显示', D({ ...NEW, isNew: true }) === 'show');
T('audience=new：老用户 → 不显示', D({ ...NEW, isNew: false }) === 'off');
T('audience=new：新用户今天看过 → 不显示', D({ ...NEW, isNew: true, days: { pwa: '2026-11-19' } }) === 'off');
// 辅助：本机日期、是否新用户
T('nbqIntroDay：本机日期 YYYY-MM-DD，月日补零', ctx.nbqIntroDay(new Date(2026, 0, 5)) === '2026-01-05' && ctx.nbqIntroDay(new Date(2026, 10, 19)) === '2026-11-19');
const now = Date.UTC(2026, 10, 19), DAY = 864e5;
T('nbqIntroIsNew：没记录 → 新用户', ctx.nbqIntroIsNew(null, now) === true && ctx.nbqIntroIsNew({}, now) === true);
T('nbqIntroIsNew：第一次显示 13 天前 → 新用户', ctx.nbqIntroIsNew({ first: now - 13 * DAY }, now) === true);
T('nbqIntroIsNew：第一次显示 15 天前 → 老用户', ctx.nbqIntroIsNew({ first: now - 15 * DAY }, now) === false);
// 开关按环境（#203，11-13 正式站打开）：把 0502 的 NBQ_INTRO 放进沙盒，按 NBQ_ENV 逐个核对
{ const src = fs.readFileSync(path.join(DIR, 'src/shared/script/0502-首页引导条.js'), 'utf8');
  const i = src.indexOf('const NBQ_INTRO_ON='), j = src.indexOf('})();', i) + 5;
  const on = (env, ff, off) => { const c = vm.createContext({ nbqFF: (k, v) => !!v && !off, NBQ_ENV: env, localStorage: { getItem: k => k === 'nbq_ff_intro' ? ff : null }, location: { hash: '', pathname: '/' } });
    vm.runInContext(src.slice(i, j) + ';this.r=NBQ_INTRO.on', c); return c.r };
  const force = (env, search) => { const c = vm.createContext({ nbqFF: (k, v) => v, NBQ_ENV: env, localStorage: { getItem: () => null }, location: { hash: '', pathname: '/', search } });
    vm.runInContext(src.slice(i, j) + ';this.r=NBQ_INTRO.force', c); return c.r };
  T('开关：源码里找得到 NBQ_INTRO', i > 0 && j > i);
  for (const e of ['prod', 'staging', 'preview']) T('开关：' + e + ' 默认开', on(e, null) === true);
  T('开关：本地 / 测试域名（none）默认关', on('none', null) === false);
  T('开关：本地设 nbq_ff_intro=1 打开', on('none', '1') === true);
  T('开关：后台远程熄灭（off_intro，#602）→ 关，正式站也一样', on('prod', null, true) === false && on('none', '1', true) === false);
  T('?intro=1：预览 / 本地有效', force('staging', '?intro=1') === true && force('preview', '?a=1&intro=1') === true && force('none', '?intro=1') === true);
  T('?intro=1：正式站无效', force('prod', '?intro=1') === false);
  T('没带 ?intro=1 或值不是 1：不强制', force('staging', '') === false && force('staging', '?intro=10') === false && force('staging', '?intro=0') === false);
  T('受众默认「所有人」（要收窄只改这一行）', /NBQ_INTRO_AUDIENCE='all'/.test(src)); }
// 澳网期间让位（12-19，NBQ_INTRO_AOHUSH_ON）：手机端首页已有「一起看澳网」落球入口，到决赛日（墨尔本日期）为止不放引导条，之后自动恢复
{ const H = c => ctx.nbqIntroAoHush(c), on = { on: true, aoOn: true, surface: 'pwa', day: '2026-12-19', end: '2027-01-31' };
  T('让位：澳网前 / 赛期手机端 → 让位', H(on) && H({ ...on, day: '2027-01-11' }) && H({ ...on, day: '2027-01-30' }));
  T('让位：决赛日当天（end）仍让位', H({ ...on, day: '2027-01-31' }) === true);
  T('让位：决赛第二天起自动恢复（跨月、跨年都按字符串比）', H({ ...on, day: '2027-02-01' }) === false && H({ ...on, day: '2028-01-15' }) === false);
  T('让位：开关关 / 远程熄灭 → 不让位', H({ ...on, on: false }) === false);
  T('让位：看球入口没开（NBQ_AO_ON 关 / off_ao）→ 不让位', H({ ...on, aoOn: false }) === false);
  T('让位：网页端（入口没有动画）→ 不让位', H({ ...on, surface: 'web' }) === false);
  T('让位：取不到日期或结束日 → 不让位（宁可多放一次，不误藏）', H({ ...on, day: '' }) === false && H({ ...on, end: '' }) === false && H() === false);
  T('nbqIntroDecide：hush → 不显示（今天还没看过也不显示）', D({ ...base, hush: true }) === 'off' && D({ ...base, hush: false }) === 'show');
  const src = fs.readFileSync(path.join(DIR, 'src/shared/script/0502-首页引导条.js'), 'utf8'), m = src.match(/^const NBQ_INTRO_AOHUSH_ON=(.*);$/m);
  const ff = (env, v, off) => vm.runInNewContext(m[1], { nbqFF: (k, x) => !!x && !off, NBQ_ENV: env, localStorage: { getItem: k => k === 'nbq_ff_intro_aohush' ? v : null } });
  T('让位开关：源码里找得到 NBQ_INTRO_AOHUSH_ON（一行定义）', !!m);
  for (const e of ['prod', 'staging', 'preview']) T('让位开关：' + e + ' 默认开', ff(e, null) === true);
  T('让位开关：本地 / 测试域名默认关（不影响其它引导条测试）', ff('none', null) === false);
  T('让位开关：本机 nbq_ff_intro_aohush=1 / 0 强制开 / 关', ff('none', '1') === true && ff('prod', '0') === false);
  T('让位开关：后台 off_intro_aohush 远程关 → 不让位（引导条回来）', ff('prod', null, true) === false);
  T('让位：?intro=1 强制显示时不让位（测试 / 演示用）', /hush=!NBQ_INTRO\.force&&nbqIntroHush\(\)/.test(src));
  T('让位：结束日取看澳网入口的 AO_ENTRY_EV.end（入口和让位同一组日期）', /AO_ENTRY_EV\.end/.test(src));
  const R = fs.readFileSync(path.join(DIR, 'src/pwa/script/0120-渲染.js'), 'utf8');
  T('让位的那一次：手机端首页不自动弹位置授权（和引导条在时一样推到下一次，A5 定位时机不改，复核 #1591）', /!nbqIntroShowing\(\)&&!NBQ_INTRO\.hushed&&/.test(R));
  // nbqIntroHushMark：放进沙盒，用假的本机存储核对「每天每端只推一次、不动显示额度」
  const i = src.indexOf('function nbqIntroHushMark('), j = src.indexOf('\n', src.indexOf('return true}', i));
  const store = {}, c = vm.createContext({ NBQ_INTRO_K: 'nbq_intro', JSON, nbqIntroSurface: () => 'pwa', nbqIntroDay: () => '2027-01-20', localStorage: { setItem: (k, v) => { store[k] = v } } });
  vm.runInContext(src.slice(i, j), c);
  const first = c.nbqIntroHushMark(null), saved = JSON.parse(store.nbq_intro || 'null');
  T('让位记号：今天第一次让位 → true，只记 hush，不记显示额度 / 次数 / 首次显示时间', first === true && saved.hush.pwa === '2027-01-20' && !saved.n && !saved.first && !Object.keys(saved.days).length, saved);
  T('让位记号：同一天再让位 → false（位置授权不再推）', c.nbqIntroHushMark(saved) === false);
  T('让位记号：另一天又是第一次', (() => { const r = { ...saved, hush: { pwa: '2027-01-19' } }; return c.nbqIntroHushMark(r) === true && r.hush.pwa === '2027-01-20' })()); }
const AOR = fs.readFileSync(path.join(DIR, 'src/shared/script/0600-看球_规则.js'), 'utf8');
T('看澳网入口日期：2027-01-11 至 2027-01-31（墨尔本公园公布的 AO 2027 赛期，决赛周末 30–31 日）', /AO_ENTRY_EV=\{start:'2027-01-11',end:'2027-01-31'\}/.test(AOR));
console.log(`intro_rules: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
