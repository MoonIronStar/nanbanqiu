/* ===================== 赛后卡一步版（打完之后体验优化 1·2·4·6）· 开关后 =====================
 * 默认一切顺利，只求一件事：好印象 / 想再约，点「完成」就结束；难易放到之后、可不答。
 * 异常只有一个入口「这场有情况？」；少遇到、不再碰面只在「有件不舒服的事」里出现。
 * 完成后给过好印象或点过想再约 → 只问「下周同一时间？」（难易、手帐、徽章庆祝都不在这条链上）（走约 TA 邀约表单）。开关关时一切照旧；要球友偏好 v2 同开。 */
const NBQ_RECAP1_ON=nbqFF('NBQ_RECAP1_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_recap1');if(v==='1'||v==='0')return v==='1'}catch(_){}return NBQ_ENV==='staging'})());
const r1On=()=>NBQ_RECAP1_ON&&NBQ_PREF_V2_ON;
var R1_UPSET=null;   // 展开了「有件不舒服的事」的球局
const r1Until=g=>{const d=new Date(rcEnd(g)+GR.NS_WIN);return `${relDay(d)} ${hm(d)} 前`};
const r1Given=(gid,uid)=>(KUDOS.get(ME.id+'|'+uid+'|'+gid)||[]).filter(t=>t!=='like');

function r1Row(g,uid,solo){const gid=g.id,u=U(uid),got=r1Given(gid,uid),v=opinOf(ME.id,uid),more=v==='more',open=solo||RC_IMP.has(ME.id+'|'+uid+'|'+gid);
  const again=v==='less'?pv2Btn('less','少遇到 · 改',uid,gid,'pv-less')
    :`<button class="pv-again${more?' on':''}" data-rc="${more?'ok':'more'}" data-u="${uid}" data-g="${gid}">${more?'♥':'♡'} 想再约</button>`;
  const chips=`<div class="rc-imp">${IMP.map(x=>`<button data-rcx="tag" data-g="${gid}" data-u="${uid}" data-v="${x[0]}" class="${got.includes(x[0])?'on':''}">${x[1]} ${x[2]}</button>`).join('')}</div>`;
  // 一人一行：双打点名字才展开标签（方案 v3 U3）；单打标签直接摊开
  const ns=pv2NsOn(gid,uid),who=`${av(u)}<div><b>${esc(u.name)}</b>${solo||ns?'':`<small>${got.length?`已留 ${got.length} 个好印象`:'点名字留好印象'}</small>`}</div>`;
  const head=solo||ns?who:`<button class="r1-who" data-rcx="imp" data-g="${gid}" data-u="${uid}" aria-expanded="${open}">${who}</button>`;
  const body=ns?`<div class="rc-x"><span class="pv-mut">已反馈没来 · ${r1Until(g)}能撤回</span><button class="rc-xr" data-rcx="nsundo" data-g="${gid}" data-u="${uid}">撤回</button></div>`:open?chips:'';
  return `<div class="rc-p"><div class="rc-u">${head}<div class="pv-a">${again}</div></div>${body}</div>`}

function r1Odd(g,os){const gid=g.id,win=pv2NsOpen(g);let h='';
  // 两组（方案 v3 U6）：场次的事、让人不舒服的事
  h+='<p class="sn-p r1-grp">没打成 / 没来</p>';
  if(window.NBQ_CALLOFF)h+=pv2Btn('callrain','<b>这场没打成</b>',null,gid)+pv2Btn('callme','<b>我没去</b>',null,gid);
  h+=os.map(u=>!win||pv2NsOn(gid,u)?'':`<button data-rcx="ns" data-g="${gid}" data-u="${u}"><b>${pv2Name(u)} 没来</b></button>`).join('');
  if(!win)h+='<p class="sn-p">「没来」只能在结束后 48 小时内反馈，现在已经过了。</p>';
  h+=`<p class="sn-p r1-grp">让我不舒服</p><button data-r1="upset" data-g="${gid}"><b>有件不舒服的事</b></button>`;
  if(R1_UPSET===gid)h+=os.map(u=>`<button data-r1="who" data-g="${gid}" data-u="${u}">和 ${pv2Name(u)} 有关</button>`).join('');
  return `<div class="pv-menu pv-oddl">${h}</div>`}
// 「没来」单独一页确认（方案 v3 U8）：球局票根 + 两句后果 + 按钮写全
function r1NsSheet(gid,uid){const g=GAMES.find(x=>x.id===gid),c=V(g),n=pv2Name(uid),sure=g.capacity===2||g.host_id===ME.id;RC_NSASK=null;
  pv2Sheet(`<div class="sn-h">记 ${n} 没来？</div><div class="uf-g"><b>${hm(c.start)}</b><div><strong>${esc(c.v.short)}</strong><small>${relDay(c.start)}</small></div></div>
    <p class="sn-p">${sure?`${n} 会收到通知，可以申诉。通知不显示名字。`:'现在还不算数，要发起人或另一位球友也确认。'}</p><p class="sn-p">${r1Until(g)}能撤回${sure?'（发出的通知收不回）':''}。</p>
    <div class="pv-btns"><button class="btn btn-p w100" data-rcx="nsok" data-g="${gid}" data-u="${uid}">记 ${n} 没来</button><button class="btn btn-s w100" data-rcx="nsno" data-g="${gid}" data-u="${uid}">算了</button></div>`)}
// 捕获阶段接：「没来」不再交给 0310（它只会内嵌展开确认）；确认 / 算了照旧由 0310 记，记完回到赛后卡
document.addEventListener('click',e=>{const b=r1On()&&ME&&e.target.closest&&e.target.closest('[data-rcx]');if(!b)return;const k=b.dataset.rcx,gid=b.dataset.g;
  if(k==='ns'&&b.closest('.rc.r1')){e.stopPropagation();r1NsSheet(gid,b.dataset.u)}
  else if((k==='nsok'||k==='nsno')&&b.closest('.pv-sheet'))setTimeout(()=>pv2Back(gid),0)},true);

// 难易、手帐不主动问（方案 v3 U1）：只有填完后从球局详情重开这张卡时才出现
function r1Later(gid){const a=AFTER[gid+'|'+ME.id]||{};if(!a.closed)return '';
  return `<p class="r1-feel">这局打起来（可不答）</p><div class="rc-seg rc-feel">${[['hard','偏难'],['ok','刚好'],['easy','偏轻松']].map(([k,l])=>`<button data-r1="feel" data-g="${gid}" data-v="${k}" class="${a.feel===k?'on':''}">${l}</button>`).join('')}</div>
    ${rcGr(gid)===''?`<button class="pv-link" data-r1="note" data-g="${gid}">记一笔手帐</button>`:''}`}
function r1Card(gid){const g=GAMES.find(x=>x.id===gid),os=rcOthers(g,ME.id),h=rcHero(g,ME.id),solo=os.length===1;
  return `<div class="uf rc pv r1" data-g="${gid}"><div class="rc-hero"><div class="rc-num">第 <b>${h.n}</b> 场</div><p>${h.hl}</p></div>${aplCard(g,os[0])}
    <div class="rc-q"><span>${solo?`给 ${pv2Name(os[0])} 留个好印象`:'想再一起打吗？'}</span></div>
    <div class="rc-l">${os.map(u=>r1Row(g,u,solo)).join('')}</div>
    <p class="rc-priv">好印象记在对方的球员卡上，不显示名字</p>
    ${r1Later(gid)}<button class="btn btn-p w100" data-rc="done" data-g="${gid}">完成</button>
    <div class="pv-oddw">${pv2Btn('odd','这场有情况？',null,gid,'pv-link')}</div>${PV_ODD===gid?r1Odd(g,os):''}</div>`}
const _r1HTML=rcHTML;rcHTML=function(gid){return r1On()?r1Card(gid):_r1HTML(gid)};

// 展开的东西在屏幕外时滚进来
document.addEventListener('click',e=>{const b=r1On()&&e.target.closest&&e.target.closest('.rc.r1 [data-pv="odd"]');if(b)setTimeout(()=>{const x=document.querySelector('.rc.r1 .pv-oddl');if(x)x.scrollIntoView({block:'nearest'})},0)},true);
// ---------- 完成之后：下周同一时间？ ----------
const r1NextAt=g=>{let t=+new Date(g.starts_at)+7*864e5;while(t<=Date.now())t+=7*864e5;return new Date(t)};
function r1Pick(g){const os=rcOthers(g,ME.id).filter(u=>!pv2NsOn(g.id,u)&&!canInvite(u)&&!lessHas(ME.id,u));
  return os.find(u=>followHas(ME.id,u))||os.find(u=>r1Given(g.id,u).length)}
function r1After(gid,uid){const g=GAMES.find(x=>x.id===gid),s=r1NextAt(g),sent=rcOthers(g,ME.id).some(u=>r1Given(gid,u).length);
  return `<div class="uf r1a" data-g="${gid}" data-u="${uid}">${sent?'<div class="r1-fly" aria-hidden="true">🎾</div>':''}<div class="uf-h">${sent?'好印象送出去了':'记下了'}</div>
    <p class="uf-s">下周同一时间？</p><div class="uf-g"><b>${hm(s).slice(0,3)+(+hm(s).slice(3)<30?'00':'30')}</b><div><strong>${esc(V(g).v.short)}</strong><small>${relDay(s)} · 和 ${pv2Name(uid)}</small></div></div>
    <button class="btn btn-p w100" data-r1="next" data-g="${gid}" data-u="${uid}">约 ${pv2Name(uid)}</button>
    <button class="uf-q" data-r1="close">这次不约</button>
    </div>`}
function r1Next(gid){const g=GAMES.find(x=>x.id===gid),uid=g&&r1Pick(g);if(!uid)return false;UF_OPEN(r1After(gid,uid));UF_RENDER();return true}
// 「完成」仍走原来的保存和埋点，只换掉保存之后这一步（原来是手帐第二步 / 直接关）
const _r1Step2=rcStep2;rcStep2=function(gid){return r1On()?r1Next(gid):_r1Step2(gid)};   // 一步版不接「趁热复盘」
/* 邀约表单按「那场 + 7 天」填好：原有的「按上一场预填」在当天打完当天填卡时找不到下一个同星期的日子 */
function r1Invite(gid,uid){const g=GAMES.find(x=>x.id===gid);newInvite(uid);if(!g||!IVF||IVF.to!==uid)return;
  const s=r1NextAt(g),h=hm(s),t=h.slice(0,3)+(+h.slice(3)<30?'00':'30'),o=dOff(s);if(perOf(t)<0||o<0||o>7)return;
  Object.assign(IVF,{o,t,per:perOf(t),dur:DURS.includes(g.duration_min)?g.duration_min:90,game_type:g.game_type==='rally'?'rally':'singles',stranger:false,hint:''});setEnd(IVF);
  if(VEN[g.venue_id]){IVF.venue_id=g.venue_id;IVF.search=false}drawInviteForm()}
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-r1]');if(!b||!ME||!r1On())return;e.stopPropagation();e.preventDefault();
  const k=b.dataset.r1,el=b.closest('.r1a'),gid=b.dataset.g||(el&&el.dataset.g),uid=b.dataset.u;
  if(k==='upset'){const g=GAMES.find(x=>x.id===gid),os=rcOthers(g,ME.id);
    if(os.length===1)pv2Sheet(`<div class="sn-h">和 ${pv2Name(os[0])} 有关</div>${pv2Items(os[0],gid)}<div class="pv-btns">${pv2Btn('back','返回',null,gid,'btn btn-s w100')}</div>`);
    else{R1_UPSET=R1_UPSET===gid?null:gid;rcRedraw(gid)}return}
  if(k==='who'){pv2Sheet(`<div class="sn-h">和 ${pv2Name(uid)} 有关</div>${pv2Items(uid,gid)}<div class="pv-btns">${pv2Btn('back','返回',null,gid,'btn btn-s w100')}</div>`);return}
  if(k==='next'){r1Invite(gid,uid);return}
  if(k==='close'){UF_CLOSE();UF_RENDER();return}
  if(k==='note'){UF_OPEN(rc2HTML(gid,'row'));return}
  if(k==='feel'){const key=gid+'|'+ME.id,a=AFTER[key]=AFTER[key]||{},v=b.dataset.v,paint=()=>{const x=document.querySelector('.rc.r1'),now=(AFTER[key]||{}).feel;if(x)x.querySelectorAll('[data-r1="feel"]').forEach(n=>n.classList.toggle('on',n.dataset.v===now))   /* 读回会换掉 AFTER[key] 这个对象，不能读点击时抓的 a */};
    if(nbqOn()){if(a.feel!==v)nbqRecapFeel(gid,v).then(paint);return}
    a.feel=a.feel===v?null:v;paint()}},true);
