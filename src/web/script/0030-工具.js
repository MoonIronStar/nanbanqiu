/* ============================== 工具 ============================== */
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let NOW=new Date(), T0=cwDayStart(NOW);   // 回前台 / 过零点由 nbqDayRoll 更新（#997）
const BASE=cwOf(NOW).getHours()>=17?1:0;
const dayAt=(o,t='00:00')=>{const d=cwOf(T0),[h,m]=t.split(':');return cwAt(d.getFullYear(),d.getMonth(),d.getDate()+o,+h,+m)};
const WD=['周日','周一','周二','周三','周四','周五','周六'], WDE=['SUN','MON','TUE','WED','THU','FRI','SAT'];
const hm=d=>{const w=cwOf(d);return String(w.getHours()).padStart(2,'0')+':'+String(w.getMinutes()).padStart(2,'0')};
const dOff=d=>Math.round((cwDayStart(d)-T0)/864e5);
const mdText=w=>`${w.getFullYear()===cwOf(NOW).getFullYear()?'':w.getFullYear()+'年'}${w.getMonth()+1}月${w.getDate()}日`;   // 跨年带年份；w = cwOf 的结果
const relDay=d=>{const o=dOff(d),w=cwOf(d),ev=w.getHours()>=17;return o===0?(ev?'今晚':'今天'):o===1?(ev?'明晚':'明天'):o===2?'后天':o===-1?'昨天':o>2&&o<7?WD[w.getDay()]:`${mdText(w)} ${WD[w.getDay()]}`};
const dayName=o=>o===0?'今天':o===1?'明天':WD[cwOf(dayAt(o)).getDay()];
const dateLine=d=>{const o=dOff(d),w=cwOf(d);const r=o===0?'今天':o===1?'明天':o===2?'后天':o===-1?'昨天':'';return `${r?r+' · ':''}${mdText(w)} ${WD[w.getDay()]}`};
const f1=n=>(+n).toFixed(1);
const TYPE={singles:'单打',doubles:'双打',rally:'拉球'}, TYPE_EN={singles:'Singles',doubles:'Doubles',rally:'Rally'};
const CAP={singles:2,doubles:4,rally:2};
const SURF={hard:'硬地',clay:'红土',synclay:'人工红土',grass:'草地',synthetic:'人造草'};
const LEVELS=[2.5,3.0,3.5,4.0,4.5,5.0];
const RADII=[2,5,10,20,50];
const RADIUS_DEFAULT=20;   // 发现页默认只看附近 20 km（初始值与「重置」共用这一个）   // 最大 50 km，不提供“不限”
const BANDS=[['am','上午','6–12 点',0,12],['pm','下午','12–17 点',12,17],['ev','晚上','17 点后',17,24]];
const CELL_MAX=3;             // 同一格最多直接显示 3 局，其余折叠
