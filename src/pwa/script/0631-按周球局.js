/* 首页按周列球局（Issue #1676 · 功能 1 · 开关 NBQ_WEEK_ON）：日程不再按「今天」切开，未来 7 天按日期排下来，今天空着也不显得没人。
 * 只包一层 renderCal / renderMap；开关关 = 什么都不做。日期条在日程和地图里都收起；从通知等处带来的 UI.day 改为滚到那一天。 */
if(NBQ_WEEK_ON){
  const wkItems=()=>api.list().filter(c=>{const o=dOff(c.start);return o>=0&&o<7});
  const wkTitle=o=>{const at=dayAt(o);return `${o===0?'今天':o===1?'明天':WD[cwOf(at).getDay()]} · ${cwOf(at).getMonth()+1}月${cwOf(at).getDate()}日`};
  const WK_MAX=4;
  const wkDisc=renderDisc;renderDisc=function(){const r=wkDisc.apply(this,arguments);$('#week').hidden=true;return r};
  renderCal=function(){
    const all=wkItems(),jump=UI.day;UI.day=0;let h='';
    for(let o=0;o<7;o++){
      const list=all.filter(c=>!c.past&&dOff(c.start)===o);if(!list.length)continue;
      const key='wk'+o,open=UI.exp.has(key),ranked=[...list].sort((x,y)=>rank(x)-rank(y)),byT=(x,y)=>x.start-y.start;
      const show=ranked.slice(0,WK_MAX).sort(byT),rest=ranked.slice(WK_MAX).sort(byT);
      h+=`<div class="dayhead wk" data-wkd="${o}"><b>${wkTitle(o)}</b>${LIST_HIDDEN[o]?`<span>只显示最近的 ${DAY_CAP} 局</span>`:''}</div><div class="glist">${show.map(c=>grHTML(c)).join('')}`;
      if(rest.length)h+=(open?rest.map(c=>grHTML(c)).join('')+`<button class="morebtn" data-exp="${key}">收起</button>`
        :`<button class="morebtn" data-exp="${key}">另外 ${rest.length} 局<svg><use href="#i-down"/></svg></button>`);
      h+='</div>'}
    if(!h){const ff=F.levels.size||F.types.size||(F.tags&&F.tags.size);
      h=`<div class="none"><p>${ff?'当前条件下，这周没有球局':'这周还没有球局'}</p><button class="none-go" data-a="create">发起一局</button>${ff?'<button class="none-alt" data-a="fReset">查看全部球局 ›</button>':''}</div>`}
    const ended=all.filter(c=>c.past&&dOff(c.start)===0).sort((x,y)=>x.start-y.start);
    if(ended.length){const ek='wk-ended';h+=`<div class="glist gend">${UI.exp.has(ek)?ended.map(c=>grHTML(c)).join('')+`<button class="morebtn" data-exp="${ek}">收起</button>`:`<button class="morebtn" data-exp="${ek}">今天已结束 ${ended.length} 局<svg><use href="#i-down"/></svg></button>`}</div>`}
    UI._scrollNow=false;$('#calView').innerHTML=h+commHTML();
    if(jump>0){const el=$(`#calView [data-wkd="${jump}"]`);el&&el.scrollIntoView({block:'start'})}
  };
  const wkMap=renderMap;renderMap=function(){return wkMap.call(this,wkItems())};
}
