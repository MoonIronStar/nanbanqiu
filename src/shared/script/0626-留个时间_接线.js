/* ===== 「留个时间」接进现有页面（开关 NBQ_AVAIL_ON）：首页、我的、球局详情、发局、聊天、通知 =====
 * 两端结构不同只在这里分：手机端首页 #calView / 详情 #dBody；网页端首页 #colC（日程）/ 详情 #colR。开关关着时一个包装都不装。 */
const avWebShell=()=>!!document.getElementById('colC');
const avHomeHost=()=>{if(UI.tab!=='disc')return null;if(avWebShell())return UI.mode==='agenda'?$('#colC'):null;return UI.mode==='cal'?$('#calView'):null};
const avHomeDay=()=>avWebShell()?UI.page:UI.day;
const avFiltered=()=>!!(F.levels.size||F.types.size||(F.tags&&F.tags.size));
const avDayGames=o=>api.list().filter(c=>dOff(c.start)===o&&!c.past);
const avHasGame=()=>!!ME&&GAMES.map(V).some(c=>!c.past&&c.status!=='cancelled'&&(c.isHost||c.mine==='approved'||c.mine==='pending')&&dOff(c.start)<7);
const avBusyAt=k=>{const s=nbqAvailUnkey(k);return !!ME&&GAMES.map(V).some(c=>!c.past&&c.status!=='cancelled'&&(c.isHost||c.mine==='approved')&&avIso(c.start)===s.day&&nbqAvailPartOf(avHour(c.start))===s.part)};
const avReady=()=>!!(AV.st&&!AV.st.off&&AV.key===avUserKey());
// 本次打开出过别的提示 / 引导条正开着：偶遇让路
const avOtherPrompt=()=>!!((typeof nbqIntroShowing==='function'&&nbqIntroShowing())||(typeof NBQ_PROMPT!=='undefined'&&(NBQ_PROMPT.held||NBQ_PROMPT.any)));
/* ---------- 失望后的偶遇（只一次） ---------- */
const AV_WAIT={empty:3000,again:600,full:1200};   // 毫秒：空日停一会；第二个空日、点开进不去的局快一些
const avMissed=c=>!c.isHost&&(stateOf(c)==='full'||stateOf(c)==='rejected'||stateOf(c)==='cancelled'&&(c.mine==='approved'||c.mine==='pending'))&&!(ME&&blockedPair(ME.id,c.host_id));
// 此刻停在哪个「失望」上：点开的满员 / 没排上 / 取消的局，或首页一局都没有的那一天
function avMeetSpot(){
  const web=avWebShell(),id=web?UI.sel:UI.detail,g=id&&id===AV.picked&&GAMES.find(x=>x.id===id);
  if(g&&(!web||UI.tab==='disc'))if(avMissed(V(g)))return'full:'+id;
  if(!web&&UI.detail)return'';
  // 开着 Club Social 时空日不是 .none：手机端是 .csn-nogame 那一行，电脑端是一张没有球友局的日程格子（俱乐部场次在 .csn-box）
  const box=avHomeHost();if(!box||avFiltered())return'';
  const grid=web&&box.querySelector('.ag:not(.csn-box)');
  if(web?!(box.querySelector('.none')||grid&&!grid.querySelector('.gc')):!box.querySelector('.none,.csn-nogame')||avDayGames(avHomeDay()).length)return'';
  return'empty:'+avDay(avHomeDay())}
const avCovered=()=>document.visibilityState==='hidden'||!!document.querySelector('#sheet.show,#mbg.show,#pop.show,#pnbar,#mpPage:not([hidden])')||typeof snAt==='function'&&!!snAt();
function avMeetWhy(){return nbqAvailMeet({on:true,deep:!!(UI.landing||(typeof NBQ_INTRO!=='undefined'&&NBQ_INTRO.deep)),ready:avReady(),storage:avStorage(),asked:avAsked(),
  marked:!!(AV.sel.size||avIntro()),hasGame:avHasGame(),otherPrompt:avOtherPrompt(),openSlots:Object.keys(NBQ_AVAIL_PRESETS).some(k=>avPresetKeys(k).length)})}
function avMeetWatch(){
  if(!avShowing()&&typeof nbqPromptRelease==='function')nbqPromptRelease('avail_nudge');   // 网页端弹窗关掉没有 closeSheet 那条路
  if(!avReady()||avAsked())return;const spot=avMeetSpot();if(spot===AV.spot)return;   // 还在同一处：计时照走
  clearTimeout(AV.timer);AV.spot=spot;if(!spot)return;
  const empty=spot.startsWith('empty:');if(empty)AV.empties.add(spot);
  AV.timer=setTimeout(()=>avMeetTry(spot),!empty?AV_WAIT.full:AV.empties.size>1?AV_WAIT.again:AV_WAIT.empty)}
function avMeetTry(spot){
  AV.spot='';if(avMeetSpot()!==spot||avCovered()||avMeetWhy()!=='show')return;
  if(typeof nbqPromptTake==='function'&&!nbqPromptTake({id:'avail_nudge',level:3}).ok)return;
  const m=avMem();m.meet=avToday();if(!avMemSave(m))return;
  avEv('avail_nudge',{act:'shown'});avMeetOpen()}
function avPaint(){
  if(!avOn())return;
  document.querySelectorAll('.av-host').forEach(e=>e.remove());
  avPaintMe();
  const box=avHomeHost();if(!box||!avReady())return;
  const st=avStatusHTML();
  if(st){const before=avWebShell()?box.querySelector('.ctool'):null,wrap=`<div class="av-host">${st}</div>`;before?before.insertAdjacentHTML('afterend',wrap):box.insertAdjacentHTML('afterbegin',wrap)}
}
// 「我的」里的入口：不是主功能，新版列表（.me2）里排在最后一组（设置）前面；旧版列表沿用 .group
function avPaintMe(){
  const box=avWebShell()?(UI.tab==='me'?$('#colL'):null):$('#meBody');if(!box||!ME||!avReady()||box.querySelector('.av-megroup'))return;
  const list=box.querySelector('.me2'),sub=AV.sel.size?avSummary(' · '):'哪天想打一场？';
  const row=`<div class="me2-g av-host av-megroup"><button type="button" class="me2-row" data-av="edit" data-from="me"><span class="me2-ico">${avIc(AV_ICONS.grid)}</span><span class="me2-v"><b>随缘约球</b><small>${sub}</small></span><svg class="ch"><use href="#i-ch"/></svg></button></div>`;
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
  const who=ME&&g.host_id===ME.id?'你':` ${avName(i.other)} `,near=i.courts&&i.courts.length?`<br>附近球场（仅供参考）：${i.courts.map(esc).join('、')}`:'';
  list.insertAdjacentHTML('afterbegin',`<div class="cx-sys av-courts">场地未定，请商量订场。订好后由${who}在球局中更新球场。${near}</div>`)}
function avOpenGame(gid){if(!GAMES.some(g=>g.id===gid)){toast('球局已结束或未公开');return false}avWebShell()?select(gid):openDetail(gid);return true}
function avOpenChat(gid){if(!avOpenGame(gid))return;const m=avMem();if(!m.done.includes('chat:'+gid)){m.done.push('chat:'+gid);avMemSave(m)}setTimeout(()=>{const b=document.querySelector(`[data-cx="game"][data-g="${gid}"]`);if(b)b.click()},350)}
/* 从通知点进来 */
async function avFromNotif(n){
  AV.pushed=n.id;n.read=true;if(typeof nrBadge==='function')nrBadge();
  if(n.kind==='avail_hit'){if(!avWebShell())closeSheet();avOpenGame(n.game_id);return}
  if(!avWebShell()){closeSheet();if(UI.detail)closeDetail();go('disc')}else{$('#pop')&&$('#pop').classList.remove('show');UI.tab='disc';UI.mode='agenda';render()}
  await avLoad(true);
  if(n.kind==='avail_game'){avOpenChat(n.game_id);return}
  const i=avIntro();if(i&&!i.game_id){avEv('avail_intro',{});avOpenSheet(i.mine?'wait':'intro')}else if(i)avOpenChat(i.game_id)}
const AV_ACT={
  pick:b=>avPick(b.dataset.from||'status',[],b.dataset.pre),
  edit:b=>avPick(b.dataset.from||'status'),
  notify:()=>avNotify(),
  save:()=>avPut(new Set(AV.draft),AV.from),
  clear:()=>avPut(new Set(),AV.from),
  meetGo:()=>{avEv('avail_nudge',{act:'tap'});avOpenSheet('meetPick')},
  meetNo:()=>{avEv('avail_nudge',{act:'dismiss'});avClose()},
  preset:b=>avPut(new Set([...AV.sel,...avPresetKeys(b.dataset.p)]),'meet_'+b.dataset.p),
  own:()=>avPick('meet'),
  same:b=>{avNextWeek().forEach(k=>{const el=document.querySelector(`.av-sheet .av-cell[data-k="${k}"]`);if(el&&!el.classList.contains('on'))avToggle(el,true)});b.remove()},
  close:()=>avClose(),
  view:b=>{avEv('avail_found',{act:'view'});AV.sheet=null;INV_CLOSE();avOpenGame(b.dataset.g)},
  intro:()=>{avEv('avail_intro',{});avOpenSheet('intro')},
  wait:()=>avOpenSheet('wait'),
  card:b=>{AV.sheet=null;openCard(b.dataset.u)},
  yes:()=>avAnswer('yes'),no:()=>avAnswer('no'),withdraw:()=>avAnswer('withdraw'),
  chat:b=>avOpenChat(b.dataset.g),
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
  const picked=id=>{AV.picked=id;avMeetWatch()};after('openDetail',picked);after('select',picked);
  after('cxDraw',avPaintChat);after('cxPatch',t=>avPaintChat(t&&t.id));
  {const _t=ntfText;ntfText=function(n){if(!n||!/^avail_/.test(n.kind))return _t.apply(this,arguments);
    const i=avIntro(),u=U(n.from),who=u&&u.name?u.name:'球友',g=n.game_id&&GAMES.find(x=>x.id===n.game_id),c=g&&V(g),when=c?`${relDay(c.start)} ${hm(c.start)}`:'';
    if(n.kind==='avail_intro'){const same=i&&i.other.id===n.from;return[same?`匹配到一位球友 · ${avWhen(i)}`:'匹配到一位球友',same?`${who}这个时间有空 · ${avLv(i.other)}`:'查看详情']}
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
