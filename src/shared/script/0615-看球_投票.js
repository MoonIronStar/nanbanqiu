/* ===== 一月看球：投票卡、邀朋友（复制链接）、帖子深链（#1006 §9 #20）=====
 * 票数来自 GET /api/watch/summary 的 votes{投票:{第几项:票数}}，我投的在 me.votes；写 PUT /api/watch/vote {poll,choice}（下标从 0 起，可改票）。
 * 没投之前不给比例（原型 v36）；乐观更新，失败回滚；只就地改这张卡，保住柱子过渡。 */
const aoPollOf=id=>AO.doc&&(AO.doc.polls||[]).find(p=>p&&p.id===id);
const aoPollShut=p=>!!p.closes&&Date.now()>=Date.parse(p.closes);
function aoPollView(p){const v=AOM.votes[p.id],t=AOM.tally[p.id]||{},n=Object.values(t).reduce((a,x)=>a+x,0),done=v!==undefined,shut=aoPollShut(p);
  const pct=i=>n?Math.round((t[i]||0)*100/n):0,one=done&&n<=1;
  return{v,done,shut,pct,show:done||shut&&n>0,one,
    big:one?'1票':done?pct(v)+'%':'VS',unit:shut?'投票已截止':one?'目前 1 票':done?'和你一样':'投一票'}}
function aoPollCard(c,id){const p=aoPollOf(id);if(!p)return null;const x=aoPollView(p);
  return{head:`<div class="ao-big"><b>${x.big}</b><span>${x.unit}</span></div>`,
    body:`<div class="ao-vs" data-poll="${esc(id)}">${(p.options||[]).map((o,i)=>`<button data-ao="vote" data-p="${esc(id)}" data-i="${i}" aria-pressed="${x.v===i}" style="--p:${x.show?x.pct(i):0}%"${x.shut?' disabled':''}><span>${esc(o)}</span><b>${x.show?x.pct(i)+'%':''}</b></button>`).join('')}</div>`}}
function aoPollMarks(){document.querySelectorAll('#aoPage .ao-vs[data-poll]').forEach(el=>{const p=aoPollOf(el.dataset.poll);if(!p)return;const x=aoPollView(p),h=el.closest('.ao-card').querySelector('.ao-big');
  h.querySelector('b').textContent=x.big;h.querySelector('span').textContent=x.unit;
  el.querySelectorAll('button').forEach(b=>{const i=+b.dataset.i;b.setAttribute('aria-pressed',x.v===i);b.disabled=x.shut;b.style.setProperty('--p',(x.show?x.pct(i):0)+'%');b.querySelector('b').textContent=x.show?x.pct(i)+'%':''})});aoSocialDraw()}
function aoTally(id,from,to){const t=AOM.tally[id]=Object.assign({},AOM.tally[id]);if(from!==undefined&&t[from]>0)t[from]--;if(to!==undefined)t[to]=(t[to]||0)+1}
async function aoVote(id,i){if(!aoUid()){openAuth(()=>aoVote(id,i),'登录后可以投票');return}
  await aoMine();const p=aoPollOf(id);if(!p||aoPollShut(p)||AOM.busy.has('vote'+id)||AOM.votes[id]===i)return;
  AOM.busy.add('vote'+id);const was=AOM.votes[id],u=aoUid();aoTally(id,was,i);AOM.votes[id]=i;aoPollMarks();
  const r=await aoApi('PUT','/api/watch/vote',{poll:id,choice:i});AOM.busy.delete('vote'+id);if(aoUid()!==u)return;
  if(!r.ok){aoTally(id,i,was);if(was===undefined)delete AOM.votes[id];else AOM.votes[id]=was;aoPollMarks();toast(apiErrText(r.code),{kind:'err'})}}
aoClicks.vote=b=>aoVote(b.dataset.p,+b.dataset.i);
AO_TO.post=id=>aoViewOpen('t',id);
/* 邀朋友：只复制链接（方案 D7）；/a/<码> 的预览带这一场 / 这个约看自己的标题（E5） */
function aoCopyLink(code){const url=shareURL('https://nanbanqiu.app/a/'+code,'copy');
  (navigator.clipboard?navigator.clipboard.writeText(url):Promise.reject()).then(()=>toast('链接已复制，发给朋友'),()=>toast('没复制成，请从地址栏复制',{kind:'err'}))}
function aoInvite(k){aoCopyLink(aoCode(k))}
function aoMeetInvite(id){aoCopyLink(aoCode(id))}
aoClicks.invite=b=>aoInvite(b.dataset.s);
aoClicks.minvite=b=>aoMeetInvite(b.dataset.id,b.dataset.s);
