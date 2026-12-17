/* ===== 一月看球：大卡轮播（#1006 §9 #6，开工卡「卡 #6」）=====
 * 哪些卡、大字是什么由规则 aoCards 定（按开始 / 结束过滤、按 order 排，没有卡退回正赛倒计时）；这里只管画。
 * 第一批：人数传 null（大字为空就不画那一行）；body 只画 line（quote 要读帖子，还没画；poll 画法见 0615）；不自动轮播。
 * 按钮只画「去向已经做好」的：AO_TO 里有这个 kind 才画。日历（#8）、球员（#7）合并时各自往 AO_TO 里加；post 见 0615。 */
const AO_TO={url:v=>{try{window.open(v,'_blank','noopener')}catch(_){}}};
function aoCardHTML(c,i){const big=c.big||{},body=c.body||{},btns=(c.buttons||[]).filter(b=>b&&b.to&&AO_TO[b.to.kind]).slice(0,2);
  const mid=body.kind==='line'&&body.text?`<p class="ao-cbody">${esc(body.text)}</p>`:'';   // quote 存的是帖子编号，帖子正文第二批才读得到，先不画
  const poll=body.kind==='poll'&&typeof aoPollCard==='function'?aoPollCard(c,body.poll):null;
  return `<article class="ao-card" data-tone="${[1,2,3,4].includes(c.tone)?c.tone:1}" data-i="${i}">
  ${c.eyebrow?`<div class="ao-eye">${esc(c.eyebrow)}</div>`:''}
  <div class="ao-head">${poll?poll.head:big.text?`<div class="ao-big"><b>${esc(big.text)}</b>${big.unit?`<span>${esc(big.unit)}</span>`:''}</div>`:''}<h3>${esc(c.title)}</h3></div>
  ${poll?poll.body:mid}${btns.length?`<div class="ao-cbtns">${btns.map((b,j)=>`<button data-ao="go" data-c="${i}" data-b="${(c.buttons||[]).indexOf(b)}" class="${j?'':'pri'}">${esc(b.label)}</button>`).join('')}</div>`:''}</article>`}
let AO_SHOWN=[];   // 这次画出来的卡（按钮点击时按下标找回去向）
aoParts.push(doc=>{const list=AO_SHOWN=[...aoTicketCard(doc),...aoCards(doc,Date.now(),null)];if(!list.length)return '';
  return `<section class="ao-sec ao-hero"><div class="ao-cards" id="aoCards">${list.map(aoCardHTML).join('')}</div>
  ${list.length>1?`<div class="ao-dots" role="tablist">${list.map((c,i)=>`<button role="tab" data-ao="dot" data-i="${i}" aria-selected="${!i}" class="${i?'':'on'}">${esc(c.eyebrow||c.title)}</button>`).join('')}</div>`:''}</section>`});
function aoDotOn(i){document.querySelectorAll('#aoPage .ao-dots [data-i]').forEach(b=>{const on=+b.dataset.i===i;b.classList.toggle('on',on);b.setAttribute('aria-selected',on)})}
aoAfter.push(m=>{const s=m.querySelector('#aoCards');if(!s)return;
  s.addEventListener('scroll',()=>{const w=s.firstElementChild?s.firstElementChild.offsetWidth+10:1;aoDotOn(Math.round(s.scrollLeft/w))},{passive:true})});
function aoClick(e){const b=e.target.closest('#aoPage [data-ao],.ao-sheet [data-ao]');if(!b)return;   // 弹层在页面外面，也要接住
  const k=b.dataset.ao;
  if(aoClicks[k])return aoClicks[k](b,e);
  if(k==='retry')return aoLoad();
  if(k==='dot'){const s=document.getElementById('aoCards'),c=s&&s.children[+b.dataset.i];if(c)s.scrollTo({left:c.offsetLeft-s.offsetLeft,behavior:'smooth'});return aoDotOn(+b.dataset.i)}
  if(k==='go'){const c=AO_SHOWN[+b.dataset.c],to=c&&(c.buttons||[])[+b.dataset.b]&&c.buttons[+b.dataset.b].to;if(to&&AO_TO[to.kind])AO_TO[to.kind](to.value)}}
