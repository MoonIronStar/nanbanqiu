// 一月看球手机外壳：整屏二级页盖住底栏；入口是「发现」页顶部一条（底栏 5 格已满，方案 D9）
// 直接打开看球链接：这次不弹位置授权，免得盖住（位置状态启动时才建好，所以在路由这一步记）
{const _r=anRoute;anRoute=function(){if(NBQ_AO_ON&&aoAt())LOC.asked=true;return _r.apply(this,arguments)}}
// 弹层：手机底部弹层。onClose = 用户自己关（点背景 / ×）时先退地址那一层（UI.sheetBack 接管关闭）
function aoSheet(h,onClose){openSheet('<div class="ao-sheet">'+h+'</div>');$('#sheet .grab').style.visibility='hidden';   /* 原型 v36：看球弹层不画拖动条，下拉关闭照旧 */UI.sheetBack=onClose}
function aoSheetClose(){UI.sheetBack=null;closeSheet()}
aoStart($('#dev'),'i-back',()=>$('#introHost').insertAdjacentHTML('beforebegin',
  (i=>'<button class="ao-entry" data-ao="open"><span class="ao-em"><b>一起看澳网</b><small>'+i.sub+'</small></span><span class="ao-n'+(i.live?' live':'')+'"><b>'+i.big+'</b>'+(i.unit?'<small>'+i.unit+'</small>':'')+'</span></button>')(aoEntryInfo(Date.now()))));
