/* ===== Club Social Night 规则（ADR 0034 S3）：纯函数，不碰页面、不读时钟、不读手机时区 =====
 * 调用方传城市时间：today = 城市日期 'YYYY-MM-DD'，now = 城市时间当天第几分钟（0–1439）。tests/unit/social_rules.mjs 在空沙盒里载入。
 * 一场活动的样子 = GET /api/social 的 items[]：{no, date, start 'HH:MM'|null, end, access, visitors, fresh, km, venue:{id,…}}。 */
const SN_LONG=120;     // 官网没写结束时间：按开始后 2 小时算结束（方案 §4.4，草案）
const snMin=s=>{const m=/^(\d{1,2}):(\d{2})$/.exec(s||'');return m?(+m[1])*60+(+m[2]):null};
// 能不能直接去：go = 非会员能去、不用报名；ask = 非会员能去但要先报名 / 订位；no = 只给会员或官网没写
const snGroup=x=>(x.visitors==='yes'||x.visitors==='trial')?(x.access==='drop_in'?'go':'ask'):'no';
// 结束（分钟）：结束早于开始 = 过了午夜；没写结束 = 开始 + 2 小时；没写开始 = 不知道
const snEnd=x=>{const s=snMin(x.start);if(s==null)return null;let e=snMin(x.end);if(e==null)return s+SN_LONG;if(e<=s)e+=1440;return e};
// 阶段：before / live / over；没写开始时间的一直算 before（卡片上写「时间看官网」）
const snPhase=(x,now)=>{const s=snMin(x.start);if(s==null)return 'before';if(now>=snEnd(x))return 'over';return now>=s?'live':'before'};
// 开始前不倒计时（球友局也不写）；只在开始后标一句
const snTag=(x,now)=>snPhase(x,now)==='live'?'已开始':'';
// 今天要列的：是今天的、核对不算太旧（stale = 超过 120 天，接口还没过滤，前台先挡）、还没结束
const snShow=(x,today,now)=>!!x&&x.date===today&&x.fresh!=='stale'&&snPhase(x,now)!=='over';
const snNum=(v,d)=>v==null||v===''||!isFinite(+v)?d:+v;
const snSort=(a,b)=>snNum(snMin(a.start),9999)-snNum(snMin(b.start),9999)||snNum(a.km,9999)-snNum(b.km,9999)||(+a.no)-(+b.no);
// 能直接去 = 门槛是 go 且写了开始时间；没写开始时间的不知道几点，不列（复核 7937728798：宁可少列，不能列错）
const snWalkIn=x=>snGroup(x)==='go'&&snMin(x.start)!=null;
// 进发现页和地图的：能去的（直接去 / 报名后能去）、写了开始时间、核对不太旧；今天的还没结束。只给会员的和能不能去没写的不列
const snListed=(x,today,now)=>!!x&&snGroup(x)!=='no'&&snMin(x.start)!=null&&x.fresh!=='stale'&&(x.date>today||snShow(x,today,now));
const SN_PEEK=2;   // Club Social 默认露出几场；总数只多 1 场时全露（不出现「另外 1 家」）
// 当天的 Club Social 组（list = [{x, c, dist}]）：rows 按时间排；peek = 默认露出的（没开始的优先，仍按时间排）；
// clubs = 几家；hidden = 露出的之外还有几家（0 = 只剩同几家的别的场次）
function snPickRows(list){const rows=(list||[]).slice().sort((a,b)=>snSort(a.x,b.x)),club=o=>(o.x.venue&&o.x.venue.id)||('n'+o.x.no);
  const on=o=>!!o.c&&o.x.date===o.c.today&&snPhase(o.x,o.c.now)==='live';
  const first=rows.filter(o=>!on(o)).concat(rows.filter(on)).slice(0,SN_PEEK),peek=rows.length>SN_PEEK+1?rows.filter(o=>first.includes(o)):rows;
  const clubs=new Set(rows.map(club)).size;return{rows,peek,clubs,hidden:clubs-new Set(peek.map(club)).size}}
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
// 详情底部的主按钮（从上往下取第一个）：只给会员 / 能不能去没写 = 不放；公共假期且有电话 call；要订位 / 报名且有链接 join / site；其他不放。不放导航（12-23 所有者定）
const snAct=(x,has)=>{const g=snGroup(x);if(g==='no')return '';if(has.call)return 'call';return g==='ask'?(has.join?'join':has.site?'site':''):''};
// 详情的价格两栏：查到哪个放哪个，0 = 免费
const snPrices=x=>[['会员',x.fee_member],['非会员',x.fee_visitor]].filter(r=>r[1]!=null&&r[1]!==''&&isFinite(+r[1])).map(r=>[r[0],+r[1]?'$'+(+r[1]):'免费']);
// 能当「原网页」的链接：按顺序取第一个 https 的；总会网站首页和它的短链不算（点进去看不到这条信息）
const snSite=list=>list.find(u=>{const m=/^https:\/\/([^/?#]+)(\/[^/?#]*)?(.*)$/.exec(typeof u==='string'?u:'');return !!m&&!(/^(www\.)?tennis\.com\.au$/i.test(m[1])&&!(m[3]&&m[3]!=='/'))})||'';
/* ===== 假期：俱乐部在假期常停办或改时间。公共假期按维州规则现算（哪年都不用人维护）；只有墨尔本，悉尼上线时要按城市分 ===== */
const snUTC=(y,m,d)=>new Date(Date.UTC(y,m-1,d)),snISO=u=>u.toISOString().slice(0,10);
const snNth=(y,m,wd,n)=>snUTC(y,m,1+(wd-snUTC(y,m,1).getUTCDay()+7)%7+7*(n-1));
// 复活节星期日（公历通用算法）
function snEaster(y){const a=y%19,b=Math.floor(y/100),c=y%100,h=(19*a+b-Math.floor(b/4)-Math.floor((b-Math.floor((b+8)/25)+1)/3)+15)%30,
  l=(32+2*(b%4)+2*Math.floor(c/4)-h-c%4)%7,m=Math.floor((a+11*h+22*l)/451),n=h+l-7*m+114;return snUTC(y,Math.floor(n/31),n%31+1)}
// AFL 总决赛前的周五：每年公布，公布了在这里补一行（没公布不猜）
const SN_AFL={};
function snPubMap(y){const out=new Map(),add=(u,n)=>out.set(snISO(u),n),wkd=u=>u.getUTCDay(),e=snEaster(y),ea=k=>new Date(+e+k*864e5);
  const ny=snUTC(y,1,1);add(ny,'元旦');if(wkd(ny)===6)add(snUTC(y,1,3),'元旦补假');if(wkd(ny)===0)add(snUTC(y,1,2),'元旦补假');
  const au=snUTC(y,1,26);add(wkd(au)===6?snUTC(y,1,28):wkd(au)===0?snUTC(y,1,27):au,'澳洲国庆日');
  add(snNth(y,3,1,2),'劳动节');add(ea(-2),'耶稣受难日');add(ea(-1),'复活节星期六');add(ea(0),'复活节');add(ea(1),'复活节星期一');
  add(snUTC(y,4,25),'澳新军团日');add(snNth(y,6,1,2),'国王生日');add(snNth(y,11,2,1),'赛马节');
  const xm=snUTC(y,12,25),bx=snUTC(y,12,26);add(xm,'圣诞节');add(bx,'节礼日');
  if(wkd(xm)===6||wkd(xm)===0)add(snUTC(y,12,27),'圣诞节补假');if(wkd(bx)===6||wkd(bx)===0)add(snUTC(y,12,28),'节礼日补假');
  if(SN_AFL[y])out.set(SN_AFL[y],'AFL 决赛前周五');return out}
const snPublicHoliday=ymd=>snPubMap(+String(ymd).slice(0,4)).get(ymd)||'';
// 日期条要不要点亮（list = 当天能列出的 [{x}]）：公共假期当天的场次可能取消，只有确认过改时间 / 加场的才算
const snDotDay=list=>(list||[]).some(o=>o.x.change||!snPublicHoliday(o.x.date));
// 学校假期（首尾都算）：维州教育部学期表 vic.gov.au/school-term-dates-and-holidays-victoria；快用完时单测会红
const SN_SCHOOL=[['2026-12-19','2027-01-27'],['2027-03-26','2027-04-11'],['2027-06-26','2027-07-11'],['2027-09-18','2027-10-03'],['2027-12-18','2028-01-27'],
  ['2028-04-01','2028-04-17'],['2028-07-01','2028-07-16'],['2028-09-23','2028-10-08'],['2028-12-22','2028-12-31']];
function snHoliday(ymd){const pub=snPublicHoliday(ymd);if(pub)return{pub};const r=SN_SCHOOL.find(r=>ymd>=r[0]&&ymd<=r[1]);return r?{school:r[1]}:null}
/* ===== 球友纠错（方案 §5.3）：表单状态 + 当前活动 → 一条请求。没有任何改动 = null ===== */
const SN_JOIN={go:{access:'drop_in',visitors:'yes'},ask:{access:'weekly_signup',visitors:'yes'},members:{access:'members',visitors:'no'}};
const snJoinNow=s=>{const g=snGroup(s);return g==='go'?'go':g==='ask'?'ask':s.access==='members'||s.visitors==='no'?'members':''};
// 只有一条每周规则、且只有一个星期几时，时间能结构化改（times 是整组替换）
const snOneRule=s=>Array.isArray(s.times)&&s.times.length===1&&s.times[0].repeat==='weekly'&&(s.times[0].dow||[]).length===1?s.times[0]:null;
function snFixBody(f,s){const note=String(f.note||'').trim(),base={venue_id:s.venue&&s.venue.id,target:'session',session_no:+s.no};
  const out=(op,changes,text)=>Object.assign(base,{op},changes?{changes}:{},{evidence:Object.assign({kind:f.confirmed?'club_confirmed':'other'},text?{note:text}:{})});
  if(f.stop==='forever')return out('close',null,note);
  const ch={},r=snOneRule(s),t=f.time,num=v=>String(v==null?'':v).trim()===''?null:Number(v);
  for(const k of ['fee_member','fee_visitor']){const v=num(f[k]);if(v!==null&&v>=0&&v<=500&&v!==(s[k]==null?null:+s[k]))ch[k]=v}
  if(f.join&&f.join!==snJoinNow(s))Object.assign(ch,SN_JOIN[f.join]);
  if(r&&t&&t.dow&&t.start&&(+t.dow!==r.dow[0]||t.start!==(r.start||'')||(t.end||'')!==(r.end||'')))ch.times=[Object.assign({},r,{dow:[+t.dow],start:t.start,end:t.end||null})];
  const words=[['地点',f.place],['时间',r?'':f.when],['停办',f.stop==='once'&&f.stopDate?'停这次 '+f.stopDate:''],['补充',note]].filter(p=>String(p[1]||'').trim()).map(p=>p[0]+'：'+String(p[1]).trim()).join('｜');
  if(Object.keys(ch).length)return out('update',ch,words);
  return words?out('flag',null,words):null}
// 网址、手机号、邮箱：服务器会拒，框下先提醒（不清空）
const snBadText=v=>/(https?:\/\/|www\.|[a-z0-9-]+\.(com|net|org|au|cn|io|me|co)(\b|\/))/i.test(v)?'文字里不要带网址':/(^|\D)((\+?61|0)4\d{8}|1[3-9]\d{9})($|\D)|\S+@\S+\.\w/.test(String(v).replace(/[ ().-]/g,''))?'不要写手机号或邮箱':'';
