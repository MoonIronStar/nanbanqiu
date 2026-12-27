/* ===== 一起看澳网：我的票根（澳网梳理 E6）=====
 * 开关 NBQ_AO_TICKET_ON 默认关（本机 ?aoticket=1 或 localStorage nbq_ff_ao_ticket=1 打开）。地址 #/ao/ticket，和全部场次同一个做法：aoMain 里一块平时藏着的区块，打开时 aoMain 带 ao-sub。
 * 只用手上的数据，不加接口、不加表：我要去（AOM.attend）、关注（AOM.follows）、已发布配置里这一场的比赛、我发过的看球帖（GET /api/watch/posts?mine=1）。
 * 入口：登录了、标过「我要去」，才在现场指南前放一行「我的票根」。 */
const NBQ_AO_TICKET_ON=nbqFF('NBQ_AO_TICKET_ON',(()=>{try{if(/[?&]aoticket=1\b/.test(location.search))localStorage.setItem('nbq_ff_ao_ticket','1');return localStorage.getItem('nbq_ff_ao_ticket')==='1'}catch(_){return false}})());
const AOTK={mine:null,seq:0,uid:null};
let AO_TK_PUSHED=false;
const aoTkAt=()=>(location.hash||'')==='#/ao/ticket';
const aoTkMine=doc=>(AOM.attend||[]).filter(k=>(doc.sessions||[]).some(s=>s&&s.key===k)).sort();
function aoTkHTML(doc){
  if(!aoUid())return '<h2 class="ao-h">我的票根</h2><p class="ao-none">登录后，你标过「我要去」的场次会在这里留一张票根。</p>';
  const at=aoTkMine(doc),went=at.filter(aoPast),pc={},mine=AOTK.uid===aoUid()?AOTK.mine:null;
  (mine||[]).forEach(p=>{if(p.session_key)pc[p.session_key]=(pc[p.session_key]||0)+1});
  return `<h2 class="ao-h">我的票根</h2><p class="ao-tks">去了 ${went.length} 场 · 关注 ${(AOM.follows||[]).length} 位${mine?' · 发了 '+mine.length+' 条':''}</p>`
    +(at.length?`<ul class="ao-tkl">${at.map(k=>{const s=aoSessionParts(k),past=aoPast(k),ms=(doc.matches||[]).filter(m=>m&&m.session===k).slice(0,3);
      return `<li class="ao-tk${past?'':' soon'}"><b>${+s.day.slice(5,7)} 月 ${+s.day.slice(8)} 日</b><span>${s.night?'夜场':'日场'}${past?'':' · 还没到'}</span>`
        +(ms.length?`<ul>${ms.map(m=>`<li>${esc(aoWho(doc,m.a))}${m.b&&m.b!=='待定'?' 对 '+esc(aoWho(doc,m.b)):''}${m.court?' · '+esc(m.court):''}</li>`).join('')}</ul>`:'')
        +(pc[k]?`<small>这一场你发了 ${pc[k]} 条</small>`:'')+`<button data-ao="sess" data-s="${esc(k)}">看这一场 ›</button></li>`}).join('')}</ul>`
      :'<p class="ao-none">还没标过「我要去」。在场次页点「我要去」，这里会留一张票根。</p>')}
aoParts.push(doc=>NBQ_AO_TICKET_ON?`<section class="ao-sec" id="aoTicket" hidden>${aoTkHTML(doc)}</section>`:'');
function aoTkDraw(){const s=document.getElementById('aoTicket');if(s&&AO.doc)s.innerHTML=aoTkHTML(AO.doc)}
function aoTkLoad(){const u=aoUid();if(!u)return;const seq=++AOTK.seq;
  aoRead('/api/watch/posts',{mine:1,limit:50}).then(r=>{if(seq!==AOTK.seq||u!==aoUid())return;if(r.ok&&r.data&&Array.isArray(r.data.posts)){AOTK.mine=r.data.posts;AOTK.uid=u;aoTkDraw()}}).catch(()=>{})}
/* 入口：现场指南前一行；我要去读回来、换号之后都重放一次 */
function aoTkEntry(){const m=document.getElementById('aoMain');if(!m||!AO.doc)return;let e=document.getElementById('aoTkE');const n=aoUid()?aoTkMine(AO.doc).length:0;
  if(!NBQ_AO_TICKET_ON||!n){if(e)e.remove();return}
  if(!e){e=document.createElement('button');e.id='aoTkE';e.className='ao-tke';e.dataset.ao='ticket';const g=document.getElementById('aoGuide');if(g)m.insertBefore(e,g);else m.appendChild(e)}
  e.innerHTML=`我的票根<span>标了 ${n} 场 ›</span>`}
/* 地址 ↔ 票根 */
function aoTkRoute(){const m=document.getElementById('aoMain'),s=document.getElementById('aoTicket');aoTkEntry();if(!m||!s)return;
  if(aoTkAt()&&NBQ_AO_TICKET_ON){m.classList.add('ao-sub');if(s.hidden){s.hidden=false;aoTkDraw();aoTkLoad();const p=document.getElementById('aoPage');if(p)p.scrollTop=0}}
  else if(!s.hidden){s.hidden=true;if(!aoSchedAt())m.classList.remove('ao-sub')}}
{const _s=aoSub;aoSub=function(){if(!aoTkAt())return _s.apply(this,arguments);if(AO_TK_PUSHED){AO_TK_PUSHED=false;history.back()}else{try{history.replaceState(null,'','#/ao')}catch(_){}aoTkRoute()}return true}}
{const _m=aoMarks;aoMarks=function(){const r=_m.apply(this,arguments);try{aoTkEntry();if(aoTkAt())aoTkDraw()}catch(_){}return r}}
addEventListener('hashchange',()=>{if(typeof NBQ_AO_ON!=='undefined'&&NBQ_AO_ON)aoTkRoute()});
aoAfter.push(aoTkRoute);
aoClicks.ticket=()=>{if(aoAt()&&!aoTkAt()){location.hash='#/ao/ticket';AO_TK_PUSHED=true}};
