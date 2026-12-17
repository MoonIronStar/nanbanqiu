/* ===== 一月看球：大卡轮播（#1006 §9 #6，开工卡「卡 #6」）=====
 * 指示用小圆点（原型 v36，12-17 拍板）。哪些卡、大字是什么由规则 aoCards 定（按开始 / 结束过滤、按 order 排，没有卡退回正赛倒计时）；这里只管画。
 * 第一批：人数传 null（大字为空就不画那一行）；body 只画 line（quote 要读帖子，还没画；poll 画法见 0615）；不自动轮播。
 * 按钮只画「去向已经做好」的：AO_TO 里有这个 kind 才画。日历（#8）、球员（#7）合并时各自往 AO_TO 里加；post 见 0615。 */
const AO_TO={invite:k=>aoInvite(k),url:v=>{try{window.open(v,'_blank','noopener')}catch(_){}}};
function aoCardHTML(c,i){const big=c.big||{},body=c.body||{},btns=(c.buttons||[]).filter(b=>b&&b.to&&AO_TO[b.to.kind]).slice(0,2);
  const mid=body.kind==='line'&&body.text?`<p class="ao-cbody">${esc(body.text)}</p>`:'';   // quote 存的是帖子编号，帖子正文第二批才读得到，先不画
  const poll=body.kind==='poll'&&typeof aoPollCard==='function'?aoPollCard(c,body.poll):null;
  const eye=c.eyebrow?`<div class="ao-eye">${esc(c.eyebrow)}</div>`:'',num=poll?poll.head:big.text?`<div class="ao-big"><b>${esc(big.text)}</b>${big.unit?`<span>${esc(big.unit)}</span>`:''}</div>`:'';
  /* 左右分栏（v36 意见 2）：左眉题 + 大字，右标题 + 说明；没有大字就不分栏 */
  return `<article class="ao-card" data-tone="${[1,2,3,4].includes(c.tone)?c.tone:1}" data-i="${i}">
  <div class="ao-cmain">${AO_COURT}${AO_LINES}</svg>${num?'':eye}<div class="ao-head">${num?`<div class="ao-bl">${eye}${num}</div>`:''}<div class="ao-br"><h3>${esc(c.title)}</h3>${mid}</div></div>
  ${poll?poll.body:''}${btns.length?`<div class="ao-cbtns">${btns.map((b,j)=>`<button data-ao="go" data-c="${i}" data-b="${(c.buttons||[]).indexOf(b)}" class="${j?'':'pri'}">${esc(b.label)}</button>`).join('')}</div>`:''}</div>
  <div class="ao-cf"><span class="ao-soc">${aoSocial(c)}</span>${aoCardLink(c)}</div></article>`}
/* 球场线：所有大卡右下角的底纹（v36 意见 1：压低贴近分割线） */
const AO_COURT='<svg class="ao-court" viewBox="0 0 200 130" fill="none" aria-hidden="true">';
/* 卡底一行：左边是真实的人（这场要去的；没指定场次就是最近发帖、约看的球友），右边进赛程。帖子还没读回来时左边空着，不写「没人」。 */
/* 投票卡底行写票数、进讨论（原型 v36 意见 3）；票数没读到就不写 */
const aoPollId=c=>c.body&&c.body.kind==='poll'&&typeof aoPollOf==='function'&&aoPollOf(c.body.poll)?c.body.poll:null;
function aoSocial(c){const v=aoPollId(c);if(v){const n=Object.values(AOM.tally[v]||{}).reduce((a,x)=>a+x,0);return n?`<em>${aoCountText(n,'投了')}</em>`:''}
  if(typeof AOF==='undefined'||AOF.state!=='ok')return '';
  const to=(c.buttons||[]).map(b=>b&&b.to).find(t=>t&&t.kind==='session'),k=to&&to.value,ps=AOF.posts.filter(p=>!k||p.session_key===k);
  const ids=[...new Set(ps.flatMap(p=>[p.user_id,...((p.meet&&p.meet.people)||[]).map(x=>x.id)]))];
  if(k&&!AOF.going&&!ids.length)return '';   // 人数没读到：宁可不写
  const n=k&&AOF.going&&AOF.going[k]!=null?AOF.going[k]:ids.length;
  return `<span class="ao-faces">${ids.slice(0,3).map(id=>av(aoUserOf(AOF.profiles,id))).join('')}</span><em>${n?aoCountText(n,k?'要去':'在聊')||n:'还没人报名'}</em>`}
function aoCardLink(c){if(aoPollId(c))return '<button data-ao="talk">看讨论 ›</button>';
  const ev=(AO.doc&&AO.doc.event)||{},today=aoClock(Date.now()).day;
  if(today<ev.start)return `<button data-ao="cfday" data-d="${ev.start}">资格赛 ${+ev.start.slice(8)} 日起 ›</button>`;
  return '<button data-ao="sched">全部场次 ›</button>'}
/* 帖子和人数读回来后只改卡底这一行，不重画整页（保住横滑位置和投票柱子） */
function aoSocialDraw(){document.querySelectorAll('#aoPage [data-who]').forEach(el=>{el.innerHTML=aoWhoInner(el.dataset.who)});
  document.querySelectorAll('#aoCards .ao-card').forEach(el=>{const c=AO_SHOWN[+el.dataset.i],s=el.querySelector('.ao-soc');if(c&&s)s.innerHTML=aoSocial(c)})}
aoClicks.talk=()=>{const e=document.getElementById('aoFeed');if(e)e.scrollIntoView({block:'start',behavior:'smooth'})};
aoClicks.cfday=b=>AO_TO.day&&AO_TO.day(b.dataset.d);
let AO_SHOWN=[];   // 这次画出来的卡（按钮点击时按下标找回去向）
aoParts.push(doc=>{const list=AO_SHOWN=[...aoTicketCard(doc),...aoCards(doc,Date.now(),null)];if(!list.length)return '';
  return `<section class="ao-sec ao-hero"><div class="ao-cards" id="aoCards">${list.map(aoCardHTML).join('')}</div>
  ${list.length>1?`<div class="ao-dots" role="tablist">${list.map((c,i)=>`<button role="tab" data-ao="dot" data-i="${i}" aria-label="${esc(c.eyebrow||c.title)}" aria-selected="${!i}" class="${i?'':'on'}"></button>`).join('')}</div>`:''}</section>`});
function aoDotOn(i){document.querySelectorAll('#aoPage .ao-dots [data-i]').forEach(b=>{const on=+b.dataset.i===i;b.classList.toggle('on',on);b.setAttribute('aria-selected',on)})}
aoAfter.push(m=>{const s=m.querySelector('#aoCards');if(!s)return;
  s.addEventListener('scroll',()=>{const w=s.firstElementChild?s.firstElementChild.offsetWidth+10:1;aoDotOn(Math.round(s.scrollLeft/w))},{passive:true})});
function aoClick(e){const b=e.target.closest('#aoPage [data-ao],.ao-sheet [data-ao]');if(!b)return;   // 弹层在页面外面，也要接住
  const k=b.dataset.ao;
  if(aoClicks[k])return aoClicks[k](b,e);
  if(k==='retry')return aoLoad();
  if(k==='dot'){const s=document.getElementById('aoCards'),c=s&&s.children[+b.dataset.i];if(c)s.scrollTo({left:c.offsetLeft-s.firstElementChild.offsetLeft,behavior:'smooth'});return aoDotOn(+b.dataset.i)}
  if(k==='go'){const c=AO_SHOWN[+b.dataset.c],to=c&&(c.buttons||[])[+b.dataset.b]&&c.buttons[+b.dataset.b].to;if(to&&AO_TO[to.kind])AO_TO[to.kind](to.value)}}
