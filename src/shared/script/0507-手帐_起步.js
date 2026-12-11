/* ===== 手帐起步页（#1288 第 1 项，ADR 0025 D11）：0 条记录时 = 快速记录、第一笔手记、自评卡 =====
 * 条数按全部记录算，和所选年份无关。快速记录只问日期（不预选）和球场（可不选）；单双打留空，不替用户编。
 * 选择放 SZ.qk（只在内存，重画 / 写失败后还在；换账号清掉）；点选只改 DOM，不重画（系统日期滚轮开着时重画会把它关掉）。 */
const szStartCover=(back)=>`<section class="sz-hero">${back}<div class="sz-bar"><span class="sz-nm">我的网球手帐</span></div><div class="sz-hi">${grGreetHour(cwOf(new Date()).getHours())}${ME&&ME.name?'，'+esc(ME.name):''}<small>${szImpNote()||'从第一笔手记开始。'}</small></div></section>`;
const szQk=()=>SZ.qk||(SZ.qk={k:'',d:'',v:'',other:''});
const szUsual=()=>(ME?venChips():[]).slice(0,3).map(v=>szPlaceName(VEN[v]));
const szShift=(s,n)=>new Date(Date.parse(s)-n*864e5).toISOString().slice(0,10);
// 今天 / 昨天 / 上周六（至少两天前的最近一个周六）/ 选日期
function szQkDays(t){const wd=new Date(Date.parse(t)).getUTCDay();let n=(wd+1)%7;if(n<2)n+=7;const sat=szShift(t,n);
  return[['today','今天',t],['yday','昨天',szShift(t,1)],['sat',`上周六 ${+sat.slice(5,7)}/${+sat.slice(8)}`,sat],['pick','选日期','']]}
const szQkDate=()=>{const q=szQk(),d=szQkDays(szToday()).find(x=>x[0]===q.k);return d?d[2]||q.d:''};
function szQuick(){const q=szQk(),V=szUsual(),chip=(a,k,txt,on,x)=>`<button type="button" data-a="${a}" data-k="${k}"${x||''} class="${on?'on':''}">${esc(txt)}</button>`,else_=!V.length||q.v==='else';
  return `<section class="sz-cd sz-qk" data-card="quick"><b class="sz-ch">最近一次打球是什么时候？</b><div class="sz-qc">${szQkDays(szToday()).map(([k,n,d])=>chip('szQkDay',k,n,q.k===k,` data-d="${d}"`)).join('')}</div>
    <label class="sz-qkin"${q.k==='pick'?'':' hidden'}><input id="szQkDate" type="date" aria-label="打球日期" min="1990-01-01" max="${szToday()}" value="${esc(q.d)}"></label>
    <p class="sz-ck">在哪儿（可不选）</p>${V.length?`<div class="sz-qc">${V.map((n,i)=>chip('szQkVen',String(i),n,q.v===String(i))).join('')}${chip('szQkVen','else','别处',q.v==='else')}</div>`:''}
    <label class="sz-qkin"${else_?'':' hidden'}><input id="szQkPlace" aria-label="球场" maxlength="30" placeholder="在哪儿打的" enterkeyhint="done" value="${esc(q.other)}"></label>
    <button type="button" class="btn btn-p sz-qs" data-a="szQkSave"${szQkDate()?'':' disabled'}>记下</button><button type="button" class="sz-cl sz-qm" data-a="szQkMore">写详细一点</button></section>`}
// 第一笔手记：只列真有数据的行
function szFirstNote(){const t=szToday(),R=[],V=szUsual(),k=ME&&ME.rackets&&ME.rackets[0],g=szMyGames().filter(x=>!x.ended&&!x.cancelled).sort((a,b)=>a.start-b.start)[0];
  if(ME&&ME.joined_at){const d=szDayOf(new Date(ME.joined_at));R.push([(d.slice(0,4)===t.slice(0,4)?'':d.slice(0,4)+'年')+grMd(d),'加入南伴球'])}
  if(V.length)R.push(['常去',V.join('、')]);
  if(k)R.push(['球拍',k.series+(k.nickname?`「${k.nickname}」`:'')]);
  if(g)R.push([(a=>a<=2?szDw(g.on,t):a<7?grWd(g.on):grMd(g.on))(-grDaysAgo(g.on,t))+' '+hm(g.start),[g.place,g.who.length?'和 '+g.who.join('、'):''].filter(Boolean).join(' · '),'打完接着写']);
  return R.length?`<section class="sz-first"><b>第一笔手记</b>${R.map(([a,b,c])=>`<div><span>${esc(a)}</span><p>${esc(b)}${c?`<small>${c}</small>`:''}</p></div>`).join('')}</section>`:''}
// 快速记录占顶部卡的位置，同屏只出一张：顶部卡（打完没写 / 点完那句）在时、或不在「记录」页时不出
const szStartCard=()=>SZ.tab!=='log'||SZ.pg||SZ.bye?'':szQuick();
const szStart=()=>`<div class="sz-sw">${szFirstNote()}${GROWTH.assess.length?'':'<button class="sz-self" data-a="szAssess"><b>记下现在的手感 ›</b><span>点 6 下，不用等打球</span></button>'}</div>`;
function szQkSync(){const q=szQk(),c=document.querySelector('.sz-qk');if(!c)return;
  c.querySelectorAll('[data-a="szQkDay"],[data-a="szQkVen"]').forEach(b=>b.classList.toggle('on',b.dataset.k===(b.dataset.a==='szQkDay'?q.k:q.v)));
  c.querySelector('#szQkDate').parentNode.hidden=q.k!=='pick';c.querySelector('#szQkPlace').parentNode.hidden=!(q.v==='else'||!c.querySelector('[data-a="szQkVen"]'));
  c.querySelector('.sz-qs').disabled=!szQkDate()}
const szQkPlaceOf=()=>{const q=szQk(),V=szUsual();return q.v==='else'||!V.length?q.other.trim():V[q.v]||''};
async function szQkSave(){const d=szQkDate();if(!d)return;if(!szReady()){toast('手帐还没读到，稍等一下再试');return}
  if(d>szToday()||d<'1990-01-01'){toast(d>szToday()?'日期不能晚于今天':'日期太早了');return}
  const l=await szPost({played_on:d,kind:'play',fmt:null,place:szQkPlaceOf()||null,partners:[],opponents:[],score:null,dur_h:null,notes:[]},'记下了');if(!l)return;
  SZ.qk=null;SZ.hl=l.id;if(SZ.yr!=='all'&&!String(l.played_on).startsWith(String(SZ.yr)))SZ.yr='all';szPaint(1)}
function szQkAct(a){const d=a.dataset,q=szQk();
  if(d.a==='szQkSave'){szQkSave();return}
  if(d.a==='szQkMore'){if(!szReady()){toast('手帐还没读到，稍等一下再试');return}const on=szQkDate(),pl=szQkPlaceOf();SZ.last='play';szOpenSheet(null);
    if(on){SZ.S.date=on;const e=document.getElementById('szDate');if(e)e.value=on;const h=document.querySelector('.sz-sh .sz-st');if(h)h.textContent=grMd(on)+' '+grWd(on)}
    const p=document.getElementById('szPlace');if(p&&pl)p.value=pl;return}
  if(d.a==='szQkDay')q.k=d.k;else q.v=q.v===d.k?'':d.k;szQkSync()}
if(typeof document!=='undefined')document.addEventListener('input',e=>{const id=e.target.id;if(id!=='szQkDate'&&id!=='szQkPlace')return;szQk()[id==='szQkDate'?'d':'other']=e.target.value;szQkSync()});

/* ---- 首次打开带入（#1288 第 2 项，ADR 0025 D11）----
 * 服务器说没打开过（opened=false）才调 POST /api/growth/open，每人一次由服务器保证。SZ.imp：null 没调 / 'run' 整理中 / 'fail' 这次没成（下次打开重试）/ 数字 = 刚带入几场（离开页面就不再提示）。
 * 不走 nbqWrite：这不是用户点的动作，失败不弹提示，页面照常用。 */
function szImport(){if(!nbqOn()||NBQ_STALE||!ME||!GROWTH.ok||GROWTH.opened!==false||SZ.imp!=null)return;SZ.imp='run';const who=ME.id,mine=()=>ME&&ME.id===who;
  (async()=>{let r=null;try{r=await NBQ_NET.post('/api/growth/open',{})}catch(_){}if(!mine())return;
    if(r&&r.ok){try{await nbqRefresh()}catch(_){}if(!mine())return;GROWTH.opened=true;SZ.imp=+(r.data&&r.data.added)||0}else SZ.imp='fail';szPaint(1)})()}
const szImpNote=()=>SZ.imp>0&&GROWTH.logs.length?`已放入你在南伴球打过的 ${SZ.imp} 场。不想要的可以删。`:'';
// 这场球已经有带入的记录（本人还没保存过）：卡片和表单按那条记录走并带上它的 id，不用球局名单盖掉服务器筛过的内容
function szAsLog(g){const a=g&&GROWTH.logs.find(l=>l.auto&&l.game_id===g.id);return a?{...g,logId:a.id,on:a.played_on,fmt:a.fmt||g.fmt,place:a.place,rec:a.place,who:a.opponents,partners:a.partners,score:a.score,dur:a.dur_h}:g}
