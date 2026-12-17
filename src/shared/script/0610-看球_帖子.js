/* ===== 一月看球：帖子行、首页「正在约 / 大家在聊」（#1006 §9 #16，原型 v36 postRow / homeFeed）=====
 * 读 GET /api/watch/posts（不用登录；登录时带身份，才看得到「已加入」）。约看信息读 post.meet = {at, place, capacity, members(人数), cancelled, closed, joined, removed, thread, last, people:[{id,is_host}]}（后端 #1522 合并前没有这个字段，按普通帖画）。
 * 只改自己这一块（#aoFeed），读回来不重画整页。场次页、球员圈、详情在后续 PR。 */
const AOF={state:'loading',posts:[],profiles:{},going:null,fans:{},busy:false,uid:undefined};
async function aoRead(path,query){
  if(aoUid()&&typeof nbqOn==='function'&&nbqOn())return NBQ_NET.get(path,query);
  try{const q=new URLSearchParams(query).toString(),r=await fetch(path+(q?'?'+q:''),{headers:{Accept:'application/json'}});return r.ok?{ok:true,data:await r.json()}:{ok:false,status:r.status}}catch(_){return{ok:false}}}
const aoUserOf=(profiles,id)=>{const p=profiles[id];return p&&!p.gone?nbqFromUser(p):{id,name:'一位球友',color:PAPER,avatar_kind:'letter'}};
const aoSesShort=k=>{const s=aoSessionParts(k);return +s.day.slice(8)+' 日'+(s.night?'夜场':'日场')};
/* 标签：挂在哪个球员、哪一场；所在页面已经说明的那个不再重复（where = 'player' | 'session'） */
function aoTags(p,where){const pl=p.player_key&&where!=='player'&&AO.doc&&aoPlayer(AO.doc,p.player_key);
  return (pl?`<span class="ao-pt who" style="--tone:${nbqColor(pl.color)}">${esc(pl.name)}</span>`:'')+(p.session_key&&where!=='session'?`<span class="ao-pt">${aoSesShort(p.session_key)}</span>`:'')}
const aoLeft=m=>m.capacity?Math.max(0,m.capacity-(+m.members||0)):null;
const aoSeats=m=>{const n=aoLeft(m);return n===null?(+m.members||0)+' 人':n?'还差 '+n+' 人':'人齐了'};
/* 全站唯一的帖子行：头像｜标题 / 一行说明 / 标签 … 状态 */
function aoPostRow(p,where,sub){const u=aoUserOf(AOF.profiles,p.user_id),m=p.meet,tg=aoTags(p,where),r=+p.replies||0,count=r?r+' 回复':'还没有回复',foot=!!(m||tg);
  const tail=m?`<span class="ao-faces">${(m.people||[]).slice(0,3).map(x=>av(aoUserOf(AOF.profiles,x.id))).join('')}</span><b class="${m.joined?'in':''}">${m.cancelled?'已取消':m.closed?'已结束':m.joined?'已加入':aoSeats(m)}</b>`:`<span>${count}</span>`;
  return `<li><button class="ao-row" data-ao="post" data-id="${esc(p.id)}">${av(u)}<span class="ao-rc"><span class="ao-rt">${esc(p.body)}</span><span class="ao-rm">${sub!==undefined?esc(sub):esc(u.name)+(m?` · ${esc(m.at)} · ${esc(m.place)}`:foot?'':' · '+count)}</span>${foot?`<span class="ao-rf">${tg}<span class="ao-tail">${tail}</span></span>`:''}</span></button></li>`}
const aoPostList=(list,where)=>`<ul class="ao-list">${list.map(p=>aoPostRow(p,where)).join('')}</ul>`;
/* 首页：正在约（还有空位、我没加入的，关注的球员优先、场次早的优先）+ 大家在聊，各 3 条 */
function aoFeedInner(){
  if(AOF.state==='loading')return '<div class="ao-skel ao-fskel" aria-busy="true"><i></i><i></i><i></i></div>';
  if(AOF.state==='fail')return aoFailBar('帖子没加载出来').replace('data-ao="retry"','data-ao="freload"');
  const fav=p=>AOM.follows.includes(p.player_key)?0:1,open=p=>p.meet&&!p.meet.joined&&!p.meet.cancelled&&!p.meet.closed&&!p.meet.removed&&aoLeft(p.meet)!==0&&!(p.session_key&&aoPast(p.session_key));
  const meets=AOF.posts.filter(open).sort((a,b)=>fav(a)-fav(b)||String(a.session_key).localeCompare(String(b.session_key))).slice(0,3),talks=AOF.posts.filter(p=>!p.meet).sort((a,b)=>fav(a)-fav(b)).slice(0,3);
  return `<h2 class="ao-h">${meets.length?'正在约':'大家在聊'}</h2>`+(!meets.length&&!talks.length?'<p class="ao-nopost">还没有帖子</p>'
    :(meets.length?aoPostList(meets,'home'):'')+(talks.length?(meets.length?'<h2 class="ao-h ao-h2">大家在聊</h2>':'')+aoPostList(talks,'home'):''))}
const aoFeedSec=()=>`<section class="ao-sec" id="aoFeed">${aoFeedInner()}</section>`;
function aoFeedDraw(){const e=document.getElementById('aoFeed');if(e)e.innerHTML=aoFeedInner()}
async function aoFeedLoad(){if(AOF.busy)return;AOF.busy=true;const u=aoUid();if(u!==AOF.uid){AOF.uid=u;AOF.state='loading';AOF.posts=[];aoFeedDraw()}
  const [r,s]=await Promise.all([aoRead('/api/watch/posts',{limit:50}),aoRead('/api/watch/summary',{})]);AOF.busy=false;if(aoUid()!==u)return aoFeedLoad();
  if(r.ok&&r.data&&Array.isArray(r.data.posts)){AOF.state='ok';AOF.posts=r.data.posts;AOF.profiles=r.data.profiles||{}}else if(AOF.state!=='ok')AOF.state='fail';
  if(s.ok&&s.data){AOF.going=s.data.going||{};AOF.fans=s.data.fans||{}}
  aoFeedDraw();aoSocialDraw();if(typeof aoMyLoad==='function')aoMyLoad()}
aoClicks.freload=()=>{AOF.state='loading';aoFeedDraw();aoFeedLoad()};
aoAfter.push(()=>{aoFeedLoad().catch(e=>console.error(e))});
