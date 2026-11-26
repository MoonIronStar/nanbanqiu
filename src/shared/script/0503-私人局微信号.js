// 私人球局「向对方展示我的微信号」开关（11-26 所有者决定先关，将来再开）：默认关；开发时 localStorage nbq_ff_privwx=1 可本地打开
const NBQ_PRIVWX_ON=nbqFF('NBQ_PRIVWX_ON',(()=>{try{return localStorage.getItem('nbq_ff_privwx')==='1'}catch(_){return false}})());
