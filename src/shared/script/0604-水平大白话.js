/* ===== 水平三档大白话（NBQ_PLAINLV_ON，Issue #1676）=====
 * 球局上的水平要求、筛选、发局表单说「刚入门 / 能对拉 / 能打比赛」（名字与注册页 NP_LV 一致）。
 * 个人的 UTR 数值（头像下、资料页、自己选范围）照旧，UTR 留给愿意填的人；微信链接卡片标题由服务端出，也照旧。 */
const lvWord=v=>v<=2.25?'刚入门':v<4?'能对拉':'能打比赛';
const lvWords=(lo,hi)=>lo<=UTR_MIN&&hi>=UTR_MAX?'不限':lvWord(lo)===lvWord(hi)?lvWord(lo):lvWord(lo)+'–'+lvWord(hi);
if(NBQ_PLAINLV_ON){
  lvl=c=>lvWords(c.ntrp_min,c.ntrp_max);lvTag=c=>lvl(c);LV_LAB='水平';window.nbqLvTag=lvTag;
  UB.splice(0,UB.length,[1,2.25,'刚入门'],[2.25,4,'能对拉'],[4,16.1,'能打比赛']);
  [...F.levels].forEach(i=>{if(i>=UB.length)F.levels.delete(i)});   // 之前按五档筛过的，落不进三档的丢掉
  {const _f=ngFormHTML;ngFormHTML=function(){const f=NG;let h=_f.apply(this,arguments);
    if(f.lv==='near')h=h.replace(`<b>UTR ${f1(f.mn)} – ${f1(f.mx)}</b><span>你是 ${f1(ME.ntrp)}，上下 1 以内</span>`,`<b>${lvWords(f.mn,f.mx)}</b><span>你是${lvWord(ME.ntrp)}，和你差不多</span>`);
    return h}}
}
