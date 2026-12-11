/* ===== 我的网球手帐：规则（纯函数，不碰页面；tests/unit/growth_rules.mjs 在空沙盒里测）=====
 * #992 / ADR 0025 D8：逻辑从冻结原型 docs/prototypes/网球日志_v68_小进步.html 复制，改成吃服务器的形状：
 *   记录 l = {id, played_on:'YYYY-MM-DD', kind:'play'|'lesson', fmt, place, partners[], opponents[], score, dur_h, coach, lesson_kind, fee, notes:[{id, kind:'good'|'fix'|'idea', skill, body, asked_on, insights[]}]}
 *   日期一律是墨尔本当地的 'YYYY-MM-DD' 字符串，today 由调用方给（cwOf 算好），这里只做字符串 / UTC 运算，不读手机时区。 */
const GR_SK=['serve','forehand','backhand','volley','footwork','mental'];
const GR_SKW=[['正手','forehand'],['反手','backhand'],['发球','serve'],['截击','volley'],['步伐','footwork'],['脚步','footwork'],['心态','mental']];
const GR_CARE=['今天也照顾好自己。','慢慢打，开心就好。','打得好不好，都是好的一天。','记得喝水，早点睡。','有太阳的话，出去晒一晒。','累了就歇一歇，球场不会跑。'];
const grDayN=s=>Math.floor(Date.UTC(+s.slice(0,4),+s.slice(5,7)-1,+s.slice(8,10))/864e5);
const grDaysAgo=(s,today)=>grDayN(today)-grDayN(s);
const grWeekIdx=s=>Math.floor((grDayN(s)-grDayN('2020-01-06'))/7);   // 周一起算
const grIsLesson=l=>l.kind==='lesson';
const grWho=l=>[...(l.partners||[]),...(l.opponents||[])];
const grByDate=(a,b)=>b.played_on.localeCompare(a.played_on)||String(b.id).localeCompare(String(a.id));
const grAsc=(a,b)=>a.played_on.localeCompare(b.played_on)||String(a.id).localeCompare(String(b.id));
const grHours=ls=>ls.reduce((a,l)=>a+(+l.dur_h||0),0);
/* 年份筛选：range = 年份数字或 'all' */
const grInRange=(ls,range)=>range==='all'?ls.slice():ls.filter(l=>l.played_on.startsWith(String(range)));
// 默认看哪一年（ADR 0025 D11）：今年少于 5 条看「全部」，跨年那天旧记录不会消失
const grDefYear=(ls,today)=>{const y=+today.slice(0,4);return grInRange(ls,y).length<5?'all':y};
/* 比分 → 输赢：数各盘（a:b / a-b / a：b），盘多者赢；平或看不出 → null */
function grScoreRes(s){const m=String(s||'').match(/\d+\s*[:：\-]\s*\d+/g);if(!m)return null;let w=0,l=0;
  m.forEach(x=>{const[a,b]=x.split(/[:：\-]/).map(n=>+n);if(a>b)w++;else if(b>a)l++});return w>l?'win':l>w?'lose':null}
/* 自动标分项：文字里最先出现的技能词；没有 → '' */
function grAutoSkill(t){let k='',bi=1e9;t=String(t||'');GR_SKW.forEach(([w,x])=>{const i=t.indexOf(w);if(i>=0&&i<bi){bi=i;k=x}});return k}
/* 连续在打：最长连续周数；到本周（本周没打从上周算）为止的连续周数 */
function grBestStreak(ls){const w=[...new Set(ls.map(l=>grWeekIdx(l.played_on)))].sort((a,b)=>a-b);let best=0,cur=0;
  w.forEach((x,i)=>{cur=i&&x===w[i-1]+1?cur+1:1;best=Math.max(best,cur)});return best}
function grCurStreak(ls,today){const w=new Set(ls.map(l=>grWeekIdx(l.played_on))),now=grWeekIdx(today);let k=w.has(now)?now:now-1,n=0;while(w.has(k)){n++;k--}return n}
/* 出现最多的一项：[值, 次数] 或 undefined */
function grTopOf(ls,f){const m={};ls.forEach(l=>f(l).forEach(k=>{if(k!=null&&k!=='')m[k]=(m[k]||0)+1}));return Object.entries(m).sort((a,b)=>b[1]-a[1])[0]}
/* 全部笔记（带所属记录），新的在前 */
const grAllNotes=ls=>ls.flatMap(l=>(l.notes||[]).map((n,i)=>({...n,log:l,i}))).sort((a,b)=>grByDate(a.log,b.log));
/* 每位球友第一次一起打的那场：{名字:{log, i(在全部记录升序里的位置)}} */
function grFirstMeet(ls){const m={};ls.slice().sort(grAsc).forEach((l,i)=>grWho(l).forEach(w=>{if(!m[w])m[w]={log:l,i}}));return m}
/* 问候：时段 + 一句关心，不带数字；key = empty / today / yday / day */
function grGreetHour(h){return h<5?'夜深了':h<11?'早上好':h<14?'中午好':h<18?'下午好':'晚上好'}
function grGreetLine(ls,today){if(!ls.length)return{k:'empty',t:'这是你自己的网球手帐。'};
  const gap=grDaysAgo(ls.slice().sort(grByDate)[0].played_on,today);
  if(gap===0)return{k:'today',t:'今天辛苦了，好好歇一歇。'};if(gap===1)return{k:'yday',t:'昨天打完，身体还好吗？'};
  return{k:'day',t:GR_CARE[grDayN(today)%GR_CARE.length]}}
/* 回访：写过 21–120 天、asked_on 空或 ≥ 21 天前的「想改进」，旧的在前 */
function grFixDue(ls,today){return grAllNotes(ls).filter(n=>{if(n.kind!=='fix')return false;const d=grDaysAgo(n.log.played_on,today);
  return d>=21&&d<=120&&(!n.asked_on||grDaysAgo(n.asked_on,today)>=21)}).reverse()}
/* 打完没写：我（发起 / 已通过）的球局里，已结束、没取消、7 天内、没记过（logs.game_id）、没点「先不写」的，最近的一场；没有 → null。
 *   gs = [{id, on:'YYYY-MM-DD'(当地日), ended, cancelled, …}]（调用方从内存球局转好，只放我参加的） */
function grPending(gs,logs,skips,today){const done=new Set([...(logs||[]).filter(l=>!l.auto).map(l=>l.game_id).filter(Boolean),...(skips||[])]);
  return(gs||[]).filter(g=>g.ended&&!g.cancelled&&!done.has(g.id)&&grDaysAgo(g.on,today)>=0&&grDaysAgo(g.on,today)<=7).sort((a,b)=>b.on.localeCompare(a.on)||String(b.id).localeCompare(String(a.id)))[0]||null}
/* 顶部卡：打完没写 → 回访（一件 / 几件，最多 3）→ 还没记过；一次一张。
 *   c = {logs, today, pending(打完没写的球局，调用方算), firstSeen(本机点过「以后再说」)} → {n:'pending'|'check1'|'checkN'|'first', ...} 或 null */
function grPickCard(c){const ls=c.logs||[];
  if(c.pending)return{n:'pending',game:c.pending};
  const W=grFixDue(ls,c.today);if(W.length===1)return{n:'check1',notes:W};if(W.length>1)return{n:'checkN',notes:W.slice(0,3)};
  if(!ls.length&&!c.firstSeen)return{n:'first'};return null}
/* 一些日子：第 1/10/25/50/100 场、第一次双打、第一节课、第 3 个球场、第一次和 X 打（第一场里的人不算）；新的在前 */
function grMoments(ls){const all=ls.slice().sort(grAsc),nth=k=>all[k-1]&&all[k-1].played_on,first=f=>{const x=all.find(f);return x&&x.played_on},L=[];
  const add=(t,d)=>{if(d)L.push({d,t})};
  add('第 1 场球',nth(1));add('第一次双打',first(l=>l.fmt==='double'));add('第一节教练课',first(grIsLesson));
  add('第 3 个球场',(()=>{const s=new Set();for(const l of all){if(l.place)s.add(l.place);if(s.size>=3)return l.played_on}})());
  [10,25,50,100].forEach(k=>add(`第 ${k} 场球`,nth(k)));
  const seen=new Set();all.forEach((l,i)=>grWho(l).forEach(w=>{if(!seen.has(w)){seen.add(w);if(i)add(`第一次和 ${w} 打`,l.played_on)}}));
  return L.sort((a,b)=>b.d.localeCompare(a.d))}
/* 球友时间线：一人一行、一场一点，按场数多到少，最多 8 人 → [[名字, [日期…]]] */
function grFriends(ls){const m={};ls.forEach(l=>grWho(l).forEach(w=>(m[w]=m[w]||[]).push(l.played_on)));return Object.entries(m).sort((a,b)=>b[1].length-a[1].length).slice(0,8)}
/* 球场条形：按次数多到少 → [[地点, 次数]…]（没写地点的不算） */
const grPlaces=ls=>{const m={};ls.forEach(l=>{if(l.place)m[l.place]=(m[l.place]||0)+1});return Object.entries(m).sort((a,b)=>b[1]-a[1])};
/* 常一起的球友（表单一点带入）：最多 5 人 */
const grTopFriends=ls=>{const m={};ls.forEach(l=>grWho(l).forEach(w=>m[w]=(m[w]||0)+1));return Object.entries(m).sort((a,b)=>b[1]-a[1]).slice(0,5).map(x=>x[0])};
/* 每月场次：月份键 'YYYY-MM' 列表 → 次数列表 */
const grMonthCounts=(ls,months)=>months.map(k=>ls.filter(l=>l.played_on.startsWith(k)).length);
/* 年度回顾：只出有数据的帧（ADR 0025 D6，一期不出「做成小海报」）→ null（这年没记录）或 {yr, frames:[{k, …数据}]} */
function grYearReview(ls,yr){const rs=ls.filter(l=>l.played_on.startsWith(String(yr))).sort(grAsc);if(!rs.length)return null;
  const cT=k=>rs.filter(l=>(l.kind||'play')===k).length,LS=rs.filter(grIsLesson),R=grAllNotes(rs),fm=grFirstMeet(ls);
  const wkd=s=>new Date(Date.UTC(+s.slice(0,4),+s.slice(5,7)-1,+s.slice(8,10))).getUTCDay();
  const F=[{k:'total',n:rs.length,hours:Math.round(grHours(rs)),play:cT('play'),lesson:LS.length,from:rs[0].played_on,fromPlace:rs[0].place||''},
    {k:'dots',months:grMonthCounts(rs,[...Array(12)].map((_,i)=>`${yr}-${String(i+1).padStart(2,'0')}`)),topMonth:grTopOf(rs,l=>[+l.played_on.slice(5,7)]),topWeekday:grTopOf(rs,l=>[wkd(l.played_on)])}];
  const c=grTopOf(rs,l=>[l.place]);if(c)F.push({k:'place',name:c[0],n:c[1]});
  const p=grTopOf(rs,grWho);if(p)F.push({k:'buddy',name:p[0],n:p[1],news:Object.entries(fm).filter(([,o])=>o.i>0&&o.log.played_on.startsWith(String(yr))).sort((a,b)=>grAsc(a[1].log,b[1].log)).slice(0,3).map(([n,o])=>({name:n,on:o.log.played_on}))});
  if(LS.length){const cc=grTopOf(LS,l=>[l.coach]);F.push({k:'lessons',n:LS.length,fee:LS.reduce((a,l)=>a+(+l.fee||0),0),coach:cc?cc[0]:''})}
  if(R.length)F.push({k:'notes',n:R.length,ideas:R.filter(x=>x.kind==='idea').slice(0,3).map(x=>x.body)});
  const g=R.find(x=>x.kind==='good');if(g)F.push({k:'good',body:g.body,on:g.log.played_on,place:g.log.place||''});
  F.push({k:'bye'});return{yr,frames:F}}
/* 成长（P1c）：自评现在 = 最新一次；对比 = 更早的里 ≥ 150 天前最近的那次，没有就取最早那次；months = 那次是几个月前。没自评过 → null */
function grAssessPair(as,today){const a=(as||[]).filter(x=>x&&x.assessed_on).sort((x,y)=>x.assessed_on.localeCompare(y.assessed_on));if(!a.length)return null;
  const cur=a[a.length-1],o=a.slice(0,-1),old=o.filter(x=>grDaysAgo(x.assessed_on,today)>=150).pop()||o[0]||null;
  return{cur,old,months:old?Math.max(1,Math.round(grDaysAgo(old.assessed_on,today)/30)):0}}
/* 某一项的全部笔记（带所属记录），新的在前 */
const grSkillNotes=(ls,k)=>grAllNotes(ls).filter(n=>n.skill===k);
/* 有记录的年份（新的在前） */
const grYears=ls=>[...new Set(ls.map(l=>+l.played_on.slice(0,4)))].sort((a,b)=>b-a);
