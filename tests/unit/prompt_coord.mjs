// 提示协调器（T5 #1429，src/shared/script/0495）+ T7 #1431 的两项：「开关关着时和现在一样」「两个提示同时到只出一个」。
// 放进空沙盒载入：证明决策函数不碰页面 / 存储 / 时钟；占位层只动内存里的 NBQ_PROMPT。
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.argv[2] || process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))); };
const REL = 'src/shared/script/0495-提示协调器.js', SRC = fs.readFileSync(path.join(DIR, REL), 'utf8');
// env：NBQ_ENV；ls：本机存储；off：远程熄灭的开关。页面类全局一碰就记一笔（hits）
function load({ env = 'prod', ls = {}, off = [] } = {}) {
  const hits = [], c = { NBQ_ENV: env, nbqFF: (k, v) => !!v && !off.includes(k) };
  for (const g of ['document', 'window', 'setTimeout', 'setInterval', 'requestAnimationFrame', 'Date', 'performance', 'sessionStorage', 'fetch'])
    Object.defineProperty(c, g, { get() { hits.push(g); return undefined }, configurable: true });
  Object.defineProperty(c, 'localStorage', { get() { hits.push('localStorage'); return { getItem: k => (k in ls ? ls[k] : null) } }, configurable: true });
  const ctx = vm.createContext(c); vm.runInContext(SRC, ctx, { filename: REL });
  const x = vm.runInContext('({nbqPromptDecide,nbqPromptTake,nbqPromptRelease,NBQ_PROMPT,NBQ_PROMPT_COORD_ON,NBQ_PROMPT_REASONS})', ctx);
  return { ...x, hits, ctx };
}
const J = o => JSON.parse(JSON.stringify(o));
const A2HS = { id: 'a2hs_card', level: 3 }, INTRO = { id: 'intro_bar', level: 3 }, LOC = { id: 'geo_auto', level: 2 }, PUSH = { id: 'push_login', level: 2 },
  APPLIED = { id: 'applied_push', level: 1 }, INVITED = { id: 'invited_push', level: 1 }, BLOCK = { id: 'acct_block', level: 0 };

// ---------- ① 决策纯函数 ----------
{ const m = load(), D = (c, s) => J(m.nbqPromptDecide(c, s)); m.hits.length = 0;
  T('① 没有候选 → 不放', D([]).pick === null && D().pick === null && D(null).pick === null);
  T('① 单个候选 → 放它，没有落选', D([INTRO]).pick === 'intro_bar' && Object.keys(D([INTRO]).reasons).length === 0);
  T('① 也接受单个对象（不包数组）', D(LOC).pick === 'geo_auto');
  T('① 级别小的先：系统权限（2）压过营销（3），落选记 outranked', (r => r.pick === 'geo_auto' && r.reasons.intro_bar === 'outranked')(D([INTRO, LOC])));
  T('① 阻断（0）压过一切', (r => r.pick === 'acct_block' && r.reasons.geo_auto === 'outranked' && r.reasons.applied_push === 'outranked')(D([LOC, APPLIED, BLOCK])));
  T('① 情境提示（1）压过系统权限（2）', D([PUSH, APPLIED]).pick === 'applied_push');
  T('① 同时到两个系统权限：只放一个，另一个 sys_budget（不是排队）', (r => r.pick === 'geo_auto' && r.reasons.push_login === 'sys_budget')(D([LOC, PUSH])));
  T('① 同时到两个情境提示：只放一个，另一个 ctx_budget', (r => r.pick === 'applied_push' && r.reasons.invited_push === 'ctx_budget')(D([APPLIED, INVITED])));
  T('① 同级先到的先：at 小的赢，不看数组顺序', D([{ ...PUSH, at: 1 }, { ...LOC, at: 2 }]).pick === 'push_login' && D([{ ...LOC, at: 2 }, { ...PUSH, at: 1 }]).pick === 'push_login');
  T('① 同级没给 at：按数组顺序', D([INTRO, A2HS]).pick === 'intro_bar' && D([A2HS, INTRO]).pick === 'a2hs_card');
  T('① 已有提示开着（held）：1–3 级一律 held，不放', (r => r.pick === null && ['geo_auto', 'intro_bar', 'applied_push'].every(k => r.reasons[k] === 'held'))(D([LOC, INTRO, APPLIED], { held: 'push_login' })));
  T('① held 时阻断（0）照样放，其余记 held', (r => r.pick === 'acct_block' && r.reasons.geo_auto === 'held')(D([LOC, BLOCK], { held: 'push_login' })));
  T('① 用户正忙（打字 / 详情 / 聊天）：1–3 级 busy', (r => r.pick === null && r.reasons.geo_auto === 'busy' && r.reasons.intro_bar === 'busy')(D([LOC, INTRO], { busy: true })));
  T('① 忙时阻断（0）照样放', D([BLOCK, INTRO], { busy: true }).pick === 'acct_block');
  T('① 这次打开已放过系统权限：2 级 sys_budget，3 级仍可放', (r => r.pick === 'intro_bar' && r.reasons.push_login === 'sys_budget')(D([PUSH, INTRO], { sysUsed: true })));
  T('① 已放过情境提示：1 级 ctx_budget，2 级仍可放', (r => r.pick === 'push_login' && r.reasons.applied_push === 'ctx_budget')(D([APPLIED, PUSH], { ctxUsed: true })));
  T('① 两个阻断同时到也只出一个', (r => r.pick === 'acct_block' && r.reasons.x0 === 'outranked')(D([BLOCK, { id: 'x0', level: 0 }])));
  T('① id 或级别不对 → bad，永不选中；没 id 记 #序号', (r => r.pick === 'intro_bar' && r.reasons.zz === 'bad' && r.reasons['#1'] === 'bad' && r.reasons.yy === 'bad')(D([{ id: 'zz', level: 4 }, { level: 2 }, { id: 'yy', level: '2' }, INTRO])));
  T('① 同一 id 报两次按一次算（不会自己挤掉自己）', (r => r.pick === 'geo_auto' && !('geo_auto' in r.reasons))(D([LOC, LOC])));
  T('① 返回选中项的级别（占位层按它扣名额）', D([INTRO, LOC]).level === 2 && D([]).level === null);
  T('① 原因码都在登记的枚举里', [D([LOC, PUSH, INTRO, { id: 'q', level: 9 }]), D([APPLIED, INVITED], { held: 'a' }), D([PUSH], { busy: true }), D([PUSH], { sysUsed: true }), D([APPLIED], { ctxUsed: true })].every(r => Object.values(r.reasons).every(v => m.NBQ_PROMPT_REASONS.includes(v))));
  const inp = [{ ...LOC, at: 2 }, { ...PUSH, at: 1 }], snap = J(inp); D(inp, { held: null });
  T('① 不改传进来的候选', JSON.stringify(inp) === JSON.stringify(snap));
  T('① 同样输入同样输出（不靠时钟 / 随机）', JSON.stringify(D([LOC, PUSH, INTRO])) === JSON.stringify(D([LOC, PUSH, INTRO])));
  T('① 决策时一次也没碰页面 / 存储 / 时钟', m.hits.length === 0, m.hits);
}

// ---------- ② 占位层（开关开）：两个提示同时到只出一个（T7） ----------
{ const m = load({ env: 'staging' }), S = () => J(m.NBQ_PROMPT);
  T('② 预览站（测试库）默认开', m.NBQ_PROMPT_COORD_ON === true);
  const a = m.nbqPromptTake(LOC), b = m.nbqPromptTake(PUSH);
  T('② 同一刻先后到两个：先到的放，后到的直接 held（同步占位，不等前一个真的打开）', a.ok === true && a.id === 'geo_auto' && b.ok === false && b.reason === 'held', [a, b]);
  T('② 放出后记下：held=定位，系统权限名额用掉', S().held === 'geo_auto' && S().sysUsed === true);
  m.nbqPromptRelease('push_login');
  T('② 不是自己占的名额，release 不放开', S().held === 'geo_auto');
  m.nbqPromptRelease('geo_auto');
  T('② 定位关了：名额让出', S().held === null);
  const c = m.nbqPromptTake(PUSH);
  T('② 定位关了推送也不补位：系统权限预算这次打开已用完 → sys_budget', c.ok === false && c.reason === 'sys_budget', c);
  T('② 落选原因每次打开只记第一次：推送先 held、后 sys_budget，记下的仍是 held', S().why.push_login === 'held', S().why);
  const d = m.nbqPromptTake(INTRO);
  T('② 名额空出来后，3 级还能放', d.ok === true && d.id === 'intro_bar' && S().held === 'intro_bar');
  const e = m.nbqPromptTake(BLOCK);
  T('② 阻断（0）开着别的也放，名额换成它', e.ok === true && S().held === 'acct_block');
  m.nbqPromptRelease('intro_bar');
  T('② 被顶掉的那个关了不影响新的名额', S().held === 'acct_block');
}
{ const m = load({ env: 'staging' });
  const r = m.nbqPromptTake([INTRO, PUSH, A2HS]);
  T('② 候选集合一起报：按级别选唯一一个，其余各给原因码', r.ok && r.id === 'push_login' && r.reasons.intro_bar === 'outranked' && r.reasons.a2hs_card === 'outranked' && m.NBQ_PROMPT.held === 'push_login', r);
  T('② 忙时不放、不占名额', (m.nbqPromptRelease('push_login'), (x => x.ok === false && x.reason === 'busy' && m.NBQ_PROMPT.held === null)(m.nbqPromptTake(INTRO, { busy: true }))));
}
{ const m = load({ env: 'staging' });
  const a = m.nbqPromptTake(APPLIED); m.nbqPromptRelease('applied_push'); const b = m.nbqPromptTake(INVITED);
  T('② 情境提示每次打开最多 1 个：申请后的提醒关了，邀约后的提醒 ctx_budget', a.ok === true && b.ok === false && b.reason === 'ctx_budget' && m.NBQ_PROMPT.ctxUsed === true, [a, b]);
  T('② 情境提示名额用完，系统权限还能放', m.nbqPromptTake(PUSH).ok === true);
}
{ const m = load({ env: 'staging' });
  const r = m.nbqPromptTake([{ id: 'dup', level: 9 }, { id: 'dup', level: 2 }]);
  T('② 同一 id 先报格式不对的：整个按坏的算，不放、不占名额', r.ok === false && r.reasons.dup === 'bad' && m.NBQ_PROMPT.held === null && m.NBQ_PROMPT.sysUsed === false, r);
  const r2 = m.nbqPromptTake([{ id: 'dup2', level: 2 }, { id: 'dup2', level: 9 }]);
  T('② 同一 id 先报好的：按好的放，系统权限名额照样扣掉', r2.ok === true && m.NBQ_PROMPT.sysUsed === true && !('dup2' in r2.reasons), r2);
  T('② 扣掉以后别的系统权限引导 sys_budget', (m.nbqPromptRelease('dup2'), m.nbqPromptTake(LOC).reason === 'sys_budget'));
}
// 两个异步回调在同一轮里先后回来（启动 5 秒后的推送 + 发现页 300 毫秒后的定位撞到一起）：只有一个拿到名额
{ const m = load({ env: 'staging' }), shown = [];
  const open = c => { const r = m.nbqPromptTake(c); if (r.ok) shown.push(r.id) };
  await Promise.all([Promise.resolve().then(() => open(PUSH)), Promise.resolve().then(() => open(LOC)), Promise.resolve().then(() => open(INTRO))]);
  T('② 三个异步回调同一轮回来：只出一个（先回来的）', shown.length === 1 && shown[0] === 'push_login', shown);
  T('② 没拿到名额的各记了原因', m.NBQ_PROMPT.why.geo_auto === 'held' && m.NBQ_PROMPT.why.intro_bar === 'held', J(m.NBQ_PROMPT.why));
}

// ---------- ③ 开关关着时和现在一样（T7；§8.2 最后一行「开关关闭 与现状一字不差」） ----------
{ T('③ 正式站默认关', load().NBQ_PROMPT_COORD_ON === false);
  T('③ 本机 nbq_ff_prompt_coord=0 在预览站强制关', load({ env: 'staging', ls: { nbq_ff_prompt_coord: '0' } }).NBQ_PROMPT_COORD_ON === false);
  T('③ 本机 nbq_ff_prompt_coord=1 在正式站强制开（自测用）', load({ ls: { nbq_ff_prompt_coord: '1' } }).NBQ_PROMPT_COORD_ON === true);
  T('③ 远程熄灭（ADR 0017）能关掉', load({ env: 'staging', off: ['NBQ_PROMPT_COORD_ON'] }).NBQ_PROMPT_COORD_ON === false);
  const m = load(), init = J(m.NBQ_PROMPT), seq = [LOC, PUSH, PUSH, INTRO, APPLIED, INVITED, BLOCK, A2HS, [LOC, PUSH], { id: 'bad', level: 7 }];
  const rs = seq.map(c => m.nbqPromptTake(c, { busy: true }));
  T('③ 关时 Take 一律放行（定位、推送、引导条……各自照旧弹，跟没有协调器一样）', rs.every(r => r.ok === true && r.reason === 'off'), rs.filter(r => !r.ok));
  ['geo_auto', 'push_login'].forEach(id => m.nbqPromptRelease(id));
  T('③ 关时不记任何状态（不占名额、不扣预算、不记原因）', JSON.stringify(J(m.NBQ_PROMPT)) === JSON.stringify(init), J(m.NBQ_PROMPT));
}
// 载入这份脚本不改动任何已有的东西：只新增 nbqPrompt* / NBQ_PROMPT*，不覆盖、不包装现有函数
{ const ALLOW = new Set(['NBQ_PROMPT_REASONS', 'nbqPromptDecide', 'NBQ_PROMPT_COORD_ON', 'NBQ_PROMPT', 'nbqPromptTake', 'NBQ_PROMPT_EV_IDS', 'NBQ_PROMPT_OPEN', 'nbqPromptEv', 'NBQ_PROMPT_CTX', 'nbqPromptCtx', 'nbqPromptRelease']);
  const tops = [...SRC.matchAll(/^(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/gm)].map(m => m[1]);
  T('③ 顶层只声明 nbqPrompt* / NBQ_PROMPT* 这几个名字（T8 起加埋点三个，T6 情境片加 nbqPromptCtx 两个）', tops.length === ALLOW.size && tops.every(n => ALLOW.has(n)), tops);
  T('③ 不给已有全局赋值（没有 xxx= / window.xxx= 这类改写）', !/^[A-Za-z_$][\w$.]*\s*=[^=]/m.test(SRC) && !/\bwindow\.\w+\s*=/.test(SRC));
  const fns = { openSheet() {}, closeSheet() {}, nbqSysTake() {}, pnAfterLogin() {}, openLocSheet() {} }, c = { NBQ_ENV: 'staging', nbqFF: (k, v) => v, localStorage: { getItem: () => null }, ...fns };
  vm.runInContext(SRC, vm.createContext(c));
  T('③ 载入后 openSheet / nbqSysTake / pnAfterLogin / openLocSheet 还是原来那个', Object.keys(fns).every(k => c[k] === fns[k]));
  // T6 #1430 起逐片接线：除了本文件，只有 tests/spec/prompts.json 里 coord:true 的提示登记过的文件可以调 nbqPrompt*（12-16 第一片：首页引导条 0502）
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
  const users = walk(path.join(DIR, 'src')).filter(f => /\.(js|html)$/.test(f) && !f.endsWith('0495-提示协调器.js') && !f.endsWith('0650-触达监控.js') /* 触达监控只旁听 nbqPromptEv 记原因，不占名额 */ && /nbqPrompt|NBQ_PROMPT_COORD_ON/.test(fs.readFileSync(f, 'utf8'))).map(f => path.relative(DIR, f));
  const REG = JSON.parse(fs.readFileSync(path.join(DIR, 'tests/spec/prompts.json'), 'utf8')).prompts, okFiles = new Set(REG.filter(p => p.coord).flatMap(p => p.hooks.map(h => h.file)));
  const rel = users.map(f => f.split(path.sep).join('/'));
  T('③ 只有登记表里 coord:true 的入口文件接协调器', rel.length > 0 && rel.every(f => okFiles.has(f)), rel.filter(f => !okFiles.has(f)));
  for (const L of ['pwa', 'web']) { const ls = fs.readFileSync(path.join(DIR, 'src', L + '.list'), 'utf8').split('\n').map(s => s.trim()), i = ls.indexOf('shared/script/0495-提示协调器.js');
    T(`③ ${L}.list 拼进协调器一次，排在 nbqFF（0030）、NBQ_ENV（0490）之后、推送引导（0496）之前`, i > ls.indexOf('shared/script/0030-城市.js') && i > ls.indexOf('shared/script/0490-Supabase登录.js') && i < ls.indexOf('shared/script/0496-推送引导.js') && ls.filter(s => s === ls[i]).length === 1, i) }
}
// ④ 接线第一片：首页引导条（0502，T6 #1430；T7 #1431 的「开关关时逐字兼容 / 开时让路」两组）。0495 + 0501 + 0502 放进沙盒，页面只给最小替身
{ const SRCS = ['src/shared/script/0495-提示协调器.js', 'src/shared/script/0501-首页引导条_规则.js', 'src/shared/script/0502-首页引导条.js'].map(f => [f, fs.readFileSync(path.join(DIR, f), 'utf8')]);
  function intro(on) { const store = {}, c = { NBQ_ENV: 'staging', nbqFF: (k, v) => k === 'NBQ_PROMPT_COORD_ON' ? on : v, AN_BUILD: 'pwa', location: { hash: '', pathname: '/', search: '' }, window: {},
      localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v) } }, document: { hidden: false, addEventListener() {}, getElementById: () => null }, matchMedia: () => ({ matches: true }),
      setTimeout: () => 0, clearTimeout() {}, Date, JSON, Math, Set, Object, String };
    const ctx = vm.createContext(c); for (const [f, s] of SRCS) vm.runInContext(s, ctx, { filename: f });
    const played = []; vm.runInContext('nbqIntroPlay=el=>__p.push(el)', Object.assign(ctx, { __p: played }));
    const el = () => ({ _ni: 0, isConnected: true, removed: 0, addEventListener() {}, remove() { this.removed++ }, classList: { add() {}, contains: () => false } });
    return { ctx, store, played, el, run: s => vm.runInContext(s, ctx) } }
  { const m = intro(false), e = m.el(); m.run('NBQ_INTRO.state="show"'); m.ctx.__e = e; m.run('nbqIntroStart(__e)');
    T('④ 开关关：照旧放、记当天额度，协调器状态不动', m.played.length === 1 && !!m.store.nbq_intro && m.run('NBQ_PROMPT.held') === null && e.removed === 0); }
  { const m = intro(true), e = m.el(); m.run('NBQ_INTRO.state="show"'); m.ctx.__e = e; m.run('nbqIntroStart(__e)');
    T('④ 开关开、没人占着：放，占位 intro_bar', m.played.length === 1 && m.run('NBQ_PROMPT.held') === 'intro_bar' && !!m.store.nbq_intro);
    m.run('nbqIntroDone("x")'); T('④ 关掉引导条（× / 自动收起 / 切走）就让出名额', m.run('NBQ_PROMPT.held') === null && m.run('NBQ_INTRO.state') === 'done'); }
  { const m = intro(true), e = m.el(); m.run('NBQ_INTRO.state="show";NBQ_PROMPT.held="geo_auto"'); m.ctx.__e = e; m.run('nbqIntroStart(__e)');
    T('④ 开关开、别的提示正占着：这次不放、不记额度、不补位，名额还是对方的', m.played.length === 0 && !m.store.nbq_intro && e.removed === 1 && m.run('NBQ_INTRO.state') === 'done' && m.run('NBQ_PROMPT.held') === 'geo_auto' && m.run('NBQ_PROMPT.why.intro_bar') === 'held');
    m.run('nbqIntroDone("x")'); T('④ 没放成的引导条收尾时不会把别人的名额放掉', m.run('NBQ_PROMPT.held') === 'geo_auto'); }
}
// ⑤ T8 埋点（#1432）：prompt_shown / prompt_suppressed 只在开关开时发、只报字典里的编号、同一次打开同一提示的被挡只记一次、带本次打开标识
{ const ev = on => { const sent = [], c = { NBQ_ENV: 'staging', nbqFF: (k, v) => k === 'NBQ_PROMPT_COORD_ON' ? on : v, localStorage: { getItem: () => null }, track: (e, p) => sent.push([e, p]) };
    const ctx = vm.createContext(c); vm.runInContext(SRC, ctx, { filename: REL }); return { sent, run: x => vm.runInContext(x, ctx) } };
  const DICT = fs.readFileSync(path.join(DIR, 'server/migrations/20270205_avail_followup.sql'), 'utf8'), ids = (DICT.match(/'id\(([^)]*)\)/) || [])[1];
  const m = ev(true); m.run("nbqPromptTake({id:'geo_auto',level:2})"); m.run("nbqPromptTake({id:'push_auto',level:2})"); m.run("nbqPromptTake({id:'push_auto',level:2})");
  m.run("nbqPromptRelease('geo_auto')"); m.run("nbqPromptTake([{id:'intro_bar',level:3},{id:'a2hs_gate',level:3}])"); m.run("nbqPromptTake({id:'push_login',level:2})");
  const open = m.run('NBQ_PROMPT_OPEN'), sh = m.sent.map(([e, p]) => e + ':' + p.id + ':' + (p.level ?? p.reason));
  T('⑤ 开关开：放行记 prompt_shown(id, level)，被挡记 prompt_suppressed(id, reason)', JSON.stringify(sh) === JSON.stringify(['prompt_shown:geo_auto:2', 'prompt_suppressed:push_auto:held', 'prompt_suppressed:a2hs_gate:outranked', 'prompt_shown:intro_bar:3']), sh);
  T('⑤ 同一次打开同一提示被挡两次只记一次；不在字典里的编号（push_login）不报', m.sent.filter(([, p]) => p.id === 'push_auto').length === 1 && !m.sent.some(([, p]) => p.id === 'push_login'));
  T('⑤ 每条都带同一个本次打开标识 open（载入时生成）', /^o_[a-z0-9]+$/.test(open) && m.sent.every(([, p]) => p.open === open && Object.keys(p).length === 3), open);
  T('⑤ 前台的提示编号和事件字典（20270205_avail_followup）一字不差', ids === m.run('NBQ_PROMPT_EV_IDS.join("/")'), ids);
  const o = ev(false); ['geo_auto', 'push_auto', 'intro_bar'].forEach(id => o.run(`nbqPromptTake({id:'${id}',level:2})`));
  T('⑤ 开关关：一条也不发', o.sent.length === 0);
  const t = ev(true); t.run('track=()=>{throw new Error("x")}');
  T('⑤ track 出错不影响放行', t.run("nbqPromptTake({id:'geo_auto',level:2}).ok") === true); }
// ⑥ T6 情境片（#1430）：情境卡 nbqPromptCtx(id, gate)。一次打开最多 1 个情境提示；拿到立刻让出（不挡别的弹层）；被挡时不去问 gate（不白记「放到桌面出过」）；同一张卡重画照放；开关关只看 gate
{ const mk = on => { const sent = [], c = { NBQ_ENV: 'staging', nbqFF: (k, v) => k === 'NBQ_PROMPT_COORD_ON' ? on : v, localStorage: { getItem: () => null }, track: (e, p) => sent.push(e + ':' + p.id + ':' + (p.level ?? p.reason)), G: 0 };
    const ctx = vm.createContext(c); vm.runInContext(SRC, ctx, { filename: REL }); return { sent, run: x => vm.runInContext(x, ctx) } };
  const a = mk(true), r1 = a.run("nbqPromptCtx('push_nudge',()=>(G++,true))"), st = a.run('JSON.stringify([NBQ_PROMPT.held,NBQ_PROMPT.ctxUsed])'), r2 = a.run("nbqPromptCtx('push_nudge',()=>(G++,true))"), r3 = a.run("nbqPromptCtx('a2hs_applied',()=>(G++,true))");
  T('⑥ 开：第一张情境卡放行、记 ctxUsed、立刻让出（held 空）', r1 === true && st === '[null,true]', st);
  T('⑥ 开：同一张卡重画照放，不再记一次 prompt_shown', r2 === true && a.sent.filter(x => x.startsWith('prompt_shown:push_nudge')).length === 1);
  T('⑥ 开：这次打开第二种情境卡 ctx_budget，不去问它的 gate', r3 === false && a.run('G') === 2 && a.sent.includes('prompt_suppressed:a2hs_applied:ctx_budget'), [a.run('G'), a.sent]);
  const b = mk(true); b.run("nbqPromptTake({id:'geo_auto',level:2})");
  T('⑥ 开：有弹层占着（定位询问开着）→ held，不问 gate、不记 ctxUsed', b.run("nbqPromptCtx('push_nudge',()=>(G++,true))") === false && b.run('G===0&&!NBQ_PROMPT.ctxUsed') && b.sent.includes('prompt_suppressed:push_nudge:held'));
  const c = mk(true);
  T('⑥ 开：gate 说不放 → 不记 ctxUsed、不记 prompt_shown，别的情境卡还能放', c.run("nbqPromptCtx('a2hs_applied',()=>false)") === false && c.run('!NBQ_PROMPT.ctxUsed') && c.run("nbqPromptCtx('push_nudge')") === true && !c.sent.some(x => x.startsWith('prompt_shown:a2hs_applied')));
  const d = mk(false), seq = [d.run("nbqPromptCtx('push_nudge',()=>(G++,true))"), d.run("nbqPromptCtx('a2hs_applied',()=>(G++,true))"), d.run("nbqPromptCtx('a2hs_applied',()=>false)")];
  T('⑥ 关：只看 gate（两张都放、gate 说不放就不放），不记状态不发事件', JSON.stringify(seq) === '[true,true,false]' && d.run('G') === 2 && d.run('NBQ_PROMPT.held===null&&!NBQ_PROMPT.ctxUsed') && d.sent.length === 0, seq); }
console.log(`prompt_coord: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
