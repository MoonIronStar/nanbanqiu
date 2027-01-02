/* =====================================================================
 * 真数据 · 时间范围（全站唯一一套）：顶栏「24 小时 / 今天 / 7 / 30 / 90 / 1 年」决定所有统计页的时间窗口。
 *   每次打开后台默认「24 小时」（12-30 用户要求；不记上次选的，刷新 / 重开都回到 24 小时）。
 *   口径：「24 小时」= 此刻往前滚动 24 小时（对比上一段 = 再往前 24 小时）；其余按墨尔本日历天（不跟浏览器时区）：
 *   「N 天」= 今天往前数 N 个整天（含今天，今天只到此刻）；「今天」= 今天 0 点到此刻。
 *   统计页自己不再放范围按钮；设备筛选（全部 / 手机 / 电脑）现有统计函数都不接，真数据模式下隐藏，不摆一个按了没用的控件。
 *   纯函数 admWindow 供测试（tests/unit/admin_range.mjs）。
 * ===================================================================== */
const admMid=(y,m,d)=>{const u=new Date(Date.UTC(y,m-1,d)),Y=u.getUTCFullYear(),M=u.getUTCMonth()+1,D=u.getUTCDate(),k=[Y,M,D].join();
  for(const off of [10,11]){const t=Date.UTC(Y,M-1,D)-off*36e5;if(admYMD(t).join()===k&&admYMD(t-1).join()!==k)return t}
  return Date.UTC(Y,M-1,D)-10*36e5};   // 墨尔本当天 0 点（夏令时 UTC+11 / 标准时间 UTC+10）
const ADM_H24=0;   // 「24 小时」在 S.range 里记成 0（顶栏按钮 data-rg 会转成数字，所以不用字符串）
const ADM_RANGES=[[ADM_H24,'24 小时'],[1,'今天'],[7,'7 天'],[30,'30 天'],[90,'90 天'],[365,'1 年']];
const admIsH24=range=>range!=null&&range!==''&&+range===ADM_H24;
function admWindow(range,now){now=now==null?Date.now():+now;if(admIsH24(range))return {from:new Date(now-864e5),to:new Date(now),days:1,hours:24};const days=Math.max(1,Math.min(365,+range||30)),[y,m,d]=admYMD(now),from=admMid(y,m,d-(days-1));
  return {from:new Date(from),to:new Date(now),days}}
// 对比用的上一段：同样长、往前挪 N 个墨尔本日（「今天」= 昨天同一时刻之前；「30 天」= 再往前 30 天里同样长的一段；「24 小时」= 再往前 24 小时）
function admPrevWindow(range,now){const w=admWindow(range,now);if(w.hours)return {from:new Date(+w.from-864e5),to:new Date(+w.from),days:1,hours:24};const L=+w.to-+w.from,[y,m,d]=admYMD(+w.to),pf=admMid(y,m,d-(2*w.days-1));return {from:new Date(pf),to:new Date(pf+L),days:w.days}}
function admWindowTxt(w){if(w.hours)return '近 24 小时：'+admStamp(w.from)+' – 现在（墨尔本时间）';const f=upDate(w.from);return w.days===1?'今天 0 点 – 现在（墨尔本时间）':f+' – '+upDate(w.to)+'（墨尔本时间，含今天，今天只到此刻）'}
if(NBQ_MODE==='real'){
  S.range=ADM_H24;RANGES.length=0;ADM_RANGES.forEach(r=>RANGES.push(r));
  const _tmNav=drawNav;drawNav=function(){const r=_tmNav.apply(this,arguments);const rg=$('#rng');if(rg)rg.innerHTML=ADM_RANGES.map(x=>`<button class="${S.range===x[0]?'on':''}" data-rg="${x[0]}">${x[1]}</button>`).join('');return r};   // 真模式的 drawNav（0290）不画顶栏范围，这里补上
  const RANGE_PAGES=()=>new Set([...Object.keys(typeof STP==='object'?STP:{}),'buddystats']);
  const _tmRender=render;render=function(){const r=_tmRender.apply(this,arguments);
    const pl=$('#plat'),rg=$('#rng');if(pl)pl.style.display='none';if(rg)rg.style.display=RANGE_PAGES().has(S.page)?'':'none';return r}}
