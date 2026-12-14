// 前台输入框登记检查：src 里每个带 id 的文本输入框必须登记在 tests/spec/inputs.json（11-05：新输入框要先想好回车 / 键盘 / 草稿再写）
import fs from 'fs';import path from 'path';
const R=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const spec=JSON.parse(fs.readFileSync(path.join(R,'tests/spec/inputs.json'),'utf8'));delete spec['说明'];const noid=spec['无id输入']||{};delete spec['无id输入'];
const ids=new Set(),nid=new Set();
(function w(d){for(const f of fs.readdirSync(d,{withFileTypes:true})){const p=path.join(d,f.name);if(f.isDirectory()){if(f.name!=='admin')w(p)}else if(f.name.endsWith('.js')){
 for(const m of fs.readFileSync(p,'utf8').matchAll(/<(input|textarea)[^>]*>/g)){if(/type="(checkbox|radio|hidden|range|file)"/.test(m[0]))continue;const i=m[0].match(/\bid="([^"]+)"/);if(i&&!i[1].includes('$'))ids.add(i[1]);else if(i)nid.add(i[1]);else{const d=m[0].match(/\b(data-[\w-]+)/);nid.add(d?d[1]:'(无id也无data-属性) '+path.relative(R,p))}}}}})(path.join(R,'src'));
let bad=0;
for(const i of ids)if(!spec[i]){console.log('未登记的输入框：#'+i+'（写进 tests/spec/inputs.json：enter + 覆盖）');bad++}
for(const k of Object.keys(spec))if(!ids.has(k)){console.log('登记了但源码里没有：#'+k);bad++}
for(const [k,v] of Object.entries(spec))if(!['done','send','none'].includes(v.enter)||!v.覆盖){console.log('登记不完整：#'+k);bad++}
const KB=['A','B','C','D','E'];   // NbqKb 接入类别（方案 §5）：新输入点必须先想好属于哪类
for(const [k,v] of Object.entries(spec))if(!KB.includes(v.键盘)){console.log('缺「键盘」类别(A-E)：#'+k);bad++}
for(const k of nid)if(!noid[k]){console.log('没有固定 id 的输入未登记（无 id，或 id 是 ${…} 模板）：'+k+'（给它加 id 登记，或写进 inputs.json 的「无id输入」，带 键盘 类别）');bad++}
for(const [k,v] of Object.entries(noid)){if(!nid.has(k)){console.log('「无id输入」登记了但源码里没有：'+k);bad++}if(!KB.includes(v.键盘)){console.log('「无id输入」缺键盘类别：'+k);bad++}}
// R004：登记即覆盖——每条要有打开方式 open（input_visible 照它打开并测键盘可见性）。「免：理由」只许 D / E 类；A / B / C 只许「免：不可达…」或「免：见 tests/frontend/某.js」（该文件真提到这个输入）
// 「真提到」= 整词出现（前后不是字母数字 _ $ -），防 ph / otp 这种短键在别的词里撞上；不能指 input_visible.js 自己（它的基线名单里本来就写着这些键，#1317 复核）
const mentions=(f,t)=>new RegExp('(^|[^\\w$-])'+t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?![\\w$-])').test(f);
// #1350 第 3 项：免测口子收紧（变异实测原来都放行）。A / B / C 写「免：不可达…」只认 UNREACH_OK 名单；「免：见 某.js」的文件还得真的模拟键盘（visualViewport / __kbh），
// 只是 fill('#ph') 这种提到不算测过键盘可见性。存量进 SEE_OK。两份名单只许减：名单里的键不再这样免测了 → 红，提醒从名单删
const UNREACH_OK=['emkIn'];   // emNeedAsk 恒为 false（11-03 定的不主动问邮箱）
const SEE_OK=[];   // #1350：手帐三条页内输入（szQkDate / szQkPlace / data-zrv）已按 E 写 open 交给 input_visible；只许减，别往里加
const KBSIM=/visualViewport|__kbh/;
// #1350：D / E 写「免：」原来不核实，A–C 改成 D / E 就能免测。现在 D / E 有 open 时 input_visible 核对类别属实；写「免：」的只认 DE_OK 存量（只许减）
const DE_OK=['csE','cxIn','fSub','wxId','data-in','data-cin','data-rin','data-cq','data-tq','data-ctext'];   // 城市未开放页、聊天栏（input_visible 专测）、桌面网页、约 TA 页内微信框、场边 shadow bundle
const used={u:new Set(),s:new Set(),d:new Set()};
for(const [k,v] of [...Object.entries(spec),...Object.entries(noid)]){const o=v.open,ex=typeof o==='string'&&/^免[:：]/.test(o),see0=ex&&(o.match(/见 (tests\/frontend\/[\w.-]+\.js)/)||[])[1],see=see0!=='tests/frontend/input_visible.js'&&see0;
 if(typeof o!=='string'||!o.trim()){console.log('缺打开方式 open（打开脚本，或「免：理由」）：'+k);bad++;continue}
 for(const o of Array.isArray(v.opens)?v.opens:[])if(!o||typeof o.open!=='string'||!o.open.trim()||/^免/.test(o.open)||!o.名){console.log('opens 每项要有 名 和 open（打开脚本，不能写「免」）：'+k);bad++}
 if(!ex)continue;
 if(['D','E'].includes(v.键盘)){if(DE_OK.includes(k))used.d.add(k);else{console.log('D / E 类写「免：」要先在 tools/input_audit.mjs 的 DE_OK 登记（只许减）；能打开就写 open，input_visible 会核对类别属实：'+k);bad++}continue}
 const src=see&&fs.existsSync(path.join(R,see))?fs.readFileSync(path.join(R,see),'utf8'):'',men=!!src&&mentions(src,v.sel||k);
 if(/^免[:：]\s*不可达/.test(o)){if(UNREACH_OK.includes(k))used.u.add(k);else{console.log('A / B / C 类写「免：不可达」要先在 tools/input_audit.mjs 的 UNREACH_OK 登记（说明为什么真到不了；能到就写 open）：'+k);bad++}continue}
 if(men&&KBSIM.test(src))continue;
 if(men&&SEE_OK.includes(k)){used.s.add(k);continue}
 console.log(men?'「免：见 '+see+'」：该文件提到了它，但没模拟键盘（visualViewport / __kbh），不算测过键盘可见性；写 open 交给 input_visible：'+k
   :'A / B / C 类不能免测（除非「免：不可达…」或「免：见 tests/frontend/某.js」且该文件提到它、模拟了键盘）：'+k);bad++}
for(const k of UNREACH_OK)if(!used.u.has(k)){console.log('UNREACH_OK 里的 '+k+' 已不再写「免：不可达」（或已删）：从名单删掉（只许减）');bad++}
for(const k of DE_OK)if(!used.d.has(k)){console.log('DE_OK 里的 '+k+' 已不再是 D / E 类免测（或已删）：从名单删掉（只许减）');bad++}
for(const k of SEE_OK)if(!used.s.has(k)){console.log('SEE_OK 里的 '+k+' 已不再靠没模拟键盘的文件免测（或已删）：从名单删掉（只许减）');bad++}
console.log(`input_audit: ${ids.size+nid.size} 个输入框, ${bad} 个问题`);process.exit(bad?1:0);
