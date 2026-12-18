// 地图手机外壳（ADR 0033）：整屏二级页盖住底栏；入口在场边页的「网球墙」常驻话题（0623）
// 直接打开地图链接：这次不弹位置授权，免得盖住地图
{const _r=anRoute;anRoute=function(){if(NBQ_MAP_ON&&(mpAt()||/^\/(?:melbourne|sydney)\/walls\/?$|^\/w\/\d+\/?$/.test(location.pathname||'')))LOC.asked=true;return _r.apply(this,arguments)}}
// 弹层：手机底部弹层；onClose = 用户自己关（点背景 / ×）
function mpSheet(h,onClose){openSheet('<div class="mp-sheetbox">'+h+'</div>');UI.sheetBack=onClose||null}
function mpSheetClose(){UI.sheetBack=null;closeSheet()}
mpStart($('#dev'),'i-back');
