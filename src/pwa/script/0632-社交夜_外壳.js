// Club Social Night 手机外壳（ADR 0034 S3）：整屏二级页盖住底栏（同地图、看球）。入口：发现页按天列表里一行（这里）。
// 直接打开 #/social 链接：这次不弹位置授权，免得盖住页面（同地图）
{const _r=anRoute;anRoute=function(){if(NBQ_SOCIAL_ON&&snAt())LOC.asked=true;return _r.apply(this,arguments)}}
// 发现页按天列表：当天球局后面一行；当天没有还没结束的球局 = 展开。renderCal 只被 0200 按全局名调，没有事先存的引用
if(NBQ_SOCIAL_ON&&typeof renderCal==='function'){const _c=renderCal;renderCal=function(items){const r=_c.apply(this,arguments);try{const v=$('#calView');if(v&&UI.mode==='cal'){const h=snSlot('day',UI.day,!items.some(c=>!c.past));v.insertAdjacentHTML('beforeend',h)}}catch(e){console.error(e)}return r}}
snStart($('#dev'),'i-back');
