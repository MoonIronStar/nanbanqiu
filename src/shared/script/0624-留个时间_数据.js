/* ===== 「留个时间」的状态与读写（NBQ_AVAIL_ON，Issue #1676；界面在 0625，规则在 0623）=====
 * 只走 /api/avail*（库函数见迁移 20270202_avail）。没有接口（演示页 / 本地文件）= 整个功能不出现，不造假数据。
 * 默认开（所有者 12-27 决定）；本机 nbq_ff_avail=1|0 强制；后台 off_avail 远程熄灭（库里同时停撮合和推送）。 */
const NBQ_AVAIL_ON=nbqFF('NBQ_AVAIL_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_avail');if(v==='1'||v==='0')return v==='1'}catch(_){}return true})());
// 方向 B「点亮这一天」（01-02 所有者选定，docs/design/方案_留下时间体验_v2.md）：空日卡直接列这天的时段，点亮就存。测试环境开、正式站关；本机 nbq_ff_avday=1|0 强制
const NBQ_AVAIL_DAY_ON=nbqFF('NBQ_AVAIL_DAY_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_avday');if(v==='1'||v==='0')return v==='1'}catch(_){}return NBQ_ENV==='staging'})());
const AV={net:typeof NBQ_NET!=='undefined'?NBQ_NET:null,key:'',at:0,st:null,sel:new Set(),draft:new Set(),sheet:null,seq:0,hl:new Set(),saving:false,fail:false,
  from:'',found:null,picked:null,spot:'',timer:0,empties:new Set()};
const avOn=()=>NBQ_AVAIL_ON&&!!AV.net;
const avP2=n=>String(n).padStart(2,'0');
const avIso=d=>`${cwOf(d).getFullYear()}-${avP2(cwOf(d).getMonth()+1)}-${avP2(cwOf(d).getDate())}`;
const avDay=o=>avIso(dayAt(o));
const avOff=day=>{for(let o=0;o<7;o++)if(avDay(o)===day)return o;return -1};
const avHour=d=>cwOf(d).getHours();
const avDayName=day=>{const o=avOff(day);if(o===0)return'今天';const[y,m,d]=day.split('-').map(Number);const n=WD[new Date(Date.UTC(y,m-1,d)).getUTCDay()];return o>0?n:`${m}月${d}日 ${n}`};
const avSlotName=k=>{const s=nbqAvailUnkey(k);return avDayName(s.day)+NBQ_AVAIL_PARTS[s.part][0]};
const avSlotOpen=(o,part)=>nbqAvailOpenAt(+dayAt(o,avP2(NBQ_AVAIL_PARTS[part][3])+':00'),+NOW);
const avToday=()=>Math.round(cwDayStart(NOW)/864e5);
const avLoc=()=>typeof LOC!=='undefined'&&LOC.source&&LOC.source!=='default'&&LOC.lat!=null?{lat:Math.round(LOC.lat*100)/100,lng:Math.round(LOC.lng*100)/100}:{};
const avKeys=list=>new Set((list||[]).map(s=>nbqAvailKey(s.day,s.part)));
const avEv=(ev,p)=>{if(typeof track==='function')try{track(ev,p)}catch(_){}};
// 本机记忆：进过哪个聊天、偶遇浮层出过没有。只有一个键
const AV_KEY='nbq_avail';
function avMem(){let m=null;try{m=JSON.parse(localStorage.getItem(AV_KEY)||'null')}catch(_){}
  m=m&&typeof m==='object'?m:{};return{...m,done:Array.isArray(m.done)?m.done:[]}}
function avMemSave(m){m.done=m.done.slice(-40);try{localStorage.setItem(AV_KEY,JSON.stringify(m));return true}catch(_){return false}}
const avStorage=()=>{try{localStorage.setItem(AV_KEY+'_t','1');localStorage.removeItem(AV_KEY+'_t');return true}catch(_){return false}};
// 出过一次就不再出；旧提示条手动关过的人也算问过
const avAsked=()=>{const m=avMem();return m.meet!==undefined||!!(m.nudge&&m.nudge.dismissed)};
const avUserKey=()=>CITY.key+'|'+(ME?ME.id:'');
function avReset(){AV.missed=null;AV.st=null;AV.sel=new Set();AV.at=0}
// 读：我的时间、引荐。换了人 / 城市先清空；60 秒内不重读。读失败 = 保持「不知道」，页面安静
async function avLoad(force){
  if(!avOn())return false;const key=avUserKey();
  if(AV.key!==key){AV.key=key;avReset()}
  if(!force&&Date.now()-AV.at<60e3)return false;AV.at=Date.now();const seq=++AV.seq;
  if(!ME){AV.st={off:false,slots:[],last:[],intro:null,gone:null};avPaint();return true}
  const r=await AV.net.get('/api/avail',{city:CITY.key});
  if(AV.key!==key||avUserKey()!==key||seq!==AV.seq)return false;   // 期间换了人、或又发起了更新的读：这次的结果不要
  if(!r.ok){AV.at=0;return false}
  avTake(r.data);
  if(['reveal','intro','wait','done'].includes(AV.sheet)&&!avIntro())avClose();   // 打开着的引荐没了：关掉，不另说
  else if(AV.sheet==='wait'&&avIntro().game_id)avOpenSheet('done');
  avPaint();if(typeof avMeetWatch==='function')avMeetWatch();if(typeof avPeersLoad==='function')avPeersLoad();return true}
function avTake(d){AV.st=d;AV.sel=avKeys(d.slots);if(!AV.daySaving)AV.want=null;avIntro();
  if(ME){const m=avMem();m.slots=[...AV.sel];m.u=AV.key;avMemSave(m)}}   // 记一份在本机：下次打开先画出已留的灯，读到服务器再静默对齐
// 空日卡上哪些格是亮的：正在存的 → 读到的 → 还没读到时用本机记的那份（同一个人、同一城）
const avLitSet=()=>{if(AV.want)return AV.want;if(AV.st)return AV.sel;const m=avMem();return new Set(ME&&m.u===avUserKey()&&Array.isArray(m.slots)?m.slots:[])};
// 取引荐时顺手把对方资料放回 USERS：整页刷新数据会把 USERS 换成服务器那一批人，还没打过球的引荐对象不在里面
function avIntro(){const i=AV.st&&AV.st.intro||null,o=i&&i.other;
  if(o&&!USERS[o.id]&&typeof nbqFromUser==='function')USERS[o.id]=nbqFromUser(o);return i}
const avSlots=set=>[...set].map(nbqAvailUnkey);
// 保存整组时间。返回 true = 存上了。登录、球友约定、失败保留所选都在这里
async function avPut(set,from){
  if(!ME){openAuth(()=>avPutAfterLogin(set,from),'登录后保存这些时间');return false}
  return new Promise(done=>{const run=async()=>{
    if(AV.saving)return done(false);AV.saving=true;AV.fail=false;avRedraw();
    const end=typeof nbqPend!=='undefined'?nbqPend.begin('avail',{verb:NBQ_PEND_V.save,done:null}):null;
    const before=new Set(AV.sel),r=await AV.net.put('/api/avail',{city:CITY.key,slots:avSlots(set),...avLoc()});
    AV.saving=false;if(end)end(r.ok);
    if(!r.ok){AV.fail=true;avRedraw();if(AV.sheet!=='pick')r.code==='network'?toast('刚才没存上',{kind:'err',sub:'选的内容还在，再点一下就好',act:{label:'重试',run:()=>avPut(set,from)}}):toast(apiErrText(r.code));return done(false)}
    AV.sel=new Set(set);avEv('avail_save',{n:set.size,matched:r.data.matched?1:0,from:from||''});
    AV.at=0;await avLoad(true);done(true);avSaved(set,!!r.data.matched,before,from)};
    set.size?pactGate(run):run()})}
// 访客先选了时间再登录：账号里原来留着的不能被这一组整个盖掉（G4）。读不到就不写
async function avPutAfterLogin(set,from){const r=await AV.net.get('/api/avail',{city:CITY.key});
  if(!r.ok){toast('刚才没存上',{kind:'err',sub:'选的内容还在，再点一下就好',act:{label:'重试',run:()=>avPutAfterLogin(set,from)}});return false}
  return avPut(new Set([...avKeys(r.data.slots),...set]),from)}
// 存完给什么：现成局优先 → 当场配上了直接给引荐 → 其余不弹层，轻提示一句，状态落在首页卡
function avSaved(set,matched,before,from){
  if(!set.size){avClose();toast('已停止匹配',{ok:true,sub:'随时可在「我的」里打开'});avPaint();return}
  const g=nbqAvailFit(GAMES.map(V),new Set([...set].filter(k=>!before.has(k))),ME,+NOW,avIso,avHour);
  const i=matched&&avIntro();
  if(g){AV.found=g.id;avEv('avail_found',{act:'shown'});avOpenSheet('found')}else if(i&&!i.game_id&&!i.mine){avOpenIntro()}
  else{avClose();toast('时间记下了',{ok:true,sub:'有合适的球友，马上告诉你',act:{label:'修改',run:()=>avPick('toast')}});if(String(from).startsWith('meet'))avFly();if(typeof pnBar==='function')pnBar('avail')}
  avPaint()}
// 推荐提醒单独开关（关了首页照样看得到，只是不发通知）：先改画面，没存上再改回来
async function avNotify(){if(!ME||!AV.st||AV.st.notify===undefined||AV.noting)return;const on=!AV.st.notify;AV.noting=true;AV.st.notify=on;avRedraw();
  const r=await AV.net.put('/api/avail/notify',{on});AV.noting=false;
  if(!r.ok){if(AV.st)AV.st.notify=!on;avRedraw();toast(apiErrText(r.code));return}
  avEv('avail_notify',{on:on?1:0})}
// 只和女生匹配（默认关，只有已确认的女生看得到）：先改画面，没存上改回来；改完服务器当场重配，重读一次
async function avWomen(){if(!ME||!AV.st||AV.noting)return;const on=!AV.st.women_only;AV.noting=true;AV.st.women_only=on;avRedraw();
  const r=await AV.net.put('/api/avail/women',{on});AV.noting=false;
  if(!r.ok){if(AV.st)AV.st.women_only=!on;avRedraw();toast(apiErrText(r.code));return}
  await avLoad(true);avRedraw()}
async function avAnswer(a){const i=avIntro();if(!i||AV.saving)return;
  const send=async()=>{if(AV.saving)return;AV.saving=true;const r=await AV.net.post('/api/avail/intros/'+i.id,{answer:a});AV.saving=false;
    if(!r.ok){toast(apiErrText(r.code));return}
    avEv('avail_answer',{a,made:r.data.game_id?1:0});AV.at=0;
    if(r.data.gone){avClose();await avLoad(true);toast('继续匹配中');return}
    avClose();if(r.data.game_id){if(typeof nbqRefresh==='function')await nbqRefresh();await avLoad(true);
      const j=avIntro();j&&j.game_id===r.data.game_id?avOpenSheet('done'):avOpenChat(r.data.game_id);return}
    await avLoad(true);
    if(a!=='yes'){a==='no'?toast('这次先跳过',{ok:true,sub:'对方不会知道'}):a==='time'?toast('这一段已熄掉',{ok:true,sub:'对方不会知道'}):a==='nofit'?toast('以后不再为你们配对',{ok:true,sub:'对方不会知道'}):toast('已撤回',{ok:true});return}
    avOpenSheet('wait');toast('已告诉对方',{ok:true,sub:'对方也同意，就约好了'});if(typeof pnBar==='function')pnBar('avail')};
  a==='yes'?pactGate(send):send()}
