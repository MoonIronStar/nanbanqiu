/* ===== 地图图层（ADR 0033，第一层是网球墙）：开关、地址、整页、读数据 =====
 * 开关 NBQ_MAP_ON：默认开（12-19 所有者真机通过，正式站也开）；单机 localStorage nbq_ff_map=1 开 / =0 关；后台远程熄灭 off_map（同一个键也关掉服务器的地图接口）。
 * 地址：#/map/<层>（整张地图）、#/map/<层>/<编号>（一个点）。对外分享 /melbourne/walls、/w/<编号>（服务器回同一个应用壳 + 这条链接自己的卡片），载入后换成上面的 # 地址。
 *   进页压一层历史，返回键一层层退；直接打开链接进来的，返回 = 回首页，不退出站。两端只有外壳不同（0622 手机 / 网页）。
 * 数据：GET /api/map/<层>（不用登录；登录了另带自己待审核的点）、GET /api/map/<层>/<编号>（点 + 感受，感受就是场边发布）。演示模式用下面的演示数据，不发请求。
 * 规则都在服务器（api_map_*）：这里只画「服务器说了算」的结果，写完一律重读。出任何错只影响地图页，不挡首页。 */
const NBQ_MAP_ON=nbqFF('NBQ_MAP_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_map');if(v==='1'||v==='0')return v==='1'}catch(_){}return true})());
// 每层一份配置（ADR 0033）：share / item = 对外链接；attrs = 客观信息（和 map_layers.attrs 的键、取值表一一对应，服务器触发器按同一张表检查）；brief = 卡片上那一行速览用哪几项
const MP_LAYERS={wall:{title:CITY.zh+'网球墙',share:'/melbourne/walls',item:'/w/',noun:'网球墙',feelPh:'这面墙打起来怎么样',namePh:'比如：Princes Park 练习墙',kinds:{wall:'正式练习墙',spot:'适合对墙打'},tags:['回弹稳','地面平','晚上有灯','不用排队','墙够宽','好停车','有阴凉','有厕所']},
  court:{title:CITY.zh+'公共网球场',share:'/melbourne/courts',item:'/c/',noun:'球场',feelPh:'这个球场打起来怎么样',namePh:'比如：Edinburgh Gardens 球场',kinds:{court:'公共球场'},   // 12-21 所有者：不分公园 / 学校 / 社区，不收开放时间
    tags:['人少好约','网是好的','场地平整','线清楚','好停车','有厕所','有阴凉','适合新手'],brief:['fee','book','light','courts'],
    attrs:[{k:'fee',t:'费用',o:{free:'免费',paid:'收费'}},{k:'book',t:'预约',o:{walkin:'不用约',book:'要预约'}},{k:'light',t:'灯光',o:{yes:'有灯',no:'没灯'}},{k:'courts',t:'几片',n:[1,20],u:' 片'},{k:'surface',t:'地面',o:{hard:'硬地',syn:'人造草',clay:'红土'}}]}};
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
const mpPathLayer=p=>{for(const k in MP_LAYERS){const L=MP_LAYERS[k],a=new RegExp('^/(melbourne|sydney)/'+L.share.split('/').pop()+'/?$').exec(p),b=new RegExp('^'+L.item+'(\\d{1,9})/?$').exec(p);if(a||b)return{k,city:a?a[1]:'melbourne',no:b?b[1]:null}}return null};
function mpFromPath(){if(!NBQ_MAP_ON||typeof location==='undefined')return false;const m=mpPathLayer(location.pathname||'');if(!m)return false;
  try{history.replaceState(null,'','/'+m.city+'/'+location.search+'#/map/'+m.k+(m.no?'/'+m.no:''))}catch(_){}return true}
// 演示数据：没连服务器时（本机 / 演示站）看得到样子；名字是演示用的
const MP_DEMO={wall:{places:[
  {id:'d1',no:1,kind:'wall',name:'Princes Park 练习墙',suburb:'Carlton North',lat:-37.7835,lng:144.9615,status:'verified',mine:false,cover:null,feels:3,last:{body:'墙很宽，两个人同时打也够',at:Date.now()-864e5*2}},
  {id:'d2',no:2,kind:'spot',name:'',suburb:'Fitzroy',lat:-37.7989,lng:144.9785,status:'verified',mine:false,cover:null,feels:1,last:{body:'学校外墙，周末没人',at:Date.now()-864e5*9}},
  {id:'d3',no:3,kind:'wall',name:'Albert Park 球场边',suburb:'Albert Park',lat:-37.8452,lng:144.9685,status:'verified',mine:false,cover:null,feels:0,last:null}],
 posts:{1:[{id:'dp1',user_id:'u2',body:'墙很宽，两个人同时打也够',balls:4,replies:1,publish_at:Date.now()-864e5*2,photos:[]},{id:'dp2',user_id:'u3',body:'早上七点去基本没人',balls:2,replies:0,publish_at:Date.now()-864e5*6,photos:[]}],2:[{id:'dp3',user_id:'u4',body:'学校外墙，周末没人',balls:1,replies:0,publish_at:Date.now()-864e5*9,photos:[]}]}},
 court:{places:[
  {id:'c1',no:1,kind:'court',name:'Edinburgh Gardens 球场',suburb:'Fitzroy North',lat:-37.7865,lng:144.983,attrs:{fee:'free',book:'walkin',light:'yes',courts:'2',surface:'syn'},status:'verified',mine:false,cover:null,feels:2,last:{body:'晚上八点以后基本没人，灯很亮',at:Date.now()-864e5*2}},
  {id:'c2',no:2,kind:'court',name:'Curtain Square 球场',suburb:'Carlton North',lat:-37.7905,lng:144.9707,attrs:{fee:'free',book:'walkin',light:'no',courts:'1'},status:'verified',mine:false,cover:null,feels:0,last:null}],
 posts:{1:[{id:'cp1',user_id:'u2',body:'晚上八点以后基本没人，灯很亮',balls:3,replies:0,publish_at:Date.now()-864e5*2,photos:[]},{id:'cp2',user_id:'u3',body:'网有点松，周末上午要等一会儿',balls:1,replies:0,publish_at:Date.now()-864e5*5,photos:[]}]}}};
const mpDemo=()=>MP_DEMO[MP.layer]||MP_DEMO.wall;
// 砖墙图标（12-19 HAN 选的立体砖墙）：图钉、没照片的占位、空状态、场边入口都用这一个
const MP_ICON='<path d="M3 8 5.5 6h16L19 8z" fill="#E08A72"/><path d="M19 8l2.5-2v12.2L19 20.2z" fill="#9E3B28"/><g fill="#C4513A"><rect x="3" y="8" width="5.4" height="3.6" rx=".4"/><rect x="9.2" y="8" width="5" height="3.6" rx=".4"/><rect x="15" y="8" width="4" height="3.6" rx=".4"/><rect x="3" y="12.3" width="2.6" height="3.6" rx=".4"/><rect x="6.4" y="12.3" width="5" height="3.6" rx=".4"/><rect x="12.2" y="12.3" width="4.6" height="3.6" rx=".4"/><rect x="17.6" y="12.3" width="1.4" height="3.6" rx=".4"/><rect x="3" y="16.6" width="5.4" height="3.6" rx=".4"/><rect x="9.2" y="16.6" width="5" height="3.6" rx=".4"/><rect x="15" y="16.6" width="4" height="3.6" rx=".4"/></g>';
// 球场图标（12-21 所有者选 B 场地绿）：透视小球场、底下一道厚度（和砖墙的立体感呼应）；网 = 一片半透明网面 + 白色网带 + 两根网柱（所有者嫌实心黑网粗糙）；远半场只留外框，小尺寸不乱
const MP_ICON_COURT='<path d="M6.6 4.2h10.8l4.4 17.4H2.2z" fill="#1D6244"/><path d="M6.6 3h10.8l4.4 17.4H2.2z" fill="#2E8A5E"/><g fill="none" stroke="#fff" stroke-width=".85" stroke-linejoin="round" stroke-linecap="round"><path d="M7.7 4.3h8.6l3.6 14.8H4.1z"/><path d="M4.95 15.6H19.05M12 11.0V15.6"/></g><path d="M3.98 9.4H20.02V11.5H3.98z" fill="#173B2B" opacity=".38"/><path d="M3.98 9.4H20.02" stroke="#fff" stroke-width="1.1" stroke-linecap="round"/><rect x="3.53" y="8.7" width="0.9" height="3.20" rx="0.45" fill="#173B2B"/><rect x="19.57" y="8.7" width="0.9" height="3.20" rx="0.45" fill="#173B2B"/>';
const MP_ICONS={wall:MP_ICON,court:MP_ICON_COURT};
const mpIcon=(c,l)=>`<svg class="${c||'mp-ic'}" viewBox="0 0 24 24" aria-hidden="true">${MP_ICONS[l||MP.layer]||MP_ICON}</svg>`;
// 客观信息（只有带 attrs 的层有）：值按取值表翻成字，不认识的值不显示（服务器也会拦）
const mpAttrTxt=(a,v)=>v==null?'':a.n?(/^\d{1,3}$/.test(String(v))?(+v)+(a.u||''):''):(a.o[v]||'');
const mpFacts=(p,keys)=>(mpL().attrs||[]).filter(a=>!keys||keys.includes(a.k)).map(a=>mpAttrTxt(a,p.attrs&&p.attrs[a.k])).filter(Boolean);
const mpOneKind=()=>Object.keys(mpL().kinds).length<2;
// 离我多远：只在用户已经允许过定位时读（不为这页弹权限框），点「回到我附近」也会记下；有了就按远近排
const mpKm=p=>MP.me?km(MP.me,{lat:+p.lat,lng:+p.lng}):null;
const mpDist=d=>d==null?'':d<1?Math.max(50,Math.round(d*20)*50)+' m':(d<10?d.toFixed(1):Math.round(d))+' km';
function mpNear(){try{if(MP.me||!navigator.geolocation||!navigator.permissions||!navigator.permissions.query)return;
  navigator.permissions.query({name:'geolocation'}).then(s=>{if(s&&s.state==='granted')navigator.geolocation.getCurrentPosition(p=>{MP.me={lat:p.coords.latitude,lng:p.coords.longitude};mpDraw()},()=>{},{timeout:8000,maximumAge:3e5})},()=>{})}catch(_){}}
const mpReal=()=>typeof NBQ_REAL!=='undefined'&&NBQ_REAL&&typeof NBQ_NET!=='undefined'&&!!NBQ_NET;
async function mpGet(path,q){if(!mpReal())return null;return NBQ_NET.get(path,q,{anon:true})}
// 列表：先画手上有的，再问服务器；没连上又没有数据 = fail；连上了 = 以服务器为准
async function mpLoad(){if(MP.busy)return;MP.busy=true;if(!MP.data)MP.state='loading';mpDraw();
  try{if(!mpReal()){MP.data={layer:{key:MP.layer,active:true},places:mpDemo().places.slice()};MP.state='ok';MP.stale=false;return}
    const r=await mpGet('/api/map/'+MP.layer);
    if(r&&r.ok&&r.data&&Array.isArray(r.data.places)){MP.data=r.data;MP.state='ok';MP.stale=false}
    else if(r&&r.code==='map_off'){MP.data=null;MP.state='off'}
    else{MP.stale=!!MP.data;MP.state=MP.data?'ok':'fail'}}
  finally{MP.busy=false;mpDraw()}}
async function mpLoadOne(no,more){const D=MP.d;if(!more){D.no=no;D.state='loading';D.place=null;D.posts=[];D.profiles={};D.next=null;mpDraw()}
  if(!mpReal()){const p=mpDemo().places.find(x=>x.no===no);D.state=p?'ok':'gone';D.place=p||null;D.posts=mpDemo().posts[no]||[];mpDraw();return}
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
// 有客观信息的层（公共球场）：卡片 = 名字 / 距离·区 / 一行速览 / 最新一句（灰），不再写类型和条数（12-21 所有者：更简化）
const mpCard=p=>{const L=mpL(),f=L.brief?mpFacts(p,L.brief):null;return `<button class="mp-card${p.status==='pending'?' wait':''}${f?' has-f':''}" data-mp="open" data-no="${p.no}">${mpPh(p)}<span class="mp-cb"><b>${esc(mpTitle(p))}</b>
  <small>${[mpOneKind()?'':mpKind(p.kind),mpDist(mpKm(p)),p.suburb].filter(Boolean).map(esc).join(' · ')}</small>${f&&f.length?`<span class="mp-cf">${f.map(esc).join('<i></i>')}</span>`:''}
  <span class="mp-cl">${p.status==='pending'?'待审核':p.last?'「'+esc(p.last.body)+'」':'还没有人写感受'}</span>${!f&&+p.feels&&p.last?`<small class="mp-cn">${+p.feels} 条感受 · ${mpAgo(p.last.at)}</small>`:''}</span></button>`};
function mpListHTML(){const L=mpL();
  if(MP.state==='loading')return '<div class="mp-skel" aria-busy="true"><i></i><i></i></div>';
  if(MP.state==='off')return '<div class="mp-empty"><b>地图暂时关闭了</b><span>请稍后再试</span></div>';
  if(MP.state==='fail')return `<div class="mp-empty"><b>${typeof navigator!=='undefined'&&navigator.onLine===false?'没有网络':'地图没加载出来'}</b><button class="mp-btn" data-mp="reload">重试</button></div>`;
  let ps=(MP.data.places||[]);if(MP.me)ps=ps.slice().sort((a,b)=>mpKm(a)-mpKm(b));
  return (MP.stale?'<p class="mp-stale">没连上网络，显示的是上次的内容</p>':'')+(ps.length?`<div class="mp-lh"><b>${MP.me?'离你最近':ps.length+' 处'+esc(L.noun)}</b><button class="mp-add" data-mp="add">＋ 标一个</button></div><div class="mp-car" id="mpCar">${ps.map(mpCard).join('')}</div>`
    :`<div class="mp-empty">${mpIcon('mp-eic')}<b>还没有${esc(L.noun)}</b><button class="mp-add" data-mp="add">＋ 标一个${esc(L.noun)}</button></div>`)}
const mpPageHTML=icon=>`<div class="mp-top"><button class="mp-back" data-mp="back" aria-label="返回"><svg><use href="#${icon}"/></svg></button><b id="mpTitle"></b>
  <button class="mp-share" data-mp="share" aria-label="分享"><svg><use href="#i-share"/></svg></button></div>
  <div class="mp-map" id="mpMap"></div><button class="mp-loc" data-mp="locate" aria-label="回到我附近"><svg><use href="#i-pin"/></svg></button>
  <div class="mp-cross" hidden aria-hidden="true"></div>
  <div class="mp-sheet" id="mpSheet"></div>`;
function mpDraw(){const pg=document.getElementById('mpPage');if(!pg||pg.hidden)return;const at=mpAt();if(!at)return;
  try{pg.classList.toggle('detail',!!at.no);pg.classList.toggle('picking',!!MP.pick);
    document.getElementById('mpTitle').textContent=at.no&&MP.d.place?mpTitle(MP.d.place):mpL().title;
    document.getElementById('mpSheet').innerHTML=MP.pick?(typeof mpPickHTML==='function'?mpPickHTML():''):at.no?mpDetailHTML():mpListHTML();
    document.querySelector('#mpPage .mp-cross').hidden=!MP.pick;mpMapDraw();mpCarWire()}catch(e){console.error(e)}}
function mpDetailHTML(){const D=MP.d,p=D.place;
  if(D.state==='loading')return '<div class="mp-skel big" aria-busy="true"><i></i><i></i><i></i></div>';
  if(D.state==='gone')return `<div class="mp-empty"><b>这个地点不在了</b><button class="mp-btn" data-mp="list">看看别的</button></div>`;
  if(D.state==='fail')return `<div class="mp-empty"><b>没加载出来</b><button class="mp-btn" data-mp="reone">重试</button></div>`;
  const nav=venMapURL({name:p.name||mpL().noun,suburb:p.suburb,at:[+p.lat,+p.lng]}),wait=p.status==='pending',no=p.status==='rejected';
  return `${mpPh(p,true)}<div class="mp-dh"><b>${esc(mpTitle(p))}</b>${mpOneKind()?'':`<span class="mp-chip">${esc(mpKind(p.kind))}</span>`}${wait?'<span class="mp-chip wait">待审核</span>':no?'<span class="mp-chip wait">没通过</span>':''}${(()=>{const x=[p.suburb,MP.me?'离你 '+mpDist(mpKm(p)):'',...(mpL().brief?mpFacts(p).filter(t=>!mpFacts(p,mpL().brief).includes(t)):[])].filter(Boolean);return x.length?`<small>${x.map(esc).join(' · ')}</small>`:''})()}</div>
  ${mpFxHTML(p)}${no?`<p class="mp-note bad">没通过：${esc(MP_REJECT[p.reject_reason]||'不符合要求')}</p>`:''}
  <div class="mp-acts"><a class="mp-btn p" href="${esc(nav)}" target="_blank" rel="noopener">导航过去</a>${p.status==='verified'?`<button class="mp-btn" data-mp="feel">写感受</button>`:''}</div>
  <h5 class="mp-h">大家的感受${p.feels?` · ${+p.feels}`:''}</h5>
  ${D.posts.length?D.posts.map(x=>mpFeelHTML(x,D.profiles)).join('')+(D.next?'<button class="mp-more" data-mp="more">看更多</button>':''):'<p class="mp-none">还没有感受</p>'}`}
// 详情的四格速览（只有带 brief 的层）：图标 + 值；没人填过的格写「—」，四格都空就不画
const MP_FX_IC={fee:'<circle cx="7" cy="7" r="6"/><path d="M4.5 7.2l1.8 1.8 3.4-3.6"/>',book:'<rect x="1.5" y="2.5" width="11" height="10" rx="2"/><path d="M1.5 6h11M4.5 1v3M9.5 1v3"/>',
  light:'<path d="M7 1.5a4 4 0 0 0-2.4 7.2V10.5h4.8V8.7A4 4 0 0 0 7 1.5zM5 12.8h4"/>',courts:'<path d="M3.2 1.3h7.6L13 12.7H1zM4 1.3 1.9 12.7M10 1.3l2.1 11.4M1.8 4.6h10.4M2.6 9.9h8.8"/>'};
function mpFxHTML(p){const L=mpL();if(!L.brief)return '';const c=L.brief.map(k=>{const a=L.attrs.find(x=>x.k===k);return{k,v:mpAttrTxt(a,p.attrs&&p.attrs[k])}});if(!c.some(x=>x.v))return '';
  return `<div class="mp-fx">${c.map(x=>`<span${x.v?'':' class="no"'}><svg viewBox="0 0 14 14" aria-hidden="true">${MP_FX_IC[x.k]||''}</svg><b>${esc(x.v||'—')}</b></span>`).join('')}</div>`}
const MP_REJECT={dup:'附近已经有这个点了',place:'位置不对',unplayable:'这里没法打球',private:'私人场地，外人进不去',photo:'照片不合适',other:'不符合地图的要求'};
function mpFeelHTML(x,pr){const u=mpUser(pr,x.user_id),ph=(x.photos||[]).find(q=>q.t||q.b);
  return `<button class="mp-feel" data-mp="post" data-id="${esc(x.id)}"><span class="mp-fa">${typeof av==='function'?av(u,'sm'):''}</span><span class="mp-fb"><span class="mp-fn">${esc(u.name||'一位球友')} · ${mpAgo(x.publish_at)}</span>
    <span class="mp-ft">${esc(x.body)}</span><span class="mp-fm">${+x.balls?'🎾 '+(+x.balls):''}${+x.replies?' · '+(+x.replies)+' 条回复':''}</span></span>${ph?`<img class="mp-fp" src="${esc(ph.t||ph.b)}" alt="" loading="lazy">`:''}</button>`}
// ---- 地图（Leaflet + CARTO，和发现页同一套底图）；Leaflet 没到时先只有列表（0455 取到再画） ----
function mpMapDraw(){const el=document.getElementById('mpMap');if(!el)return;if(typeof L==='undefined')return nbqMapLib(el,mpMapDraw);const ps=(MP.data&&MP.data.places)||[],at=mpAt();
  if(!MP.lf){MP.lf=L.map(nbqMapEl(el),{zoomControl:false,attributionControl:false}).setView([CITY.lat,CITY.lng],12);
    const tl=L.tileLayer('https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png?key=cb1_4wk5_1_309fd2f059d35610107a84a1',{maxZoom:19});if(typeof tileRetry==='function')tileRetry(tl);tl.addTo(MP.lf);
    // 12-23 公共球场二期：有些点的位置来自州政府 Vicmap（CC BY 4.0，要署名）；tests/unit/courts_collect.mjs 守着
    L.control.attribution({position:'bottomleft',prefix:false}).addAttribution('© OpenStreetMap © CARTO · Vicmap © State of Victoria').addTo(MP.lf);MP.grp=L.layerGroup().addTo(MP.lf);MP.fit=false}
  MP.grp.clearLayers();const pin=p=>L.marker([+p.lat,+p.lng],{icon:L.divIcon({className:'pinwrap',html:mpPin(p),iconSize:[0,0]})}).on('click',()=>{const a=mpAt();if(a&&!a.no)mpSelect(p.no,true)}).setZIndexOffset(MP.sel===p.no?1e3:0).addTo(MP.grp);   // Leaflet 自己吃掉图钉上的点击，事件要挂在 marker 上
  const dp=at&&at.no&&MP.d.place;if(dp){pin(dp);setTimeout(()=>{MP.lf.invalidateSize();MP.lf.setView([+dp.lat,+dp.lng],15,{animate:false})},30);return}
  ps.forEach(pin);setTimeout(()=>{MP.lf.invalidateSize();if(!MP.fit&&ps.length&&!MP.pick){MP.fit=true;MP.lf.fitBounds(L.latLngBounds(ps.map(p=>[+p.lat,+p.lng])).pad(.2),{animate:false,maxZoom:14})}},30)}
// 卡片横滑：停下时选中中间那张、地图跟过去
function mpCarWire(){const c=document.getElementById('mpCar');if(!c||c._w)return;c._w=1;c.addEventListener('scroll',()=>{clearTimeout(c._t);c._t=setTimeout(()=>{const mid=c.scrollLeft+c.clientWidth/2;let best=null,bd=1e9;
  c.querySelectorAll('.mp-card').forEach(x=>{const d=Math.abs(x.offsetLeft+x.clientWidth/2-mid);if(d<bd){bd=d;best=x}});if(!best)return;if(c._to){if(+best.dataset.no===c._to)c._to=0;return}mpSelect(+best.dataset.no,false)},120)},{passive:true});
  ['pointerdown','touchstart','wheel'].forEach(k=>c.addEventListener(k,()=>{c._to=0},{passive:true}))}   // _to：代码正在把卡片滚过去，机器卡时中途停住也不改选中（#1280）；手一碰就恢复
function mpSelect(no,scroll){MP.sel=no;const p=((MP.data&&MP.data.places)||[]).find(x=>x.no===no);if(!p)return;
  document.querySelectorAll('#mpPage .mp-pin').forEach(x=>x.classList.toggle('sel',+x.dataset.no===no));if(MP.grp)MP.grp.eachLayer(m=>{const e=m.getElement&&m.getElement(),d=e&&e.querySelector('.mp-pin');if(d)m.setZIndexOffset(+d.dataset.no===no?1e3:0)});if(MP.lf)MP.lf.panTo([+p.lat,+p.lng]);
  if(scroll){const el=document.querySelector(`#mpPage .mp-card[data-no="${no}"]`);if(el){const c=document.getElementById('mpCar');if(c&&c.contains(el))c._to=no;el.scrollIntoView({behavior:'smooth',inline:'center',block:'nearest'})}}}
// ---- 地址与进出 ----
function mpGo(no,replace){const h='#/map/'+MP.layer+(no?'/'+no:'');if(replace)try{history.replaceState(null,'',h)}catch(_){location.hash=h}else location.hash=h;mpSync()}
function mpSync(){const pg=document.getElementById('mpPage');if(!pg)return;const at=mpAt(),was=pg.hidden;pg.hidden=!at;document.documentElement.classList.toggle('mp-on',!!at);
  if(!at){MP.pushed=false;MP.pick=null;return}
  mpSetLayer(at.layer);if(was)mpNear();if(was||!MP.data)mpLoad();if(at.no&&MP.d.no!==at.no)mpLoadOne(at.no);else mpDraw()}
function mpDrop(){try{history.replaceState(null,'',location.pathname+location.search+'#/')}catch(_){}mpSync()}
function mpLeave(){if(MP.pick){MP.pick=null;mpDraw();return}const at=mpAt();if(at&&at.no&&!MP.pushed){mpGo(null,true);return}if(MP.pushed)history.back();else mpDrop()}
// 换层：丢掉上一层的列表和详情（两层的编号各自从 1 起），地图重新取景
function mpSetLayer(l){if(!l||!MP_LAYERS[l]||l===MP.layer)return;Object.assign(MP,{layer:l,data:null,sel:null,fit:false,state:'loading'});MP.d.no=null}
function mpOpen(no,layer){mpSetLayer(layer);if(!mpAt())MP.pushed=true;mpGo(no||null)}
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
function mpLocate(){if(!MP.lf||!navigator.geolocation)return;navigator.geolocation.getCurrentPosition(p=>{MP.me={lat:p.coords.latitude,lng:p.coords.longitude};if(MP.lf)MP.lf.setView([MP.me.lat,MP.me.lng],15);mpDraw()},()=>toast('没拿到你的位置'),{timeout:8000,maximumAge:6e4})}
/* 外壳调用：host 挂载点、icon 返回图标。出错不能挡首页。 */
function mpStart(host,icon){if(!NBQ_MAP_ON)return;
  try{mpFromPath();const p=document.createElement('div');p.id='mpPage';p.className='mp-page';p.hidden=true;p.innerHTML=mpPageHTML(icon);host.appendChild(p);
    document.addEventListener('click',e=>{const o=e.target.closest('[data-mp-open]');if(o){e.preventDefault();return mpOpen(+o.dataset.mpOpen||null,o.dataset.mpLayer)}mpClick(e)});
    addEventListener('hashchange',mpSync);mpSync()}catch(e){console.error(e)}}
// 审核结果通知（map_ok / map_no，ADR 0033）：文案 + 点开去那个点（驳回的点只有自己看得到，详情里写原因）
if(typeof nrOpen==='function'){const _mpNo=nrOpen;nrOpen=function(n){if(n&&(n.kind==='map_ok'||n.kind==='map_no')){n.read=true;nrBadge();if(NBQ_MAP_ON&&n.map_no)mpOpen(n.map_no,MP_LAYERS[n.map_layer]?n.map_layer:'wall');return}return _mpNo.apply(this,arguments)};if(NR_PLAT==='mobile')ntfOpen=nrOpen}
if(typeof ntfText==='function'){const _mpNt=ntfText;ntfText=function(n){const nn=n&&(MP_LAYERS[n.map_layer]||MP_LAYERS.wall).noun;return n&&n.kind==='map_ok'?['你标的'+nn+'通过审核了','已经在地图上，点开看看 ›']:n&&n.kind==='map_no'?['你标的'+nn+'这次没通过','点开看原因 ›']:_mpNt.apply(this,arguments)}}
