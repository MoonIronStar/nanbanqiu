// 比赛页手机外壳（ADR 0041）：整屏二级页盖住底栏。直接打开链接时这次不弹位置授权，免得盖住页面（同看球、地图）
if(cpOn()){const _r=anRoute;anRoute=function(){if(cpAt())LOC.asked=true;return _r.apply(this,arguments)};
  const _m=renderMe;renderMe=function(){const r=_m.apply(this,arguments);if(ME)cpMeRow($('#meBody'));return r}}
cpStart($('#dev'));cpEntry();
