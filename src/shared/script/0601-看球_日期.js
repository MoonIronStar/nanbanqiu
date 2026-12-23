/* 倒计时写明数的是哪一天（Issue #1676 · 功能 3 · 开关 NBQ_AODATE_ON）：入口赛前阶段改为数到正赛首日并写出日期；大卡的倒计时在眉标后补日期。
 * 只包 aoEntryInfo / aoCards（纯函数结果加字）；开关关 = 原样。阶段判断（明天 / 进行中 / 回看）仍按资格赛首日，不改。 */
const AO_MAIN_DAY='2027-01-17';
const aoMD=d=>`${+d.slice(5,7)} 月 ${+d.slice(8,10)} 日`;
if(NBQ_AODATE_ON){
  const e0=aoEntryInfo;aoEntryInfo=function(now,ev){const r=e0.apply(this,arguments);if(r.k!=='pre')return r;
    const n=aoDaysTo((ev&&ev.mainStart)||AO_MAIN_DAY,aoClock(now).day);
    return{...r,big:String(n),sub:`距 ${aoMD((ev&&ev.mainStart)||AO_MAIN_DAY)}正赛开打`,date:`正赛 ${aoMD((ev&&ev.mainStart)||AO_MAIN_DAY)}`}};
  const c0=aoCards;aoCards=function(doc,now,counts){
    const cards=(doc.cards||[]).map(c=>c.big&&c.big.kind==='countdown'?{...c,eyebrow:(c.eyebrow?c.eyebrow+' · ':'')+aoMD(c.big.value)}:c);
    return c0.call(this,{...doc,cards},now,counts).map(c=>c.id==='sys-countdown'?{...c,eyebrow:c.eyebrow+' · '+aoMD((doc.event||{}).mainStart||AO_MAIN_DAY)}:c)};
}
