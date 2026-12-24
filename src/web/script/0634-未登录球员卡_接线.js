/* 网页端未登录「我的」左栏：示例卡放在登录卡片下面（0512） */
if(NBQ_MEPV_ON){const _p=profileHTML;profileHTML=function(){const h=_p.apply(this,arguments);return ME||typeof h!=='string'||!h.includes('data-a="login')?h:h+mePvCardHTML()}}
