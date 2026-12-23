// Club Social Night 电脑外壳（ADR 0034 S3）：页面铺在顶部导航下面（同地图）；点别的导航就收起。入口：发现页日程里一行（这里）。
// renderLeft 只按全局名调（0220 等），没有事先存的引用
// 日程格子最下面加一行，每天一格（那天没球局 = 展开）；这几天一局都没有（没有格子）就按天接在空状态后面
if(NBQ_SOCIAL_ON&&typeof renderDisc==='function'){const _d=renderDisc;renderDisc=function(){const r=_d.apply(this,arguments);try{if(UI.mode==='agenda'){const all=api.list(),days=[0,1,2,3,4].map(i=>UI.page+i),none=o=>!all.some(c=>dOff(c.start)===o&&!c.past),g=$('#colC .ag-grid');
  if(g)g.insertAdjacentHTML('beforeend','<div class="ag-band csn-band">Social Night</div>'+days.map(o=>`<div class="ag-cell csn-bc${o===0?' today':''}">${snSlot('cell',o,none(o))}</div>`).join(''));
  else $('#colC').insertAdjacentHTML('beforeend',days.map(o=>`<h3 class="csn-day">${esc(dayName(o))}</h3>${snSlot('day',o,true)}`).join(''))}}catch(e){console.error(e)}return r}}
snStart(document.body,'i-l');
if(NBQ_SOCIAL_ON)$('.nav').addEventListener('click',e=>{if(snAt()&&e.target.closest('[data-tab],[data-a]'))snDrop()});
