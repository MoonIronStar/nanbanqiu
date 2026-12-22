// 今晚去哪打电脑外壳（ADR 0034 S3）：页面铺在顶部导航下面；入口是导航里加一项（开关只在预览站开）。点别的导航就收起
tnStart(document.body,'i-l',()=>{$('#tabs').insertAdjacentHTML('beforeend','<button data-tn-open="0">今晚去哪打</button>');
  $('.nav').addEventListener('click',e=>{if(tnAt()&&e.target.closest('[data-tab],[data-a]'))tnDrop()})});
