// 今晚去哪打手机外壳（ADR 0034 S3）：整屏二级页盖住底栏；入口是「发现」页顶部一行（在看球入口下面）。开关只在预览站开，正式入口形式随 S4（发现页「这天可以直接去」）再定
// 直接打开链接：这次不弹位置授权，免得盖住页面
{const _r=anRoute;anRoute=function(){if(NBQ_TONIGHT_ON&&tnAt())LOC.asked=true;return _r.apply(this,arguments)}}
tnStart($('#dev'),'i-back',()=>{$('#introHost').insertAdjacentHTML('beforebegin','<button class="tn-entry" data-tn-open="0"><span><b>今晚去哪打</b><small>俱乐部 social · 非会员能直接去的</small></span><i aria-hidden="true">›</i></button>')});
