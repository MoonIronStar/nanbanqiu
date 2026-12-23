/* ===== 一月看球：规则（纯函数；测试 tests/unit/ao_rules.mjs）=====
 * ADR 0028：内容是一份配置（形状见 server/watch/content.mjs）。赛事时间一律按墨尔本算，不读手机时区：
 *   日期是 'YYYY-MM-DD' 字符串，时刻是 'YYYY-MM-DDTHH:MM'，直接比大小。 */
const AO_CITY=CITIES[0],AO_EVE_FROM='18:00',AO_FEW=3,AO_CARDS=6;   // 赛事固定在 CITIES 第一个城市，和用户打开哪个城市无关
function aoClock(now){const p=new Intl.DateTimeFormat('en-US',{timeZone:AO_CITY.tz,hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'})
  .formatToParts(new Date(now)).reduce((o,x)=>(o[x.type]=x.value,o),{});const day=p.year+'-'+p.month+'-'+p.day,hm=p.hour+':'+p.minute;return{day,hm,at:day+'T'+hm}}
const AO_ENTRY_EV={start:'2027-01-11',end:'2027-01-31'};   // 入口先于内容读取，用这组日期
/* 入口副标题 + 右侧日历牌（unit = 牌上沿小字，big = 大字）：倒数天数 → 明天 → 进行中 → 回看；k = 阶段，样式据此决定动不动（只在「要来了」时落球，赛期亮点） */
function aoEntryInfo(now,ev){ev=ev||AO_ENTRY_EV;const c=aoClock(now),n=aoDaysTo(ev.start,c.day);
  return c.day>ev.end?{k:'over',sub:'澳网落幕，明年再见',big:'回看',unit:'澳网'}
    :n<=0?{k:'live',live:true,sub:'今天，找人一起看球去。',big:'进行中',unit:'澳网'}
    :n===1?{k:'eve',sub:'AO 时间到，找个搭子明天见',big:'明天',unit:'倒计时'}
    :{k:'pre',sub:'AO 观赛，约个人一起去',big:String(n),unit:'倒计时'}}
const aoDaysTo=(day,today)=>Math.round((Date.parse(day+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/864e5);
const aoSessionKey=(day,night)=>day+':'+(night?'n':'d');
const aoSessionParts=k=>({day:String(k).slice(0,10),night:String(k).endsWith(':n')});
/* 五个时段：pre 赛前｜draw 签表后（已有对阵）｜eve 前一晚（18:00 起）｜day 当天｜after 赛后。
 * focus = 我最近要去的那天；没有就按整个赛事算：开赛前一晚 → 赛期内每天都是「当天」→ 收官（over）。 */
function aoPhase(doc,now,focus){const c=aoClock(now),ev=doc.event||{},over=c.day>ev.end,live=c.day>=ev.start&&!over;
  const d=focus||(live?c.day:ev.start),left=aoDaysTo(d,c.day);
  const phase=over||left<0?'after':left===0?'day':left===1&&c.hm>=AO_EVE_FROM?'eve':(doc.matches||[]).length?'draw':'pre';
  return{phase,over,live,today:c.day}}
/* 日历橙点：{日期:{sure,players}}，每天最多一个点。sure（实心）= 有公布的比赛或标了 confirmed；其余空心「可能」。
 * 有确定的人时 players 只列确定的。follows = 我关注的球员键，顺序保留。 */
function aoDots(doc,follows){const seen={};
  const put=(day,k,sure)=>{if(!(follows||[]).includes(k))return;const m=seen[day]||(seen[day]={});m[k]=m[k]||sure};
  (doc.slots||[]).forEach(s=>(s.dates||[]).forEach(d=>put(d,s.player,s.sure==='confirmed')));
  (doc.matches||[]).forEach(m=>[m.a,m.b].forEach(k=>put(aoSessionParts(m.session).day,k,true)));
  const out={};Object.keys(seen).forEach(d=>{const all=follows.filter(k=>k in seen[d]),yes=all.filter(k=>seen[d][k]);out[d]={sure:!!yes.length,players:yes.length?yes:all}});return out}
function aoDotText(doc,dot){if(!dot)return '';
  const names=dot.players.map(k=>{const p=(doc.players||[]).find(x=>x.key===k)||{};return [...(p.short||'')].length>1?p.short:p.name||p.short||k});
  return(names.length>2?names[0]+'等 '+names.length+' 人':names.join('、'))+(dot.sure?'出场':'可能出场')}
/* 人数文案：读不到 → ''（不显示数字）；0 → 还没有人；不到 3 人只说有人 */
const aoCountText=(n,what)=>n==null?'':n<=0?'还没有人':n<AO_FEW?'有人'+what:n+' 人'+what;
/* 大卡大字：返回 null = 这张卡现在不该出现（倒计时过了）。人数类读不到或不到 3 人时 text 为 ''。 */
function aoBig(card,today,counts){const b=card.big||{};
  if(b.kind==='countdown'){const n=aoDaysTo(b.value,today);return n>0?{text:String(n),unit:'天后'}:n===0?{text:'今天',unit:''}:null}
  if(b.kind==='sessionGoing'||b.kind==='playerFans'){const n=((counts||{})[b.kind]||{})[b.value];return{text:n>=AO_FEW?String(n):'',unit:card.unit||''}}
  return{text:String(b.value||''),unit:card.unit||''}}
/* 跨多天的活动进行中（卡还没下架、「看这天」却指向过去）：按钮改指今天，大字写「进行中」，开始日期挪到眉题 */
function aoOngoing(card,today){const days=(card.buttons||[]).filter(b=>b&&b.to&&b.to.kind==='day'&&b.to.value<today);if(!days.length||!(card.to>today))return card;
  const from=days[0].to.value.slice(5),big=card.big||{};
  return{...card,...(big.kind==='text'&&big.value===from?{eyebrow:from+' 起',big:{kind:'text',value:'进行中'}}:{}),buttons:card.buttons.map(b=>days.includes(b)?{...b,to:{kind:'day',value:today}}:b)}}
/* 要显示的大卡：按开始 / 结束过滤、按 order 排、限张数。一张都没有就退回「正赛开打」倒计时（开打后没有）。 */
function aoCards(doc,now,counts){const c=aoClock(now),ev=doc.event||{};
  const list=(doc.cards||[]).filter(x=>(!x.from||c.at>=x.from)&&(!x.to||c.at<x.to)).sort((a,b)=>(a.order||0)-(b.order||0))
    .map(x=>aoOngoing(x,c.day)).map(x=>({...x,big:aoBig(x,c.day,counts)})).filter(x=>x.big).slice(0,AO_CARDS);
  if(list.length||!(c.day<ev.mainStart))return list;
  const card={id:'sys-countdown',tone:1,eyebrow:AO_CITY.zh+' · 一月',title:'澳网正赛开打',body:{kind:'line',text:AO_CITY.zh+'公园'},big:{kind:'countdown',value:ev.mainStart},
    buttons:[{label:'看赛程',to:{kind:'day',value:ev.mainStart}}]};
  return[{...card,big:aoBig(card,c.day)}]}
