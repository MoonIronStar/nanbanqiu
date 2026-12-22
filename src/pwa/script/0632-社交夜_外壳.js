// Club Social Night 手机外壳（ADR 0034 S3）：整屏二级页盖住底栏（同地图、看球）。入口：场边顶部（0069）、发现页「今天」列表末尾（这里）。
// 直接打开 #/social 链接：这次不弹位置授权，免得盖住页面（同地图）
{const _r=anRoute;anRoute=function(){if(NBQ_SOCIAL_ON&&snAt())LOC.asked=true;return _r.apply(this,arguments)}}
// 发现页：只在「今天」那一页、日程视图，排在当天球局后面一行（澳网期间顶部只留看球入口，#1591）。renderCal 只被 0200 按全局名调，没有事先存的引用
if(NBQ_SOCIAL_ON&&typeof renderCal==='function'){const _c=renderCal;renderCal=function(){const r=_c.apply(this,arguments);try{const v=$('#calView');if(v&&UI.day===0&&UI.mode==='cal'&&!v.querySelector('[data-csn-slot]'))v.insertAdjacentHTML('beforeend',snSlot('disc'))}catch(e){console.error(e)}return r}}
snStart($('#dev'),'i-back');
