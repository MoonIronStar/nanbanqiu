/* ===== 一月看球：全部场次页、现场指南、页脚（#1006 §9 #8 后半，开工卡「卡 #8」）=====
 * 下层地址 #/ao/schedule（压一层历史，返回键 / 左上角返回退回 #/ao；直接打开链接也行）。全部场次页就是 aoMain 里一块平时隐藏的区块，
 * 打开时给 aoMain 加 ao-sub，其余区块被样式藏起来（不重画、不重读接口，回来时横滑位置还在）。
 * 现场指南：前台静态三段（后台没有指南的编辑表单，发布出来永远是 []）。⚠ 交通、票种、链接上线前要对官网核（方案 §10）。 */
const AO_GUIDE=[['怎么去','比赛在'+AO_CITY.zh+'公园（Melbourne Park）。可以坐电车或火车到市区东边再步行进场；赛期人多，建议提早出门。具体线路、临时交通安排以官网交通页为准。'],
  ['买什么票','大球场的场次要单独的场次票；外场通票只能看外场的比赛，不能进大球场。价格和可入场范围以官网为准，别在别处买高价转售票。'],
  ['带什么','防晒霜、帽子、空水瓶、充电宝。入口有安检，能带什么、包多大都有限制，出发前看一眼官网的入场须知。']];
aoParts.push(doc=>{const days=aoDays(doc.event).filter(d=>(doc.sessions||[]).some(s=>s&&aoSessionParts(s.key).day===d));
  return `<section class="ao-sec" id="aoSched" hidden><h2 class="ao-h">全部场次</h2>${days.length?days.map(d=>`<div class="ao-sd"><button class="ao-sdh" data-ao="sday" data-d="${d}">${aoDayText(d)}<span>看这天</span></button>${(doc.sessions||[]).filter(s=>s&&aoSessionParts(s.key).day===d).sort((a,b)=>String(a.key).localeCompare(String(b.key))).map(s=>aoSessionBlock(doc,s)).join('')}</div>`).join(''):'<p class="ao-none">赛程还没公布</p>'}</section>`});
aoParts.push(()=>typeof aoFeedSec==='function'?aoFeedSec():'');   // 帖子（#16，0610）排在日历后、指南前（原型次序）
aoParts.push(()=>`<section class="ao-sec" id="aoGuide"><h2 class="ao-h">现场指南</h2>${AO_GUIDE.map(g=>`<details class="ao-gd"><summary>${g[0]}</summary><p>${esc(g[1])}</p></details>`).join('')}</section>
  <footer class="ao-foot"><p>本页由南伴球整理，非赛事官方；对阵和时间以官方公布为准。</p><p>第一次见面的搭子请约在公共场所，把行程告诉朋友。</p><p>出发前再看一次官方赛程，时间可能调整。<a href="https://ausopen.com" target="_blank" rel="noopener">ausopen.com</a></p></footer>`);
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
