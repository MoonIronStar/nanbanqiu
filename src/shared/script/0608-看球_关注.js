/* ===== 一月看球：关注球员 + 日历橙点（#1006 §9 #14，第二批）=====
 * 依赖 #12（后端，未合前接口 404 → 当作没有关注，点关注会提示没成功，页面其余照常）：
 *   GET /api/watch/summary（登录后带 mine.follows = 球员键数组；读法只在 aoMineLoad 一处）｜PUT /api/watch/follow {player,on}（写目标状态，重试安全）。
 * 关注是局部更新：先改本机列表和画面，请求失败再退回，不走 nbqWrite 的整页重读（方案 §6）。关注数据只属于当前账号：换号 / 退出就清空。
 * 日历点（aoDots，规则已有）：实心 = 确定出场，空心 = 可能；每天一个点，点旁文字写在当天面板顶部。关闭撤销：弹层里再点一次「已关注」。 */
const AO_ME={uid:null,follows:[],busy:new Set()};
const aoFollows=()=>{const u=ME&&ME.id||null;if(AO_ME.uid!==u){AO_ME.uid=u;AO_ME.follows=[]}return u?AO_ME.follows:[]};
async function aoMineLoad(){if(!nbqOn()||!ME)return;const u=ME.id,r=await NBQ_NET.get('/api/watch/summary');
  if(!ME||ME.id!==u||!r.ok||!r.data||!r.data.mine||!Array.isArray(r.data.mine.follows))return;
  AO_ME.uid=u;AO_ME.follows=r.data.mine.follows.filter(k=>typeof k==='string');aoFollowDraw()}
const aoFolBtn=k=>{const on=aoFollows().includes(k);return `<button class="ao-fol${on?' on':''}" data-ao="follow" data-k="${esc(k)}" aria-pressed="${on}">${on?'已关注':'关注'}</button>`};
function aoDotMark(d){const dot=AO.doc&&aoDots(AO.doc,aoFollows())[d];return dot?`<i class="ao-dot${dot.sure?' sure':''}" aria-hidden="true"></i>`:''}
function aoDotLine(d){const t=AO.doc&&aoDotText(AO.doc,aoDots(AO.doc,aoFollows())[d]);return t?`<p class="ao-dline"><i class="ao-dot${t.endsWith('可能出场')?'':' sure'}" aria-hidden="true"></i>${esc(t)}</p>`:''}
function aoFollowDraw(){   // 只动点和按钮，不重画整页（保住横滑位置）
  document.querySelectorAll('#aoDay .ao-strip [data-d]').forEach(b=>{const o=b.querySelector('.ao-dot'),h=aoDotMark(b.dataset.d);if(o)o.remove();if(h)b.insertAdjacentHTML('beforeend',h)});
  const p=document.getElementById('aoDayP');if(p&&AO_DAY){const o=p.querySelector('.ao-dline');if(o)o.remove();p.querySelector('h3')?.insertAdjacentHTML('afterend',aoDotLine(AO_DAY))}
  document.querySelectorAll('.ao-fol').forEach(b=>{const on=aoFollows().includes(b.dataset.k);b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);b.textContent=on?'已关注':'关注'})}
async function aoFollow(k){
  if(!ME){openAuth(()=>aoFollow(k),'登录后才能关注球员');return}
  if(!nbqOn()){toast('演示数据里不能关注');return}
  if(AO_ME.busy.has(k))return;aoFollows();const want=!AO_ME.follows.includes(k),set=on=>{AO_ME.follows=AO_ME.follows.filter(x=>x!==k).concat(on?[k]:[]);aoFollowDraw()};
  AO_ME.busy.add(k);set(want);const u=ME.id,r=await NBQ_NET.put('/api/watch/follow',{player:k,on:want});AO_ME.busy.delete(k);
  if(!ME||ME.id!==u)return;
  if(!r.ok){set(!want);if(r.code!=='login_required')toast(r.code==='watch_off'?'看球功能暂时关闭':'没成功，请再试一次',{kind:'err'});return}
  if(want){const p=AO.doc&&aoPlayer(AO.doc,k);toast('已关注'+(p?' '+p.name:'')+'，他出场的日子会在日历上标点')}}
aoClicks.follow=b=>aoFollow(b.dataset.k);
aoAfter.push(()=>{if(ME&&nbqOn()&&AO_ME.uid!==ME.id){AO_ME.uid=ME.id;aoMineLoad()}});   // 每个账号进看球页读一次；读回来再画点
