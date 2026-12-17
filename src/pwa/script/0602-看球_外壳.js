// 一月看球手机外壳：整屏二级页盖住底栏；入口是「发现」页顶部一条（底栏 5 格已满，方案 D9）
// 直接打开看球链接：这次不弹位置授权，免得盖住（位置状态启动时才建好，所以在路由这一步记）
{const _r=anRoute;anRoute=function(){if(NBQ_AO_ON&&aoAt())LOC.asked=true;return _r.apply(this,arguments)}}
// 弹层：手机底部弹层。onClose = 用户自己关（点背景 / ×）时先退地址那一层（UI.sheetBack 接管关闭）
function aoSheet(h,onClose){openSheet('<div class="ao-sheet">'+h+'</div>');$('#sheet .grab').style.visibility='hidden';   /* 原型 v36：看球弹层不画拖动条，下拉关闭照旧 */UI.sheetBack=onClose}
function aoSheetClose(){UI.sheetBack=null;closeSheet()}
// 网球：32 视口、半径 15；两条细缝线（1.3）从球边弯进来、用球形裁切不出界，左上一点高光
const AO_BALL='<span class="ao-ball" aria-hidden="true"><svg viewBox="0 0 32 32"><defs><radialGradient id="aoBg" cx=".34" cy=".28" r=".85"><stop offset="0" stop-color="#f4ff8a"/><stop offset=".5" stop-color="#d4f13a"/><stop offset="1" stop-color="#9fc21c"/></radialGradient></defs><circle cx="16" cy="16" r="15" fill="url(#aoBg)"/><clipPath id="aoBc"><circle cx="16" cy="16" r="15"/></clipPath><g clip-path="url(#aoBc)" fill="none" stroke="#fff" stroke-width="1.3" opacity=".92"><path d="M4.4 3.2L5.96 4.86C13.5 11 13.5 21 5.96 27.14L4.4 28.8"/><path d="M27.6 3.2L26.04 4.86C18.5 11 18.5 21 26.04 27.14L27.6 28.8"/></g><ellipse cx="11" cy="8.5" rx="4" ry="2.3" fill="#fff" opacity=".35" transform="rotate(-35 11 8.5)"/></svg></span>';
aoStart($('#dev'),'i-back',()=>$('#introHost').insertAdjacentHTML('beforebegin',
  (i=>'<button class="ao-entry" data-ao="open"><span class="ao-em"><b>一起看澳网</b><small>'+i.sub+'</small></span><span class="ao-n '+i.k+'">'+AO_BALL+'<b>'+i.big+'</b>'+(i.unit?'<small>'+i.unit+'</small>':'')+'</span></button>')(aoEntryInfo(Date.now()))));
