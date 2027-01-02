/* ===== 「留个时间」的主动邀请：出不出、为什么（方案 docs/design/方案_留下时间_出现逻辑_v1.md §3–§5、§13.3）=====
 * 空日卡以外，所有主动邀请（逛了一圈 / 失望之后 / 打完一场）和列表尾巴都只问这里，共用一份邀请预算。
 * 全是纯函数：不碰页面 / 存储 / 时钟，现在的时刻由调用方传进来（tests/unit/avail_invite 在空沙盒里载入）。接线在 0628。 */
// 阈值只写在这一张表里；测试直接引用它，调数值只改这里
const NBQ_AVINV={DAY:864e5,GAP:7,CLOSE1:14,CLOSE2:30,CLOSE_MAX:3,STOP:30,AFTER:14,NEW_ACCT:864e5,AWAY:14,
  FROM:7,TO:22.5,MIN_SLOTS:3,DAYS:3,DWELL:20e3,IDLE:1500};
const NBQ_AVINV_KINDS=['browse','miss','after','tail'];
const NBQ_AVINV_BUSY=['lit','match','wait','booked','paused'];   // 已经在这件事里了：亮着灯 / 配上 / 等回应 / 已约好 / 暂停
/* 记忆清洗：缺的、不是数字的归 0；未来的时间按「现在」算（手机时钟往回拨时，宁可这次不出） */
function nbqAvailInviteClean(m,now){const o=m&&typeof m==='object'?m:{},r={};
  for(const k of ['at','closedAt','stopAt','afterAt']){const v=+o[k];r[k]=Number.isFinite(v)&&v>0?Math.min(v,now):0}
  for(const k of ['closes','total']){const v=Math.floor(+o[k]);r[k]=Number.isFinite(v)&&v>0?v:0}
  return r}
/* 记一件事，返回新的记忆（不改传进来的那份）。shown 真画出来了 · lit 点亮了一格 · dismiss 关掉 · stop 在「我的」停止匹配 · after 赛后卡问过 */
function nbqAvailInviteNext(m,ev,now){const r=nbqAvailInviteClean(m,now);
  if(ev==='shown')r.at=now;
  else if(ev==='lit')r.closes=0;
  else if(ev==='dismiss'){r.closes++;r.total++;r.closedAt=now}
  else if(ev==='stop')r.stopAt=now;
  else if(ev==='after')r.afterAt=now;
  return r}
/* 出不出。kind：browse 逛了一圈 · miss 失望之后 · after 打完一场 · tail 列表尾巴（不占预算）。
 * st = 调用方此刻算好的事实（state：none 没留过 / lapsed 留过现在没有 / lit / match / wait / booked / paused），mem = 这个账号的记忆（可以是脏的），now = 毫秒。返回 {show, reason}；原因按固定先后判，先中先返回 */
function nbqAvailInvite(kind,st,mem,now){st=st||{};const no=reason=>({show:false,reason}),D=NBQ_AVINV.DAY,m=nbqAvailInviteClean(mem,now),ago=t=>now-t;
  if(!NBQ_AVINV_KINDS.includes(kind)||!st.on)return no('off');
  if(!st.ready)return no('unknown');
  if(kind==='tail')return ['match','wait','booked'].includes(st.state)?no(st.state):{show:true,reason:'show'};
  if(st.anon)return no('anon');
  if(st.deep)return no('deep');
  if(NBQ_AVINV_BUSY.includes(st.state))return no(st.state);
  if(m.stopAt&&ago(m.stopAt)<NBQ_AVINV.STOP*D)return no('stopped');
  if(m.total>=NBQ_AVINV.CLOSE_MAX)return no('closed_max');
  if(m.closes>=2&&ago(m.closedAt)<NBQ_AVINV.CLOSE2*D)return no('closed_30d');
  if(m.closes>=1&&ago(m.closedAt)<NBQ_AVINV.CLOSE1*D)return no('closed_14d');
  // 打完一场是他自己打开的赛后卡里的内容：不占一次打开的名额、不受 7 天间隔和夜间限制，只看自己的 14 天
  if(kind==='after')return m.afterAt&&ago(m.afterAt)<NBQ_AVINV.AFTER*D?no('after_14d'):st.hasGame?no('has_game'):{show:true,reason:'show'};
  if(m.at&&ago(m.at)<NBQ_AVINV.GAP*D)return no('gap_7d');
  if(st.away>=NBQ_AVINV.AWAY*D)return no('away');
  if(!(st.hour>=NBQ_AVINV.FROM&&st.hour<NBQ_AVINV.TO))return no('night');
  if(kind==='browse'){const b=st.browse||{};   // 只对从没留过时间、也还没约球的人，主动问一句
    if(!(st.acctAge>=NBQ_AVINV.NEW_ACCT))return no('new_acct');
    if(!(st.openSlots>=NBQ_AVINV.MIN_SLOTS))return no('few_slots');
    if(st.hasGame)return no('has_game');
    if(st.litBefore)return no('lit_before');
    if(!st.dayHasGame)return no('empty_day');
    if(b.acted||!(b.days>=NBQ_AVINV.DAYS&&b.dwell>=NBQ_AVINV.DWELL&&b.idle>=NBQ_AVINV.IDLE))return no('not_yet')}
  if(kind==='miss'){if(st.dayLit)return no('day_lit');if(!st.dayOpen)return no('no_slot')}   // 问的是那一天：那一段已亮就不问；那天已没有能选的时段也不问
  if(st.busy)return no('busy');
  if(st.otherPrompt)return no('other_prompt');
  return {show:true,reason:'show'}}
