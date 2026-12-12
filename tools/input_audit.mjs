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
for(const [k,v] of [...Object.entries(spec),...Object.entries(noid)]){const o=v.open,ex=typeof o==='string'&&/^免[:：]/.test(o),see0=ex&&(o.match(/见 (tests\/frontend\/[\w.-]+\.js)/)||[])[1],see=see0!=='tests/frontend/input_visible.js'&&see0;
 if(typeof o!=='string'||!o.trim()){console.log('缺打开方式 open（打开脚本，或「免：理由」）：'+k);bad++}
 else if(ex&&!['D','E'].includes(v.键盘)&&!/^免[:：]\s*不可达/.test(o)&&!(see&&fs.existsSync(path.join(R,see))&&mentions(fs.readFileSync(path.join(R,see),'utf8'),v.sel||k))){console.log('A / B / C 类不能免测（除非「免：不可达…」或「免：见 tests/frontend/某.js」且该文件提到它）：'+k);bad++}}
console.log(`input_audit: ${ids.size+nid.size} 个输入框, ${bad} 个问题`);process.exit(bad?1:0);
