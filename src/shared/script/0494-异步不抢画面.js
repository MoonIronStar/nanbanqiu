/* ============================== 异步回来不抢画面 ==============================
 * 打开链接后要等数据（恢复登录、读球局、取球员卡）才能自动打开东西。等待期间用户换过页、开过弹层 / 详情 / 聊天（也是弹层）：
 *   不自动打开盖住人家，改给一个可点的入口，8 秒后自己收起。同类三次（11-29：登录刷新跳页、扫码球员卡、分享链接 /g/）。
 * 用法：等待开始时 w=lateWatch()；数据回来 lateBusy(w) ? lateChip('…',打开) : 打开()。
 *   lateWatch 可传 {own(v)：本流程自己要打开的画面，不算离开；showing()：目标正显示着 → 用户点一下把它关掉会记 w.closed}。 */
// 登录 / 填资料面板开着（看遮罩：手机端 #sheet 的 show 晚一帧才加上）
const lateAuthUp=()=>!!document.querySelector('#nbqflow')||(!!document.querySelector('#sbg.show,#mbg.show')&&!!document.querySelector('#sheet :is(#ph,#otp,#npName),#modal :is(#ph,#otp,#npName)'));
// 现在离开「干净的首页」到哪了（[] = 没离开）。去登录是走向目标，登录 / 填资料面板不算
function lateAway(own){const web=AN_BUILD!=='pwa',layers=lateAuthUp()?[]:[...document.querySelectorAll('#sbg.show,#mbg.show,#pop.show')].map(e=>e.id);
  return[UI.tab!=='disc'&&UI.tab,UI.detail,web&&UI.sel,web&&UI.selVenue,web&&UI.landing,...layers].filter(v=>v&&!(own&&own(v)))}
const LATE=new Set();
function lateReset(w){w.moved=false;w.tab=UI.tab;w.base=lateAway(w.own)}   // 以现在停的地方为准（本来就开着的不算）
function lateWatch(o){const w=Object.assign({},o);lateReset(w);LATE.add(w);return w}
// 页签和起点不一样也算（含切回首页，lateAway 看不出这一种，#1147；调用处不用自己再比页签）
function lateMoved(w){if((UI.tab!==w.tab&&!(w.own&&w.own(UI.tab)))||lateAway(w.own).some(v=>!w.base.includes(v)))w.moved=true;return!!w.moved}   // 出现过起点没有的画面就一直算（换走又换回来也算）；只关掉东西不算
const lateBusy=w=>lateMoved(w)||(!ME&&lateAuthUp());   // 弹之前问；没登录的人正开着登录面板，也别盖
// 每次点击前后各看一次
document.addEventListener('click',()=>LATE.forEach(w=>{const was=w.showing&&w.showing();setTimeout(()=>{if(was&&!w.showing())w.closed=true;lateMoved(w)},0)}),true);
const lateChipOff=()=>{const c=document.getElementById('lateChip');if(c){clearTimeout(c._t);c.remove()}};
function lateChip(text,open){lateChipOff();const t=document.getElementById('toast');if(!t)return;const c=document.createElement('button');c.id='lateChip';c.className='toast late-chip show';c.textContent=text+' ›';
  c.onclick=e=>{e.stopPropagation();lateChipOff();open()};t.parentNode.appendChild(c);c._t=setTimeout(lateChipOff,8000)}
