/* ===== 一月看球：帖子详情与回复（#1006 §9 #17）=====
 * #/ao/t/<帖子 id>，画在 0611 的下层页里。读 GET /api/watch/posts/:id；回复用场边接口 POST /api/sideline/posts/:id/replies {body 1–60, to}（幂等）。
 * 回复默认不指定人，点某条「回复」才指名。发不出去：提示并保留已打的字。约看帖的「加入」和进组后的页面在 0616。 */
async function aoPostLoad(id,seq){const r=await aoRead('/api/watch/posts/'+encodeURIComponent(id),{});if(seq!==AOV.seq)return;
  if(r.ok&&r.data&&r.data.post){AOV.state='ok';AOV.post=r.data.post;AOV.posts=r.data.replies||[];Object.assign(AOF.profiles,r.data.profiles||{})}else AOV.state=r.status===404?'gone':'fail';
  aoViewDraw()}
const aoInfo=u=>u.level?'NTRP '+(isNaN(+u.level)?u.level:(+u.level).toFixed(1)):'';
function aoPostFacts(p){const m=p.meet,d=p.session_key&&aoSessionParts(p.session_key).day;if(!m)return '';
  return `<dl class="ao-facts"><div><dt>时间</dt><dd>${d?aoDayText(d)+' ':''}${esc(m.at)}</dd></div><div><dt>碰头</dt><dd>${esc(m.place)}</dd></div><div><dt>人数</dt><dd>${+m.members||0} 人已加入 · ${m.cancelled?'已取消':aoSeats(m)}</dd></div></dl>`
    +((m.people||[]).length?`<h5 class="ao-vh2">一起去的人</h5><ul class="ao-people">${m.people.map(x=>{const u=aoUserOf(AOF.profiles,x.id);return `<li>${av(u)}<div><b>${esc(u.name)}${x.is_host?'<i>发起人</i>':''}</b><span>${aoInfo(u)}</span></div></li>`}).join('')}</ul>`:'')}
function aoReplyRow(r){const u=aoUserOf(AOF.profiles,r.user_id),to=r.to_user&&aoUserOf(AOF.profiles,r.to_user);
  return `<li>${av(u)}<div><b>${esc(u.name)}</b><p>${to?`<span>回复 ${esc(to.name)}：</span>`:''}${esc(r.body)}</p>${r.mine?`<button data-ao="rmenu" data-id="${esc(r.id)}" data-mine="1">删除</button>`:`<button data-ao="reto" data-u="${esc(r.user_id)}" data-n="${esc(u.name)}" aria-label="回复 ${esc(u.name)}">回复</button><button data-ao="rmenu" data-id="${esc(r.id)}">举报</button>`}</div></li>`}
function aoPostPage(){const p=AOV.post;
  if(AOV.state==='loading')return aoBar('','')+'<div class="ao-art"><div class="ao-skel ao-fskel" aria-busy="true"><i></i><i></i><i></i></div></div>';
  if(AOV.state!=='ok'||!p)return AOV.state==='gone'?aoBar('这条帖子不在了',''):aoBar('','')+'<div class="ao-art">'+aoFailBar('帖子没加载出来').replace('data-ao="retry"','data-ao="vreload"')+'</div>';
  const u=aoUserOf(AOF.profiles,p.user_id),pl=p.player_key&&aoPlayer(AO.doc,p.player_key),ses=p.session_key&&aoSesShort(p.session_key);
  const re=AOV.posts;
  if(p.meet&&typeof aoBuddyPage==='function'&&aoInGroup(p))return aoBuddyPage(p);
  return aoBar(p.meet?'约一起看':ses||(pl?pl.name:''),p.meet&&ses?ses:'','<button class="ao-back ao-more-b" data-ao="pmenu" aria-label="更多">⋯</button>')
    +`<article class="ao-art"><div class="ao-by">${av(u)}<div><b>${esc(u.name)}${p.meet?' 发起':''}</b><span>${aoInfo(u)}</span></div></div>
  ${p.body?`<h2 class="ao-title">${esc(p.body)}</h2>`:''}${(p.photos||[]).length?`<div class="aow-ph">${p.photos.map(f=>`<img src="${esc(f.url||f.t||f.b||'')}" alt="${esc(p.body||'照片')}" loading="lazy">`).join('')}</div>`:''}<div class="ao-tags">${pl?`<button class="ao-pt who" style="--tone:${nbqColor(pl.color)}" data-ao="tagc" data-k="${esc(pl.key)}">${esc(pl.name)}</button>`:''}${ses?`<button class="ao-pt" data-ao="sess" data-s="${esc(p.session_key)}">${ses}</button>`:''}</div>${aoPostFacts(p)}
  <h5 class="ao-vh2">${p.meet?'留言':re.length?re.length+' 条回复':'还没有回复'}</h5><ul class="ao-res">${re.map(aoReplyRow).join('')}</ul>${p.meet?`<div class="ao-say ao-inline">${aoSayHTML(p,'问一句，或打个招呼')}</div>`:''}</article>
  ${p.meet?typeof aoJoinDock==='function'?aoJoinDock(p):'':`<div class="ao-dock ao-say">${aoSayHTML(p,'说点什么')}</div>`}`}
/* 回复输入条：普通帖钉在底部；约看帖跟在留言下面（底部留给「加入」，#27） */
function aoSayHTML(p,ph){const to=AOV.to;if(p.replies_open===false&&!p.mine)return '<p class="ao-none">楼主关闭了回复</p>';
  return `${to?`<div class="ao-chip">回复 ${esc(to.n)}<button data-ao="reto" data-u="" aria-label="不指定回复谁">×</button></div>`:''}<form data-ao-say><label><input id="aoSayIn" maxlength="60" value="${esc(AOV.draft)}" placeholder="${to?'回复 '+esc(to.n):ph}" aria-label="回复内容" autocomplete="off" enterkeyhint="send"></label><button${AOV.draft.trim()&&!AOV.sending?'':' disabled'}>发送</button></form>`}
async function aoReply(){const p=AOV.post,body=AOV.draft.trim();if(!p||!body||AOV.sending)return;
  if(!aoUid()){openAuth(()=>{},'登录后可以回复');return}
  const seq=AOV.seq,to=AOV.to;AOV.sending=true;aoViewDraw();
  const k='ao-reply-'+p.id,b={body,to:to?to.u:null},r=await aoApi('POST','/api/sideline/posts/'+p.id+'/replies',b,NBQ_IDEM.key(k,b));NBQ_IDEM.done(k,r);AOV.sending=false;
  if(seq!==AOV.seq)return;
  if(!r.ok){toast(r.code==='login_required'?'登录已失效，请重新登录':apiErrText(r.code),{kind:'err'});aoViewDraw();return}
  AOV.draft='';AOV.to=null;aoViewDraw();aoPostLoad(p.id,seq)}
addEventListener('input',e=>{const f=e.target.closest&&e.target.closest('[data-ao-say]');if(!f)return;AOV.draft=e.target.value;f.querySelector('button').disabled=!AOV.draft.trim()||AOV.sending});
addEventListener('submit',e=>{if(!e.target.closest||!e.target.closest('[data-ao-say]'))return;e.preventDefault();aoReply()});
aoClicks.post=b=>aoViewOpen('t',b.dataset.id);
aoClicks.tagc=b=>aoViewOpen('c',b.dataset.k);
aoClicks.reto=b=>{AOV.to=b.dataset.u?{u:b.dataset.u,n:b.dataset.n}:null;aoViewDraw();const i=document.querySelector('#aoView [data-ao-say] input');if(i)i.focus({preventScroll:true})};
