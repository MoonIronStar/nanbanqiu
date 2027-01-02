/* ===== 比赛页：内容五块（ADR 0041）=====
 * 一张图看懂 → 六类 → 一年的节奏 → 墨尔本有哪些 → 名词和身份；点一类进详情。
 * 只画 cpView 给的值：没有的那一行不画，整块空了就不出标题。俱乐部交队的日子永远写「俱乐部交队」。 */
const CP_AREA={east:'东区',southeast:'东南',bayside:'湾区',west:'西区',northeast:'东北',outereast:'外东',inner:'市区',all:'全城'},
  CP_DAY={mon:'周一',tue:'周二',wed:'周三',thu:'周四',fri:'周五',sat:'周六',sun:'周日'},
  CP_FMT={singles:'单打',doubles:'双打',singles_doubles:'单打加双打',mixed:'混双'},CP_ENTRY={solo:'一个人能报',pair:'两个人一起报',club:'要先找俱乐部'},CP_PER={player:'每人',team:'每队',match:'每场',night:'每晚'},
  CP_CLOCK=[['self','时间自己约'],['once','单次，打完就走'],['weekly','每周固定，打一季']];
const cpMD=d=>(+d.slice(5,7))+' 月 '+(+d.slice(8))+' 日',cpFee=f=>'$'+f.min+(f.max&&f.max!==f.min?'–'+f.max:'')+' / '+CP_PER[f.per].slice(1);
const cpLink=(u,t)=>`<a class="cp-link" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(t||'官方页面')}</a>`;
const cpKV=rows=>{const r=rows.filter(x=>x[1]);return r.length?`<dl class="cp-kv">${r.map(x=>`<dt>${esc(x[0])}</dt><dd>${esc(x[1])}</dd>`).join('')}</dl>`:''};
const cpOld=on=>on?'<p class="cp-old">可能有变，以官方页面为准</p>':'';
const cpVal=(f,k)=>f[k]?f[k].v:'';
function cpMapHTML(v){const has=v.types.filter(t=>t.facts.team&&t.facts.clock),rest=v.types.filter(t=>!has.includes(t));if(!has.length)return'';
  const cell=(team,clock)=>`<td>${has.filter(t=>t.facts.team.v===team&&t.facts.clock.v===clock).map(t=>`<button class="cp-chip" data-cp="type" data-v="${esc(t.id)}">${esc(t.name)}</button>`).join('')}</td>`;
  return `<section><h2>一张图看懂</h2><p class="cp-lead">差别只在两件事：要不要先有队，时间谁定。</p><table class="cp-map"><thead><tr><td></td><th scope="col">不用先有队</th><th scope="col">跟俱乐部的队</th></tr></thead><tbody>${CP_CLOCK.filter(([k])=>has.some(t=>t.facts.clock.v===k)).map(([k,t])=>`<tr><th scope="row">${t}</th>${cell('solo',k)}${cell('club',k)}</tr>`).join('')}</tbody></table>${rest.length?`<p class="cp-note">还在核对：${rest.map(t=>esc(t.name)).join('、')}</p>`:''}</section>`}
const cpTypeRows=t=>[['一个人能报吗',cpVal(t.facts,'solo')],['什么时候打',cpVal(t.facts,'when')],['大概多少钱',cpVal(t.facts,'cost')],['适合谁',cpVal(t.facts,'fit')]];
// 缺哪几行就说哪几行，不留空也不猜
const cpMiss=t=>{const m=cpTypeRows(t).filter(r=>!r[1]).map(r=>r[0]);return m.length?`<p class="cp-note">${m.length>2?'细节':m.join('、')}还在核对，以官方页面为准</p>`:''};
const cpTypesHTML=v=>`<section><h2>六类比赛</h2>${v.types.some(cpMiss)?'<p class="cp-note">没写出来的还在核对，以官方页面为准</p>':''}<div class="cp-cards">${v.types.map(t=>`<button class="cp-card" data-cp="type" data-v="${esc(t.id)}"><b>${esc(t.name)}</b><small>${esc(t.en)}</small>${cpKV(cpTypeRows(t))}</button>`).join('')}</div></section>`;
// 月份条：这一类哪几个月在打；核对过的日期列在下面
function cpYearHTML(v){const rows=v.types.filter(t=>t.facts.months),now=+v.today.slice(5,7);if(!rows.length)return'';
  const ds=cpDates(v,v.comps);
  return `<section><h2>一年的节奏</h2><div class="cp-year"><div class="cp-yr cp-yh" aria-hidden="true"><span></span>${[...Array(12)].map((_,i)=>`<i${i+1===now?' class="now"':''}>${i+1}</i>`).join('')}</div>${rows.map(t=>`<div class="cp-yr"><span>${esc(t.name)}<small>${esc(cpMonths(t.facts.months.v))}</small></span>${[...Array(12)].map((_,i)=>`<i aria-hidden="true" class="${t.facts.months.v.includes(i+1)?'on':''}${i+1===now?' now':''}"></i>`).join('')}</div>`).join('')}</div><p class="cp-note">大致月份，每年略有不同</p>${ds?`<ul class="cp-dates">${ds}</ul>`:''}</section>`}
// 时间窗 + 开赛日：只列还没过去的，按日子排
function cpDates(v,comps){const out=[];for(const c of comps)for(const s of c.seasons){
    for(const w of s.windows){if(w.state==='closed')continue;const d=w.state==='before'?w.opens:w.closes;if(!d)continue;
      out.push([d,`${c.name} ${s.name}`,w.label+(w.note?'（'+w.note+'）':'')+(w.state==='before'?'开放':'截止')+(w.state==='closing'?' · 快到了':''),w.old])}
    const st=s.facts.starts;if(st&&st.v>=v.today)out.push([st.v,`${c.name} ${s.name}`,'开赛',st.old])}
  return out.sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0).slice(0,8).map(x=>`<li><b>${cpMD(x[0])}</b><span>${esc(x[1])}<small>${esc(x[2])}${x[3]?' · 可能有变':''}</small></span></li>`).join('')}
function cpCompHTML(v,c){const f=c.facts,ds=cpDates(v,[c]);
  return `<li class="cp-comp"><b>${esc(c.name)}</b><small>${esc(c.organiser.name)}${CP_AREA[c.organiser.area]?' · '+CP_AREA[c.organiser.area]:''}</small>${cpKV([['谁报名',f.entry?CP_ENTRY[f.entry.v]:''],['谁能参加',[cpVal(f,'who'),cpVal(f,'needs')].filter(Boolean).join('；')],['打什么',f.format?CP_FMT[f.format.v]:''],['时间',[f.days?f.days.v.map(d=>CP_DAY[d]).join('、'):'',cpVal(f,'time')].filter(Boolean).join('，')],['水平',cpVal(f,'level')],['费用',f.fee?cpFee(f.fee.v):''],['赛季',f.play_months?cpMonths(f.play_months.v):'']])}${ds?`<ul class="cp-dates">${ds}</ul>`:c.usual?`<p class="cp-note">${esc(c.usual)}</p>`:''}${cpOld(c.old)}<p class="cp-src">${cpLink(c.link)}<span>${cpMD(c.on)}${c.human?'核对':'从官网读取'}</span></p></li>`}
// 名录：只有两种以上取值的才出筛选
function cpListHTML(v){if(!v.comps.length)return`<section><h2>${CITY.zh}有哪些</h2><p class="cp-note">还在逐家核对。想先看，点上面任意一类里的官方页面。</p></section>`;
  const get={type:c=>[c.type],area:c=>[c.organiser.area],day:c=>c.facts.days?c.facts.days.v:[]},word={type:k=>(v.types.find(t=>t.id===k)||{}).name||k,area:k=>CP_AREA[k]||k,day:k=>CP_DAY[k]},name={type:'类型',area:'片区',day:'星期'},order=Object.keys(CP_DAY);
  const opts=k=>[...new Set(v.comps.flatMap(get[k]))].sort((a,b)=>k==='day'?order.indexOf(a)-order.indexOf(b):0),live=k=>CP.f[k]&&opts(k).includes(CP.f[k])?CP.f[k]:'';
  const rows=['type','area','day'].map(k=>{const o=opts(k);return o.length<2?'':`<div class="cp-fl" role="group" aria-label="按${name[k]}筛">${o.map(x=>`<button data-cp="f" data-k="${k}" data-v="${esc(x)}" aria-pressed="${live(k)===x}">${esc(word[k](x))}</button>`).join('')}</div>`}).join('');
  const list=v.comps.filter(c=>['type','area','day'].every(k=>!live(k)||get[k](c).includes(live(k))));
  return `<section id="cpList"><h2>${CITY.zh}有哪些</h2>${rows}${list.length?`<ul class="cp-list">${list.map(c=>cpCompHTML(v,c)).join('')}</ul>`:'<p class="cp-note">这个条件下还没有核对过的比赛，少选一个试试</p>'}<p class="cp-note">只列核实在办的，别的还在核对</p></section>`}
function cpTermsHTML(v){const one=t=>`<details><summary>${esc(t.name)}</summary><p>${esc(t.facts.text.v)}</p></details>`,ids=v.terms.filter(t=>t.identity),rest=v.terms.filter(t=>!t.identity);if(!v.terms.length)return'';
  return `<section><h2>名词${ids.length?'和身份':''}</h2>${ids.length?`<div class="cp-terms">${ids.map(one).join('')}</div>`:''}<div class="cp-terms">${rest.map(one).join('')}</div></section>`}
const cpFoot='<p class="cp-foot">非官方整理，以主办方为准。<button class="cp-link" data-a="contact">信息有误？告诉我们</button></p>';
const cpHomeHTML=v=>`<p class="cp-lead">${CITY.zh}成年人能打的比赛，一共六类。</p>${cpMapHTML(v)}${cpTypesHTML(v)}${cpYearHTML(v)}${cpListHTML(v)}${cpTermsHTML(v)}${typeof NBQ_SOCIAL_ON!=='undefined'&&NBQ_SOCIAL_ON?'<p class="cp-note">只想打着玩、不计分？<button class="cp-link" data-cp="social">去发现页看 Club Social</button></p>':''}${cpFoot}`;
function cpTypeHTML(v,t){const mine=v.comps.filter(c=>c.type===t.id),ul=(h,k)=>t.facts[k]?`<section><h2>${h}</h2><ul class="cp-ul">${t.facts[k].v.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></section>`:'',fs=Object.values(t.facts).filter(f=>f.by!=='c'),on=fs.map(f=>f.on).sort()[0];
  return `<p class="cp-lead">${esc(t.en)}</p>${cpKV(cpTypeRows(t))}${cpMiss(t)}${cpOld(Object.values(t.facts).some(f=>f.old))}${ul('怎么打','how')}${ul('要准备什么','prep')}${ul('常见误解','myths')}${mine.length?`<section><h2>${CITY.zh}有哪些</h2><ul class="cp-list">${mine.map(c=>cpCompHTML(v,c)).join('')}</ul></section>`:''}<p class="cp-src">${cpLink(t.link)}${on?`<span>${cpMD(on)}${fs.every(f=>f.by==='h')?'核对':'从官网读取'}</span>`:''}</p>${cpFoot}`}
