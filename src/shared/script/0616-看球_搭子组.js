/* ===== 一月看球：打招呼加入、搭子组页、我的搭子组（#1006 §9 #27）=====
 * 约看详情底部「加入」→ 打招呼弹层 → POST /api/watch/posts/:id/join {hello?}；在组里（含发起人）看到的详情就是搭子组页。
 * 退出 leave；发起人「取消约看 / 移出」在「详情」弹层；组聊天在 0617。 */
const AO_HELLO=['大家好，第一次现场看','我会准时到','我晚一点到，进场后找你们'];
const AO_SAFE='<p class="ao-safe">约在人多的入口碰头，不要私下转账买票</p>';
const AO_J={post:null,hello:'',busy:false,fresh:null,mine:[]};
const aoInGroup=p=>!!(p.meet&&(p.meet.joined||p.mine));
/* 还能加人时顶栏放「邀朋友」（E5） */
const aoMeetInvBtn=p=>{const m=p&&p.meet;return m&&!m.cancelled&&!m.closed&&!(p.session_key&&aoPast(p.session_key))&&aoLeft(m)!==0?`<button class="ao-inv" data-ao="minvite" data-id="${esc(p.id)}" data-s="${esc(p.session_key||'')}">邀朋友</button>`:''};
const aoWhen=p=>(p.session_key?+aoSessionParts(p.session_key).day.slice(8)+' 日 ':'')+p.meet.at;
/* 详情底部：还没进组的人 */
function aoJoinDock(p){const m=p.meet,why=m.cancelled?'已取消':m.closed||p.session_key&&aoPast(p.session_key)?'已结束':m.removed?'不能加入':aoLeft(m)===0?'人齐了':'';
  return `<div class="ao-dock"><button class="ao-cta" data-ao="join"${why?' disabled':''}>${why||'加入'}</button></div>`}
function aoJoinHTML(){const p=AO_J.post,m=p.meet;
  return `<div class="ao-ps"><h3>和大家打个招呼</h3><p class="ao-lat">${esc(aoWhen(p)+' · '+m.place)}</p>${AO_SAFE}<div class="ao-faces big">${(m.people||[]).map(x=>av(aoUserOf(AOF.profiles,x.id))).join('')}</div>
  <textarea id="aoHello" class="ao-text" maxlength="60" rows="2" aria-label="招呼">${esc(AO_J.hello)}</textarea>
  <div class="ao-chips ao-quick">${AO_HELLO.map(x=>`<button data-aoj="hi" data-v="${x}">${x}</button>`).join('')}</div>
  <button class="ao-cta ao-pub" data-aoj="do">加入搭子组</button><button class="ao-quiet" data-aoj="x">再看看</button></div>`}
function aoJoinClose(){AO_J.post=null;aoSheetClose()}
function aoJoinOpen(){const p=AOV.post;if(!p||!p.meet)return;
  if(!aoUid()){openAuth(()=>{},NBQ_AO_LOGIN_ON?AO_LOGIN_TIP:'登录后可以加入');return}
  AO_J.post=p;AO_J.hello=AO_HELLO[0];aoSheet(aoJoinHTML(),aoJoinClose)}
/* 加入 / 退出 / 取消 / 移出共用：成功后重读详情、首页 */
async function aoMeetAct(p,act,body,done){if(AO_J.busy)return;AO_J.busy=true;const seq=AOV.seq;
  const r=await aoApi('POST','/api/watch/posts/'+encodeURIComponent(p.id)+'/'+act,body);AO_J.busy=false;
  if(!r.ok){toast(r.code==='login_required'?'登录已失效，请重新登录':apiErrText(r.code),{kind:'err'});return}
  done(r.data||{});aoFeedLoad();if(seq===AOV.seq)aoPostLoad(p.id,seq)}
function aoJoinDo(){const p=AO_J.post;if(!p)return;const t=AO_J.hello.trim();
  aoMeetAct(p,'join',t?{hello:t}:{},d=>{aoJoinClose();AO_J.fresh={id:p.id,n:+d.members||0}})}
/* 组页上半（聊天区见 0617） */
function aoBuddyPage(p){const m=p.meet,left=aoLeft(m),n=+m.members||0,fresh=AO_J.fresh&&AO_J.fresh.id===p.id&&AO_J.fresh.n;
  const head=m.cancelled?'这个约看取消了':fresh?`欢迎加入，你是第 ${fresh} 位`:left===0?'人齐了':p.mine&&n===1?'已发起，等人加入':n+' 个人一起看';
  return aoBar('搭子组',p.session_key?aoSesShort(p.session_key):'',aoMeetInvBtn(p)+'<button class="ao-inv ao-ghi" data-ao="ginfo">详情</button>')+AO_SAFE
    +`<section class="ao-crewbox"><div class="ao-crew">${(m.people||[]).map(x=>{const u=aoUserOf(AOF.profiles,x.id);return `<span>${av(u)}<small>${x.id===aoUid()?'我':esc(u.name)}</small></span>`}).join('')}${!m.cancelled&&left?'<span class="vac"><i></i><small>空位</small></span>'.repeat(Math.min(left,3)):''}</div><b>${head}</b><span>${esc(p.body)}</span></section>
  <div class="ao-plan"><b>${esc(aoWhen(p))}</b><span>${esc(m.place)}</span></div>${aoPlayRow()}${typeof aoChatHTML==='function'?aoChatHTML(p):''}`}
function aoInfoHTML(p,sure){const m=p.meet;
  if(sure)return `<div class="ao-ps"><h3>${sure.act==='cancel'?'取消这个约看？':'把 '+esc(sure.name)+' 移出？'}</h3><button class="ao-opt" data-aoj="${sure.act}"${sure.user?` data-u="${esc(sure.user)}"`:''}>确定</button><button class="ao-quiet" data-aoj="x">不了</button></div>`;
  return `<div class="ao-ps"><h3>${esc(p.body)}</h3><p class="ao-lat">${esc(aoWhen(p)+' · '+m.place)}</p><ul class="ao-people">${(m.people||[]).map(x=>{const u=aoUserOf(AOF.profiles,x.id);
    return `<li>${av(u)}<div><b>${esc(u.name)}${x.is_host?'<i>发起人</i>':''}</b><span>${aoInfo(u)}</span></div>${p.mine&&!x.is_host&&!m.cancelled?`<button class="ao-kick" data-aoj="ask-remove" data-u="${esc(x.id)}" data-n="${esc(u.name)}">移出</button>`:''}</li>`}).join('')}</ul>
  ${m.cancelled?'':p.mine?'<button class="ao-quiet" data-aoj="ask-cancel">取消约看</button>':'<button class="ao-quiet" data-aoj="leave">退出搭子组</button>'}<button class="ao-quiet" data-aoj="x">关闭</button></div>`}
function aoInfoOpen(sure){const p=AOV.post;if(!p||!p.meet)return;AO_J.post=p;aoSheet(aoInfoHTML(p,sure),aoJoinClose)}
addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-aoj]');if(!b||b.disabled)return;const a=b.dataset.aoj,p=AO_J.post;
  if(a==='x')return aoJoinClose();if(!p)return;
  if(a==='hi'){AO_J.hello=b.dataset.v;const t=document.getElementById('aoHello');if(t)t.value=b.dataset.v;return}
  if(a==='do')return aoJoinDo();
  if(a==='ask-cancel')return aoInfoOpen({act:'cancel'});
  if(a==='ask-remove')return aoInfoOpen({act:'remove',user:b.dataset.u,name:b.dataset.n});
  aoMeetAct(p,a,a==='remove'?{user:b.dataset.u}:{},()=>{aoJoinClose();toast(a==='leave'?'已退出':a==='cancel'?'已取消约看':'已移出');if(a==='leave')AO_J.fresh=null})});
addEventListener('input',e=>{if(e.target.id==='aoHello')AO_J.hello=e.target.value});
aoClicks.join=()=>aoJoinOpen();
aoClicks.ginfo=()=>aoInfoOpen();
/* 首页「我的搭子组」（排在球员前）：最新一句盖掉时间地点 */
function aoMyDraw(){const at=document.getElementById('aoPlayers')||document.getElementById('aoFeed');let e=document.getElementById('aoMy');
  const l=aoUid()?AO_J.mine:[];if(!l.length){if(e)e.remove();return}if(!at)return;
  if(!e){e=document.createElement('section');e.id='aoMy';e.className='ao-sec';at.before(e)}
  e.innerHTML='<h2 class="ao-h">我的搭子组</h2><ul class="ao-list">'+l.map(p=>{const x=p.meet.last,who=x&&AOF.profiles[x.sender];
    return aoPostRow(p,'home',x?(who?aoUserOf(AOF.profiles,x.sender).name+'：':'')+x.body:p.meet.at+' · '+p.meet.place)}).join('')+'</ul>'}
async function aoMyLoad(){const u=aoUid();if(!u){AO_J.mine=[];return aoMyDraw()}
  const r=await aoRead('/api/watch/posts',{mine:1});if(aoUid()!==u)return;
  if(r.ok&&r.data&&Array.isArray(r.data.posts)){AO_J.mine=r.data.posts.filter(p=>p.meet&&(p.meet.joined||p.mine));Object.assign(AOF.profiles,r.data.profiles||{})}
  aoMyDraw()}
