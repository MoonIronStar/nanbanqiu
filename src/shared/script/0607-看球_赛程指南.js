/* ===== 一月看球：全部场次页、现场指南、页脚（#1006 §9 #8 后半，开工卡「卡 #8」）=====
 * 下层地址 #/ao/schedule（压一层历史，返回键 / 左上角返回退回 #/ao；直接打开链接也行）。全部场次页就是 aoMain 里一块平时隐藏的区块，
 * 打开时给 aoMain 加 ao-sub，其余区块被样式藏起来（不重画、不重读接口，回来时横滑位置还在）。
 * 现场指南：前台静态三段，文字照原型 v36（后台没有指南的编辑表单，发布出来永远是 []）。⚠ 交通、票种、链接上线前要对官网核（方案 §10）。 */
const AO_GUIDE=[['怎么去',[['Flinders Street 站','走到 Birrarung Marr 入口'],['电车 70 或 Jolimont 站','走到 Garden Square 入口'],['Richmond 站','走到 Richmond 入口（17–24 日）']]],
  ['买什么票',[['Ground Pass','看外场比赛和园内活动'],['大球场票','分日场和夜场'],['只买了夜场','17:00 以后进园']]],
  ['带什么',[['防晒和帽子','看台很晒'],['空水瓶','园内可以接水'],['好走的鞋、充电宝','']]]];
aoParts.push(doc=>{const days=aoDays(doc.event).filter(d=>(doc.sessions||[]).some(s=>s&&aoSessionParts(s.key).day===d));
  return `<section class="ao-sec" id="aoSched" hidden><h2 class="ao-h">全部场次</h2>${days.length?days.map(d=>`<div class="ao-sd"><button class="ao-sdh" data-ao="sday" data-d="${d}">${aoDayText(d)}<span>看这天</span></button>${(doc.sessions||[]).filter(s=>s&&aoSessionParts(s.key).day===d).sort((a,b)=>String(a.key).localeCompare(String(b.key))).map(s=>aoSessionBlock(doc,s)).join('')}</div>`).join(''):'<p class="ao-none">赛程还没公布</p>'}</section>`});
aoParts.push(()=>typeof aoFeedSec==='function'?aoFeedSec():'');   // 帖子（#16，0610）排在日历后、指南前（原型次序）
aoParts.push(()=>`<section class="ao-sec" id="aoGuide"><h2 class="ao-h">现场指南</h2>${AO_GUIDE.map(g=>`<details class="ao-gd"><summary>${g[0]}<i aria-hidden="true">+</i></summary><ul>${g[1].map(x=>`<li><b>${esc(x[0])}</b>${esc(x[1])}</li>`).join('')}</ul></details>`).join('')}</section>
  <footer class="ao-foot"><p>约在园区入口这类人多的地方碰头，不要私下转账买票。</p><p>赛程可能临时调整，出发前看一眼<a href="https://ausopen.com/schedule" target="_blank" rel="noopener">官方赛程</a>。</p><p>南伴球整理，非赛事官方。</p></footer>`);
/* 地址 ↔ 全部场次 */
let AO_SCHED_PUSHED=false;
const aoSchedAt=()=>(location.hash||'')==='#/ao/schedule';
function aoSchedRoute(){const m=document.getElementById('aoMain'),s=document.getElementById('aoSched');if(!m||!s)return;const on=aoSchedAt();
  m.classList.toggle('ao-sub',on);s.hidden=!on;if(on){const p=document.getElementById('aoPage');if(p)p.scrollTop=0}}
function aoSub(){if(!aoSchedAt())return false;   // 页面左上角返回：在全部场次页时只退这一层
  if(AO_SCHED_PUSHED){AO_SCHED_PUSHED=false;history.back()}else{try{history.replaceState(null,'','#/ao')}catch(_){}aoSchedRoute()}return true}
addEventListener('hashchange',()=>{if(typeof NBQ_AO_ON!=='undefined'&&NBQ_AO_ON)aoSchedRoute()});
aoAfter.push(aoSchedRoute);   // 直接打开 #/ao/schedule：内容画出来再显示
aoClicks.sched=()=>{if(aoAt()&&!aoSchedAt()){location.hash='#/ao/schedule';AO_SCHED_PUSHED=true}};
aoClicks.sday=b=>{aoSub();const m=document.getElementById('aoMain'),x=document.getElementById('aoSched');if(m)m.classList.remove('ao-sub');if(x)x.hidden=true;AO_TO.day(b.dataset.d)};   // 先同步露出日历再滚过去，别等 hashchange
