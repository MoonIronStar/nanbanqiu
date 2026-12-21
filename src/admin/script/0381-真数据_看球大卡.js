/* =====================================================================
 * 真数据 · 看球内容 · 首页大卡（#1006，方案 §6 A）：一套模板，加一张卡 = 填表。挂在「看球内容」页底部，保存 / 发布走 0380 的同一套。
 *   字段规则以 server/watch/content.mjs 为准。中间内容：line 存 body.text，quote 存 body.post（帖子编号），poll 存 body.poll。
 *   顺序 = 列表顺序（同时写进 order）。预览是示意：人数和帖子正文要上线后由前台取。
 * ===================================================================== */
const WTC_PICK={
  big:[['text','一段文字'],['countdown','倒计时到某天'],['sessionGoing','某场几人要去'],['playerFans','某球员几人关注']],
  body:[['line','一行说明'],['quote','引用一条帖子'],['poll','投票']],
  tone:[[1,'深绿'],[2,'深蓝'],[3,'红土'],[4,'紫']],
  target:[['day','某天赛程'],['session','某场次'],['player','某球员'],['post','某帖子'],['url','官网链接']]};
const WTC_TONE={1:'linear-gradient(150deg,#163A2C,#3F5A39)',2:'linear-gradient(150deg,#14304F,#2C5B7E)',3:'linear-gradient(150deg,#6E2F1C,#A8572F)',4:'linear-gradient(150deg,#33204F,#5E4580)'};
// 大字的值、按钮去向的值：按所选类型换输入框
const WTC_VAL={countdown:['日期','date'],sessionGoing:['场次','session'],playerFans:['球员','player'],text:['大字',''],
  day:['日期','date'],session:['场次','session'],player:['球员','player'],post:['帖子编号',''],url:['链接（https 官网）','']};
WTC_NEW.cards={tone:1,big:{kind:'text'},body:{kind:'line'},buttons:[]};
function wtcField(i,path,label,t,c){const v=path.split('/').reduce((o,k)=>o&&o[k],c),a=`data-wtcf="cards.${i}.${path}.${t}"${/(kind)$/.test(path)?' data-wtcre':''}${wtcCan()?'':' disabled'}`;
  let el;
  if(WTC_PICK[t]||t==='player'||t==='session'||t==='poll'){
    const list=WTC_PICK[t]||(t==='poll'?(WTC.work.polls||[]).map(p=>[p.id,p.title||p.id]):wtcOpts(t));
    const all=v&&!list.some(x=>String(x[0])===String(v))?[...list,[v,v+'（不存在）']]:list;
    el=`<select class="search" ${a} style="width:150px"><option value="">（选）</option>${all.map(([k,n])=>`<option value="${esc(String(k))}"${String(k)===String(v)?' selected':''}>${esc(n)}</option>`).join('')}</select>`
  }else el=`<input class="search" ${a}${t==='date'?' type="date"':t==='time'?' type="datetime-local"':''} value="${esc(String(v??''))}" style="width:${t==='time'?190:path==='title'||path==='body/text'?260:150}px">`;
  return `<label class="cap">${esc(label)} ${el}</label>`}
function wtcPreview(c){const big=c.big||{},body=c.body||{};
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Melbourne'}).format(new Date());
  const days=Math.round((Date.parse(big.value)-Date.parse(today))/864e5);
  const gone=big.kind==='countdown'&&days<0,num=big.kind==='countdown'?(!Number.isFinite(days)?'?':days>0?String(days):days===0?'今天':'—'):big.kind==='text'?big.value||'':'N',unit=big.kind==='countdown'?(days>0?'天后':gone?'已过期，前台不显示这张卡':''):c.unit||'';
  const poll=(WTC.work.polls||[]).find(p=>p.id===body.poll);
  const mid=body.kind==='quote'?'「引用的帖子正文」':body.kind==='poll'?(poll?[poll.title,...(poll.options||[]).map(o=>'○ '+(o.label||o))].join('\n'):'（还没选投票）'):body.text||'';
  return `<div style="width:300px;max-width:100%;border-radius:22px;padding:18px;color:#fff;background:${WTC_TONE[c.tone]||WTC_TONE[1]}">
  <div style="font-size:12px;opacity:.75">${esc(c.eyebrow||'')}</div>
  <div style="display:flex;gap:14px;align-items:center;margin:8px 0"><div style="text-align:center"><b style="font-size:40px;line-height:1.1">${esc(num)}</b><div style="font-size:12px;opacity:.75">${esc(unit)}</div></div>
  <b style="font-size:17px;border-left:1px solid rgba(255,255,255,.35);padding-left:14px">${esc(c.title||'（没有标题）')}</b></div>
  <div style="font-size:13px;white-space:pre-line;opacity:.9">${esc(mid)}</div>
  <div style="display:flex;gap:8px;margin-top:12px">${(c.buttons||[]).map((b,j)=>`<span style="border-radius:99px;padding:6px 14px;font-size:13px;${j?'border:1px solid rgba(255,255,255,.6)':'background:#fff;color:#1d2b24'}">${esc(b.label||'按钮')}</span>`).join('')}</div></div>`}
function wtcCard(c,i,n){const can=wtcCan(),big=c.big||{},body=c.body||{},f=(path,label,t='')=>wtcField(i,path,label,t,c);
  const btn=(k,label,extra,off)=>`<button class="btn sm" data-wtck="${k}" data-i="${i}"${extra||''}${off?' disabled':''}>${label}</button>`;
  const val=(path,kind)=>WTC_VAL[kind]?f(path,...WTC_VAL[kind]):'';
  return `<div style="border-top:1px solid var(--line);padding:12px 0;display:flex;flex-wrap:wrap;gap:16px">
  <div style="flex:1 1 360px;display:flex;flex-direction:column;gap:8px">
  <div class="rowacts" style="justify-content:flex-start;flex-wrap:wrap"><b>第 ${i+1} 张</b>${can?btn('up','↑ 前移','',!i)+btn('down','↓ 后移','',i===n-1)+btn('del','删掉这张'):''}</div>
  <div class="rowacts" style="justify-content:flex-start;flex-wrap:wrap">${f('id','编号（小写英文）')}${f('tone','配色','tone')}${f('from','开始显示（墨尔本时间）','time')}${f('to','结束','time')}</div>
  <div class="rowacts" style="justify-content:flex-start;flex-wrap:wrap">${f('eyebrow','眉题')}${f('title','标题')}</div>
  <div class="rowacts" style="justify-content:flex-start;flex-wrap:wrap">${f('big/kind','大字类型','big')}${val('big/value',big.kind)}${f('unit','单位')}</div>
  <div class="rowacts" style="justify-content:flex-start;flex-wrap:wrap">${f('body/kind','中间内容','body')}${body.kind==='poll'?f('body/poll','投票','poll'):body.kind==='quote'?f('body/post','帖子编号'):f('body/text','说明')}</div>
  ${(c.buttons||[]).map((b,j)=>`<div class="rowacts" style="justify-content:flex-start;flex-wrap:wrap">${f(`buttons/${j}/label`,`按钮 ${j+1} 文字`)}${f(`buttons/${j}/to/kind`,'去向','target')}${val(`buttons/${j}/to/value`,b.to&&b.to.kind)}${can?btn('delbtn','×',` data-j="${j}" title="删掉这个按钮"`):''}</div>`).join('')}
  ${can&&(c.buttons||[]).length<2?`<div>${btn('addbtn','＋ 加按钮')}</div>`:''}</div>
  <div data-wtcpv="${i}">${wtcPreview(c)}</div></div>`}
function wtcCards(){const list=WTC.work.cards||[];
  return `<div class="card"><div class="ch"><b>首页大卡</b><small>${list.length} 张</small>${wtcCan()?'<button class="btn sm" data-wtck="add" style="margin-left:auto">＋ 加一张卡</button>':''}</div>
  ${list.length?list.map((c,i)=>wtcCard(c,i,list.length)).join(''):'<p class="cap">还没有。</p>'}</div>`}
function wtcCardAct(k,i,j){const list=WTC.work.cards||(WTC.work.cards=[]),c=list[i];
  if(k==='add')list.push({id:'c'+Date.now().toString(36),...JSON.parse(JSON.stringify(WTC_NEW.cards))});
  if(k==='del'){if(!confirm('删掉这张大卡？（保存并发布后前台才会变）'))return;list.splice(i,1)}
  if(k==='up'||k==='down'){const to=i+(k==='up'?-1:1);[list[i],list[to]]=[list[to],list[i]]}
  if(k==='addbtn')(c.buttons||(c.buttons=[])).push({label:'',to:{kind:'day'}});
  if(k==='delbtn')c.buttons.splice(j,1);
  list.forEach((x,n)=>x.order=n+1);WTC.dirty=true;render()}
if(NBQ_MODE==='real')document.addEventListener('click',e=>{const t=e.target.closest&&e.target.closest('[data-wtck]');if(t&&!t.disabled)wtcCardAct(t.dataset.wtck,+t.dataset.i,+t.dataset.j)});
