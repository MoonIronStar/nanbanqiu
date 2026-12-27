/* 打完之后 已定 3：徽章和球友等级的庆祝，只看结束满 48 小时的球（48 小时内还能反馈没来、撤场次，庆祝了又收回最伤感情）。
 * 只影响「判断要不要庆祝」这一步；场次数字、徽章墙、赛后卡的「第 N 场」照常。
 * 开关：预览站开、正式站关（本机 nbq_ff_cel48=1 / 0 强制开关；远程 off_cel48）。 */
const NBQ_CEL48_ON=nbqFF('NBQ_CEL48_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_cel48');if(v==='1'||v==='0')return v==='1'}catch(_){}return NBQ_ENV==='staging'})());
let CEL_CUT=0;
const _celPlayed=grPlayed;grPlayed=function(uid,now){return _celPlayed(uid,CEL_CUT||now)};
const _celCheck=bdgCheck;bdgCheck=function(force){if(!NBQ_CEL48_ON)return _celCheck(force);
  CEL_CUT=Date.now()-GR.NS_WIN;try{return _celCheck(force)}finally{CEL_CUT=0}};
