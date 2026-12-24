/* ===== 定位弹窗延后（NBQ_LOCLATER_ON，Issue #1676）：打开先看到球局，不弹定位；切到地图（要看远近）时才问一次 ===== */
if(NBQ_LOCLATER_ON){
  {const _g=go;go=function(tab,quiet){return _g.call(this,tab,quiet||tab==='disc')}}
  document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-mode="map"]');if(!b||LOC.asked||LOC.source==='gps')return;
    setTimeout(()=>{const s=$('#sheet');if(UI.mode==='map'&&!LOC.asked&&!(s&&s.classList.contains('show')))openLocSheet()},300)},true);
}
