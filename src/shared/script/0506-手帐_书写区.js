/* ===== 我的网球手帐：笔记书写区（#992 P1b-2，ADR 0025 D7 / D8）=====
 * 逻辑从冻结原型 v68 的 nbox / nbEnter / nbTap 复制：一条一行；回车把这一句变成上面的一条，类别沿用上一条；
 *   提到六项自动标上（grAutoSkill），手点过分项就不再自动改（点自动选中的那项 = 确认，手点过的再点才取消）；点已有一条 = 浅灰底，可改类、分项或删除。卡片 / 弹层 / 详情三处同一套。
 * 状态挂在 SZ.nb[key] = {L:[{id?,kind,skill,body}], k:当前类别, s:当前分项, man:手点过分项, e:正在改第几条(-1 = 没有), t:框里还没回车的字}；只是草稿（只在内存，重画时放回框里），记下时随记录写服务器。
 * 改 DOM 只动「已写的几条」和标签行，不碰输入框本身（组字中不重画，ADR 0023 G3）。回车判断走 nbqImeEnter（组字中 / 229 / 刚结束组字 400ms 内都不算）。 */
const GR_NK=['good','fix','idea'];
const GR_KD={good:['小进步','今天有什么进步或收获？'],fix:['想改进','有哪些地方需要多练习？'],idea:['小领悟','有什么小领悟？']};
const GR_SKN={serve:'发球',forehand:'正手',backhand:'反手',volley:'截击',footwork:'步伐',mental:'心态'};
const SZ={open:false,yr:null,months:3,hl:null,S:null,last:'play',nb:{},bye:null,pg:null,force:false,tab:'log',skv:null,skf:'all',av:null,rv:null,rvOff:0,nd:{}};
const szNbNew=(L,k)=>({L:L||[],k:k||'good',s:'',man:0,e:-1,t:''});
const szNbOf=key=>SZ.nb[key]||(SZ.nb[key]=szNbNew());
const szNbLine=(x,i,on)=>`<div class="sz-nl${on?' on':''}"><button type="button" class="sz-nli" data-zn="${i}"><i class="sz-kd ${x.kind}"></i><span>${esc(x.body)}<small>${GR_KD[x.kind][0]}${x.skill?' · '+GR_SKN[x.skill]:''}</small></span></button>${on?`<button type="button" class="sz-nx" data-zx="${i}">删除</button>`:''}</div>`;
function szNbTags(n){const c=n.e>=0?n.L[n.e]:{kind:n.k,skill:n.s};
  return `<div class="sz-tg">${GR_NK.map(x=>`<button type="button" data-zk="${x}" class="${c.kind===x?'on':''}"><i class="sz-kd ${x}"></i>${GR_KD[x][0]}</button>`).join('')}</div>`
    +`<div class="sz-tg sz-sk">${GR_SK.map(x=>`<button type="button" data-zs="${x}" class="${(c.skill||'')===x?'on':''}">${GR_SKN[x]}</button>`).join('')}</div>`}
const szNbLs=n=>n.L.map((x,i)=>szNbLine(x,i,i===n.e)).join('');
const szNbox=key=>{const n=szNbOf(key);const w=typeof szWrOn==='function'&&szWrOn();return `<div class="sz-nb${w?' sz-went':''}" data-nb="${key}"><div class="sz-nls">${szNbLs(n)}</div><textarea data-zci class="sz-ci"${w?' readonly':''} rows="2" maxlength="300" enterkeyhint="enter" placeholder="${GR_KD[n.k][1]}">${esc(n.t||'')}</textarea><div class="sz-nbt">${szNbTags(n)}</div></div>`};
function szNbDraw(box){const n=szNbOf(box.dataset.nb);box.querySelector('.sz-nls').innerHTML=szNbLs(n);box.querySelector('.sz-nbt').innerHTML=szNbTags(n);box.querySelector('.sz-ci').placeholder=GR_KD[n.k][1];const g=box.closest('.sz-cd,.rc2');const c=box.querySelector('.sz-wc');if(c)c.textContent=box.querySelector('.sz-ci').value.trim()?GR_KD[n.k][0]+(n.s?' · '+GR_SKN[n.s]:''):'';g&&g.querySelectorAll('[data-a=szPenSave],[data-z2=save]').forEach(b=>b.classList.toggle('idle',!szNbAll(box).length))}   // 没写字时「记下」是灰的（V68 .fb1.idle），仍可点（点了聚焦输入框）
// 记下时：已成条的 + 输入框里还没回车的那句
function szNbAll(box){if(!box)return[];const n=szNbOf(box.dataset.nb),t=box.querySelector('.sz-ci').value.trim();
  return[...n.L.map(x=>({...x})),...(t?[{kind:n.k,skill:n.s||null,body:t.replace(/\s*\n\s*/g,' ')}]:[])]}
function szNbEnter(box){const n=szNbOf(box.dataset.nb),ta=box.querySelector('.sz-ci'),L=ta.value.split('\n').map(x=>x.trim()).filter(Boolean);if(!L.length)return;
  L.forEach((t,i)=>n.L.push({kind:n.k,skill:(i?grAutoSkill(t):n.s)||null,body:t.slice(0,300)}));n.s='';n.man=0;n.e=-1;n.t='';ta.value='';ta.style.height='';szNbDraw(box);if(box.closest('.sz-wp'))szWrFollow(box,true);ta.focus({preventScroll:true})}
function szNbInput(ta){const box=ta.closest('.sz-nb'),n=szNbOf(box.dataset.nb);n.e=-1;n.t=ta.value;if(!n.man)n.s=grAutoSkill(ta.value);szNbDraw(box);ta.style.height='auto';ta.style.height=Math.min(220,ta.scrollHeight)+'px'}
function szNbTap(box,d){const n=szNbOf(box.dataset.nb);
  if(d.zn!=null)n.e=n.e===+d.zn?-1:+d.zn;
  else if(d.zx!=null){n.L.splice(+d.zx,1);n.e=-1}
  else if(d.zk){if(n.e>=0)n.L[n.e].kind=d.zk;else n.k=d.zk}
  else if(d.zs){const c=n.e>=0?n.L[n.e]:null;if(c)c.skill=c.skill===d.zs?null:d.zs;else{n.s=n.s===d.zs&&n.man?'':d.zs;n.man=1}}
  szNbDraw(box);if(n.e<0&&d.zx==null)box.querySelector('.sz-ci').focus({preventScroll:true})}
if(typeof document!=='undefined'){
  document.addEventListener('click',e=>{const t=e.target.closest&&e.target.closest('button'),box=t&&t.closest('.sz-nb');if(!box)return;const d=t.dataset;if(d.zk||d.zs||d.zn!=null||d.zx!=null)szNbTap(box,d)});
  document.addEventListener('input',e=>{if(e.target.classList&&e.target.classList.contains('sz-ci'))szNbInput(e.target)});
  // 回车 = 成一条（不是提交）；⌘/Ctrl + 回车 = 记下；Shift + 回车 = 换行
  document.addEventListener('keydown',e=>{const ta=e.target;if(e.key!=='Enter'||!ta.classList||!ta.classList.contains('sz-ci'))return;
    if(typeof nbqImeEnter==='function'?nbqImeEnter(e):(e.isComposing||e.keyCode===229))return;
    if(e.metaKey||e.ctrlKey){e.preventDefault();const b=document.querySelector('.sz-wp [data-zw="ok"]')||document.querySelector('.sz-sh [data-a="szSave"]');if(b)b.click();return}
    if(e.shiftKey)return;e.preventDefault();szNbEnter(ta.closest('.sz-nb'))})}
