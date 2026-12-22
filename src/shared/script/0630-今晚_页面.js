/* ===== 今晚去哪打（ADR 0034，方案 docs/design/球场social数据方案.md §11 S3）：墨尔本俱乐部固定 social 的整页列表 + 活动详情 =====
 * 开关 NBQ_TONIGHT_ON：预览站开、正式站关；单机 localStorage nbq_ff_tonight=1 开 / =0 关；后台远程熄灭 off_tonight（只关前台页面）。
 *   服务器另有 off_social（读写都停，接口回 403 social_off）：页面照样能打开，写「暂时关闭了」。
 * 地址：#/tonight（列表）、#/tonight/<编号>（一场活动）。进页压一层历史，返回键一层层退；直接打开链接进来的，返回 = 回首页。两端只有外壳不同（0632 手机 / 网页）。
 * 数据：GET /api/social?days=7&all=1（不用登录；有定位另带 lat / lng / km）一次取 7 天，前台按天分；GET /api/social/<编号> 取详情。演示模式用下面的演示数据，不发请求。
 * 规则都在服务器（api_social_*）：只列上线的活动、时间按城市时区展开、例外（取消 / 改期）已经算好。这里只决定怎么分组和怎么写字。出任何错只影响这一页，不挡首页。 */
const NBQ_TONIGHT_ON=nbqFF('NBQ_TONIGHT_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_tonight');if(v==='1'||v==='0')return v==='1'}catch(_){}return typeof NBQ_ENV!=='undefined'&&NBQ_ENV==='staging'})());
const TN={data:null,state:'loading',stale:false,busy:false,day:null,more:false,pushed:false,d:{no:null,state:'loading',s:null,v:null}};
// 词表（和 venue_sessions 的取值一一对应；不认识的值不显示）
const TN_KIND={social:'Social',social_comp:'Social 比赛',cardio:'Cardio 网球',round_robin:'循环赛',open_day:'开放日',come_try:'体验课'};
const TN_ACC={drop_in:'直接去，不用报名',weekly_signup:'每周要先报名',season_team:'赛季队内赛，要入队',booking:'要先订位',members:'只给会员',members_guest:'会员带着才能去',unknown:'官网没写怎么参加'};
const TN_VIS={yes:'非会员可以',trial:'可以先体验',guest:'要会员带',sub_only:'只能当替补',no:'只给会员',unknown:'官网没写'};
const TN_LEVEL={all:'所有水平',beginner:'新手',intermediate:'中级',advanced:'高级',mixed:'水平不限'};
const TN_AUD={women:'女士',men:'男士',seniors:'长者',juniors:'青少年',beginners:'新手'};
const TN_INC={balls:'球',lights:'灯光',food:'吃的',drinks:'饮料',bar:'酒吧',coach:'教练带'};
const TN_WD=['周日','周一','周二','周三','周四','周五','周六'];
const tnAt=()=>{const m=/^#\/tonight(?:\/(\d{1,9}))?\/?$/.exec(location.hash||'');return m?{no:m[1]?+m[1]:null}:null};
const tnReal=()=>typeof NBQ_REAL!=='undefined'&&NBQ_REAL&&typeof NBQ_NET!=='undefined'&&!!NBQ_NET;
// 城市日期（'YYYY-MM-DD'）和现在几点几分：按城市时区（NBQ_CITYTZ_ON）
const tnYmd=w=>w.getFullYear()+'-'+String(w.getMonth()+1).padStart(2,'0')+'-'+String(w.getDate()).padStart(2,'0');
const tnToday=(now=Date.now())=>tnYmd(cwOf(now));
const tnAdd=(ymd,n)=>{const [y,m,d]=ymd.split('-').map(Number),t=new Date(Date.UTC(y,m-1,d+n));return t.toISOString().slice(0,10)};
const tnWd=ymd=>{const [y,m,d]=ymd.split('-').map(Number);return new Date(Date.UTC(y,m-1,d)).getUTCDay()};
const tnHm=(now=Date.now())=>{const w=cwOf(now);return String(w.getHours()).padStart(2,'0')+':'+String(w.getMinutes()).padStart(2,'0')};
// 打开时默认看哪天：晚上 10 点以后跳到明天（方案 §4.1）
const tnDefaultDay=(now=Date.now())=>tnHm(now)>='22:00'?tnAdd(tnToday(now),1):tnToday(now);
const tnDayName=(ymd,today)=>ymd===today?'今天':ymd===tnAdd(today,1)?'明天':TN_WD[tnWd(ymd)];
const tnDate=ymd=>+ymd.slice(5,7)+'月'+(+ymd.slice(8,10))+'日';
const tnTime=x=>x.start?(x.start+(x.end?'–'+x.end:'')):'时间看官网';
// 能不能直接去（第一层信息）：直接去 = 不用报名、非会员可以 / 可以先体验；要报名 = 非会员能去但要先报名或订位；其余 = 只给会员或官网没写
const tnGroup=x=>(x.visitors==='yes'||x.visitors==='trial')?(x.access==='drop_in'?'go':'ask'):'no';
const tnBadge=x=>{const g=tnGroup(x);return g==='go'?(x.visitors==='trial'?'可以先去体验':'可以直接去'):g==='ask'?(TN_ACC[x.access]||'要先报名'):(TN_VIS[x.visitors]||'只给会员')};
const tnFee=x=>x.first_free?'第一次免费':x.fee_visitor!=null&&x.fee_visitor!==''?'非会员 $'+(+x.fee_visitor):x.fee_member!=null&&x.fee_member!==''?'会员 $'+(+x.fee_member):'';
const tnLevel=x=>TN_LEVEL[x.level_band]||'';
const tnAud=x=>(Array.isArray(x.audience)?x.audience:[]).map(a=>TN_AUD[a]).filter(Boolean).join('、');
const tnDist=k=>k==null||k===''?'':(+k<1?'1 公里内':(+k<10?(+k).toFixed(1):Math.round(+k))+' 公里');
// 核对日：N 天前核对；超过 60 天（服务器 fresh = aging / stale）提示可能变了
const tnChecked=x=>{if(!x.verified_at)return '';const a=nbqAgo(x.verified_at);return x.fresh==='stale'||x.fresh==='aging'?(a?a+'核对，可能有变':'可能有变'):(a?a+'核对':'')};
const tnName=v=>v&&(v.short_name||v.name)||'';
const tnTitle=x=>x.title_zh||TN_KIND[x.kind]||x.title||'Social';
// 今天已经结束的不列（结束时间不知道就按开始后 2 小时算）
const tnOver=(x,today,hm)=>{if(x.date!==today||!x.start)return false;const e=x.end||(()=>{const [h,m]=x.start.split(':').map(Number);return String(Math.min(23,h+2)).padStart(2,'0')+':'+String(m).padStart(2,'0')})();return e<=hm};
function tnDayItems(day,now=Date.now()){const today=tnToday(now),hm=tnHm(now),xs=((TN.data&&TN.data.items)||[]).filter(x=>x.date===day&&!tnOver(x,today,hm));
  return{go:xs.filter(x=>tnGroup(x)==='go'),rest:xs.filter(x=>tnGroup(x)!=='go')}}
// 演示数据：没连服务器时（本机 / 演示站）看得到样子；名字是演示用的
function tnDemo(){const t=tnToday(),v=(name,suburb,lat,lng)=>({id:'dv-'+suburb,name,short_name:name,suburb,lat,lng});
  const A=v('Murrumbeena TC','Murrumbeena',-37.8998,145.0667),B=v('Albert Park Tennis Centre','Albert Park',-37.8452,144.9685),C=v('Kew TC','Kew',-37.8065,145.0302);
  const it=(no,venue,d,start,end,o)=>Object.assign({no,title:'Social Tennis',title_zh:null,kind:'social',access:'drop_in',visitors:'yes',audience:['all'],level_band:'all',fee_member:5,fee_visitor:10,first_free:false,
    verified_at:tnAdd(t,-3),fresh:'fresh',date:tnAdd(t,d),start,end,change:null,venue,km:null},o||{});
  return{city:'melb',from:t,days:7,items:[it(1,A,0,'19:30','21:30'),it(2,B,0,'18:00','20:00',{fee_visitor:22,fee_member:null}),it(3,C,0,'19:00','21:00',{access:'members',visitors:'no'}),
    it(1,A,7,'19:30','21:30'),it(4,C,1,'09:00','11:00',{kind:'cardio',level_band:'beginner',visitors:'trial',first_free:true,verified_at:tnAdd(t,-80),fresh:'aging'}),it(2,B,2,'10:00','12:00',{fee_visitor:22,fee_member:null})]}}
// 列表：先画手上有的，再问服务器；连上了以服务器为准
async function tnLoad(){if(TN.busy)return;TN.busy=true;if(!TN.data)TN.state='loading';tnDraw();
  try{if(!tnReal()){TN.data=tnDemo();TN.state='ok';TN.stale=false;return}
    const q={days:7,all:1},here=typeof LOC!=='undefined'&&LOC&&LOC.source&&LOC.source!=='default'&&isFinite(LOC.lat)&&isFinite(LOC.lng);
    if(here)Object.assign(q,{lat:(+LOC.lat).toFixed(5),lng:(+LOC.lng).toFixed(5),km:60});
    const r=await NBQ_NET.get('/api/social',q,{anon:true});
    if(r&&r.ok&&r.data&&Array.isArray(r.data.items)){TN.data=r.data;TN.state='ok';TN.stale=false}
    else if(r&&r.code==='social_off'){TN.data=null;TN.state='off'}
    else{TN.stale=!!TN.data;TN.state=TN.data?'ok':'fail'}}
  catch(e){console.error(e);TN.stale=!!TN.data;TN.state=TN.data?'ok':'fail'}
  finally{TN.busy=false;tnDraw()}}
async function tnLoadOne(no){const D=TN.d;D.no=no;D.state='loading';D.s=null;D.v=null;tnDraw();
  try{if(!tnReal()){const x=(tnDemo().items).find(i=>i.no===no);D.state=x?'ok':'gone';D.s=x?Object.assign({next:[{date:x.date,start:x.start,end:x.end}],cancelled:[],includes:['lights','balls'],how_to_join:'直接去前台登记、付钱',times:[]},x):null;D.v=x?{website_url:'https://example.com'}:null;return}
    const r=await NBQ_NET.get('/api/social/'+no,null,{anon:true});if(D.no!==no)return;   // 等的时候换了别的活动：丢掉
    if(r&&r.ok&&r.data&&r.data.session){D.s=r.data.session;D.v=r.data.venue_social||{};D.state='ok'}
    else if(r&&r.code==='social_off')D.state='off';else if(r&&(r.status===404||r.code==='not_found'))D.state='gone';else D.state='fail'}
  catch(e){console.error(e);if(D.no===no)D.state='fail'}
  finally{if(D.no===no)tnDraw()}}
// ---- 页面 ----
const tnPageHTML=icon=>`<div class="tn-top"><button class="tn-back" data-tn="back" aria-label="返回"><svg><use href="#${icon}"/></svg></button><b id="tnTitle">今晚去哪打</b>
  <button class="tn-share" data-tn="share" aria-label="分享"><svg><use href="#i-share"/></svg></button></div><div class="tn-body" id="tnBody"></div>`;
function tnDraw(){const pg=document.getElementById('tnPage');if(!pg||pg.hidden)return;const at=tnAt();if(!at)return;
  try{pg.classList.toggle('detail',!!at.no);document.getElementById('tnTitle').textContent=at.no&&TN.d.s?tnName(TN.d.s.venue):'今晚去哪打';
    document.getElementById('tnBody').innerHTML=at.no?tnDetailHTML():tnListHTML()}catch(e){console.error(e)}}
function tnDaysHTML(today){let h='';for(let i=0;i<7;i++){const d=tnAdd(today,i),n=TN.data?tnDayItems(d).go.length:0;
  h+=`<button class="tn-day${d===TN.day?' on':''}" data-tn="day" data-d="${d}" aria-pressed="${d===TN.day}"><b>${esc(tnDayName(d,today))}</b><small>${esc(tnDate(d))}</small>${n?`<i>${n}</i>`:''}</button>`}
  return `<div class="tn-days" role="group" aria-label="选日子">${h}</div>`}
const tnCard=x=>{const v=x.venue||{},meta=[tnFee(x),tnLevel(x),tnAud(x)].filter(Boolean),g=tnGroup(x),ck=tnChecked(x);
  return `<button class="tn-card g-${g}" data-tn="open" data-no="${+x.no}"><span class="tn-ch"><b>${esc(tnName(v))}</b><small>${esc([tnDist(x.km),v.suburb].filter(Boolean).join(' · '))}</small></span>
  <span class="tn-ct">${esc(tnTime(x))}<small>${esc(tnTitle(x))}</small>${x.change==='moved'?'<em>改期</em>':x.change==='extra'?'<em>加场</em>':''}</span>
  <span class="tn-cg">${esc(tnBadge(x))}</span>${meta.length?`<span class="tn-cm">${meta.map(esc).join(' · ')}</span>`:''}${ck?`<span class="tn-ck${x.fresh==='fresh'?'':' old'}">${esc(ck)}</span>`:''}</button>`};
function tnListHTML(){const today=tnToday();if(!TN.day||TN.day<today||TN.day>tnAdd(today,6))TN.day=tnDefaultDay();
  const where=typeof LOC!=='undefined'&&LOC&&LOC.source&&LOC.source!=='default'?'按你的位置排':'按'+(CITY.zh||'')+'全城排';
  let h=`<p class="tn-lead">墨尔本俱乐部的固定 social，非会员能直接去的排在前面。<small>${esc(where)} · 非官方整理，以俱乐部为准</small></p>`+tnDaysHTML(today);
  if(TN.state==='loading')return h+'<div class="tn-skel" aria-busy="true"><i></i><i></i><i></i></div>';
  if(TN.state==='off')return h+'<div class="tn-empty"><b>今晚去哪打暂时关闭了</b><span>过一会儿再来看看</span></div>';
  if(TN.state==='fail')return h+`<div class="tn-empty"><b>${typeof navigator!=='undefined'&&navigator.onLine===false?'没有网络':'没加载出来'}</b><button class="tn-btn" data-tn="reload">重试</button></div>`;
  const {go,rest}=tnDayItems(TN.day),dn=tnDayName(TN.day,today),next=TN.day<tnAdd(today,6)?tnAdd(TN.day,1):null;
  if(TN.stale)h+='<p class="tn-stale">没连上网络，显示的是上次的内容</p>';
  h+=`<h4 class="tn-h">${esc(dn)} · ${go.length?go.length+' 个可以直接去':'没有可以直接去的'}</h4>`;
  h+=go.length?`<div class="tn-list">${go.map(tnCard).join('')}</div>`
    :`<div class="tn-empty sm"><span>${esc(dn)}附近没有固定的 social${next?'，看看'+esc(tnDayName(next,today))+'？':''}</span>${next?`<button class="tn-btn" data-tn="day" data-d="${next}">看${esc(tnDayName(next,today))}</button>`:''}</div>`;
  if(rest.length)h+=`<button class="tn-more" data-tn="more" aria-expanded="${TN.more}">${TN.more?'收起':'还有 '+rest.length+' 个要报名或只给会员'}<span aria-hidden="true">${TN.more?'︿':'›'}</span></button>`+(TN.more?`<div class="tn-list rest">${rest.map(tnCard).join('')}</div>`:'');
  return h}
function tnDetailHTML(){const D=TN.d,x=D.s;
  if(D.state==='loading')return '<div class="tn-skel big" aria-busy="true"><i></i><i></i><i></i></div>';
  if(D.state==='off')return '<div class="tn-empty"><b>今晚去哪打暂时关闭了</b><span>过一会儿再来看看</span></div>';
  if(D.state==='gone')return '<div class="tn-empty"><b>这场活动不在了</b><span>可能停办了，或者还在核对</span><button class="tn-btn" data-tn="list">看看别的</button></div>';
  if(D.state==='fail')return '<div class="tn-empty"><b>没加载出来</b><button class="tn-btn" data-tn="reone">重试</button></div>';
  const v=x.venue||{},P=D.v||{},today=tnToday(),g=tnGroup(x),site=x.join_url||P.social_url||P.website_url||'',
    nav=typeof venMapURL==='function'?venMapURL({name:v.name||tnName(v),suburb:v.suburb,at:[+v.lat,+v.lng]}):'',
    nx=(x.next||[]).map(n=>`<li><b>${esc(tnDayName(n.date,today))} ${esc(tnDate(n.date))}</b><span>${esc(tnTime(n))}${n.change==='moved'?' · 改期':n.change==='extra'?' · 加场':''}</span></li>`).join(''),
    cx=(x.cancelled||[]).map(c=>`<li>${esc(tnDayName(c.date,today))} ${esc(tnDate(c.date))} 停一次${c.note?'：'+esc(c.note):''}</li>`).join(''),
    fee=[x.first_free?'第一次免费':'',x.fee_visitor!=null?'非会员 $'+(+x.fee_visitor):'',x.fee_member!=null?'会员 $'+(+x.fee_member):''].filter(Boolean),
    inc=(Array.isArray(x.includes)?x.includes:[]).map(i=>TN_INC[i]).filter(Boolean),ck=tnChecked(x),
    note=[x.status==='paused'?'这场活动暂停了':x.status==='seasonal_off'?'这个季节不办':'',x.level_text||''].filter(Boolean);
  return `<div class="tn-dh"><b>${esc(tnTitle(x))}</b><small>${esc([v.name,v.suburb].filter(Boolean).join(' · '))}</small>${x.title&&x.title!==tnTitle(x)?`<small class="tn-en">${esc(x.title)}</small>`:''}</div>
  <p class="tn-dg g-${g}">${esc(tnBadge(x))}${g==='go'&&x.access==='drop_in'?'，不用报名':''}</p>${note.length?`<p class="tn-note">${note.map(esc).join('。')}</p>`:''}
  <h5 class="tn-h5">接下来</h5>${nx?`<ul class="tn-next">${nx}</ul>`:'<p class="tn-none">接下来两个月官网没写日期</p>'}${cx?`<ul class="tn-cx">${cx}</ul>`:''}
  <div class="tn-fx"><span><small>费用</small><b>${esc(fee[0]||'官网没写')}</b>${fee.slice(1).map(f=>`<small>${esc(f)}</small>`).join('')}</span>
    <span><small>水平</small><b>${esc(tnLevel(x)||'官网没写')}</b>${tnAud(x)?`<small>${esc(tnAud(x))}</small>`:''}</span>
    <span><small>非会员</small><b>${esc(TN_VIS[x.visitors]||'官网没写')}</b></span></div>
  ${inc.length||x.how_to_join||x.bring||x.trial_note||x.fee_note?`<h5 class="tn-h5">第一次去</h5><ul class="tn-tips">${[x.how_to_join,x.trial_note,x.fee_note,inc.length?'含'+inc.join('、'):'',x.bring?'带上：'+x.bring:''].filter(Boolean).map(t=>`<li>${esc(t)}</li>`).join('')}</ul>`:''}
  <div class="tn-acts">${site&&/^https:\/\//.test(site)?`<a class="tn-btn p" href="${esc(site)}" target="_blank" rel="noopener noreferrer">去官网看看</a>`:''}${nav?`<a class="tn-btn" href="${esc(nav)}" target="_blank" rel="noopener">导航过去</a>`:''}</div>
  <p class="tn-src">${esc(['来源：俱乐部官网',ck,'非官方整理，以俱乐部为准'].filter(Boolean).join(' · '))}</p>`}
// ---- 地址与进出 ----
function tnGo(no,replace){const h='#/tonight'+(no?'/'+no:'');if(replace)try{history.replaceState(null,'',h)}catch(_){location.hash=h}else location.hash=h;tnSync()}
function tnSync(){const pg=document.getElementById('tnPage');if(!pg)return;const at=tnAt(),was=pg.hidden;pg.hidden=!at;document.documentElement.classList.toggle('tn-on',!!at);document.querySelectorAll('[data-tn-open]').forEach(b=>b.classList.toggle('on',!!at));
  if(!at){TN.pushed=false;return}
  if(was){pg.scrollTop=0;const b=document.getElementById('tnBody');if(b)b.scrollTop=0}
  if(was||!TN.data)tnLoad();if(at.no&&TN.d.no!==at.no)tnLoadOne(at.no);else tnDraw()}
function tnDrop(){try{history.replaceState(null,'',location.pathname+location.search+'#/')}catch(_){}tnSync()}
function tnLeave(){const at=tnAt();if(at&&at.no&&!TN.pushed){tnGo(null,true);return}if(TN.pushed)history.back();else tnDrop()}
function tnOpen(no){if(!tnAt())TN.pushed=true;tnGo(no||null)}
async function tnShare(){const at=tnAt(),x=at&&at.no&&TN.d.s,url=location.origin+location.pathname+'#/tonight'+(x?'/'+x.no:''),title=x?tnTitle(x)+' · '+tnName(x.venue):'今晚去哪打 · '+(CITY.zh||'')+'俱乐部 social';
  try{if(navigator.share){await navigator.share({title,url});return}}catch(e){if(e&&e.name==='AbortError')return}
  try{await navigator.clipboard.writeText(url);toast('链接已复制')}catch(_){toast(url,{ms:6000})}}
function tnClick(e){const o=e.target.closest('[data-tn-open]');if(o){e.preventDefault();return tnOpen(+o.dataset.tnOpen||null)}
  const b=e.target.closest('[data-tn]');if(!b||!b.closest('#tnPage'))return;const k=b.dataset.tn;
  if(k==='back')return tnLeave();if(k==='share')return tnShare();if(k==='reload')return tnLoad();if(k==='reone')return tnLoadOne(TN.d.no);
  if(k==='list')return tnGo(null,true);if(k==='open')return tnGo(+b.dataset.no);
  if(k==='day'){TN.day=b.dataset.d;TN.more=false;tnDraw();const d=document.querySelector('#tnPage .tn-day.on');d&&d.scrollIntoView&&d.scrollIntoView({block:'nearest',inline:'center'});return}
  if(k==='more'){TN.more=!TN.more;tnDraw()}}
/* 外壳调用：host 挂载点、icon 返回图标、entry 放入口。出错不能挡首页。 */
function tnStart(host,icon,entry){if(!NBQ_TONIGHT_ON)return;
  try{const p=document.createElement('div');p.id='tnPage';p.className='tn-page';p.hidden=true;p.innerHTML=tnPageHTML(icon);host.appendChild(p);
    document.addEventListener('click',tnClick);addEventListener('hashchange',tnSync);if(entry)try{entry()}catch(e){console.error(e)}tnSync()}catch(e){console.error(e)}}
