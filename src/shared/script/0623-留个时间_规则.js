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
/* 失望之后的偶遇（空日 / 满员 / 没排上）：这台机器只出一次。返回原因码，只有 'show' 才出 */
function nbqAvailMeet(c){
  if(!c.on)return 'off';if(c.deep)return 'deep';if(!c.ready)return 'unknown';if(!c.storage)return 'no_storage';
  if(c.asked)return 'asked';if(c.marked)return 'marked';if(c.hasGame)return 'has_game';if(c.otherPrompt)return 'other_prompt';
  return c.openSlots?'show':'no_slot';
}
// 一点就存的两组时间：[叫法, 哪几天, 哪几段, 按钮下写的时间]。下班以后 = 周一至周五傍晚和晚上；周末白天 = 周六日上午、下午（9–17，定稿 12-29）。days = [{day,dow}]（dow 0 = 周日）
const NBQ_AVAIL_PRESETS={after:['下班以后',d=>d>0&&d<6,[3,4],'周一至周五 17–22 点'],weekend:['周末白天',d=>d===0||d===6,[1,2],'周六、周日 9–17 点']};
function nbqAvailPreset(id,days,can){const[,isDay,parts]=NBQ_AVAIL_PRESETS[id];return days.filter(d=>isDay(d.dow)).flatMap(d=>parts.map(p=>nbqAvailKey(d.day,p))).filter(can)}
/* 现成局优先：公开、有空位、水平合适、不是我的、开打时间落在我刚选的时段里。games = V() 过的球局；day(date) 给出当地日期串，hour(date) 给出当地钟点 */
function nbqAvailFit(games,keys,me,now,day,hour){
  if(!me)return null;
  return games.filter(c=>{if(c.visibility==='private'||c.status!=='open'||c.isHost||c.mine||!(c.spots>0)||+c.start<=now+36e5)return false;
    if(me.ntrp<c.ntrp_min||me.ntrp>c.ntrp_max)return false;if((c.tags||[]).includes('women')&&me.gender!=='f')return false;
    const p=nbqAvailPartOf(hour(c.start));return p!==null&&keys.has(nbqAvailKey(day(c.start),p))}).sort((a,b)=>a.start-b.start)[0]||null;
}
