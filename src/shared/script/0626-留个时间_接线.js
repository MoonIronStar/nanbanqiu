/* ===== 「留个时间」接进现有页面（开关 NBQ_AVAIL_ON）：首页、我的、球局详情、发局、聊天、通知 =====
 * 两端结构不同只在这里分：手机端首页 #calView / 详情 #dBody；网页端首页 #colC（日程）/ 详情 #colR。开关关着时一个包装都不装。 */
const avWebShell=()=>!!document.getElementById('colC');
const avHomeHost=()=>{if(UI.tab!=='disc')return null;if(avWebShell())return UI.mode==='agenda'?$('#colC'):null;return UI.mode==='cal'?$('#calView'):null};
const avHomeDay=()=>avWebShell()?UI.page:UI.day;
const avFiltered=()=>!!(F.levels.size||F.types.size||(F.tags&&F.tags.size)||F.utr||F.radius<RADIUS_DEFAULT);   // UTR 和缩小距离同样会把局筛掉
const avDayGames=o=>api.list().filter(c=>dOff(c.start)===o&&!c.past);
const avHasGame=()=>!!ME&&GAMES.map(V).some(c=>!c.past&&c.status!=='cancelled'&&(c.isHost||c.mine==='approved'||c.mine==='pending')&&dOff(c.start)<7);
const avBusyAt=k=>{const s=nbqAvailUnkey(k);return !!ME&&GAMES.map(V).some(c=>!c.past&&c.status!=='cancelled'&&(c.isHost||c.mine==='approved')&&avIso(c.start)===s.day&&nbqAvailPartOf(avHour(c.start))===s.part)};
const avReady=()=>!!(AV.st&&!AV.st.off&&AV.key===avUserKey());
// 本次打开出过别的提示 / 引导条正开着：偶遇让路
const avOtherPrompt=()=>!!((typeof nbqIntroShowing==='function'&&nbqIntroShowing())||(typeof NBQ_PROMPT!=='undefined'&&(NBQ_PROMPT.held||NBQ_PROMPT.any))||(typeof NBQ_SYS_ASKED!=='undefined'&&NBQ_SYS_ASKED)||(typeof NBQ_PROMPT_SEEN!=='undefined'&&NBQ_PROMPT_SEEN));
/* ---------- 失望后的偶遇（只一次） ---------- */
const AV_WAIT={empty:3000,again:600,full:1200,back:600};   // 毫秒：空日停一会；第二个空日快一些；进不去的局：电脑端 full，手机端返回列表后 back
const avMissed=c=>!c.isHost&&(stateOf(c)==='full'||stateOf(c)==='rejected'||stateOf(c)==='cancelled'&&(c.mine==='approved'||c.mine==='pending'))&&!(ME&&blockedPair(ME.id,c.host_id));
// 此刻停在哪个「失望」上：点开的满员 / 没排上 / 取消的局，或首页一局都没有的那一天
function avMeetSpot(){
  const web=avWebShell(),id=web?UI.sel:UI.detail,g=id&&id===AV.picked&&GAMES.find(x=>x.id===id);
  // 手机端：人还在看这场局时不打断，记下来，返回首页列表后再弹。手机空日不弹浮层，改用空日卡（avPaintEmpty）
  if(!web){if(UI.detail){AV.missed=g&&avMissed(V(g))?id:null;return''}if(!avHomeHost())AV.missed=null;return AV.missed?'full:'+AV.missed:''}
  if(g&&UI.tab==='disc'&&avMissed(V(g)))return'full:'+id;
  // 开着 Club Social 时空日不是 .none：电脑端是一张没有球友局的日程格子（俱乐部场次在 .csn-box）
  const box=avHomeHost();if(!box||avFiltered()||(typeof nbqListDown==='function'&&nbqListDown()))return'';
  const grid=web&&box.querySelector('.ag:not(.csn-box)');
  if(!(box.querySelector('.none')||grid&&!grid.querySelector('.gc')))return'';
  return'empty:'+avDay(avHomeDay())}
const avCovered=()=>document.visibilityState==='hidden'||!!document.querySelector('#sheet.show,#mbg.show,#pop.show,#pnbar,#mpPage:not([hidden])')||typeof snAt==='function'&&!!snAt();
function avMeetWhy(){return nbqAvailMeet({on:true,deep:!!(UI.landing||(typeof NBQ_INTRO!=='undefined'&&NBQ_INTRO.deep)),ready:avReady(),storage:avStorage(),asked:avAsked(),
  marked:!!(AV.sel.size||avIntro()),hasGame:avHasGame(),otherPrompt:avOtherPrompt(),openSlots:Object.keys(NBQ_AVAIL_PRESETS).some(k=>avPresetKeys(k).length)})}
function avMeetWatch(){
  if(!avShowing()&&typeof nbqPromptRelease==='function')nbqPromptRelease('avail_nudge');   // 网页端弹窗关掉没有 closeSheet 那条路
  if(!avReady()||!avMissOn()&&avAsked())return;const spot=avMeetSpot();if(spot===AV.spot)return;   // 还在同一处：计时照走
  clearTimeout(AV.timer);AV.spot=spot;if(!spot)return;
  const empty=spot.startsWith('empty:');if(empty)AV.empties.add(spot);
  AV.timer=setTimeout(()=>avMeetTry(spot),!empty?(avWebShell()?AV_WAIT.full:AV_WAIT.back):AV.empties.size>1?AV_WAIT.again:AV_WAIT.empty)}
function avMeetTry(spot){
  AV.spot='';if(avMeetSpot()!==spot)return;
  AV.missed=null;if(avCovered())return;if(avMissOn()){if(spot.startsWith('full:'))avMissTry(spot.slice(5));return}   // 方向 B：手机端改问那一天的时段
  if(avMeetWhy()!=='show')return;   // 返回后只试这一次
  if(typeof nbqPromptTake==='function'&&!nbqPromptTake({id:'avail_nudge',level:3}).ok)return;
  const m=avMem();m.meet=avToday();if(!avMemSave(m))return;
  avEv('avail_nudge',{act:'shown'});avMeetOpen()}
/* 失望之后（方案「出现逻辑」§3.2，F3）：满员 / 没排上 / 被取消，返回列表后问那一天还有哪段有空，列那天的时段（那场所在的一段排第一、灯微微亮一下，不替他点亮）。
 * 出不出只问 nbqAvailInvite('miss')（0627，和主动邀请共用一份预算）；不受 NBQ_AVAIL_INVITE_ON 管，只跟着方向 B。电脑端照旧。 */
const avMissOn=()=>NBQ_AVAIL_DAY_ON&&!avWebShell()&&typeof nbqAvailInvite==='function';
function avMissFacts(g){const now=Date.now(),day=avIso(new Date(g.starts_at)),o=avOff(day);
  return{...aviFacts(now),on:avMissOn()&&avOn()&&!(AV.st&&AV.st.off),busy:avCovered(),dayLit:[...avLitSet()].some(k=>nbqAvailUnkey(k).day===day),dayOpen:o>=0&&avDayParts(o).length>0}}
function avMissTry(id){const g=GAMES.find(x=>x.id===id);if(!g)return;const now=Date.now(),d=nbqAvailInvite('miss',avMissFacts(g),aviMem(),now);
  if(!d.show){avEv('avail_nudge',{act:'skip',trig:'miss',why:d.reason});return}
  if(typeof nbqPromptTake==='function'&&!nbqPromptTake({id:'avail_nudge',level:3}).ok)return;   // 先占位再开，中间不等
  const day=avIso(new Date(g.starts_at));AV.miss={day,o:avOff(day),p:nbqAvailPartOf(avHour(new Date(g.starts_at))),st:stateOf(V(g)),lit:false};avOpenSheet('miss');
  if(!document.querySelector('#sheet.show .av-sheet[data-sheet="miss"]')){AV.miss=null;if(typeof nbqPromptRelease==='function')nbqPromptRelease('avail_nudge');return}   // 没画出来：不记「出现过」
  aviNote('shown');avEv('avail_nudge',{act:'shown',trig:'miss'})}
function avMissEnd(dismiss){const m=AV.miss;if(!m)return;AV.miss=null;if(dismiss&&!m.lit){aviNote('dismiss');avEv('avail_nudge',{act:'dismiss',trig:'miss'})}
  if(typeof nbqPromptRelease==='function')nbqPromptRelease('avail_nudge')}
/* ---------- 手机空日卡 ---------- */
// lit = 本次打开已经亮过一次（之后的空日直接亮着）
const AV_LIT={on:false,day:'',timer:0,days:new Set()};
// 邀请（第二步）给谁看：读到了、没留过时间、没有引荐、未来 7 天没有球局、还有能选的时段
const avInviteOk=()=>avReady()&&!AV.sel.size&&!avIntro()&&!avHasGame()&&Object.keys(NBQ_AVAIL_PRESETS).some(k=>avPresetKeys(k).length);
function avPaintEmpty(){
  if(avWebShell())return;const box=avHomeHost();box&&box.querySelector('.av-hidden')?.classList.remove('av-hidden');
  const none=box&&box.querySelector('.none, .csn-nogame');   // 有俱乐部场次、没有球友局的那天也给卡片
  if(!none||avFiltered()||AV.st&&AV.st.off||(typeof nbqListDown==='function'&&nbqListDown())||avDayGames(UI.day).length){clearTimeout(AV_LIT.timer);AV_LIT.day='';return}
  const day=avDay(UI.day),ok=avInviteOk(),over=none.textContent.includes('已结束'),o=UI.day;
  const title=over?'今天的球局已结束':`${o===0?'今天':o===1?'明天':avDayName(day)}暂无${none.classList.contains('csn-nogame')?'球友局':'球局'}`;
  none.classList.add('av-hidden');
  if(NBQ_AVAIL_DAY_ON&&!over&&avDayParts(o).length&&(!AV.st||avReady())){clearTimeout(AV_LIT.timer);AV_LIT.day='';   // 「还没有」比「暂无」更贴切：这天还可能有人发起
    none.insertAdjacentHTML('afterend',`<div class="av-host">${avDayHTML(title.replace('暂无','还没有'),o,!AV.woke)}</div>`);AV.woke=1;
    {const m=avMem(),r=box.querySelector('.av-row.match,.av-row.wait');   // 配上的那一格：记下看过（第二盏灯只亮起一次）、记下是哪一格（没成时好让它熄掉）
     if(r){if(!m.done.includes('met:'+r.dataset.i)){m.done.push('met:'+r.dataset.i);AV.metAt={v:r.dataset.i,t:Date.now()}}m.met={id:r.dataset.i,k:r.dataset.k};avMemSave(m)}
     else if(m.met&&box.querySelector('.av-row.met-gone')){AV.goneAt={v:m.met.k,t:Date.now()};delete m.met;avMemSave(m)}}
    return}
  none.insertAdjacentHTML('afterend',`<div class="av-host">${avEmptyHTML(title,o,AV_LIT.on&&ok)}</div>`);
  if(AV_LIT.on||!ok||AV_LIT.day===day)return;
  clearTimeout(AV_LIT.timer);AV_LIT.day=day;AV_LIT.days.add(day);
  AV_LIT.timer=setTimeout(()=>avLight(day),AV_LIT.days.size>1?AV_WAIT.again:AV_WAIT.empty)}
function avLight(day){
  if(!avHomeHost()||avDay(UI.day)!==day||!avInviteOk()){AV_LIT.day='';return}
  if(document.visibilityState==='hidden'||UI.detail||document.querySelector('#sheet.show')){AV_LIT.timer=setTimeout(()=>avLight(day),1000);return}
  AV_LIT.on=true;avEv('avail_nudge',{act:'shown'});avPaint()}
/* 点亮 / 熄灭一格：先改画面，再存整组；存的时候又点了就接着存最新的；没存上退回原样，卡里一行小字 */
function avLamp(b){if(AV.st&&AV.st.off)return;const k=b.dataset.k,set=new Set(avLitSet()),on=!set.has(k);on?set.add(k):set.delete(k);AV.want=set;AV.dayErr=false;
  b.classList.toggle('on',on);b.classList.toggle('lit-now',on);b.setAttribute('aria-pressed',on);b.querySelector('em').textContent=on?'已留':b.classList.contains('peer')?'有人也空着':b.classList.contains('prev')?'上周也留过':'';b.closest('.av-day')?.querySelector('.av-err')?.remove();avRing();
  if(on)try{navigator.vibrate&&navigator.vibrate(8)}catch(_){}   // 安卓轻轻一下；iPhone 网页没有震动接口
  if(!ME){openAuth(()=>avDayAfterLogin(set),on?`登录后为你留着${avSlotName(k)}`:'登录后保存这些时间');return}
  on?pactGate(avDaySave):avDaySave()}
async function avDayAfterLogin(set){const r=await AV.net.get('/api/avail',{city:CITY.key});   // 和账号里原来留着的合在一起，读不到就不写（G4）
  if(!r.ok){AV.want=null;AV.dayErr=true;avPaint();return}AV.want=new Set([...avKeys(r.data.slots),...set]);avDaySave()}
async function avDaySave(){const set=AV.want;if(AV.daySaving||!set||!ME)return;AV.daySaving=true;
  const r=await AV.net.put('/api/avail',{city:CITY.key,slots:avSlots(set),...avLoc()});AV.daySaving=false;
  if(!r.ok){AV.want=null;AV.dayErr=true;document.querySelectorAll('.av-row.lit-now').forEach(e=>{e.classList.remove('lit-now');e.classList.add('fail')});setTimeout(avPaint,500);return}   // 灯像接触不良闪两下再退回
  AV.sel=new Set(set);avEv('avail_save',{n:set.size,matched:r.data.matched?1:0,from:'day'});
  {const m=avMem();if(set.size&&!m.taught){m.taught=1;avMemSave(m);AV.teach=1;const box=document.querySelector('.av-day .av-rows');box&&!box.parentNode.querySelector('.av-note')&&box.insertAdjacentHTML('afterend','<p class="av-note">只有你自己看得到 · 再点一下取消</p>')}}   // 只教一次：谁看得到、怎么取消
  if(AV.want&&[...AV.want].join()!==[...set].join()){avDaySave();return}
  AV.want=null;if(AV.st)avTake({...AV.st,slots:avSlots(set)});   // 不重画：刚亮起的灯正在呼吸
  if(!r.data.matched)return;AV.at=0;await avLoad(true);
  const i=avIntro();if(i&&!i.game_id&&!i.mine)setTimeout(avOpenIntro,1200)}   // 当场配上：灯亮稳了再揭晓（两格状态见下一个 PR）
// 日期条：留了时间的那天，小点换成小绿环
// 附近有人也留了哪些时段（只给时段，不给人数和是谁）：到了就把那几行标上，不整张重画（免得打断正在演的出场）
async function avPeersLoad(){if(!NBQ_AVAIL_DAY_ON||!ME||avWebShell()||!avReady())return;const key=AV.key,r=await AV.net.post('/api/avail/peers',{city:CITY.key,...avLoc()});
  if(!r.ok||AV.key!==key)return;AV.peers=new Set((r.data.peers||[]).map(x=>nbqAvailKey(x.day,x.part)));
  document.querySelectorAll('.av-day .av-row:not(.on)').forEach(e=>{const p=AV.peers.has(e.dataset.k);e.classList.toggle('peer',p);e.querySelector('em').textContent=p?'有人也空着':e.classList.contains('prev')?'上周也留过':''})}
function avRing(){if(!NBQ_AVAIL_DAY_ON||avWebShell())return;const days=new Set([...avLitSet()].map(k=>nbqAvailUnkey(k).day));
  document.querySelectorAll('.wd[data-day]').forEach(e=>e.classList.toggle('av-ring',days.has(avDay(+e.dataset.day))))}
function avPaintTop(){
  if(avWebShell())return;const box=avHomeHost(),i=box&&avIntro();if(!i||!i.game_id)return;
  const d=new Date(i.starts_at),g=GAMES.find(x=>x.id===i.game_id);if(+d+36e5<=+NOW||g&&g.status==='cancelled')return;
  box.insertAdjacentHTML('afterbegin',`<div class="av-host">${avBookedHTML(i,d)}</div>`)}
// 首页只有两样：约上了的小卡、空日卡；其余状态只在「我的」
function avPaint(){
  if(!avOn())return;
  document.querySelectorAll('.av-host').forEach(e=>e.remove());
  avPaintMe();avPaintEmpty();avPaintTop();avRing();if(AV.sheet==='miss'&&AV.miss)avRedraw();   // 没存上时浮层里那一行也退回、写小字
}
// 「我的」里的入口：不是主功能，新版列表（.me2）里排在最后一组（设置）前面；旧版列表沿用 .group
function avPaintMe(){
  const box=avWebShell()?(UI.tab==='me'?$('#colL'):null):$('#meBody');if(!box||!ME||!avReady()||box.querySelector('.av-megroup'))return;
  const list=box.querySelector('.me2'),sub=AV.sel.size?avSummary(' · '):'哪天想打一场？';
  const line=(act,title,text,cls='')=>`<button type="button" class="me2-row${cls}" data-av="${act}" data-from="me"><span class="me2-ico">${avIc(AV_ICONS.grid)}</span><span class="me2-v"><b>${title}</b><small>${text}</small></span><svg class="ch"><use href="#i-ch"/></svg></button>`,i=avIntro();
  const news=!i?'':i.game_id?line('open',`已约好 · ${avDayName(i.day)} ${hm(new Date(i.starts_at))}`,avName(i.other),' av-news'):i.mine?line('open','已回复想打',avWhen(i),' av-news'):line('open','有个小惊喜','点击查看',' av-news');
  const row=`<div class="me2-g av-host av-megroup">${news}${line('edit','随缘约球',sub)}</div>`;
  if(list){const last=list.querySelector(':scope>.me2-g:last-of-type');last?last.insertAdjacentHTML('beforebegin',row):list.insertAdjacentHTML('beforeend',row);return}
  const g=box.querySelector('.group');if(g)g.insertAdjacentHTML('beforebegin',row)}   // 旧版「我的」（NBQ_ME2_ON 关）沿用同一行样式
// 发起人订到的正好是建局时填的那个场：不用换场地，点一下就当订好了（清掉占位说明）
function avPaintBooked(c,web){
  if(!c.v.tbd||!c.isHost||c.past||c.status==='cancelled')return;
  const at=(web?document.querySelector('#colR'):$('#dBody'))?.querySelector('.pass-place');if(!at||!VEN[c.venue_id])return;
  at.insertAdjacentHTML('afterend',`<div class="av-host av-booked"><button type="button" class="av-go" data-av="booked" data-g="${esc(c.id)}">确认场地：${esc(VEN[c.venue_id].short)}</button></div>`)}
function avPaintDetail(){
  if(!ME||!avReady())return;const web=avWebShell(),id=web?UI.sel:UI.detail,g=id&&GAMES.find(x=>x.id===id);if(!g)return;
  avPaintBooked(V(g),web)}
/* 场地还没订时，聊天开头一行背景提示：怎么订、发起人在哪改；附两个近的球场，只是参考，不能点 */
function avPaintChat(tid){
  const t=THREADS.find(x=>x.id===tid),i=avIntro();if(!t||!i||t.game_id!==i.game_id)return;
  const g=GAMES.find(x=>x.id===t.game_id);if(!g||g.note!==GAME_TBD)return;
  const list=document.querySelector(`.cx-th[data-t="${tid}"] .cx-msgs`);if(!list||list.querySelector('.av-courts'))return;
  const who=ME&&g.host_id===ME.id?'由你订场，订好后在球局中更新球场。':`由 ${avName(i.other)} 订场。`,near=i.courts&&i.courts.length?`<br>附近球场（仅供参考）：${i.courts.map(esc).join('、')}`:'';
  list.insertAdjacentHTML('afterbegin',`<div class="cx-sys av-courts">场地未定，${who}${near}</div>`)}
function avOpenGame(gid){if(!GAMES.some(g=>g.id===gid)){toast('球局已结束或未公开');return false}avWebShell()?select(gid):openDetail(gid);return true}
function avOpenChat(gid){if(!avOpenGame(gid))return;const m=avMem();if(!m.done.includes('chat:'+gid)){m.done.push('chat:'+gid);avMemSave(m)}setTimeout(()=>{const b=document.querySelector(`[data-cx="game"][data-g="${gid}"]`);if(b)b.click()},350)}
/* 从通知点进来 */
async function avFromNotif(n){
  AV.pushed=n.id;n.read=true;if(typeof nrBadge==='function')nrBadge();
  if(n.kind==='avail_hit'){if(!avWebShell())closeSheet();avOpenGame(n.game_id);return}
  if(!avWebShell()){closeSheet();if(UI.detail)closeDetail();go('disc')}else{$('#pop')&&$('#pop').classList.remove('show');UI.tab='disc';UI.mode='agenda';render()}
  await avLoad(true);
  const i=avIntro();
  if(n.kind==='avail_game'&&!(i&&i.game_id===n.game_id)){avOpenChat(n.game_id);return}
  avOpenIntro()}
const AV_ACT={
  pick:b=>avPick(b.dataset.from||'status',[],b.dataset.pre),
  edit:b=>avPick(b.dataset.from||'status'),
  notify:()=>avNotify(),
  women:()=>avWomen(),
  save:()=>avPut(new Set(AV.draft),AV.from),
  clear:()=>avPut(new Set(),AV.from),
  meetGo:()=>{avEv('avail_nudge',{act:'tap'});avOpenSheet('meetPick')},
  meetNo:()=>{avEv('avail_nudge',{act:'dismiss'});avClose()},
  preset:b=>avPut(new Set([...AV.sel,...avPresetKeys(b.dataset.p)]),'meet_'+b.dataset.p),
  own:()=>avPick('meet'),
  same:b=>{avNextWeek().forEach(k=>{const el=document.querySelector(`.av-sheet .av-cell[data-k="${k}"]`);if(el&&!el.classList.contains('on'))avToggle(el,true)});b.remove()},
  lamp:b=>avLamp(b),
  missNo:()=>{avMissEnd(true);avClose()},missDone:()=>{avMissEnd(false);avClose()},
  decline:()=>avOpenSheet('decline'),noTime:()=>avAnswer('time'),noFit:()=>avAnswer('nofit'),
  resume:()=>{AV.want=new Set(AV.sel);avDaySave().then(()=>{AV.at=0;avLoad(true)})},
  close:()=>avClose(),
  view:b=>{avEv('avail_found',{act:'view'});AV.sheet=null;INV_CLOSE();avOpenGame(b.dataset.g)},
  open:()=>avOpenIntro(),
  see:()=>avOpenSheet('intro'),
  card:b=>{AV.sheet=null;openCard(b.dataset.u)},
  yes:()=>avAnswer('yes'),no:()=>avAnswer('no'),withdraw:()=>avAnswer('withdraw'),
  chat:b=>{avClose();avOpenChat(b.dataset.g)},
  booked:async b=>{const g=GAMES.find(x=>x.id===b.dataset.g);if(!g)return;
    if(typeof NBQ_NET!=='undefined'&&NBQ_NET){if(!await nbqEdit(g.id,{note:''}))return}else g.note='';
    toast('场地已更新');render();if(!avWebShell()&&UI.detail)renderDetail()}
};
if(NBQ_AVAIL_ON){
  document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-av]');if(!b||b.disabled||!avOn())return;const f=AV_ACT[b.dataset.av];if(f){e.preventDefault();f(b)}});
  const after=(name,fn)=>{const o=window[name];if(typeof o==='function')window[name]=function(){const r=o.apply(this,arguments);if(avOn())try{fn.apply(this,arguments)}catch(err){console.error(err)}return r}};
  after('renderDisc',()=>{if(AV.key!==avUserKey())avLoad(true);else{avLoad();avPaint();avMeetWatch()}});
  after('renderMe',avPaintMe);after('renderLeft',avPaintMe);
  after('renderDetail',avPaintDetail);after('renderRight',avPaintDetail);
  // 失望浮层里点亮一格：点亮本身由 avLamp 处理；这里只记「点亮过」、换底部（不整张重画：刚亮起的灯正在呼吸）
  document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('.av-sheet[data-sheet="miss"] [data-av="lamp"]'),m=AV.miss;if(!b||!m)return;
    if(b.classList.contains('on')&&!m.lit){m.lit=true;aviNote('lit');avEv('avail_nudge',{act:'lit',trig:'miss'})}const f=document.querySelector('.av-sheet[data-sheet="miss"] .avi-foot');if(f)f.innerHTML=avMissFoot()});
  {const o=window.closeSheet;if(typeof o==='function')window.closeSheet=function(){if(document.querySelector('#sheet.show .av-sheet[data-sheet="miss"]'))avMissEnd(true);return o.apply(this,arguments)}}   // × / 下滑 / 点遮罩
  const picked=id=>{AV.picked=id;avMeetWatch()};after('openDetail',picked);after('select',picked);after('closeDetail',avMeetWatch);
  after('cxDraw',avPaintChat);after('cxPatch',t=>avPaintChat(t&&t.id));
  {const _t=ntfText;ntfText=function(n){if(!n||!/^avail_/.test(n.kind))return _t.apply(this,arguments);
    const i=avIntro(),u=U(n.from),who=u&&u.name?u.name:'球友',g=n.game_id&&GAMES.find(x=>x.id===n.game_id),c=g&&V(g),when=c?`${relDay(c.start)} ${hm(c.start)}`:'';
    if(n.kind==='avail_intro')return['有个小惊喜','点击查看'];
    if(n.kind==='avail_game')return[when?`已约好：${when}`:'已约好',`与${who}单打 · 场地待定`];
    return['有可加入的球局',c?`${when} · ${c.v.short}`:'查看详情']}}
  {const _o=nrOpen;nrOpen=function(n){if(n&&/^avail_/.test(n.kind)){avFromNotif(n);return}return _o.apply(this,arguments)}}
  // 点推送：直接到对应的引荐 / 球局 / 聊天，不先停在通知页
  if(typeof nbqOpenFromPush==='function'){const _o=nbqOpenFromPush;nbqOpenFromPush=function(force,w,nid){
    const id=nid!=null?nid:force?null:NBQ_PUSH_N,n=ME&&id!=null&&(force||!NBQ_PUSH_DONE)&&NOTIFS.find(x=>String(x.id)===String(id)&&x.user_id===ME.id);
    if(!n||!/^avail_/.test(n.kind))return _o.apply(this,arguments);
    NBQ_PUSH_DONE=true;if(AV.pushed===n.id&&!force)return;   // 冷启动时本机快照里已经打开过
    const open=()=>avFromNotif(n),late=w||NBQ_PUSH_W;if(late&&lateBusy(late))lateChip('新通知在这儿',()=>{sbaDropLayers();open()});else open()}}
  if(typeof ntfOpen==='function'){const _o=ntfOpen;ntfOpen=function(n){if(n&&/^avail_/.test(n.kind)){avFromNotif(n);return}return _o.apply(this,arguments)}}
}
