// 前后端接口契约守卫（不连数据库，几十毫秒）：四条边必须对得上——
//   ① 前台每个 net.get/post/put/patch/del('/api/…') 调用，都能匹配后端 handler.mjs 里的一条路由（方法 + 路径）
//   ② 后台每个 admApi('GET|POST','/…') 调用，都能匹配 server/admin/api.mjs 的 ROUTES；ROUTES 里的每条（除公开的 3 条）都有页面在用
//   ③ 后端每条路由都写进了规格 tests/spec/api_spec.md（规格里有、后端没有的只许减少，不许增加：基线在下面 SPEC_ONLY）
//   ④ 不经过 act()（登录 + 事务 + 限流）的写接口只许是下面登记过的；新增写接口默认必须走 act
// 动路由 / 前台调用 / 规格时，这里红了就是契约漂移：先补齐另一边，再改基线（基线只能删不能加）。
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = process.argv[2] || process.env.NBQ_DIR || path.join(HERE, '..', '..');
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 900) : '')) };
const rd = f => fs.readFileSync(path.join(DIR, f), 'utf8');
const walk = (d, o = []) => { for (const f of fs.readdirSync(path.join(DIR, d), { withFileTypes: true })) { const p = d + '/' + f.name; f.isDirectory() ? walk(p, o) : o.push(p) } return o };
const norm = s => s.replace(/:[A-Za-z_]+|\{[^}]*\}|<[^>]*>/g, ':x').replace(/\?.*$/, '').replace(/\/+$/, '');

// 已登记：规格里写了、后端还没有这条路由 = 计划项（#699 清账：登录 3 条改为 Supabase 提供、照片 2 条旧写法已改正，不在此列）。只许删，不许加；每条写明原因
const SPEC_ONLY_WHY = {
  'GET /api/me/export': '计划：下载我的数据，库函数 api_export_me 待做（规格 §0.7 隐私）',
  'GET /api/cities': '计划：已开放城市列表，现在城市走后台 / 前台配置（规格 §0）',
  'POST /api/games/:x/unfilled': '计划：「还缺人」卡片，现在前台直接走 api_game_edit / 顺延（规格 §4）',
  'PATCH /api/series/:x': '计划：停止每周发布，系列球局暂无前台入口（规格 §4）',
  'GET /api/players/:x/card': '计划：球员卡现由 GET /api/players/:id 与 /no/:no 提供，/p/:member_no 分享页另议（规格 §9）',
  'GET /api/players/:x/invite-state': '计划：球员卡邀约按钮状态，现在前台自己算（规格 §9）',
  'POST /api/venues/suggest': '计划：球场建议，球场页第二批决定「未上线」（规格 §9）',
  'POST /api/venues/:x/reviews': '计划：球场评价，同上（规格 §9）',
};
const SPEC_ONLY = new Set(Object.keys(SPEC_ONLY_WHY));
// 已登记：不走 act() 的写接口（各自有登录 / 来源校验，见各行原因）。新增写接口不要加在这里，用 act
const NO_ACT = new Set([
  'POST /api/session/handoff/check', 'POST /api/session/redeem', 'POST /api/session/refresh', 'POST /api/session/logout',   // 登录交接：自己验令牌 / 本人
  'POST /api/client-errors', 'POST /api/events', 'POST /api/city-waitlist',                                                  // 匿名上报：自带限流 / 只写不读
  'POST /api/me/register',                                                                                                    // 注册：先验登录手机号，库里还没有用户行
  'DELETE /api/sideline/posts/:id',                                                                                          // 内部包了 act，要先取照片键
  'PUT /api/sideline/photos/:name', 'PUT /api/sideline/photos/:uid/:name',                                                   // 照片上传：photoPut 里自己验登录与大小
]);

// ---- 后端路由 ----
const hand = rd('server/api/handler.mjs'), lines = hand.split('\n');
const BE = [...hand.matchAll(/^\s*'((?:GET|POST|PUT|PATCH|DELETE) \/api[^']*)':/gm)].map(m => m[1]);
const beNorm = new Set(BE.map(norm));
const matches = (method, p) => BE.some(k => { const [m, pt] = k.split(' '); if (m !== method) return false;
  const a = pt.split('/'), b = p.split('/'); return a.length === b.length && a.every((s, i) => s.startsWith(':') || s === ':x' || b[i] === ':x' || s === b[i]) });
T(`后端路由表解析到 ${BE.length} 条`, BE.length >= 90, BE.length);

// ---- ① 前台调用 → 后端 ----
// 范围：net./n. 加字面量开头的调用 + 直接 fetch('/api/…') / sendBeacon('/api/…')（方法看附近的 method:，没写 = GET，sendBeacon = POST）；变量拼的路径不在内（漏报，不会误报）
// 取调用的第一个参数：按引号 / 反引号 / + 拼接读到顶层逗号或右括号为止；非字面量部分（变量、函数调用）换成 :x
function firstArg(t, i) { let o = '', d = 0;
  for (; i < t.length; i++) { const c = t[i];
    if (c === "'" || c === '"') { const j = t.indexOf(c, i + 1); o += t.slice(i + 1, j); i = j; continue }
    if (c === '`') { let j = i + 1; while (t[j] !== '`') j++; o += t.slice(i + 1, j).replace(/\$\{[^}]*\}/g, ':x'); i = j; continue }
    if (c === '(' || c === '[') { d++; continue } if (c === ')' || c === ']') { if (!d) break; d--; continue }
    if (c === ',' && !d) break;
    if (c === '+' || /\s/.test(c)) continue;
    if (d === 0 && /[\w$.]/.test(c)) { if (!o.endsWith(':x')) o += ':x'; while (/[\w$.]/.test(t[i + 1] || '')) i++ } }
  return o }
const VERB = { get: 'GET', post: 'POST', put: 'PUT', patch: 'PATCH', del: 'DELETE', delete: 'DELETE' };
const front = new Map();
for (const f of walk('src').filter(f => /\.js$/.test(f) && !f.startsWith('src/admin/')))
  for (const m of rd(f).matchAll(/\b(?:net|n)\.(get|post|put|patch|del|delete)\(\s*(?=['"`]\/api)/g)) {
    const p = norm(firstArg(rd(f), m.index + m[0].length)), k = VERB[m[1]] + ' ' + p; (front.get(k) || front.set(k, new Set()).get(k)).add(path.basename(f)) }
for (const f of walk('src').filter(f => /\.js$/.test(f) && !f.startsWith('src/admin/'))) { const t = rd(f);
  for (const m of t.matchAll(/\b(fetch|sendBeacon)\(\s*(?=['"`]\/api)/g)) { const p = norm(firstArg(t, m.index + m[0].length)), mm = m[1] === 'sendBeacon' ? 'POST' : ((t.slice(m.index, m.index + 260).match(/method:\s*['"](\w+)['"]/) || [])[1] || 'GET').toUpperCase(), k = mm + ' ' + p;
    (front.get(k) || front.set(k, new Set()).get(k)).add(path.basename(f)) } }
T(`前台解析到 ${front.size} 种接口调用（含直接 fetch / sendBeacon）`, front.size >= 36 && ["GET /api/switches", "POST /api/events", "DELETE /api/push/subscriptions", "POST /api/city-waitlist", "POST /api/client-errors"].every(k => front.has(k)), ["GET /api/switches", "POST /api/events", "DELETE /api/push/subscriptions", "POST /api/city-waitlist", "POST /api/client-errors"].filter(k => !front.has(k)));
const bad = [...front.keys()].filter(k => { const [m, p] = k.split(' '); return !matches(m, p) });
T('前台调用的每个接口，后端都有对应路由（方法 + 路径）', !bad.length, bad.map(k => [k, [...front.get(k)]]));

// ---- ② 后台调用 ↔ ROUTES ----
const adm = rd('server/admin/api.mjs'), AR = [...adm.matchAll(/^\s*'((?:GET|POST) \/admin\/api\/[^']*)':/gm)].map(m => m[1]);
T(`后台 ROUTES 解析到 ${AR.length} 条`, AR.length >= 50, AR.length);
const sideFiles = walk('src/admin').filter(f => /\.js$/.test(f)), side = sideFiles.map(rd).join('\n');
const called = new Set([...side.matchAll(/admApi\(\s*['"](GET|POST)['"]\s*,\s*['"`]([^'"`?$]*)['"`]?/g)].filter(m => m[2] !== '/sideline/').map(m => m[1] + ' /admin/api' + m[2].replace(/\/$/, '')));
for (const m of side.matchAll(/\bscPost\(\s*'([^']+)'/g)) called.add('POST /admin/api/sideline/' + m[1]);   // 场边配置页的包装函数：scPost('config/set', …) = POST /sideline/config/set
T('后台页面调用的每个接口，ROUTES 里都有', [...called].every(k => AR.includes(k)), [...called].filter(k => !AR.includes(k)));
const used = k => { const p = k.split(' ')[1], tail = p.replace('/admin/api', ''); return called.has(k) || side.includes(p) || side.includes("'" + tail) || side.includes('`' + tail) };
const unused = AR.filter(k => !/\/(health|login|logout)$/.test(k) && !used(k));
// 后端已有、页面还没接（只许删不许加）。例外 #1006：看球内容页是方案 §9 的 PR #9，接口按计划先合；#9 合并时这 4 条必须删（下一条检查会拦）
const UNUSED_OK = new Set(['GET /admin/api/watch/content', 'POST /admin/api/watch/content/save', 'POST /admin/api/watch/content/publish', 'POST /admin/api/watch/content/rollback']);
T('ROUTES 里每条路由都有页面在用（登记过的除外）', unused.every(k => UNUSED_OK.has(k)), unused.filter(k => !UNUSED_OK.has(k)));
T('UNUSED_OK 里的项目没过期（页面接上后要从名单删掉）', [...UNUSED_OK].every(k => unused.includes(k)), [...UNUSED_OK].filter(k => !unused.includes(k)));

// ---- ③ 规格 ----
const spec = rd('tests/spec/api_spec.md');
const specSet = new Set([...spec.matchAll(/\b(GET|POST|PUT|PATCH|DELETE) (\/api\/[A-Za-z0-9_\/:{}\-<>]*)/g)].map(m => m[1] + ' ' + norm(m[2])));
const notInSpec = [...beNorm].filter(k => !specSet.has(k));
T('后端每条前台路由都写进了规格 api_spec.md', !notInSpec.length, notInSpec);
const specOnly = [...specSet].filter(k => !beNorm.has(k) && !k.includes('<'));
T('规格里有、后端没有的路由不再增加（SPEC_ONLY 只许删）', specOnly.every(k => SPEC_ONLY.has(k)), specOnly.filter(k => !SPEC_ONLY.has(k)));
T('SPEC_ONLY 没有过期项（已实现或已从规格删掉的要从名单删）', [...SPEC_ONLY].every(k => specOnly.includes(k)), [...SPEC_ONLY].filter(k => !specOnly.includes(k)));

// ---- ④ 写接口必须走 act ----
const writes = BE.filter(k => !k.startsWith('GET '));
const lineOf = k => lines.findIndex(l => l.trimStart().startsWith("'" + k + "'"));
const notAct = writes.filter(k => !/\bact\(req/.test(lines[lineOf(k)] || ''));
T('不走 act() 的写接口都已登记（新增写接口必须走 act：登录、事务、限流、错误码映射）', notAct.every(k => NO_ACT.has(k)), notAct.filter(k => !NO_ACT.has(k)));
T('NO_ACT 没有过期项', [...NO_ACT].every(k => notAct.includes(k)), [...NO_ACT].filter(k => !notAct.includes(k)));
const startOf = i => { let j = i + 1; while (j < lines.length && !/^  '(GET|POST|PUT|PATCH|DELETE) \/api/.test(lines[j])) j++; return lines.slice(i, j).join('\n') };   // 一条路由占的行
const IDEM = writes.filter(k => /\bidem:\s*'/.test(startOf(lineOf(k))));
T('带 Idempotency-Key 的只有规格 §0.2 写的 6 个接口（发局 / 发消息 / 场边发帖 / 场边回复 / 手帐写一条 / 手帐写体会）', IDEM.sort().join() === ['POST /api/games', 'POST /api/growth', 'POST /api/growth/insight', 'POST /api/sideline/posts', 'POST /api/sideline/posts/:id/replies', 'POST /api/threads/:id/messages'].sort().join(), IDEM);

// ---- ⑤ 后端会返回的错误码都在规格 §1 ----
const sec1 = spec.slice(spec.indexOf('## 1. 错误码'), spec.indexOf('\n## 2.')), specCodes = new Set([...sec1.matchAll(/^\| ([a-z_0-9 \/]+) \|/gm)].flatMap(m => m[1].split('/').map(x => x.trim())));
const beCodes = [...new Set([...hand.matchAll(/error:\s*'([a-z_0-9]+)'/g)].map(m => m[1]))];
T(`handler.mjs 里返回的 ${beCodes.length} 种错误码都写进了规格 §1（前台不认识的码走通用提示，ADR 0013 第 3 条）`, beCodes.every(x => specCodes.has(x)), beCodes.filter(x => !specCodes.has(x)));
console.log(`api_contract: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
