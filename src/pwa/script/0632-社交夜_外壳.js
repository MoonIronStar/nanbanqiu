// Club Social Night 手机外壳（ADR 0034 S3）：俱乐部场次和球友局同一个按天列表、同一张地图；详情整屏盖住底栏。
// 只在开关开着时接上：renderCal 走 0200 里的 DISC_EXTRA，其余是按全局名调的函数包一层。开关关 = 一个都不接，发现页和没有这功能时一样。
// 直接打开 #/social 链接：这次不弹位置授权，免得盖住页面（同地图）
{const _r=anRoute;anRoute=function(){if(NBQ_SOCIAL_ON&&snAt())LOC.asked=true;return _r.apply(this,arguments)}}
function snRow(o){const t=snText(o),x=o.x;
  return `<button class="gr row-csn${o.fav?' fav':''}" data-csn-open="${+x.no}"><div class="gr-t"><b class="num">${esc(x.start)}</b></div>
    <div class="gr-m"><b>${esc(t.name)}</b><span>${snMark(o)}${t.now?`<em>${esc(t.now)}</em> `:''}${esc(t.sub)}</span></div><div class="gr-r"><span class="csn-fee">${esc(t.fee)}</span></div></button>`}
// 第 off 天各时段：mix(球局, 画法) = 收藏的场在最前，其余和球局按开始时间混排；more = 另外几家俱乐部
function snBands(off){const all=snOn(off);if(!all.length)return null;const out={};
  BANDS.forEach(b=>{const list=all.filter(o=>{const h=Math.floor(snMin(o.x.start)/60);return h>=b[3]&&h<b[4]});if(!list.length)return;
    const p=snPick(list,snFiltered()),key=off+'-csn-'+b[0],open=UI.exp.has(key),min=c=>cwOf(c.start).getHours()*60+cwOf(c.start).getMinutes();
    out[b[0]]={mix:(games,draw)=>p.top.map(snRow).join('')+games.map(c=>({t:min(c),h:draw(c)})).concat(p.show.map(o=>({t:snMin(o.x.start),h:snRow(o)}))).sort((a,b)=>a.t-b.t).map(r=>r.h).join(''),
      more:p.more?(open?p.rest.map(snRow).join('')+`<button class="morebtn" data-exp="${key}">收起俱乐部</button>`
        :`<button class="morebtn" data-exp="${key}">另外 ${p.more} 家俱乐部<svg><use href="#i-down"/></svg></button>`):''}});
  const game=api.list().some(c=>dOff(c.start)===off&&!c.past);
  out.foot=(game?'':`<div class="csn-nogame"><span>${snFiltered()?'当前条件下，这天没有球友局':'这天还没有球友局'}</span><button class="csn-link" data-a="create">发起一局</button></div>`)+snDemoNote();
  return out}
// 地图：同一天的俱乐部图钉和底部卡片（和球局卡按时间混排，一起横滑）。选中俱乐部时 UI.sel = 'sn:<球场>'
const snSelKey=()=>String(UI.sel||'').startsWith('sn:')?UI.sel.slice(3):null;
function snMapMix(games){const list=snOn(UI.day).filter(o=>!o.x.venue||o.x.venue.lat!=null),car=$('#car');
  const pins=snPinsDraw(window.L?MAP.lf:null,window.L&&MAP.lf?MAP.layer:null,list,snSelKey(),p=>snSelect('sn:'+p.key,true));
  if(!pins.length){if(snSelKey())UI.sel=games.length?games[0].id:null;return}
  if(!games.length)car.innerHTML='';
  const min=c=>cwOf(c.start).getHours()*60+cwOf(c.start).getMinutes(),cards=Array.from(car.children);
  pins.slice().sort((a,b)=>snMin(a.start)-snMin(b.start)).forEach(p=>{const o=list.find(o=>o.x===p.xs[0]),t=snText(o),el=document.createElement('div');
    el.className='mcard csn-mcard';el.dataset.sel='sn:'+p.key;el.dataset.csnOpen=o.x.no;el.dataset.t=snMin(p.start);
    el.innerHTML=`<div class="mc-top"><span class="eyebrow">${esc(snDay(o.x.date,o.c,o.x))} ${esc(p.start)}</span><span class="csn-fee">${esc(t.fee)}</span></div><b class="mc-t">${esc(t.name)}</b><div class="mc-s">${snMark(o)}${t.now?`<em>${esc(t.now)}</em> `:''}${esc(t.sub)}</div>${p.xs.length>1?`<div class="mc-s">这天还有 ${p.xs.length-1} 场</div>`:''}`;
    const next=cards.find(c=>{const g=c.dataset.sel&&!c.dataset.t&&api.get(c.dataset.sel);return g?min(g)>+el.dataset.t:+c.dataset.t>+el.dataset.t});car.insertBefore(el,next||null)});
  if(!snSelKey()||!pins.some(p=>p.key===snSelKey())){if(games.length){if(snSelKey())UI.sel=games[0].id;return}UI.sel='sn:'+pins[0].key}
  snSelect(UI.sel,false);const el=Array.from(car.children).find(c=>c.dataset.sel===UI.sel);if(el)car.scrollLeft+=el.getBoundingClientRect().left-car.getBoundingClientRect().left-16}
function snSelect(id,scroll){UI.sel=id;const p=(SN.pins||[]).find(p=>'sn:'+p.key===id);$$('.pin').forEach(e=>e.classList.remove('sel'));snPinLayout(p?p.key:null);
  if(p&&MAP.lf)MAP.lf.panTo([p.venue.lat-0.012,p.venue.lng]);
  if(scroll){const el=$$('#car .mcard').find(c=>c.dataset.sel===id);el&&el.scrollIntoView({behavior:'smooth',inline:'center',block:'nearest'})}}
// 日期条：那天没有球局但有俱乐部 = 空心点（不是灰点）
function snWeekDots(){$$('#week .wd').forEach(w=>{const z=w.querySelector('i .z');if(z&&snOn(+w.dataset.day).length)z.className='c'})}
if(NBQ_SOCIAL_ON){DISC_EXTRA=snBands;
  const _m=renderMap;renderMap=function(items){const keep=snSelKey()&&UI.sel;const r=_m.apply(this,arguments);try{if(keep)UI.sel=keep;snMapMix(items.filter(c=>!c.past))}catch(e){console.error(e)}return r};
  const _s=selectGame;selectGame=function(id,scroll){if(String(id).startsWith('sn:'))return snSelect(id,scroll);const r=_s.apply(this,arguments);snPinLayout(null);return r};
  const _d=renderDisc;renderDisc=function(){const r=_d.apply(this,arguments);try{snWeekDots()}catch(e){console.error(e)}return r}}
snStart($('#dev'));
