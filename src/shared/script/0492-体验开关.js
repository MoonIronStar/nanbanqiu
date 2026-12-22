/* ===== 体验优化方案 v1 的开关（Issue #1676）=====
* 每项独立一个开关：默认测试环境开、正式站关；本机 localStorage nbq_ff_<键>=1|0 强制开 / 关；后台 off_<键> 远程熄灭（ADR 0017）。
* 放在 0490（NBQ_ENV）之后；各功能文件在这之后、启动之前。单独上线某一项 = 只改它这一行的默认值。 */
const NBQ_WEEK_ON=nbqFF('NBQ_WEEK_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_week');if(v==='1'||v==='0')return v==='1'}catch(_){}return typeof NBQ_ENV!=='undefined'&&NBQ_ENV==='staging'})());
const NBQ_AOROW_ON=nbqFF('NBQ_AOROW_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_aorow');if(v==='1'||v==='0')return v==='1'}catch(_){}return typeof NBQ_ENV!=='undefined'&&NBQ_ENV==='staging'})());
const NBQ_AODATE_ON=nbqFF('NBQ_AODATE_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_aodate');if(v==='1'||v==='0')return v==='1'}catch(_){}return typeof NBQ_ENV!=='undefined'&&NBQ_ENV==='staging'})());
const NBQ_SBBELOW_ON=nbqFF('NBQ_SBBELOW_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_sbbelow');if(v==='1'||v==='0')return v==='1'}catch(_){}return typeof NBQ_ENV!=='undefined'&&NBQ_ENV==='staging'})());
const NBQ_MEPV_ON=nbqFF('NBQ_MEPV_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_mepv');if(v==='1'||v==='0')return v==='1'}catch(_){}return typeof NBQ_ENV!=='undefined'&&NBQ_ENV==='staging'})());
const NBQ_LOCLATER_ON=nbqFF('NBQ_LOCLATER_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_loclater');if(v==='1'||v==='0')return v==='1'}catch(_){}return typeof NBQ_ENV!=='undefined'&&NBQ_ENV==='staging'})());
const NBQ_SHAREQR_ON=nbqFF('NBQ_SHAREQR_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_shareqr');if(v==='1'||v==='0')return v==='1'}catch(_){}return typeof NBQ_ENV!=='undefined'&&NBQ_ENV==='staging'})());
const NBQ_GUESTJOIN_ON=nbqFF('NBQ_GUESTJOIN_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_guestjoin');if(v==='1'||v==='0')return v==='1'}catch(_){}return typeof NBQ_ENV!=='undefined'&&NBQ_ENV==='staging'})());
const NBQ_PLAINLV_ON=nbqFF('NBQ_PLAINLV_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_plainlv');if(v==='1'||v==='0')return v==='1'}catch(_){}return typeof NBQ_ENV!=='undefined'&&NBQ_ENV==='staging'})());
const NBQ_NEXTWK_ON=nbqFF('NBQ_NEXTWK_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_nextwk');if(v==='1'||v==='0')return v==='1'}catch(_){}return typeof NBQ_ENV!=='undefined'&&NBQ_ENV==='staging'})());
const NBQ_WANT_ON=nbqFF('NBQ_WANT_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_want');if(v==='1'||v==='0')return v==='1'}catch(_){}return typeof NBQ_ENV!=='undefined'&&NBQ_ENV==='staging'})());
