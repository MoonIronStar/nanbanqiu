/* ===== 体验优化开关（Issue #1676，只放已决定上线的两项）=====
 * 正式站默认开（12-23 MDD1102 拍板）；本机 localStorage nbq_ff_<键>=1|0 强制开 / 关；后台「开关」页 off_<键> 远程熄灭 / 恢复（ADR 0017）。 */
const NBQ_AOROW_ON=nbqFF('NBQ_AOROW_ON',(()=>{try{return localStorage.getItem('nbq_ff_aorow')!=='0'}catch(_){return true}})());
const NBQ_AODATE_ON=nbqFF('NBQ_AODATE_ON',(()=>{try{return localStorage.getItem('nbq_ff_aodate')!=='0'}catch(_){return true}})());
