/* ===== Club Social Night（ADR 0034 S3，前台方案 2026-12-22）：今晚附近哪几家俱乐部的 social 可以直接去 =====
 * 开关 NBQ_SOCIAL_ON：预览站开、正式站关；单机 localStorage nbq_ff_social=1 开 / =0 关；后台远程熄灭 off_social（同一个键也关掉服务器 social 接口，接口回 403 social_off）。
 * 地址：#/social（列表 / 地图）、#/social/<编号>（一场活动）。进页压一层历史，返回键一层层退；直接打开链接进来的，返回 = 回首页。两端只有外壳不同（0632 手机 / 网页）。
 * 今天在前、这周在后；固定场记在本机（0633）。规则全在 0630（纯函数）。这里用城市时间（cwOf）算 today / now，页面开着每分钟重算一次（只在看得见时），切回前台立刻重算。
 * 数据：GET /api/social?days=7&all=1（不用登录；有定位另带 lat / lng / km=30）——今天起 7 天；入口卡和页面共用这一份，带取到的时间，5 分钟内复用。
 *   GET /api/social/<编号> 取详情（下几次、怎么参加、官网）。演示模式用下面的演示数据，不发请求。出任何错只影响这一页和入口卡，不挡首页。
 * 入口：发现页按天列表（外壳放 <div data-csn-slot>）。数据回来或时间变了，snFill() 把所有 slot 重画。 */
const NBQ_SOCIAL_ON=nbqFF('NBQ_SOCIAL_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_social');if(v==='1'||v==='0')return v==='1'}catch(_){}return typeof NBQ_ENV!=='undefined'&&NBQ_ENV==='staging'})());
const SN={data:null,at:0,key:'',state:'idle',busy:null,stale:false,view:'list',sel:null,pushed:false,lf:null,grp:null,fit:false,tick:null,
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
const snTime=x=>x.start||'时间待定';
const snItems=()=>(SN.data&&Array.isArray(SN.data.items))?SN.data.items:[];
// ---- 数据 ----
const snKey=c=>c.today+'|'+(snHere()?(+LOC.lat).toFixed(3)+','+(+LOC.lng).toFixed(3):'city');
function snDemo(c){const v=(id,name,short_name,suburb,lat,lng)=>({id,name,short_name,suburb,lat,lng,surfaces:['synthetic'],courts:6,lights:true});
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
  try{if(!snReal()){const x=snDemo(snClock()).items.find(i=>i.no===no);D.state=x?'ok':'gone';D.s=x?Object.assign({next:[{date:x.date,start:x.start,end:x.end}],cancelled:[],format:'doubles',bring:'球拍、网球鞋',includes:['lights','balls'],how_to_join:'到了去会所登记、付钱，按到场顺序排双打'},x):null;D.v=x?{website_url:'https://www.tennis.com.au/'}:null;return}
    const r=await NBQ_NET.get('/api/social/'+no,null,{anon:true});if(D.no!==no)return;   // 等的时候换了别的活动：丢掉
    if(r&&r.ok&&r.data&&r.data.session){D.s=r.data.session;D.v=r.data.venue_social||{};D.state='ok'}
    else if(r&&r.code==='social_off')D.state='off';else if(r&&(r.status===404||r.code==='not_found'))D.state='gone';else D.state='fail'}
  catch(e){console.error(e);if(D.no===no)D.state='fail'}
  finally{if(D.no===no)snDraw()}}
// ---- 入口（发现页按天列表里的一行，12-23 所有者定 A）：收起是「几家 · 几点起」，点开列出当天各场；当天没球局直接展开。数字和页面同一个 snDays ----
const SN_IC='<svg viewBox="0 0 40 40" aria-hidden="true"><path class="m" d="M14 8A6 6 0 1 0 19.6 16.2A5 5 0 0 1 14 8Z"/><circle class="st" cx="27" cy="9" r="1.1"/><circle class="st" cx="32" cy="14.5" r=".8"/><circle class="b" cx="25" cy="27" r="8.5"/><path class="sm" d="M17.6 23.6c3.1 1.3 4.8 4.5 4.1 7.8M32.4 30.4c-3.1-1.3-4.8-4.5-4.1-7.8"/></svg>';
const snDateAt=(c,off)=>snYmdUTC(new Date(Date.parse(c.today+'T00:00:00Z')+off*864e5));
// kind：day = 手机按天列表（网页这几天都没球局时也用），cell = 网页日程格子
function snDayHTML(kind,off,empty){if(!NBQ_SOCIAL_ON||SN.state==='off')return '';const c=snClock(),date=snDateAt(c,off),d=snDays(snItems(),c.today,c.now).find(x=>x.date===date);if(!d)return '';
  const cell=kind==='cell',key=off+'-csn',open=empty||UI.exp.has(key),mine=snFixed(snMine(),snItems(),c.today,c.now).find(f=>f.next&&f.next.date===date),
    text=mine?'收藏的 '+(mine.next.start||'')+' '+snName(mine.next.venue):snLine(d.xs,date===c.today?c.now:null),
    head=`<button class="csn-entry" ${empty?'data-csn-open="list"':`data-exp="${key}" aria-expanded="${open}"`}>${cell?'':`<span class="csn-ic">${SN_IC}</span>`}<span class="csn-et"><b>${cell?'Social Night':'Club Social Night'}</b><small>${esc(text)}</small></span><svg class="csn-ch" viewBox="0 0 24 24" aria-hidden="true"><path d="${empty?'M9 6l6 6-6 6':open?'M6 15l6-6 6 6':'M6 9l6 6 6-6'}"/></svg></button>`;
  if(!open)return head;
  if(cell)return head+d.xs.map(x=>`<button class="csn-mini" data-csn-open="${+x.no}"><b>${esc(x.start||'')}</b> ${esc(snName(x.venue))}</button>`).join('');
  return head+`<div class="csn-list">${d.xs.map(x=>snRow(x,c,{open:true})).join('')}</div>${empty?'':'<button class="csn-link" data-csn-open="list">列表和地图 ›</button>'}`}
function snFill(){try{document.querySelectorAll('[data-csn-slot]').forEach(s=>{const h=snDayHTML(s.dataset.csnSlot,+s.dataset.off,s.dataset.empty==='1');if(s._h!==h){s._h=h;s.innerHTML=h}})}catch(e){console.error(e)}}
// 入口位置调用：先用手上的画，旧了在后台再取
function snSlot(kind,off,empty){if(!NBQ_SOCIAL_ON)return '';if(!SN.busy&&snStale())setTimeout(()=>snLoad(),0);return `<div class="csn-slot${kind==='cell'?' csn-cell':''}" data-csn-slot="${kind}" data-off="${+off}" data-empty="${empty?1:0}">${snDayHTML(kind,+off,empty)}</div>`}
// ---- 页面 ----
const snPageHTML=icon=>`<div class="csn-top"><button class="csn-back" data-csn="back" aria-label="返回"><svg><use href="#${icon}"/></svg></button>
  <div class="seg csn-seg" role="tablist" aria-label="列表或地图"><button role="tab" data-csn="view" data-v="list">列表</button><button role="tab" data-csn="view" data-v="map">地图</button></div></div>
  <h1 class="csn-title">附近的 Club Social Night</h1>
  <div class="csn-body" id="snBody"></div><div class="csn-mapw" id="snMapW" hidden><div class="csn-map" id="snMap"></div><button class="csn-me" data-csn="me" aria-label="回到我的位置"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg></button><div class="csn-mc" id="snMC"></div></div>
  <div class="csn-scrim" data-csn="close"></div><div class="csn-det" id="snDet" role="dialog" aria-label="活动详情" hidden></div>`;
function snRedraw(){snDraw();snFill()}
function snDraw(){const pg=document.getElementById('snPage');if(!pg||pg.hidden)return;const at=snAt();if(!at)return;
  try{const map=SN.view==='map';pg.classList.toggle('detail',!!at.no);pg.classList.toggle('map',map);
    pg.querySelectorAll('.csn-seg [data-v]').forEach(b=>{const on=b.dataset.v===SN.view;b.classList.toggle('on',on);b.setAttribute('aria-selected',on)});
    document.getElementById('snBody').hidden=map;document.getElementById('snMapW').hidden=!map;
    if(map)snMapDraw();else document.getElementById('snBody').innerHTML=snListHTML();
    const det=document.getElementById('snDet');det.hidden=!at.no;if(at.no)det.innerHTML=snDetailHTML()}catch(e){console.error(e)}}
// 一场一行（列表、固定场、地图底卡共用）：开始时间 · 俱乐部 · 费用；第二行是状态 / 距离 / 例外标签
function snRow(x,c,o){const v=x.venue||{},name=snName(v),now=x.date===c.today?snTag(x,c.now):'',need=snGroup(x)!=='go',
  place=[v.suburb&&!name.includes(v.suburb)?v.suburb:'',snKm(x.km),x.kind&&x.kind!=='social'?SN_KIND[x.kind]:''].filter(Boolean).join(' · '),
  tags=[...snTags(x).map(t=>`<i>${esc(t)}</i>`),x.change==='moved'?'<i class="amb">改时间</i>':x.change==='extra'?'<i class="amb">加场</i>':''].join('');
  return `<button class="csn-row${need?' need':''}" ${o&&o.open?`data-csn-open="${+x.no}"`:`data-csn="open" data-no="${+x.no}"`}><b class="csn-t">${esc(x.start||'—')}</b><span class="csn-m"><span class="csn-n"><b>${esc(name)}</b><small>${esc(snGroup(x)==='no'||(need&&x.fee_visitor==null)?'':snFee(x))}</small></span>
    ${now||place?`<span class="csn-s">${now?`<em>${esc(now)}</em>`:''}${esc((now&&place?' · ':'')+place)}</span>`:''}${o&&o.note?`<span class="csn-s">${esc(o.note)}</span>`:''}${tags?`<span class="csn-chips">${tags}</span>`:''}</span></button>`}
function snListHTML(){const c=snClock();
  let h=!snReal()?'<p class="csn-stale">演示数据</p>':'';
  if(SN.state==='loading'||SN.state==='idle')return h+'<div class="csn-skel" aria-busy="true"><i></i><i></i></div>';
  if(SN.state==='off')return h+'<div class="csn-empty"><b>暂时关闭了</b></div>';
  if(SN.state==='fail')return h+`<div class="csn-empty"><b>${typeof navigator!=='undefined'&&navigator.onLine===false?'没有网络':'没加载出来'}</b><button class="csn-btn" data-csn="reload">重试</button></div>`;
  h+=snMineHTML(c);
  if(SN.stale)h+='<p class="csn-stale">网络不好，这是刚才的内容</p>';
  const days=snDays(snItems(),c.today,c.now);
  if(!days.length)return h+'<div class="csn-empty"><b>这几天暂时没有</b></div>';
  h+=days.map(d=>`<h3 class="csn-day">${esc(snDayHead(d,c))}</h3><div class="csn-list" data-sndate="${d.date}">${d.xs.map(x=>snRow(x,c)).join('')}</div>`).join('');
  return h+`<p class="csn-foot">${snHere()?'':'<button class="csn-link" data-csn="geo">打开定位看距离</button>'}<span>以俱乐部公布为准</span></p>`}
// 天的标题：今晚 / 明天 / 周日 12 月 27 日
const snDayHead=(d,c)=>d.date===c.today?snWord(d.xs):d.date===c.tomorrow?snWord2(d.xs):snDay(d.date,c,d.xs[0]);
// ---- 地图（Leaflet + CARTO，和网球墙地图同一套底图）；没有 Leaflet 时退回列表 ----
function snMapDraw(){const el=document.getElementById('snMap'),c=snClock();if(!el)return;
  if(typeof L==='undefined'){SN.view='list';return snDraw()}
  if(!SN.lf){SN.lf=L.map(el,{zoomControl:false,attributionControl:false}).setView([CITY.lat,CITY.lng],11);
    const tl=L.tileLayer('https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png?key=cb1_4wk5_1_309fd2f059d35610107a84a1',{maxZoom:19});if(typeof tileRetry==='function')tileRetry(tl);tl.addTo(SN.lf);
    L.control.attribution({position:'topleft',prefix:false}).addAttribution('© OpenStreetMap © CARTO').addTo(SN.lf);SN.grp=L.layerGroup().addTo(SN.lf);SN.lf.on('zoomend',snPinLayout);SN.fit=false}
  // 画的是列表里的第一天（今天还有就是今天，没有了就是最近有的那天），和列表同一个 snDays；底部卡片和图钉一一对应
  const day=SN.state==='ok'?snDays(snItems(),c.today,c.now)[0]:null,pins=day?snPins(day.xs).filter(p=>isFinite(p.venue.lat)&&isFinite(p.venue.lng)):[];   // 顺序同列表：默认选中的是最早能去的那家，不是限会员的
  if(!pins.some(p=>p.key===SN.sel))SN.sel=pins.length?pins[0].key:null;
  SN.grp.clearLayers();SN.pins=pins;
  if(snHere())L.marker([+LOC.lat,+LOC.lng],{interactive:false,icon:L.divIcon({className:'pinwrap',html:'<i class="csn-you"></i>',iconSize:[0,0]})}).addTo(SN.grp);
  pins.forEach(p=>{p.m=L.marker([+p.venue.lat,+p.venue.lng],{title:snName(p.venue)+' '+p.start,icon:L.divIcon({className:'pinwrap',html:`<div class="csn-pin${p.go?' go':''}${p.key===SN.sel?' sel':''}"><b>${esc(snPinName(p.venue))}</b><span>${esc(p.start)}${p.xs.length>1?' +'+(p.xs.length-1):''}</span></div>`,iconSize:[0,0]})})
    .on('click',()=>snMapSel(p.key,true)).addTo(SN.grp)});   // Leaflet 自己吃掉图钉上的点击，事件挂在 marker 上
  snMapCards(day,c);
  setTimeout(()=>{if(!SN.lf)return;SN.lf.invalidateSize();const pad=snMapPad();
    if(!SN.fit){const pts=pins.map(p=>[+p.venue.lat,+p.venue.lng]);if(snHere())pts.push([+LOC.lat,+LOC.lng]);
      SN.panned=SN.sel;if(pts.length>1){SN.fit=true;SN.lf.fitBounds(L.latLngBounds(pts),Object.assign({animate:false,maxZoom:13},pad))}else if(pts.length===1){SN.fit=true;SN.lf.setView(pts[0],13,{animate:false})}}
    else snMapPan();
    snPinLayout()},30)}
// 图钉上的名字：去掉结尾的 TC / Tennis Club，省地方
const snPinName=v=>snName(v).replace(/\s+(Lawn\s+)?(L?TC|Tennis Club)( Inc(orporated)?)?$/i,'');
// 底部卡片：一家一张，横着滑（电脑上是左下角一列）。还没有可画的：按状态说一句
function snMapCards(day,c){const mc=document.getElementById('snMC'),pins=SN.pins;if(!mc)return;
  if(!pins.length){const s=SN.state;mc.innerHTML=s==='loading'||s==='idle'?'<div class="csn-mce csn-skel" aria-busy="true"><i></i></div>':`<div class="csn-mce"><b>${s==='off'?'暂时关闭了':s==='fail'?'没加载出来':day?'这几场没有位置，看列表':'这几天暂时没有'}</b>${s==='fail'?'<button class="csn-link" data-csn="reload">重试</button>':''}</div>`;return}
  mc.innerHTML=(day.date===c.today?'':`<p class="csn-mday">${esc('今天没有了 · 下面是'+snDayHead(day,c))}</p>`)+`<div class="csn-strip">${pins.map(p=>`<div class="csn-card" data-key="${esc(p.key)}">${snRow(p.xs[0],c,p.xs.length>1?{note:'这天还有 '+(p.xs.length-1)+' 场'}:null)}</div>`).join('')}</div>`;
  const st=mc.querySelector('.csn-strip');snStripTo(st);
  st.addEventListener('scroll',()=>{clearTimeout(SN.st);SN.st=setTimeout(()=>{if(st.scrollWidth<=st.clientWidth+4)return;   // 竖排（电脑）滚动不改选中
    const mid=st.getBoundingClientRect().left+st.clientWidth/2,d=e=>{const r=e.getBoundingClientRect();return Math.abs(r.left+r.width/2-mid)},near=Array.from(st.children).sort((a,b)=>d(a)-d(b))[0];
    if(near&&near.dataset.key!==SN.sel)snMapSel(near.dataset.key,false)},120)},{passive:true})}
function snStripTo(st){const el=st&&Array.from(st.children).find(e=>e.dataset.key===SN.sel);if(!el)return;const r=el.getBoundingClientRect(),s=st.getBoundingClientRect();
  st.scrollLeft+=r.left-s.left-(s.width-r.width)/2;if(st.scrollHeight>st.clientHeight+4)st.scrollTop+=r.top-s.top}
// 选中一家（点图钉 / 滑卡片）：只改选中，不重画卡片，滑到一半不跳
function snMapSel(key,fromPin){SN.sel=key;if(fromPin)snStripTo(document.querySelector('#snMC .csn-strip'));snMapPan();snPinLayout()}
// 底部卡片盖住的那块不算可见区；电脑卡片在左边
function snMapPad(){const mc=document.getElementById('snMC'),w=innerWidth>=900;return{paddingTopLeft:[w?(mc?mc.offsetWidth+80:460):70,60],paddingBottomRight:[70,w?40:(mc?mc.offsetHeight:100)+40]}}
function snMapPan(){const p=(SN.pins||[]).find(p=>p.key===SN.sel);if(!SN.lf||!p||SN.panned===p.key)return;SN.panned=p.key;SN.lf.panInside([+p.venue.lat,+p.venue.lng],snMapPad())}
// 图钉叠在一起就缩成圆点：选中的最优先，其次能直接去的、开始早的；缩放后重算
function snPinLayout(){if(!SN.lf||!SN.pins)return;const kept=[];
  SN.pins.slice().sort((a,b)=>(b.key===SN.sel)-(a.key===SN.sel)||b.go-a.go||snSort(a.xs[0],b.xs[0])).forEach(p=>{const el=p.m&&p.m.getElement()&&p.m.getElement().querySelector('.csn-pin');if(!el)return;
    el.classList.remove('dot');el.classList.toggle('sel',p.key===SN.sel);const at=SN.lf.latLngToContainerPoint(p.m.getLatLng()),w=el.offsetWidth,h=el.offsetHeight,r={l:at.x-w/2-2,r:at.x+w/2+2,t:at.y-h-2,b:at.y+2};
    const hit=p.key!==SN.sel&&kept.some(k=>r.l<k.r&&r.r>k.l&&r.t<k.b&&r.b>k.t);if(hit)el.classList.add('dot');else kept.push(r);
    p.m.setZIndexOffset(p.key===SN.sel?1000:hit?0:p.go?500:200)})}
// ---- 详情：手机整页、电脑右边滑出 ----
// 场地一行：查不到的不写。lights 在库里默认 false，false = 不知道，所以从不写「没灯」
const snCourt=v=>[(Array.isArray(v.surfaces)?v.surfaces:[]).map(k=>SURF[k]).filter(Boolean).join(' / '),+v.courts>0?(+v.courts)+' 片':'',v.lights===true?'有灯光':''].filter(Boolean).join(' · ');
function snDetailHTML(){const D=SN.d,c=snClock(),x0=snItems().find(i=>i.no===D.no&&i.date===c.today)||snItems().find(i=>i.no===D.no);
  const bar=(share,fav)=>`<div class="csn-dt"><button class="csn-x" data-csn="close" aria-label="返回"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg></button>${share?`<span><button class="csn-share" data-csn="fav" aria-pressed="${!!fav}">${fav?'已收藏':'收藏'}</button><button class="csn-share" data-csn="share">分享</button></span>`:''}</div>`,close=bar(false);
  if(D.state==='off')return close+'<div class="csn-empty"><b>Club Social Night 暂时关闭了</b></div>';
  if(D.state==='gone')return close+'<div class="csn-empty"><b>这场活动不在了</b><span>可能停办了，或者还在核对</span><button class="csn-btn" data-csn="close">看看别的</button>'+(snMine()[D.no]?'<button class="csn-btn" data-csn="unfix">从我这里移掉</button>':'')+'</div>';
  if(D.state==='fail'&&!x0)return close+'<div class="csn-empty"><b>没加载出来</b><button class="csn-btn" data-csn="reone">重试</button></div>';
  const x=Object.assign({},x0||{},D.s||{});if(!x.venue)return close+'<div class="csn-skel big" aria-busy="true"><i></i><i></i></div>';
  const v=x.venue||{},P=D.v||{},site=[x.join_url,P.social_url,P.website_url].find(u=>typeof u==='string'&&/^https:\/\//.test(u))||'',
    nav=typeof venMapURL==='function'&&isFinite(v.lat)&&isFinite(v.lng)?venMapURL({name:v.name||snName(v),suburb:v.suburb,at:[+v.lat,+v.lng]}):'',
    next=(Array.isArray(x.next)?x.next:[]),cx=(Array.isArray(x.cancelled)?x.cancelled:[]),offToday=cx.some(k=>k.date===c.today);
  // 时间块：今晚这场还没结束 / 已经结束 / 今晚取消了 / 下一次
  const tonight=x0&&x0.date===c.today?x0:null,ph=tonight?snPhase(tonight,c.now):null,up=next.find(n=>n.date>c.today||(n.date===c.today&&!offToday&&snPhase(n,c.now)!=='over'));
  const nowT=!tonight&&next.find(n=>n.date===c.today&&!offToday&&snPhase(n,c.now)!=='over');   // 直接打开详情、列表里没有这条（分享链接）：今天这一场还没结束
  const tw=snWord([tonight||nowT||x]),big=(n,day)=>({k:day,t:snTime(n),s:day===tw?snLeft(n,c.now):''}),
    later1=up?'下一次：'+snDay(up.date,c,up)+' '+snTime(up):'',
    when=offToday?{k:'',t:tw+'取消了',s:later1}:tonight&&ph!=='over'?big(tonight,tw):tonight?{k:'',t:tw+'这场已结束',s:later1}:nowT?big(nowT,tw):up?big(up,snDay(up.date,c,up)):{k:'',t:'日期待定',s:''};
  const g=snGroup(x),money=(v,p)=>v!=null&&v!==''?(+v?p+' $'+(+v):p+'免费'):'',text=a=>a.filter(t=>typeof t==='string'&&t),
    can=[snCan(x),...(Array.isArray(x.audience)?x.audience:[]).map(a=>SN_AUD[a]?'限'+SN_AUD[a]:'')].filter(Boolean).join(' · '),
    how=text([money(x.fee_member,'会员'),x.fee_note,x.trial_note,x.how_to_join]),
    utr=x.utr_min||x.utr_max?'UTR '+(x.utr_min&&x.utr_max?(+x.utr_min)+'–'+(+x.utr_max):x.utr_min?(+x.utr_min)+' 以上':(+x.utr_max)+' 以下'):'',
    rows=[['水平',text([SN_LEVEL[x.level_band],utr,x.level_text]).join(' · ')],['打法',SN_FMT[x.format]||''],['场地',snCourt(v)],['带什么',x.bring||''],['提供',(Array.isArray(x.includes)?x.includes:[]).map(i=>SN_INC[i]).filter(Boolean).join('、')]].filter(r=>r[1]),
    ago=x.verified_at?nbqAgo(x.verified_at):'',chk=ago?ago+'核对':'';
  const later=next.filter(n=>n.date>c.today),t=snTarget(c,tonight,nowT,up),at=t||x;
  SN.d.pick={name:snName(v),start:at.start,end:at.end,wd:t?snWdOf(t.date):''};
  // 没拿到详情前只有「导航」是定的；要联系俱乐部的等接口回来再放按钮，免得中途换一个
  const join=/^https:\/\//.test(x.join_url||'')?x.join_url:'',act=D.s||g==='go'?snAct(x,{nav,join,site}):'';
  return bar(true,snMine()[D.no])+`<div class="csn-dsc"><div class="csn-when"><h2>${when.k?`<small>${esc(when.k)}</small>`:''}${esc(when.t)}</h2>${when.s?`<span>${esc(when.s)}</span>`:''}</div>
  <div class="csn-club"><div><b>${esc(v.name||snName(v))}</b><small>${esc([v.suburb,snKm(x.km),x.kind&&x.kind!=='social'?snTitle(x):''].filter(Boolean).join(' · '))}</small></div>${nav&&act!=='nav'?`<a class="csn-nav" href="${esc(nav)}" target="_blank" rel="noopener">导航</a>`:''}</div>
  ${x.fresh==='aging'?'<p class="csn-note">信息有一阵没核对了，出发前看一下官网</p>':''}${x.status==='paused'?'<p class="csn-note">暂停中</p>':x.status==='seasonal_off'?'<p class="csn-note">这个季节不办</p>':''}
  <div class="csn-sum"><b>${esc(can)}</b>${g==='no'?'':`<b>${esc(snFee(x).replace(/^\$/,'非会员 $'))}</b>`}${how.map(h=>`<small>${esc(h)}</small>`).join('')}</div>
  ${rows.length?`<dl class="csn-kv">${rows.map(r=>`<dt>${r[0]}</dt><dd>${esc(r[1])}</dd>`).join('')}</dl>`:''}
  ${later.length?`<h3 class="csn-h3">接下来</h3><ul class="csn-next">${later.slice(0,3).map(n=>`<li><span>${esc(snDay(n.date,c,n))}</span><span>${esc(snTime(n))}${n.change==='moved'?' · 改时间':n.change==='extra'?' · 加场':''}</span></li>`).join('')}</ul>`:''}
  ${cx.length?`<ul class="csn-cx">${cx.slice(0,3).map(k=>`<li>${esc(snDay(k.date,c,x))} 停一次${k.note?'：'+esc(k.note):''}</li>`).join('')}</ul>`:''}
  <p class="csn-src">${esc([chk,'以俱乐部公布为准'].filter(Boolean).join(' · '))}${site&&act!=='site'?` · <a class="csn-site" href="${esc(site)}" target="_blank" rel="noopener noreferrer">俱乐部官网</a>`:''}</p></div>
  ${snDetActs(x,act,{nav,join,site})}`}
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
const snSig=()=>{const c=snClock();if(SN.state!=='ok')return SN.state;const {go,rest}=snSplit(snItems(),c.today,c.now);return [c.today,...go.map(x=>x.no+snTag(x,c.now)),'|',...rest.map(x=>x.no+snTag(x,c.now))].join(',')};
function snMinute(){if(document.hidden)return;const g=snSig();if(g===SN.sig)return;SN.sig=g;snFill();if(!snAt())return;
  const b=document.getElementById('snBody'),d=document.querySelector('#snDet .csn-dsc'),bt=b?b.scrollTop:0,dt=d?d.scrollTop:0;snDraw();
  const d2=document.querySelector('#snDet .csn-dsc');if(b)b.scrollTop=bt;if(d2)d2.scrollTop=dt}
function snTick(){if(!SN.tick)SN.tick=setInterval(snMinute,6e4)}
function snVis(){if(document.hidden)return;SN.sig=null;snFill();if(snAt()){snLoad();snDraw()}}
function snClick(e){const o=e.target.closest('[data-csn-open]');if(o){e.preventDefault();return snOpen(o.dataset.csnOpen==='list'?null:+o.dataset.csnOpen||null)}
  const b=e.target.closest('[data-csn]');if(!b||!b.closest('#snPage'))return;const k=b.dataset.csn;
  if(k==='back'||k==='close')return snLeave();if(k==='reload')return snLoad(true);if(k==='reone')return snLoadOne(SN.d.no);
  if(k==='open'){SN.dPushed=true;return snGo(+b.dataset.no)}
  if(k==='view'){if(SN.view===b.dataset.v)return;SN.view=b.dataset.v==='map'?'map':'list';SN.fit=false;return snDraw()}
  if(k==='me'){if(SN.lf&&snHere())SN.lf.setView([+LOC.lat,+LOC.lng],12);else snGeo();return}
  if(k==='geo')return snGeo();
  snMineClick(k)}
// 定位：用现有的位置流程（openLocSheet：使用我的位置 / 手动选择），回来后按新位置重取
function snGeo(){if(typeof openLocSheet==='function')openLocSheet();else if(typeof requestLocation==='function')requestLocation()}   // 手机：位置弹层（使用我的位置 / 手动选）；网页：直接定位
// 位置变了（定位 / 手选区都走 setLoc）：作废缓存、按新位置重取。照埋点 0400 的做法包一层，调用方都按全局名调，没有事先存的旧引用
function snLocWatch(){if(typeof setLoc!=='function')return;const o=setLoc;setLoc=function(){const r=o.apply(this,arguments);try{SN.fit=false;SN.at=0;if(snAt()||SN.data)snLoad(true)}catch(e){console.error(e)}return r}}
function snKey2(e){if(e.key==='Escape'&&snAt()&&snAt().no&&!document.querySelector('.mbg.on,.sheet.on'))snLeave()}
/* 外壳调用：host 挂载点、icon 返回图标。出错不能挡首页。 */
function snStart(host,icon){if(!NBQ_SOCIAL_ON)return;
  try{const p=document.createElement('div');p.id='snPage';p.className='csn-page';p.hidden=true;p.innerHTML=snPageHTML(icon);host.appendChild(p);
    document.addEventListener('click',snClick);addEventListener('hashchange',snSync);document.addEventListener('visibilitychange',snVis);document.addEventListener('keydown',snKey2);snLocWatch();snOutWatch();snTick();snSync()}catch(e){console.error(e)}}
