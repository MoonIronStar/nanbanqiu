/* ===================== 前台数据层骨架（5g-3 前台接入第 3 轮）=====================
 * 真实模式（正式域名、登录后）下前台从 /api/* 读数据；演示模式（预览站、测试、本地文件）完全不走这里。
 * 本文件只放纯逻辑，不碰页面变量（unit/nbq_net 在空沙盒里载入测试）：
 *   nbqNetMake(io)   接口调用：带登录令牌、统一错误（码 = 后端错误码，另有 network / login_required）
 *   nbqFrom*         后端字段 → 前台内存数据的形状（USERS / GAMES / PARTS / VEN）
 *   nbqLoadAll(net)  登录后一次读入：球场、我的资料、公开球局、我的球局、邀约
 *   nbqIdemMake      重复提交的 Idempotency-Key：断网 / 5xx 后再点沿用同一个 key（#276）
 *   nbqUpdNeeded     新版本提示：本页构建号和 /build.json 的不一样（#63 第 3 件；页面接线里的 nbqUpdCheck / nbqUpdShow 负责取和显示）
 * 页面接线（把结果放进 USERS / GAMES / PARTS / VEN）在 "页面接线" 之后，第 4 轮起逐个操作改成「先调接口再更新缓存」。
 * 球场 id：接口给的是服务器 uuid，演示数据是 v1…；真实模式整个替换 VEN（球场导入正式库后才有数据，见进度记录）。 */
function nbqNetMake(io){
  // io: {fetch, token:()=>Promise<string|null>, base:string, onAuthLost?:()=>void, build?:string, onOutdated?:()=>void}
  //   build：本页构建号，每个请求带 X-NBQ-Build（ADR 0013）；服务端回 426 client_outdated → onOutdated（显示「有新版本」提示）
  const base=String(io.base||'').replace(/\/+$/,'');
  const qs=o=>{const p=Object.keys(o||{}).filter(k=>o[k]!==undefined&&o[k]!==null&&o[k]!=='').map(k=>encodeURIComponent(k)+'='+encodeURIComponent(o[k]));return p.length?'?'+p.join('&'):''};
  async function call(method,path,opt){
    opt=opt||{};const h={Accept:'application/json'};
    const tk=opt.noauth?null:await io.token();
    if(tk)h.Authorization='Bearer '+tk;else if(!opt.anon&&!opt.noauth)return{ok:false,status:401,code:'login_required'};
    if(io.build)h['X-NBQ-Build']=io.build;
    if(opt.idem)h['Idempotency-Key']=opt.idem;   // 重复提交（#276）：只有调用方给了才带
    const init={method,headers:h};
    if(opt.raw!==undefined){h['Content-Type']=opt.ctype||'application/octet-stream';init.body=opt.raw}   // 二进制请求体（场边照片上传 #393 P4）：原样发送，不转 JSON
    else if(opt.body!==undefined){h['Content-Type']='application/json';init.body=JSON.stringify(opt.body)}
    // 超时（11-13）：弱网下请求可能一直挂着，「处理中」的锁就一直不放、按钮点了没反应。io.timeout 毫秒（默认 20 秒）后放弃，和断网一样处理（发局 / 发消息重试带同一个 key，不会重复）
    const tmo=opt.timeout!==undefined?opt.timeout:io.timeout===undefined?20000:io.timeout,tm=io.timer||(typeof setTimeout==='function'?{set:(f,ms)=>setTimeout(f,ms),clear:t=>clearTimeout(t)}:null);
    const ac=(opt.signal||(tmo>0&&tm))&&typeof AbortController==='function'?new AbortController():null;if(ac)init.signal=ac.signal;
    if(ac&&opt.signal){if(opt.signal.aborted)return{ok:false,status:0,code:'network'};opt.signal.addEventListener('abort',()=>{try{ac.abort()}catch(_){}},{once:true})}   // 调用方可中途取消（照片上传：用户移除这张图）
    let r,t=null;try{const f=io.fetch(base+path+qs(opt.query),init);
      r=await(tmo>0&&tm?Promise.race([f,new Promise((_,no)=>{t=tm.set(()=>{if(ac)try{ac.abort()}catch(_){}no(new Error('timeout'))},tmo)})]):f)}
    catch(_){return{ok:false,status:0,code:'network'}}finally{if(t!==null)tm.clear(t)}
    let d=null;try{d=await r.json()}catch(_){}
    if(r.ok)return{ok:true,status:r.status,data:d||{}};
    const code=(d&&typeof d.error==='string'&&d.error)||(r.status===401?'login_required':r.status===429?'rate_limited':r.status>=500?'db_unavailable':'unknown');
    if(r.status===401&&tk&&io.onAuthLost)io.onAuthLost();
    if(r.status===426&&io.onOutdated)io.onOutdated();
    if(r.status===503&&code==='maintenance'&&io.onMaintenance)io.onMaintenance();   // 全站维护页（#49 L8）
    const out={ok:false,status:r.status,code};
    if(d&&d.detail!==undefined)out.detail=d.detail;
    const ra=typeof r.headers?.get==='function'?+r.headers.get('Retry-After'):0;
    if(ra>0)out.retry_after=ra;else if(d&&d.retry_after>0)out.retry_after=d.retry_after;
    return out}
  return{call,get:(p,q,o)=>call('GET',p,{...o,query:q}),post:(p,b,o)=>call('POST',p,{...o,body:b===undefined?{}:b}),
    put:(p,b)=>call('PUT',p,{body:b===undefined?{}:b}),putRaw:(p,blob,o)=>call('PUT',p,{...o,raw:blob,ctype:'image/jpeg'}),patch:(p,b)=>call('PATCH',p,{body:b}),del:(p,b)=>call('DELETE',p,b===undefined?{}:{body:b})}}

// 重复提交（#276）：同一个操作槽（发局 / 某个会话发消息）+ 同样的内容 → 沿用上次的 key，服务器返回第一次的结果，不会建出两局 / 发两条。
//   沿用：上次没有明确结果（断网 status 0、5xx：不知道写没写进去），而且在 10 分钟内；换新 key：成功了、4xx 被明确拒了、内容改了、隔太久（服务端认 24 小时，前台只在短时间内当「重发」，免得过很久再说同一句话被当成旧的）
function nbqIdemMake(rand,now){const M=new Map(),TTL=10*60e3;now=now||(()=>Date.now());
  rand=rand||(()=>typeof crypto!=='undefined'&&crypto.randomUUID?crypto.randomUUID():'k'+Date.now().toString(36)+Math.random().toString(36).slice(2,12)+Math.random().toString(36).slice(2,8));
  return{key(slot,body){const sig=JSON.stringify(body??null),o=M.get(slot),t=now();if(o&&o.sig===sig&&t-o.t<TTL)return o.key;const k=rand();M.set(slot,{sig,key:k,t});return k},
    done(slot,r){if(r&&(r.ok||(r.status>=400&&r.status<500)))M.delete(slot)}}}
// 有没有新版本（#63 第 3 件）：本页构建号和 /build.json 的都有、且不一样。没有构建号（本地 / 测试）= 不提示
const nbqUpdNeeded=(mine,remote)=>!!mine&&typeof remote==='string'&&!!remote&&remote!==mine;
const nbqMs=t=>t==null?null:typeof t==='number'?t:Date.parse(t);
// 枚举字段进前台的统一检查（11-03）：库里的值不在前台认得的名单里 → 用兜底值，同时上报一条「未知枚举值」（进后台报错列表、冒烟测试会变红），不再悄悄当成有效值往下传
const NBQ_ENUM_SEEN=new Set();
function nbqEnum(field,val,allowed,fallback){if(allowed.includes(val))return val;
  if(val!=null&&!NBQ_ENUM_SEEN.has(field+'='+val)){NBQ_ENUM_SEEN.add(field+'='+val);
    try{if(typeof dispatchEvent==='function'&&typeof ErrorEvent==='function')dispatchEvent(new ErrorEvent('error',{message:'未知枚举值 '+field+'='+String(val).slice(0,40)}))}catch(_){}}
  return fallback}
// 印色：库里存色名（paper / red / coral…），前台画印用色值（#F4EFE3…）。两套名单：ZAVC（印色，paper 为默认）+ AVC（字母底色）。认不出一律回到纸白，绝不把色名直接当 CSS 颜色用（会画成黑色，11-03 教训）
function nbqColor(k){if(typeof k==='string'&&/^#[0-9a-f]{3,8}$/i.test(k))return k;
  const z=ZAVC.find(c=>c[0]===k);if(z)return z[1];const a=AVC.find(c=>c[0]===k);if(a)return a[2];return ZAVC[0][1]}
// 球友（me 或球友卡片）→ USERS 条目。姓 = last_initial；ntrp 字段在前台就是 UTR 数值
function nbqFromUser(u){if(!u)return null;
  return{id:u.id,no:u.member_no,name:u.nickname,last:u.last_initial||'',ntrp:u.utr,utr_estimated:!!u.utr_estimated,
    avatar_kind:nbqEnum('avatar_kind',u.avatar_kind||'letter',['letter','animal'],'letter'),animal:u.avatar_animal||'tiger',color:nbqColor(u.avatar_color),card_theme:u.card_theme==null?u.card_theme:nbqEnum('card_theme',u.card_theme,['court','hard','clay','grass','night'],'court'),seal_roll:u.seal_roll,wechat:u.wechat_id||undefined,invite_from:u.invite_from||undefined,email:u.mail_set?NBQ_EMAIL_SET:null,emPrefs:u.mail_prefs||undefined,
    joined_at:u.created_at?nbqMs(u.created_at):null,
    played:u.played,hosted:u.hosted,kudos:u.kudos,level:u.level,stats_at:Number.isFinite(u.played)?Date.now():undefined,   // 服务器算的全部历史；stats_at = 读到的时间
    stats:u.stats&&Number.isFinite(u.stats.played)?u.stats:undefined,   // 只有本人有（游戏化 P0b）
    gone:!!u.gone,installed:u.installed===true,a2hs:u.a2hs&&typeof u.a2hs==='object'?u.a2hs:null,gender:u.gender==null?null:nbqEnum('gender',u.gender,['f','m'],null),pact_at:u.pact_accepted_at?nbqMs(u.pact_accepted_at):null,home_club_ids:Array.isArray(u.club_ids)?u.club_ids:(u.card_venue_id?[u.card_venue_id]:[]),
    rackets:Array.isArray(u.rackets)&&typeof nbqFromRackets==='function'?nbqFromRackets(u.rackets):undefined,   // 球友卡片带的球拍（#60 PR-C）；/api/me 没有这个字段 = undefined
    blocked:new Set(),base:{}}}
// 球场 → VEN 条目（接口的 suburb / surfaces 等原样带上）
function nbqFromVenue(v){const sf=Array.isArray(v.surfaces)&&v.surfaces.length?v.surfaces.map(x=>nbqEnum('surface',x,['hard','clay','synclay','grass','synthetic'],'hard')):['hard'];   // 接口是多选 surfaces；前台显示「红土 / 硬地」用 surfaces，surface 只是第一个（11-03：之前只带了第一个，多场地球场少显示）
  return{id:v.id,name:v.name,short:v.short_name||v.name,suburb:v.suburb,lat:v.lat,lng:v.lng,
  surface:sf[0],surfaces:sf,courts:v.courts,lights:!!v.lights,indoor:!!v.indoor,booking_url:v.booking_url||null,
  aliases:Array.isArray(v.aliases)?v.aliases.filter(a=>a&&typeof a.t==='string'&&a.t).map(a=>({t:a.t,k:['former','alias','zh'].includes(a.k)?a.k:'alias'})):[]}}   // 别名（ADR 0022）：只带 approved 的；旧接口没有这个字段 = 空，前台仍用内置种子别名
// 球局卡片 → GAMES 条目。前台沿用演示数据的形状：开始时间是 ISO 字符串，水平范围叫 ntrp_min / ntrp_max（值就是 UTR）；接口的 utr_min / utr_max 两个名字都留着
const nbqIso=t=>t==null?null:new Date(t).toISOString();
function nbqFromGame(g){return{...g,starts_at:nbqIso(g.starts_at),original_start:nbqIso(g.original_start),postponed_at:nbqIso(g.postponed_at),time_set_at:nbqIso(g.time_set_at),
  ntrp_min:g.utr_min,ntrp_max:g.utr_max,filled:g.filled||0,tags:g.tags||[],postponed:!!g.postponed_at}}
function nbqFromPart(p){return{game_id:p.game_id,user_id:p.user_id,role:p.role,status:p.status,message:p.message||'',
  reason:p.decline_reason||undefined,note:p.decline_note||undefined,change_ack:p.change_ack||undefined,
  eta_min:p.eta_min||0,created_at:nbqMs(p.created_at),approved_at:nbqMs(p.approved_at),left_at:nbqMs(p.left_at)}}
// 邀约（第 6 轮）：接口给具体的开始 / 结束时间，前台用「第几天 + 时:分」（o / t / e）。自填场地（只有 venue_name）用 'n:名字' 当 id
const nbqHM=d=>{const w=cwOf(d);return String(w.getHours()).padStart(2,'0')+':'+String(w.getMinutes()).padStart(2,'0')};
function nbqInvSlot(s,e){const a=new Date(s),b=new Date(e),t0=cwDayStart(typeof T0!=='undefined'?T0:Date.now());   // 和页面的 dayAt 同一个「今天」(T0)
 return{o:Math.round((cwDayStart(a)-t0)/864e5),t:nbqHM(a),e:nbqHM(b)}}
const nbqInvVid=(id,name)=>id||(name?'n:'+name:null);
function nbqFromInvite(i){const v=nbqInvVid(i.venue_id,i.venue_name),c=i.counter_starts_at&&i.counter_ends_at;
  return{id:i.id,from:i.from_user,to:i.to_user,...nbqInvSlot(i.starts_at,i.ends_at),venue_id:v,game_type:nbqEnum('game_type',i.game_type,['singles','rally','doubles'],'singles'),note:i.note||'',
    status:nbqEnum('invite_status',i.status,['pending','counter','accepted','declined','withdrawn','expired'],'expired'),
    counter:c?{...nbqInvSlot(i.counter_starts_at,i.counter_ends_at),venue_id:nbqInvVid(i.counter_venue_id,i.counter_venue_name)||v}:null,countered:!!i.countered_at,
    game_id:i.game_id||null,no:i.decline_reason||null,noNote:i.decline_note||'',
    at:i.expires_at?nbqMs(i.expires_at)-48*36e5:nbqMs(i.created_at),created_at:nbqMs(i.created_at),expires_at:nbqMs(i.expires_at),responded_at:nbqMs(i.responded_at)}}
// 自填场地放进场地表（点开邀约要显示名字），位置借用我的常去球场
function nbqInvVenues(VENS,invs,base){const put=id=>{if(id&&String(id).startsWith('n:')&&!VENS[id]){const b=VENS[base]||Object.values(VENS)[0]||{};VENS[id]={id,name:id.slice(2),short:id.slice(2),suburb:'自填场地',lat:b.lat,lng:b.lng,surface:'hard',surfaces:['hard'],custom:true}}};
  (invs||[]).forEach(i=>{put(i.venue_id);if(i.counter)put(i.counter.venue_id)})}

// 聊天（第 6 轮 6b）：会话列表一行 → 前台会话 + 一条「最后一句」占位消息（ph，点开会话才拉全部）；消息一行 → 前台消息
function nbqFromThread(t,me){return{id:t.id,type:t.kind==='dm'?'dm':'game',game_id:t.game_id||null,...(t.kind==='dm'?{members:[me,t.other_id]}:{}),srv:true}}
function nbqThreadLast(t,me){if(t.last_body==null||!t.last_at)return null;return{tid:t.id,from:t.last_sender||(t.unread?(t.other_id||''):me),text:t.last_body,at:nbqMs(t.last_at),ph:true}}
function nbqFromMsg(m,tid){if(m.sys_kind)return{tid,from:null,sys:m.sys_kind,who:m.sys_user,text:'',at:nbqMs(m.created_at),id:Number(m.id)};return{tid,from:m.sender_id,text:m.body,at:nbqMs(m.created_at),id:Number(m.id)}}   // 系统行（加入 / 退出球局）没有发送人，不当聊天消息

// 补全：别人的球局只有卡片，没有参与记录。给每局补上发起人（资料没有时用卡片上的昵称 / UTR）和发起人的参与行；
// 其余已确认的人只知道人数，算进 filled（前台画成「已有球友」匿名头像），这样余位和接口的 spots_left 一致
function nbqCompose(games,parts,users){
  games.forEach(g=>{
    if(!users[g.host_id])users[g.host_id]=nbqFromUser({id:g.host_id,nickname:g.host_nickname,utr:g.host_utr});
    if(!parts.some(p=>p.game_id===g.id&&p.user_id===g.host_id))parts.push({game_id:g.id,user_id:g.host_id,role:'host',status:'approved',message:'',created_at:0});
    const known=parts.filter(p=>p.game_id===g.id&&p.status==='approved').length,unk=Math.max(0,(g.approved_count||0)-known);
    g.filled=(g.filled||0)+unk;g.unknown_n=unk})}
// 登录后一次读入。返回 {ok:true,registered:false} 表示新号码还没资料；任何一步失败 → {ok:false,code}，不留半份
async function nbqLoadAll(net){
  const readAt=Date.now();   // 这次读取发出的时刻：之后本机才记下的举报，读回的清单里可能还没有
  const [m,vs]=await Promise.all([net.get('/api/me'),net.get('/api/venues',null,{anon:true})]);
  if(!m.ok)return{ok:false,code:m.code};
  if(!m.data.registered)return{ok:true,registered:false,venues:vs.ok?(vs.data.venues||[]).map(nbqFromVenue):[]};
  const [pub,mine,inv,blk,aft,bdg,rpt,rk,bd,gr,mo]=await Promise.all([net.get('/api/games'),net.get('/api/games/mine'),net.get('/api/invites'),net.get('/api/blocks'),net.get('/api/me/after'),net.get('/api/me/badges'),net.get('/api/reports/mine'),net.get('/api/me/rackets'),typeof NBQ_BUDDIES_ON!=='undefined'&&NBQ_BUDDIES_ON?net.get('/api/buddies'):null,typeof NBQ_GROWTH_ON!=='undefined'&&NBQ_GROWTH_ON?net.get('/api/growth'):null,typeof NBQ_MOMENTS_ON!=='undefined'&&NBQ_MOMENTS_ON?net.get('/api/me/moments'):null]);   // 屏蔽名单 / 赛后记录读不到不算失败（按没有处理）
  for(const r of [vs,pub,mine,inv])if(!r.ok)return{ok:false,code:r.code};
  const me=m.data.user,users={},put=u=>{if(u&&u.id)users[u.id]=nbqFromUser(u.id===me.id?{...u,...me}:u)};   // 我自己的名片不许盖掉 /api/me 才有的字段（性别、谁可以约我、微信号、邮件设置）
  put(me);[mine.data.profiles,inv.data.profiles,blk.ok&&blk.data.profiles,bd&&bd.ok&&bd.data.profiles].forEach(o=>Object.values(o||{}).forEach(put));
  const blocked=blk.ok?(blk.data.blocks||[]).map(b=>b.user_id):[];blocked.forEach(id=>{if(!users[id])put({id,nickname:'已屏蔽的球友'})});   // 名片读不到时用占位，名单里不会缺人
  const gm={};[...(pub.data.games||[]),...(mine.data.games||[])].forEach(g=>{gm[g.id]=nbqFromGame(g)});   // 同一局两边都有时以「我的」为准（后写覆盖）
  const games=Object.values(gm),parts=(mine.data.participants||[]).map(nbqFromPart);
  // 公开球局的发起人：取完整球员卡（头像等）；取不到的用卡片上的昵称兜底，不算失败
  const need=[...new Set(games.map(g=>g.host_id))].filter(id=>!users[id]);
  for(let i=0;i<need.length;i+=50){const pr=await net.get('/api/profiles',{ids:need.slice(i,i+50).join(',')});if(pr.ok)Object.values(pr.data.profiles||{}).forEach(put)}
  nbqCompose(games,parts,users);
  if(users[m.data.user.id])delete users[m.data.user.id].rackets;   // 我自己的球拍只认 /api/me/rackets（卡片里带的那份不算，免得冲掉读失败时沿用的旧值）
  return{ok:true,registered:true,moments:mo&&mo.ok&&Array.isArray(mo.data.moments)?mo.data.moments:null,buddies:bd&&bd.ok&&typeof nbqFromBuddies==='function'?nbqFromBuddies(bd.data):null,me:m.data.user.id,users,venues:(vs.data.venues||[]).map(nbqFromVenue),games,parts,blocked,invites:(inv.data.invites||[]).map(nbqFromInvite),after:aft.ok?aft.data:null,reports:rpt.ok&&Array.isArray(rpt.data.reports)?rpt.data.reports:null,badges:bdg.ok&&Array.isArray(bdg.data.badges)?bdg.data.badges:null,rackets:rk&&rk.ok?nbqFromRackets(rk.data.rackets):null,growth:gr&&gr.ok&&typeof nbqFromGrowth==='function'?nbqFromGrowth(gr.data):null,readAt}}   // 球拍读不到（或开关关着）= null，不算失败
// 徽章：服务器上的获得记录 / 已庆祝（以服务器为准；本机刚庆祝过、还没写到服务器的保持已庆祝）
function nbqBadgesIn(rows){if(rows===null){BDG_FAIL=true;try{bdgCheck(true)}catch(_){}return}if(!Array.isArray(rows)||!ME)return;BDG_SRV=true;BDG_FAIL=false;
  const m=BDG[ME.id]=BDG[ME.id]||{};rows.forEach(b=>{const o=m[b.code];m[b.code]={at:Date.parse(b.earned_at)||null,seen:!!b.seen_at||!!(o&&o.seen)}});
  try{bdgCheck(true)}catch(_){}}
async function nbqBadgeClaim(codes){const r=await NBQ_NET.post('/api/me/badges',{codes});if(!r.ok)throw new Error(r.code)}
async function nbqBadgeSeen(code){const r=await NBQ_NET.post('/api/me/badges/seen',{code});if(!r.ok)throw new Error(r.code)}
// 没登录：只读公开球局（不带令牌，服务端只给公开的、非女生局的）
async function nbqLoadPublic(net){
  const r=await net.get('/api/games',null,{noauth:true});if(!r.ok)return{ok:false,code:r.code};
  const games=(r.data.games||[]).map(nbqFromGame),parts=[],users={};nbqCompose(games,parts,users);
  return{ok:true,games,parts,users}}

// 通知（第 5 轮）：后端一行 {id, kind, game_id, actor_id, read_at, created_at} → 前台 NOTIFS 条目。
// 先接「由球局推出文案」的种类；邀约（要 invite_id）、赛后 / 徽章 / 等级 / 没到场（要附加内容）留给第 6 轮，读到也先不显示。
const NBQ_INV_KINDS=new Set(['invite','invite_counter','invite_accepted','invite_declined','invite_expired']);
// 球友（#110）：不带球局；开关开着才收（关着时这两种通知不显示）
const NBQ_BUDDY_KINDS=new Set(['buddy_request','buddy_accepted']);
const NBQ_NTF_KINDS=new Set(['request','approved','rejected','full','player_left','game_cancelled','joined','expired','unfilled','unfilled_end','postponed','changed','soon','reopen','removed','noshow']);
// 场边三种（12-12 起服务器列表也给）：合并在数据库里做好了（人数、最近的人），前台只换成 0090-场边通知 用的字段；
//   an / ac = 触发的人的场边名字和头像色（注销了 / 没给名片 = 一位球友），pb / ph / rb = 发布正文 / 照片数 / 回复正文（看不到的为空），sb_gone = 服务器判的已不在
const NBQ_SB_KINDS=new Set(['sb_ball','sb_reply','sb_reply_to']);
function nbqFromSbNotif(r,prof){const p=prof&&r.actor_id?prof[r.actor_id]:null,ok=p&&!p.gone;
  return{sb_post_id:r.sb_post_id,sb_reply_id:r.sb_reply_id==null?null:Number(r.sb_reply_id),sb_count:Math.max(1,Number(r.sb_count)||1),
    an:ok?(p.nickname||'球友'):'一位球友',ac:ok?nbqColor(p.avatar_color):'#E6E3DC',pb:r.sb_post_body||'',sc:r.sb_scene||null,ph:Number(r.sb_photos)||0,rb:r.sb_reply_body||'',sb_gone:!!r.sb_gone}}
function nbqFromNotif(r,me,prof){const n={id:Number(r.id),user_id:me,kind:r.kind,game_id:r.game_id||null,from:r.actor_id||null,at:nbqMs(r.created_at),invite_id:r.invite_id||null,read:!!r.read_at,srv:true,synced:!!r.read_at};
  if(r.kind==='watch_player')return Object.assign(n,{aop:r.ao_players});   // 看球：关注的球员有比赛（0608 写字、点开去场次页）
  if(r.kind==='map_ok'||r.kind==='map_no')return Object.assign(n,{map_layer:r.map_layer||'wall',map_no:Number(r.map_no)||null});
  if(r.kind==='social_fixed')return Object.assign(n,{social_no:Number(r.social_no)||null});   // 俱乐部活动更正被采纳（0634 点开去那一场）   // 地图审核结果（ADR 0033，0620 点开去那个点）
  return NBQ_SB_KINDS.has(r.kind)||r.kind==='watch_join'?Object.assign(n,nbqFromSbNotif(r,prof)):n}   // watch_join = 看球约看有人加入（0617）
// 过滤 + 转换（球局不在内存里的先不显示：文案要用球局的时间地点）。返回新到的在前，与前台 unshift 的顺序一致
// 邀约类通知要带 invite_id，且邀约已读入内存（invIds）；不传 invIds 就不显示邀约类
const nbqNtfOk=(r,gameIds,invIds)=>r.kind==='watch_player'?!!(typeof NBQ_AO_ON!=='undefined'&&NBQ_AO_ON&&Array.isArray(r.ao_players)&&r.ao_players.length):r.kind==='noshow_result'?!!r.game_id:/^avail_/.test(r.kind||'')?!!(typeof NBQ_AVAIL_ON!=='undefined'&&NBQ_AVAIL_ON&&(r.kind==='avail_intro'?r.actor_id:r.game_id&&gameIds.has(r.game_id))):r.kind==='map_ok'||r.kind==='map_no'?!!(typeof NBQ_MAP_ON!=='undefined'&&NBQ_MAP_ON&&r.map_no):r.kind==='social_fixed'?!!(typeof NBQ_SOCIAL_ON!=='undefined'&&NBQ_SOCIAL_ON&&r.social_no):NBQ_SB_KINDS.has(r.kind)||r.kind==='watch_join'?!!r.sb_post_id:NBQ_BUDDY_KINDS.has(r.kind)?!!(typeof NBQ_BUDDIES_ON!=='undefined'&&NBQ_BUDDIES_ON&&r.actor_id):NBQ_INV_KINDS.has(r.kind)?!!(r.invite_id&&invIds&&invIds.has(r.invite_id)):!!(NBQ_NTF_KINDS.has(r.kind)&&r.game_id&&gameIds.has(r.game_id));
function nbqNtfList(rows,me,gameIds,invIds,prof){return(rows||[]).filter(r=>nbqNtfOk(r,gameIds,invIds)).map(r=>nbqFromNotif(r,me,prof))}
// 需要先补读球局的通知（球局不在内存里）
const nbqNtfNeedGames=(rows,gameIds,invIds)=>(rows||[]).some(r=>/^avail_(hit|game)$/.test(r.kind||'')?!!(r.game_id&&!gameIds.has(r.game_id)):NBQ_INV_KINDS.has(r.kind)?!!(invIds&&r.invite_id&&!invIds.has(r.invite_id)):!!(NBQ_NTF_KINDS.has(r.kind)&&r.game_id&&!gameIds.has(r.game_id)));
// 还没告诉服务器的已读（本地点开 / 全部已读后 read=true，synced 还不是 true）
const nbqUnsyncedReads=list=>(list||[]).filter(n=>n.srv&&n.read&&!n.synced).map(n=>n.id);
// 推送公钥 base64url → Uint8Array（pushManager.subscribe 要这种形式）
function nbqKeyBytes(k){const p='='.repeat((4-String(k).length%4)%4),b=atob((String(k)+p).replace(/-/g,'+').replace(/_/g,'/')),o=new Uint8Array(b.length);for(let i=0;i<b.length;i++)o[i]=b.charCodeAt(i);return o}

/* ---- 页面接线 ---- */
// 真实数据只在正式域名 nanbanqiu.app（含 www）启用，且登录模块已配置；预览站（pages.dev）登录是真的，数据仍是演示（10-30 定）。
// 演示模式 NBQ_NET 为 null，其余代码照旧。
const NBQ_REAL=typeof location!=='undefined'&&(NBQ_ENV==='prod'||NBQ_ENV==='staging')&&typeof SBA!=='undefined'&&SBA.on();   // 测试库（staging）与正式一样走真实数据，只是连的是测试库
// 本页构建号（部署时 tools/site.mjs 写进 <meta name="nbq-build">；本地 / 测试拼的页面没有 = 空，不检查新版本、不带请求头）
const NBQ_BUILD=(()=>{try{const m=document.querySelector('meta[name="nbq-build"]');return m&&m.content||''}catch(_){return''}})();
const nbqBuildHdr=()=>NBQ_BUILD?{'X-NBQ-Build':NBQ_BUILD}:{};
const NBQ_IDEM=nbqIdemMake();   // 重复提交的 key（#276）：发局、发消息用
const NBQ_NET=NBQ_REAL?nbqNetMake({fetch:(u,o)=>fetch(u,o),base:'',build:NBQ_BUILD,onOutdated:()=>nbqUpdShow(),onMaintenance:()=>nbqMaintShow(),
  token:async()=>{const s=await SBA.fresh();if(!s&&!SBA.session())sbaLost();return s?s.access_token:null},   // 登录记录没了（别的标签清掉的）：本页也回到未登录
  onAuthLost:()=>{if(ME)sbaLost();else{sbaLogout();render()}}}):null;
/* 新用户资料页 v3 的开关与三档水平（#778；手机端整页 + 网页端弹窗共用一份，改档位 / 开关只改这里；原在 pwa/0261-NbqFlow.js） */
/* #778 步骤 3：新用户资料页 v3 整页（与登录整页是两个独立开关；2026-11-27 所有者决定正式站默认开；关 = 旧弹层，旧代码保留到观察期结束；本地 / 测试要旧弹层：localStorage nbq_ff_profile=0；开关定义必须单行以分号结尾，release_safety 按行抽取） */
const NBQ_FLOW_PROFILE_ON=nbqFF('NBQ_FLOW_PROFILE_ON',(()=>{try{return localStorage.getItem('nbq_ff_profile')!=='0'}catch(_){return true}})());
const NP_LV=[['刚入门',1.5,'刚开始学，还在练基本功'],['能对拉',3,'能稳定对拉10个回合以上'],['能打比赛',5,'会发球，打过比赛']],   // 第三项 = 选中后显示的白话说明（不写 UTR 数字：两套自评口径没统一，#103）
  npLvHint=v=>{const x=NP_LV.find(a=>a[1]===v);return x?x[2]:''};
// 固定键 maintenance 不在 = 服务器读不到库（回 200 空 switches），当没读到：已记的开放 / 熄灭都不动
const nbqOffPick=(d,p='off')=>d&&d.switches&&typeof d.switches==='object'&&'maintenance' in d.switches?Object.keys(d.switches).filter(k=>/^(off|on)_[a-z0-9_]+$/.test(k)&&k.startsWith(p+'_')&&d.switches[k]===true).sort():null;
async function nbqOffSync(net){try{const r=await net.get('/api/switches',null,{noauth:true});if(!r||!r.ok)return;for(const p of['off','on']){const l=nbqOffPick(r.data,p);if(l)localStorage.setItem('nbq_'+p,JSON.stringify(l))}}catch(_){}}
if(NBQ_NET)nbqOffSync(NBQ_NET);
// 登录保护（#732 2-6）：多标签刷新锁。所有者 2026-11-29 授权默认开（#864）；旧行为可在本机设 localStorage nbq_ff_loginsafe=0。出事远程关 off_loginsafe
const NBQ_LOGINSAFE_ON=nbqFF('NBQ_LOGINSAFE_ON',(()=>{try{return localStorage.getItem('nbq_ff_loginsafe')!=='0'}catch(_){return true}})());
// 「加入微信约球群」入口总开关（11-27 先全关，后续再决定是否打开）：关 = 首页浮钮 / 页脚 / 设置里的「微信约球群」都不显示（样式见 shared/style/0350）；
// 「分享球局」里的微信群选项是转发球局，不受影响。正式站默认关；任何设备可用 localStorage nbq_ff_community=1 单独打开；远程可关 off_community。守卫按行抽取，这一行必须单行、行尾不留注释
const NBQ_COMMUNITY_ON=nbqFF('NBQ_COMMUNITY_ON',(()=>{try{return localStorage.getItem('nbq_ff_community')==='1'}catch(_){return false}})());
try{document.documentElement.classList.toggle('nbq-no-comm',!NBQ_COMMUNITY_ON)}catch(_){}
/* ---- 新版本提示（#63 第 3 件，ADR 0013）----
 * 长时间开着的标签页 / PWA 不会自己换新代码。页面回到前台、且距上次检查 ≥ 10 分钟时取 /build.json 比较；不一样（或接口回 426 client_outdated、
 * 或 Service Worker 发现新版）→ 顶上一条不打断的提示「有新版本 · 点一下刷新」：不弹层、不抢焦点；正在输入时先不出，离开输入框再出。
 * 点一下 = 重新载入；登录靠本机快照 + 刷新令牌保持（与平时刷新一样）。 */
const NBQ_UPD={at:Date.now(),shown:false,pend:false,gap:10*60*1000};
const nbqTyping=()=>{const a=typeof document!=='undefined'&&document.activeElement;return!!a&&(/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)||!!a.isContentEditable)};
function nbqUpdShow(){if(NBQ_UPD.shown||typeof document==='undefined'||!document.body)return;
  if(nbqTyping()){if(!NBQ_UPD.pend){NBQ_UPD.pend=true;document.addEventListener('focusout',function f(){setTimeout(()=>{if(nbqTyping())return;document.removeEventListener('focusout',f);NBQ_UPD.pend=false;nbqUpdShow()},300)})}return}
  NBQ_UPD.shown=true;const b=document.createElement('button');b.type='button';b.id='nbqUpd';b.setAttribute('role','status');b.textContent='有新版本 · 点一下刷新';
  b.style.cssText='position:fixed;left:50%;transform:translateX(-50%);top:calc(env(safe-area-inset-top,0px) + '+(document.getElementById('nbqEnvBar')?26:8)+'px);z-index:2147483001;border:0;border-radius:999px;padding:7px 16px;font:600 13px/18px system-ui,sans-serif;color:#fff;background:#176B4D;box-shadow:0 2px 8px rgba(16,24,40,.22);cursor:pointer;white-space:nowrap';
  b.addEventListener('click',()=>location.reload());
  document.body.appendChild(b)}
/* ---- 全站维护页（#49 L8）：后台开「维护页」后，接口回 503 maintenance → 盖一层全屏提示 + 「重试」（重新载入；关掉开关后恢复）。后台不受影响 ---- */
function nbqMaintShow(){if(typeof document==='undefined'||!document.body||document.getElementById('nbqMaint'))return;
  const d=document.createElement('div');d.id='nbqMaint';d.setAttribute('role','alert');
  d.style.cssText='position:fixed;inset:0;z-index:2147483002;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;text-align:center;background:#F7F5EF;color:#1F2937;font:16px/24px system-ui,sans-serif';
  d.innerHTML='<div style="font-size:44px">🎾</div><div style="font-weight:700;font-size:18px">系统维护中</div><div style="color:#6B7280">系统维护中，请稍后再试</div><button type="button" style="border:0;border-radius:999px;padding:10px 24px;font:600 15px system-ui,sans-serif;color:#fff;background:#176B4D">重试</button>';
  d.querySelector('button').addEventListener('click',()=>location.reload());
  document.body.appendChild(d)}
async function nbqUpdCheck(force){if(!NBQ_BUILD||NBQ_UPD.shown)return;const now=Date.now();if(!force&&now-NBQ_UPD.at<NBQ_UPD.gap)return;NBQ_UPD.at=now;
  try{const r=await fetch('/build.json',{cache:'no-store'});if(!r.ok)return;const j=await r.json();if(nbqUpdNeeded(NBQ_BUILD,j&&j.build))nbqUpdShow()}catch(_){}}
if(typeof document!=='undefined')document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')nbqUpdCheck()});
if(NBQ_BUILD&&typeof navigator!=='undefined'&&'serviceWorker'in navigator)navigator.serviceWorker.getRegistration().then(reg=>{if(reg)reg.addEventListener('updatefound',()=>{const w=reg.installing;if(w)w.addEventListener('statechange',()=>{if(w.state==='installed'&&navigator.serviceWorker.controller)nbqUpdShow()})})}).catch(()=>{});
// 清掉内存里的演示数据（真实模式启动时、退出登录时）。固定球局会在每次 housekeep 里自动补下一场，所以 SERIES 也要清；对话、邀约、点赞同理
// 会话代数（11-09）：每次清空（退出登录 / 换人）加一。异步读取开始时记下，回来时不一样 = 期间退出过 → 丢掉结果，不套用
//   （原来读到一半退出，回来后 nbqApply 又把 ME 设回去，等于自动登录回上一个人；读通知时 ME 已空，ME.id 报错）
let NBQ_EPOCH=0;
function nbqClear(){NBQ_EPOCH++;if(typeof BUDDY!=='undefined')BUDDY={ok:false,list:[],incoming:[],outgoing:[]};   // 球友（#110）：退出 / 换人时清掉上一个人的
  if(typeof momClear==='function')momClear();
  if(typeof nbqGrowthIn==='function')nbqGrowthIn(null,false);   // 手帐（#992）：退出 / 换人时清掉上一个人的
  Object.keys(USERS).forEach(k=>delete USERS[k]);GAMES.length=0;PARTS.length=0;if(Array.isArray(NOTIFS))NOTIFS.length=0;
  SERIES.length=0;INVITES.length=0;THREADS.length=0;MSGS.length=0;LASTREAD={};CXCUR=null;KUDOS.clear();ME=null}
// 把读入的结果换进内存数据（只在真实模式、登录后调用）。整体替换 VEN / USERS / GAMES / PARTS，不与演示数据混用
function nbqApply(r){if(!r||!r.ok||!r.registered)return false;
  const rk0=ME&&ME.id===r.me?ME.rackets:undefined;const gr0=!!(ME&&ME.id===r.me);   // 手帐：同一个人这次没读到就沿用之前的   // 我的球拍：这次没读到就沿用之前的（同一个人），不清空
  const mineVen=Object.values(VEN).filter(v=>v.custom&&v.owner===r.me);   // 我在本机添加、还没收录的球场：重读球场列表时不能丢（丢了，开着的发布表单下一次重画就读到 undefined 报错）
  Object.keys(VEN).forEach(k=>delete VEN[k]);r.venues.forEach(v=>{VEN[v.id]=v});mineVen.forEach(v=>{VEN[v.id]=v});
  Object.keys(USERS).forEach(k=>delete USERS[k]);Object.assign(USERS,r.users);
  nbqLinkHold(r.games);GAMES.length=0;r.games.forEach(g=>GAMES.push(g));PARTS.length=0;r.parts.forEach(p=>PARTS.push(p));
  NBQ_LIST='ok';ME=USERS[r.me];if(ME)ME.blocked=new Set(r.blocked||[]);if(ME&&r.after)nbqApplyAfter(r.after,ME.id);if(ME&&r.reports)nbqApplyReports(r.reports,ME.id,r.readAt);INVITES.length=0;(r.invites||[]).forEach(i=>INVITES.push(i));nbqInvVenues(VEN,INVITES,(ME&&ME.home_club_ids||[])[0]);if(typeof nbqMomentsIn==='function')nbqMomentsIn(r.moments);nbqBadgesIn(r.badges);if(typeof nbqRacketsIn==='function')nbqRacketsIn(ME,r.rackets,rk0);if(typeof nbqBuddiesIn==='function')nbqBuddiesIn(r.buddies);if(typeof nbqGrowthIn==='function')nbqGrowthIn(r.growth,gr0);nbqLinkKeep();nbqRenderSoon();if(!NBQ_STALE){nbqSnapSoon();if(typeof a2pConfirmInApp==='function')a2pConfirmInApp();if(typeof a2pWxBar==='function')a2pWxBar()}return true}

// 我的举报（11-05）：处理中的举报以服务器为准（刷新 / 换设备后还认得出「已举报」）；读不到（null）时保持原样，不清空
// since = 读取发出的时刻：那之后本机才提交成功的（不是上次读来的 srv 记录）、清单里又没有的，留着，别让旧清单盖掉
function nbqApplyReports(list,me,since){
  const late=since?REPORTS.filter(r=>r.reporter_id===me&&!r.id.startsWith('srv')&&r.created_at>=since&&!list.some(x=>x.target_type===r.target_type&&x.target_id===r.target_id)):[];
  REPORTS=REPORTS.filter(r=>r.reporter_id!==me).concat(late);
  list.forEach(x=>{REPORTS.push({id:'srv'+x.target_type+x.target_id,reporter_id:me,target_type:x.target_type,target_id:x.target_id,reason:x.reason,note:null,via:null,ctx:null,source:'in_app',status:'open',created_at:nbqMs(x.created_at)||Date.now()})})}
// 向服务器重读「我的举报」（真实模式）；读到返回 true，读不到返回 false 且不动本机记录
async function nbqReportsPull(){if(!NBQ_NET||!ME)return false;const at=Date.now(),r=await NBQ_NET.get('/api/reports/mine');
  if(!ME||!r.ok||!Array.isArray(r.data.reports))return false;nbqApplyReports(r.data.reports,ME.id,at);return true}
// 赛后记录（第 6 轮 6d）：我的多遇到 / 少遇到 → OPIN；近 7 天的赛后感受 → AFTER（读不到时保持原样，不清空）
function nbqApplyAfter(a,me){
  Object.keys(OPIN).forEach(k=>delete OPIN[k]);Object.keys(LESS_IV).forEach(k=>delete LESS_IV[k]);
  (a.prefs||[]).forEach(x=>{if(x.pref!=='more'&&x.pref!=='less')return;const k=me+'>'+x.target_id,at=nbqMs(x.updated_at)||Date.now();
    OPIN[k]={v:x.pref,at,gid:x.game_id||null,reason:x.reason||null,mute:x.pref==='less'&&x.mute_dm!==false};if(OPIN[k].mute)LESS_IV[k]=[[at,Infinity]]});
  // 我给别人留的印象（守时 / 友善…）：以服务器为准，刷新后还在
  [...KUDOS.keys()].forEach(k=>{if(k.startsWith(me+'|'))KUDOS.delete(k)});
  (a.impressions||[]).forEach(x=>{const ks=(x.kinds||[]).filter(Boolean);if(ks.length)KUDOS.set(me+'|'+x.to_id+'|'+x.game_id,ks)});
  // 我反馈过谁没来 / 我对爽约反馈的申诉：以服务器为准
  Object.keys(NS).forEach(k=>{if(NS[k])NS[k].delete(me)});Object.keys(NS_APPEAL).forEach(k=>{if(k.endsWith('|'+me))delete NS_APPEAL[k]});
  Object.keys(OPTOUT).forEach(k=>{if(k.startsWith(me+'|'))delete OPTOUT[k]});(a.optouts||[]).forEach(x=>{OPTOUT[me+'|'+x.game_id]=x.kind});
  (a.noshows||[]).forEach(x=>{const k=x.game_id+'|'+x.target_id;(NS[k]=NS[k]||new Set()).add(me)});
  (a.appeals||[]).forEach(x=>{NS_APPEAL[x.game_id+'|'+me]={reason:x.reason,at:nbqMs(x.created_at)||0,status:x.status||'pending'}});
  Object.keys(AFTER).forEach(k=>{if(k.endsWith('|'+me))delete AFTER[k]});
  (a.feels||[]).forEach(f=>{AFTER[f.game_id+'|'+me]={feel:f.feel||null,closed:!!f.closed_at,at:nbqMs(f.closed_at)||0,notified:true,seen:true}})}
// 数据读入内存后一定要让页面跟着重画：放在 nbqApply 这一个出口里统一做，不靠每个调用的地方各自记得（11-03：刷新后内存里是登录、页面还画着「登录」按钮，就是某个调用处漏了）。
// 正在输入时不重画（免得打断）；同一时刻多次读入只画一次
let NBQ_RT=0;
function nbqRenderSoon(){if(NBQ_RT)return;NBQ_RT=setTimeout(()=>{NBQ_RT=0;const a=document.activeElement;if(a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))return;try{render()}catch(e){}},0)}
/* ---- 登录快照（先画上次的、后台再更新；Gmail 同款）----
   刷新时本机有登录记录，就用上次读到的数据立刻画成登录状态，同时后台验证令牌、读最新数据，读完静默换上。
   没有快照（第一次、退出后、换了账号）才走「正在恢复登录…」占位。快照只存这台设备、和令牌同处；退出登录 / 令牌失效必清。
   快照里的数据可能是旧的：NBQ_STALE=true 期间写操作不放行（先等最新数据读回来）。 */
const NBQ_SNAP_K='nbq_snap',NBQ_SNAP_V=1,NBQ_SNAP_AGE=7*864e5;
let NBQ_STALE=false,NBQ_SS=0;
const nbqSetJ=(k,v)=>v instanceof Set?{__set:[...v]}:v,nbqSetR=(k,v)=>v&&typeof v==='object'&&Array.isArray(v.__set)?new Set(v.__set):v;
function nbqSnapSave(){try{const s=SBA.on()&&SBA.session();if(!s||!ME||NBQ_STALE)return;
  const r={me:ME.id,users:USERS,venues:Object.values(VEN),games:GAMES,parts:PARTS,buddies:typeof bdSnap==='function'?bdSnap():null};
  const t=JSON.stringify({v:NBQ_SNAP_V,uid:s.uid,at:Date.now(),r,notifs:NOTIFS},nbqSetJ);if(t.length<1.5e6)localStorage.setItem(NBQ_SNAP_K,t)}catch(e){}}
function nbqSnapSoon(){if(NBQ_SS)return;NBQ_SS=setTimeout(()=>{NBQ_SS=0;nbqSnapSave()},800)}
function nbqSnapClear(){try{localStorage.removeItem(NBQ_SNAP_K)}catch(e){}}
// 启动时同步读快照并画上；成功返回 true。快照和当前登录记录不是同一个人 / 太旧 / 版本不对，一律丢掉
function nbqSnapLoad(){try{const s=SBA.on()&&SBA.session();const t=localStorage.getItem(NBQ_SNAP_K);if(!t)return false;
  const o=JSON.parse(t,nbqSetR);if(!s||!o||o.v!==NBQ_SNAP_V||o.uid!==s.uid||Date.now()-o.at>NBQ_SNAP_AGE||!o.r||!o.r.users||!o.r.users[o.r.me]){nbqSnapClear();return false}
  const r=Object.assign({ok:true,registered:true,venues:[],games:[],parts:[]},o.r);r.venues=r.venues.map(v=>v);
  NBQ_STALE=true;   // 先标旧数据：nbqApply 里「读到最新才做」的动作（如 a2hs confirm）靠它判断
  if(!nbqApply(r)){NBQ_STALE=false;nbqSnapClear();return false}
  if(Array.isArray(o.notifs))NOTIFS.splice(0,NOTIFS.length,...o.notifs);NBQ_STALE=true;return true}catch(e){NBQ_STALE=false;nbqSnapClear();nbqClear();return false}}
// 快照画出来之后发现登录其实已失效 / 退出：回到未登录
function nbqSnapDrop(){nbqSnapClear();if(NBQ_STALE){NBQ_STALE=false;nbqClear();if(typeof NBQ_NET!=='undefined'&&NBQ_NET)nbqBoot()}}
// 启动（两端 seed() 之后调用）：真实模式先清掉演示数据；球场和公开球局不用登录，先读进来（新用户选 Home Club 要用球场）
// 公开球局读到没有（G1）：一局都没拿到时，读取中 / 失败不能写成「这天没有球局」。'ok' | 'wait' | 'fail'
let NBQ_LIST='ok';
const nbqListDown=()=>GAMES.length||NBQ_LIST==='ok'?'':NBQ_LIST;
async function nbqBoot(){if(!NBQ_NET)return;nbqLinkWatch();nbqPushWatch();nbqClear();nbqSnapLoad();const ep=NBQ_EPOCH;if(!GAMES.length)NBQ_LIST='wait';
  const [v,pub]=await Promise.all([NBQ_NET.get('/api/venues',null,{anon:true}),nbqLoadPublic(NBQ_NET)]);
  if(ep===NBQ_EPOCH){NBQ_LIST=pub.ok?'ok':'fail';if(ME&&!GAMES.length)render()}
  if(ME||ep!==NBQ_EPOCH)return;   // 读的时候已经登录进来了，以登录后读入的为准；又清空重读过的以后一次为准（否则公开球局读进两份）
  if(v.ok){Object.keys(VEN).forEach(k=>delete VEN[k]);(v.data.venues||[]).forEach(x=>{VEN[x.id]=nbqFromVenue(x)})}
  if(pub.ok){Object.assign(USERS,pub.users);pub.games.forEach(g=>GAMES.push(g));pub.parts.forEach(p=>PARTS.push(p))}
  render();nbqLinkOpen()}
// 分享链接 /g/码（真实模式，11-13）：球局是异步读进来的，启动时按码找不到，所以读完（未登录读公开球局、或登录后读入）再打开这一局。
//   公开列表里没有的（超过 100 场 / 开打超过 30 分钟）按分享码单独取；单独取来的那一局记在 NBQ_LINK.g，之后重读球局（nbqApply 整个替换）时补回去。
//   未登录时取不到（女生局、私人局要登录才看得到）：先不算完，登录读入后再试一次
//   读回来之前用户已经去别处：不盖上去，给可点的入口；看到过又自己关掉的：不再打开（0494，11-29）
const NBQ_LINK={done:false,g:null,asked:false,w:null,old:false,retry:false};
// 按分享码取失败（断网 / 服务器忙）→ 记下，下次重读球局成功后再试（#1067：原来只有整页刷新才会再取）
function nbqLinkRetry(){if(!NBQ_LINK.retry||NBQ_LINK.done)return;NBQ_LINK.retry=false;nbqLinkOpen()}
const nbqLinkCode=()=>{if(typeof location==='undefined')return null;const m=location.hash.match(/#\/g\/(\w+)/)||location.pathname.match(/\/g\/(\w+)/);return m?m[1]:null};
// 启动时就开始盯着用户去了哪；own / showing = 链接里这一局自己的画面
function nbqLinkWatch(){const code=nbqLinkCode();if(!code||NBQ_LINK.w)return;const web=AN_BUILD!=='pwa',id=()=>(GAMES.find(x=>x.share_code===code)||{}).id;
  NBQ_LINK.w=lateWatch({own:v=>v===code||v===id(),showing:()=>{const i=id();return(web&&UI.landing===code)||(!!i&&(UI.detail===i||(web&&UI.sel===i)))}})}
function nbqLinkKeep(){if(typeof bdKeep==='function')bdKeep();const g=NBQ_LINK.g;if(g&&!GAMES.some(x=>x.id===g.id)){const c={...g};GAMES.push(c);nbqCompose([c],PARTS,USERS)}}   // 放副本：nbqCompose 会往 filled 上累加
// 整页刷新后快照画着链接里这一局，最新列表里却没有它（只能按分享码单独取）：先留着旧的画着（不然重画时找不到球局报错），再去取新的（11-29）
function nbqLinkHold(next){if(NBQ_LINK.done||NBQ_LINK.g)return;
  const code=nbqLinkCode(),o=code&&GAMES.find(x=>x.share_code===code);
  if(o&&!next.some(x=>x.id===o.id)){NBQ_LINK.g={...o,filled:(o.filled||0)-(o.unknown_n||0)};NBQ_LINK.old=true}}
async function nbqLinkFresh(){const o=NBQ_LINK.g,ep=NBQ_EPOCH,r=await NBQ_NET.get('/api/game',{code:o.share_code},ME?undefined:{noauth:true});
  if(ep!==NBQ_EPOCH||!NBQ_LINK.old)return;
  if(!r.ok&&r.status!==404){NBQ_LINK.retry=true;return}   // 断网 / 服务器忙：旧的先留着，下次读完再试
  NBQ_LINK.old=false;NBQ_LINK.done=true;NBQ_LINK.g=r.ok&&r.data.game?nbqFromGame(r.data.game):null;
  if(NBQ_LINK.g&&ME&&PARTS.some(p=>p.game_id===o.id&&p.user_id===ME.id)){nbqRenderSoon();return}   // 取回途中我提交了申请：列表里已是服务器的最新一份，别连我的记录一起换掉（#1067）
  [GAMES,PARTS].forEach(l=>{for(let i=l.length;i--;)if((l===GAMES?l[i].id:l[i].game_id)===o.id)l.splice(i,1)});
  if(NBQ_LINK.g){nbqLinkKeep();nbqRenderSoon();return}
  if(document.querySelector(`#sheet.show [data-g="${o.id}"],#mbg.show [data-g="${o.id}"]`))typeof closeSheet==='function'?closeSheet():closeModal();   // 开着的是这一局的弹层（申请加入…）：收掉，不然点提交报错
  if(UI.sel===o.id)UI.sel=null;if(UI.landing===o.share_code)UI.landing=null;if(UI.detail===o.id)closeDetail();else nbqRenderSoon();toast('这场球局已结束或不公开')}
async function nbqLinkOpen(){if(NBQ_NET&&typeof bdBoot==='function')bdBoot();if(!NBQ_NET||NBQ_LINK.done||typeof location==='undefined')return;
  if(NBQ_LINK.old)return nbqLinkFresh();
  const code=nbqLinkCode();if(!code){NBQ_LINK.done=true;return}
  nbqLinkWatch();const w=NBQ_LINK.w,anon=!ME;let g=GAMES.find(x=>x.share_code===code);
  if(!g){const r=await NBQ_NET.get('/api/game',{code},anon?{noauth:true}:undefined);
    if(NBQ_LINK.done)return;if(!r.ok&&r.status!==404){NBQ_LINK.retry=true;return}   // 断网 / 服务器忙：留到下次读完再试
    if(r.ok&&r.data.game){NBQ_LINK.g=nbqFromGame(r.data.game);nbqLinkKeep();g=GAMES.find(x=>x.id===NBQ_LINK.g.id)}}
  if(!g){if(!anon){NBQ_LINK.done=true;toast('这场球局已结束或不公开');return}
    if(!NBQ_LINK.asked&&typeof openAuth==='function'){NBQ_LINK.asked=true;
      const ask=next=>{AN.trig='link';try{openAuth(next,'登录后查看这场球局')}finally{AN.trig=null}lateReset(w)};
      if(lateBusy(w))lateChip('登录后查看这场球局',()=>ask(()=>nbqLinkOpen()));else ask(null)}return}   // 未登录看不到（女生局 / 私人局 / 已结束）：给出路——登录面板；登录读入后 nbqEnter 会再试一次（11-14 所有者评审）
  NBQ_LINK.done=true;
  const open=()=>{const x=GAMES.find(x=>x.share_code===code);if(!x){toast('这场球局已结束或不公开');return}if(AN_BUILD==='pwa')openDetail(x.id,true);else{UI.landing=code;render()}};
  if(w.showing()){if(AN_BUILD!=='pwa')render();return}
  if(w.closed)return;
  if(lateBusy(w))lateChip('链接中的球局',()=>{sbaDropLayers();open()});else open()}   // 点入口时开着的弹层 / 弹窗先全收掉，球局不能画在底下
// 登录后进入：{st:'ok'} 已有资料并读入 · {st:'new'} 新号码还没资料 · {st:'error',code} · {st:'gone'} 读取途中退出了（什么都不做）
async function nbqEnter(){const ep=NBQ_EPOCH,r=await nbqLoadAll(NBQ_NET);
  if(ep!==NBQ_EPOCH)return{st:'gone'};   // 读取途中退出 / 换了人：不再套用（#202）
  if(!r.ok)return{st:'error',code:r.code};
  if(!r.registered)return{st:'new'};
  // hoBack：刷新回来立刻回到原标签页并提示，不等后面的核对请求
  NBQ_STALE=false;nbqApply(r);nbqLinkOpen();if(typeof hoBack==='function')hoBack();if(typeof hoPrep==='function')hoPrep().then(ok=>{if(ok&&typeof hoStaleReload==='function'&&hoStaleReload())return;if(typeof hoResume==='function')hoResume()}).catch(()=>{});nbqNtfStart();nbqPushState();nbqPullNotifs().then(()=>nbqOpenFromPush());nbqPullThreads().then(c=>{if(c)nbqRenderSoon();if(NBQ_PUSH_T&&!NBQ_PUSH_T_DONE)nbqOpenFromPush()});nbqPushSub();return{st:'ok'}}
// 验证码通过之后（sbaOtpDone 调用）
async function nbqAfterLogin(){const e=await nbqEnter();SBA_BUSY=false;
  if(e.st==='gone')return;
  if(e.st==='error'){if($('#otpSt'))sbaOtpState('err',apiErrText(e.code));else toast(apiErrText(e.code));return}
  if(e.st==='new'){openNewProfile();return}
  if(!AUTH.next&&typeof hoLoginReload==='function'&&await hoLoginReload())return;   // 登录完趁这一下刷新一次（#299），刷新后由 hoBack 接着
  toast('欢迎回来');const nx=AUTH.next;AUTH.next=null;typeof closeSheet==='function'?closeSheet():closeModal();render();if(nx)setTimeout(nx,380);else if(typeof pnAfterLogin==='function')setTimeout(pnAfterLogin,600)}
// 「姓」只存英文首字母（服务端只收 [A-Za-z]，#778 问题 A）：输入 Zhang 取 Z；空 / 首字符不是英文字母（如中文）= 当作没填，不拦、不报错（选填项不该挡住注册）
function npLastInitial(raw){const c=String(raw||'').trim().charAt(0);return/[A-Za-z]/.test(c)?c.toUpperCase():''}
// 暂时性失败自动重试一次（间隔 0.8 秒）；bad(结果)=true 才重试。只给幂等调用用
async function nbqRetryOnce(f,bad){let r=await f();if(bad(r)){await new Promise(s=>setTimeout(s,800));r=await f()}return r}
// 新号码填完资料（两端 npDone 调用）：注册 → 常去球场 → 性别 → 读入
async function nbqNpDone(n,o){   // o.pact：整页 v3 小字里给用户看过《球友约定》，点按钮 = 同意，请求里一并带 pact:true（#711）；旧弹层不传 → 请求体和原来一样
  const fl=typeof NbqFlow!=='undefined'&&NbqFlow.isOpen()&&NbqFlow.step()==='profile',   // 整页 v3：处理中 / 错误走 NbqFlow（防连点、页内红字、不清空输入）；旧弹层 / 网页端走原来的按钮与 #npErr
    last=npLastInitial($('#npLast')&&$('#npLast').value),btn=fl?null:document.querySelector('[data-a="npDone"]'),
    err=m=>{if(fl){NbqFlow.busy(false);NbqFlow.err(m,1);return}const e=$('#npErr');if(e)e.textContent=m;if(btn)btn.disabled=false};
  if(fl)NbqFlow.busy(true,'处理中…');else if(btn){if(btn.disabled)return;btn.disabled=true}
  const reg=await nbqRetryOnce(()=>NBQ_NET.post('/api/me/register',Object.assign({nickname:n,last_initial:last||null,utr:NP.ntrp,utr_estimated:true,adult:true},o&&o.pact===true?{pact:true}:{})),r=>!r.ok&&(r.status===0||r.status>=500));   // 注册接口幂等（同号码重复提交 = 返回已有资料）：断网 / 超时 / 5xx 自动重发一次，不让新用户点两下（正式站 11-27 反馈：第一次「出了点问题」，再点就过）
  if(!reg.ok)return err(reg.code==='invalid'?'资料有一项没填对：昵称 1–20 个字，「姓」只填英文字母':apiErrText(reg.code));   // invalid 按字段提示（规格 §1），不进全站 API_ERR
  let warn=false;   // 常去球场 / 性别没存成：提示要让用户看见，刷新会把它吞掉（#304），所以这种情况不刷新
  if(NP.clubs&&NP.clubs.length){const c=await NBQ_NET.put('/api/me/clubs',{venue_ids:[...NP.clubs].filter(id=>!nbqIsCustom(id)).slice(0,3)});if(!c.ok){warn=true;toast(apiErrText(c.code))}}
  if(NP.gender==='f'||NP.gender==='m'){const g=await NBQ_NET.patch('/api/me',{gender:NP.gender});if(!g.ok){warn=true;toast(apiErrText(g.code))}}
  const e=await nbqRetryOnce(nbqEnter,e=>e.st==='new'||(e.st==='error'&&(e.code==='network'||e.code==='db_unavailable')));if(e.st==='gone')return err('');if(e.st!=='ok')return err(apiErrText(e.code||'unknown'));   // 刚注册完读入失败 / 读到「还没资料」（冷启动、副本延迟）：自动再读一次
  if(!warn&&!AUTH.next&&typeof hoLoginReload==='function'&&await hoLoginReload('账号已创建'))return;   // 新号码也一样：填完资料趁这一下刷新一次（#299）
  toast('账号已创建');const nx=AUTH.next;AUTH.next=null;NP={ntrp:3.0,clubs:[]};typeof closeSheet==='function'?closeSheet():closeModal();render();if(nx)setTimeout(nx,380);else if(typeof pnAfterLogin==='function')setTimeout(pnAfterLogin,600)}

/* ---- 球局写操作（4b）：先调接口，成功后重新读入「我的球局 + 公开球局」，以服务器为准；失败提示错误码并同步一次 ---- */
// 重新读入（保持登录；读不到就保留现有数据）
async function nbqRefresh(){const ep=NBQ_EPOCH,r=await nbqLoadAll(NBQ_NET);if(ep!==NBQ_EPOCH)return false;if(r.ok&&r.registered){NBQ_STALE=false;NBQ_FRESH_AT=Date.now();nbqApply(r);nbqLinkRetry();return true}return false}
// 球局列表保持新鲜（11-14 真机反馈）：放到主屏幕的 App 从后台回来不会重新载入页面，以前只在「有新通知」时才重读球局，
//   别人新发布的球局要手动刷新才看得到。现在回到前台 / 网络恢复 / 每 2 分钟重读一次（距上次不到 1 分钟就不读）；未登录读公开球局。正在输入时不重画
let NBQ_FRESH_AT=Date.now();
async function nbqFresh(force){if(!NBQ_NET||typeof document==='undefined'||document.visibilityState!=='visible')return false;
  if(!force&&Date.now()-NBQ_FRESH_AT<60000)return false;NBQ_FRESH_AT=Date.now();
  if(ME)return nbqRefresh();
  const ep=NBQ_EPOCH,pub=await nbqLoadPublic(NBQ_NET);if(ep!==NBQ_EPOCH||ME||!pub.ok)return false;NBQ_LIST='ok';
  GAMES.length=0;PARTS.length=0;Object.assign(USERS,pub.users);pub.games.forEach(g=>GAMES.push(g));pub.parts.forEach(p=>PARTS.push(p));nbqLinkKeep();nbqRenderSoon();nbqLinkRetry();return true}
if(typeof document!=='undefined'&&NBQ_NET){document.addEventListener('visibilitychange',()=>{nbqFresh()});addEventListener('pageshow',()=>{nbqFresh()});addEventListener('online',()=>{nbqFresh()});setInterval(()=>{nbqFresh()},120000)}
/* 跨天刷新（#997）：主屏 App 从后台回来不会重新载入，NOW / T0 要跟着走。界面里存的「距今天几天」（日期条、发局 / 邀约表单、邀约）一起挪，指向的日期不变；
   挪成负数 = 已过期，提交时照常提示「这个时间已经过了」。正在输入时只更新 NOW，T0、偏移和画面整体推迟到下一次检查（只挪数不重画，点日期按钮会差一天） */
function nbqDayRoll(){if(typeof T0==='undefined'||document.visibilityState==='hidden')return;
  NOW=new Date();const t=cwDayStart(NOW),d=Math.round((t-T0)/864e5),el=document.activeElement;
  if(!d||el&&/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))return;
  T0=t;const move=x=>{if(x&&typeof x.o==='number')x.o-=d};INVITES.forEach(i=>{move(i);move(i.counter)});move(NG);move(IVF);
  if(UI.day!=null)UI.day=Math.max(0,UI.day-d);
  if(UI.mapDay!=null){const a=Math.max(0,UI.page+UI.mapDay-d);if(a<UI.page)UI.page=0;UI.mapDay=Math.min(4,a-UI.page)}   // 网页端选中的日子 = page + mapDay
  UI.exp=new Set();
  const open=c=>document.querySelector('#sheet.show '+c+',#mbg.show '+c);
  if(open('.ngf')){ngKeep();drawCreate()}else if(IVF&&open('.iv-days')){keepForm();drawInviteForm()}
  render()}
if(typeof document!=='undefined'&&typeof T0!=='undefined'){document.addEventListener('visibilitychange',nbqDayRoll);addEventListener('pageshow',nbqDayRoll);addEventListener('focus',nbqDayRoll);setInterval(nbqDayRoll,30000)}
// 保存反馈胶囊（0493，ADR 0024）开关；可远程熄灭 off_pend
const NBQ_PEND_ON=nbqFF('NBQ_PEND_ON',(()=>{try{return localStorage.getItem('nbq_ff_pend')!=='0'}catch(_){return true}})());
const NBQ_BUSY=new Set();   // 同一个操作进行中不重复提交（连点）
// 要显示胶囊的写入先收键盘：键盘开着时，页面底部的胶囊会被盖住（#951 D9）
function nbqKbAway(){const a=typeof document!=='undefined'&&document.activeElement;if(a&&(/^(INPUT|TEXTAREA)$/.test(a.tagName)||a.isContentEditable))a.blur()}
// 不用胶囊上打勾（done:null）：这些操作做完另有提示条或结果页
const nbqSay=k=>({verb:NBQ_PEND_V[k],done:null,now:true});
// call: net => Promise<{ok,data,code,...}>；返回成功时的 data，失败返回 null（已提示）
// opt（可选，ADR 0024）：{verb:'添加中…',done:null|'已…',host:弹层元素,silent}——要等服务器时浮一个小状态胶囊（nbqPend，0493）；不传 = 和以前完全一样
async function nbqWrite(key,call,opt){
  if(NBQ_STALE){toast('正在更新数据，请稍等一下再试');if(typeof sbaRestore==='function')sbaRestore();return null}   // 画的是上次的快照，不拿旧数据去写
  if(NBQ_BUSY.has(key))return null;NBQ_BUSY.add(key);const ep=NBQ_EPOCH;let good=false;const endPend=opt&&typeof nbqPend!=='undefined'?nbqPend.begin(key,opt):null;
  if(endPend&&!opt.silent&&NBQ_PEND_ON)nbqKbAway();
  try{const r=await call(NBQ_NET);
    if(!r.ok){if(r.code!=='login_required')toast(apiErrText(r.code));if(r.status>0&&r.code!=='login_required')await nbqRefresh();render();return null}
    await nbqRefresh();good=ep===NBQ_EPOCH;return good?r.data||{}:null}   // 期间退出过 / 登录失效：按没做成返回，调用处不再往下读 ME
  finally{NBQ_BUSY.delete(key);if(endPend)endPend(good)}}
// 我的 Club：接口一次最多 3 个（PUT /api/me/clubs）；改完走 nbqWrite 重读，页面上的「我的 Club」以服务器为准（11-03：之前只改内存，刷新就丢，真实模式下也不会显示）
// 资料类修改（11-03）：前台先改内存（立刻看到），再写到服务器；之前只改内存，刷新就回到旧值（印章颜色 / 动物 / 卡面主题 / 微信号 / 邀约限制 / 性别 / 邮箱）
const NBQ_EMAIL_SET='（已保存）';   // 接口出于隐私不返回邮箱本身，只告诉前台「设置过」
const nbqOn=()=>typeof NBQ_NET!=='undefined'&&!!NBQ_NET;
const nbqColorName=h=>{const z=ZAVC.find(c=>c[1].toLowerCase()===String(h).toLowerCase());return z?z[0]:'paper'};
const nbqPatchMe=(key,body)=>nbqWrite('me'+key,n=>n.patch('/api/me',body));
// 返回 true = 现在不能改（正在用旧快照）；调用处直接 return
const nbqCardBlocked=()=>{if(nbqOn()&&NBQ_STALE){toast('正在更新数据，请稍等一下再试');return true}return false};
let NBQ_CARD_T=0;
// 球员卡 / 头像：连点换色时合并成一次保存（取点击当时的值，中途重读也不会丢）
function nbqSaveCard(){if(!nbqOn()||!ME)return;
  const body={avatar_kind:ME.avatar_kind||'letter',avatar_animal:ME.animal||null,avatar_color:nbqColorName(ME.color),seal_roll:ME.seal_roll||0,card_theme:ME.card_theme||'court'};
  clearTimeout(NBQ_CARD_T);NBQ_CARD_T=setTimeout(async()=>{const r=await NBQ_NET.patch('/api/me',body);if(!r.ok){if(r.code!=='login_required')toast('没保存上：'+apiErrText(r.code));await nbqRefresh();render()}},500)}
const CLUB_MAX=3;
const nbqSetClubs=async ids=>nbqNoCustom(ids)?null:nbqWrite('clubs',n=>n.put('/api/me/clubs',{venue_ids:[...new Set(ids)].slice(0,CLUB_MAX)}));
const nbqApplyReq=(id,msg,eta)=>nbqWrite('apply'+id,n=>n.post('/api/games/'+id+'/requests',{message:msg||'',...(eta?{eta}:{})}),nbqSay('apply'));
const nbqJoin=id=>nbqWrite('join'+id,n=>{const b=typeof nbqBoardOf==='function'?nbqBoardOf(id):null;return b?n.post('/api/board/'+b+'/join',{game_id:id}):n.post('/api/games/'+id+'/join')},nbqSay('join'));
// 一个「加入」（0653）：direct = 发起人开了「不用我确认」且水平合适，走 /join；别的都发申请等确认。刚好被关掉 / 改了水平 / 「少遇到」时服务器不让直接进，改发申请
const nbqEnterGame=(id,direct,eta)=>nbqWrite('join'+id,async n=>{const u='/api/games/'+id;
  if(direct){const r=await n.post(u+'/join');if(r.ok||!['join_not_allowed','level_mismatch'].includes(r.code))return r}
  return n.post(u+'/requests',{message:'',...(eta?{eta}:{})})},nbqSay('apply'));
const nbqLeave=id=>nbqWrite('leave'+id,n=>n.del('/api/games/'+id+'/requests/me'),nbqSay('leave'));
const nbqRemove=(id,uid)=>nbqWrite('rm'+id+uid,n=>n.post('/api/games/'+id+'/players/'+uid+'/remove'),nbqSay('apply'));
const nbqCancel=id=>nbqWrite('cancel'+id,n=>n.post('/api/games/'+id+'/cancel'),nbqSay('cancel'));
const nbqApprove=(id,uid)=>nbqWrite('dec'+id+uid,n=>n.post('/api/games/'+id+'/requests/'+uid+'/approve'));
// 婉拒原因：前台的 full / friends → known，level → level，next / 其他 → pass（后端只有 known | level | pass）
const nbqReason=r=>({full:'known',friends:'known',known:'known',level:'level'})[r]||'pass';
// 12-24：要等服务器回话加整页重读，浮「发送中…」胶囊（婉拒弹层 0330 成功才关；用户真机：原来约 1 秒没反应）
const nbqDecline=(id,uid,reason,note)=>nbqWrite('dec'+id+uid,n=>n.post('/api/games/'+id+'/requests/'+uid+'/decline',{reason:nbqReason(reason),note:(note||'').slice(0,30)}),nbqSay('apply'));
// 发局：前台表单 → 接口参数。每周重复（rep）和「约满后不再公开」（hide）后端还没有，真实模式先不带
function nbqCreateBody(f){return{venue_id:f.venue_id,starts_at:dayAt(f.o,f.t).toISOString(),duration_min:f.dur,game_type:f.type,utr_min:f.mn,utr_max:f.mx,
  note:(f.note||'').trim().slice(0,60),tags:[...f.tags],join_mode:ugMode(f),filled:f.type==='doubles'?3-f.miss:0}}
// 改局：只带接口认的字段（时间 / 时长 / 场地 / 水平 / 备注 / 标签 / 加入方式 / 双打缺几人）；玩法和「约满后不再公开」接口还没有，geSave 先挡住
function nbqEditBody(f,ns,apCount){const b={starts_at:ns.toISOString(),duration_min:f.dur,venue_id:f.venue_id,utr_min:f.mn,utr_max:f.mx,
  note:(f.note||'').trim().slice(0,60),tags:[...f.tags],join_mode:ugMode(f)};
  if(f.type==='doubles')b.filled=Math.max(0,CAP.doubles-apCount-f.miss);return b}
const nbqEdit=async(id,body)=>nbqNoCustom([body&&body.venue_id])?null:nbqWrite('edit'+id,n=>n.patch('/api/games/'+id,body));
const nbqPostpone=id=>nbqWrite('postpone'+id,n=>n.post('/api/games/'+id+'/postpone'));
const nbqAck=(id,choice)=>nbqWrite('ack'+id,n=>n.post('/api/games/'+id+'/change-ack',{choice}));
// 自填球场（「添加球场」建的 c<N>）只在本机：服务器没有「用户提交球场」的接口，发布 / 编辑球局、保存我的 Club 都要求服务器球场 id，发出去必被拒。
//   所以这三处写入统一在这里拦住并说清楚；约 TA 走 nbqInvVen（只传名字），不受影响。方案 2026-11-30 P1。
const nbqIsCustom=id=>{const v=VEN[id];return !!(v&&v.custom)};
function nbqNoCustom(ids){if(!(ids||[]).some(nbqIsCustom))return false;toast('这个球场还没收录，暂时只能用来约 TA');return true}
async function nbqCreate(f){if(nbqNoCustom([f.venue_id]))return null;const b=nbqCreateBody(f);   // 断网后再点「发布」沿用同一个 key：不会建出两局（#276）；key 在 nbqWrite 放行后才取，被「发送中」拦下的点击不动槽位
  const d=await nbqWrite('create',async n=>{const k=NBQ_IDEM.key('create',b),r=await n.post('/api/games',b,{idem:k});NBQ_IDEM.done('create',r);return r},nbqSay('publish'));return d&&d.id||null}

// 本周球局单（#2125 ③）：多选日期整批发，服务器一场不合格整批回滚（detail = n<第几场>）
async function nbqCreateBatch(f,days){if(nbqNoCustom([f.venue_id]))return null;const body={games:days.map(o=>nbqCreateBody({...f,o}))};let fail=null;
  const d=await nbqWrite('create',async n=>{const k=NBQ_IDEM.key('create',body),r=await n.post('/api/games/batch',body,{idem:k});NBQ_IDEM.done('create',r);if(!r.ok)fail=r;return r},nbqSay('publish'));
  const m=fail&&/^n(\d)$/.exec(fail.detail||'');if(fail)toast(`${m?ngMD(days[+m[1]])+' 那场发不了：':''}${apiErrText(fail.code)}。这次一场都没发`);
  return d}
/* ---- 邀约写操作（第 6 轮）：先调接口，成功后重读（以服务器为准）；失败提示错误码，邀约卡 / 表单留在原处 ---- */
const nbqInvVen=id=>{const v=VEN[id];return v&&v.custom?{venue_name:v.name}:{venue_id:id}};   // 自填场地只传名字
const nbqInvTimes=p=>({starts_at:dayAt(p.o,p.t).toISOString(),ends_at:dayAt(p.o,p.e).toISOString()});
const nbqInvBack=()=>{if(IVP&&invOf(IVP.id))drawInvite();else INV_CLOSE()};
async function nbqInviteSend(f,doneHTML){
  const d=await nbqWrite('invsend'+f.to,n=>n.post('/api/invites',{to_user:f.to,...nbqInvTimes(f),...nbqInvVen(f.venue_id),game_type:f.game_type,note:(f.note||'').trim().slice(0,30)}));
  if(!d)return;track('invite_send',{invite_id:d.id,target_uid:f.to,played_together:playedTogether(ME.id,f.to)});IVF=null;INV_OPEN(doneHTML);INV_RENDER()}
async function nbqInviteAccept(i){
  const d=await nbqWrite('invacc'+i.id,n=>n.post('/api/invites/'+i.id+'/accept'));if(!d)return nbqInvBack();
  track('invite_accept',{invite_id:i.id});INV_CLOSE();toast('已生成私人球局 🎾');INV_RENDER();if(d.game_id)setTimeout(()=>INV_GAME(d.game_id),300)}
async function nbqInviteCounter(i,f){
  const d=await nbqWrite('invctr'+i.id,n=>n.post('/api/invites/'+i.id+'/counter',{...nbqInvTimes(f),...nbqInvVen(f.venue_id)}));if(!d)return;
  track('invite_counter_send',{invite_id:i.id});IVF=null;INV_CLOSE();toast('已发回给对方确认');INV_RENDER()}
async function nbqInviteDecline(i,why,note){
  const d=await nbqWrite('invno'+i.id,n=>n.post('/api/invites/'+i.id+'/decline',{reason:['week','rest','pass'].includes(why)?why:'pass',note:note||''}));if(!d)return nbqInvBack();
  track('invite_decline',{invite_id:i.id,reason:why||'pass',has_note:!!note});INV_CLOSE();toast('已婉拒');INV_RENDER()}
async function nbqInviteWithdraw(i){
  const was=i.status==='counter'&&i.to===ME.id?'counter':'invite',d=await nbqWrite('invwd'+i.id,n=>n.post('/api/invites/'+i.id+'/withdraw'));if(!d)return nbqInvBack();
  track('invite_withdraw',{invite_id:i.id,what:was});INV_RENDER();if(was==='counter'){toast('已撤回新时间');drawInvite()}else{toast('已撤回');INV_CLOSE()}}


/* ---- 赛后（第 6 轮 6d）：感受 / 多遇到·随缘·少遇到 / 好了 都先调接口，成功后重读（以服务器为准）。对方不会收到任何通知 ---- */
const nbqRecap=(gid,body,key)=>nbqWrite('rc'+(key||gid),n=>n.put('/api/games/'+gid+'/recap',body));
async function nbqRecapPref(gid,uid,v){const d=await nbqRecap(gid,{prefs:{[uid]:v}},gid+uid);return !!d}
async function nbqRecapFeel(gid,v){const d=await nbqRecap(gid,{feel:v},gid+'feel');return !!d}
// 给球友留印象：整组替换（空数组 = 撤回），成功后重读；都点个赞：对同局每位还没点过的人各记一次「友善」
async function nbqRecapImp(gid,uid,kinds){const d=await nbqRecap(gid,{impressions:{[uid]:kinds}},gid+uid+'imp');return !!d}
async function nbqKudosAll(gid,uids){if(NBQ_STALE){toast('正在更新数据，请稍等一下再试');return false}const k='kall'+gid;if(NBQ_BUSY.has(k))return false;NBQ_BUSY.add(k);
  try{for(const u of uids){const r=await NBQ_NET.post('/api/players/'+u+'/kudos',{game_id:gid});if(!r.ok&&r.code!=='login_required'){toast(apiErrText(r.code));break}}await nbqRefresh();return true}finally{NBQ_BUSY.delete(k)}}
// 反馈「TA 没来」（可撤回）/ 被反馈后申诉：先调接口，成功后重读；对方是否收到通知由服务器按规则决定，前台不再本地造通知
async function nbqNoshow(gid,uid,on){const d=await nbqWrite('ns'+gid+uid,n=>on?n.post('/api/games/'+gid+'/noshow',{target_id:uid}):n.del('/api/games/'+gid+'/noshow',{target_id:uid}));
  if(d)track(on?'noshow_report':'noshow_undo',{game_id:gid,target_uid:uid});return d}
async function nbqNoshowAppeal(gid,reason,note){const d=await nbqWrite('nsa'+gid,n=>n.post('/api/games/'+gid+'/appeal',{reason,note}));if(d)track('noshow_appeal',{game_id:gid,reason});return !!d}
async function nbqRecapDone(gid){return !!(await nbqRecap(gid,{done:true},gid+'done'))}
async function nbqPrefSet(uid,v,opt){const d=await nbqWrite('pref'+uid,n=>n.put('/api/players/'+uid+'/pref',{pref:v,...opt}));return !!d}


/* ---- 屏蔽 / 举报（第 6 轮 6c）：先调接口，成功才改页面；屏蔽名单登录时读入，刷新不丢 ---- */
async function nbqBlock(uid,on){const d=await nbqWrite('blk'+uid,n=>on?n.post('/api/blocks',{user_id:uid}):n.del('/api/blocks/'+uid));
  if(!d)return false;track(on?'user_block':'user_unblock',{target_uid:uid});return true}
async function nbqReportSend(c,reason,note){const k='rep'+c.type+c.id;if(NBQ_BUSY.has(k))return false;NBQ_BUSY.add(k);
  try{const r=await NBQ_NET.post('/api/reports',{target_type:c.type,target_id:c.id,reason,note:note||'',via:c.via,...(c.ctx?{context_ref:String(c.ctx)}:{})});
    if(!r.ok){
      if(r.code==='report_duplicate'){   // 服务器上已有这条处理中的举报（多半是别的设备举报的）：读回让本机认得出，关掉面板
        await nbqReportsPull();if(!ME)return false;if(!repOpenOf(c.type,c.id))REPORTS.unshift({id:'dup'+c.type+c.id,reporter_id:ME.id,target_type:c.type,target_id:c.id,reason:reason,note:null,via:c.via,ctx:c.ctx,source:'in_app',status:'open',created_at:Date.now()});
        REPCUR=null;UF_CLOSE();toast(apiErrText(r.code));return false}
      if(r.code!=='login_required')toast(apiErrText(r.code));return false}return true}
  finally{NBQ_BUSY.delete(k)}}

/* ---- 聊天（第 6 轮 6b）：会话列表 / 消息读自服务器；发消息先调接口，成功才显示；每 45 秒（和通知一起）读会话列表，开着会话时每 8 秒读新消息 ---- */
async function nbqMissingUsers(ids){const ep=NBQ_EPOCH,miss=[...new Set(ids.filter(id=>id&&!USERS[id]))];
  for(let i=0;i<miss.length;i+=50){const pr=await NBQ_NET.get('/api/profiles',{ids:miss.slice(i,i+50).join(',')});if(ep!==NBQ_EPOCH)return;if(pr.ok)Object.values(pr.data.profiles||{}).forEach(u=>{if(u&&u.id)USERS[u.id]=nbqFromUser(u)})}}
// 读会话列表。返回有没有变化（最后一句 / 未读 / 会话数）
async function nbqPullThreads(){if(!NBQ_NET||!ME)return false;const ep=NBQ_EPOCH;
  const r=await NBQ_NET.get('/api/threads');if(ep!==NBQ_EPOCH||!ME||!r.ok)return false;const rows=r.data.threads||[],me=ME.id;
  await nbqMissingUsers(rows.flatMap(t=>[t.other_id,t.last_sender]));if(ep!==NBQ_EPOCH||!ME)return false;
  const sig=()=>THREADS.filter(t=>t.srv).map(t=>{const m=lastMsg(t);return t.id+'|'+(m?m.at+m.text:'')+'|'+cxUnread(t)}).join(',');
  const before=sig();
  THREADS.splice(0,THREADS.length,...rows.map(t=>nbqFromThread(t,me)),...THREADS.filter(t=>t.tmp));
  rows.forEach(t=>{const ph=nbqThreadLast(t,me);
    for(let i=MSGS.length-1;i>=0;i--)if(MSGS[i].tid===t.id&&MSGS[i].ph)MSGS.splice(i,1);
    if(ph&&!MSGS.some(m=>m.tid===t.id&&!m.ph&&m.at>=ph.at)){MSGS.push(ph);if(CXCUR!==t.id)LASTREAD[me+'|'+t.id]=t.unread?ph.at-1:ph.at}});
  return before!==sig()}
// 读一个会话的消息（最近 50 条），换掉占位；返回有没有新消息
async function nbqLoadMsgs(t){const ep=NBQ_EPOCH,old=new Set(MSGS.filter(m=>m.tid===t.id).map(m=>m.id)),r=await NBQ_NET.get('/api/threads/'+t.id+'/messages?sys=1');if(ep!==NBQ_EPOCH||!r.ok)return false;
  const list=r.data.messages||[];await nbqMissingUsers(list.flatMap(m=>[m.sender_id,m.sys_user]).filter(Boolean));if(ep!==NBQ_EPOCH)return false;
  const had=MSGS.filter(m=>m.tid===t.id&&!m.ph).length;
  const sent=MSGS.filter(m=>m.tid===t.id&&m.id&&!old.has(m.id)&&!list.some(x=>x.id===m.id));   // 读的途中刚发出去的，这份返回里还没有
  for(let i=MSGS.length-1;i>=0;i--)if(MSGS[i].tid===t.id)MSGS.splice(i,1);
  list.forEach(m=>MSGS.push(nbqFromMsg(m,t.id)));MSGS.push(...sent);return list.length!==had}
const nbqReadDraw=id=>{NBQ_NET.post('/api/threads/'+id+'/read');cxDraw(id)};
// 先画后取（#1630 第 2 项）：用内存里的消息先开弹层，读回来原地补。读完前就离开的：仍算未读、不弹回
async function nbqDrawThenLoad(t){const k=ME.id+'|'+t.id,prev=LASTREAD[k];cxDraw(t.id);await nbqLoadMsgs(t);if(!ME)return;
  if(!cxOn(t.id)){LASTREAD[k]=prev;cxSync();return}
  nbqReadDraw(t.id)}
// 点开会话：服务器上已有的先画后取；本地临时会话先在服务器建好（私信 / 球局群聊），再读消息、标已读、画出来
let NBQ_CX_N=0,NBQ_CX_W=null;   // 最后一次点开的是第几次；监视器只留一个（旧的那次本来就作废）
async function nbqThreadOpen(tid){let t=THREADS.find(x=>x.id===tid);if(!t)return;
  if(!t.tmp){++NBQ_CX_N;return nbqDrawThenLoad(t)}   // 同时作废还在建临时会话的那次
  // 等返回期间用户点了别的会话 / 关了弹层 / 换了页：不再画出来、不标已读（#1021）
  const n=++NBQ_CX_N,from=CXCUR,up=()=>!!document.querySelector('#sbg.show,#mbg.show,#pop.show'),had=up(),w=NBQ_CX_W||(NBQ_CX_W=lateWatch());lateReset(w);
  if(t.tmp){const r=await NBQ_NET.post('/api/threads',t.type==='dm'?{user_id:cxOther(t)}:{game_id:t.game_id});
    if(!r.ok){toast(apiErrText(r.code));return}
    const ex=THREADS.find(x=>x.id===r.data.id&&x!==t);if(ex){THREADS.splice(THREADS.indexOf(t),1);t=ex}else{t.id=r.data.id;delete t.tmp;t.srv=true}}
  await nbqLoadMsgs(t);if(!ME)return;
  if(n!==NBQ_CX_N||CXCUR!==from||(had&&!up())||lateBusy(w)){cxSync();return}
  nbqReadDraw(t.id)}
async function nbqSendMsg(t,text,typed){const k='msg'+t.id;if(NBQ_BUSY.has(k))return;NBQ_BUSY.add(k);
  const b={body:text},ik=NBQ_IDEM.key(k,b);   // 断网后再点「发送」沿用同一个 key：不会发出两条（#276）
  try{const r=await NBQ_NET.post('/api/threads/'+t.id+'/messages',b,{idem:ik});NBQ_IDEM.done(k,r);
    if(!ME)return;if(!r.ok){if(r.code!=='login_required')toast(apiErrText(r.code));return}   // 没发出去：输入框里的字留着
    MSGS.push({tid:t.id,from:ME.id,text,at:Date.now(),id:r.data.id});
    if(cxOn(t.id)){cxDraw(t.id);if(typed)cxClear(t.id,text)}else cxSync();   // 发送途中换了会话 / 关了聊天：不切回去（#1021）
    track('chat_send',{type:t.type,quick:cxQuickList(t).includes(text)})}
  finally{NBQ_BUSY.delete(k)}}
// 开着会话时读新消息；有新的就原地刷新（cxDraw 不动输入框）。返回时已换会话 / 关了聊天：只更新列表，不标已读（#1021）
async function nbqChatLive(){if(!NBQ_NET||!ME||!CXCUR||document.visibilityState!=='visible')return;const t=THREADS.find(x=>x.id===CXCUR);if(!t||t.tmp||!cxOn(t.id))return;
  if(!await nbqLoadMsgs(t)){   // 没有新消息：标题行可能过期（对方定了场地 / 改了时间，数据已刷新但开着的聊天没重画）
    const b=ME&&cxOn(t.id)&&(t.type==='dm'||GAMES.some(g=>g.id===t.game_id))&&document.querySelector(`.cx-th[data-t="${t.id}"] .cx-hd b`);if(b&&b.textContent!==cxTitle(t))cxPatch(t);return}
  if(!ME)return;if(!cxOn(t.id)){cxSync();return}
  NBQ_NET.post('/api/threads/'+t.id+'/read');cxDraw(t.id)}

/* ---- 通知（第 5 轮）：列表 / 未读 / 已读同步、推送订阅、埋点上报 ---- */
// 真实模式下通知由服务器生成（球局上的动作触发），前台不再自己造：本地的 notify / notifyInv 直接不动作
if(NBQ_NET){notify=function(){};notifyInv=function(){}}
// 读通知：整份换进 NOTIFS。有通知指向内存里没有的球局（别人刚发的 / 刚被同意的）→ 先重新读入球局再转换。返回有没有新的未读
let NBQ_PULL_P=null;   // 正在读的那一次；别处同时要读时等它读完，不要直接返回「没有新的」（点推送打开通知页时曾因此看到空列表）
async function nbqPullNotifs(){if(!NBQ_NET||!ME)return false;
  if(NBQ_PULL_P){try{await NBQ_PULL_P}catch(e){}return false}
  const ep=NBQ_EPOCH,gone=()=>ep!==NBQ_EPOCH||!ME;   // 期间退出过 / 换了人：不再往下做
  NBQ_PULL_P=(async()=>{await nbqFlushReads();if(gone())return false;
    const r=await NBQ_NET.get('/api/notifications');if(!r.ok||gone())return false;
    let rows=r.data.notifications||[];const invIds=()=>new Set(INVITES.map(i=>i.id));if(nbqNtfNeedGames(rows,new Set(GAMES.map(g=>g.id)),invIds())){await nbqRefresh();if(gone())return false}
    const before=new Set(NOTIFS.filter(n=>!n.read).map(n=>n.id)),list=nbqNtfList(rows,ME.id,new Set(GAMES.map(g=>g.id)),invIds(),r.data.profiles||{});
    NOTIFS.splice(0,NOTIFS.length,...list);
    const fresh=list.some(n=>!n.read&&!before.has(n.id));
    if(fresh){await nbqRefresh();if(gone())return false}   // 有新通知就同时重读球局（申请人、同意状态都在那里），不管是谁调用的
    nbqSnapSoon();if(typeof nrBadge==='function')nrBadge();return fresh})();
  try{return await NBQ_PULL_P}finally{NBQ_PULL_P=null}}
// 已读同步：本地标记已读后，攒着一起告诉服务器（每次最多 200 条）
async function nbqFlushReads(){if(!NBQ_NET||!ME)return;const ids=nbqUnsyncedReads(NOTIFS);
  for(let i=0;i<ids.length;i+=200){const part=ids.slice(i,i+200),r=await NBQ_NET.post('/api/notifications/read',{ids:part});
    if(r.ok)NOTIFS.forEach(n=>{if(part.includes(n.id))n.synced=true})}}
let NBQ_NTF_T=null;
// 每 45 秒 / 页面重新可见 / 网络恢复时跑一次：读通知；有新的未读 → 同时重新读入球局（对方同意 / 婉拒 / 取消后，这里的状态才跟着变）→ 刷新红点和页面（正在输入时不重画，免得打断）
async function nbqNtfTick(){if(!NBQ_NET||!ME||document.visibilityState!=='visible')return;
  const ch=await nbqPullThreads();
  if(await nbqPullNotifs()||ch){if(typeof nrBadge==='function')nrBadge();
    const a=document.activeElement;if(!(a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)))render()}}
function nbqNtfStart(){if(!NBQ_NET||NBQ_NTF_T)return;
  NBQ_NTF_T=setInterval(nbqNtfTick,45000);setInterval(nbqFlushReads,5000);setInterval(nbqChatLive,8000);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')nbqNtfTick();else nbqFlushReads()});
  addEventListener('online',nbqNtfTick)}
// 推送订阅：登录后若已允许通知就（重新）订阅一次；用户点「开启通知」允许后也订阅。公钥由服务器给（没配 = 安静跳过）
let NBQ_PUSH_WHY='';   // 最近一次推送订阅没成功的原因（提示给用户 / 排查用）：permission / unsupported / key / sw / subscribe / api
async function nbqPushSub(){NBQ_PUSH_WHY='';if(!NBQ_NET||!ME)return false;
  if(NR_PLAT==='desktop'){NBQ_PUSH_WHY='desktop';return false}   // 11-03 你定的：电脑端不订阅推送，提醒只推手机
  if(!('serviceWorker'in navigator)||!('PushManager'in window)||!('Notification'in window)){NBQ_PUSH_WHY='unsupported';return false}
  if(Notification.permission!=='granted'&&!(typeof pnPermNow==='function'&&await pnPermNow()==='granted')){NBQ_PUSH_WHY='permission';return false}
  let step='key';
  try{const k=await NBQ_NET.get('/api/push/key',null,{anon:true});if(!k.ok||!k.data.key){NBQ_PUSH_WHY='key';return false}
    step='sw';const reg=await navigator.serviceWorker.register('/sw.js');
    await Promise.race([navigator.serviceWorker.ready,new Promise((_,no)=>setTimeout(()=>no(new Error('sw_timeout')),10000))]);   // 装不上就别一直等
    step='subscribe';let sub=await reg.pushManager.getSubscription();
    if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:nbqKeyBytes(k.data.key)});
    step='api';const j=sub.toJSON(),r=await NBQ_NET.post('/api/push/subscriptions',{endpoint:j.endpoint,keys:j.keys,platform:NR_PLAT==='mobile'?'mobile':'desktop'});
    if(r.ok){PUSH.enabled=true;return true}NBQ_PUSH_WHY='api:'+r.code;return false}catch(_){NBQ_PUSH_WHY=step;return false}}
// 重新打开页面时，先看这台设备是不是已经订阅过：是 → 马上显示「已开启」、不再露出「开启提醒」卡片（订阅 / 上报要等 Service Worker 就绪，慢）
async function nbqPushState(){try{if(!NBQ_NET||!('serviceWorker'in navigator)||!('PushManager'in window)||!('Notification'in window)||Notification.permission!=='granted')return;
  const reg=await navigator.serviceWorker.getRegistration();const sub=reg&&await reg.pushManager.getSubscription();
  if(sub&&!PUSH.enabled){PUSH.enabled=true;if(typeof render==='function')render()}
  nbqPushHeal()}catch(e){}}   // 已允许通知：再核对服务器里有没有这台设备，没有就静默补订阅（0496）
// 推送自检（11-03）：本人设备订阅状态 + 最近提醒去向；把本机推送地址放请求体里，让服务器标出「这台设备」
async function nbqPushDiag(){if(!NBQ_NET||!ME)return null;let ep=null;
  try{if('serviceWorker'in navigator&&'PushManager'in window){const reg=await navigator.serviceWorker.getRegistration();const sub=reg&&await reg.pushManager.getSubscription();ep=sub?sub.endpoint:null}}catch(_){}
  const r=await NBQ_NET.post('/api/me/push-diag',{endpoint:ep});return r.ok?r.data:null}
// 退出登录前（令牌还在）：告诉服务器这台设备不再收推送，并取消浏览器里的订阅
async function nbqPushOff(){if(!NBQ_NET||!('serviceWorker'in navigator))return;
  const s=SBA.session(),tk=s&&s.access_token;
  try{const reg=await navigator.serviceWorker.getRegistration();const sub=reg&&await reg.pushManager.getSubscription();if(!sub)return;
    if(tk)await fetch('/api/push/subscriptions',{method:'DELETE',headers:{Authorization:'Bearer '+tk,'Content-Type':'application/json',...nbqBuildHdr()},body:JSON.stringify({endpoint:sub.endpoint}),keepalive:true});
    await sub.unsubscribe()}catch(_){}}
// 埋点：已登录且令牌还新鲜就带令牌发（服务端才认 user_id）；否则交回 sendBeacon（匿名，登录后靠 login_success 关联）。返回 true = 已发
function nbqEventsSend(batch){if(!NBQ_NET||!ME)return false;
  const s=SBA.session();if(!s||!(s.expires_at-Date.now()/1000>30))return false;
  try{fetch('/api/events',{method:'POST',keepalive:true,headers:{Authorization:'Bearer '+s.access_token,'Content-Type':'application/json',...nbqBuildHdr()},body:JSON.stringify({v:2,events:batch})}).catch(()=>{});return true}catch(_){return false}}
// 手机号已验证、但新号码还没填资料就把资料卡划掉了：再点「登录 / 注册」直接回到填资料，不再要一遍验证码
if(NBQ_NET){const _oa=openAuth;openAuth=function(next,why){
  if(!ME&&SBA.session()){AUTH.next=next||null;nbqEnter().then(e=>{if(e.st==='new')openNewProfile();else if(e.st==='ok'){render();if(next)setTimeout(next,380)}else if(e.st!=='gone')_oa(next,why)});return}
  return _oa.apply(this,arguments)}}

// 点「申请加入」通知：内存里没有这条申请（还是旧数据）就先重读一次，再打开球局并定位到申请人，避免只看到球局详情却没有同意 / 婉拒
if(NBQ_NET&&typeof nrOpen==='function'){const _nbqNo=nrOpen;nrOpen=function(n){
  if(n&&n.kind==='request'&&n.from&&!PARTS.some(p=>p.game_id===n.game_id&&p.user_id===n.from&&p.status==='pending')){const a=arguments,t=this;const open=()=>_nbqNo.apply(t,a);nbqRefresh().then(a[1]==='cold'?()=>nbqPushOwn(open):open);return}
  return _nbqNo.apply(this,arguments)};if(NR_PLAT==='mobile')ntfOpen=nrOpen}

// 点推送通知打开：地址带 ?n=<通知 id>（sw.js 加的）。登录读入后，手机端直接打开「消息 → 通知」页（申请的接受 / 婉拒按钮就在那一行）；
// 埋点那边会在启动时把 n / k 从地址栏去掉，所以这里在脚本加载时先记下
const NBQ_PUSH_N=(()=>{try{return new URL(location.href).searchParams.get('n')}catch(e){return null}})();
let NBQ_PUSH_DONE=false;
const NBQ_PUSH_T=(()=>{try{return new URL(location.href).searchParams.get('t')}catch(e){return null}})();   // 新消息推送：?t=<会话 id>，点开直接进那个会话
// 从推送打开也走 0494：读通知 / 会话要几秒，期间用户换过页就不盖上去，给可点的入口（11-29）
let NBQ_PUSH_W=null;
const nbqPushLate=chat=>lateWatch({own:v=>!chat&&v==='notif'});   // 通知类推送的目标就是通知页，自己走过去不算离开
function nbqPushWatch(){if((NBQ_PUSH_N||NBQ_PUSH_T)&&!NBQ_PUSH_W)NBQ_PUSH_W=nbqPushLate(NBQ_PUSH_T)}   // 启动时就开始盯（nbqBoot）
// 带 ?n= 冷启动、本机快照里有这条时，anBoot（shared 0400）先打开它的去处：本流程自己开的，不算用户换页；要先重读的（申请）期间换过页就给入口
function nbqPushOwn(open){const w=NBQ_PUSH_W;if(!ME)return;if(w&&lateBusy(w)){lateChip('新通知',()=>{sbaDropLayers();open()});return}open();if(w)lateReset(w)}
const nbqPushShut=()=>{try{closeSheet&&closeSheet()}catch(e){}try{UI.detail&&closeDetail&&closeDetail()}catch(e){}};
// 打开推送指向的会话：先读会话列表（会话可能是刚建的）和消息，找不到就算了；w 不传 = 从现在算起
async function nbqOpenThreadFromPush(tid,w){if(!NBQ_NET||!ME||!tid)return false;if(!w)perfStart('push_warm',tid);w=w||nbqPushLate(true);
  let t=THREADS.find(t=>t.id===tid);
  if(t&&!lateBusy(w)){if(!cxOn(tid))nbqPushShut();await nbqDrawThenLoad(t);return true}
  if(t)await nbqLoadMsgs(t);else await Promise.all([nbqPullThreads(),nbqLoadMsgs({id:tid})]);   // 会话号已知：列表和消息一起读
  t=THREADS.find(t=>t.id===tid);if(!ME)return false;
  if(!t){toast('消息加载失败，请在「消息」中查看');return false}   // 会话读不到（网络 / 接口失败）：点了推送不能毫无反应（#1067）
  if(lateBusy(w))lateChip('新消息',()=>{sbaDropLayers();openThread(tid)});   // 点入口：弹层 / 弹窗 / 详情全收掉
  else{if(!cxOn(tid))nbqPushShut();NBQ_NET.post('/api/threads/'+tid+'/read');cxDraw(tid)}   // 正开着这个会话就别收弹层：打到一半的草稿会没（#1067）
  return true}
let NBQ_PUSH_T_DONE=false;
function nbqOpenFromPush(force,w){if(!ME||(!force&&(NBQ_PUSH_DONE||!NBQ_PUSH_N)))return;
  if(!force)w=NBQ_PUSH_W;
  if(NBQ_PUSH_T&&!NBQ_PUSH_T_DONE){NBQ_PUSH_T_DONE=true;NBQ_PUSH_DONE=true;perfStart('push_cold',NBQ_PUSH_T,0);nbqOpenThreadFromPush(NBQ_PUSH_T,w||nbqPushLate(true));return}   // 新消息的推送：去会话，不去通知页
  NBQ_PUSH_DONE=true;
  if(typeof go==='function'&&typeof UI!=='undefined'&&typeof NR_PLAT!=='undefined'&&NR_PLAT==='mobile'){const open=()=>{nbqPushShut();UI.msgTab='ntf';go('notif')};if(w&&lateBusy(w))lateChip('新通知',()=>{sbaDropLayers();open()});else open()}}
// 页面已经开着时点推送：Service Worker 不再让页面整个重新加载（会闪过入口页、发现页），而是发一条消息过来，这里读新通知再切到通知页
if(NBQ_NET&&'serviceWorker'in navigator)navigator.serviceWorker.addEventListener('message',e=>{if(!e.data||e.data.type!=='nbq_open_notif')return;if(e.data.kind==='chat'&&e.data.thread_id){nbqOpenThreadFromPush(e.data.thread_id);return}const w=nbqPushLate();nbqPullNotifs().then(()=>nbqOpenFromPush(true,w,e.data.notif_id))});
