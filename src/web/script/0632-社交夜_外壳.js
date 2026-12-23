// Club Social Night 电脑外壳（ADR 0034 S3）：俱乐部场次和球友局同一个日程格子、同一张地图；详情从右边滑出。
// 只在开关开着时接上：日程走 0220 里的 DISC_EXTRA，地图包一层 renderMap（按全局名调）。开关关 = 一个都不接。
function snCard(o){const t=snText(o),x=o.x;
  return `<button class="gc row-csn${o.fav?' fav':''}" data-csn-open="${+x.no}"><div class="gc-r1"><b class="num">${esc(x.start)}</b><span class="gc-d csn-fee">${esc(t.fee)}</span></div>
    <div class="gc-v">${esc(t.name)}</div><div class="gc-m">${snMark(o)}${t.now?`<em>${esc(t.now)}</em> `:''}${esc(t.sub)}</div></button>`}
// 第 off 天各时段：mix(球局, 画法) = 收藏的场在最前，其余和球局按开始时间混排；more = 另外几家俱乐部
function snBands(off){const all=snOn(off);if(!all.length)return null;const out={};
  BANDS.forEach(b=>{const list=all.filter(o=>{const h=Math.floor(snMin(o.x.start)/60);return h>=b[3]&&h<b[4]});if(!list.length)return;
    const p=snPick(list,snFiltered()),key=off+'-csn-'+b[0],open=UI.exp.has(key),min=c=>cwOf(c.start).getHours()*60+cwOf(c.start).getMinutes();
    out[b[0]]={mix:(games,draw)=>p.top.map(snCard).join('')+games.map(c=>({t:min(c),h:draw(c)})).concat(p.show.map(o=>({t:snMin(o.x.start),h:snCard(o)}))).sort((a,b)=>a.t-b.t).map(r=>r.h).join(''),
      more:p.more?(open?p.rest.map(snCard).join('')+`<button class="morebtn" data-exp="${key}">收起俱乐部</button>`
        :`<button class="morebtn" data-exp="${key}">另外 ${p.more} 家俱乐部<svg width="14" height="14"><use href="#i-down"/></svg></button>`):''}});
  return out}
function snMapMix(){const off=UI.page+UI.mapDay,list=snOn(off),box=$('#mapEl')&&$('#mapEl').parentNode;if(!box)return;
  const pins=snPinsDraw(window.L?MAP.lf:null,window.L&&MAP.lf?MAP.layer:null,list,null,p=>snOpen(p.xs[0].no));
  if(!pins.length||!SN.pinMap)return;   // 没有 Leaflet 的示意图不画俱乐部，也就不加图例
  box.querySelectorAll('.mapempty').forEach(e=>e.remove());const leg=box.querySelector('.mapleg');if(leg)leg.insertAdjacentHTML('beforeend','<span><i class="csn-leg"></i>俱乐部</span>')}
if(NBQ_SOCIAL_ON){DISC_EXTRA=snBands;
  const _m=renderMap;renderMap=function(){const r=_m.apply(this,arguments);try{snMapMix()}catch(e){console.error(e)}return r}}
snStart(document.body);
if(NBQ_SOCIAL_ON)$('.nav').addEventListener('click',e=>{if(snAt()&&e.target.closest('[data-tab],[data-a]'))snDrop()});
