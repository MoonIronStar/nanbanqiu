// 比赛页电脑外壳（ADR 0041）：铺在顶部导航下面；点导航里的任何一项就收起。「我的」入口在头像菜单里
cpStart(document.body);cpEntry();
if(cpOn()){$('.nav').addEventListener('click',e=>{if(cpAt()&&e.target.closest('[data-tab],[data-a="home"]'))cpDrop()});
  const _t=toggleUmenu;toggleUmenu=function(){const r=_t.apply(this,arguments),b=$('#umenu [data-a="sbAlbum"]');if(b&&!$('#umenu [data-cp]'))b.insertAdjacentHTML('afterend','<button data-cp="open">'+CP_CUP+'网球比赛</button>');return r};
  $('#umenu').addEventListener('click',e=>{if(cpAt()&&e.target.closest('[data-tab]'))cpDrop()})}
