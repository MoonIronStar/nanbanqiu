// Club Social Night 电脑外壳（ADR 0034 S3）：页面铺在顶部导航下面（同地图）；点别的导航就收起。入口：场边右栏最上面（0069）、发现页左栏最上面（这里）。
// renderLeft 只按全局名调（0220 等），没有事先存的引用
if(NBQ_SOCIAL_ON&&typeof renderLeft==='function'){const _l=renderLeft;renderLeft=function(){const r=_l.apply(this,arguments);try{const c=$('#colL');if(c&&UI.tab==='disc'&&!c.querySelector('[data-csn-slot]'))c.insertAdjacentHTML('afterbegin',snSlot('disc'))}catch(e){console.error(e)}return r}}
snStart(document.body,'i-l');
if(NBQ_SOCIAL_ON)$('.nav').addEventListener('click',e=>{if(snAt()&&e.target.closest('[data-tab],[data-a]'))snDrop()});
