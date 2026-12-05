// 写入反馈守卫（Issue #951 N2a，排期 v2 §6.2 / ADR 0024；动词表在 tests/spec/pend_verbs.json）
// 为什么：全站写入反馈（nbqPend 状态胶囊）要一处可改、可熄灭。要做到这点，每个「写服务器」的入口都必须有人明确决定过：①走 nbqWrite 并给动词，或②明说为什么静默 / 为什么自带状态。
//   以前没有任何机器核对：新增一个 NBQ_NET.post 就多一个没有反馈、没有连点保护、没有「正在用旧快照」保护的入口；手写「xx中…」也各写各的（调研：后台十几处）。
// 规则（只许减、数字偏大也红，同 K2c / ime_input_guard）
//   N1 每个 nbqWrite(...) 调用都在 pend_verbs.json 的 writes 里一一对应：有动词（verb ∈ vocab）或 silent + 原因；mode ∈ pending / sync / optimistic，optimistic 要所有者点头（ownerOk）。
//   N2 wave==='done' ⇔ 代码里第三参数确实带了 verb: 或 nbqSay(k)（且 NBQ_PEND_V[k] = 登记动词）（登记表与代码不许各说各话）；N2b / N2c = 还没接，列出接入批次。
//   N3 绕开 nbqWrite 直接写接口（NBQ_NET.post / put / putRaw / patch / del；场边包里的 net.*）每处都在 direct 里登记：silent（遥测 / 已读标记，原因）、own-state（自带进行中状态，原因）、migrate（应迁到 nbqWrite，批次）。
//   N4 手写「xx中…」状态串（前台，admin 除外）只许在 0493 公共模块里；历史点位登记在 texts，只许减。
//   范围：src 下除 admin 外的 .js。后台的「读取中…」归 NbqPend PR3，不在这里。已知局限（文本扫描，不是 AST）：用别名绕开（const n=NBQ_NET;n.post()）、动态拼方法名、eval，扫不到；评审时看。
// 自测先行：规则写错（永远绿）比没有规则更糟，所以先用合成样本证明「会红」，再扫真源码。
import fs from 'fs'; import path from 'path';
import { blank, firstArg, ctxAt, findCalls, srcJsFiles } from '../lib/src_scan.mjs';
const DIR = process.argv.slice(2).find(a => !a.startsWith('--')) || process.cwd();
let pass = 0, fail = 0; const T = (n, ok, x) => { ok ? pass++ : fail++; if (!ok) console.log('FAIL ' + n + (x !== undefined ? ' ' + JSON.stringify(x).slice(0, 600) : '')) };

// ---- 扫描器 ----
const RE_WRITE = () => [/(?<!function\s+)\bnbqWrite\s*\(/g];
const RE_DIRECT = () => [/\bNBQ_NET\s*\.\s*(?:post|put|putRaw|patch|del|delete|call)\s*\(/g];
const RE_SIDE = () => [/(?<![\w$.])net\s*\.\s*(?:post|put|putRaw|patch|del|delete)\s*\(/g];   // 场边包用本地变量 net（rlNet()）；只在 src/shared/side/ 下扫，免得和 nbqWrite 的 net=>net.post 回调重复
const RE_TEXT = /[一-龥]{1,4}中(?:…|\.{3})/g;
const isSide = f => /^src\/shared\/side\//.test(f);
// 第三个顶层参数是否带 verb: （opt 对象里），第一个参数 = key 表达式
const third = a => { const a1 = firstArg(a), r1 = a.slice(a1.length + 1), a2 = firstArg(r1); return r1.slice(a2.length + 1) };
// 接入的两种写法：第三参数里字面量 verb: ，或整个第三参数是 nbqSay('k')（动词取 NBQ_PEND_V[k]，#1003）
const sayKey = t => (/^\s*nbqSay\s*\(\s*['"](\w+)['"]\s*\)\s*$/.exec(t) || [])[1];
export function scanWrites(text) { return findCalls(text, RE_WRITE(), 36).hits.map(h => { const t = third(h.args), say = sayKey(t); return { ctx: h.ctx, key: firstArg(h.args).trim(), say, wired: !!say || /\bverb\s*:/.test(t) } }) }
export function pendVerbs(text) { const m = /const\s+NBQ_PEND_V\s*=\s*\{([^}]*)\}/.exec(text); return m ? Object.fromEntries([...m[1].matchAll(/(\w+)\s*:\s*'([^']*)'/g)].map(x => [x[1], x[2]])) : {} }
export const sayMismatch = (say, verb, table) => !!say && table[say] !== verb;
export function scanDirect(text, file = '') { return findCalls(text, [...RE_DIRECT(), ...(isSide(file) ? RE_SIDE() : [])], 36).hits.map(h => ({ ctx: h.ctx })) }
export function scanTexts(text) { const t = blank(text), out = []; let m; RE_TEXT.lastIndex = 0; while ((m = RE_TEXT.exec(t))) out.push({ ctx: ctxAt(t, m.index, m.index + m[0].length, 24) }); return out }

// ---- 自测：红 ----
T('自测 红：nbqWrite 调用被找到，key 表达式取对（含加号 / 嵌套逗号）', (() => { const w = scanWrites("x=nbqWrite('dec'+id+uid,n=>n.post('/a/'+f(1,2),{a:1}))"); return w.length === 1 && w[0].key === "'dec'+id+uid" && !w[0].wired })());
T('自测 红：第三参数带 verb: 才算已接入（不是回调体里出现 verb）', scanWrites("nbqWrite('a',n=>n.post('/x'),{verb:'加入中…'})")[0].wired === true && scanWrites("nbqWrite('a',n=>n.post('/x',{verb:1}))")[0].wired === false && scanWrites("nbqWrite('a',n=>n.post('/x'),{done:null})")[0].wired === false);
T('自测 红：nbqSay(k) 算已接入并取出 k；别的调用 / 回调里的 nbqSay 不算', (() => { const a = scanWrites("nbqWrite('a',n=>n.post('/x'),nbqSay('join'))")[0]; return a.wired === true && a.say === 'join' })() && scanWrites("nbqWrite('a',n=>n.post('/x'),other('join'))")[0].wired === false && scanWrites("nbqWrite('a',n=>n.post('/x',nbqSay('join')))")[0].wired === false);
T('自测 红：动词表解析得出；nbqSay 的动词与登记不一致或键不存在会红', (() => { const v = pendVerbs("const NBQ_PEND_V={join:'加入中…',leave:'退出中…'};"); return v.join === '加入中…' && !sayMismatch('join', '加入中…', v) && sayMismatch('join', '退出中…', v) && sayMismatch('nope', '加入中…', v) })());
T('自测 红：nbqWrite 的定义不是调用；注释里的不算；空白变体算', scanWrites('async function nbqWrite(key,call,opt){}').length === 0 && scanWrites('// nbqWrite(a,b)\n/* nbqWrite(c) */').length === 0 && scanWrites('nbqWrite (k,c)').length === 1);
T('自测 红：NBQ_NET 的写方法都抓（post / put / putRaw / patch / del / delete / call），空白变体也抓', ['post', 'put', 'putRaw', 'patch', 'del', 'delete', 'call'].every(m => scanDirect(`NBQ_NET.${m}('/x')`).length === 1) && scanDirect("NBQ_NET . post ('/x')").length === 1 && scanDirect("nbqRetryOnce(()=>NBQ_NET.post('/x'))").length === 1);
T('自测 红：场边包里的本地 net.post / del / putRaw 抓得到，只在 src/shared/side/ 下扫', scanDirect("const r=await net.post('/x')", 'src/shared/side/0070-x.js').length === 1 && scanDirect("net.del('/x');net.putRaw('/y')", 'src/shared/side/0068-x.js').length === 2 && scanDirect("nbqWrite('k',net=>net.post('/x'))", 'src/shared/script/0500-x.js').length === 0);
T('自测 红：手写进行中文案（处理中… / 加载中... / 模板串）', scanTexts("a.textContent='处理中…'").length === 1 && scanTexts('b="加载中..."').length === 1 && scanTexts('c=`保存中…`').length === 1 && scanTexts("({add:'添加中…',swap:'保存中…'})").length === 2);
// ---- 自测：绿（不能误伤）----
T('自测 绿：读接口 / 事件 / 别的方法不算直接写', ["NBQ_NET.get('/x')", 'NBQ_NET.postX(1)', 'NBQ_NET.fetch(1)', 'x.NBQ_NET2.post(1)', "const NBQ_NET=null", 'if(NBQ_NET){}'].every(s => scanDirect(s).length === 0));
T('自测 绿：注释里的写接口 / 文案不算', scanDirect('// NBQ_NET.post(1)\n/* NBQ_NET.put(2) */').length === 0 && scanTexts('// 处理中…\n/* 保存中… */').length === 0);
T('自测 绿：不是「x中…」形态的字符串不算（进行中间 / 中间…）', scanTexts("'进行中间';'中间…';'中文'").length === 0);
T('自测 登记键稳定：前面加几行，ctx 不变', scanWrites('x=1;\nabcdefghijklmnopqrstuvwxyz0123456789;nbqWrite(k,c)')[0].ctx === scanWrites('\n\n\ny=2;\n\nabcdefghijklmnopqrstuvwxyz0123456789;nbqWrite(k,c)')[0].ctx);

// ---- 真源码 ----
const SKIP = /^src\/admin\//, MODULE = 'src/shared/script/0493-保存反馈.js';
const all = srcJsFiles(DIR);
T('范围：admin 被显式排除，且 src/admin 确实存在；公共模块 0493 与 nbqWrite 所在 0495 都在扫描范围内', all.some(f => SKIP.test(f)) && all.includes(MODULE) && all.some(f => /0495-接口调用\.js$/.test(f)) && all.some(isSide));
const files = all.filter(f => !SKIP.test(f));
const reg = JSON.parse(fs.readFileSync(path.join(DIR, 'tests/spec/pend_verbs.json'), 'utf8'));
const W = [], D = [], X = [];
const VERBS = pendVerbs(fs.readFileSync(path.join(DIR, MODULE), 'utf8'));
for (const f of files) { const text = fs.readFileSync(path.join(DIR, f), 'utf8');
  for (const w of scanWrites(text)) W.push({ file: f, ...w }); for (const d of scanDirect(text, f)) D.push({ file: f, ...d });
  if (f !== MODULE) for (const x of scanTexts(text)) X.push({ file: f, ...x }) }
if (process.argv.includes('--list')) { console.log(JSON.stringify({ writes: W, direct: D, texts: X }, null, 1)); process.exit(0) }   // 登记时用：取每处的 file / ctx / key / wired
T('扫描器自检：真源码里看得见 nbqWrite 调用、直接写接口、手写文案（扫描器没瞎）', W.length >= 1 && D.length >= 1 && X.length >= 1, [W.length, D.length, X.length]);
// 登记表与代码一一对应（多重集）
const match = (name, found, entries) => { const left = new Map(), k = (f, c) => f + '\u0000' + c; for (const x of found) left.set(k(x.file, x.ctx), (left.get(k(x.file, x.ctx)) || 0) + 1);
  const stale = [], hit = new Map(); for (const e of entries) { const n = left.get(k(e.file, e.ctx)) || 0; if (!n) { stale.push(e.file.split('/').pop() + ' ' + e.ctx); continue } left.set(k(e.file, e.ctx), n - 1); hit.set(e, found.find(x => x.file === e.file && x.ctx === e.ctx)) }
  const missing = [...left].filter(([, n]) => n > 0).map(([x]) => x.replace('\u0000', ' '));
  T(`N ${name} 没有未登记的点位（新增写入口 / 手写文案：到 tests/spec/pend_verbs.json 登记并写明决定）`, missing.length === 0, missing);
  T(`N ${name} 登记表没有失效条目（代码改了 / 已迁走 → 删掉或更新）`, stale.length === 0, stale);
  T(`N ${name} 条目数 ≤ max 且相等（只许减；数字偏大也红）`, entries.length <= reg.max[name] && entries.length === reg.max[name], [entries.length, reg.max[name]]); return hit };
const hw = match('writes', W, reg.writes); match('direct', D, reg.direct); match('texts', X, reg.texts);
// N1 / N2：每条 writes 的内容规则
const bad = [];
for (const e of reg.writes) { const id = e.file.split('/').pop() + ' ' + e.name;
  if (!reg.modes.includes(e.mode)) bad.push(id + ' mode'); if (e.mode === 'optimistic' && e.ownerOk !== true) bad.push(id + ' optimistic 缺所有者确认');
  if (e.silent) { if (!(e.why && e.why.length >= 6) || e.verb !== null || e.wave !== 'never') bad.push(id + ' silent 要写原因、verb=null、wave=never') }
  else { if (!reg.vocab.includes(e.verb)) bad.push(id + ' 动词不在 vocab'); if (!['done', 'N2b', 'N2c'].includes(e.wave)) bad.push(id + ' wave') }
  const f = hw.get(e); if (f && (f.wired !== (e.wave === 'done'))) bad.push(id + ` 登记 wave=${e.wave} 但代码${f.wired ? '已' : '没'}带 verb:`); if (f && sayMismatch(f.say, e.verb, VERBS)) bad.push(id + ` nbqSay('${f.say}') 是 ${VERBS[f.say]}，登记的是 ${e.verb}`) }
T('N1/N2 writes：mode / 动词 / 静默原因 / wave 与代码是否真带 verb: 一致', bad.length === 0, bad);
const badD = reg.direct.filter(e => !['silent', 'own-state', 'migrate'].includes(e.kind) || !(e.why && e.why.length >= 6) || (e.kind === 'migrate' ? !['N2b', 'N2c'].includes(e.wave) : e.wave !== undefined)).map(e => e.file.split('/').pop() + ' ' + e.ctx);
T('N3 direct：每条写明 kind（silent / own-state / migrate）与原因；migrate 要有批次', badD.length === 0, badD);
const badX = reg.texts.filter(e => !(e.why && e.why.length >= 6 && e.plan)).map(e => e.file.split('/').pop() + ' ' + e.ctx);
T('N4 texts：每条写明为什么现在留着、怎么清', badX.length === 0, badX);
T('vocab 内的动词都形如「X中…」且不重复；modes 是 pending / sync / optimistic', reg.vocab.every(v => /^[一-龥]{1,3}中…$/.test(v)) && new Set(reg.vocab).size === reg.vocab.length && JSON.stringify(reg.modes) === JSON.stringify(['pending', 'sync', 'optimistic']), reg.vocab);
console.log(`\nnbq_pend_guard: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
