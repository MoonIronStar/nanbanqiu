// 一月看球电脑外壳：页面铺在顶部导航下面；入口是导航里加一项。点别的导航就收起
// 弹层：电脑居中弹窗，用法同手机（UI.modalBack 接管关闭）
function aoSheet(h,onClose){openModal('<div class="ao-sheet ao-web">'+h+'</div>','sm');UI.modalBack=onClose}
function aoSheetClose(){UI.modalBack=null;closeModal()}
aoStart(document.body,'i-l',()=>{$('#tabs').insertAdjacentHTML('beforeend','<button data-ao="open">一起看澳网</button>');
  $('.nav').addEventListener('click',e=>{if(aoAt()&&e.target.closest('[data-tab],[data-a]'))aoDrop()})});
