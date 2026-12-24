/* ===== 「留个时间」的状态与读写（NBQ_AVAIL_ON，Issue #1676；界面在 0625，规则在 0623）=====
 * 只走 /api/avail*（库函数见迁移 20270202_avail）。没有接口（演示页 / 本地文件）= 整个功能不出现，不造假数据。
 * 正式站默认关、测试环境开；本机 nbq_ff_avail=1|0 强制；后台 off_avail 远程熄灭（库里同时停撮合和推送）。 */
const NBQ_AVAIL_ON=nbqFF('NBQ_AVAIL_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_avail');if(v==='1'||v==='0')return v==='1'}catch(_){}return typeof NBQ_ENV!=='undefined'&&NBQ_ENV==='staging'})());
const AV={net:typeof NBQ_NET!=='undefined'?NBQ_NET:null,key:'',at:0,st:null,peers:new Set(),sel:new Set(),draft:new Set(),sheet:null,seq:0,hl:new Set(),saving:false,fail:false,
  nudgeDay:null,from:'',quickDay:undefined,seen:new Set(),opened:false,asked:false,moment:null,found:null,takeFrom:''};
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
// 本机记忆：提示条静默、事后卡片点过什么。只有一个键
const AV_KEY='nbq_avail';
function avMem(){let m=null;try{m=JSON.parse(localStorage.getItem(AV_KEY)||'null')}catch(_){}
  m=m&&typeof m==='object'?m:{};return{nudge:{...NBQ_AVAIL_MEM,...m.nudge},quiet:{...m.quiet},done:Array.isArray(m.done)?m.done:[]}}
function avMemSave(m){m.done=m.done.slice(-40);try{localStorage.setItem(AV_KEY,JSON.stringify(m));return true}catch(_){return false}}
const avStorage=()=>{try{localStorage.setItem(AV_KEY+'_t','1');localStorage.removeItem(AV_KEY+'_t');return true}catch(_){return false}};
const avUserKey=()=>CITY.key+'|'+(ME?ME.id:'');
function avReset(){AV.st=null;AV.peers=new Set();AV.sel=new Set();AV.nudgeDay=null;AV.moment=null;AV.at=0}
// 读：我的时间、引荐、有人也想打。换了人 / 城市先清空；60 秒内不重读。读失败 = 保持「不知道」，页面安静
async function avLoad(force){
  if(!avOn())return false;const key=avUserKey();
  if(AV.key!==key){AV.key=key;avReset()}
  if(!force&&Date.now()-AV.at<60e3)return false;AV.at=Date.now();const seq=++AV.seq;
  if(!ME){AV.st={off:false,slots:[],last:[],intro:null,gone:null};avPaint();return true}
  const[r,p]=await Promise.all([AV.net.get('/api/avail',{city:CITY.key}),AV.net.post('/api/avail/peers',{city:CITY.key,...avLoc()})]);
  if(AV.key!==key||avUserKey()!==key||seq!==AV.seq)return false;   // 期间换了人、或又发起了更新的读：这次的结果不要
  if(!r.ok){AV.at=0;return false}
  avTake(r.data);AV.peers=p.ok?avKeys(p.data.peers):new Set();
  if((AV.sheet==='intro'||AV.sheet==='wait')&&!avIntro())avClose();   // 打开着的引荐没了：关掉，首页回到匹配中，不另说
  avPaint();return true}
function avTake(d){AV.st=d;AV.sel=avKeys(d.slots);avIntro()}
// 取引荐时顺手把对方资料放回 USERS：整页刷新数据会把 USERS 换成服务器那一批人，还没打过球的引荐对象不在里面
function avIntro(){const i=AV.st&&AV.st.intro||null,o=i&&i.other;
  if(o&&!USERS[o.id]&&typeof nbqFromUser==='function')USERS[o.id]=nbqFromUser(o);return i}
const avSlots=set=>[...set].map(nbqAvailUnkey);
// 保存整组时间。返回 true = 存上了。登录、球友约定、失败保留所选都在这里
async function avPut(set,from){
  if(!ME){openAuth(()=>avPut(set,from),'登录后帮你记下这几个时间');return false}
  return new Promise(done=>{const run=async()=>{
    if(AV.saving)return done(false);AV.saving=true;AV.fail=false;avRedraw();
    const end=typeof nbqPend!=='undefined'?nbqPend.begin('avail',{verb:NBQ_PEND_V.save,done:null}):null;
    const before=new Set(AV.sel),r=await AV.net.put('/api/avail',{city:CITY.key,slots:avSlots(set),...avLoc()});
    AV.saving=false;if(end)end(r.ok);
    if(!r.ok){AV.fail=true;avRedraw();if(AV.sheet!=='pick'&&AV.sheet!=='quick')toast(apiErrText(r.code));return done(false)}
    AV.sel=new Set(set);avEv('avail_save',{n:set.size,matched:r.data.matched?1:0,from:from||''});
    AV.at=0;await avLoad(true);done(true);avSaved(set,!!r.data.matched,before)};
    set.size?pactGate(run):run()})}
// 存完给什么：现成局优先 → 当场配上了直接给引荐 → 其余不弹层，轻提示一句，状态落在首页卡
function avSaved(set,matched,before){
  AV.nudgeDay=null;AV.moment=null;
  if(!set.size){avClose();toast('已停止匹配');avPaint();return}
  const g=nbqAvailFit(GAMES.map(V),new Set([...set].filter(k=>!before.has(k))),ME,+NOW,avIso,avHour);
  const i=matched&&avIntro();
  if(g){AV.found=g.id;avEv('avail_found',{act:'shown'});avOpenSheet('found')}else if(i&&!i.game_id&&!i.mine){avEv('avail_intro',{});avOpenSheet('intro')}
  else{avClose();toast('已保存有空时间');if(typeof pnBar==='function')pnBar('avail')}
  avPaint()}
// 推荐提醒单独开关（关了首页照样看得到，只是不发通知）：先改画面，没存上再改回来
async function avNotify(){if(!ME||!AV.st||AV.st.notify===undefined||AV.noting)return;const on=!AV.st.notify;AV.noting=true;AV.st.notify=on;avRedraw();
  const r=await AV.net.put('/api/avail/notify',{on});AV.noting=false;
  if(!r.ok){if(AV.st)AV.st.notify=!on;avRedraw();toast(apiErrText(r.code));return}
  avEv('avail_notify',{on:on?1:0})}
// 在现有时间上加一个（事后卡片 / 满员局）
const avTakeSlot=(k,from)=>avPut(new Set([...AV.sel,k]),from);
async function avAnswer(a){const i=avIntro();if(!i||AV.saving)return;
  const send=async()=>{if(AV.saving)return;AV.saving=true;const r=await AV.net.post('/api/avail/intros/'+i.id,{answer:a});AV.saving=false;
    if(!r.ok){toast(apiErrText(r.code));return}
    avEv('avail_answer',{a,made:r.data.game_id?1:0});AV.at=0;
    if(r.data.gone){avClose();await avLoad(true);toast('继续随缘匹配中');return}
    avClose();if(r.data.game_id){if(typeof nbqRefresh==='function')await nbqRefresh();await avLoad(true);avOpenChat(r.data.game_id);return}
    await avLoad(true);
    toast(a==='yes'?'已发送：想打':a==='no'?'已略过，对方不会知道':'已撤回回复');
    if(a==='yes'&&typeof pnBar==='function')pnBar('avail')};
  a==='yes'?pactGate(send):send()}
