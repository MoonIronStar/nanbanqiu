/* 一起看澳网埋点：事件含义见 tests/spec/events_spec.md（ao_*）。只记结果和公开的场次键 / 球员键，不记正文；看球页的 page_view screen = ao_<页>。 */
const aoRsn=r=>String(r&&r.code||'unknown').replace(/[^a-z0-9_]/gi,'').slice(0,24)||'unknown';
const aoTr=(ev,p)=>{try{track(ev,p)}catch(_){}};
const AOA={on:false,loc:null,first:true};   // first：页面刚打开还没经过入口
anOverlayReg(/^ao_/,()=>{const p=document.getElementById('aoPage');return !!p&&!p.hidden});
function aoLoc(){const v=aoViewAt();
  if(v)return v.t==='s'?{page:'session',key:v.k}:v.t==='c'?{page:'player',key:v.k}:{page:'post'};
  if(aoSchedAt())return{page:'schedule'};
  try{if(aoWallLive()){const m=/^#\/ao\/(i|play|screen)\b/.exec(location.hash||'');return{page:m?{i:'wall_photo',play:'wall_play',screen:'wall_screen'}[m[1]]:'wall'}}}catch(_){}   // 现场墙（开关关着时 aoWallLive 恒为假）
  return{page:'home'}}
function aoVia(){if(AOA.first&&!AO_PUSHED)return 'link';const el=Date.now()-(AN.clickT||0)<5000?AN.clickEl:null;
  if(AN.ctx==='notif'&&el&&el.closest&&el.closest('#scr-notif,#pop,.ntf'))return 'notif';if(el&&el.closest&&el.closest('[data-ao="open"]'))return 'entry';return 'other'}
function aoTrackSync(){try{const on=aoAt()&&!!document.getElementById('aoPage')&&!document.getElementById('aoPage').hidden;
  if(!on){if(AOA.on){AOA.on=false;AOA.loc=null;anSync()}AOA.first=false;return}
  if(!AOA.on){AOA.on=true;aoTr('ao_open',{via:aoVia()})}
  const l=aoLoc(),k=l.page+':'+(l.key||'');
  if(AOA.loc!==k){AOA.loc=k;aoTr('ao_view',l.key?{page:l.page,key:String(l.key).slice(0,40)}:{page:l.page});anOverlay('ao_'+l.page)}
  AOA.first=false}catch(_){}}
{const _s=aoSync;aoSync=function(){const r=_s.apply(this,arguments);aoTrackSync();return r}}
addEventListener('hashchange',()=>setTimeout(aoTrackSync,0));
{const _d=aoDraw;aoDraw=function(){const r=_d.apply(this,arguments);aoTrackSync();return r}}   // 「现场｜赛程」切换只重画、不改地址（现场页签不走 aoAfter）
const AO_WRITES=[['PUT',/^\/api\/watch\/follow$/,'ao_follow',b=>({player:String(b&&b.player||'').slice(0,40),on:!!(b&&b.on)})],
  ['PUT',/^\/api\/watch\/attend$/,'ao_attend',b=>({session:String(b&&b.session||'').slice(0,40),on:!!(b&&b.on)})],
  ['PUT',/^\/api\/watch\/vote$/,'ao_vote',b=>({poll:String(b&&b.poll||'').slice(0,40)})],
  ['POST',/^\/api\/watch\/posts$/,'ao_post_submit',b=>({kind:b&&b.wall?'wall':b&&b.meet?'meet':'chat',where:b&&b.session?'session':b&&b.player?'player':'none'})],
  ['POST',/^\/api\/watch\/posts\/[^/]+\/([a-z_]+)$/,'ao_group',(b,m)=>({act:['join','leave','cancel','kick'].includes(m[1])?m[1]:'other'})],
  ['PUT',/^\/api\/sideline\/posts\/[^/]+\/ball$/,'ao_wall_ball',()=>({on:true})],['DELETE',/^\/api\/sideline\/posts\/[^/]+\/ball$/,'ao_wall_ball',()=>({on:false})],
  ['POST',/^\/api\/threads\/[^/]+\/messages$/,'ao_chat_send',()=>({})],['POST',/^\/api\/sideline\/posts\/[^/]+\/replies$/,'ao_reply_submit',()=>({})]];
function aoTrackWrite(m,path,b,r){try{if(!r||r.code==='offline'||(r.code==='login_required'&&!r.status&&!r.ok&&aoUid()==null))return;const w=AO_WRITES.find(x=>x[0]===m&&x[1].test(path));
  if(w){const p=w[3](b,w[1].exec(path));p.ok=!!r.ok;if(!p.ok)p.reason=aoRsn(r);aoTr(w[2],p)}}catch(_){}}
{const _a=aoApi;aoApi=async function(m,path,b){const r=await _a.apply(this,arguments);aoTrackWrite(m,path,b,r);return r}}
{const _i=aoInvite;aoInvite=function(k){aoTr('ao_invite',{session:String(k||'').slice(0,40)});return _i.apply(this,arguments)}}
{const _m=aoMeetInvite;aoMeetInvite=function(id,k){aoTr('ao_invite',{session:String(k||'').slice(0,40)});return _m.apply(this,arguments)}}   // 约看的邀朋友也记成 ao_invite（session = 约看的场次），不加新事件
