// 地图电脑外壳（ADR 0033）：页面铺在顶部导航下面；点别的导航就收起
function mpSheet(h,onClose){openModal('<div class="mp-sheetbox mp-web">'+h+'</div>','sm');UI.modalBack=onClose||null}
function mpSheetClose(){UI.modalBack=null;closeModal()}
mpStart(document.body,'i-l');
if(NBQ_MAP_ON)$('.nav').addEventListener('click',e=>{if(mpAt()&&e.target.closest('[data-tab],[data-a]'))mpDrop()});
