// 发布安全网（11-20）：把「上线后版本管理」五条原则做成机器检查。故障分析与教训见项目文档《分析_发布与版本管理的故障模式_教训与对应守卫》。
//   ① 部署≠发布：功能开关登记默认值，代码实际求值必须一致  ② 接口 / 推送载荷 N-1 兼容：路由只增不减，真 sw.js 吃旧 / 新 / 乱码载荷
//   ③ 回滚是切换：_headers、构建号、SW 生命周期、手册里「回滚后先暂停合并」  ④ 状态与版本解耦：存储键 / manifest id 冻结，真登录模块读旧 / 带新字段的登录态
//   ⑤ 可观察：手册 §2 的报警键在服务端真实存在；version.json 字段齐
// 登记表 tests/spec/release_contract.json 是棘轮：新增开关 / 存储键要先登记（逼人写明默认值与兼容性）；删接口、改默认值会红。
//   重新生成建议值：NBQ_SNAPSHOT=1 node tests/unit/release_safety.mjs
// 查不到：新功能对不对、真机（iOS 安装 / 微信 / 键盘）、旧前端 + 新库实测（docs/演练记录.md 标未测）。
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { execFileSync } from 'node:child_process'; import { fileURLToPath, pathToFileURL } from 'node:url'; import { loadReleaseContract } from '../lib/release_contract.mjs';
import { readSchema } from '../lib/schema.mjs';
const DIR = path.resolve(process.argv[2] || process.env.NBQ_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 400) : '')) };
const rd = f => fs.readFileSync(path.join(DIR, f), 'utf8');
const walk = d => fs.readdirSync(path.join(DIR, d), { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : /\.(js|html)$/.test(e.name) ? [path.join(d, e.name)] : []);
const SRC = walk('src').map(f => [f, rd(f)]), ALL = SRC.map(x => x[1]).join('\n'), SW = rd('sw.js'), HANDLER = rd('server/api/handler.mjs'), MANUAL = rd('出事处理手册.md');
const C = loadReleaseContract(DIR);   // 12-25（T4）：主文件 + release_contract.d/*.json 合并后的整张表
const same = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

// ① 功能开关：登记的「正式站默认值」必须等于代码实际求值（NBQ_ENV=prod、本机没有任何覆盖）
const flags = {};
for (const m of ALL.matchAll(/^\s*const (NBQ_[A-Z0-9_]+_ON)=(.*);\s*$/gm)) { try { flags[m[1]] = !!vm.runInNewContext(m[2], { NBQ_ENV: 'prod', localStorage: { getItem: () => null }, nbqFF: (k, v) => v, nbqRemoteOn: () => false, nbqIntroPaused: () => false }) } catch (e) { flags[m[1]] = 'ERR ' + e.message } }
for (const m of ALL.matchAll(/sbFlag\('(NBQ_[A-Z0-9_]+)',(true|false)\)/g)) flags[m[1]] = m[2] === 'true';   // 场边开关不一定以 _ON 结尾（NBQ_SB_PHOTO_POST，#603）：按 sbFlag 调用认，不按后缀认
const declared = new Set([...ALL.matchAll(/(?:const|let|var)\s+(NBQ_[A-Z0-9_]+_ON)\b|window\.(NBQ_[A-Z0-9_]+_ON)\s*=[^=]|sbFlag\('(NBQ_[A-Z0-9_]+)'/g)].map(m => m[1] || m[2] || m[3]));   // 不管写在哪一行，只要出现声明就必须登记
// ③ 远程熄灭（ADR 0017）：登记的开关在前台都走同一个求值入口 nbqFF（本地值 AND 未被远程关；读不到按没关）
for (const m of ALL.matchAll(/^\s*const (NBQ_[A-Z0-9_]+_ON)=(.*);\s*$/gm)) T(`③ 开关 ${m[1]} 走 nbqFF`, m[2].startsWith(`nbqFF('${m[1]}',`), m[2].slice(0, 60));
T('③ sbFlag（场边开关）走 nbqFF', /const sbFlag=[^\n]*nbqFF\(k,/.test(ALL));
{ const src = ['const NBQ_OFF=', 'const nbqOffKey=', 'const nbqFF=', 'const nbqOffPick='].map(p => ALL.split('\n').find(l => l.startsWith(p))).join('\n');
  const mk = off => vm.runInNewContext(src.replace(/^const NBQ_OFF=.*$/m, 'const NBQ_OFF=' + JSON.stringify(off)) + ';({nbqFF,nbqOffKey,nbqOffPick})', {});
  const a = mk([]), b = mk(['off_buddies', 'off_sb_photos']);
  T('③ 本地开 + 没被关 = 开', a.nbqFF('NBQ_BUDDIES_ON', true) === true);
  T('③ 本地开 + 远程关 = 关', b.nbqFF('NBQ_BUDDIES_ON', true) === false && b.nbqFF('NBQ_SB_PHOTOS_ON', true) === false);
  T('③ 本地关 = 关（远程不能把本地关着的打开）', a.nbqFF('NBQ_UTR_ON', false) === false);
  T('③ 别的功能不受影响', b.nbqFF('NBQ_UTR_ON', true) === true);
  T('③ 键名映射 NBQ_A2HS2_ON → off_a2hs2', a.nbqOffKey('NBQ_A2HS2_ON') === 'off_a2hs2');
  T('③ 接口返回只取 off_* 且为 true', JSON.stringify(a.nbqOffPick({ switches: { maintenance: true, off_x: true, off_y: false, 'off_Bad': true } })) === '["off_x"]');
  T('③ 接口返回异常 = null（调用方不改已记的）', a.nbqOffPick(null) === null && a.nbqOffPick({}) === null && a.nbqOffPick({ switches: 1 }) === null);
  T('③ 库读不到时接口回空 switches = 没读到，不当成全部没关', a.nbqOffPick({ switches: {} }) === null);
}
// ③a 远程开放名单（ADR 0017 修订 1）：后台接口放行的 on_* = 登记的 remote_on，每个都对应一个已登记、正式站默认关、另有 off_* 能熄灭的开关
{ const on = C.remote_on || [], api = ((rd('server/admin/api.mjs').match(/^const REMOTE_ON = \[([^\]]*)\];/m) || [, ''])[1].match(/\w+/g) || []);
  T('③a 后台接口放行的 on_* = 登记的 remote_on', on.length > 0 && same(api, on), { api, on });
  for (const k of on) T(`③a ${k} 键名合法，对应的开关已登记且正式站默认关`, /^on_[a-z0-9_]{1,40}$/.test(k) && C.flags['NBQ_' + k.slice(3).toUpperCase() + '_ON'] === false, k);
  // 前台求值真值表：本机 1/0/无 × on_social × off_social × 预览/正式
  const line = p => ALL.split('\n').find(l => l.startsWith(p)) || '', adm = rd('src/admin/script/0365-真数据_开关.js');
  const ev = (env, local, sw) => vm.runInNewContext(['const NBQ_OFF=', 'const NBQ_ON=', 'const NBQ_REMOTE_KEYS=', 'const nbqOffKey=', 'const nbqFF=', 'const nbqRemoteOn=', 'const NBQ_SOCIAL_ON=', 'const NBQ_SOCIAL_ASK_ON='].map(line).join('\n') + ';[NBQ_SOCIAL_ON,NBQ_SOCIAL_ASK_ON,nbqRemoteOn("NBQ_BUDDIES_ON")]',
    { NBQ_ENV: env, localStorage: { getItem: k => k === 'nbq_ff_social' ? local : k === 'nbq_off' ? JSON.stringify(sw.filter(x => x.startsWith('off_'))) : k === 'nbq_on' ? JSON.stringify(sw.filter(x => x.startsWith('on_'))) : null } });
  for (const env of ['prod', 'staging']) for (const local of ['1', '0', null]) for (const on1 of [0, 1]) for (const off of [0, 1]) {
    const sw = [...(on1 ? ['on_social', 'on_buddies', 'on_social_ask'] : []), ...(off ? ['off_social'] : [])], want = !off && (local === null ? env === 'staging' || !!on1 : local === '1'); let got; try { got = ev(env, local, sw) } catch (e) { got = [e.message] }
    T(`③a ${env} 本机=${local} on=${on1} off=${off} → ${want ? '显示' : '不显示'}；没登记的功能远程打不开，「问清再去」两个环境都关（#2094）`, got[0] === want && got[1] === false && got[2] === false, got); }
  const list = (src, re) => ((src.match(re) || [, ''])[1].match(/on_[a-z0-9_]+/g) || []);
  T('③a 前台认的名单 = 登记的 remote_on', same(list(line('const NBQ_REMOTE_KEYS='), /=\[([^\]]*)\]/), on));
  T('③a 后台「开放新功能」清单 = 登记的 remote_on', same([...((adm.match(/const RSW_ON=\[(.*?)\]\];/s) || [, ''])[1]).matchAll(/\['(on_[a-z0-9_]+)','/g)].map(m => m[1]), on));
  T('③a 用了 nbqRemoteOn 的开关 = 登记的 remote_on', same([...ALL.matchAll(/^const (NBQ_[A-Z0-9_]+_ON)=.*nbqRemoteOn\('\1'\)/gm)].map(m => 'on_' + m[1].slice(4, -3).toLowerCase()), on)); }
// ③ 后台「前台功能」清单（ADR 0017）：必须等于登记的开关（登记 = 可被远程关），键名 = off_<去前后缀小写>
{ const adm = rd('src/admin/script/0365-真数据_开关.js'), ff = (adm.match(/const RSW_FF=\[(.*?)\];/s) || [, ''])[1], items = (adm.match(/const RSW_ITEMS=\[(.*?)\]\];/s) || [, ''])[1];
  const ks = [...ff.matchAll(/\['(off_[a-z0-9_]+)','/g)].map(m => m[1]);   // 只扫 RSW_FF 一段：流程闸门开关在 RSW_ITEMS，不是前台功能
  // server_switches：没有对应前台开关、只由服务端拦的子开关（方案 §8.3 看球分项止血）
  const ss = C.server_switches || [], mig = fs.readdirSync(path.join(DIR, 'server/migrations')).map(f => rd('server/migrations/' + f)).join('\n');
  T('③ 后台「前台功能」清单 = 登记的开关 + 服务端子开关', ks.length > 0 && same(ks, [...Object.keys(C.flags).map(n => 'off_' + n.replace(/^NBQ_/, '').replace(/_ON$/, '').toLowerCase()), ...ss]), ks);
  for (const k of ss) T(`③ 服务端子开关 ${k} 在迁移里有真实拦截`, new RegExp(`key (=|in \\()[^)]*'${k}'`).test(mig));
  // ③b 流程闸门开关（ADR 0016 修订 2）：off_release_hold 只给流程工具读。后台能开关它、接口放行这种键名、前台不会因它关掉任何功能、手册写了怎么用
  const ps = C.process_switches || [];
  T('③b 登记了流程闸门开关 off_release_hold', same(ps, ['off_release_hold']), ps);
  for (const k of ps) {
    T(`③b ${k} 在后台 RSW_ITEMS 里（所有者能开关）、不在前台功能清单里`, items.includes(`'${k}'`) && !ks.includes(k));
    T(`③b ${k} 符合后台接口与库允许的 off_* 键名`, /^off_[a-z0-9_]{1,40}$/.test(k) && rd('server/admin/api.mjs').includes('off_[a-z0-9_]{1,40}'));
    T(`③b 前台开着 ${k} 也不会远程关掉任何已登记功能`, (() => { const src = ['const NBQ_OFF=', 'const nbqOffKey=', 'const nbqFF=', 'const nbqOffPick='].map(p => ALL.split('\n').find(l => l.startsWith(p))).join('\n');
      const c = vm.runInNewContext(src.replace(/^const NBQ_OFF=.*$/m, 'const NBQ_OFF=' + JSON.stringify([k])) + ';({nbqFF})', {}); return Object.keys(C.flags).every(f => c.nbqFF(f, true) === true) })());
    T(`③b 手册 §6 写明 ${k}、标签「发布暂停」的开 / 关命令、热修怎么放行`, MANUAL.includes(k) && /NBQ_HOLD_OVERRIDE/.test(MANUAL) && /issues\/65\/labels -f 'labels\[\]=发布暂停'/.test(MANUAL) && /-X DELETE 'repos\/MoonIronStar\/nanbanqiu\/issues\/65\/labels\/发布暂停'/.test(MANUAL));
  }
  T('③b 流程闸门读取脚本存在，pr_merge / pre-push / handoff_check 三处都接了', ['tools/pr_merge.sh', '.githooks/pre-push', 'tools/handoff_check.sh'].every(f => rd(f).includes('tools/lib/release_hold.mjs')) && /^GATE="[^"]*\btools\/lib\/release_hold\.mjs/m.test(rd('tools/pr_merge.sh'))); }
for (const k of new Set([...declared, ...Object.keys(flags)])) T(`① 开关 ${k} 已登记`, k in C.flags, k);
for (const [k, v] of Object.entries(C.flags)) T(`① 开关 ${k} 正式站默认 ${v ? '开' : '关'}（改默认值要同时改登记表并写明所有者决定；求值不出来也算红）`, flags[k] === v, flags[k]);
// ①b 开关是债（#1166 第 6 条）：每个开关写明负责人、复查日、删除条件；删开关时一并删登记（到期提醒见 tools/weekly_metrics.mjs flagDue）
const FM = C.flag_meta || {};
for (const k of Object.keys(C.flags)) { const m = FM[k] || {}; T(`①b 开关 ${k} 写了负责人（GitHub 账号）、复查日（YYYY-MM-DD）、删除条件`, /^[A-Za-z0-9-]+$/.test(m.owner || '') && /^\d{4}-\d{2}-\d{2}$/.test(m.review_by || '') && !isNaN(Date.parse(m.review_by)) && String(m.remove_when || '').trim().length >= 4, m) }
for (const k of Object.keys(FM)) T(`①b flag_meta 的 ${k} 是登记过的开关（删开关要连登记一起删）`, k in C.flags, k);
const adminKeys = (rd('server/admin/api.mjs').match(/\[('register_paused'[^\]]*)\]\.includes\(b\.key\)/) || [, ''])[1].match(/\w+/g) || [];
T('① 后台允许的止血开关 = 登记 = 手册 §6 所列', same(adminKeys, C.switches) && C.switches.every(k => MANUAL.includes(k)), adminKeys);
for (const k of C.switches) T(`① 止血开关 ${k} 在前台或接口里有真实拦截`, HANDLER.includes(k) || ALL.includes(k) || rd('src/shared/script/0490-Supabase登录.js').includes(k));

// ② 接口只增不减 + 推送载荷兼容
const routes = [...HANDLER.matchAll(/'(GET|POST|PUT|PATCH|DELETE) (\/api\/[^']*)'/g)].map(m => m[1] + ' ' + m[2]);
for (const r of C.api_routes) T(`② 前台接口 ${r} 仍在（删除/改名要走新路径，ADR 0013）`, routes.includes(r));
T('② 接口清单能读出来（防正则失效）', routes.length >= C.api_routes.length && C.api_routes.length > 50, routes.length);
const O = 'https://nanbanqiu.app';
function makeSW(keys = []) {
  const L = {}, shown = [], opened = [], dels = [], st = { skip: 0, claim: 0 };
  const self = { addEventListener: (t, f) => { L[t] = f }, location: { origin: O }, skipWaiting: () => { st.skip++ }, clients: { claim: () => { st.claim++ } }, registration: { showNotification: async (t, o) => { shown.push([t, o]) } } };
  const ctx = { self, URL, Response, Promise, console, setTimeout, fetch: async () => new Response('x'), caches: { open: async () => ({ add: async () => { }, put: async () => { } }), keys: async () => keys, delete: async k => { dels.push(k); return true }, match: async () => undefined },
    clients: { matchAll: async () => [], openWindow: async u => { opened.push(u) } } };
  vm.runInNewContext(SW, ctx);
  const run = async (t, ev) => { let p; L[t]({ ...ev, waitUntil: x => { p = x } }); await p };
  return { run, shown, opened, dels, st };
}
{ const mk = d => ({ data: { json: () => { if (d === 'bad') throw new Error('x'); return d }, text: () => 'raw' } });
  for (const [n, d] of [['老格式（字段在最外层）', { title: 'T', body: 'B', kind: 'approved', notif_id: 5, url: '/g/7Kq2' }], ['新格式（字段在 data 里）', { title: 'T', data: { kind: 'soon', notif_id: 6, url: '/g/7Kq2' } }], ['带未知新字段', { title: 'T', future_field: { a: 1 }, kind: 'x_new_kind' }], ['空对象', {}], ['乱码（json 解析失败）', 'bad']]) {
    const s = makeSW(); let err = null; try { await s.run('push', mk(d)) } catch (e) { err = e }
    T(`② 推送载荷「${n}」：不抛错且弹出一条通知`, !err && s.shown.length === 1, String(err)); }
  const s0 = makeSW(); await s0.run('push', { data: null }); T('② 推送载荷「没有 data」也弹通知', s0.shown.length === 1);
  const s = makeSW(); await s.run('notificationclick', { notification: { close() { }, data: { url: 'https://evil.example/x', kind: 'soon', notif_id: 9 } } });
  T('② 通知里带外站链接：只会打开本站页面', s.opened.length === 1 && s.opened[0].startsWith(O + '/') && !s.opened[0].includes('evil'), s.opened);
  const s2 = makeSW(); await s2.run('notificationclick', { notification: { close() { }, data: { url: '/g/7Kq2#/chat', kind: 'soon', notif_id: 9 } } });
  T('② 点通知：追加 n / k，保留 # 路由', /^https:\/\/nanbanqiu\.app\/g\/7Kq2\?n=9&k=soon#\/chat$/.test(s2.opened[0]), s2.opened); }

// ③ 回滚 / 更新通道
const site = await import(pathToFileURL(path.join(DIR, 'tools/site.mjs')).href);
const blocks = Object.fromEntries(site.HEADERS.trim().split(/\n\s*\n/).map(b => { const l = b.split('\n'); return [l[0].trim(), l.slice(1).map(x => x.trim())] }));
T('③ _headers：全站 no-cache（页面每次打开都向网络核对）', (blocks['/*'] || []).includes('Cache-Control: no-cache'), blocks['/*']);
T('③ _headers：/sw.js no-cache + Service-Worker-Allowed（修复通道不能被缓存卡死）', (blocks['/sw.js'] || []).includes('Cache-Control: no-cache') && (blocks['/sw.js'] || []).includes('Service-Worker-Allowed: /'), blocks['/sw.js']);
T('③ _headers：只有 /vendor/* 允许长缓存（build.json / version.json / 页面不许）', Object.entries(blocks).every(([p, l]) => p === '/vendor/*' || !l.some(x => /max-age|immutable|s-maxage/i.test(x))), blocks);
T('③ 构建号：两个整页都打 nbq-build 戳，且与 sw.js 缓存的整页是同一组', same(site.BUILD_PAGES, ['pwa.html', 'web.html']) && same(SW.match(/const PAGES = \[([^\]]*)\]/)[1].match(/\/[\w.]+/g), site.BUILD_PAGES.map(x => '/' + x)));
T('③ stampBuild：有构建号才打戳，没有就原样', site.stampBuild('<head>x', '1-ab').includes('<meta name="nbq-build" content="1-ab">') && site.stampBuild('<head>x', '') === '<head>x');
{ let git = true; try { execFileSync('git', ['rev-parse', '--git-dir'], { cwd: DIR, stdio: 'ignore' }) } catch { git = false }
  const id = site.buildId(); T('③ 构建号格式「提交秒-短sha」（在 git 里必须取得到）', git ? /^\d{9,11}-[0-9a-f]{7,}$/.test(id) : id === '', id); }
{ const s = makeSW(['nbq-v1', 'other']); const V = SW.match(/const VERSION = '([^']+)'/)[1]; s.dels.length = 0; const s2 = makeSW([V, 'nbq-v1', 'other']);
  await s2.run('install', {}); await s2.run('activate', {});
  T('③ SW：安装即 skipWaiting、激活即 claim；只清掉名字不等于当前版本的缓存', s2.st.skip === 1 && s2.st.claim === 1 && same(s2.dels, ['nbq-v1', 'other']) && !s2.dels.includes(V), [s2.st, s2.dels]); }
// ③ 自毁 SW（#509）：应急用的 docs/应急/sw_selfdestruct.js 在假 SW 环境里清光缓存、注销、不碰存储、不会无限刷新
{ const SD = rd('docs/应急/sw_selfdestruct.js'), mkSD = keys => { const L = {}, st = { skip: 0, unreg: 0, nav: [], dels: [] };
    const self = { addEventListener: (t, f) => { L[t] = f }, skipWaiting: () => { st.skip++ }, registration: { unregister: async () => { st.unreg++; return true } },
      clients: { matchAll: async () => [{ url: O + '/pwa.html', navigate: async u => { st.nav.push(u) } }] } };
    vm.runInNewContext(SD, { self, Promise, caches: { keys: async () => keys, delete: async k => { st.dels.push(k); return true } } });
    const run = async t => { let p; L[t]({ waitUntil: x => { p = x } }); await p }; return { L, st, run } };
  const a = mkSD(['nbq-v8', 'other', 'x']); await a.run('install'); await a.run('activate');
  T('③ 自毁 SW：安装即 skipWaiting；激活清光全部缓存（不留任何一个）并注销自己', a.st.skip === 1 && same(a.st.dels, ['nbq-v8', 'other', 'x']) && a.st.unreg === 1, a.st);
  T('③ 自毁 SW：清掉缓存的这一次刷新页面（用户无需手动操作）', same(a.st.nav, [O + '/pwa.html']), a.st.nav);
  const b = mkSD([]); await b.run('install'); await b.run('activate');
  T('③ 自毁 SW：没有缓存可清（第二次注册）只注销、不刷新 = 不会无限刷新', b.st.unreg === 1 && b.st.nav.length === 0, b.st);
  T('③ 自毁 SW：不拦截请求（没有 fetch / push 监听）', !('fetch' in a.L) && !('push' in a.L), Object.keys(a.L));
  T('③ 自毁 SW：不碰 localStorage / sessionStorage / IndexedDB（登录不丢）', !/localStorage|sessionStorage|indexedDB/.test(SD.replace(/\/\*[\s\S]*?\*\//g, ''))); }
T('③ 手册 §6：写明自毁 SW 触发条件与步骤（#509）', /自毁 SW/.test(MANUAL) && /docs\/应急\/sw_selfdestruct\.js/.test(MANUAL));
T('③ 手册 §6：回滚后先暂停合并（开着自动部署，下一次 push main 会盖掉回滚，11-20 演练已证实）', /回滚后先暂停合并/.test(MANUAL));

// ④ 状态与版本解耦
const keys = new Set([...ALL.matchAll(/(?:localStorage|sessionStorage)\.(?:get|set|remove)Item\('(nbq_[a-z0-9_]+)'/g)].map(m => m[1]));
for (const m of ALL.matchAll(/(?:[A-Z_]*KEY[A-Z_]*|[A-Z_]*_K|\bK)\s*=\s*'(nbq_[a-z0-9_]+)'/g)) keys.add(m[1]);
for (const k of keys) T(`④ 存储键 ${k} 已登记（新增键先登记并写明旧版本怎么办）`, C.storage_known.includes(k) || C.storage_protected.includes(k), k);
for (const k of C.storage_protected) T(`④ 受保护存储键 ${k} 仍在源码里（改名 = 全员掉登录 / 交接）`, ALL.includes("'" + k + "'") || ALL.includes('"' + k + '"'));
T('④ 全站不出现 localStorage / sessionStorage .clear() / deleteDatabase', ![ALL, SW].some(s => /(?:local|session)Storage\.clear\(|indexedDB\.deleteDatabase/.test(s)));
{ const mf = JSON.parse(rd('manifest.webmanifest')); T('④ manifest 默认版：id 与 scope 冻结为 "/"', mf.id === '/' && mf.scope === '/', [mf.id, mf.scope]);
  const { cityManifest } = await import(pathToFileURL(path.join(DIR, 'server/routes.mjs')).href);
  for (const [slug, zh] of [['melbourne', '墨尔本'], ['sydney', '悉尼']]) { const m = JSON.parse(cityManifest(rd('manifest.webmanifest'), { slug, name_zh: zh })); T(`④ manifest ${slug}：id / scope = /${slug}/（改了 = 已安装用户当成另一个应用）`, m.id === `/${slug}/` && m.scope === `/${slug}/` && m.start_url === `/${slug}/?source=pwa`, m) } }
{ const src = rd('src/shared/script/0490-Supabase登录.js'), pure = src.slice(0, src.indexOf('/* ---- 页面接线')); const ctx = vm.createContext({ JSON, String, Math, Date, Promise, Object }); vm.runInContext(pure + '\n;globalThis.__x={sbAuthMake}', ctx);
  const NOW = 1_800_000_000, CFG = { url: 'https://abc.supabase.co', key: 'k' };
  const env = (stored, reply) => { const mem = { nbq_sb: stored }, calls = []; const fetch = async (u, o) => { calls.push(u); const r = reply || { s: 500, d: {} }; return { ok: r.s < 300, status: r.s, json: async () => r.d } };
    return { A: ctx.__x.sbAuthMake(CFG, { fetch, now: () => NOW * 1000, store: { get: k => mem[k] ?? null, set: (k, v) => { mem[k] = v }, del: k => { delete mem[k] } } }), mem, calls } };
  const S = (o = {}) => JSON.stringify({ access_token: 'AT', refresh_token: 'RT', expires_at: NOW + 3600, uid: 'u1', phone: '614', ...o });
  let e = env(S()); T('④ 登录态：最早格式（5 个字段）能读，不发请求', (await e.A.fresh()).uid === 'u1' && e.calls.length === 0);
  e = env(S({ future_field: { a: 1 }, schema: 9 })); const before = e.mem.nbq_sb; T('④ 登录态：带未知新字段不掉登录、不改写存储', (await e.A.fresh()).uid === 'u1' && e.mem.nbq_sb === before);
  e = env(S({ expires_at: NOW + 10, future_field: 1, own: true }), { s: 200, d: { access_token: 'AT2', refresh_token: 'RT2', expires_in: 3600, user: { id: 'u1', phone: '614' } } }); const r = await e.A.fresh();
  T('④ 登录态：快过期 + 带新字段 → 仍能续期，保留 uid、own 标记、换到新令牌', r && r.uid === 'u1' && r.access_token === 'AT2' && r.own === true && e.calls[0] === '/api/session/refresh', [r, e.calls]);
  e = env(S({ expires_at: NOW + 10 })); T('④ 登录态：续期时服务端 5xx 不清登录', (await e.A.fresh()) !== null && !!e.mem.nbq_sb);
  for (const h of JSON.parse(rd('tests/spec/storage_history.json')).samples.filter(h => h.key === 'nbq_sb')) { e = env(JSON.stringify({ ...h.value, expires_at: NOW + 3600 })); const r = await e.A.fresh(); T(`④ 历史夹具 nbq_sb「${h.name}」读成已登录态、不发请求、不改写存储`, r && r.uid === h.value.uid && e.calls.length === 0, r) }
  T('④ 历史夹具齐全：nbq_sb / nbq_ho / nbq_snap 各至少一条（只增不删；浏览器端读入见 frontend/upgrade_chain）', C.storage_protected.every(k => JSON.parse(rd('tests/spec/storage_history.json')).samples.some(h => h.key === k && h.value)));
  e = env('{坏掉的存储'); T('④ 登录态：存储被写坏不抛错、视为未登录', e.A.session() === null && (await e.A.fresh()) === null); }

// ⑤ 可观察
const alertKeys = [...new Set([...(MANUAL.split('## 3.')[0].matchAll(/^###\s+2\.\d+.*$/gm))].flatMap(m => [...m[0].matchAll(/（([a-z_]+)）/g)].map(x => x[1])))];
const SERVER = ['server', 'notify-worker', 'worker'].filter(d => fs.existsSync(path.join(DIR, d))).flatMap(d => { const w = x => fs.readdirSync(path.join(DIR, x), { withFileTypes: true }).flatMap(e => e.isDirectory() ? (e.name === 'node_modules' ? [] : w(path.join(x, e.name))) : [path.join(x, e.name)]); return w(d) }).filter(f => /\.(mjs|js|sql)$/.test(f)).map(f => rd(f)).join('\n') + readSchema(DIR);
T('⑤ 手册 §2 的报警键能读出来（防正则失效）', alertKeys.length >= 10, alertKeys);
for (const k of alertKeys) T(`⑤ 手册里的报警键 ${k} 在服务端 / 库里真实存在（防手册与代码漂移）`, SERVER.includes(k));
{ const body = (fs.readFileSync(path.join(DIR, 'tools/site.mjs'), 'utf8').match(/version\.json'\), JSON\.stringify\(\{([^}]*)\}/) || [, ''])[1];
  T('⑤ version.json 含 sha / schema / migrations / built（线上核对版本用）', ['sha', 'schema', 'migrations', 'built'].every(k => new RegExp('\\b' + k + '\\b').test(body)), body); }

// ⑥ 发布标记（#514 T3）：smoke.yml 冒烟通过后在 main 打 deploy-<日期>-<7位提交号>；只在 push 且成功时、同提交不重复、仅该 job 有写权限
{ const y = rd('.github/workflows/smoke.yml'), st = y.slice(y.indexOf('打发布标记'), y.indexOf('\n  backup:'));   // 只看 smoke job；后面的 backup job（每日备份，11-22）是另一个 job
  T('⑥ 发布标记步骤：仅 push 且 success() 才跑', /if: github\.event_name == 'push' && success\(\)/.test(st));
  T('⑥ 发布标记：同提交已有标记就跳过（ls-remote）', /ls-remote --tags origin/.test(st) && /deploy-\*-\$short/.test(st));
  T('⑥ 发布标记名 deploy-<UTC日期>-<7位提交号>', /tag="deploy-\$\(date -u \+%Y%m%d\)-\$short"/.test(st) && /short=\$\{GITHUB_SHA::7\}/.test(st));
  T('⑥ 标记是最后一步（冒烟失败时不会走到）', !/\n      - name:/.test(st.slice(st.indexOf('\n', 0) + 1)));
  const sm = y.slice(y.indexOf('\n  smoke:'), y.indexOf('\n  backup:')), rv = y.slice(y.indexOf('\n  revert-draft:'), y.indexOf('\n  stale-alert:'));
  T('⑥ 全局权限仍是只读，只有 smoke（打标记）和 revert-draft（推回退分支，#1912 第 7 项）给 contents: write', /^permissions:\n  contents: read/m.test(y) && (y.match(/contents: write/g) || []).length === 2 && /contents: write/.test(sm) && /contents: write/.test(rv)); }

// ⑦ 线上没更新就报警（#1398 ③）：push 冒烟红且线上 ≠ 本次提交 → 固定标题 Issue 留言 @ 所有者；连续两次同一线上版本 = 事故
{ const y = rd('.github/workflows/smoke.yml'), j = y.slice(y.indexOf('\n  stale-alert:'));
  T('⑦ stale-alert 存在且依赖 smoke、smoke 红了才跑（push 或手动填 sha）', j.length > 20 && /needs: smoke/.test(j) && /always\(\) && needs\.smoke\.result == 'failure' && \(github\.event_name == 'push' \|\| inputs\.sha != ''\)/.test(j));
  T('⑦ smoke job 把线上版本交出来（outputs.live ← steps.smoke）', /live: \$\{\{ steps\.smoke\.outputs\.live \}\}/.test(y) && /id: smoke/.test(y));
  T('⑦ smoke_prod 把读到的线上版本写进 GITHUB_OUTPUT', /GITHUB_OUTPUT[^\n]*live=/.test(rd('tools/smoke_prod.mjs')));
  T('⑦ 只带 issues: write、不检出代码', /issues: write/.test(j) && !/actions\/checkout/.test(j) && !/contents: write/.test(j));
  T('⑦ 固定标题 + @ 所有者 + 线上已是本次提交就不报', /title="线上版本没跟上 main"/.test(j) && /@%s/.test(j) && /OWNER: SMG562/.test(j) && /case "\$live" in "\$want"\*\)[^\n]*exit 0/.test(j));
  T('⑦ 连续两次同一线上版本 → 事故', /\[ "\$prev" = "\$\{live:0:7\}" \] && tag="🚨 事故/.test(j) && /nbq-stale:%s/.test(j));
  T('⑦ 外部输入只经 env 进 shell（不在 run 里直接展开 inputs）', !/run:[^]*\$\{\{ inputs\./.test(j)); }

if (process.env.NBQ_SNAPSHOT) console.log(JSON.stringify({ flags, storage: [...keys].sort(), api_routes: [...new Set(routes)].sort() }, null, 1));
console.log(`release_safety: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
