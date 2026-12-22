/* ===== 「想打」时间格 + 撮合（NBQ_WANT_ON，Issue #1676；迁移 20270120 / 20270121）=====
 * 首页列表最上面：点几个有空的时间，不用发局；同一时段有水平接近的人 → 上面出现「有人一起」，两人都点「我去」才生成私人局。
 * 浅绿格子只在真的有人想打时亮。真实模式走 /api/want；演示模式在本机内存里模拟一位球友。 */
const WANT={days:null,matches:[],sel:null,dirty:false,busy:false,key:'',at:0,saved:false,demo:null};
const WANT_PARTS=[['am','早','9:00'],['pm','午','14:00'],['eve','晚','19:00']];
const wantDay=o=>{const t=dayAt(o),p2=n=>String(n).padStart(2,'0');return `${cwOf(t).getFullYear()}-${p2(cwOf(t).getMonth()+1)}-${p2(cwOf(t).getDate())}`};
const wantOff=day=>{for(let o=0;o<7;o++)if(wantDay(o)===day)return o;return -1};
const wantWhen=m=>{const o=wantOff(m.day),p=WANT_PARTS.find(x=>x[0]===m.part)||WANT_PARTS[0];return `${o===0?'今天':o===1?'明天':o>1?WD[cwOf(dayAt(o)).getDay()]:m.day.slice(5)} ${p[2]}`};
const wantKey=()=>CITY.slug+'|'+(ME?ME.id:'');
const wantLoc=()=>LOC.source&&LOC.source!=='default'&&LOC.lat!=null?{lat:LOC.lat,lng:LOC.lng}:{};
function wantDemoState(){const d=WANT.demo||(WANT.demo={mine:new Set(),match:null,who:null});
  const heat=new Set([wantDay(1)+'|am',wantDay(3)+'|eve']);
  return{days:Array.from({length:7},(_,o)=>({day:wantDay(o),parts:Object.fromEntries(WANT_PARTS.map(([p,,t])=>[p,{mine:!!ME&&d.mine.has(wantDay(o)+'|'+p),others:heat.has(wantDay(o)+'|'+p),open:dayAt(o,t.padStart(5,'0'))>NOW}]))})),matches:ME&&d.match?[d.match]:[]}}
function wantDemoSet(slots){const d=WANT.demo;d.mine=new Set(slots.map(s=>s.day+'|'+s.part));
  if(d.match&&!d.match.game_id&&!d.mine.has(d.match.day+'|'+d.match.part))d.match=null;
  const hit=slots.find(s=>[wantDay(1)+'|am',wantDay(3)+'|eve'].includes(s.day+'|'+s.part));if(!hit||d.match)return 0;
  const o=Object.values(USERS).find(u=>u.id!==ME.id&&Math.abs(u.ntrp-ME.ntrp)<=1.5&&!blockedPair(ME.id,u.id));if(!o)return 0;
  const v=Object.values(VEN)[0],p=WANT_PARTS.find(x=>x[0]===hit.part);
  d.match={id:'wm1',day:hit.day,part:hit.part,starts_at:dayAt(wantOff(hit.day),p[2].padStart(5,'0')).toISOString(),venue_id:v.id,venue_name:v.short,suburb:v.suburb,mine_go:false,game_id:null,other:{id:o.id,nickname:o.name,utr:o.ntrp}};return 1}
function wantApply(j){WANT.days=j.days;WANT.matches=j.matches||[];
  WANT.matches.forEach(m=>{if(m.other&&!USERS[m.other.id])USERS[m.other.id]={id:m.other.id,name:m.other.nickname||'球友',ntrp:+m.other.utr,color:'#E6E3DC',avatar_kind:'letter'}});
  if(!WANT.dirty)WANT.sel=new Set(j.days.flatMap(d=>WANT_PARTS.filter(([p])=>d.parts[p]&&d.parts[p].mine).map(([p])=>d.day+'|'+p)))}
async function wantLoad(){const k=wantKey();if(WANT.busy)return;WANT.busy=true;WANT.at=Date.now();
  try{let j;if(NBQ_NET){const r=await NBQ_NET.get('/api/want',{city:CITY.key},ME?undefined:{noauth:true});if(!r.ok||!r.data||!Array.isArray(r.data.days))return;j=r.data}else j=wantDemoState();
    if(k!==wantKey())return;const before=JSON.stringify([WANT.days,WANT.matches,WANT.key]);WANT.key=k;wantApply(j);
    if(before!==JSON.stringify([WANT.days,WANT.matches,WANT.key]))wantPaint()}
  finally{WANT.busy=false}}
function wantMatchHTML(m){const o=m.other||{},name=esc(o.nickname||'球友'),t=o.utr!=null?lvl({ntrp_min:+o.utr,ntrp_max:+o.utr}):'',lv=/^\d/.test(t)?'UTR '+t:t;
  return `<div class="want-m"><div class="want-m-h"><b>${esc(wantWhen(m))}，有人一起</b><span>${name}${lv?' · '+esc(lv):''}</span></div>
    <div class="want-m-v">${esc(m.venue_name||'')}${m.suburb?` · ${esc(m.suburb)}`:''} · 1.5 小时单打</div>
    ${m.game_id?`<button class="btn btn-p" data-wm-open="${esc(m.game_id)}">约上了，去看看</button>`:m.mine_go?`<p class="want-note">你点了「我去」，对方也确认后才算约上</p>`:`<button class="btn btn-p" data-wm-go="${esc(m.id)}">我去</button><p class="want-note">对方也确认后，才算约上</p>`}</div>`}
function wantHTML(){if(!WANT.days)return'';
  const head=WANT.days.map((d,o)=>`<span>${o===0?'今':WD[cwOf(dayAt(o)).getDay()].slice(1)}</span>`).join('');
  const rows=WANT_PARTS.map(([p,lab,t])=>`<span>${lab}</span>`+WANT.days.map((d,o)=>{const x=d.parts[p]||{},on=WANT.sel.has(d.day+'|'+p);
    return `<button type="button" data-want="${d.day}|${p}" class="${on?'on':x.others?'has':''}" aria-pressed="${on}" aria-label="${o===0?'今天':WD[cwOf(dayAt(o)).getDay()]} ${t}${x.others?'，有人想打':''}"${x.open===false?' disabled':''}></button>`}).join('')).join('');
  const heat=WANT.days.some(d=>WANT_PARTS.some(([p])=>d.parts[p]&&d.parts[p].others)),n=WANT.sel.size;
  return WANT.matches.map(wantMatchHTML).join('')+`<section class="want" aria-label="想打的时间"><div class="want-h"><b>这周想打球吗</b><span>点一下有空的时间，不用发局</span></div>
    <div class="want-g"><span></span>${head}${rows}</div>
    ${WANT.dirty?`<button type="button" class="btn btn-p want-ok" data-want-save${WANT.saving?' disabled':''}>${n?`就这 ${n} 个时间`:'这周先不打了'}</button>`:WANT.saved&&n?'<p class="want-note">记下了，有人对上就告诉你</p>':''}
    <p class="want-note">${heat?'浅绿 = 这个时间已经有人想打':'你是第一个，有人来了告诉你'}</p></section>`}
function wantPaint(){const host=$('#colC')||$('#calView'),old=document.querySelector('.want-host');if(old)old.remove();
  if(!host||!WANT.days||WANT.key!==wantKey())return;
  if($('#colC')?!(UI.tab==='disc'&&UI.mode==='agenda'):UI.mode!=='cal')return;
  host.insertAdjacentHTML('afterbegin',`<div class="want-host">${wantHTML()}</div>`)}
async function wantSave(){if(!ME){openAuth(wantSave,'登录后帮你记下这几个时间');return}
  const slots=[...WANT.sel].map(s=>{const[day,part]=s.split('|');return{day,part}});
  pactGate(async()=>{if(WANT.saving)return;WANT.saving=true;wantPaint();let made=0;
    if(NBQ_NET){const r=await NBQ_NET.put('/api/want',{city:CITY.key,slots,...wantLoc()});if(!r.ok){WANT.saving=false;wantPaint();toast(apiErrText(r.code));return}made=r.data.matched||0}
    else{wantDemoState();made=wantDemoSet(slots)}
    WANT.saving=false;WANT.dirty=false;WANT.saved=true;await wantLoad();wantPaint();
    toast(made?'有人和你对上了':slots.length?'记下了，有人对上就告诉你':'好的，这周先不打')})}
async function wantGo(id){if(WANT.going)return;pactGate(async()=>{if(WANT.going)return;WANT.going=true;try{let gid=null;
  if(NBQ_NET){const r=await NBQ_NET.post('/api/want/matches/'+id+'/go');if(!r.ok){toast(apiErrText(r.code));await wantLoad();return}gid=r.data.game_id}
  else{const m=WANT.demo&&WANT.demo.match;if(m&&m.id===id)m.mine_go=true}
  WANT.at=0;await wantLoad();wantPaint();
  if(!gid){toast('好，等对方确认');return}
  await nbqRefresh();wantOpenGame(gid,true)}finally{WANT.going=false}})}
// 打开成好的那一局；刚约上时顺手打开群聊，先备好一句（可改可删）
function wantOpenGame(gid,chat){if(!GAMES.some(g=>g.id===gid)){toast('这场球局已结束或不公开');return}
  if($('#colC'))select(gid);else openDetail(gid);
  if(chat)setTimeout(()=>{const b=document.querySelector(`[data-cx="game"][data-g="${gid}"]`);if(!b)return;b.click();wantPrefill(gid)},400)}
// 新局的群聊加载完会重画输入框，固定等一下就写会丢：5 秒内新出现的空输入框补上；同一个框只写一次，删掉不会填回来
function wantPrefill(gid){const done=new WeakSet();let left=25;
  const t=setInterval(()=>{const i=document.getElementById('cxIn');
    if(i&&!i.disabled&&!done.has(i)&&i.closest('.cx-th')?.querySelector(`[data-g="${gid}"]`)){done.add(i);if(!i.value){i.value='我带球，你呢？';i.dispatchEvent(new Event('input',{bubbles:true}))}}
    if(!--left)clearInterval(t)},200)}
function wantToggle(k){if(!WANT.sel)return;WANT.sel.has(k)?WANT.sel.delete(k):WANT.sel.add(k);WANT.dirty=true;WANT.saved=false;wantPaint()}
if(NBQ_WANT_ON){
  {const _r=renderDisc;renderDisc=function(){const r=_r.apply(this,arguments);
    if(WANT.key!==wantKey()){WANT.days=null;WANT.dirty=false;WANT.saved=false}
    if(WANT.key!==wantKey()||Date.now()-WANT.at>60e3)wantLoad();wantPaint();return r}}
  document.addEventListener('click',e=>{const t=e.target.closest&&e.target.closest('[data-want],[data-want-save],[data-wm-go],[data-wm-open]');if(!t)return;
    if(t.dataset.want!==undefined)wantToggle(t.dataset.want);else if(t.dataset.wantSave!==undefined)wantSave();else if(t.dataset.wmGo)wantGo(t.dataset.wmGo);else wantOpenGame(t.dataset.wmOpen)});
  {const _t=ntfText;ntfText=function(n){if(n.kind!=='want_match')return _t.apply(this,arguments);const f=U(n.from);return ['有人和你想打的时间对上了',`${f&&f.name?f.name+' 也想打，':''}点开看看要不要去`]}}
  const wantFromNtf=n=>{n.read=true;nrBadge();WANT.at=0;if($('#colC')){UI.tab='disc';UI.mode='agenda';togglePop(false);render()}else go('disc');wantLoad()};
  if(typeof nrOpen==='function'){const _no=nrOpen;nrOpen=function(n){if(n&&n.kind==='want_match'){wantFromNtf(n);return}return _no.apply(this,arguments)}}
  if(typeof ntfOpen==='function'){const _o=ntfOpen;ntfOpen=function(n){if(n&&n.kind==='want_match'){wantFromNtf(n);return}return _o.apply(this,arguments)}}
}
