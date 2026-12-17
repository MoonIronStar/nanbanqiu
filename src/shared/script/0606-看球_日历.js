/* ===== 一月看球：日期条 + 当天场次（#1006 §9 #8 前半，开工卡「卡 #8」）=====
 * 日期条：赛期每天一格（日期大字 + 周几），默认选今天（墨尔本；赛期外选第一天 / 最后一天）。当天面板：日场 / 夜场两块（没有 :n 场次就不画夜场），
 * 写阶段、开始时间；有比赛按球场、顺序列出（「不早于」、改了时间要标出）；附加活动列在「当天还有」。选日只改条和面板，不重画整页（不丢大卡 / 球员的横滑位置）。
 * 第一批没有橙点和绿勾（关注、我要去是第二批）。完整赛程页、现场指南、页脚在下一个 PR。 */
const aoAddDay=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*864e5).toISOString().slice(0,10);
function aoDays(ev){const a=[];if(!ev||!ev.start||!ev.end)return a;for(let d=ev.start;d<=ev.end&&a.length<60;d=aoAddDay(d,1))a.push(d);return a}
let AO_DAY=null;
function aoDayPick(doc){const days=aoDays(doc.event),t=aoClock(Date.now()).day;if(!days.length)return null;
  return days.includes(AO_DAY)?AO_DAY:days.includes(t)?t:t<days[0]?days[0]:days[days.length-1]}
const aoWho=(doc,k)=>(aoPlayer(doc,k)||{}).name||k||'待定';
function aoMatchRow(doc,m){return `<li>${m.court?esc(m.court):'球场待定'}${m.order?' · 第 '+esc(m.order)+' 场':''}${m.notBefore?' · '+esc(m.notBefore)+' 后':''}<br>${m.round?esc(m.round)+' · ':''}${esc(aoWho(doc,m.a))} 对 ${esc(aoWho(doc,m.b))}${m.status==='moved'?`<b class="ao-moved">时间改了${m.was?'（原 '+esc(m.was)+'）':''}</b>`:m.status==='over'?'<span>已结束</span>':''}</li>`}
function aoSessionBlock(doc,s,full){const night=aoSessionParts(s.key).night,ms=(doc.matches||[]).filter(m=>m.session===s.key)
  .sort((a,b)=>String(a.court||'').localeCompare(String(b.court||''))||(a.order||0)-(b.order||0)),tm=night?s.nightTime:s.dayTime;
  const hd=`${night?'夜场':'日场'}${tm?' · '+esc(tm)+' 开始':''}${s.stage?`<span>${esc(s.stage)}</span>`:''}`;
  return `<div class="ao-sess" data-s="${esc(s.key)}">${aoGoHTML(s.key)}<h4>${full?hd:`<button class="ao-sh" data-ao="sess" data-s="${esc(s.key)}">${hd}</button>`}</h4>
  ${ms.length?`<ul>${ms.map(m=>aoMatchRow(doc,m)).join('')}</ul>`:'<p class="ao-none">对阵还没公布</p>'}</div>`}
function aoDayHTML(doc,d){const ss=(doc.sessions||[]).filter(s=>s&&aoSessionParts(s.key).day===d).sort((a,b)=>String(a.key).localeCompare(String(b.key)));
  const ex=ss.flatMap(s=>(s.extra||[]).filter(x=>x&&x.title));
  return `<h3>${aoDayText(d)}</h3>${ss.length?ss.map(s=>aoSessionBlock(doc,s)).join(''):'<p class="ao-none">这天的赛程还没公布</p>'}
  ${ex.length?`<div class="ao-sess"><h4>当天还有</h4><ul>${ex.map(x=>`<li>${esc(x.title)}${x.kind?`<span>${esc(x.kind)}</span>`:''}</li>`).join('')}</ul></div>`:''}`}
/* 日期格：周几、日期、下面一排标记（关注的球员 = 橙点，我要去 = ✓）；标记由 aoMarks 放进 <u> */
aoParts.push(doc=>{const days=aoDays(doc.event),d=aoDayPick(doc),dots=aoDots(doc,AOM.follows);if(!d)return '';AO_DAY=d;
  return `<section class="ao-sec" id="aoDay"><h2 class="ao-h">赛程日历</h2><div class="ao-strip" role="tablist">${days.map(x=>`<button role="tab" data-ao="day" data-d="${x}" aria-selected="${x===d}" class="${x===d?'on':''}"><span>周${AO_WK[new Date(x+'T00:00:00Z').getUTCDay()]}</span><b>${+x.slice(8)}</b><u>${dots[x]?`<i class="ao-dot${dots[x].sure?' sure':''}"></i>`:''}</u></button>`).join('')}</div>
  <div id="aoKey"></div><div class="ao-dayp" id="aoDayP">${aoDayHTML(doc,d)}</div><button class="ao-more" data-ao="sched">展开全部场次</button></section>`});
/* 「看赛程」（v36 意见 5）：日历点亮他的日子、其他变淡，下面列他的比赛，可收起 */
let AO_FOCUS=null;
const aoMarked=doc=>[...new Set([...Object.keys(aoDots(doc,AOM.follows)),...AOM.attend.map(k=>aoSessionParts(k).day)])].sort();
function aoKeyHTML(doc){const p=AO_FOCUS&&aoPlayer(doc,AO_FOCUS);
  if(p){const go=(day,ses)=>aoPast(ses)?'':`<button class="ao-mini" data-ao="sess" data-s="${esc(ses)}">一起去看</button>`;
    return `<div class="ao-his" style="--tone:${nbqColor(p.color)}"><div><b>${esc(p.name)}的比赛</b><button data-ao="unfocus">收起</button></div>${aoWhenList(doc,p.key,go)||'<p class="ao-none">还没公布</p>'}</div>`}
  if(!aoMarked(doc).length)return '';const t=aoDots(doc,AOM.follows)[AO_DAY];
  return t?`<button class="ao-key on" data-ao="nextmark"><i class="ao-dot${t.sure?' sure':''}"></i>${esc(aoDotText(doc,t))}</button>`
    :`<button class="ao-key" data-ao="nextmark">${AOM.follows.length?'<i class="ao-dot"></i>关注的球员':''}${AOM.attend.length?'<i class="ao-ck">✓</i>我要去':''}</button>`}
function aoKeyDraw(){const doc=AO.doc,k=document.getElementById('aoKey'),s=document.querySelector('#aoDay .ao-strip');if(!doc||!k||!s)return;
  k.innerHTML=aoKeyHTML(doc);const p=AO_FOCUS&&aoPlayer(doc,AO_FOCUS),mine=p?Object.keys(aoDots(doc,[p.key])):[];
  s.classList.toggle('focus',!!p);s.style.setProperty('--tone',p?nbqColor(p.color):'var(--g)');s.querySelectorAll('[data-d]').forEach(b=>b.classList.toggle('fx',mine.includes(b.dataset.d)))}
aoClicks.unfocus=()=>{AO_FOCUS=null;aoKeyDraw()};
aoClicks.nextmark=()=>{const l=AO.doc&&aoMarked(AO.doc);if(l&&l.length)aoPick(l.find(d=>d>AO_DAY)||l[0],null,false)};
aoAfter.push(aoKeyDraw);
function aoStripFit(){const s=document.querySelector('#aoDay .ao-strip'),c=s&&s.querySelector('.on');if(c)s.scrollLeft=c.offsetLeft-s.offsetLeft-(s.clientWidth-c.offsetWidth)/2}
aoAfter.push(aoStripFit);
function aoPick(d,key,scroll=true){const doc=AO.doc;if(!doc)return;const days=aoDays(doc.event);if(!days.length)return;AO_DAY=days.includes(d)?d:AO_DAY;
  document.querySelectorAll('#aoDay .ao-strip [data-d]').forEach(b=>{const on=b.dataset.d===AO_DAY;b.classList.toggle('on',on);b.setAttribute('aria-selected',on)});
  const p=document.getElementById('aoDayP');if(!p)return;p.innerHTML=aoDayHTML(doc,AO_DAY);aoKeyDraw();aoStripFit();
  const hit=key&&[...p.querySelectorAll('[data-s]')].find(e=>e.dataset.s===key);if(hit)hit.classList.add('hl');
  const sec=scroll&&document.getElementById('aoDay');if(sec)sec.scrollIntoView({block:'start',behavior:'smooth'})}
AO_TO.day=v=>aoPick(v);
AO_TO.session=v=>aoPick(aoSessionParts(v).day,v);
aoClicks.day=b=>aoPick(b.dataset.d,null,false);
