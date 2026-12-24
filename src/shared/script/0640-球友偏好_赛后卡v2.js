/* ===================== 球友偏好 v2（ADR 0031）：赛后卡、不再碰面、少遇到说明、偏好页 · 开关后 =====================
 * 开关关时一切照旧。「想再约」复用 data-rc / data-pcp 的现有处理（保存和埋点不变）；「少遇到」先出说明面板再生效；
 * 「不再碰面」就是屏蔽（blocks）：一次点击生效，回执说清后果并可撤销。原因和「私信单独静音」要等 S2 迁移，这里不做。 */
const NBQ_PREF_V2_ON=nbqFF('NBQ_PREF_V2_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_prefv2');if(v==='1'||v==='0')return v==='1'}catch(_){}return NBQ_ENV==='staging'})());
const pv2Name=uid=>esc(((U(uid)||{}).name||'').split(' ')[0]);
var PV_MENU=null,PV_ODD=null;   // 展开着的「···」菜单（球友 id 或 球局|球友）、「这场有情况？」（球局 id）

// ---------- 存取 ----------
/* opt = {reason,mute}，只有少遇到带；不带 = 旧写法（服务端按少遇到即静音处理） */
function pv2Save(uid,v,gid,opt){if(nbqOn())return gid?nbqRecapPref(gid,uid,opt?{pref:v,...opt}:v):nbqPrefSet(uid,v,opt);setOpin(ME.id,uid,v,gid||null,opt);return Promise.resolve(true)}
const PV_WHY=[['level','水平不太合'],['style','打法不合拍'],['reliability','不守时或不守约'],['uncomfortable','让我不舒服']];
const pv2Why=uid=>((PV_WHY.find(x=>x[0]===(OPIN[ME.id+'>'+uid]||{}).reason))||[])[1]||'';
function pv2Block(uid,on){if(nbqOn())return nbqBlock(uid,on);api[on?'block':'unblock'](uid);return Promise.resolve(true)}
// 已经一起报名、还没开打、且不是我发起的局
const pv2Future=uid=>GAMES.filter(g=>g.status!=='cancelled'&&+new Date(g.starts_at)>Date.now()&&g.host_id!==ME.id&&[ME.id,uid].every(u=>PARTS.some(p=>p.game_id===g.id&&p.user_id===u&&p.status==='approved')));
function pv2Back(gid){UF_CLOSE();if(gid&&rcEligible(GAMES.find(x=>x.id===gid),ME.id))rcOpen(gid);else UF_RENDER()}
const pv2Sheet=h=>UF_OPEN(`<div class="softno pv-sheet">${h}</div>`);
const pv2Btn=(k,label,uid,gid,cls='',extra='')=>`<button class="${cls}" data-pv="${k}"${uid?` data-u="${uid}"`:''}${gid?` data-g="${gid}"`:''}${extra}>${label}</button>`;

// ---------- 不再碰面 ----------
async function pv2NoMeet(uid,gid){const fut=pv2Future(uid);PV_MENU=null;
  if(!await pv2Block(uid,true)||!ME)return;
  const n=pv2Name(uid),leave=fut.map(g=>{const c=V(g);return `<p class="sn-p pv-fut" data-fut="${g.id}">你们还在 ${relDay(c.start)} ${hm(c.start)} · ${esc(c.v.short)} 这场里 ${pv2Btn('leave','退出这场',uid,g.id,'pv-link')}</p>`}).join('');
  pv2Sheet(`<div class="sn-h">好，往后你们不会再碰面了</div>
    <ul class="pv-ul"><li>你看不到 ${n} 的局，${n} 也看不到你的局，别人组的局里也不会同场</li><li>${n} 的消息不会再打扰你</li><li>${n} 不会收到任何通知，也看不出来</li></ul>${leave}
    <div class="pv-btns">${pv2Btn('back','好的',null,gid,'btn btn-p w100')}${pv2Btn('unblock','撤销',uid,gid,'btn btn-s w100')}</div>
    <p class="sn-p">遇到让你不安的事？${pv2Btn('tell','告诉我们',uid,null,'pv-link')}</p>`)}

// ---------- 少遇到 ----------
function pv2LessPanel(uid,gid){const n=pv2Name(uid),cur=OPIN[ME.id+'>'+uid]||{},was=cur.v==='less',why=was?cur.reason:null,mute=was&&cur.mute!==false;PV_MENU=null;
  pv2Sheet(`<div class="sn-h">少遇到 ${n}</div><p class="sn-p">只有你知道。${n} 不会收到通知，看到的页面也和平时一样。</p><details class="pv-how"><summary>了解会怎样</summary>
    <ul class="pv-ul"><li>${n} 想加入你发的局，要先经过你同意</li><li>${n} 不能约你打球</li><li>${n} 发的局排在后面</li><li>${n} 在一场局里时，你会先看到提示</li></ul></details>
    ${pv2Btn('mute',`<span>${n} 的私信也不提醒我<small>同一局开打前后照常提醒</small></span>`,uid,gid,'pv-mute'+(mute?' on':''),` aria-pressed="${mute}"`)}
    <p class="sn-p">为什么？（选填，只有你看到）</p><div class="pv-why">${PV_WHY.map(([k,l])=>pv2Btn('why',l,uid,gid,why===k?'on':'',` data-v="${k}" aria-pressed="${why===k}"`)).join('')}</div>
    <div class="pv-hurt"${why==='uncomfortable'?'':' hidden'}><p class="sn-p">遇到让你不安的事，可以不再碰面，或告诉我们。</p>${pv2Btn('nomeet','不再碰面',uid,gid,'btn btn-s w100')}${pv2Btn('tell','告诉我们',uid,null,'btn btn-s w100')}</div>
    <div class="pv-btns">${pv2Btn('lessok',was?'保存':'确定少遇到',uid,gid,'btn btn-p w100')}${was?pv2Btn('ok','取消少遇到',uid,gid,'btn btn-s w100'):''}${pv2Btn('back','返回',null,gid,'btn btn-s w100')}</div>`)}
var PV_PREV=null;   // 撤销用：改之前的值、原因、是否静音
async function pv2Less(uid,gid,opt){const c=OPIN[ME.id+'>'+uid]||{},prev=c.v||'ok';PV_PREV={v:prev,opt:prev==='less'?{reason:c.reason||null,mute:c.mute!==false}:null};
  if(!await pv2Save(uid,'less',gid,opt)||!ME)return;
  if(prev!=='less')track('pref_set',{target_uid:uid,value:'less',prev,via:gid?'recap':'card'});
  pv2Sheet(`<div class="sn-h">已设为少遇到</div><p class="sn-p">只有你知道。随时可以在球员卡上改回来。</p>
    <div class="pv-btns">${pv2Btn('back','好的',null,gid,'btn btn-p w100')}${pv2Btn('undo','撤销',uid,gid,'btn btn-s w100')}</div>${pv2Btn('lesswhy','说说原因',uid,gid,'pv-link')}`)}

// ---------- 「···」菜单 ----------
function pv2Items(uid,gid){return `<div class="pv-menu">${pv2Btn('nomeet','<b>不再碰面</b><small>往后互相看不到，对方看不出来</small>',uid,gid)}${lessHas(ME.id,uid)?pv2Btn('ok','<b>取消少遇到</b><small>改回原来的样子</small>',uid,gid):pv2Btn('less','<b>少遇到…</b><small>对方进你的局要你同意</small>',uid,gid)}${pv2Btn('tell','<b>告诉我们</b><small>让你不舒服的事</small>',uid,gid)}</div>`}
function pv2Acts(uid,gid,attr){const v=opinOf(ME.id,uid),key=(gid||'')+'|'+uid,more=v==='more';
  const main=v==='less'?pv2Btn('less','少遇到 · 改',uid,gid,'pv-less'):`<button class="pv-again${more?' on':''}" ${attr}="${more?'ok':'more'}" data-u="${uid}"${gid?` data-g="${gid}"`:''}>${more?'♥':'♡'} 想再约</button>`;
  return {key,head:`<div class="pv-a">${main}${pv2Btn('menu','···',uid,gid,'pv-dots',' aria-label="更多"')}</div>`,menu:PV_MENU===key?pv2Items(uid,gid):''}}

// ---------- 赛后卡 ----------
const pv2NsOn=(gid,uid)=>(NS[nsKey(gid,uid)]||new Set()).has(ME.id);
const pv2NsOpen=g=>Date.now()-rcEnd(g)<GR.NS_WIN;
function pv2Row(gid,uid,solo){const u=U(uid),a=pv2Acts(uid,gid,'data-rc'),k=ME.id+'|'+uid+'|'+gid,given=(KUDOS.get(k)||[]),got=given.filter(t=>t!=='like'),open=solo||RC_IMP.has(k);
  const chips=`<div class="rc-imp">${IMP.map(x=>`<button data-rcx="tag" data-g="${gid}" data-u="${uid}" data-v="${x[0]}" class="${given.includes(x[0])?'on':''}">${x[1]} ${x[2]}</button>`).join('')}</div>`;
  const body=pv2NsOn(gid,uid)?`<div class="rc-x"><span class="pv-mut">已反馈没来</span><button class="rc-xr" data-rcx="nsundo" data-g="${gid}" data-u="${uid}">撤回</button></div>`
    :solo?chips:`<div class="rc-x"><button class="rc-xl${got.length?' on':''}" data-rcx="imp" data-g="${gid}" data-u="${uid}">${got.length?`已留 ${got.length} 个好印象`:'＋ 留个好印象'}</button></div>${open?chips:''}`;
  return `<div class="rc-p"><div class="rc-u">${av(u)}<div><b>${esc(u.name)}</b><small>UTR ${f1(u.ntrp)}</small></div>${a.head}</div>${a.menu}${body}</div>`}
function pv2OddHTML(g,os){const open=pv2NsOpen(g),gid=g.id;let h='';
  /* 「这场没打成 / 我没去」的实现挂在 window.NBQ_CALLOFF（0641 里定义），有定义才出这两项；本文件不声明，避免重复声明 */
  if(window.NBQ_CALLOFF)h+=pv2Btn('callrain','<b>这场没打成</b><small>下雨、场地问题、临时作罢</small>',null,gid)+pv2Btn('callme','<b>我没去</b>',null,gid);
  h+=os.map(u=>{if(pv2NsOn(gid,u))return '';if(!open)return '';const n=pv2Name(u),k=ME.id+'|'+u+'|'+gid;
    if(RC_NSASK===k){const sure=g.capacity===2||g.host_id===ME.id;return `<div class="rc-ns"><p>确认 ${n} 没有到场？${sure?`${n} 会收到通知，可以申诉。通知不显示名字。`:'还需要发起人或另一位球友确认才算数。'}</p><div><button data-rcx="nsok" data-g="${gid}" data-u="${u}">确认没来</button><button data-rcx="nsno" data-g="${gid}" data-u="${u}">算了</button></div></div>`}
    return `<button data-rcx="ns" data-g="${gid}" data-u="${u}"><b>${n} 没来</b><small>结束后 48 小时内可反馈</small></button>`}).join('');
  if(!open)h+='<p class="sn-p">「没来」只能在结束后 48 小时内反馈，现在已经过了。</p>';
  h+=os.length===1?pv2Btn('tell','<b>有让我不舒服的事</b>',os[0],gid):'<p class="sn-p">想告诉我们某位球友的事，点那个人右边的「···」。</p>';
  return `<div class="pv-menu pv-oddl">${h}</div>`}
const _pvRcHTML=rcHTML;rcHTML=function(gid){if(!NBQ_PREF_V2_ON)return _pvRcHTML(gid);
  const g=GAMES.find(x=>x.id===gid),c=V(g),me=ME.id,a=AFTER[gid+'|'+me]||{},os=rcOthers(g,me),h=rcHero(g,me),solo=os.length===1;
  const q=solo?`给 ${pv2Name(os[0])} 留个好印象`:'想再一起打吗？';
  return `<div class="uf rc pv" data-g="${gid}"><div class="rc-hero"><small>${relDay(c.start)} ${hm(c.start)} · ${esc(c.v.short)}</small><div class="rc-num">第 <b>${h.n}</b> 场</div><p>${h.hl}</p>${bdgRecapHTML()}</div>
    <div class="rc-q"><span>${q}</span></div>
    <div class="rc-l">${os.map(u=>pv2Row(gid,u,solo)).join('')}</div>
    <div class="rc-q">这局对你来说</div><div class="rc-seg rc-feel">${[['hard','偏难'],['ok','刚好'],['easy','偏轻松']].map(([k,l])=>`<button data-rc="feel" data-g="${gid}" data-v="${k}" class="${a.feel===k?'on':''}">${l}</button>`).join('')}</div>
    <p class="rc-priv">想再约、少遇到只有你知道。好印象会记在对方的球员卡上，不显示名字。<br>点过的都已保存，7 天内能改。</p>
    <button class="btn btn-p w100" data-rc="done" data-g="${gid}">好了</button>
    <div class="pv-oddw">${pv2Btn('odd','这场有情况？',null,gid,'pv-link')}</div>${PV_ODD===gid?pv2OddHTML(g,os):''}</div>`};

// ---------- 球员卡 ----------
const _pvPc=pcPrivHTML;pcPrivHTML=function(uid){if(!NBQ_PREF_V2_ON)return _pvPc(uid);const a=pv2Acts(uid,null,'data-pcp'),v=opinOf(ME.id,uid);
  return `<div class="pcp pv" data-u="${uid}"><div class="pcp-h"><b>你和 TA</b><small>只有你知道，对方不会收到通知</small></div>${a.head}${a.menu}${v==='more'?'<p class="rc-lh">你想再一起打</p>':v==='less'?'<p class="rc-lh">你设过少遇到</p>':''}</div>`};

// ---------- 申请卡 ----------
const _pvRqTags=rqTags;rqTags=function(u){if(!NBQ_PREF_V2_ON)return _pvRqTags(u);
  const why=lessHas(ME.id,u.id)&&pv2Why(u.id),h=_pvRqTags(u).replace('你设过多遇到','你想再约').replace('你设过少遇到',why?'你设过少遇到 · '+why:'你设过少遇到'),more=pv2Btn('sheet','···',u.id,null,'pv-dots',' aria-label="更多"');
  return h?h.replace(/<\/div>$/,more+'</div>'):`<div class="rq-ts">${more}</div>`};
function pv2MenuSheet(uid){pv2Sheet(`<div class="sn-h">${esc((U(uid)||{}).name||'')}</div>${pv2Items(uid,null)}`)}

// ---------- 阵容提示：局里有我设过少遇到的人（不写名字、不标头像） ----------
const _pvPass=passHTML;passHTML=function(c){const h=_pvPass(c);if(!NBQ_PREF_V2_ON||!ME||c.status==='cancelled'||+new Date(c.starts_at)<=Date.now())return h;
  return PARTS.some(p=>p.game_id===c.id&&p.status==='approved'&&p.user_id!==ME.id&&lessHas(ME.id,p.user_id))?h+'<p class="pv-hint">这局有你设过少遇到的球友</p>':h};

// ---------- 球友偏好页（我的 › 设置） ----------
function pv2Prefs(){const rows=v=>Object.keys(OPIN).filter(k=>k.startsWith(ME.id+'>')&&OPIN[k].v===v).map(k=>k.split('>')[1]).filter(u=>U(u)&&!blockedPair(ME.id,u));
  const grp=(v,title,btn)=>{const l=rows(v);return `<p class="sn-p"><b>${title}（${l.length}）</b></p>${l.map(u=>`<div class="pv-pr">${av(U(u))}<b>${esc(U(u).name)}${v==='less'&&pv2Why(u)?`<small>${pv2Why(u)}</small>`:''}</b>${pv2Btn('unset',btn,u,null,'pv-link')}</div>`).join('')||'<p class="sn-p">打完球后可以在这里看到你的选择。</p>'}`};
  pv2Sheet(`<div class="sn-h">球友偏好</div><p class="sn-p">这些设置只有你知道，对方不会收到通知。</p>${grp('more','想再一起打','取消')}${grp('less','少遇到','改回随缘')}`)}
function pv2SetEntry(cls){return ME&&NBQ_PREF_V2_ON?`<button class="${cls}" data-pv="prefs"><span class="ico" style="background:#2F8F5B"><svg><use href="#i-cal"/></svg></span><span class="v">球友偏好<small>想再约、少遇到</small></span></button>`:''}

// ---------- 屏蔽改名不再碰面 ----------
function pv2Word(old,nu){return NBQ_PREF_V2_ON?nu:old}
function pv2ChatLink(t){return NBQ_PREF_V2_ON&&t.type==='dm'?` · <a data-pv="nomeet" data-u="${cxOther(t)}">不再碰面</a>`:''}
const _pvOpenBlock=openBlock;openBlock=function(uid){return NBQ_PREF_V2_ON?pv2NoMeet(uid,null):_pvOpenBlock(uid)};
const _pvBlockList=openBlocklist;openBlocklist=function(){_pvBlockList();if(!NBQ_PREF_V2_ON)return;
  document.querySelectorAll('.sh-t,.m-t').forEach(el=>{if(el.textContent.includes('屏蔽名单'))el.textContent='不再碰面的人'});
  document.querySelectorAll('[data-a="unblock"]').forEach(b=>b.textContent='恢复')};

// ---------- 举报提交后顺手给「不再碰面」 ----------
const _pvRep=repSubmit;repSubmit=async function(reason){const c=REPCUR;await _pvRep(reason);
  if(!NBQ_PREF_V2_ON||!c||c.type!=='user'||REPCUR||!ME||ME.blocked.has(c.id))return;
  pv2Sheet(`<div class="sn-h">已收到，我们会在 24 小时内处理</div><p class="sn-p">要不要往后也不再碰面？</p>
    <div class="pv-btns">${pv2Btn('nomeet','不再碰面',c.id,null,'btn btn-p w100')}${pv2Btn('close','不用了',null,null,'btn btn-s w100')}</div>`)};

// ---------- 点击 ----------
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-pv]');if(!b||!ME||!NBQ_PREF_V2_ON)return;e.stopPropagation();e.preventDefault();
  const k=b.dataset.pv,uid=b.dataset.u,gid=b.dataset.g||null;
  const redraw=()=>{if(b.closest('.rc'))rcRedraw(gid);else{const el=b.closest('.pcp');if(el)el.outerHTML=pcPrivHTML(el.dataset.u)}};
  if(k==='menu'){const key=(gid||'')+'|'+uid;PV_MENU=PV_MENU===key?null:key;redraw();return}
  if(k==='odd'){PV_ODD=PV_ODD===gid?null:gid;rcRedraw(gid);return}
  if(k==='sheet'){pv2MenuSheet(uid);return}
  if(k==='prefs'){pv2Prefs();return}
  if(k==='nomeet'){pv2NoMeet(uid,gid);return}
  // 少遇到一键生效（方案 v3 U7）；已经是少遇到（「改」）才开面板
  if(k==='less'){if(lessHas(ME.id,uid))pv2LessPanel(uid,gid);else{PV_MENU=null;pv2Less(uid,gid,{reason:null,mute:false})}return}
  if(k==='lesswhy'){pv2LessPanel(uid,gid);return}
  if(k==='lessok'){const s=b.closest('.pv-sheet'),w=s.querySelector('.pv-why .on');pv2Less(uid,gid,{reason:w?w.dataset.v:null,mute:!!s.querySelector('.pv-mute.on')});return}
  if(k==='mute'){b.setAttribute('aria-pressed',b.classList.toggle('on'));return}
  if(k==='why'){const s=b.closest('.pv-sheet'),on=!b.classList.contains('on');s.querySelectorAll('.pv-why button').forEach(x=>{x.classList.toggle('on',on&&x===b);x.setAttribute('aria-pressed',on&&x===b)});
    s.querySelector('.pv-hurt').hidden=!(on&&b.dataset.v==='uncomfortable');return}
  if(k==='ok'){PV_MENU=null;pv2Save(uid,'ok',gid).then(()=>{if(!ME)return;if(b.closest('.pv-sheet'))pv2Back(gid);else redraw()});return}
  if(k==='undo'){const q=PV_PREV||{v:'ok'};pv2Save(uid,q.v,gid,q.opt).then(ok=>{if(ok&&ME){pv2Back(gid);toast('已撤销')}});return}
  if(k==='unset'){pv2Save(uid,'ok',null).then(ok=>{if(ok&&ME)pv2Prefs()});return}
  if(k==='back'){pv2Back(gid);return}
  if(k==='close'){UF_CLOSE();UF_RENDER();return}
  if(k==='unblock'){pv2Block(uid,false).then(ok=>{if(ok&&ME){pv2Back(gid);toast('已撤销')}});return}
  if(k==='leave'){(async()=>{if(nbqOn()){if(!await nbqLeave(gid))return}else api.leave(gid);const p=b.closest('.pv-fut');if(p)p.textContent='已退出这场';render()})();return}
  if(k==='tell'){PV_MENU=null;repOpen('user',uid,'card');return}
  if(k==='callrain'){window.NBQ_CALLOFF.open(gid,'rain');return}
  if(k==='callme'){window.NBQ_CALLOFF.open(gid,'me')}},true);
