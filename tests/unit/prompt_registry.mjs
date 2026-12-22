// 提示登记表 + 守卫（T5 #1429 后半；方案 §13 I3）：自动 / 被动出现的提示先在 tests/spec/prompts.json 登记，再写代码。
//   ① 登记表本身：字段齐、级别 / 种类合法、id 不重复、2 级 = 系统权限、hooks 里的原文在对应文件里真的有（代码改了登记没跟上就红）。
//   ② 棘轮：auto_sheet 的打开函数（opener）在 setTimeout 回调里被调用的次数，每个文件只减不增，名单外的文件一次都不许。
//      要新加「定时器里自动弹」：先登记，T6（#1430）以后走协调器 nbqPromptTake，不在这里加数字。
//   查不到什么：不在登记表里的打开函数（openSheet 直接弹）、Promise / await 之后直接弹（那个归 static/late_open_guard）。正反例自检在前。
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), DIR = path.resolve(process.argv[2] || process.env.NBQ_DIR || path.join(HERE, '..', '..'));
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x).slice(0, 800))); };
const BASE = {   // 12-15 现状：文件 → setTimeout 里调登记过的 opener 的次数（T6 每接一片就把数字降下来）
  'src/pwa/script/0264-旅程接线.js': 2,           // 提醒 v2：启动 5 秒后看一眼、读到最新数据前 3 秒重试；打开前已走 nbqPromptTake（jn_install / push_auto）
  'src/pwa/script/0120-渲染.js': 1,              // 发现页 300 毫秒问定位
  'src/shared/script/0496-推送引导.js': 2,       // 启动后 5 秒、N3 关时 15 秒重试
  'src/shared/script/0495-接口调用.js': 2,       // 验证码登录、新建账号后 600 毫秒
  'src/shared/script/0490-Supabase登录.js': 1,   // 交接登录后
  'src/shared/script/0430-点通知去哪.js': 1,     // 账号状态阻断 250 毫秒
  'src/pwa/script/0280-环境_演示.js': 1,         // 演示链接 ?demo=acct（不是线上路径）
  'src/web/script/0280-演示.js': 1,              // 同上，电脑端
};
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1');
// 字符串里的内容换成空格（引号留着），提到函数名的文案不算
const blank = a => { let o = ''; const st = [];   // 字符串里的字换成空格；模板串里的 ${…} 当代码看（否则里面的引号会把后面全错位，T6 推送片时踩到）
  for (let i = 0; i < a.length; i++) { const c = a[i], q = st[st.length - 1];
    if (q && q.length === 1 && q !== '{') { if (c === '\\') { o += '  '; i++ } else if (q === '`' && c === '$' && a[i + 1] === '{') { st.push('{'); o += '${'; i++ } else if (c === q) { st.pop(); o += c } else o += ' '; continue }
    if (c === '/' && /(^|[(,=:[!&|?{};]|\breturn)\s*$/.test(o.slice(-12))) { let k = i + 1, cls = 0; for (; k < a.length && a[k] !== '\n'; k++) { if (a[k] === '\\') k++; else if (a[k] === '[') cls = 1; else if (a[k] === ']') cls = 0; else if (a[k] === '/' && !cls) break }
      if (a[k] === '/') { o += '/' + ' '.repeat(k - i - 1) + '/'; i = k; continue } }   // 正则字面量（如 /[&<>"']/）里的引号不算字符串开头
    if (c === '"' || c === "'" || c === '`') st.push(c); else if (c === '{' && st.length) st.push('{{'); else if (c === '}' && (q === '{{' || q === '{')) st.pop();
    o += c } return o };
// setTimeout( 后面第一个参数（按括号配对截到逗号或右括号）里出现 opener（调用或直接传函数名）算一次
export function timerOpens(src, openers) {
  const s = strip(src), re = /\bsetTimeout\s*\(/g, names = openers.map(n => new RegExp('(^|[^\\w$.])' + n.replace(/\$/g, '\\$') + '(?![\\w$])')); let n = 0, m;
  while ((m = re.exec(s))) { let i = m.index + m[0].length, d = 0, q = '';
    for (; i < s.length; i++) { const c = s[i]; if (q) { if (c === '\\') i++; else if (c === q) q = ''; continue }
      if (c === '"' || c === "'" || c === '`') q = c; else if ('([{'.includes(c)) d++; else if (')]}'.includes(c)) { if (!d) break; d-- } else if (c === ',' && !d) break }
    const arg = blank(s.slice(m.index + m[0].length, i)); if (names.some(r => r.test(arg))) n++ }
  return n;
}
const O = ['openLocSheet', 'pnAfterLogin'];
T('反例：箭头函数里调、花括号里调、直接传函数名 → 各算一次', timerOpens("setTimeout(()=>openLocSheet(),300);setTimeout(()=>{if(x)return;openLocSheet()},300);setTimeout(pnAfterLogin,600)", O) === 3);
T('正例：别的函数、名字只是前缀 / 属性、注释和字符串里提到、在延时参数之后 → 不算', timerOpens("setTimeout(()=>toast('x'),1);setTimeout(()=>openLocSheetX(),1);setTimeout(()=>a.pnAfterLogin(),1);// setTimeout(pnAfterLogin,1)\nsetTimeout(()=>say('pnAfterLogin()'),1);setTimeout(f,1,pnAfterLogin)", O) === 0);
T('嵌套括号、对象字面量不截错', timerOpens("setTimeout(()=>{const o={a:(1+2)};if(o.a)pnAfterLogin()},5000)", O) === 1);

const R = JSON.parse(fs.readFileSync(path.join(DIR, 'tests/spec/prompts.json'), 'utf8')), P = R.prompts || [], X = R.excluded || [];
const LV = [0, 1, 2, 3], KIND = ['auto_sheet', 'action_sheet', 'inline'], BUILDS = ['pwa', 'web'], ENVS = ['pwa', 'safari', 'wechat'];
const ids = [...P, ...X].map(p => p.id);
T('① id 不重复（提示和排除项一起算），都是小写下划线', new Set(ids).size === ids.length && ids.every(i => /^[a-z][a-z0-9_]*$/.test(i)), ids);
for (const p of P) {
  const bad = [];
  if (!LV.includes(p.level)) bad.push('level'); if (!KIND.includes(p.kind)) bad.push('kind'); if (typeof p.sys !== 'boolean') bad.push('sys');
  if ((p.level === 2) !== p.sys) bad.push('2 级 = 系统权限');
  for (const k of ['trigger', 'budget', 'state']) if (!String(p[k] || '').trim()) bad.push(k);
  if (!Array.isArray(p.builds) || !p.builds.length || !p.builds.every(b => BUILDS.includes(b))) bad.push('builds');
  if (!Array.isArray(p.envs) || !p.envs.length || !p.envs.every(e => ENVS.includes(e))) bad.push('envs');
  if (typeof p.coord !== 'boolean') bad.push('coord');
  if (p.kind === 'auto_sheet' && !/^[A-Za-z_$][\w$]*$/.test(p.opener || '')) bad.push('auto_sheet 要写 opener');
  if (!Array.isArray(p.hooks) || !p.hooks.length) bad.push('hooks');
  T(`① ${p.id}：字段齐全合法`, bad.length === 0, bad);
  for (const h of p.hooks || []) { const f = path.join(DIR, h.file || ''); const src = h.file && fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null;
    T(`① ${p.id}：${h.file} 里有「${String(h.has).slice(0, 40)}」`, src !== null && !!h.has && src.includes(h.has), h) }
}
for (const x of X) T(`① 排除项 ${x.id} 写了理由`, String(x.why || '').trim().length >= 6, x);
T('① 2 级（系统权限）只有定位和推送两条自动路径', P.filter(p => p.level === 2).map(p => p.id).sort().join() === 'geo_auto,push_auto');
const OPEN = P.filter(p => p.kind === 'auto_sheet').map(p => p.opener);
for (const o of OPEN) T(`① opener ${o} 在前台源码里有定义`, (() => { const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
  return walk(path.join(DIR, 'src')).some(f => f.endsWith('.js') && new RegExp('function ' + o + '\\(').test(fs.readFileSync(f, 'utf8'))) })());

// ② 棘轮
const walk = d => fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]) : [];
const files = ['shared', 'pwa', 'web', 'admin'].flatMap(p => walk(path.join(DIR, 'src', p))).filter(f => f.endsWith('.js')).map(f => path.relative(DIR, f).split(path.sep).join('/'));
const cnt = Object.fromEntries(files.map(f => [f, timerOpens(fs.readFileSync(path.join(DIR, f), 'utf8'), OPEN)]).filter(([, n]) => n));
const over = Object.entries(cnt).filter(([f, n]) => n > (BASE[f] || 0)).map(([f, n]) => `${f}: ${n} > ${BASE[f] || 0}`);
T('② 没有新的「定时器里自动弹」登记过的提示（要加先登记，T6 以后走 nbqPromptTake）', over.length === 0, over);
const down = Object.entries(BASE).filter(([f, n]) => (cnt[f] || 0) < n).map(([f, n]) => `${f}: ${cnt[f] || 0} < ${n}`);
T('② 基线不虚高：BASE 每一项现在都还在（少了就把数字降下来，棘轮只往下走）', down.length === 0, down);
T('② BASE 里的文件都还在', Object.keys(BASE).every(f => fs.existsSync(path.join(DIR, f))), Object.keys(BASE).filter(f => !fs.existsSync(path.join(DIR, f))));
// ③ 接线点（T6 #1430，T5 复核留下的两条）：协调器以外调 nbqPromptTake 的地方只传单个候选对象（开关关时数组只回第一个 id），
//   从 Take 到这一条语句结束不许 await / setTimeout / requestAnimationFrame / .then（占位和真正打开之间不能让出主线程）；登记表 coord:true 的提示源码里要有自己的 Take
const COORD_SRC = 'src/shared/script/0495-提示协调器.js';
function takeSites(src) { const st = strip(src), s = blank(st), out = []; let m; const re = /\bnbqPromptTake\s*\(/g;
  while ((m = re.exec(s))) { const a = s.slice(m.index + m[0].length).trimStart(); let e = s.indexOf('\n', m.index); if (e < 0) e = s.length;
    out.push({ arg: a[0], after: s.slice(m.index, e), id: (/^\{\s*id\s*:\s*'([a-z_]+)'/.exec(st.slice(m.index + m[0].length).trimStart()) || [])[1] || '' }) }
  return out }
T('③ 反例：传数组、同一行里 await / setTimeout → 抓得到', (() => { const x = takeSites("const r=nbqPromptTake([a,b]);if(r.ok)await f();\nnbqPromptTake({id:'x',level:3});setTimeout(g,1)"); return x.length === 2 && x[0].arg === '[' && /await/.test(x[0].after) && /setTimeout/.test(x[1].after) && x[1].id === 'x' })());
T('③ 反例：前面有带引号的正则、模板串里有 ${…} 引号 → 后面的 Take 照样认得', (x => x.length === 1 && x[0].id === 'y')(takeSites("a.replace(/[\"']/g,'');b=`${c?'d':\"e\"}`;\nnbqPromptTake({id:'y',level:2})")));
const sites = files.filter(f => f !== COORD_SRC).flatMap(f => takeSites(fs.readFileSync(path.join(DIR, f), 'utf8')).map(x => ({ f, ...x })));
T('③ 接线点只传单个候选对象（不传数组）', sites.every(x => x.arg === '{'), sites.filter(x => x.arg !== '{').map(x => x.f));
T('③ Take 和打开之间不让出主线程（同一行里没有 await / setTimeout / requestAnimationFrame / .then）', sites.every(x => !/\bawait\b|\bsetTimeout\s*\(|\brequestAnimationFrame\s*\(|\.then\s*\(/.test(x.after.slice(x.after.indexOf(')')))), sites.filter(x => /\bawait\b|setTimeout|requestAnimationFrame|\.then\(/.test(x.after)).map(x => x.f));
// 情境卡（T6 情境片）走 nbqPromptCtx('id', gate)：它在协调器里替卡片 Take，接线点算这一处
const ctxSites = files.filter(f => f !== COORD_SRC).flatMap(f => [...strip(fs.readFileSync(path.join(DIR, f), 'utf8')).matchAll(/\bnbqPromptCtx\s*\(\s*'([a-z0-9_]+)'/g)].map(m => m[1]));
const wired = new Set(sites.map(x => x.id).concat(ctxSites));
T('③ 登记表 coord:true ⇔ 源码里有它自己的 nbqPromptTake({id})', P.every(p => p.coord === wired.has(p.id)), P.filter(p => p.coord !== wired.has(p.id)).map(p => p.id));
console.log(`prompt_registry: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
