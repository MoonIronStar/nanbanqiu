/* =====================================================================
 * 真数据 · 球友统计（#699 第 3 项）：球友功能（NBQ_BUDDIES_ON）的使用情况。数据只来自 GET /admin/api/buddies/stats（buddy_stats）。
 *   权限 page.view（只读角色也能看汇总数字）；限城市的管理员只算自己城市；时间范围默认近 30 天，最长 366 天，按墨尔本时间。
 * ===================================================================== */
const BDS={range:30,d:null,err:null,loading:false,gen:0};
const BDS_KPIS=[['requests','发出的申请','这段时间发出的球友申请数'],['senders','发起的人','至少发过一次申请的人，去重'],['receivers','收到的人','至少收到一次申请的人，去重'],
  ['accepted_confirm','对方确认','对方点了「确认」的申请'],['accepted_mutual','互相申请','双方都发了申请，自动成为球友'],['ignored','被忽略','对方点了「忽略」（不会通知发起人）'],
  ['expired','已过期','超过 24 小时没处理'],['pending','还在等','24 小时内、还没处理'],['from_link','来自链接','通过分享链接 / 扫码发出的申请'],
  ['new_pairs','新增球友对','这段时间新成为球友的对数'],['total_pairs','累计球友对','到现在为止所有球友对数']];
const bdsN=v=>v==null?'—':(+v).toLocaleString('zh-CN');
async function bdsLoad(){if(BDS.loading)return;BDS.loading=true;const g=BDS.gen,to=new Date(),from=new Date(to-BDS.range*864e5);
  const r=await admApi('GET',`/buddies/stats?from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(to.toISOString())}`);BDS.loading=false;if(g!==BDS.gen)return;
  if(r.status===401)return toLogin('登录已过期，请重新登录');
  if(r.ok&&r.body&&r.body.stats){BDS.d=r.body.stats;BDS.err=null}else BDS.err=realErr(r);
  if(RL.me&&S.page==='buddystats')render()}
function realBuddyStatsPage(){if(!BDS.d&&!BDS.err&&!BDS.loading)bdsLoad();
  const R=[[7,'近 7 天'],[30,'近 30 天'],[90,'近 90 天'],[365,'近 1 年']],s=BDS.d;
  const bar=`<div class="rowacts" style="margin-bottom:12px;flex-wrap:wrap">${R.map(([n,l])=>`<button class="btn sm${BDS.range===n?' p':''}" data-bds="range" data-v="${n}">${l}</button>`).join('')}<button class="btn sm" data-bds="reload" style="margin-left:auto">刷新</button></div>`;
  if(BDS.err)return bar+`<div class="card nodata"><h2>读不出来</h2><p>${esc(BDS.err)} <button class="btn sm" data-bds="reload">重试</button></p></div>`;
  if(!s)return bar+`<div class="card nodata"><h2>球友统计</h2><p>读取中…</p></div>`;
  const rate=s.accept_rate==null?'—':Math.round(s.accept_rate*100)+'%',med=s.median_accept_min==null?'—':(+s.median_accept_min).toLocaleString('zh-CN',{maximumFractionDigits:1})+' 分钟';
  const kp=(l,v,d)=>`<div class="kpi" style="padding:6px 0"><div class="l">${esc(l)}</div><div class="v">${esc(v)}</div>${d?`<div class="d">${esc(d)}</div>`:''}</div>`;
  return bar+`<div class="card"><div class="ch"><b>接受情况</b><small>已有结果的申请里，成了的占比</small></div><div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(140px,1fr))">${kp('接受率',rate,'成了 ÷ 已有结果；还没有结果时显示 —')}${kp('中位接受用时',med,'只算对方确认的')}</div></div>
  <div class="card"><div class="ch"><b>申请与结果</b><small>${esc(BDS.range)} 天</small></div><div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(120px,1fr))">${BDS_KPIS.map(([k,l,d])=>kp(l,bdsN(s[k]),d)).join('')}</div></div>
  <p class="cap">数字来自数据库的统计函数 buddy_stats；按墨尔本时间。球友功能对全体关掉时（开关页「球友」）这里仍能看历史数据。</p>`}
if(NBQ_MODE==='real'){REAL_PAGES.buddystats=()=>realBuddyStatsPage();REAL_RESET.push(()=>Object.assign(BDS,{d:null,err:null,loading:false,gen:BDS.gen+1}));
  document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-bds]');if(!b)return;
    if(b.dataset.bds==='range'){BDS.range=+b.dataset.v;BDS.d=null;BDS.err=null;BDS.gen++;BDS.loading=false;render();return}
    if(b.dataset.bds==='reload'){BDS.d=null;BDS.err=null;BDS.gen++;BDS.loading=false;render()}})}
// 菜单：放在「球友」组里；只读角色也看得到
if(NBQ_MODE==='real')(()=>{const i=PAGES.findIndex(p=>p[0]==='cards');PAGES.splice(i+1,0,['buddystats','球友统计']);Object.assign(TITLES,{buddystats:'球友统计'});VIEWER_PAGES.add('buddystats')})();
