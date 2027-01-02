// Club Social Night 电脑外壳（ADR 0034 S3）：俱乐部场次和球友局同一个日程格子、同一张地图；详情从右边滑出。
// 只在开关开着时接上：日程走 0220 里的 DISC_EXTRA，地图包一层 renderMap（按全局名调）。开关关 = 一个都不接。
function snCard(o){const t=snText(o),x=o.x;
  return `<button class="gc row-csn" data-csn-open="${+x.no}"><div class="gc-r1"><b class="num">${esc(x.start)}</b><span class="gc-d csn-fee">${esc(t.fee)}</span></div>
    <div class="gc-v">${esc(t.name)}</div><div class="gc-m">${t.now?`<em>${esc(t.now)}</em> `:''}${esc(t.sub)}</div></button>`}
// 日程卡下面单独一块：标题和假期提示在卡外，卡里按天对齐、每列自带日期头。返回整段 HTML（没东西 = ''）
function snBands(days){const c=snClock(),cols=days.map(o=>({o,date:snDateAt(c,o),list:snOn(o)})),on=cols.filter(d=>d.list.length),tier=snAskTier(0);
  const ask=cols.some(d=>d.o===0&&d.list.length)?snAskDue(c.today):null,hs=on.map(d=>snHoliday(d.date)).filter(Boolean),school=(hs.find(h=>h.school)||{}).school;
  const col=d=>{const pub=d.list.length?snPublicHoliday(d.date):'';return `<div class="ag-cell${d.o===0?' today':''}"><div class="csn-col"><b>${dayName(d.o)} · ${cwOf(dayAt(d.o)).getDate()}</b>${pub?`<i class="csn-pub" title="${esc(pub)}">公共假期</i>`:''}</div>${d.list.length?snGroupHTML(d.o,d.list,snCard,true):'<div class="ag-empty">·</div>'}</div>`};
  return(ask?snAskHTML(ask):'')+(on.length?snSecHTML(snFiltered()?'不受筛选影响':'',hs.some(h=>h.pub),school)+`<div class="card ag csn-box"><div class="ag-grid"><div class="ag-band"></div>${cols.map(col).join('')}</div></div>`+snDemoNote():'')+tier}
function snMapMix(){const off=UI.page+UI.mapDay,list=snOn(off),box=$('#mapEl')&&$('#mapEl').parentNode;if(!box)return;
  const pins=snPinsDraw(window.L?MAP.lf:null,window.L&&MAP.lf?MAP.layer:null,list,null,p=>snOpen(p.xs[0].no));
  if(!pins.length||!SN.pinMap)return;   // 没有 Leaflet 的示意图不画俱乐部，也就不加图例
  box.querySelectorAll('.mapempty').forEach(e=>e.remove());const leg=box.querySelector('.mapleg');if(leg)leg.insertAdjacentHTML('beforeend','<span><i class="csn-leg"></i>Club Social</span>')}
if(NBQ_SOCIAL_ON){DISC_EXTRA=snBands;
  const _a=agendaHTML;agendaHTML=function(){return _a.apply(this,arguments)+snFailHTML()};
  const _m=renderMap;renderMap=function(){const r=_m.apply(this,arguments);try{snMapMix()}catch(e){console.error(e)}return r}}
snStart(document.body);
if(NBQ_SOCIAL_ON)$('.nav').addEventListener('click',e=>{if(snAt()&&e.target.closest('[data-tab],[data-a]'))snDrop()});
