/* ===== 一月看球：日期条 + 当天场次（#1006 §9 #8）=====
 * 日期条：赛期每天一格（日期大字 + 周几），默认选今天（墨尔本；赛期外选第一天 / 最后一天）。当天面板：日场 / 夜场两块（没有 :n 场次就不画夜场），
 * 写阶段、开始时间；有比赛按球场、顺序列出（「不早于」、改了时间要标出）；附加活动列在「当天还有」。选日只改条和面板，不重画整页（不丢大卡 / 球员的横滑位置）。 */
const aoAddDay=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*864e5).toISOString().slice(0,10);
function aoDays(ev){const a=[];if(!ev||!ev.start||!ev.end)return a;for(let d=ev.start;d<=ev.end&&a.length<60;d=aoAddDay(d,1))a.push(d);return a}
let AO_DAY=null;
function aoDayPick(doc){const days=aoDays(doc.event),t=aoClock(Date.now()).day;if(!days.length)return null;
  return days.includes(AO_DAY)?AO_DAY:days.includes(t)?t:t<days[0]?days[0]:days[days.length-1]}
/* 场次开场时间：官方没公布（夜场预置、资格赛日）写「待官方公布」；已过去的场次不再写（资格赛日始终不会有时间） */
const aoTmText=(k,tm)=>tm||(aoPast(k)?'':'待官方公布');
const aoWho=(doc,k)=>(aoPlayer(doc,k)||{}).name||k||'待定';
/* 对阵一行（原型 v36）：时间 | 球员色圆（点开球员）+ 两个名字 / 球场 | 一起去看。按时间排，没写「不早于」的按开场时间算。 */
function aoMatchRow(doc,m,tm,stage){const solo=!m.b||m.b==='待定';   // 对手没定：只写这一位（原型）
  const av2=[m.a,m.b].map(k=>{const p=aoPlayer(doc,k);return p?`<button class="ao-pl" data-ao="player" data-k="${esc(k)}" style="--tone:${nbqColor(p.color)}" aria-label="${esc(p.name)}">${aoInit(p)}</button>`:''}).join('');
  return `<li><time><b>${esc(m.notBefore||tm||'—')}</b>${m.notBefore?'<small>后</small>':''}</time>${av2?`<span class="ao-pls">${av2}</span>`:''}<div><b>${esc(aoWho(doc,m.a))}${solo?'':' 对 '+esc(aoWho(doc,m.b))}</b><span>${m.court?esc(m.court):'球场待定'}${m.order?' · 第 '+esc(m.order)+' 场':''}${m.round&&m.round!==stage?' · '+esc(m.round):''}${m.status==='moved'?`<b class="ao-moved"> · 时间有变${m.was?'（原 '+esc(m.was)+'）':''}</b>`:''}</span>${m.status==='over'?'<em>已结束</em>':''}</div>${m.status==='over'?'':aoGoHTML(m.session)}</li>`}
/* 「几人要去」一行：真实的球友头像、人数、这场最新一条帖子，整行进场次页。帖子还没读回来时不写人数。 */
function aoWhoInner(k){const ok=typeof AOF!=='undefined'&&AOF.state==='ok',ps=ok?AOF.posts.filter(p=>p.session_key===k):[];
  const ids=[...new Set(ps.flatMap(p=>[p.user_id,...((p.meet&&p.meet.people)||[]).map(x=>x.id)]))];
  const n=ok&&AOF.going?+AOF.going[k]||0:ids.length,known=ok&&(!!AOF.going||!!ids.length),top=ps[0];
  return `${ids.length?`<span class="ao-faces">${ids.slice(0,3).map(id=>av(aoUserOf(AOF.profiles,id))).join('')}</span>`:''}<span><b>${known?aoCountText(n,'要去'):'看看谁去'}</b>${top?`<em>${esc(top.body)}</em>`:''}</span><i aria-hidden="true">›</i>`}
function aoSessionBlock(doc,s){const night=aoSessionParts(s.key).night,tm=night?s.nightTime:s.dayTime,
  ms=(doc.matches||[]).filter(m=>m.session===s.key).sort((a,b)=>String(a.notBefore||tm||'').localeCompare(String(b.notBefore||tm||''))||String(a.court||'').localeCompare(String(b.court||''))||(a.order||0)-(b.order||0));
  return `<div class="ao-sess" data-s="${esc(s.key)}"><div class="ao-sh2"><div><h4><button class="ao-sh" data-ao="sess" data-s="${esc(s.key)}">${night?'夜场':'日场'}</button>${aoTmText(s.key,tm)?`<time>${esc(aoTmText(s.key,tm))}</time>`:''}</h4>${s.stage?`<p>${esc(s.stage)}</p>`:''}</div>${aoGoHTML(s.key)}</div>
  ${ms.length?`<ul>${ms.map(m=>aoMatchRow(doc,m,tm,s.stage)).join('')}</ul>${ms.length>5?`<button class="ao-allm" data-ao="allm">看全部 ${ms.length} 场</button>`:''}`:'<p class="ao-none">对阵还没公布</p>'}
  <button class="ao-whor" data-ao="sess" data-s="${esc(s.key)}" data-who="${esc(s.key)}">${aoWhoInner(s.key)}</button></div>`}
function aoDayHTML(doc,d){const ss=(doc.sessions||[]).filter(s=>s&&aoSessionParts(s.key).day===d).sort((a,b)=>String(a.key).localeCompare(String(b.key)));
  const ex=ss.flatMap(s=>(s.extra||[]).filter(x=>x&&x.title).map(x=>({...x,key:s.key})));
  return `<h3 class="ao-sr">${aoDayText(d)}</h3>${ss.length?`<div class="${ss.length>1?'ao-two':''}">${ss.map(s=>aoSessionBlock(doc,s)).join('')}</div>`:'<p class="ao-none">这天的赛程还没公布</p>'}
  ${ex.length?`<div class="ao-ex"><h4>当天还有</h4><ul>${ex.map(x=>`<li><span>${esc(x.kind||'')}</span><b>${esc(x.title)}</b>${x.kind==='表演'?aoGoHTML(x.key):''}</li>`).join('')}</ul></div>`:''}`}
aoClicks.allm=b=>{b.closest('.ao-sess').classList.add('all');b.remove()};
aoParts.push(doc=>{const days=aoDays(doc.event),d=aoDayPick(doc),dots=aoDots(doc,AOM.follows);if(!d)return '';AO_DAY=d;
  return `<section class="ao-sec" id="aoDay"><h2 class="ao-h">赛程日历</h2><div class="ao-strip" role="tablist">${days.map(x=>`<button role="tab" data-ao="day" data-d="${x}" aria-selected="${x===d}" class="${x===d?'on':''}"><span>周${AO_WK[new Date(x+'T00:00:00Z').getUTCDay()]}</span><b>${+x.slice(8)}</b><u>${dots[x]?`<i class="ao-dot${dots[x].sure?' sure':''}"></i>`:''}</u></button>`).join('')}</div>
  <div id="aoKey"></div><div class="ao-dayp" id="aoDayP">${aoDayHTML(doc,d)}</div><button class="ao-more" data-ao="sched">展开全部场次</button></section>`});
/* 「看赛程」：日历点亮他的日子、其他变淡，下面列他的比赛，可收起 */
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
/* E1（梳理 v2 §4.2，开关 NBQ_AO_CAL_ON：正式站默认关、测试库默认开）：场次、关注球员的那一场加到手机日历。和球局同一套 .ics 写法（下载文件，系统日历打开），不建表。
 * 墨尔本墙上时间换成 UTC 写；没公布时间的写成全天。UID 固定（场次 + 球员），再加一次是更新不是重复。 */
const NBQ_AO_CAL_ON=nbqFF('NBQ_AO_CAL_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_ao_cal');if(v==='1'||v==='0')return v==='1'}catch(_){}return typeof NBQ_ENV!=='undefined'&&NBQ_ENV==='staging'})());
function aoUtc(day,hm){const[y,mo,d]=day.split('-').map(Number),[h,mi]=hm.split(':').map(Number),want=Date.UTC(y,mo-1,d,h,mi);let t=want;
  for(let i=0;i<3;i++)t+=want-Date.parse(aoClock(t).at+':00Z');return t}
const aoIcsEsc=s=>String(s).replace(/[\\;,]/g,m=>'\\'+m).replace(/\n/g,'\\n');
function aoIcs(doc,k,pk,now){const s=(doc.sessions||[]).find(x=>x&&x.key===k);if(!s)return null;const p=aoSessionParts(k),pl=pk?aoPlayer(doc,pk):null,
  m=pl&&(doc.matches||[]).find(x=>x&&x.session===k&&(x.a===pk||x.b===pk)),tm=(m&&m.notBefore)||(p.night?s.nightTime:s.dayTime),hm=/^\d\d:\d\d$/.test(tm||'')?tm:null,
  f=t=>new Date(t).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,''),dd=d=>d.replace(/-/g,''),
  name=m?aoWho(doc,m.a)+(m.b&&m.b!=='待定'?' 对 '+aoWho(doc,m.b):''):pl?pl.name:'',start=hm&&aoUtc(p.day,hm),
  when=hm?['DTSTART:'+f(start),'DTEND:'+f(start+(m?3:6)*36e5)]:['DTSTART;VALUE=DATE:'+dd(p.day),'DTEND;VALUE=DATE:'+dd(aoAddDay(p.day,1))],
  url=typeof nbqLinkFor==='function'?nbqLinkFor('https://nanbanqiu.app/#/ao/s/'+k,location.hostname):'https://nanbanqiu.app/#/ao/s/'+k,
  note=(m&&m.notBefore?'不早于 '+m.notBefore+' 开打':hm?hm+' 开场':'开场时间还没公布')+'。南伴球 · 一起看澳网 '+url;
  return['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//nanbanqiu//CN','BEGIN:VEVENT','UID:ao-'+k.replace(':','-')+(pl?'-'+pk:'')+'@nanbanqiu.app','DTSTAMP:'+f(now||Date.now()),...when,
    'SUMMARY:'+aoIcsEsc('🎾 澳网 · '+(name?name+' · ':'')+aoSesShort(k)),'LOCATION:'+aoIcsEsc((m&&m.court?m.court+', ':'')+'Melbourne Park'),'DESCRIPTION:'+aoIcsEsc(note),'URL:'+url,
    ...(hm?['BEGIN:VALARM','TRIGGER:-PT2H','ACTION:DISPLAY','DESCRIPTION:2 小时后开场','END:VALARM']:[]),'END:VEVENT','END:VCALENDAR'].join('\r\n')}
/* 场次页、球员圈「下一场」下面的一行；过去的场次不画 */
const aoCalRow=(k,pk,sub)=>NBQ_AO_CAL_ON&&k&&!aoPast(k)?`<button class="ao-next" data-ao="cal" data-s="${esc(k)}"${pk?` data-k="${esc(pk)}"`:''}><b>加到日历</b><span>${esc(sub)}</span><i aria-hidden="true">›</i></button>`:'';
aoClicks.cal=b=>{const t=AO.doc&&aoIcs(AO.doc,b.dataset.s,b.dataset.k);if(!t)return;const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([t],{type:'text/calendar'}));a.download='nanbanqiu-ao-'+b.dataset.s.replace(':','-')+(b.dataset.k?'-'+b.dataset.k:'')+'.ics';a.click();
  toast(/TRIGGER/.test(t)?'已加到日历（提前 2 小时提醒）':'已加到日历（开场时间公布后再加一次）')};
