/* ===== Club Social Night（ADR 0034 S3，前台方案 12-23 第二次改版）：俱乐部场次和球友局在发现页同一个按天列表 / 地图里 =====
 * 开关 NBQ_SOCIAL_ON：预览站开、正式站关；后台 on_social 远程开放（ADR 0017 修订 1）；单机 localStorage nbq_ff_social=1 开 / =0 关；后台远程熄灭 off_social（同一个键也关掉服务器 social 接口，接口回 403 social_off）。
 * 没有单独的列表页：只有详情 #/social/<编号>（分享链接要能开），#/social 落到发现页。进详情压一层历史，返回键退回来；直接打开链接进来的，返回 = 回首页。
 * 发现页怎么混排、地图怎么画在外壳（0632 手机 / 网页）；这里管数据、给外壳的当天场次（snOn）、共用的图钉和详情。规则全在 0630（纯函数）。
 * 用城市时间（cwOf）算 today / now，页面开着每分钟重算一次（只在看得见时），切回前台立刻重算。
 * 数据：GET /api/social?days=7&all=1（不用登录；有定位另带 lat / lng / km≥30）——今天起 7 天，带取到的时间，5 分钟内复用。
 *   GET /api/social/<编号> 取详情（下几次、怎么参加、官网）。演示模式用下面的演示数据，不发请求。出任何错只影响俱乐部这几行，不挡首页。 */
const NBQ_SOCIAL_ON=nbqFF('NBQ_SOCIAL_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_social');if(v==='1'||v==='0')return v==='1'}catch(_){}return typeof NBQ_ENV!=='undefined'&&NBQ_ENV==='staging'||nbqRemoteOn('NBQ_SOCIAL_ON')})());
const SN={fold:new Map(),data:null,at:0,key:'',state:'idle',busy:null,stale:false,pushed:false,tick:null,pins:[],sig:null,
  d:{no:null,state:'loading',s:null,v:null}};
const SN_TTL=5*6e4,SN_KM=30;
const snKmAsk=()=>Math.max(SN_KM,typeof F!=='undefined'&&F.radius||0);
const snAt=()=>{const m=/^#\/social(?:\/(\d{1,9})(\/fix)?)?\/?$/.exec(location.hash||'');return m?{no:m[1]?+m[1]:null,fix:!!m[2]}:null};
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
const snKey=c=>c.today+'|'+(snHere()?(+LOC.lat).toFixed(3)+','+(+LOC.lng).toFixed(3)+','+snKmAsk():'city');
// 演示数据的俱乐部名是虚构的：不能配上真实俱乐部名，也不编官网、登记方式、带什么这类事实
function snDemo(c){const v=(k,suburb,lat,lng)=>({id:'demo-'+k,name:'Demo '+k+' Tennis Club',short_name:'Demo '+k+' TC',suburb,lat,lng,surfaces:['synthetic'],courts:6,lights:true});
  const M=v('A','Mentone',-37.9807,145.0646),P=v('B','Patterson Lakes',-38.0702,145.1426),G=v('C','Carlton',-37.8034,144.9717),A=v('D','Albert Park',-37.8452,144.9685),Y=v('E','Frankston South',-38.1655,145.1266),
    F=v('F','South Yarra',-37.8421,144.9801),R=v('G','Parkville',-37.7883,144.9532),K=v('H','Kew',-37.8065,145.0305),H=v('J','South Yarra',-37.8482,145.0006);
  const it=(no,venue,date,start,end,km,o)=>Object.assign({no,title:'Social Tennis',title_zh:null,kind:'social',access:'drop_in',visitors:'yes',audience:['all'],level_band:'all',fee_member:5,fee_visitor:10,first_free:false,
    verified_at:c.today,fresh:'fresh',date,start,end,change:null,venue,km},o||{});
  const later=n=>snYmdUTC(new Date(Date.parse(c.today+'T00:00:00Z')+n*864e5));
  return{city:'melb',from:c.today,days:7,items:[it(1,M,c.today,'19:30','21:30',2.1),it(2,P,c.today,'19:00',null,6.2,{fee_visitor:null,fee_member:null}),
    it(3,G,c.today,'19:30','21:30',22,{access:'booking'}),it(4,A,c.today,'17:30','19:30',18,{access:'members',visitors:'no'}),
    it(6,F,c.today,'18:30',null,3),it(7,R,c.today,'19:00',null,4,{fee_visitor:8}),it(8,K,c.today,'19:30',null,7,{first_free:true}),it(9,H,c.today,'20:00',null,5),it(5,Y,c.tomorrow,'19:00','22:00',24,{audience:['women']}),it(1,M,later(4),'19:30','21:30',2.1),it(2,P,later(5),'09:00','11:00',6.2)]}}
// 取今天起 7 天；同一个位置、5 分钟内复用；连点 / 换位置只认最后一次
// 旧了没有：成功的 5 分钟内复用；失败 / 熄灭的 1 分钟内不再问（场边、发现页每次重画都会来要，不能每次都发请求）
const snStale=()=>!SN.at||SN.key!==snKey(snClock())||Date.now()-SN.at>(SN.state==='ok'?SN_TTL:6e4);
function snLoad(force){const c=snClock(),key=snKey(c);if(!force&&!snStale())return Promise.resolve();
  if(SN.busy&&SN.busy.key===key)return SN.busy.p;
  const job={key};SN.busy=job;if(!SN.data||SN.key!==key){SN.state='loading';snRedraw()}
  job.p=(async()=>{try{
      if(!snReal()){SN.data=snDemo(c);SN.state='ok';SN.stale=false}
      else{const q={days:7,all:1};if(snHere())Object.assign(q,{lat:(+LOC.lat).toFixed(5),lng:(+LOC.lng).toFixed(5),km:snKmAsk()});
        const r=await NBQ_NET.get('/api/social',q,{anon:true});if(SN.busy!==job)return;
        if(r&&r.ok&&r.data&&Array.isArray(r.data.items)){SN.data=r.data;SN.state='ok';SN.stale=false}
        else if(r&&r.code==='social_off'){SN.data=null;SN.state='off'}
        else{SN.stale=!!SN.data&&SN.key===key;SN.state=SN.stale?'ok':'fail';if(!SN.stale)SN.data=null}}
      SN.key=key;SN.at=Date.now()}
    catch(e){console.error(e);if(SN.busy===job){SN.at=Date.now();SN.stale=!!SN.data&&SN.key===key;SN.state=SN.stale?'ok':'fail'}}
    finally{if(SN.busy===job){SN.busy=null;snRedraw()}}})();
  return job.p}
async function snLoadOne(no){const D=SN.d;D.no=no;D.state='loading';D.s=null;D.v=null;snDraw();
  try{if(!snReal()){const x=snDemo(snClock()).items.find(i=>i.no===no);D.state=x?'ok':'gone';D.s=x?Object.assign({next:[{date:x.date,start:x.start,end:x.end}],cancelled:[]},x):null;D.v=x?{}:null;return}
    const r=await NBQ_NET.get('/api/social/'+no,null,{anon:true});if(D.no!==no)return;   // 等的时候换了别的活动：丢掉
    if(r&&r.ok&&r.data&&r.data.session){D.s=r.data.session;D.v=r.data.venue_social||{};D.state='ok'}
    else if(r&&r.code==='social_off')D.state='off';else if(r&&(r.status===404||r.code==='not_found'))D.state='gone';else D.state='fail'}
  catch(e){console.error(e);if(D.no===no)D.state='fail'}
  finally{if(D.no===no)snDraw()}}
// ---- 发现页：当天的俱乐部场次（和球友局同一个列表、同一张地图） ----
const snDateAt=(c,off)=>snYmdUTC(new Date(Date.parse(c.today+'T00:00:00Z')+off*864e5));
const snFiltered=()=>!!(F.levels.size||F.types.size||(F.tags&&F.tags.size));   // 筛的是球友局：俱乐部不受影响，标题上说明
// 第 off 天（0 = 今天）能去的场次：和球局同一个距离圈。手上的旧了在后台再取
function snOn(off){if(!NBQ_SOCIAL_ON)return[];if(!SN.busy&&snStale())setTimeout(()=>snLoad(),0);if(SN.state!=='ok')return[];
  const c=snClock(),date=snDateAt(c,off);
  return snItems().filter(x=>x.date===date&&snListed(x,c.today,c.now)).map(x=>{const v=x.venue||{},at=isFinite(v.lat)&&isFinite(v.lng)&&v.lat!=null;
    return{x,c,dist:at&&typeof LOC!=='undefined'&&LOC?km({lat:+v.lat,lng:+v.lng},LOC):x.km==null?null:+x.km}}).filter(o=>o.dist==null||o.dist<=F.radius)}
// 当天露出的几场 + 一个按钮（再看附近的 → 全部 → 收起）。手机：这天有球友局默认一场不露；电脑俱乐部单独一张卡、五列并排，一律露两场。按天记
function snGroupHTML(off,list,draw,web){const p=snPickRows(list),key=snDateAt(snClock(),off),set=SN.fold.get(key),n=p.rows.length;
  const busy=!web&&api.list().some(c=>dOff(c.start)===off&&!c.past),shown=set==='all'?p.rows:set===true?p.near:set===false||busy?[]:p.peek,all=shown.length===n;
  const next=all?'off':set===true?'all':'more',label=all?'收起':!shown.length?(web?'展开 '+n+' 场':'展开'):set===true?'全部 '+n+' 场':p.near.length<n?'再看 '+(p.near.length-shown.length)+' 场':'另外 '+(n-shown.length)+' 场';
  return shown.map(draw).join('')+(all&&!set&&n<=SN_PEEK+1?'':`<button class="morebtn csn-more" data-csn-fold="${key}" data-v="${next}" aria-expanded="${all}">${label}<svg width="14" height="14" aria-hidden="true"><use href="#i-down"/></svg></button>`)}
// 标题和「前往前到官网确认」（假期时并进假期提示）写在卡片外面，只说一次、只占一行；具体哪天是公共假期由日期那里标
const SN_INFO='<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-10v5m0-8.5v.01"/></svg>';
function snSecHTML(note,pub,school){const d=school?school.slice(5).split('-').map(Number).join('/'):'',
    t=(pub&&school?'公共假期及学校假期（至 '+d+'），':pub?'公共假期场次可能取消，':school?'学校假期至 '+snMD(school)+'，':'')+'前往前请到官网确认';
  return `<div class="csn-sec"><div class="csn-hd"><b>Club Social</b>${note?`<span>${note}</span>`:''}</div><p class="csn-holline">${SN_INFO}<span>${t}</span></p></div>`}
// 一行 / 一张卡上的字：俱乐部名、第二行（快开始 · 距离 · 例外标签）、费用
function snText(o){const{x,c}=o,v=x.venue||{},now=x.date===c.today?snTag(x,c.now):'';
  return{name:snName(v),now,fee:snGroup(x)!=='go'&&x.fee_visitor==null?'':snFee(x),
    sub:[x.kind&&x.kind!=='social'?SN_KIND[x.kind]:'',snKm(o.dist),...snTags(x),x.change==='moved'?'改时间':x.change==='extra'?'加场':''].filter(Boolean).join(' · ')}}
// 场次读取失败：说一声并给重试，不当成「这天没有场次」（G5）
const snFailHTML=()=>SN.state==='fail'?'<p class="csn-stale">Club Social 场次暂时没取到 · <button type="button" class="csn-link" data-csn-retry>重试</button></p>':'';
const snDemoNote=()=>snReal()?'':'<p class="csn-stale">Club Social 是演示数据</p>';
// 地图上画俱乐部图钉（胶囊形，和球局的带尾巴方块分得开）。sel = 选中的那家，onPick 点图钉
function snPinsDraw(map,layer,list,sel,onPick){const pins=snPins(list.map(o=>o.x)).filter(p=>p.venue.lat!=null&&isFinite(p.venue.lat)&&isFinite(p.venue.lng));
  SN.pins=pins;SN.pinMap=map;if(!map)return pins;
  pins.forEach(p=>{p.m=L.marker([+p.venue.lat,+p.venue.lng],{title:snName(p.venue)+' '+p.start,icon:L.divIcon({className:'pinwrap',html:`<div class="csn-pin${p.key===sel?' sel':''}"><b>${esc(snName(p.venue))}</b><span>${esc(p.start)}${p.xs.length>1?' +'+(p.xs.length-1):''}</span></div>`,iconSize:[0,0]})})
    .on('click',()=>onPick(p)).addTo(layer)});   // Leaflet 自己吃掉图钉上的点击，事件挂在 marker 上
  if(!map._csnZoom){map._csnZoom=true;map.on('zoomend',()=>snPinLayout())}
  snPinSel=sel;snPinLayout();setTimeout(()=>snPinLayout(),90);return pins}   // 当帧先避让：等到下一拍才排，重画时会闪出全部胶囊
let snPinSel=null;
// 图钉叠在一起就缩成圆点：球局图钉和选中的那家优先
function snPinLayout(sel){const map=SN.pinMap;if(sel!==undefined)snPinSel=sel;if(!map||!SN.pins)return;
  try{const kept=Array.from(map.getContainer().querySelectorAll('.pin')).map(e=>e.getBoundingClientRect());
    SN.pins.slice().sort((a,b)=>(b.key===snPinSel)-(a.key===snPinSel)||b.go-a.go||snSort(a.xs[0],b.xs[0])).forEach(p=>{const el=p.m&&p.m.getElement()&&p.m.getElement().querySelector('.csn-pin');if(!el)return;
      el.classList.remove('dot');el.classList.toggle('sel',p.key===snPinSel);const r=el.getBoundingClientRect(),hit=p.key!==snPinSel&&kept.some(k=>r.left<k.right&&r.right>k.left&&r.top<k.bottom&&r.bottom>k.top);
      if(hit)el.classList.add('dot');else kept.push(r);p.m.setZIndexOffset(p.key===snPinSel?1000:hit?0:200)})}catch(e){console.error(e)}}
// 数据到了 / 时间过了 / 收藏变了：重画发现页（只在发现页上）和开着的详情
function snRedraw(){snDraw();try{if(typeof UI!=='undefined'&&UI.tab==='disc'&&typeof renderDisc==='function')renderDisc()}catch(e){console.error(e)}}
function snDraw(){const pg=document.getElementById('snPage');if(!pg||pg.hidden)return;const at=snAt();if(!at||!at.no)return;
  try{pg.classList.add('detail');const det=document.getElementById('snDet');det.hidden=false;det.innerHTML=snDetailHTML()}catch(e){console.error(e)}}
// ---- 详情：手机整页、电脑右边滑出 ----
// 场地一行：查不到的不写。lights 在库里默认 false，false = 不知道，所以从不写「没灯」
const snCourt=v=>[(Array.isArray(v.surfaces)?v.surfaces:[]).map(k=>SURF[k]).filter(Boolean).join(' / '),+v.courts>0?(+v.courts)+' 片':'',v.lights===true?'有灯光':''].filter(Boolean).join(' · ');
function snDetailHTML(){const D=SN.d,c=snClock(),x0=snItems().find(i=>i.no===D.no&&i.date===c.today)||snItems().find(i=>i.no===D.no);
  const bar=share=>`<div class="csn-dt"><button class="csn-x" data-csn="close" aria-label="返回"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg></button>${share?'<button class="csn-share" data-csn="share">分享</button>':''}</div>`,close=bar(false);
  if(D.state==='off')return close+'<div class="csn-empty"><b>Club Social 暂时关闭了</b></div>';
  if(D.state==='gone')return close+'<div class="csn-empty"><b>这场活动不在了</b><span>可能停办了，或者还在核对</span><button class="csn-btn" data-csn="close">看看别的</button></div>';
  if(D.state==='fail'&&!x0)return close+'<div class="csn-empty"><b>没加载出来</b><button class="csn-btn" data-csn="reone">重试</button></div>';
  const x=Object.assign({},x0||{},D.s||{});if(!x.venue)return close+'<div class="csn-skel big" aria-busy="true"><i></i><i></i></div>';
  const v=x.venue||{},P=D.v||{},src=snSite([x.source_url]),site=src||snSite([x.join_url,P.social_url,P.website_url]),
    next=(Array.isArray(x.next)?x.next:[]),cx=(Array.isArray(x.cancelled)?x.cancelled:[]),offToday=cx.some(k=>k.date===c.today);
  const cxl=offToday?cx.filter(k=>k.date!==c.today):cx;   // 今天停办已经有红框，停办列表里不再说一遍
  // 时间块：今晚这场还没结束 / 已经结束 / 今晚取消了 / 下一次
  const tonight=x0&&x0.date===c.today?x0:null,ph=tonight?snPhase(tonight,c.now):null,up=next.find(n=>n.date>c.today||(n.date===c.today&&!offToday&&snPhase(n,c.now)!=='over'));
  const nowT=!tonight&&next.find(n=>n.date===c.today&&!offToday&&snPhase(n,c.now)!=='over');   // 直接打开详情、列表里没有这条（分享链接）：今天这一场还没结束
  const tw=snWord([tonight||nowT||x]),big=(n,day)=>({k:day,t:snTime(n),s:day===tw?snTag(n,c.now):''}),
    later1=up?'下一次：'+snDay(up.date,c,up)+' '+snTime(up):'',
    when=offToday?{k:'',t:tw+'取消了',s:later1}:tonight&&ph!=='over'?big(tonight,tw):tonight?{k:'',t:tw+'这场已结束',s:later1}:nowT?big(nowT,tw):up?big(up,snDay(up.date,c,up)):{k:'',t:'日期待定',s:''};
  const g=snGroup(x),text=a=>a.filter(t=>typeof t==='string'&&t),
    unknown=x.visitors==='unknown'&&x.access!=='members',can=unknown?'':[snCan(x),...(Array.isArray(x.audience)?x.audience:[]).map(a=>SN_AUD[a]?'限'+SN_AUD[a]:'')].filter(Boolean).join(' · '),
    prices=snPrices(x),pnote=text([x.first_free?'首次免费':'',x.trial_note,x.fee_note]),
    utr=x.utr_min||x.utr_max?'UTR '+(x.utr_min&&x.utr_max?(+x.utr_min)+'–'+(+x.utr_max):x.utr_min?(+x.utr_min)+' 以上':(+x.utr_max)+' 以下'):'',
    rows=[['能不能去',can],['怎么参加',x.how_to_join||''],['水平',text([SN_LEVEL[x.level_band],utr,x.level_text]).join(' · ')],['打法',SN_FMT[x.format]||''],['场地',snCourt(v)],['带什么',x.bring||''],['提供',(Array.isArray(x.includes)?x.includes:[]).map(i=>SN_INC[i]).filter(Boolean).join('、')]].filter(r=>r[1]),
    ago=x.verified_at?nbqAgo(x.verified_at):'',chk=ago?ago+'核对':'';
  const later=next.filter(n=>n.date>c.today),t=snTarget(c,tonight,nowT,up),at=t||x;
  SN.d.pick={name:snName(v),date:t?t.date:'',start:at.start,end:at.end,wd:t?snWdOf(t.date):''};
  // 要联系俱乐部的按钮等详情接口回来再放，免得中途换一个
  const join=/^https:\/\//.test(x.join_url||'')?x.join_url:'';
  // 显示的这一场遇上假期：公共假期要电话确认（有号码时放打电话）
  const hd=snHoliday(at.date||c.today),tel=String(P.contact_phone||'').replace(/[^+\d]/g,''),call=hd&&hd.pub&&tel?'tel:'+tel:'',
    act=D.s?snAct(x,{join,site,call}):'',link=act==='site'?'':site;
  return bar(true)+`<div class="csn-dsc">${snReal()?'':'<p class="csn-note">演示数据：这家俱乐部和这场活动是虚构的</p>'}<div class="csn-when"><h2>${when.k?`<small>${esc(when.k)}</small>`:''}${esc(when.t)}</h2>${when.s?`<span>${esc(when.s)}</span>`:''}</div>
  ${offToday?snOffNote(c.today,(cx.find(k=>k.date===c.today)||{}).note):hd&&!at.change?snHolNote(hd,at.date||c.today,call?P.contact_phone:'',call):''}
  ${x.fresh==='aging'?'<p class="csn-note">信息有一阵没核对了，出发前看一下俱乐部公布的时间</p>':''}${x.status==='paused'?'<p class="csn-note">暂停中</p>':x.status==='seasonal_off'?'<p class="csn-note">这个季节不办</p>':''}
  <div class="csn-club"><div><b>${esc(v.name||snName(v))}</b><small>${esc([v.suburb,snKm(x.km),x.kind&&x.kind!=='social'?snTitle(x):''].filter(Boolean).join(' · '))}</small></div></div>
  <div class="csn-price">${prices.length?prices.map(r=>`<div><small>${r[0]}</small><b>${esc(r[1])}</b></div>`).join(''):'<p>费用：俱乐部没公布</p>'}</div>
  ${pnote.map(h=>`<p class="csn-pnote">${esc(h)}</p>`).join('')}
  ${rows.length?`<dl class="csn-kv">${rows.map(r=>`<dt>${r[0]}</dt><dd>${esc(r[1])}</dd>`).join('')}</dl>`:''}
  ${later.length?`<h3 class="csn-h3">接下来</h3><ul class="csn-next">${later.slice(0,3).map(n=>`<li><span>${esc(snDay(n.date,c,n))}</span><span>${esc(snTime(n))}${n.change==='moved'?' · 改时间':n.change==='extra'?' · 加场':''}${snPublicHoliday(n.date)?' · 公共假期':''}</span></li>`).join('')}</ul>`:''}
  ${cxl.length?`<ul class="csn-cx">${cxl.slice(0,3).map(k=>`<li>${esc(snDay(k.date,c,x))} 停一次${k.note?'：'+esc(k.note):''}</li>`).join('')}</ul>`:''}
  <p class="csn-src">${esc([chk,'以俱乐部公布为准，前往前请到官网确认'].filter(Boolean).join(' · '))}${link?` · <a class="csn-site" href="${esc(link)}" target="_blank" rel="noopener noreferrer">${src?'原网页':'俱乐部官网'}</a>`:''}</p>
  ${D.s&&snFixOn()?'<button class="csn-fix" data-csn="wrong">有信息要更新？告诉我们</button>':''}${typeof cpOn==='function'&&cpOn()?'<button class="csn-fix" data-cp="open">想打计分的比赛？看网球比赛</button>':''}</div>
  ${snDetActs(x,act,{join,site,call})}`}
const snMD=ymd=>{const [,m,d]=String(ymd).split('-').map(Number);return m+' 月 '+d+' 日'};
const SN_HOLIC='<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="M12 3 2 20h20L12 3Zm0 7v4m0 3v.01"/></svg>';
// 假期横幅：公共假期橙色粗框（日期 + 节日名），学校假期浅黄（到哪天）。图标和文字之外才是颜色
function snHolNote(h,date,phone,href){if(!h.pub)return `<div class="csn-hol school">${SN_HOLIC}<p><b>学校假期到 ${snMD(h.school)}</b>场次可能有变，出发前建议确认</p></div>`;
  return `<div class="csn-hol pub">${SN_HOLIC}<p><b>${snMD(date)}是公共假期（${esc(h.pub)}）</b>场次可能取消或改时间，${href?`请电话确认后再去：<a href="${esc(href)}">${esc(phone)}</a>`:'请先向俱乐部确认再去'}</p></div>`}
// 有单场记录时以它为准：停办写「这天停办」，不再写「可能」
const snOffNote=(date,note)=>`<div class="csn-hol off">${SN_HOLIC}<p><b>${snMD(date)}这天停办</b>${note?esc(note):''}</p></div>`;
// ---- 地址与进出 ----
function snRouteSync(){const pg=document.getElementById('snPage');if(!pg)return;let at=snAt();
  if(at&&!at.no){try{history.replaceState(null,'',location.pathname+location.search+'#/')}catch(_){}at=null}   // #/social = 发现页
  pg.hidden=!at;document.documentElement.classList.toggle('csn-on',!!at);
  if(!at){SN.pushed=false;snFixSync();return}
  snLoad();if(SN.d.no!==at.no)snLoadOne(at.no);else snDraw();snFixSync()}
function snDrop(){try{history.replaceState(null,'',location.pathname+location.search+'#/')}catch(_){}snRouteSync()}
function snLeave(){if(SN.pushed){SN.pushed=false;history.back()}else snDrop()}
function snOpen(no){if(!NBQ_SOCIAL_ON||!no)return;if(!snAt())SN.pushed=true;location.hash='#/social/'+no;snRouteSync()}
// 每分钟：发现页和详情里「已开始 / 结束」跟着变。只在标签页在前台时；内容没变就不重画（详情读到一半不跳顶）
const snSig=()=>{const c=snClock();return SN.state!=='ok'?SN.state:[c.today,...snItems().filter(x=>x.date===c.today&&snListed(x,c.today,c.now)).map(x=>x.no+snTag(x,c.now))].join(',')};
function snMinute(){if(document.hidden)return;const g=snSig();if(g===SN.sig)return;SN.sig=g;snKeepScroll(snRedraw)}
function snTick(){if(!SN.tick)SN.tick=setInterval(snMinute,6e4)}
function snVis(){if(document.hidden)return;SN.sig=null;snRedraw();if(snAt())snLoad()}
function snClick(e){if(e.target.closest('[data-csn-retry]')){e.preventDefault();return snLoad(true)}
  const o=e.target.closest('[data-csn-open]');if(o){e.preventDefault();return snOpen(+o.dataset.csnOpen||null)}
  const f=e.target.closest('[data-csn-fold]');if(f){const v=f.dataset.v;SN.fold.set(f.dataset.csnFold,v==='all'?'all':v?v==='more':f.getAttribute('aria-expanded')!=='true');return snRedraw()}
  const b=e.target.closest('[data-csn]');if(!b||!b.closest('#snPage'))return;const k=b.dataset.csn;
  if(k==='close')return snLeave();if(k==='reone')return snLoadOne(SN.d.no);
  if(k==='share')return snShare();
  if(k==='wrong')snFixOpen()}
// 位置变了（定位 / 手选区都走 setLoc）：作废缓存、按新位置重取。照埋点 0400 的做法包一层，调用方都按全局名调，没有事先存的旧引用
function snLocWatch(){if(typeof setLoc!=='function')return;const o=setLoc;setLoc=function(){const r=o.apply(this,arguments);try{SN.at=0;if(snAt()||SN.data)snLoad(true)}catch(e){console.error(e)}return r}}
function snKey2(e){if(e.key==='Escape'&&snAt()&&!document.querySelector('.mbg.on,.sheet.on')){if(snAt().fix)history.back();else snLeave()}}
/* 外壳调用：host 挂载点。出错不能挡首页。 */
function snStart(host){if(!NBQ_SOCIAL_ON)return;
  try{const p=document.createElement('div');p.id='snPage';p.className='csn-page';p.hidden=true;p.innerHTML='<div class="csn-scrim" data-csn="close"></div><div class="csn-det" id="snDet" role="dialog" aria-label="活动详情" hidden></div>';host.appendChild(p);snFixStart(p);
    document.addEventListener('click',snClick);addEventListener('hashchange',snRouteSync);document.addEventListener('visibilitychange',snVis);document.addEventListener('keydown',snKey2);snLocWatch();snTick();snRouteSync()}catch(e){console.error(e)}}
