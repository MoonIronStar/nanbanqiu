/* ===== Club Social Night 规则（ADR 0034 S3）：纯函数，不碰页面、不读时钟、不读手机时区 =====
 * 调用方传城市时间：today = 城市日期 'YYYY-MM-DD'，now = 城市时间当天第几分钟（0–1439）。tests/unit/social_rules.mjs 在空沙盒里载入。
 * 一场活动的样子 = GET /api/social 的 items[]：{no, date, start 'HH:MM'|null, end, access, visitors, fresh, km, venue:{id,…}}。 */
const SN_LONG=120;     // 官网没写结束时间：按开始后 2 小时算结束（方案 §4.4，草案）
const SN_SOON=90;      // 开始前 90 分钟内标「N 分钟 / N 小时后开始」
const snMin=s=>{const m=/^(\d{1,2}):(\d{2})$/.exec(s||'');return m?(+m[1])*60+(+m[2]):null};
// 能不能直接去：go = 非会员能去、不用报名；ask = 非会员能去但要先报名 / 订位；no = 只给会员或官网没写
const snGroup=x=>(x.visitors==='yes'||x.visitors==='trial')?(x.access==='drop_in'?'go':'ask'):'no';
// 结束（分钟）：结束早于开始 = 过了午夜；没写结束 = 开始 + 2 小时；没写开始 = 不知道
const snEnd=x=>{const s=snMin(x.start);if(s==null)return null;let e=snMin(x.end);if(e==null)return s+SN_LONG;if(e<=s)e+=1440;return e};
// 阶段：before / soon / live / over；没写开始时间的一直算 before（卡片上写「时间看官网」）
const snPhase=(x,now)=>{const s=snMin(x.start);if(s==null)return 'before';if(now>=snEnd(x))return 'over';if(now>=s)return 'live';return s-now<=SN_SOON?'soon':'before'};
const snTag=(x,now)=>{const p=snPhase(x,now);if(p==='live')return '已开始';if(p!=='soon')return '';const d=snMin(x.start)-now;return d<60?d+' 分钟后开始':(Math.round(d/30)/2)+' 小时后开始'};
// 详情大标题下面那行：今天这场还有多久开始（列表只在快开始时标，详情一直说）
const snLeft=(x,now)=>{const s=snMin(x.start);if(s==null||now>=snEnd(x))return '';if(now>=s)return '已开始';const d=s-now,h=Math.floor(d/60),m=d%60;return '还有 '+(h?h+' 小时'+(m?' ':''):'')+(m?m+' 分钟':'')+'开始'};
// 今天要列的：是今天的、核对不算太旧（stale = 超过 120 天，接口还没过滤，前台先挡）、还没结束
const snShow=(x,today,now)=>!!x&&x.date===today&&x.fresh!=='stale'&&snPhase(x,now)!=='over';
const snNum=(v,d)=>v==null||v===''||!isFinite(+v)?d:+v;
const snSort=(a,b)=>snNum(snMin(a.start),9999)-snNum(snMin(b.start),9999)||snNum(a.km,9999)-snNum(b.km,9999)||(+a.no)-(+b.no);
// 能直接去 = 门槛是 go 且写了开始时间；没写开始时间的不知道几点，不列（复核 7937728798：宁可少列，不能列错）
const snWalkIn=x=>snGroup(x)==='go'&&snMin(x.start)!=null;
// 进发现页和地图的：能去的（直接去 / 报名后能去）、写了开始时间、核对不太旧；今天的还没结束。只给会员的和能不能去没写的不列
const snListed=(x,today,now)=>!!x&&snGroup(x)!=='no'&&snMin(x.start)!=null&&x.fresh!=='stale'&&(x.date>today||snShow(x,today,now));
const SN_SHOW=3;   // 每个时段先露几家，别的折叠，不淹没球友局
// 一个时段里怎么放（list = [{x, fav, dist}]）：收藏的排最前；其余能直接去的、近的先露 SN_SHOW 家，剩下折叠。filtered = 开着球局筛选，全折叠
function snPick(list,filtered){const key=o=>(o.x.venue&&o.x.venue.id)||('n'+o.x.no),m=new Map();
  (list||[]).forEach(o=>{const k=key(o);if(!m.has(k))m.set(k,[]);m.get(k).push(o)});
  const clubs=Array.from(m.values()),isFav=g=>g.some(o=>o.fav),go=g=>g.some(o=>snWalkIn(o.x))?0:1,near=g=>snNum(g[0].dist,9999),
    others=clubs.filter(g=>!isFav(g)).sort((a,b)=>go(a)-go(b)||near(a)-near(b)||snSort(a[0].x,b[0].x)),n=filtered?0:SN_SHOW,
    flat=gs=>[].concat(...gs).sort((a,b)=>snSort(a.x,b.x));
  return{top:flat(clubs.filter(isFav)),show:flat(others.slice(0,n)),rest:flat(others.slice(n)),more:Math.max(0,others.length-n)}}
// 今天还是今晚：能直接去的里面有下午 5 点前开始的就说「今天」，都在晚上就说「今晚」
// 有下午 5 点前开始的、或这几场都没写开始时间 → 「今天」（不知道几点就不说晚上）
const snWord=go=>{const xs=go||[],ss=xs.map(x=>snMin(x.start)).filter(s=>s!=null);return ss.some(s=>s<17*60)||(xs.length&&!ss.length)?'今天':'今晚'};
const snWord2=go=>snWord(go).replace('今','明');   // 明天 / 明晚
// 地图图钉：同一家同一晚几场合成一个，写最早那场的时间；有一场能直接去就算绿色
function snPins(list){const m=new Map();(list||[]).forEach(x=>{const v=x.venue||{},k=v.id||('n'+x.no);if(!m.has(k))m.set(k,{key:k,venue:v,xs:[]});m.get(k).xs.push(x)});
  return Array.from(m.values()).map(p=>Object.assign(p,{go:p.xs.some(snWalkIn),start:p.xs[0].start}))}
// 词表：和 venue_sessions 的取值一一对应（tests/unit/social_rules.mjs 对 schema.sql 核对，库里加值前台少值会先红）；不认识的值不显示
const SN_KIND={social:'Social',social_comp:'Social 比赛',cardio:'Cardio 网球',round_robin:'循环赛',open_day:'开放日',come_try:'体验课'};
const SN_ACC={drop_in:'直接去，不用报名',weekly_signup:'要先报名',season_team:'赛季队内赛，要入队',booking:'要先订位',members:'只给会员',members_guest:'会员带着才能去',unknown:'官网没写怎么参加'};
const SN_VIS={yes:'可以',trial:'可以先体验',guest:'要会员带',sub_only:'只能当替补',no:'只给会员',unknown:'官网没写'};
const SN_LEVEL={all:'所有水平',beginner:'新手',intermediate:'中级',advanced:'高级',mixed:'水平不限',unknown:''};
const SN_FMT={doubles:'双打',singles:'单打',mixed_doubles:'混双',varies:'单双打都有'};
const SN_AUD={all:'',women:'女士',men:'男士',seniors:'长者',juniors:'青少年',beginners:'新手'};
const SN_INC={balls:'球',lights:'灯光',food:'吃的',drinks:'饮料',bar:'酒吧',coach:'有教练带'};
// 列表只标「例外」：能直接去的不打标签；要报名 / 订位 / 只给会员 / 限某类人的才写
const SN_NEED={weekly_signup:'需报名',season_team:'需入队',booking:'需预订',members:'限会员',members_guest:'需会员带'};
const snNeed=x=>{const g=snGroup(x);if(g==='go')return '';if(x.visitors==='guest')return '需会员带';if(g==='no')return x.visitors==='unknown'&&x.access!=='members'?'参加方式待定':'限会员';return SN_NEED[x.access]||'需报名'};
const snTags=x=>[snNeed(x),...(Array.isArray(x.audience)?x.audience:[]).filter(a=>a!=='all').map(a=>SN_AUD[a]?'限'+SN_AUD[a]:'')].filter(Boolean);
const snFee=x=>x.first_free?'首次免费':x.fee_visitor!=null&&x.fee_visitor!==''&&isFinite(+x.fee_visitor)?(+x.fee_visitor?'$'+(+x.fee_visitor):'免费'):'费用待定';
const snKm=k=>k==null||k===''||!isFinite(+k)?'':(+k<1?'1 公里内':(+k<10?(+k).toFixed(1):Math.round(+k))+' 公里');
// 详情「能不能去」那一句
const snCan=x=>{const g=snGroup(x);if(g==='go')return x.visitors==='trial'?'可以先体验，不用报名':'能去，不用报名';
  if(g==='ask')return x.access==='booking'?'能去，要先订位':x.access==='season_team'?SN_ACC.season_team:'能去，要先报名';
  return x.visitors==='guest'?'要会员带着去':x.visitors==='sub_only'?'非会员只能当替补':x.visitors==='no'||x.access==='members'?'只给会员':'能不能去，官网没写'};
// 详情底部的主按钮：nav 导航 / join 报名链接 / site 官网 / '' 不放。能直接去的就导航过去；要报名 / 订位的依次找报名链接、官网、导航；只给会员的只给官网
const snAct=(x,has)=>{const g=snGroup(x),order=g==='go'?['nav','site']:g==='ask'?['join','site','nav']:['site'];return order.find(k=>has[k])||''};
// ---- 固定场（方案 俱乐部主页与点评_产品方案.md §2；界面叫「收藏」）：本机记录 mine = { 场次号: {name, start, end, wd, fixed:true} } ----
// 本机存的东西可能是坏的 / 旧的：只认形状对的
function snCleanMine(o){const out={};if(!o||typeof o!=='object')return out;Object.keys(o).forEach(k=>{const m=o[k];if(!/^\d{1,9}$/.test(k)||!m||typeof m!=='object'||m.fixed!==true)return;
  out[k]={name:String(m.name||'').slice(0,80),start:snMin(m.start)==null?null:m.start,end:snMin(m.end)==null?null:m.end,wd:/^周[日一二三四五六]$/.test(m.wd||'')?m.wd:'',fixed:true}});return out}
