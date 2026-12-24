/* ===== 一月看球：发帖弹层（#1006 §9 #18）=====
 * 场次页（我要去之后）和球员圈底部「发帖 / 约一起看」→ 底部弹层：一句话（≤60 字）→ POST /api/watch/posts {text, session?, player?}（幂等）。
 * 失败：提示、弹层和字都留着。场次页里「N 位球友要去」点开可以「不去了」。约一起看（#26）同一个弹层多选场次（球员圈）、时间、地点、人数，发成功直接进详情。 */
/* B2（梳理 v2 §4.2，开关 NBQ_AO_LOGIN_ON：正式站默认关、测试库默认开）：没登录点发帖 / 约一起看 / 加入，直接去登录并写清「不登录也能看」，登录完接着开弹层 */
const NBQ_AO_LOGIN_ON=nbqFF('NBQ_AO_LOGIN_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_ao_login');if(v==='1'||v==='0')return v==='1'}catch(_){}return typeof NBQ_ENV!=='undefined'&&NBQ_ENV==='staging'})());
const AO_LOGIN_TIP='不登录也能看；发帖、约看要用澳洲手机号登录';
const aoNeedLogin=next=>{if(!NBQ_AO_LOGIN_ON||aoUid())return false;openAuth(()=>{if(aoUid())next()},AO_LOGIN_TIP);return true};
let AO_NF=null;   // 正在写的帖子 {session?, player?, text, sending, meet?:{at,place,max}, days?}
const aoComposeDock=w=>{const a=w.session?` data-s="${esc(w.session)}"`:` data-p="${esc(w.player)}"`;
  return `<div class="ao-dock ao-acts"><button class="ao-cta ao-line" data-ao="compose"${a}>发帖</button><button class="ao-cta" data-ao="yue"${a}>约一起看</button></div>`};
/* 时间 / 地点：内容里配了用内容的，没配用原型 v36 的固定值（和服务端同一套，api_spec「发起约看」） */
const AO_TIMES={d:['09:45','10:45','11:15'],n:['17:00','17:45','18:30']},AO_PLACES=['Garden Square 入口','Birrarung Marr 入口','Grand Slam Oval'];
const aoTimes=k=>{const t=aoSessionParts(k).night?'n':'d',l=AO.doc&&AO.doc.meetTimes&&AO.doc.meetTimes[t];return l&&l.length?l:AO_TIMES[t]};
const aoPlaces=()=>{const l=((AO.doc&&AO.doc.places)||[]).map(x=>x&&x.label).filter(Boolean);return l.length?l:AO_PLACES};
/* 球员圈发起时让人挑场次：他还没过去的出场日的日场，最多 3 个；还没有预测就给最近 3 个日场 */
function aoMeetDays(k){const open=(AO.doc.sessions||[]).map(s=>s&&s.key).filter(x=>x&&!aoSessionParts(x).night&&!aoPast(x)).sort(),mine={};
  (AO.doc.slots||[]).filter(s=>s.player===k).forEach(s=>(s.dates||[]).forEach(d=>mine[d]=1));
  (AO.doc.matches||[]).filter(m=>m.a===k||m.b===k).forEach(m=>mine[aoSessionParts(m.session).day]=1);
  const hit=open.filter(x=>mine[aoSessionParts(x).day]);return (hit.length?hit:open).slice(0,3)}
const aoChips=(key,list)=>`<div class="ao-chips" role="group">${list.map(([v,t])=>`<button class="${AO_NF.meet[key]===v?'on':''}" aria-pressed="${AO_NF.meet[key]===v}" data-aop="opt" data-key="${key}" data-val="${esc(v)}">${esc(t)}</button>`).join('')}</div>`;
const aoH5=t=>`<h5 class="ao-vh2">${t}</h5>`,aoSame=l=>l.map(x=>[x,x]);
function aoComposeHTML(){const f=AO_NF,c=f.player&&AO.doc&&aoPlayer(AO.doc,f.player),m=f.meet,ses=m?m.k:f.session;
  return `<div class="ao-ps"><h3>${m?'约一起看':'发帖'}</h3><p class="ao-lat">${esc([c&&c.name,ses&&aoSesShort(ses)].filter(Boolean).join(' · '))}</p>
  <textarea id="aoText" class="ao-text" maxlength="60" rows="2" aria-label="${m?'标题':'内容'}" placeholder="${m?'一句话说说怎么看':'想问什么、想说什么'}">${esc(f.text)}</textarea>
  ${m?`${f.days?aoH5('哪一场')+aoChips('k',f.days.map(k=>[k,aoSesShort(k)])):''}${aoH5('碰头时间')}${aoChips('at',aoSame(aoTimes(m.k)))}${aoH5('碰头地点')}${aoChips('place',aoSame(aoPlaces()))}${aoH5('想约几个人')}${aoChips('max',[['2','2 人'],['4','4 人'],['6','6 人'],['0','不限']])}`:''}
  <button class="ao-cta ao-pub" data-aop="pub"${f.text.trim()&&!f.sending?'':' disabled'}>发布</button><button class="ao-quiet" data-aop="x">取消</button></div>`}
function aoCompose(w,meet){AO_NF={...w,text:'',sending:false};
  if(meet){const days=w.session?null:aoMeetDays(w.player),k=w.session||days[0];
    if(!k){AO_NF=null;toast('没有还能约的场次了',{kind:'err'});return}
    AO_NF.days=days;AO_NF.meet={k,at:aoTimes(k)[1]||aoTimes(k)[0],place:aoPlaces()[0],max:'4'}}
  aoSheet(aoComposeHTML(),aoComposeClose)}
function aoOptPick(b){const m=AO_NF&&AO_NF.meet;if(!m)return;const key=b.dataset.key;m[key]=b.dataset.val;
  b.parentNode.querySelectorAll('button').forEach(x=>{const on=x===b;x.classList.toggle('on',on);x.setAttribute('aria-pressed',on)})}
function aoComposeClose(){AO_NF=null;aoSheetClose()}
async function aoPublish(){const f=AO_NF,text=f&&f.text.trim();if(!text||f.sending)return;
  if(!aoUid()){aoComposeClose();openAuth(()=>{},NBQ_AO_LOGIN_ON?AO_LOGIN_TIP:'登录后可以发帖');return}
  const btn=document.querySelector('[data-aop="pub"]'),set=v=>{f.sending=v;if(btn)btn.disabled=v||!f.text.trim()};set(true);
  const m=f.meet,ses=m?m.k:f.session,b={text,...(ses?{session:ses}:{}),...(f.player?{player:f.player}:{}),...(m?{meet:{at:m.at,place:m.place,capacity:+m.max||null}}:{})},k='ao-post',r=await aoApi('POST','/api/watch/posts',b,NBQ_IDEM.key(k,b));NBQ_IDEM.done(k,r);
  if(AO_NF!==f)return;set(false);
  if(!r.ok){toast(r.code==='login_required'?'登录已失效，请重新登录':apiErrText(r.code),{kind:'err'});return}
  aoComposeClose();toast('发布成功');if(m&&r.data&&r.data.id){aoFeedLoad();aoViewOpen('t',r.data.id);return}AOV.state='loading';aoViewDraw();aoViewLoad();aoFeedLoad()}
addEventListener('input',e=>{if(!AO_NF||e.target.id!=='aoText')return;AO_NF.text=e.target.value;const b=document.querySelector('[data-aop="pub"]');if(b)b.disabled=!AO_NF.text.trim()||AO_NF.sending});
addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-aop]');if(!b||b.disabled)return;
  if(b.dataset.aop==='opt')aoOptPick(b);else if(b.dataset.aop==='pub')aoPublish();else if(b.dataset.aop==='x')aoComposeClose();else{aoSheetClose();aoAttend(b.dataset.s,false)}});
aoClicks.compose=b=>{const w=b.dataset.s?{session:b.dataset.s}:{player:b.dataset.p};if(!aoNeedLogin(()=>aoCompose(w)))aoCompose(w)};
aoClicks.yue=b=>{const w=b.dataset.s?{session:b.dataset.s}:{player:b.dataset.p};if(!aoNeedLogin(()=>aoCompose(w,true)))aoCompose(w,true)};
aoClicks.going=b=>{const k=b.dataset.s,g=aoGoers(k),rest=g.n-g.ids.length;
  const cell=(face,name)=>`<span>${face}<small>${name}</small></span>`;
  aoSheet(`<div class="ao-ps"><h3>${aoSesShort(k)}</h3><p class="ao-lat">${g.n} 位球友要去</p><div class="ao-mem">${g.ids.map(id=>cell(aoFace(id,g.me),id===g.me?'我':esc(aoUserOf(AOF.profiles,id).name))).join('')}${rest?cell(`<i>+${rest}</i>`,'其他'):''}</div>
  ${g.me&&!aoPast(k)?`<button class="ao-quiet" data-aop="leave" data-s="${esc(k)}">不去了</button>`:''}<button class="ao-quiet" data-aop="x">关闭</button></div>`,aoComposeClose)};
