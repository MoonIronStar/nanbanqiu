/* 「我的」页重排（ADR 0027，#992）开关 NBQ_ME2_ON：正式站与测试环境默认都开（12-10 所有者定）；
 * 单机退回旧版 = localStorage nbq_ff_me2=0；后台可远程熄灭 off_me2。关着时 #meBody 与改前逐字一致。
 * P0 只登记开关；页面功能在 P1 起接入。 */
const NBQ_ME2_ON=nbqFF('NBQ_ME2_ON',(()=>{try{return localStorage.getItem('nbq_ff_me2')!=='0'}catch(_){return true}})());
