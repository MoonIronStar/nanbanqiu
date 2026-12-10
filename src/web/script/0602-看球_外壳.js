// 一月看球电脑外壳：页面铺在顶部导航下面；入口是导航里加一项。点别的导航就收起
aoStart(document.body,'i-l',()=>{$('#tabs').insertAdjacentHTML('beforeend','<button data-ao="open">看球</button>');
  $('.nav').addEventListener('click',e=>{if(aoAt()&&e.target.closest('[data-tab],[data-a]'))aoDrop()})});
