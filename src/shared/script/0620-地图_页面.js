/* ===== 地图图层（ADR 0033，第一层是网球墙）：开关、地址、整页、读数据 =====
 * 开关 NBQ_MAP_ON：测试库预览站默认开、正式站默认关（所有者真机过了再开）；单机 localStorage nbq_ff_map=1 开 / =0 关；后台远程熄灭 off_map（同一个键也关掉服务器的地图接口）。
 * 地址：#/map/<层>（整张地图）、#/map/<层>/<编号>（一个点）。对外分享 /melbourne/walls、/w/<编号>（服务器回同一个应用壳 + 这条链接自己的卡片），载入后换成上面的 # 地址。
 *   进页压一层历史，返回键一层层退；直接打开链接进来的，返回 = 回首页，不退出站。两端只有外壳不同（0622 手机 / 网页）。
 * 数据：GET /api/map/<层>（不用登录；登录了另带自己待审核的点）、GET /api/map/<层>/<编号>（点 + 感受，感受就是场边发布）。演示模式用下面的演示数据，不发请求。
 * 规则都在服务器（api_map_*）：这里只画「服务器说了算」的结果，写完一律重读。出任何错只影响地图页，不挡首页。 */
const NBQ_MAP_ON=nbqFF('NBQ_MAP_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_map');if(v==='1'||v==='0')return v==='1'}catch(_){}return typeof NBQ_ENV!=='undefined'&&NBQ_ENV!=='prod'})());
const MP_LAYERS={wall:{title:CITY.zh+'网球墙',share:'/melbourne/walls',item:'/w/',noun:'网球墙',kinds:{wall:'正式练习墙',spot:'适合对墙打'},starters:['墙面平整，回弹很稳','早上人少，基本不用等','旁边有地方停车']}};
const MP={layer:'wall',data:null,state:'loading',stale:false,busy:false,sel:null,lf:null,grp:null,pushed:false,
  d:{no:null,state:'loading',place:null,posts:[],profiles:{},next:null},pick:null};
const mpUid=()=>typeof ME!=='undefined'&&ME&&ME.id||null;
const mpAt=()=>{const m=/^#\/map\/([a-z][a-z0-9_]{1,23})(?:\/(\d{1,9}))?\/?$/.exec(location.hash||'');return m&&MP_LAYERS[m[1]]?{layer:m[1],no:m[2]?+m[2]:null}:null};
const mpL=()=>MP_LAYERS[MP.layer]||MP_LAYERS.wall;
const mpKind=k=>mpL().kinds[k]||'';
// 分享链接：/w/<编号> 和 /melbourne/walls（标准域名；预览站用当前域名，方便真机试）
const mpOrigin=()=>typeof NBQ_ENV!=='undefined'&&NBQ_ENV==='prod'&&typeof NBQ_CANON!=='undefined'?NBQ_CANON:location.origin;
const mpLink=no=>mpOrigin()+(no?mpL().item+no:mpL().share);
// 对外链接载入后换成 # 地址：/melbourne/walls → /melbourne/#/map/wall；/w/12 → /melbourne/#/map/wall/12
function mpFromPath(){if(!NBQ_MAP_ON||typeof location==='undefined')return false;const p=location.pathname||'';
  const a=/^\/(melbourne|sydney)\/walls\/?$/.exec(p),b=/^\/w\/(\d{1,9})\/?$/.exec(p);if(!a&&!b)return false;
  try{history.replaceState(null,'','/'+(a?a[1]:'melbourne')+'/'+location.search+'#/map/wall'+(b?'/'+b[1]:''))}catch(_){}return true}
// 演示数据：没连服务器时（本机 / 演示站）看得到样子；名字是演示用的
const MP_DEMO={places:[
  {id:'d1',no:1,kind:'wall',name:'Princes Park 练习墙',suburb:'Carlton North',lat:-37.7835,lng:144.9615,status:'verified',mine:false,cover:null,feels:3,last:{body:'墙很宽，两个人同时打也够',at:Date.now()-864e5*2}},
  {id:'d2',no:2,kind:'spot',name:'',suburb:'Fitzroy',lat:-37.7989,lng:144.9785,status:'verified',mine:false,cover:null,feels:1,last:{body:'学校外墙，周末没人',at:Date.now()-864e5*9}},
  {id:'d3',no:3,kind:'wall',name:'Albert Park 球场边',suburb:'Albert Park',lat:-37.8452,lng:144.9685,status:'verified',mine:false,cover:null,feels:0,last:null}],
 posts:{1:[{id:'dp1',user_id:'u2',body:'墙很宽，两个人同时打也够',balls:4,replies:1,publish_at:Date.now()-864e5*2,photos:[]},{id:'dp2',user_id:'u3',body:'早上七点去基本没人',balls:2,replies:0,publish_at:Date.now()-864e5*6,photos:[]}],2:[{id:'dp3',user_id:'u4',body:'学校外墙，周末没人',balls:1,replies:0,publish_at:Date.now()-864e5*9,photos:[]}]}};
// 砖墙图标（12-19 HAN 选的立体砖墙）：图钉、没照片的占位、空状态、场边入口都用这一个
const MP_ICON='<path d="M3 8 5.5 6h16L19 8z" fill="#E08A72"/><path d="M19 8l2.5-2v12.2L19 20.2z" fill="#9E3B28"/><g fill="#C4513A"><rect x="3" y="8" width="5.4" height="3.6" rx=".4"/><rect x="9.2" y="8" width="5" height="3.6" rx=".4"/><rect x="15" y="8" width="4" height="3.6" rx=".4"/><rect x="3" y="12.3" width="2.6" height="3.6" rx=".4"/><rect x="6.4" y="12.3" width="5" height="3.6" rx=".4"/><rect x="12.2" y="12.3" width="4.6" height="3.6" rx=".4"/><rect x="17.6" y="12.3" width="1.4" height="3.6" rx=".4"/><rect x="3" y="16.6" width="5.4" height="3.6" rx=".4"/><rect x="9.2" y="16.6" width="5" height="3.6" rx=".4"/><rect x="15" y="16.6" width="4" height="3.6" rx=".4"/></g>';
const mpIcon=c=>`<svg class="${c||'mp-ic'}" viewBox="0 0 24 24" aria-hidden="true">${MP_ICON}</svg>`;
// 离我多远：只在用户已经允许过定位时读（不为这页弹权限框），点「回到我附近」也会记下；有了就按远近排
const mpKm=p=>MP.me?km(MP.me,{lat:+p.lat,lng:+p.lng}):null;
const mpDist=d=>d==null?'':d<1?Math.max(50,Math.round(d*20)*50)+' m':(d<10?d.toFixed(1):Math.round(d))+' km';
function mpNear(){try{if(MP.me||!navigator.geolocation||!navigator.permissions||!navigator.permissions.query)return;
  navigator.permissions.query({name:'geolocation'}).then(s=>{if(s&&s.state==='granted')navigator.geolocation.getCurrentPosition(p=>{MP.me={lat:p.coords.latitude,lng:p.coords.longitude};mpDraw()},()=>{},{timeout:8000,maximumAge:3e5})},()=>{})}catch(_){}}
const mpReal=()=>typeof NBQ_REAL!=='undefined'&&NBQ_REAL&&typeof NBQ_NET!=='undefined'&&!!NBQ_NET;
async function mpGet(path,q){if(!mpReal())return null;return NBQ_NET.get(path,q,{anon:true})}
// 列表：先画手上有的，再问服务器；没连上又没有数据 = fail；连上了 = 以服务器为准
async function mpLoad(){if(MP.busy)return;MP.busy=true;if(!MP.data)MP.state='loading';mpDraw();
  try{if(!mpReal()){MP.data={layer:{key:MP.layer,active:true},places:MP_DEMO.places.slice()};MP.state='ok';MP.stale=false;return}
    const r=await mpGet('/api/map/'+MP.layer);
    if(r&&r.ok&&r.data&&Array.isArray(r.data.places)){MP.data=r.data;MP.state='ok';MP.stale=false}
    else if(r&&r.code==='map_off'){MP.data=null;MP.state='off'}
    else{MP.stale=!!MP.data;MP.state=MP.data?'ok':'fail'}}
  finally{MP.busy=false;mpDraw()}}
async function mpLoadOne(no,more){const D=MP.d;if(!more){D.no=no;D.state='loading';D.place=null;D.posts=[];D.profiles={};D.next=null;mpDraw()}
  if(!mpReal()){const p=MP_DEMO.places.find(x=>x.no===no);D.state=p?'ok':'gone';D.place=p||null;D.posts=MP_DEMO.posts[no]||[];mpDraw();return}
  const r=await mpGet('/api/map/'+MP.layer+'/'+no,more&&D.next?{before:D.next}:null);if(D.no!==no)return;   // 等的时候换了别的点：丢掉
  if(r&&r.ok&&r.data&&r.data.moved_to){mpGo(r.data.moved_to,true);return}   // 并到别的点了：换地址
  if(r&&r.ok&&r.data&&r.data.place){D.place=r.data.place;D.posts=more?D.posts.concat(r.data.posts||[]):(r.data.posts||[]);Object.assign(D.profiles,r.data.profiles||{});D.next=r.data.next||null;D.state='ok'}
  else if(r&&(r.status===404||r.code==='not_found'))D.state='gone';else if(!more)D.state='fail';
  mpDraw()}
// ---- 页面 ----
const mpAgo=t=>nbqAgo(nbqMs(t));
const mpTitle=p=>p.name||mpKind(p.kind);
const mpUser=(pr,id)=>{const p=pr&&pr[id];return p&&!p.gone&&typeof nbqFromUser==='function'?nbqFromUser(p):{id,name:'一位球友',color:typeof PAPER!=='undefined'?PAPER:'#F4F1EA',avatar_kind:'letter'}};
// 没照片的样子：类型图标 + 区名的浅色占位（不留空白框）
const mpPh=(p,big)=>{const ph=p.cover&&p.cover.photo,u=ph&&(big?ph.url||ph.t:ph.t||ph.b);
  return u?`<span class="mp-ph${big?' big':''}"><img src="${esc(u)}" alt="" loading="lazy" decoding="async"></span>`
    :`<span class="mp-ph none${big?' big':''} k-${esc(p.kind)}" aria-hidden="true"><i>${mpIcon()}</i><small>${esc(p.suburb||'')}</small></span>`};
const mpPin=p=>`<div class="mp-pin${p.status==='pending'?' wait':''}${MP.sel===p.no?' sel':''}" data-mp="pin" data-no="${p.no}"><span class="mp-pi">${mpIcon()}</span><b>${esc(mpTitle(p))}</b></div>`;   // 平时只露砖墙图标，选中才出名字；待审核的点也写用户起的名字（灰色），状态写在卡片和详情里
const mpCard=p=>`<button class="mp-card${p.status==='pending'?' wait':''}" data-mp="open" data-no="${p.no}">${mpPh(p)}<span class="mp-cb"><b>${esc(mpTitle(p))}</b>
  <small>${[mpKind(p.kind),mpDist(mpKm(p)),p.suburb].filter(Boolean).map(esc).join(' · ')}</small>
  <span class="mp-cl">${p.status==='pending'?'等审核，通过后大家就能看到':p.last?'「'+esc(p.last.body)+'」':'还没有人写感受'}</span>${+p.feels&&p.last?`<small class="mp-cn">${+p.feels} 条感受 · ${mpAgo(p.last.at)}</small>`:''}</span></button>`;
const mpGuest=()=>mpUid()?'':`<p class="mp-guest">不用登录也能看 · <button data-mp="login">登录</button>后可以标${esc(mpL().noun)}、写感受</p>`;
function mpListHTML(){const L=mpL();
  if(MP.state==='loading')return '<div class="mp-skel" aria-busy="true"><i></i><i></i></div>';
  if(MP.state==='off')return '<div class="mp-empty"><b>地图暂时关闭了</b><span>过一会儿再来看看</span></div>';
  if(MP.state==='fail')return `<div class="mp-empty"><b>${typeof navigator!=='undefined'&&navigator.onLine===false?'没有网络':'地图没加载出来'}</b><button class="mp-btn" data-mp="reload">重试</button></div>`;
  let ps=(MP.data.places||[]);if(MP.me)ps=ps.slice().sort((a,b)=>mpKm(a)-mpKm(b));
  return (MP.stale?'<p class="mp-stale">没连上网络，显示的是上次的内容</p>':'')+(ps.length?`<div class="mp-lh"><b>${MP.me?'离你最近':ps.length+' 处'+esc(L.noun)}</b><button class="mp-add" data-mp="add">＋ 标一个</button></div><div class="mp-car" id="mpCar">${ps.map(mpCard).join('')}</div>`
    :`<div class="mp-empty">${mpIcon('mp-eic')}<b>还没有${esc(L.noun)}</b><span>知道哪里能对墙打？标一个给大家</span><button class="mp-add" data-mp="add">＋ 标一个${esc(L.noun)}</button></div>`)}
const mpPageHTML=icon=>`<div class="mp-top"><button class="mp-back" data-mp="back" aria-label="返回"><svg><use href="#${icon}"/></svg></button><b id="mpTitle"></b>
  <button class="mp-share" data-mp="share" aria-label="分享"><svg><use href="#i-share"/></svg></button></div>
  <div class="mp-map" id="mpMap"></div><button class="mp-loc" data-mp="locate" aria-label="回到我附近"><svg><use href="#i-pin"/></svg></button>
  <div class="mp-cross" hidden aria-hidden="true"></div>
  <div class="mp-sheet" id="mpSheet"></div>`;
function mpDraw(){const pg=document.getElementById('mpPage');if(!pg||pg.hidden)return;const at=mpAt();if(!at)return;
  try{pg.classList.toggle('detail',!!at.no);pg.classList.toggle('picking',!!MP.pick);
    document.getElementById('mpTitle').textContent=at.no&&MP.d.place?mpTitle(MP.d.place):mpL().title;
    document.getElementById('mpSheet').innerHTML=MP.pick?(typeof mpPickHTML==='function'?mpPickHTML():''):at.no?mpDetailHTML():mpListHTML()+mpGuest();
    document.querySelector('#mpPage .mp-cross').hidden=!MP.pick;mpMapDraw();mpCarWire()}catch(e){console.error(e)}}
function mpDetailHTML(){const D=MP.d,p=D.place;
  if(D.state==='loading')return '<div class="mp-skel big" aria-busy="true"><i></i><i></i><i></i></div>';
  if(D.state==='gone')return `<div class="mp-empty"><b>这个地点不在了</b><button class="mp-btn" data-mp="list">看看别的</button></div>`;
  if(D.state==='fail')return `<div class="mp-empty"><b>没加载出来</b><button class="mp-btn" data-mp="reone">重试</button></div>`;
  const nav=venMapURL({name:p.name||mpL().noun,suburb:p.suburb,at:[+p.lat,+p.lng]}),wait=p.status==='pending',no=p.status==='rejected';
  return `${mpPh(p,true)}<div class="mp-dh"><b>${esc(mpTitle(p))}</b><span class="mp-chip">${esc(mpKind(p.kind))}</span>${wait?'<span class="mp-chip wait">待审核</span>':no?'<span class="mp-chip wait">没通过</span>':''}${p.suburb||MP.me?`<small>${[p.suburb,MP.me?'离你 '+mpDist(mpKm(p)):''].filter(Boolean).map(esc).join(' · ')}</small>`:''}</div>
  ${wait?'<p class="mp-note">你标的地点在等审核，通过后大家就能看到，你写的感受也会一起放出来。</p>':no?`<p class="mp-note bad">这个地点没通过审核：${esc(MP_REJECT[p.reject_reason]||'不符合要求')}。只有你看得到。</p>`:''}
  <div class="mp-acts"><a class="mp-btn p" href="${esc(nav)}" target="_blank" rel="noopener">导航过去</a>${p.status==='verified'?`<button class="mp-btn" data-mp="feel">写感受</button>`:''}</div>
  <h5 class="mp-h">大家的感受${p.feels?` · ${+p.feels}`:''}</h5>
  ${D.posts.length?D.posts.map(x=>mpFeelHTML(x,D.profiles)).join('')+(D.next?'<button class="mp-more" data-mp="more">看更多</button>':''):'<p class="mp-none">还没有人写感受，来写第一条</p>'}`}
const MP_REJECT={dup:'附近已经有这个点了',place:'位置不对',unplayable:'这里没法对墙打',private:'私人场地，外人进不去',photo:'照片不合适',other:'不符合地图的要求'};
function mpFeelHTML(x,pr){const u=mpUser(pr,x.user_id),ph=(x.photos||[]).find(q=>q.t||q.b);
  return `<button class="mp-feel" data-mp="post" data-id="${esc(x.id)}"><span class="mp-fa">${typeof av==='function'?av(u,'sm'):''}</span><span class="mp-fb"><span class="mp-fn">${esc(u.name||'一位球友')} · ${mpAgo(x.publish_at)}</span>
    <span class="mp-ft">${esc(x.body)}</span><span class="mp-fm">${+x.balls?'🎾 '+(+x.balls):''}${+x.replies?' · '+(+x.replies)+' 条回复':''}</span></span>${ph?`<img class="mp-fp" src="${esc(ph.t||ph.b)}" alt="" loading="lazy">`:''}</button>`}
// ---- 地图（Leaflet + CARTO，和发现页同一套底图）；没有 Leaflet 时只画列表 ----
function mpMapDraw(){const el=document.getElementById('mpMap');if(!el||typeof L==='undefined')return;const ps=(MP.data&&MP.data.places)||[],at=mpAt();
  if(!MP.lf){MP.lf=L.map(el,{zoomControl:false,attributionControl:false}).setView([CITY.lat,CITY.lng],12);
    const tl=L.tileLayer('https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png?key=cb1_4wk5_1_309fd2f059d35610107a84a1',{maxZoom:19});if(typeof tileRetry==='function')tileRetry(tl);tl.addTo(MP.lf);
    L.control.attribution({position:'bottomleft',prefix:false}).addAttribution('© OpenStreetMap © CARTO').addTo(MP.lf);MP.grp=L.layerGroup().addTo(MP.lf);MP.fit=false}
  MP.grp.clearLayers();const pin=p=>L.marker([+p.lat,+p.lng],{icon:L.divIcon({className:'pinwrap',html:mpPin(p),iconSize:[0,0]})}).on('click',()=>{const a=mpAt();if(a&&!a.no)mpSelect(p.no,true)}).setZIndexOffset(MP.sel===p.no?1e3:0).addTo(MP.grp);   // Leaflet 自己吃掉图钉上的点击，事件要挂在 marker 上
  const dp=at&&at.no&&MP.d.place;if(dp){pin(dp);setTimeout(()=>{MP.lf.invalidateSize();MP.lf.setView([+dp.lat,+dp.lng],15,{animate:false})},30);return}
  ps.forEach(pin);setTimeout(()=>{MP.lf.invalidateSize();if(!MP.fit&&ps.length&&!MP.pick){MP.fit=true;MP.lf.fitBounds(L.latLngBounds(ps.map(p=>[+p.lat,+p.lng])).pad(.2),{animate:false,maxZoom:14})}},30)}
// 卡片横滑：停下时选中中间那张、地图跟过去
function mpCarWire(){const c=document.getElementById('mpCar');if(!c||c._w)return;c._w=1;c.addEventListener('scroll',()=>{clearTimeout(c._t);c._t=setTimeout(()=>{const mid=c.scrollLeft+c.clientWidth/2;let best=null,bd=1e9;
  c.querySelectorAll('.mp-card').forEach(x=>{const d=Math.abs(x.offsetLeft+x.clientWidth/2-mid);if(d<bd){bd=d;best=x}});if(best)mpSelect(+best.dataset.no,false)},120)},{passive:true})}
function mpSelect(no,scroll){MP.sel=no;const p=((MP.data&&MP.data.places)||[]).find(x=>x.no===no);if(!p)return;
  document.querySelectorAll('#mpPage .mp-pin').forEach(x=>x.classList.toggle('sel',+x.dataset.no===no));if(MP.grp)MP.grp.eachLayer(m=>{const e=m.getElement&&m.getElement(),d=e&&e.querySelector('.mp-pin');if(d)m.setZIndexOffset(+d.dataset.no===no?1e3:0)});if(MP.lf)MP.lf.panTo([+p.lat,+p.lng]);
  if(scroll){const el=document.querySelector(`#mpPage .mp-card[data-no="${no}"]`);el&&el.scrollIntoView({behavior:'smooth',inline:'center',block:'nearest'})}}
// ---- 地址与进出 ----
function mpGo(no,replace){const h='#/map/'+MP.layer+(no?'/'+no:'');if(replace)try{history.replaceState(null,'',h)}catch(_){location.hash=h}else location.hash=h;mpSync()}
function mpSync(){const pg=document.getElementById('mpPage');if(!pg)return;const at=mpAt(),was=pg.hidden;pg.hidden=!at;document.documentElement.classList.toggle('mp-on',!!at);
  if(!at){MP.pushed=false;MP.pick=null;return}
  MP.layer=at.layer;if(was)mpNear();if(was||!MP.data)mpLoad();if(at.no&&MP.d.no!==at.no)mpLoadOne(at.no);else mpDraw()}
function mpDrop(){try{history.replaceState(null,'',location.pathname+location.search+'#/')}catch(_){}mpSync()}
function mpLeave(){if(MP.pick){MP.pick=null;mpDraw();return}const at=mpAt();if(at&&at.no&&!MP.pushed){mpGo(null,true);return}if(MP.pushed)history.back();else mpDrop()}
function mpOpen(no){if(!mpAt())MP.pushed=true;mpGo(no||null)}
async function mpShare(){const at=mpAt(),p=at&&at.no&&MP.d.place,url=mpLink(p?p.no:null),title=p?mpTitle(p)+' · '+mpL().title:mpL().title;
  try{if(navigator.share){await navigator.share({title,url});return}}catch(e){if(e&&e.name==='AbortError')return}
  try{await navigator.clipboard.writeText(url);toast('链接已复制')}catch(_){toast(url,{ms:6000})}}
function mpOpenPost(id){if(typeof sbBoot!=='function'||typeof sbShow!=='function')return;sbBoot();const go=()=>sbShow(id,null);
  if(typeof sbPost==='function'&&sbPost(id))return go();if(typeof SBV!=='undefined'&&SBV.api&&SBV.api.real())SBV.api.ensure(id).then(ok=>ok?go():toast('这条已经不在了'))}
function mpClick(e){const b=e.target.closest('[data-mp]');if(!b||!b.closest('#mpPage,.mp-sheetbox'))return;const k=b.dataset.mp;
  if(k==='back')return mpLeave();if(k==='share')return mpShare();if(k==='reload')return mpLoad();if(k==='reone')return mpLoadOne(MP.d.no);if(k==='more')return mpLoadOne(MP.d.no,true);
  if(k==='list')return mpGo(null,true);if(k==='login')return openAuth(()=>mpLoad(),'登录后可以标记'+mpL().noun+'、写感受');
  if(k==='open')return mpGo(+b.dataset.no);   // 卡片点一下就进详情；选中（地图跟着移）靠左右滑卡片和点图钉
  if(k==='pin')return mpSelect(+b.dataset.no,true);if(k==='post')return mpOpenPost(b.dataset.id);
  if(k==='locate')return mpLocate();if(typeof mpAct==='function')return mpAct(k,b,e)}
function mpLocate(){if(!MP.lf||!navigator.geolocation)return;navigator.geolocation.getCurrentPosition(p=>{MP.me={lat:p.coords.latitude,lng:p.coords.longitude};MP.lf.setView([MP.me.lat,MP.me.lng],15);mpDraw()},()=>toast('没拿到你的位置'),{timeout:8000,maximumAge:6e4})}
/* 外壳调用：host 挂载点、icon 返回图标。出错不能挡首页。 */
function mpStart(host,icon){if(!NBQ_MAP_ON)return;
  try{mpFromPath();const p=document.createElement('div');p.id='mpPage';p.className='mp-page';p.hidden=true;p.innerHTML=mpPageHTML(icon);host.appendChild(p);
    document.addEventListener('click',e=>{const o=e.target.closest('[data-mp-open]');if(o){e.preventDefault();return mpOpen(+o.dataset.mpOpen||null)}mpClick(e)});
    addEventListener('hashchange',mpSync);mpSync()}catch(e){console.error(e)}}
// 审核结果通知（map_ok / map_no，ADR 0033）：文案 + 点开去那个点（驳回的点只有自己看得到，详情里写原因）
if(typeof nrOpen==='function'){const _mpNo=nrOpen;nrOpen=function(n){if(n&&(n.kind==='map_ok'||n.kind==='map_no')){n.read=true;nrBadge();if(NBQ_MAP_ON&&n.map_no){MP.layer=MP_LAYERS[n.map_layer]?n.map_layer:'wall';mpOpen(n.map_no)}return}return _mpNo.apply(this,arguments)};if(NR_PLAT==='mobile')ntfOpen=nrOpen}
if(typeof ntfText==='function'){const _mpNt=ntfText;ntfText=function(n){return n&&n.kind==='map_ok'?['你标的'+mpL().noun+'通过审核了','已经在地图上，点开看看 ›']:n&&n.kind==='map_no'?['你标的'+mpL().noun+'这次没通过','点开看原因 ›']:_mpNt.apply(this,arguments)}}
