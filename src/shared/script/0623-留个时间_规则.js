/* ===== 「留个时间」的规则（Issue #1676；方案 docs/design/方案_留个时间_展示规则_v1.html）=====
 * 全是纯函数：不碰页面 / 存储 / 时钟（tests/unit/avail_rules 在空沙盒里载入）。页面接线在 0624 / 0625。 */
// part：0 清早 · 1 上午 · 2 下午 · 3 傍晚 · 4 晚上；[叫法, 时段, 开打时间, 结束钟点]。与库里 nbq_avail_time / to 一致
const NBQ_AVAIL_PARTS=[['清早','6–9','06:00',9],['上午','9–12','09:00',12],['下午','12–17','14:00',17],['傍晚','17–19','17:30',19],['晚上','19–22','19:30',22]];
const nbqAvailKey=(day,part)=>day+'|'+part;
const nbqAvailUnkey=k=>{const[day,part]=String(k).split('|');return{day,part:+part}};
// 这个时段还能不能选：离它结束还有 1 小时以上（和库里同一条）
const nbqAvailOpenAt=(endMs,nowMs)=>endMs-36e5>nowMs;
// 钟点（0–23）落在哪一段；6 点前、22 点后没有
const nbqAvailPartOf=h=>h<6||h>=22?null:h<9?0:h<12?1:h<17?2:h<19?3:4;
/* 时间收成一句话。name(day) 给出「周二 / 今天」；各天时段不同时只说天数那一层，不逐个列 */
function nbqAvailSummary(keys,name,sep=''){
  const m={};keys.map(nbqAvailUnkey).forEach(s=>(m[s.day]=m[s.day]||[]).push(s.part));
  const days=Object.keys(m).sort();if(!days.length)return'';
  const sets=days.map(d=>m[d].sort((a,b)=>a-b).join('')),run=days.every((d,i)=>!i||Date.parse(d)-Date.parse(days[i-1])===864e5);
  const when=run&&days.length>2?`${name(days[0])}至${name(days[days.length-1])}`:days.length<4?days.map(name).join('、'):`${days.length} 天`;
  const s=sets[0],part=new Set(sets).size>1?'多个时段':s==='34'?'傍晚后':s==='01234'?'全天':[...s].map(i=>NBQ_AVAIL_PARTS[i][0]).join('、');
  return when+sep+part;
}
/* 提示条出不出现。返回原因码，只有 'show' / 'show_peer' 才出现。天数 = 球局所在城市的自然日序号 */
function nbqAvailNudge(c){
  if(!c.on)return 'off';if(c.deep)return 'deep';if(!c.ready)return 'unknown';if(!c.storage)return 'no_storage';
  if(c.marked)return 'marked';if(c.hasGame)return 'has_game';if(c.opened)return 'opened';if(c.otherPrompt)return 'other_prompt';
  if(c.today<c.mem.quietUntil)return 'quiet';if(c.mem.shownDay!==null&&c.mem.shownDay>=c.today)return 'today';
  if(!c.dayHasGames)return 'empty_day';if(c.peer&&!c.joinable)return 'show_peer';return c.seenDays>=3||c.listDone?'show':'not_enough';
}
/* 事情发生后要不要问：ev = declined（申请没排上）| cancelled（局取消）| played（打完） */
function nbqAvailAfter(c){
  if(!c.on)return 'off';if(!c.ready)return 'unknown';if(c.slotPassed!==false)return 'too_late';
  if(c.ev==='played'&&!c.attended)return 'not_attended';if(c.marked)return 'marked';if(c.hasGame)return 'has_game';
  if(c.otherPrompt)return 'other_prompt';return c.today<c.quietUntil?'quiet':'show';
}
const NBQ_AVAIL_MEM={shownDay:null,quietUntil:0,ignored:0,dismissed:0};
/* 记忆怎么变：ev = shown | tap | dismiss */
function nbqAvailNudgeNext(m,ev,today){
  const n={...m};
  if(ev==='shown'){n.shownDay=today;n.ignored++;if(n.ignored>=3){n.quietUntil=today+30;n.ignored=0}}
  if(ev==='tap')n.ignored=0;
  if(ev==='dismiss'){n.dismissed++;n.ignored=0;n.quietUntil=today+([7,30][n.dismissed-1]||36500)}
  return n;
}
/* 现成局优先：公开、有空位、水平合适、不是我的、开打时间落在我刚选的时段里。games = V() 过的球局；day(date) 给出当地日期串，hour(date) 给出当地钟点 */
function nbqAvailFit(games,keys,me,now,day,hour){
  if(!me)return null;
  return games.filter(c=>{if(c.visibility==='private'||c.status!=='open'||c.isHost||c.mine||!(c.spots>0)||+c.start<=now+36e5)return false;
    if(me.ntrp<c.ntrp_min||me.ntrp>c.ntrp_max)return false;if((c.tags||[]).includes('women')&&me.gender!=='f')return false;
    const p=nbqAvailPartOf(hour(c.start));return p!==null&&keys.has(nbqAvailKey(day(c.start),p))}).sort((a,b)=>a.start-b.start)[0]||null;
}
