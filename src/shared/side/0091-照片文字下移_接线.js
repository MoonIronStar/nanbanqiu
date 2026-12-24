/* 场边第一次启动后补上样式（见 0071） */
if(NBQ_SBBELOW_ON&&typeof sbBoot==='function'){const _b=sbBoot;sbBoot=function(){const r=_b.apply(this,arguments);sbBelowStyle($('#sbHost'));return r}}
