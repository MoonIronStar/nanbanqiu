/* ===== 一月看球：关注球员 + 日历橙点（#1006 §9 #14）=====
 * 我的关注 AOM.follows 来自 GET /api/watch/summary 的 mine.follows；写 PUT /api/watch/follow {player,on}（写目标状态，重试安全，方案 §4.1）。
 * 假接口：后端 #12 还没合时真接口回 404 → aoApi 改用本机假仓库 nbq_ao_fake（按账号分开）；#12 合并后 404 不再出现，自动走真的，到时删掉 aoFake。
 * 关注是乐观更新：先改画面、失败回滚并提示；取消关注给 5 秒「撤销」条。橙点只在关注的球员那天有：实心 = 确定，空心 = 可能（规则 aoDots）。 */
const AO_FK='nbq_ao_fake',AOM={uid:null,follows:[],busy:new Set()};
const aoUid=()=>typeof ME!=='undefined'&&ME&&ME.id||null;
function aoFake(m,path,b){let all={};try{all=JSON.parse(localStorage.getItem(AO_FK)||'{}')||{}}catch(_){}
  const u=all[aoUid()]||(all[aoUid()]={follows:[]});
  if(m==='PUT'&&path==='/api/watch/follow'){u.follows=u.follows.filter(k=>k!==b.player);if(b.on)u.follows.push(b.player);try{localStorage.setItem(AO_FK,JSON.stringify(all))}catch(_){}return{ok:true,data:{}}}
  return{ok:true,data:{mine:{follows:u.follows}}}}
async function aoApi(m,path,b){if(!aoUid())return{ok:false,code:'login_required'};
  if(typeof nbqOn==='function'&&nbqOn()){const r=await NBQ_NET.call(m,path,{body:b});if(r.status!==404)return r}
  return aoFake(m,path,b)}
/* 画：日期条橙点 + 当天面板的「关注的球员出场」 + 球员弹层里的按钮，都按 AOM.follows 就地改，不重画整页 */
function aoMarks(){const doc=AO.doc;if(!doc)return;const dots=aoDots(doc,AOM.follows);
  document.querySelectorAll('#aoDay .ao-strip [data-d]').forEach(b=>{b.querySelector('.ao-dot')?.remove();const t=dots[b.dataset.d];if(t)b.insertAdjacentHTML('beforeend',`<i class="ao-dot${t.sure?' sure':''}" aria-label="${esc(aoDotText(doc,t))}"></i>`)});
  const p=document.getElementById('aoDayP');if(p&&AO_DAY)p.innerHTML=aoDayHTML(doc,AO_DAY);
  document.querySelectorAll('.ao-follow[data-k]').forEach(b=>{const on=AOM.follows.includes(b.dataset.k);b.setAttribute('aria-pressed',on);b.textContent=on?'已关注':'关注'})}
const aoFollowBtn=k=>`<button class="ao-follow" data-ao="follow" data-k="${esc(k)}" aria-pressed="${AOM.follows.includes(k)}">${AOM.follows.includes(k)?'已关注':'关注'}</button>`;
async function aoMine(){const u=aoUid();if(u===AOM.uid)return;AOM.uid=u;AOM.follows=[];aoMarks();if(!u)return;
  const r=await aoApi('GET','/api/watch/summary');if(AOM.uid!==u)return;   // 期间换了账号：丢掉
  AOM.follows=r.ok&&r.data&&r.data.mine&&Array.isArray(r.data.mine.follows)?r.data.mine.follows:[];aoMarks()}
async function aoFollow(k,on,quiet){if(!aoUid())return openAuth(()=>aoFollow(k,on,quiet),'登录后可以关注球员，看他哪天出场');
  if(AOM.busy.has(k))return;AOM.busy.add(k);const was=AOM.follows.includes(k),u=aoUid();
  AOM.follows=AOM.follows.filter(x=>x!==k);if(on)AOM.follows.push(k);aoMarks();
  const r=await aoApi('PUT','/api/watch/follow',{player:k,on});AOM.busy.delete(k);if(aoUid()!==u)return;
  if(!r.ok){AOM.follows=AOM.follows.filter(x=>x!==k);if(was)AOM.follows.push(k);aoMarks();return toast(r.code==='login_required'?'登录已失效，请重新登录':'没成功，请再试一次',{kind:'err'})}
  if(quiet)return;const p=AO.doc&&aoPlayer(AO.doc,k),n=p?p.name:'';
  if(on)toast('已关注 '+n+'，他出场的日子会标橙点');else aoUndo('已取消关注 '+n,k)}
function aoUndo(t,k){const pg=document.getElementById('aoPage');if(!pg)return;let e=document.getElementById('aoUndo');if(!e){e=document.createElement('div');e.id='aoUndo';e.className='ao-undo';e.setAttribute('role','status');pg.appendChild(e)}
  e.innerHTML=`<span>${esc(t)}</span><button data-ao="unundo" data-k="${esc(k)}">撤销</button>`;e.hidden=false;clearTimeout(e._t);e._t=setTimeout(()=>{e.hidden=true},5000)}
aoClicks.follow=b=>aoFollow(b.dataset.k,!AOM.follows.includes(b.dataset.k));
aoClicks.unundo=b=>{const e=document.getElementById('aoUndo');if(e)e.hidden=true;aoFollow(b.dataset.k,true,true)};
aoAfter.push(()=>{aoMine().catch(e=>console.error(e))});
