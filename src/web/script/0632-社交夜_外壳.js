// Club Social Night 电脑外壳（ADR 0034 S3）：俱乐部场次和球友局同一个日程格子、同一张地图；详情从右边滑出。
// 只在开关开着时接上：日程走 0220 里的 DISC_EXTRA，地图包一层 renderMap（按全局名调）。开关关 = 一个都不接。
function snCard(o){const t=snText(o),x=o.x;
  return `<button class="gc row-csn" data-csn-open="${+x.no}"><div class="gc-r1"><b class="num">${esc(x.start)}</b><span class="gc-d csn-fee">${esc(t.fee)}</span></div>
    <div class="gc-v">${esc(t.name)}</div><div class="gc-m">${t.now?`<em>${esc(t.now)}</em> `:''}${esc(t.sub)}</div></button>`}
// 第 off 天各时段：球友局在前，Club Social 收成一组跟在后面
function snBands(off){const all=snOn(off);if(!all.length)return null;const out={};
  BANDS.forEach(b=>{const list=all.filter(o=>{const h=Math.floor(snMin(o.x.start)/60);return h>=b[3]&&h<b[4]});if(!list.length)return;
    out[b[0]]={mix:(games,draw)=>games.map(draw).join(''),more:n=>snGroupHTML(off,b[0],list,n,snCard)}});
  return out}
function snMapMix(){const off=UI.page+UI.mapDay,list=snOn(off),box=$('#mapEl')&&$('#mapEl').parentNode;if(!box)return;
  const pins=snPinsDraw(window.L?MAP.lf:null,window.L&&MAP.lf?MAP.layer:null,list,null,p=>snOpen(p.xs[0].no));
  if(!pins.length||!SN.pinMap)return;   // 没有 Leaflet 的示意图不画俱乐部，也就不加图例
  box.querySelectorAll('.mapempty').forEach(e=>e.remove());const leg=box.querySelector('.mapleg');if(leg)leg.insertAdjacentHTML('beforeend','<span><i class="csn-leg"></i>Club Social</span>')}
if(NBQ_SOCIAL_ON){DISC_EXTRA=snBands;
  const _m=renderMap;renderMap=function(){const r=_m.apply(this,arguments);try{snMapMix()}catch(e){console.error(e)}return r}}
snStart(document.body);
if(NBQ_SOCIAL_ON)$('.nav').addEventListener('click',e=>{if(snAt()&&e.target.closest('[data-tab],[data-a]'))snDrop()});
