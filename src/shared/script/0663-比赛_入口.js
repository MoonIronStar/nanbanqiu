/* ===== 比赛页：入口（ADR 0041）=====
 * 「发现」顶部一张可以关掉的小卡（关一次，这台设备不再出现），「我的」里一行常在。开关关 = 都没有。 */
const CP_HIDE='nbq_compete_hide',cpHidden=()=>{try{return localStorage.getItem(CP_HIDE)==='1'}catch(_){return false}};
const CP_CUP='<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4h8v6a4 4 0 0 1-8 0zM8 6H4.5c0 3 1.5 4.5 3.8 4.7M16 6h3.5c0 3-1.5 4.5-3.8 4.7M12 14v4M8.5 20h7"/></svg>';
function cpEntry(){if(!cpOn()||cpHidden()||document.querySelector('.cp-entry'))return;const h=document.getElementById('introHost');if(!h)return;
  h.insertAdjacentHTML('beforebegin',`<div class="cp-entry"><button data-cp="open"><span>${CP_CUP}</span><b>想打比赛？<small>${CITY.zh}六类比赛，一页看懂</small></b></button><button class="cp-eh" data-cp="hide" aria-label="不再显示">×</button></div>`)}
function cpEntryHide(){try{localStorage.setItem(CP_HIDE,'1')}catch(_){}document.querySelectorAll('.cp-entry').forEach(e=>e.remove())}
// 「我的」：排在最后一组（设置）前面；旧版列表插在第一组前
function cpMeRow(box){if(!cpOn()||!box)return;const list=box.querySelector('.me2'),last=list&&list.querySelector(':scope>.me2-g:last-of-type')||box.querySelector('.group');
  if(last)last.insertAdjacentHTML('beforebegin',`<div class="me2-g"><button type="button" class="me2-row" data-cp="open"><span class="me2-ico">${CP_CUP}</span><span class="me2-v"><b>网球比赛</b><small>有哪些、怎么报、什么时候打</small></span><svg class="ch"><use href="#i-ch"/></svg></button></div>`)}
