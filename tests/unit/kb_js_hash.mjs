// 默认 js 键盘路径「逐字节不变」守卫（ADR 0026 决定 7：「0285 的 js 分支哈希守卫，K1a 起」，Issue #951）。
//   J1 0285-视口.js 去掉注释、空白后，剔除 ① `if(KBM!=='js'){…}` 整块（实验模式自己的代码）② 模式选择语句（let KBM= / const km= kv= AL= /
//      读 ?kbmode 的 try…catch / window.NBQ_KBMODE=），其余顶层语句 = 默认用户实际跑的代码，算 sha256 前 16 位，与 BASELINE 比。
//   J2 结构锚点：IIFE 外壳、`if(KBM!=='js'){` 恰好一处、能配平括号。锚点没了 = 看不出哪段是 js 路径 = 红（宁可多拦）。
//   J3 模式选择被剔出了 J1，所以单独验默认值：kv / km 对 null / 空 / 'js' / 不认识的值都给 'js'；并把全部模式语句放进沙盒真跑一遍（ADR 0030 起默认由开关
//      NBQ_KBARIA_ON 给）：12-16 起（S4，所有者真机确认）各环境 iOS 不带参数、存储为空 = aria；非 iOS = js；带 ?kbmode=js / 不认识的值 = js；
//      本机强制关 nbq_ff_kbaria=0 = js（后台 off_kbaria 的远程熄灭由 frontend/kb_aria 在浏览器里验）。J1 的 js 段哈希不变：S4 只改开关默认值，不碰 js 段。
//      哪些非默认值合法由 kb_mode_registry 守；两者合起来 = 「不带 ?kbmode 的用户一定走 js，且 js 段没被改」。
// 有意修改 js 路径（只有 K6 切默认 / K7 移除旧模式这类单向门，或所有者拍板的修复）：在同一个 PR 里改 BASELINE，PR 描述写明理由。
//   只改实验分支、加减模式、改注释 / 空白 → 不用动这里（下面的自测证明不敏感）。
// 守卫自测：先证明「改 js 段会红、只改 aria / native 分支保持绿」，再比真源码。
import fs from 'fs'; import path from 'path'; import crypto from 'crypto'; import vm from 'vm';
const DIR = process.argv[2] || process.cwd();
const FILE = 'src/pwa/script/0285-视口.js';
const BASELINE = '6e2418990aa83db8';   // 12-07 首登（main d51e4fb5，K1a-2 #1085 合并后）
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };

// 去注释；空白只在两个「词字符」之间留一个空格（let KBM 不会粘成 letKBM），其余全删
const norm = src => src.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[ \t])\/\/[^\n]*/g, '$1')
  .replace(/\s+/g, ' ').replace(/ (?=\W)|(?<=\W) /g, '').trim();
// 从 t[i] 起往后扫，跳过 '…' "…" 字符串；返回 { depth 回到 0 的位置 } 或 -1
const close = (t, i) => { let dep = 0;
  for (let j = i; j < t.length; j++) { const c = t[j];
    if (c === "'" || c === '"') { for (j++; j < t.length && t[j] !== c; j++) if (t[j] === '\\') j++; continue }
    if ('{(['.includes(c)) dep++; else if ('})]'.includes(c) && --dep === 0) return j }
  return -1 };
// 顶层语句：深度 0 的 ; 处断；深度 0 的 } 后面不是 catch / finally / else / 标点时也断（try{}catch(){} 后面紧跟的语句不能被并进去）
const stmts = t => { const out = []; let dep = 0, s = 0;
  for (let j = 0; j < t.length; j++) { const c = t[j];
    if (c === "'" || c === '"') { for (j++; j < t.length && t[j] !== c; j++) if (t[j] === '\\') j++; continue }
    if ('{(['.includes(c)) dep++; else if ('})]'.includes(c)) dep--;
    if (dep === 0 && (c === ';' || c === '}' && !/^(catch|finally|else|[).,;:?&|+])/.test(t.slice(j + 1)))) { const x = t.slice(s, j + (c === '}' ? 1 : 0)).trim(); if (x) out.push(x); s = j + 1 } }
  const x = t.slice(s).trim(); if (x) out.push(x);
  return out };
const MODE = [/^let KBM=/, /^const (km|kv|AL|DEF|KBIOS)=/, /^const NBQ_KBARIA_ON=nbqFF\(/, /^try\{.*\bKBM=.*\}catch\(/, /^window\.NBQ_KBMODE=KBM$/, /^window\.NBQ_KBDEF=DEF$/, /^window\.NBQ_KBWHY=NBQ_KBARIA_ON\?/];
const HEAD = '(function(){', ANCHOR = "if(KBM!=='js'){";
// → { hash, kept, mode } 或抛错（J2）
export function extract(src) {
  const t = norm(src);
  if (!t.startsWith(HEAD)) throw new Error('J2 找不到开头的 (function(){ 外壳');
  const end = close(t, HEAD.length - 1); if (end < 0) throw new Error('J2 外壳括号配不平');
  let body = t.slice(HEAD.length, end);
  const at = body.indexOf(ANCHOR);
  if (at < 0 || body.indexOf(ANCHOR, at + 1) >= 0) throw new Error(`J2 ${ANCHOR} 应当恰好出现 1 次（看不出哪段是实验分支）`);
  const bEnd = close(body, at + ANCHOR.length - 1); if (bEnd < 0) throw new Error('J2 实验分支括号配不平');
  body = body.slice(0, at) + body.slice(bEnd + 1);
  const all = stmts(body), mode = all.filter(s => MODE.some(re => re.test(s))), kept = all.filter(s => !mode.includes(s));
  return { hash: crypto.createHash('sha256').update(kept.join('\n')).digest('hex').slice(0, 16), kept, mode } }
// 把模式语句放进沙盒真跑：env = NBQ_ENV，search = location.search，store = localStorage 初值，ios = 平台是不是 iOS WebKit（CSS 认 -webkit-touch-callout）→ { KBM, DEF } 或 { err }
export function runModes(mode, env, search = '', store = {}, ios = true) {
  const ls = { ...store }, box = { NBQ_ENV: env, location: { search }, window: {}, Date, nbqFF: (k, v) => v, CSS: { supports: p => ios && p === '-webkit-touch-callout' },
    localStorage: { getItem: k => k in ls ? ls[k] : null, setItem: (k, v) => { ls[k] = String(v) }, removeItem: k => { delete ls[k] } } };
  try { vm.runInNewContext(mode.join(';\n') + ';\n__out={KBM,DEF:typeof DEF==="undefined"?null:DEF}', box); return { ...box.__out, ls } } catch (e) { return { err: e.message } } }
// J3 → 问题列表
export function defaults(mode) {
  const out = [];
  if (!mode.some(s => /^let KBM=/.test(s))) out.push('J3 找不到 let KBM= 初始值');
  const km = mode.find(s => s.startsWith('const km=')), kv = mode.find(s => s.startsWith('const kv='));
  if (!km) return out.concat('J3 找不到 const km=');
  let f; try { f = new Function(`${km};${kv ? kv + ';return kv' : 'return km'}`)() } catch (e) { return out.concat('J3 km / kv 跑不起来：' + e.message) }
  for (const v of [null, undefined, '', 'js', 'JS', 'xyz', 'native1']) { let r; try { r = f(v) } catch (e) { r = '抛错 ' + e.message }
    if (r !== 'js') out.push(`J3 kbmode=${JSON.stringify(v)} 应当回到 'js'，现在是 ${JSON.stringify(r)}`) }
  for (const [env, search, want, ios] of [['prod', '', 'aria'], ['none', '', 'aria'], ['prod', '?kbmode=js', 'js'], ['prod', '?dbg&kbmode=xyz', 'js'], ['prod', '?kbmode=default', 'aria'], ['staging', '', 'aria'], ['preview', '', 'aria'],
    ['staging', '', 'js', false], ['preview', '', 'js', false], ['prod', '', 'js', false], ['staging', '?kbmode=aria', 'aria', false]]) {   // 后四条：非 iOS（安卓 / 电脑）默认仍 js，ADR 0030 R6；手动 ?kbmode=aria 仍能试
    const r = runModes(mode, env, search, {}, ios !== false);
    if (r.err || r.KBM !== want) out.push(`J3 ${env}${ios === false ? '（非 iOS）' : ''} 网址「${search}」存储为空：应当是 ${want}，现在 ${r.err ? '抛错 ' + r.err : r.KBM}`) }
  { const r = runModes(mode, 'prod', '', { nbq_ff_kbaria: '0' }, true); if (r.err || r.KBM !== 'js') out.push(`J3 prod 本机强制关 nbq_ff_kbaria=0：应当是 js，现在 ${r.err ? '抛错 ' + r.err : r.KBM}`) }
  return out }
const verdict = src => { try { const x = extract(src); return { hash: x.hash, problems: defaults(x.mode) } } catch (e) { return { hash: null, problems: [e.message] } } };

// ---- 自测：合成样本 ----
const S = "(function(){\n const NBQ_KBARIA_ON=nbqFF('NBQ_KBARIA_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_kbaria');if(v==='1'||v==='0')return v==='1'}catch(_){}return true})());const KBIOS=CSS.supports('-webkit-touch-callout','none');const DEF=NBQ_KBARIA_ON&&KBIOS?'aria':'js';let KBM=DEF;const km=m=>m==='default'?DEF:m==='aria'?m:'js';\n try{KBM=location.search?km(location.search.slice(8)):DEF}catch(_){KBM='js'}\n window.NBQ_KBMODE=KBM;\n if(KBM!=='js'){ x('}'); /* } */ return}\n go( 1 ); // 尾注释\n})();";
const syn = verdict(S);
T('自测 合成样本能解析', syn.hash && syn.problems.length === 0, syn);
T('自测 只剩 js 语句', (() => { try { return extract(S).kept.join('|') === 'go(1)' } catch { return false } })(), (() => { try { return extract(S).kept } catch (e) { return e.message } })());
T('自测 catch 后紧跟的语句不会被并进模式语句', verdict(S.replace("KBM='js'}\n", "KBM='js'}d.x=1;\n")).hash !== syn.hash);
T('自测 字符串里的花括号不打乱配对', verdict(S.replace("x('}')", "x('}}{')")).hash === syn.hash);

// ---- 自测：真源码变异（每条先确认替换真的发生，免得空转成绿）----
const src = fs.readFileSync(path.join(DIR, FILE), 'utf8'), base = verdict(src);
const mut = (name, from, to, expectSame, needOk = expectSame) => {
  const n = src.split(from).length - 1; if (n !== 1) { T(`自测 ${name}：变异点应当恰好 1 处`, false, { from, n }); return }
  const v = verdict(src.replace(from, to));
  T(`自测 ${name}`, (v.hash === base.hash) === expectSame && (v.problems.length === 0) === needOk, { 原: base.hash, 新: v.hash, 问题: v.problems }) };
// 绿：只改实验分支 / 模式表 / 注释空白
mut('绿：改 aria 分支（A3 档位）', 'gone=AL>=3', 'gone=AL>=2', true);
mut('绿：改 native/lift 静默期 600ms', '},600)};', '},700)};', true);
mut('绿：改 aria 的 --kbest 写法', "'--kbest',Math.round(innerHeight-vv.height-vv.offsetTop)+'px'", "'--kbest',Math.round(innerHeight-vv.height)+'px'", true);
mut('绿：km 加一个模式', "m==='aria'?m:'js'", "m==='aria'||m==='zen'?m:'js'", true);
mut('绿：改 AL 档位计算', "const AL=KBM==='aria'?4:", "const AL=KBM==='aria'?3:", true);
mut('绿：js 段加注释、改空白', '  sync();\n})();', '  // 只是注释\n  sync(  );\n\n})();', true);
// 红：改 js 段
mut('红：js 判键盘阈值 120→130', 'base-h>120&&typing()', 'base-h>130&&typing()', false, true);
mut('红：js 聚焦后复查 350→400', 'setTimeout(ask,350)', 'setTimeout(ask,400)', false, true);
mut('红：删掉 js 的 orientationchange', "  addEventListener('orientationchange',()=>{base=0;setTimeout(()=>{base=Math.max(innerHeight,vv.height+vv.offsetTop);ask()},400)});\n", '', false, true);
mut('红：模式选择区里夹带一句 js 代码', 'window.NBQ_KBMODE=KBM;', "window.NBQ_KBMODE=KBM;d.classList.add('x');", false, true);
mut('红：catch 后面紧跟一句 js 代码', "KBM=q?q[1]:DEF}", "KBM=q?q[1]:DEF}d.dataset.x=1;", false, true);
mut('红：改了公共的 typing()', "/^(INPUT|TEXTAREA|SELECT)$/", "/^(INPUT|TEXTAREA)$/", false, true);
mut('红：实验分支锚点被改写', "if(KBM!=='js'){", "if(KBM!=='js'&&1){", false, false);
mut('红：km 默认值不再是 js', "?m:'js';const kv", "?m:'lift';const kv", true, false);
mut('红：正式站开关默认变回关（S4 后要回退请用后台 off_kbaria，不改代码）', "return true})());", "return typeof NBQ_ENV!=='undefined'&&(NBQ_ENV==='staging'||NBQ_ENV==='preview')})());", true, false);
mut('红：本机强制关 nbq_ff_kbaria=0 不再生效', "if(v==='1'||v==='0')return v==='1'}catch(_){}return true})());", "if(v==='1')return true}catch(_){}return true})());", true, false);
mut('红：开关开 / 关给的默认对调', "const DEF=NBQ_KBARIA_ON&&KBIOS?'aria':'js'", "const DEF=NBQ_KBARIA_ON&&KBIOS?'js':'aria'", true, false);
mut('红：去掉 iOS 限制（安卓没真机验过，ADR 0030 R6）', "const DEF=NBQ_KBARIA_ON&&KBIOS?'aria':'js'", "const DEF=NBQ_KBARIA_ON?'aria':'js'", true, false);
mut('红：不带参数时不再回到开关默认', "KBM=sv?kv(sv):DEF", "KBM=kv(sv||'aria')", true, false);

// ---- 真源码 ----（NBQ_KB_DUMP=1 打印参与哈希的语句与被剔出的模式语句，改 BASELINE 前先看一眼）
if (process.env.NBQ_KB_DUMP) { const x = extract(src); console.log('== 参与哈希 ==\n' + x.kept.join('\n') + '\n== 模式语句（不进哈希，J3 验默认值）==\n' + x.mode.join('\n')) }
T(`J2/J3 ${FILE} 结构可识别、默认值对（iOS aria / 非 iOS js / 强制关 js）`, base.problems.length === 0, base.problems);
T(`J1 ${FILE} 默认 js 路径哈希与登记一致（有意修改 → 改 BASELINE 并在 PR 写理由）`, base.hash === BASELINE, { 现在: base.hash, 登记: BASELINE });
console.log(`\nkb_js_hash: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
