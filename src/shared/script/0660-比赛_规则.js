/* ===== 比赛页：规则（纯函数，ADR 0041；测试 tests/unit/compete_rules.mjs）=====
 * 输入是 compete.json（server/compete/data.mjs publish 合成，只含可发布的值）和当前时刻，输出页面能画的东西。
 * 页面只画 cpView 的结果：过期的值在这里就没了，检查任务坏掉最多是少显示，不会显示错的。
 * 日期是墨尔本的 'YYYY-MM-DD'，时区由页面传城市的（CITY.tz），不读手机时区；截止日当天整天有效。 */
const CP_LIFE={type:180,comp:120,near:30},CP_GRACE=14,CP_NEAR=45,CP_SOON=7;
function cpToday(now,tz){const p=new Intl.DateTimeFormat('en-US',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(now)).reduce((o,x)=>(o[x.type]=x.value,o),{});return p.year+'-'+p.month+'-'+p.day}
const cpDiff=(a,b)=>Math.round((Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/864e5);   // a 到 b 几天
// 一个值现在能不能显示：ok / aging（过了复核日 14 天内，注「可能有变」）/ gone。核对日写到未来 = 数据错，不显示
function cpFresh(f,life,today){if(!f||!f.on)return'gone';const n=cpDiff(f.on,today);return n<-1?'gone':n<=life?'ok':n<=life+CP_GRACE?'aging':'gone'}
// 时间窗：开放前 45 天到截止当天，30 天就要再看一次；平时 120 天
function cpWinLife(w,today){const o=(w.facts.opens||w.facts.closes).v,c=(w.facts.closes||w.facts.opens).v;return cpDiff(today,o)<=CP_NEAR&&today<=c?CP_LIFE.near:CP_LIFE.comp}
// 状态只由日期算，从不存。少一头就不猜
function cpWinState(o,c,today){if(c&&today>c)return'closed';if(o&&today<o)return'before';if(c&&o)return cpDiff(today,c)<=CP_SOON?'closing':'open';return c&&cpDiff(today,c)<=CP_SOON?'closing':'unknown'}
const cpSeasonState=(s,e,today)=>e&&today>e?'over':s&&today<s?'before':s&&e?'on':'unknown';
const CP_WHO={player:'个人报名',pair:'搭档报名',club:'俱乐部交队'};
// 俱乐部的日子永远写成「俱乐部交队截止」，不写成报名截止
const cpWinLabel=w=>w.kind==='grading'?'分级测试':CP_WHO[w.audience]||'';
const cpMonths=ms=>{const s=new Set(ms),out=[];if(s.size===12)return'全年';for(const m of ms){if(s.has(m===1?12:m-1))continue;let e=m;while(s.has(e===12?1:e+1))e=e===12?1:e+1;out.push(m===e?m+' 月':m+'–'+e+' 月')}return out.join('、')};
function cpKeep(facts,life,today){const out={};for(const k in facts||{}){const s=cpFresh(facts[k],life,today);if(s!=='gone')out[k]={v:facts[k].v,on:facts[k].on,by:facts[k].by,old:s==='aging'}}return out}
function cpView(doc,now,tz){const today=cpToday(now,tz),F=(x,l)=>cpKeep(x.facts,l,today);
  const seasons=(doc.seasons||[]).map(x=>{const f=F(x,CP_LIFE.comp),v=k=>f[k]&&f[k].v;
    const windows=(x.windows||[]).map(w=>{const g=cpKeep(w.facts,cpWinLife(w,today),today),o=g.opens&&g.opens.v,c=g.closes&&g.closes.v;
      return o||c?{kind:w.kind,audience:w.audience,label:cpWinLabel(w),note:w.note||'',opens:o||null,closes:c||null,state:cpWinState(o,c,today),old:!!(g.opens&&g.opens.old||g.closes&&g.closes.old)}:null}).filter(Boolean);
    return{id:x.id,competition:x.competition,name:x.name,facts:f,windows,state:cpSeasonState(v('starts'),v('ends'),today)}})
    .filter(x=>x.state!=='over'&&(Object.keys(x.facts).length||x.windows.length));
  // 手上没有日期，可能是没公布，也可能是我们的过期了：只说往年，不说「没公布」
  // 在不在办说不准 = 整条不显示
  const comps=(doc.competitions||[]).map(x=>({id:x.id,type:x.type,organiser:(doc.organisers||[]).find(o=>o.id===x.organiser)||null,name:x.name,link:x.link,facts:F(x,CP_LIFE.comp)}))
    .filter(x=>x.organiser&&x.facts.running&&x.facts.running.v==='on')
    .map(x=>{const mine=seasons.filter(s=>s.competition===x.id),m=x.facts.entry_months;
      const on=Object.values(x.facts).map(f=>f.on).sort()[0];   // 最老的那个值是哪天看的
      return Object.assign(x,{seasons:mine,on,human:Object.values(x.facts).every(f=>f.by==='h'),old:Object.values(x.facts).some(f=>f.old),usual:m&&!mine.some(s=>s.windows.some(w=>w.state!=='closed'))?'往年约 '+cpMonths(m.v)+'报名，今年的日期看官方页面':''})});
  const ids=new Set(comps.map(x=>x.id));
  return{today,types:(doc.types||[]).map(x=>({id:x.id,name:x.name,en:x.en,link:x.link,facts:F(x,CP_LIFE.type)})),
    terms:(doc.terms||[]).map(x=>({id:x.id,name:x.name,identity:!!x.identity,facts:F(x,CP_LIFE.type)})).filter(x=>x.facts.text),
    comps,seasons:seasons.filter(s=>ids.has(s.competition))}}
