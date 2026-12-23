/* ===== Club Social Night（ADR 0034 S3，前台方案 2026-12-22）：今晚附近哪几家俱乐部的 social 可以直接去 =====
 * 开关 NBQ_SOCIAL_ON：预览站开、正式站关；单机 localStorage nbq_ff_social=1 开 / =0 关；后台远程熄灭 off_social（同一个键也关掉服务器 social 接口，接口回 403 social_off）。
 * 地址：#/social（列表 / 地图）、#/social/<编号>（一场活动）。进页压一层历史，返回键一层层退；直接打开链接进来的，返回 = 回首页。两端只有外壳不同（0632 手机 / 网页）。
 * 今天在前、这周在后；固定场记在本机（0633）。规则全在 0630（纯函数）。这里用城市时间（cwOf）算 today / now，页面开着每分钟重算一次（只在看得见时），切回前台立刻重算。
 * 数据：GET /api/social?days=7&all=1（不用登录；有定位另带 lat / lng / km=30）——今天起 7 天；入口卡和页面共用这一份，带取到的时间，5 分钟内复用。
 *   GET /api/social/<编号> 取详情（下几次、怎么参加、官网）。演示模式用下面的演示数据，不发请求。出任何错只影响这一页和入口卡，不挡首页。
 * 入口：场边（0069 放 <div data-csn-slot>）、发现页（外壳放）。数据回来或时间变了，snFill() 把所有 slot 重画（场边在 Shadow DOM 里，也一起找）。 */
const NBQ_SOCIAL_ON=nbqFF('NBQ_SOCIAL_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_social');if(v==='1'||v==='0')return v==='1'}catch(_){}return typeof NBQ_ENV!=='undefined'&&NBQ_ENV==='staging'})());
const SN={data:null,at:0,key:'',state:'idle',busy:null,stale:false,view:'list',sel:null,rest:false,pushed:false,lf:null,grp:null,fit:false,tick:null,
  d:{no:null,state:'loading',s:null,v:null}};
const SN_TTL=5*6e4,SN_KM=30;
const snAt=()=>{const m=/^#\/social(?:\/(\d{1,9}))?\/?$/.exec(location.hash||'');return m?{no:m[1]?+m[1]:null}:null};
// 预览站真机看样子：?sndemo=1 用演示数据（测试库的活动还没核对上线时也能看）；正式站不认
const snPrev=k=>(typeof NBQ_ENV==='undefined'||NBQ_ENV!=='prod')&&new RegExp('[?&]'+k+'=').test(location.search||'');
const snReal=()=>typeof NBQ_REAL!=='undefined'&&NBQ_REAL&&typeof NBQ_NET!=='undefined'&&!!NBQ_NET&&!snPrev('sndemo');
const snHere=()=>typeof LOC!=='undefined'&&LOC&&LOC.source&&LOC.source!=='default'&&isFinite(LOC.lat)&&isFinite(LOC.lng);
// 城市时间：today / tomorrow（YYYY-MM-DD）、now（当天第几分钟）。预览站可以用 ?snnow=19:45 看不同时刻（正式站不认）
const SN_WD=['周日','周一','周二','周三','周四','周五','周六'];
const snYmdUTC=u=>u.toISOString().slice(0,10);   // u 是 Date.UTC 造的「日期」，只读 UTC，不碰手机时区
function snClock(){const t=Date.now(),Y=cwOf(t).getFullYear(),Mo=cwOf(t).getMonth(),Dd=cwOf(t).getDate();let now=cwOf(t).getHours()*60+cwOf(t).getMinutes();
  if(typeof NBQ_ENV==='undefined'||NBQ_ENV!=='prod'){const q=/[?&]snnow=(\d{1,2}):(\d{2})/.exec(location.search||'');if(q)now=(+q[1])*60+(+q[2])}
  return{today:snYmdUTC(new Date(Date.UTC(Y,Mo,Dd))),tomorrow:snYmdUTC(new Date(Date.UTC(Y,Mo,Dd+1))),now,wd:SN_WD[cwOf(t).getDay()],md:(Mo+1)+' 月 '+Dd+' 日'}}
const snDay=(ymd,c,x)=>{if(ymd===c.today)return snWord([x||{}]);if(ymd===c.tomorrow)return snWord2([x||{}]);const [y,m,d]=String(ymd).split('-').map(Number);return SN_WD[new Date(Date.UTC(y,m-1,d)).getUTCDay()]+' '+m+' 月 '+d+' 日'};
const snName=v=>v&&(v.short_name||v.name)||'';
const snTitle=x=>x.title_zh||SN_KIND[x.kind]||x.title||'Social';
const snTime=x=>x.start?x.start+(x.end?' – '+x.end:''):'时间看官网';
const snItems=()=>(SN.data&&Array.isArray(SN.data.items))?SN.data.items:[];
// ---- 数据 ----
const snKey=c=>c.today+'|'+(snHere()?(+LOC.lat).toFixed(3)+','+(+LOC.lng).toFixed(3):'city');
function snDemo(c){const v=(id,name,short_name,suburb,lat,lng)=>({id,name,short_name,suburb,lat,lng});
  const M=v('d1','Mentone Tennis Club','Mentone TC','Mentone',-37.9807,145.0646),P=v('d2','Patterson Lakes Tennis Club','Patterson Lakes TC','Patterson Lakes',-38.0702,145.1426),
    G=v('d3','Carlton Gardens Tennis Club','Carlton Gardens TC','Carlton',-37.8034,144.9717),A=v('d4','Albert Park Lawn Tennis Club','Albert Park LTC','Albert Park',-37.8452,144.9685),Y=v('d5','Yamala Park Tennis Club','Yamala Park TC','Frankston South',-38.1655,145.1266);
  const it=(no,venue,date,start,end,km,o)=>Object.assign({no,title:'Social Tennis',title_zh:null,kind:'social',access:'drop_in',visitors:'yes',audience:['all'],level_band:'all',fee_member:5,fee_visitor:10,first_free:false,
    verified_at:c.today,fresh:'fresh',date,start,end,change:null,venue,km},o||{});
  const later=n=>snYmdUTC(new Date(Date.parse(c.today+'T00:00:00Z')+n*864e5));
  return{city:'melb',from:c.today,days:7,items:[it(1,M,c.today,'19:30','21:30',2.1),it(2,P,c.today,'19:00',null,6.2,{fee_visitor:null,fee_member:null}),
    it(3,G,c.today,'19:30','21:30',22,{access:'booking'}),it(4,A,c.today,'17:30','19:30',18,{access:'members',visitors:'no'}),it(5,Y,c.tomorrow,'19:00','22:00',24,{audience:['women']}),it(1,M,later(4),'19:30','21:30',2.1),it(2,P,later(5),'09:00','11:00',6.2)]}}
// 取今天起 7 天；同一个位置、5 分钟内复用；连点 / 换位置只认最后一次
// 旧了没有：成功的 5 分钟内复用；失败 / 熄灭的 1 分钟内不再问（场边、发现页每次重画都会来要，不能每次都发请求）
const snStale=()=>!SN.at||SN.key!==snKey(snClock())||Date.now()-SN.at>(SN.state==='ok'?SN_TTL:6e4);
function snLoad(force){const c=snClock(),key=snKey(c);if(!force&&!snStale())return Promise.resolve();
  if(SN.busy&&SN.busy.key===key)return SN.busy.p;
  const job={key};SN.busy=job;if(!SN.data||SN.key!==key){SN.state='loading';snRedraw()}
  job.p=(async()=>{try{
      if(!snReal()){SN.data=snDemo(c);SN.state='ok';SN.stale=false}
      else{const q={days:7,all:1};if(snHere())Object.assign(q,{lat:(+LOC.lat).toFixed(5),lng:(+LOC.lng).toFixed(5),km:SN_KM});
        const r=await NBQ_NET.get('/api/social',q,{anon:true});if(SN.busy!==job)return;
        if(r&&r.ok&&r.data&&Array.isArray(r.data.items)){SN.data=r.data;SN.state='ok';SN.stale=false}
        else if(r&&r.code==='social_off'){SN.data=null;SN.state='off'}
        else{SN.stale=!!SN.data&&SN.key===key;SN.state=SN.stale?'ok':'fail';if(!SN.stale)SN.data=null}}
      SN.key=key;SN.at=Date.now()}
    catch(e){console.error(e);if(SN.busy===job){SN.at=Date.now();SN.stale=!!SN.data&&SN.key===key;SN.state=SN.stale?'ok':'fail'}}
    finally{if(SN.busy===job){SN.busy=null;snRedraw()}}})();
  return job.p}
async function snLoadOne(no){const D=SN.d;D.no=no;D.state='loading';D.s=null;D.v=null;snDraw();
  try{if(!snReal()){const x=snDemo(snClock()).items.find(i=>i.no===no);D.state=x?'ok':'gone';D.s=x?Object.assign({next:[{date:x.date,start:x.start,end:x.end}],cancelled:[],includes:['lights','balls'],how_to_join:'到了去会所登记、付钱，按到场顺序排双打'},x):null;D.v=x?{website_url:'https://www.tennis.com.au/'}:null;return}
    const r=await NBQ_NET.get('/api/social/'+no,null,{anon:true});if(D.no!==no)return;   // 等的时候换了别的活动：丢掉
    if(r&&r.ok&&r.data&&r.data.session){D.s=r.data.session;D.v=r.data.venue_social||{};D.state='ok'}
    else if(r&&r.code==='social_off')D.state='off';else if(r&&(r.status===404||r.code==='not_found'))D.state='gone';else D.state='fail'}
  catch(e){console.error(e);if(D.no===no)D.state='fail'}
  finally{if(D.no===no)snDraw()}}
// ---- 入口卡（场边、发现共用）：今晚还有能直接去的才有；数字和页面同一个 snSplit ----
const SN_IC='<svg viewBox="0 0 40 40" aria-hidden="true"><path class="m" d="M14 8A6 6 0 1 0 19.6 16.2A5 5 0 0 1 14 8Z"/><circle class="st" cx="27" cy="9" r="1.1"/><circle class="st" cx="32" cy="14.5" r=".8"/><circle class="b" cx="25" cy="27" r="8.5"/><path class="sm" d="M17.6 23.6c3.1 1.3 4.8 4.5 4.1 7.8M32.4 30.4c-3.1-1.3-4.8-4.5-4.1-7.8"/></svg>';
function snEntryHTML(){if(!NBQ_SOCIAL_ON||SN.state==='off')return '';const c=snClock(),e=snMineEntry(c)||snEntry(snItems(),c.today,c.now);if(!e)return '';
  return `<button class="csn-entry" data-csn-open="list"><span class="csn-ic">${SN_IC}</span><span class="csn-et"><b>Club Social Night</b><small>${esc(e.text)}</small></span><svg class="csn-ch" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>`}
// 电脑场边右栏：多列两三场
function snRailHTML(){if(!NBQ_SOCIAL_ON||SN.state==='off')return '';const c=snClock(),go=snSplit(snItems(),c.today,c.now).go;if(!go.length)return '';
  return `<div class="csn-rail"><button class="csn-rh" data-csn-open="list"><span class="csn-ic">${SN_IC}</span><span class="csn-et"><b>Club Social Night</b><small>${snWord(go)}${snHere()?'附近':''}能直接去</small></span></button>${go.slice(0,3).map(x=>`<button class="csn-rr" data-csn-open="${+x.no}"><b>${esc(x.start||'')}</b><span>${esc(snName(x.venue))}</span><small>${esc(snKm(x.km))}</small></button>`).join('')}<button class="csn-rm" data-csn-open="list"><span>看列表和地图</span><span aria-hidden="true">›</span></button></div>`}
const snRoots=()=>{const r=[document],h=document.getElementById('sbHost');if(h&&h.shadowRoot)r.push(h.shadowRoot);return r};
function snFill(){try{snRoots().forEach(r=>r.querySelectorAll('[data-csn-slot]').forEach(s=>{const h=s.dataset.csnSlot==='rail'?snRailHTML():snEntryHTML();if(s._h!==h){s._h=h;s.innerHTML=h}}))}catch(e){console.error(e)}}
// 入口位置调用：先用手上的画，旧了在后台再取
function snSlot(kind){if(!NBQ_SOCIAL_ON)return '';if(!SN.busy&&snStale())setTimeout(()=>snLoad(),0);return `<div class="csn-slot" data-csn-slot="${kind||'entry'}">${kind==='rail'?snRailHTML():snEntryHTML()}</div>`}
// ---- 页面 ----
const snPageHTML=icon=>`<div class="csn-top"><button class="csn-back" data-csn="back" aria-label="返回"><svg><use href="#${icon}"/></svg></button>
  <span class="csn-tt"><b>Club Social Night</b><small>俱乐部活动 · 这周能直接去打的</small></span>
  <div class="seg csn-seg" role="tablist" aria-label="列表或地图"><button role="tab" data-csn="view" data-v="list">列表</button><button role="tab" data-csn="view" data-v="map">地图</button></div></div>
  <div class="csn-body" id="snBody"></div><div class="csn-mapw" id="snMapW" hidden><div class="csn-map" id="snMap"></div><button class="csn-me" data-csn="me" aria-label="回到我的位置"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg></button><div class="csn-mc" id="snMC"></div></div>
  <div class="csn-scrim" data-csn="close"></div><div class="csn-det" id="snDet" role="dialog" aria-label="活动详情" hidden></div>`;
function snRedraw(){snDraw();snFill()}
function snDraw(){const pg=document.getElementById('snPage');if(!pg||pg.hidden)return;const at=snAt();if(!at)return;
  try{const map=SN.view==='map';pg.classList.toggle('detail',!!at.no);pg.classList.toggle('map',map);
    pg.querySelectorAll('.csn-seg [data-v]').forEach(b=>{const on=b.dataset.v===SN.view;b.classList.toggle('on',on);b.setAttribute('aria-selected',on)});
    document.getElementById('snBody').hidden=map;document.getElementById('snMapW').hidden=!map;
    if(map)snMapDraw();else document.getElementById('snBody').innerHTML=snListHTML();
    const det=document.getElementById('snDet');det.hidden=!at.no;if(at.no)det.innerHTML=snDetailHTML()}catch(e){console.error(e)}}
const snCard=(x,c)=>{const tag=snTag(x,c.now);
  return `<button class="csn-card" data-csn="open" data-no="${+x.no}"><span class="csn-t"><b>${esc(x.start||'—')}</b><small>${esc(x.start?(x.end?'到 '+x.end:'结束未写'):'时间看官网')}</small></span>
    <span class="csn-m"><span class="csn-n"><b>${esc(snName(x.venue))}</b><small>${esc(snKm(x.km))}</small></span><span class="csn-s">${esc([x.venue&&x.venue.suburb,snTitle(x)].filter(Boolean).join(' · '))}</span>
    <span class="csn-chips"><i class="go">直接去</i><i>${esc(snFee(x))}</i>${tag?`<i class="hot">${esc(tag)}</i>`:''}${x.change==='moved'?'<i class="amb">今天改时间</i>':x.change==='extra'?'<i class="amb">今天加场</i>':''}</span></span></button>`};
const snRow=x=>`<button class="csn-row" data-csn="open" data-no="${+x.no}"><b>${esc(x.start||'—')}</b><span><span>${esc(snName(x.venue))} <small>${esc(snKm(x.km))}</small></span><small class="gate">${esc(snGate(x))}</small></span></button>`;
function snListHTML(){const c=snClock();
  const sp=SN.state==='ok'?snSplit(snItems(),c.today,c.now):{go:[],rest:[]},word=snWord(sp.go);
  let h=`<p class="csn-k">${word} · ${esc(c.wd)} ${esc(c.md)}</p>`+(!snReal()?'<p class="csn-stale">演示数据，不是真的活动</p>':'');
  const where=snHere()?`<p class="csn-loc">${esc(LOC.label||'你')}附近 ${SN_KM} 公里</p>`:`<p class="csn-loc">全${esc(CITY.zh||'')} · <button class="csn-link" data-csn="geo">打开定位，看离你多远</button></p>`;
  if(SN.state==='loading'||SN.state==='idle')return h+'<h1 class="csn-h">正在找…</h1>'+where+'<div class="csn-skel" aria-busy="true"><i></i><i></i></div>';
  if(SN.state==='off')return h+'<div class="csn-empty"><b>Club Social Night 暂时关闭了</b><span>过一会儿再来看看</span></div>';
  if(SN.state==='fail')return h+`<div class="csn-empty"><b>${typeof navigator!=='undefined'&&navigator.onLine===false?'没有网络':'没加载出来'}</b><button class="csn-btn" data-csn="reload">重试</button></div>`;
  const {go,rest}=sp;
  h+=snMineHTML(c);
  h+=`<h1 class="csn-h">${go.length?snClubs(go)+' 家俱乐部能直接去':'今晚附近没有能直接去的了'}</h1>`+where;
  if(SN.stale)h+='<p class="csn-stale">没连上网络，显示的是刚才的内容</p>';
  if(go.length)h+=`<div class="csn-list">${go.map(x=>snCard(x,c)).join('')}</div>`;
  else if(!snWeek(snItems(),c.today).length)h+='<div class="csn-empty sm"><span>俱乐部的 social 多在周二到周四晚上</span></div>';   // 有下几天的，下面「这周还有」直接列出来
  if(rest.length)h+=`<button class="csn-more" data-csn="rest" aria-expanded="${SN.rest}"><span>${SN.rest?'收起':'还有 '+rest.length+' 场要报名、只给会员或时间没写'}</span><span aria-hidden="true">${SN.rest?'︿':'›'}</span></button>`+(SN.rest?`<div class="csn-list rest">${rest.map(snRow).join('')}</div>`:'');
  return h+snWeekHTML(c)+'<p class="csn-foot">只列还没结束的。每家都标了核对日期，非官方整理，以俱乐部为准。</p>'}
// ---- 地图（Leaflet + CARTO，和网球墙地图同一套底图）；没有 Leaflet 时退回列表 ----
function snMapDraw(){const el=document.getElementById('snMap'),c=snClock();if(!el)return;
  if(typeof L==='undefined'){SN.view='list';return snDraw()}
  if(!SN.lf){SN.lf=L.map(el,{zoomControl:false,attributionControl:false}).setView([CITY.lat,CITY.lng],11);
    const tl=L.tileLayer('https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png?key=cb1_4wk5_1_309fd2f059d35610107a84a1',{maxZoom:19});if(typeof tileRetry==='function')tileRetry(tl);tl.addTo(SN.lf);
    L.control.attribution({position:'bottomleft',prefix:false}).addAttribution('© OpenStreetMap © CARTO').addTo(SN.lf);SN.grp=L.layerGroup().addTo(SN.lf);SN.fit=false}
  const {go,rest}=snSplit(snItems(),c.today,c.now),pins=snPins(go.concat(rest)).filter(p=>isFinite(p.venue.lat)&&isFinite(p.venue.lng));
  if(SN.sel&&!pins.some(p=>p.key===SN.sel))SN.sel=null;if(!SN.sel&&pins.length)SN.sel=pins[0].key;
  SN.grp.clearLayers();
  if(snHere())L.marker([+LOC.lat,+LOC.lng],{interactive:false,icon:L.divIcon({className:'pinwrap',html:'<i class="csn-you"></i>',iconSize:[0,0]})}).addTo(SN.grp);
  pins.forEach(p=>L.marker([+p.venue.lat,+p.venue.lng],{icon:L.divIcon({className:'pinwrap',html:`<div class="csn-pin${p.go?' go':''}${p.key===SN.sel?' sel':''}">${esc(p.start||'—')}${p.xs.length>1?`<small>${p.xs.length} 场</small>`:''}</div>`,iconSize:[0,0]})})
    .on('click',()=>{SN.sel=p.key;snMapDraw()}).setZIndexOffset(p.key===SN.sel?1e3:p.go?500:0).addTo(SN.grp));   // Leaflet 自己吃掉图钉上的点击，事件挂在 marker 上
  const sp=pins.find(p=>p.key===SN.sel),mc=document.getElementById('snMC');
  mc.innerHTML=sp?snMapCard(sp.xs[0],c):`<div class="csn-mce"><b>${go.length?'':'今晚附近没有能直接去的了'}</b>${(()=>{const nx=snNext(snItems(),c.tomorrow);return nx.length?`<span>下一场：${snWord2(nx)} ${nx.map(x=>esc(x.start||'')+' '+esc(snName(x.venue))).join('、')}</span>`:''})()}</div>`;
  setTimeout(()=>{if(!SN.lf)return;SN.lf.invalidateSize();if(!SN.fit){const pts=pins.map(p=>[+p.venue.lat,+p.venue.lng]);if(snHere())pts.push([+LOC.lat,+LOC.lng]);
    SN.panned=sp?sp.key:null;if(pts.length>1){SN.fit=true;SN.lf.fitBounds(L.latLngBounds(pts).pad(.25),{animate:false,maxZoom:13})}else if(pts.length===1){SN.fit=true;SN.lf.setView(pts[0],13,{animate:false})}}
    else if(sp&&SN.panned!==sp.key){SN.panned=sp.key;SN.lf.panTo([+sp.venue.lat,+sp.venue.lng])}},30)}
const snMapCard=(x,c)=>{const g=snShown(x),tag=snTag(x,c.now);
  return `<button class="csn-card mc" data-csn="open" data-no="${+x.no}"><span class="csn-t"><b>${esc(x.start||'—')}</b><small>${esc(x.end?'到 '+x.end:'')}</small></span>
    <span class="csn-m"><span class="csn-n"><b>${esc(snName(x.venue))}</b><small>${esc(snKm(x.km))}</small></span><span class="csn-g${g==='go'?' go':''}">${esc(tag||snGate(x))}</span><span class="csn-s">${esc(g==='go'?snFee(x):(x.venue&&x.venue.suburb)||'')}</span></span></button>`};
// ---- 详情：手机整页、电脑右边滑出 ----
function snDetailHTML(){const D=SN.d,c=snClock(),x0=snItems().find(i=>i.no===D.no&&i.date===c.today)||snItems().find(i=>i.no===D.no);
  const close=`<div class="csn-dt"><button class="csn-x" data-csn="close" aria-label="关闭"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>`;
  if(D.state==='off')return close+'<div class="csn-empty"><b>Club Social Night 暂时关闭了</b></div>';
  if(D.state==='gone')return close+'<div class="csn-empty"><b>这场活动不在了</b><span>可能停办了，或者还在核对</span><button class="csn-btn" data-csn="close">看看别的</button>'+(snMine()[D.no]?'<button class="csn-btn" data-csn="unfix">从我这里移掉</button>':'')+'</div>';
  if(D.state==='fail'&&!x0)return close+'<div class="csn-empty"><b>没加载出来</b><button class="csn-btn" data-csn="reone">重试</button></div>';
  const x=Object.assign({},x0||{},D.s||{});if(!x.venue)return close+'<div class="csn-skel big" aria-busy="true"><i></i><i></i></div>';
  const v=x.venue||{},P=D.v||{},g=snShown(x),site=[x.join_url,P.social_url,P.website_url].find(u=>typeof u==='string'&&/^https:\/\//.test(u))||'',
    nav=typeof venMapURL==='function'&&isFinite(v.lat)&&isFinite(v.lng)?venMapURL({name:v.name||snName(v),suburb:v.suburb,at:[+v.lat,+v.lng]}):'',
    next=(Array.isArray(x.next)?x.next:[]),cx=(Array.isArray(x.cancelled)?x.cancelled:[]),offToday=cx.some(k=>k.date===c.today);
  // 时间块：今晚这场还没结束 / 已经结束 / 今晚取消了 / 下一次
  const tonight=x0&&x0.date===c.today?x0:null,ph=tonight?snPhase(tonight,c.now):null,up=next.find(n=>n.date>c.today||(n.date===c.today&&!offToday&&snPhase(n,c.now)!=='over'));
  const nowT=!tonight&&next.find(n=>n.date===c.today&&!offToday&&snPhase(n,c.now)!=='over');   // 直接打开详情、列表里没有这条（分享链接）：今天这一场还没结束
  const tw=snWord([tonight||nowT||x]),when=offToday?{k:tw,t:tw+'取消了',s:up?'下一次：'+snDay(up.date,c,up)+' '+snTime(up):''}:tonight&&ph!=='over'?{k:tw,t:snTime(tonight),s:snTag(tonight,c.now)||snGate(x)}
    :tonight?{k:tw,t:tw+'这场已结束',s:up?'下一次：'+snDay(up.date,c,up)+' '+snTime(up):''}:nowT?{k:tw,t:snTime(nowT),s:snTag(nowT,c.now)||snGate(x)}:up?{k:snDay(up.date,c,up),t:snTime(up),s:snGate(x)}:{k:'',t:'接下来两个月官网没写日期',s:''};
  const fee=[x.first_free?'第一次免费':'',x.fee_visitor!=null&&x.fee_visitor!==''?(+x.fee_visitor?'非会员 $'+(+x.fee_visitor):'非会员免费'):'',x.fee_member!=null&&x.fee_member!==''?'会员 $'+(+x.fee_member):''].filter(Boolean),
    aud=(Array.isArray(x.audience)?x.audience:[]).map(a=>SN_AUD[a]).filter(Boolean).join('、'),inc=(Array.isArray(x.includes)?x.includes:[]).map(i=>SN_INC[i]).filter(Boolean),
    tips=[x.how_to_join,x.trial_note,x.fee_note,inc.length?'含'+inc.join('、'):'',x.bring?'带上：'+x.bring:''].filter(t=>typeof t==='string'&&t),
    ago=x.verified_at?nbqAgo(x.verified_at):'',chk=ago?ago+'核对':'';
  return close+`<div class="csn-dsc"><div class="csn-dh"><h2>${esc(snName(v))}</h2><p>${esc([v.name&&v.name!==snName(v)?v.name:'',v.suburb,snKm(x.km)].filter(Boolean).join(' · '))}</p></div>
  <div class="csn-when g-${g}"><small>${esc([when.k,snTitle(x)].filter(Boolean).join(' · '))}</small><b>${esc(when.t)}</b>${when.s?`<span>${esc(when.s)}</span>`:''}</div>
  ${x.fresh==='aging'?'<p class="csn-note">上次核对有一阵子了，可能有变，出发前看一眼官网</p>':''}${x.status==='paused'?'<p class="csn-note">这场活动暂停了</p>':x.status==='seasonal_off'?'<p class="csn-note">这个季节不办</p>':''}
  <div class="csn-fx"><span><small>费用</small><b>${esc(fee[0]||'官网没写')}</b>${fee[1]?`<small>${esc(fee[1])}</small>`:''}</span><span><small>水平</small><b>${esc(SN_LEVEL[x.level_band]||'官网没写')}</b>${aud?`<small>${esc(aud)}</small>`:''}</span><span><small>非会员</small><b>${esc(SN_VIS[x.visitors]||'官网没写')}</b></span></div>
  ${tips.length?`<h3 class="csn-h3">第一次去</h3><ol class="csn-tips">${tips.map(t=>`<li>${esc(t)}</li>`).join('')}</ol>`:''}
  ${next.length?`<h3 class="csn-h3">接下来</h3><ul class="csn-next">${next.slice(0,3).map(n=>`<li><span>${esc(snDay(n.date,c,n))}</span><span>${esc(snTime(n))}${n.change==='moved'?' · 改时间':n.change==='extra'?' · 加场':''}</span></li>`).join('')}</ul>`:''}
  ${cx.length?`<ul class="csn-cx">${cx.slice(0,3).map(k=>`<li>${esc(snDay(k.date,c,x))} 停一次${k.note?'：'+esc(k.note):''}</li>`).join('')}</ul>`:''}
  <p class="csn-src">${esc([chk,'来源：俱乐部官网','非官方整理，以俱乐部为准'].filter(Boolean).join(' · '))}</p></div>
  ${snDetActs(x,c,tonight,nowT,up)}<div class="csn-acts">${site?`<a class="csn-btn" href="${esc(site)}" target="_blank" rel="noopener noreferrer">去官网看看</a>`:''}${nav?`<a class="csn-btn p" href="${esc(nav)}" target="_blank" rel="noopener">导航过去</a>`:''}</div>`}
// ---- 地址与进出 ----
function snGo(no,replace){const h='#/social'+(no?'/'+no:'');if(replace)try{history.replaceState(null,'',h)}catch(_){location.hash=h}else location.hash=h;snSync()}
function snSync(){const pg=document.getElementById('snPage');if(!pg)return;const at=snAt(),was=pg.hidden;pg.hidden=!at;document.documentElement.classList.toggle('csn-on',!!at);
  if(!at){SN.pushed=false;return}
  if(was){const b=document.getElementById('snBody');if(b)b.scrollTop=0}
  snLoad();if(at.no&&SN.d.no!==at.no)snLoadOne(at.no);else snDraw()}
function snDrop(){try{history.replaceState(null,'',location.pathname+location.search+'#/')}catch(_){}snSync()}
// 返回：详情 → 列表 → 来源页。直接打开详情链接进来的：先回列表
function snLeave(){const at=snAt();if(at&&at.no){if(SN.dPushed){SN.dPushed=false;history.back()}else snGo(null,true);return}if(SN.pushed)history.back();else snDrop()}
function snOpen(no){if(!NBQ_SOCIAL_ON)return;if(!snAt())SN.pushed=true;SN.dPushed=false;snGo(null);if(no){SN.dPushed=true;snGo(no)}}
// 每分钟：入口卡和页面里「多久后开始 / 进行中 / 结束」跟着变。只在标签页在前台时；内容没变就不重画（详情读到一半不跳顶、地图拖开不被拉回）
const snSig=()=>{const c=snClock();if(SN.state!=='ok')return SN.state;const {go,rest}=snSplit(snItems(),c.today,c.now);const a=snAsk(snMine(),c.today,c.now);return [c.today,a?'ask'+a.no:'',...go.map(x=>x.no+snTag(x,c.now)),'|',...rest.map(x=>x.no+snTag(x,c.now))].join(',')};
function snMinute(){if(document.hidden)return;const g=snSig();if(g===SN.sig)return;SN.sig=g;snFill();if(!snAt())return;
  const b=document.getElementById('snBody'),d=document.querySelector('#snDet .csn-dsc'),bt=b?b.scrollTop:0,dt=d?d.scrollTop:0;snDraw();
  const d2=document.querySelector('#snDet .csn-dsc');if(b)b.scrollTop=bt;if(d2)d2.scrollTop=dt}
function snTick(){if(!SN.tick)SN.tick=setInterval(snMinute,6e4)}
function snVis(){if(document.hidden)return;SN.sig=null;snFill();if(snAt()){snLoad();snDraw()}}
// 场边在 Shadow DOM 里，点击到 document 时 target 已换成宿主，要从 composedPath 里找入口
function snClick(e){const o=(e.composedPath?e.composedPath():[e.target]).find(n=>n&&n.dataset&&n.dataset.csnOpen);if(o){e.preventDefault();return snOpen(o.dataset.csnOpen==='list'?null:+o.dataset.csnOpen||null)}
  const b=e.target.closest('[data-csn]');if(!b||!b.closest('#snPage'))return;const k=b.dataset.csn;
  if(k==='back'||k==='close')return snLeave();if(k==='reload')return snLoad(true);if(k==='reone')return snLoadOne(SN.d.no);
  if(k==='open'){SN.dPushed=true;return snGo(+b.dataset.no)}
  if(k==='view'){if(SN.view===b.dataset.v)return;SN.view=b.dataset.v==='map'?'map':'list';SN.fit=false;return snDraw()}
  if(k==='rest'){SN.rest=!SN.rest;return snDraw()}
  if(k==='me'){if(SN.lf&&snHere())SN.lf.setView([+LOC.lat,+LOC.lng],12);else snGeo();return}
  if(k==='geo')return snGeo();
  snMineClick(k,b)}
// 定位：用现有的位置流程（openLocSheet：使用我的位置 / 手动选择），回来后按新位置重取
function snGeo(){if(typeof openLocSheet==='function')openLocSheet();else if(typeof requestLocation==='function')requestLocation()}   // 手机：位置弹层（使用我的位置 / 手动选）；网页：直接定位
// 位置变了（定位 / 手选区都走 setLoc）：作废缓存、按新位置重取。照埋点 0400 的做法包一层，调用方都按全局名调，没有事先存的旧引用
function snLocWatch(){if(typeof setLoc!=='function')return;const o=setLoc;setLoc=function(){const r=o.apply(this,arguments);try{SN.fit=false;SN.at=0;if(snAt()||SN.data)snLoad(true)}catch(e){console.error(e)}return r}}
function snKey2(e){if(e.key==='Escape'&&snAt()&&snAt().no&&!document.querySelector('.mbg.on,.sheet.on'))snLeave()}
/* 外壳调用：host 挂载点、icon 返回图标。出错不能挡首页。 */
function snStart(host,icon){if(!NBQ_SOCIAL_ON)return;
  try{const p=document.createElement('div');p.id='snPage';p.className='csn-page';p.hidden=true;p.innerHTML=snPageHTML(icon);host.appendChild(p);
    document.addEventListener('click',snClick);addEventListener('hashchange',snSync);document.addEventListener('visibilitychange',snVis);document.addEventListener('keydown',snKey2);snLocWatch();snOutWatch();snTick();snSync()}catch(e){console.error(e)}}
