/* ===== 「留个时间」的画面：弹层（选时间 / 正好有一场 / 引荐）与首页卡片（原型 v12）=====
 * 状态在 0624；接进现有页面（首页、我的、详情、发局、聊天、通知）在 0626。所有点击走 data-av，不和全站的 data-a 撞。 */
const AV_HOL={'12-25':'圣诞','12-26':'节礼日','01-01':'元旦','01-26':'国庆'};
const avIc=p=>`<svg class="av-ic" viewBox="0 0 24 24">${p}</svg>`;
const AV_ICONS={check:'<path d="M5 13l4 4L19 7"/>',lock:'<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',clock:'<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
  pin:'<path d="M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',ball:'<circle cx="12" cy="12" r="8"/><path d="M6.5 6.5c3 3 3 8 0 11M17.5 6.5c-3 3-3 8 0 11"/>'};
// 入口图标：上下两行是两个人，中列上下两格同一段时间一起亮灯；所有入口同一个（样式在 0398）
{const cell=(i,c)=>`<rect class="${c}" x="${(2+i%3*7.2).toFixed(1)}" y="${(5.4+(i/3|0)*7.2).toFixed(1)}" width="5.8" height="5.8" rx="1.9"/>`,
  at=(c,cy,r)=>[cy,cy+7.2].map(y=>`<circle class="${c}" cx="12.1" cy="${y.toFixed(1)}" r="${r}"/>`).join('');
AV_ICONS.grid=[0,1,2,3,4,5].map(i=>cell(i,'av-off')).join('')+'<ellipse class="av-amb" cx="12.1" cy="11.9" rx="11.5" ry="13.5"/>'+at('av-near',8.3,5.6)+cell(1,'av-lamp')+cell(4,'av-lamp')+at('av-heart',8,2.7)}
// 渐变全页只放一份：图标会被重画多次，也可能在隐藏的页面里
{const stops=l=>l.map(([o,c,a])=>`<stop offset="${o}" class="${c}" stop-opacity="${a}"/>`).join('');
document.body.insertAdjacentHTML('beforeend',`<svg class="av-defs" aria-hidden="true" width="0" height="0"><defs><radialGradient id="av-core" cx=".5" cy=".4" r=".75">${stops([[0,'av-s-core',1],[1,'av-s-edge',1]])}</radialGradient><radialGradient id="av-warm">${stops([[0,'av-s-white',.4],[.55,'av-s-white',.13],[1,'av-s-white',0]])}</radialGradient><radialGradient id="av-halo">${stops([[0,'av-s-halo',.7],[.25,'av-s-halo',.45],[.5,'av-s-halo',.18],[.75,'av-s-halo',.05],[1,'av-s-halo',0]])}</radialGradient></defs></svg>`)}
const avGlyph=()=>`<span class="av-glyph" aria-hidden="true">${avIc(AV_ICONS.grid)}</span>`;
const avWhen=i=>{const d=new Date(i.starts_at);return `${avDayName(i.day)}${NBQ_AVAIL_PARTS[i.part][0]}`};
const avDate=d=>`${WD[cwOf(d).getDay()]} ${cwOf(d).getMonth()+1}月${cwOf(d).getDate()}日`;

/* 手机空日卡（定稿 12-29）：① 只说事实、格子是暗的 → ② 停一下两格亮起，才请人留时间（接线在 0626） */
const avEmptyHTML=(title,day,lit)=>`<div class="av-empty${lit?' lit':''}">${avGlyph()}<b>${title}</b><p>${lit?'还有一种遇见方式：留下想打球的时间。<br>有合适的球友就告诉你，没有也不打扰。':'换一天看看，或自己发起一场'}</p>${lit?'<button type="button" class="btn btn-p" data-av="meetGo">留下时间</button>':''}<button type="button" class="btn ${lit?'btn-link av-alt':'btn-p'}" data-a="create" data-ngday="${day}">发起一局</button></div>`;

/* 方向 B（NBQ_AVAIL_DAY_ON）：第一眼就完整，之后不换字；这天还能选的时段一行一格，点亮 = 留下（接线在 0626 avLamp）。清早太少用，留在「我的」里的时间格 */
const avDayParts=o=>[1,2,3,4].filter(r=>avSlotOpen(o,r)&&!avBusyAt(nbqAvailKey(avDay(o),r)));
// 上周同一天同一段留过（AV.st.last 是过去 7 天留过的时段）：只轻轻写「上周也留过」
const avPrev=k=>{const s=nbqAvailUnkey(k),[y,m,d]=s.day.split('-').map(Number),w=new Date(Date.UTC(y,m-1,d-7)).toISOString().slice(0,10);return !!(AV.st&&(AV.st.last||[]).some(x=>x.day===w&&x.part===s.part))};
/* 配上以后（F2，方案 v2 §3）：那一格同一行亮起第二盏灯——配上了「有人也空着」，回了想打「等回应 · 几点前」；没成就在下次看到时第二盏灯慢慢熄掉，不配文字 */
const avMet=(k,lit)=>{const i=avIntro();if(i&&!i.game_id&&nbqAvailKey(i.day,i.part)===k)return{i,st:i.mine==='yes'?'wait':'match',now:!avMem().done.includes('met:'+i.id)||avJust(AV.metAt,i.id)};   // 刚亮起的 1.5 秒里重画也接着演完
  const m=avMem().met;return lit&&(m&&m.k===k&&!(i&&i.id===m.id)||avJust(AV.goneAt,k))?{st:'gone'}:null};
const avJust=(x,v)=>!!(x&&x.v===v&&Date.now()-x.t<1500);
const avRowHTML=(k,r,n,lit)=>{const met=avMet(k,lit);
  if(met&&met.st!=='gone'){const d=new Date(+new Date(met.i.starts_at)-72e5);
    return `<button type="button" class="av-row on ${met.st}${met.now?' met-now':''}" data-av="open" data-k="${k}" data-i="${esc(met.i.id)}" style="--n:${n}"><b>${NBQ_AVAIL_PARTS[r][0]}</b><small>${NBQ_AVAIL_PARTS[r][1]}</small><em>${met.st==='wait'?`等回应 · ${hm(d)} 前`:'有人也空着'}</em><i class="av-dot av-dot2" aria-hidden="true"></i><i class="av-dot" aria-hidden="true"></i></button>`}
  const peer=!lit&&AV.peers&&AV.peers.has(k),prev=!lit&&!peer&&avPrev(k);return `<button type="button" class="av-row${lit?' on':''}${peer?' peer':''}${prev?' prev':''}${met?' met-gone':''}" data-av="lamp" data-k="${k}" aria-pressed="${lit}" style="--n:${n}"><b>${NBQ_AVAIL_PARTS[r][0]}</b><small>${NBQ_AVAIL_PARTS[r][1]}</small><em>${lit?'已留':peer?'有人也空着':prev?'上周也留过':''}</em>${met?'<i class="av-dot av-dot2" aria-hidden="true"></i>':''}<i class="av-dot" aria-hidden="true"></i></button>`};
const avDayHTML=(title,o,wake)=>{const day=avDay(o),lit=avLitSet();
  return `<div class="av-empty av-day${wake?' wake':''}"><b>${title}</b><p>留下方便的时段，遇到同样有空的球友就告诉你</p><div class="av-rows" role="group" aria-label="有空的时段">${avDayParts(o).map((r,i)=>{const k=nbqAvailKey(day,r);return avRowHTML(k,r,i,lit.has(k))}).join('')}</div>${AV.dayErr?'<p class="av-err">没存上，再点一下</p>':AV.st&&AV.st.paused&&lit.size?'<p class="av-note av-pause">最近两次引荐没回应，匹配先停一下<button type="button" class="av-go" data-av="resume">继续</button></p>':AV.teach?'<p class="av-note">只有你自己看得到 · 再点一下取消</p>':''}<button type="button" class="btn btn-link av-alt" data-a="create" data-ngday="${o}">发起一局</button></div>`};

// 约上之后，手机首页顶上的小卡（只在已约好、还没开打完时出）
const avBookedHTML=(i,d)=>`<button type="button" class="av-booked-top" data-av="open">${avGlyph()}<span><b>已约好 · ${avDayName(i.day)} ${hm(d)}</b><small>${avName(i.other)} · 单打</small></span><em>查看</em></button>`;

/* ---------- 弹层 ---------- */
const avPresetKeys=id=>nbqAvailPreset(id,Array.from({length:7},(_,o)=>{const day=avDay(o);return{day,dow:new Date(day+'T00:00:00Z').getUTCDay()}}),
  k=>{const s=nbqAvailUnkey(k);return avSlotOpen(avOff(s.day),s.part)&&!avBusyAt(k)});
function avMeetOpen(){avOpenSheet('meet')}
// 设好就退场：小图标飞向「我的」，以后从那里改
function avFly(){const t=document.querySelector('[data-tab="me"]');if(!t||!document.body.animate||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
  const e=document.createElement('div');e.className='av-fly';e.innerHTML=avGlyph();document.body.appendChild(e);
  const r=t.getBoundingClientRect(),a=e.getBoundingClientRect(),dx=r.left+r.width/2-a.left-a.width/2,dy=r.top+r.height/2-a.top-a.height/2;
  e.animate([{transform:'none',opacity:1},{transform:`translate(${dx}px,${dy}px) scale(.45)`,opacity:.2}],{duration:800,delay:250,easing:'cubic-bezier(.5,0,.3,1)',fill:'both'}).onfinish=()=>e.remove()}
const avMeetHTML=(title,sub,body)=>`${avX()}<div class="av-meet">${avGlyph()}<div class="sh-t">${title}</div><p class="sh-s">${sub}</p>${body}</div>`;
// 上一次留过的时间挪到下一个同一天同一段（只取还能选、没被球局占着的）
const avNextWeek=()=>(AV.st&&AV.st.last||[]).map(s=>{const[y,m,d]=s.day.split('-').map(Number),day=new Date(Date.UTC(y,m-1,d+7)).toISOString().slice(0,10),o=avOff(day),k=nbqAvailKey(day,s.part);
  return o>=0&&avSlotOpen(o,s.part)&&!avBusyAt(k)?k:null}).filter(Boolean);
// 只填进格子，不自动保存；已经有留着的时间就不出
function avAgainHTML(){const k=AV.sel.size?[]:avNextWeek();if(!k.length)return'';
  return `<button type="button" class="av-again" data-av="same">沿用上次 · ${k.map(avSlotName).join('、')}</button>`}
function avGrid(){
  const days=Array.from({length:7},(_,o)=>avDay(o)),busy=new Set();
  if(ME)GAMES.map(V).filter(c=>(c.isHost||c.mine==='approved')&&c.status!=='cancelled'&&!c.past).forEach(c=>{const p=nbqAvailPartOf(avHour(c.start));if(p!==null)busy.add(nbqAvailKey(avIso(c.start),p))});
  let h=`<div class="av-grid" role="group" aria-label="有空的时间"><span></span>${days.map((d,o)=>`<div class="av-dh">${o===0?'今天':avDayName(d)}<b>${+d.slice(8)}</b><s>${AV_HOL[d.slice(5)]||''}</s></div>`).join('')}`;
  NBQ_AVAIL_PARTS.forEach(([name,range],r)=>{h+=`<div class="av-th">${name}<small>${range}</small></div>`;
    days.forEach((d,o)=>{const k=nbqAvailKey(d,r),open=avSlotOpen(o,r),b=busy.has(k),on=AV.draft.has(k),cls=!open?'off':b?'busy':on?'on':AV.hl.has(k)?'hl':'';
      h+=`<button type="button" class="av-cell ${cls}" data-k="${k}"${!open||b?' disabled':''} aria-pressed="${on}" aria-label="${avDayName(d)}${name}${b?'，你有球局':''}">${!open?'–':b?'你有<br>球局':''}</button>`})});
  return h+'</div>';
}
const avSaveLabel=()=>AV.sel.size?AV.draft.size?'保存修改':'清空并停止匹配':AV.draft.size?`保存 · ${AV.draft.size} 个时间`:'请选择时间';
const avCanSave=()=>!AV.saving&&!!(AV.draft.size||AV.sel.size);
// 回复最晚到几点（开打前 2 小时，和库里 nbq_avail_open 一致）；清早档算出来是夜里，改写成相对说法
const avDue=i=>{const d=new Date(+new Date(i.starts_at)-72e5);return avHour(d)<6?'':`${avDayName(avIso(d))} ${hm(d)}`};
const AV_FOOT='时间仅自己可见。';
const avName=o=>esc(o.nickname||'球友');
const avLv=o=>o.utr!=null?'UTR '+f1(+o.utr):'';
// 见面理由最多一行，取第一条成立的；只用手上现有的数据，不说场数（前台拿到的历史不一定全）
const avWhy=o=>typeof playedCount==='function'&&ME&&playedCount(ME.id,o.id)>0?'曾一起打球':o.utr!=null&&ME&&ME.ntrp!=null&&Math.abs(o.utr-ME.ntrp)<=0.5?'水平相近':'';
/* 揭晓 → 认识 → 想打 → 等回应 → 已约好（原型 v3）。两格 = 两个人的同一段时间 */
// 两人都想打：两盏灯靠拢、合成一个网球（逐帧图 B3，约 0.9 秒，只在这一屏演一次）
const avBallHTML=()=>`<div class="av-merge" aria-hidden="true"><i class="l"></i><i class="r"></i><b class="shade"></b><b class="ring"></b><svg class="av-ball" viewBox="0 0 48 48"><defs><radialGradient id="av-felt" cx=".34" cy=".28" r=".85"><stop offset="0" class="av-s-white" stop-opacity=".55"/><stop offset=".55" class="av-s-white" stop-opacity="0"/><stop offset="1" class="av-s-edge" stop-opacity=".22"/></radialGradient></defs><circle cx="24" cy="24" r="22"/><circle class="hl" cx="24" cy="24" r="22"/><g transform="rotate(-22 24 24)"><path d="M9 9 C20 17 20 31 9 39"/><path d="M39 9 C28 17 28 31 39 39"/></g></svg></div>`;
const avDuo=mode=>`<div class="av-duo ${mode}" aria-hidden="true"><i></i><i></i><i></i><i></i><i class="me"></i><i class="ta"></i></div>`;
const avCourt=i=>i.courts&&i.courts[0]?esc(i.courts[0]):i.area?esc(i.area)+' 附近':'场地待定';
const avInfo=i=>{const d=new Date(i.starts_at);return `<dl class="av-info"><div><dt>时间</dt><dd>${avDate(d)} ${hm(d)}</dd></div><div><dt>附近</dt><dd>${avCourt(i)}</dd></div><div><dt>打法</dt><dd>单打 1 小时</dd></div></dl>`};
const avSteps=now=>`<ol class="av-steps">${['你点「想打」（对方看不到你的回答）','对方也想打，才算约上','确认场地，按时开打'].map((t,k)=>`<li${k===now?' class="now"':''}>${t}</li>`).join('')}</ol>`;
// 手机端弹层右上角的 ×（电脑端的弹窗自带）
const avX=()=>avWebShell()?'':'<button type="button" class="av-x av-close" data-av="close" aria-label="关闭">×</button>';
function avSheetHTML(){
  const n=AV.sheet,i=avIntro();
  if(n==='meet')return avMeetHTML('还有一种遇见方式','留下想打球的时间，<br>遇到合得来的球友，第一时间告诉你。','<button type="button" class="btn btn-p w100" data-av="meetGo">留下时间</button><button type="button" class="btn btn-link w100" data-av="meetNo">暂不需要</button>');
  if(n==='meetPick')return avMeetHTML('哪些时间方便打球','有合适的球友时通知你',Object.entries(NBQ_AVAIL_PRESETS).map(([k,[name,,,span]])=>`<button type="button" class="av-opt" data-av="preset" data-p="${k}"${!AV.saving&&avPresetKeys(k).length?'':' disabled'}>${name}<small>${span}</small></button>`).join('')+`<button type="button" class="av-go" data-av="own">自己选</button>`);
  if(n==='pick')return `<div class="sh-t">哪些时间有空？</div>${avAgainHTML()}${avGrid()}<p class="av-lock">${AV_FOOT}</p>${ME&&AV.st&&AV.st.notify!==undefined?`<button type="button" class="em-t av-switch${AV.st.notify?' on':''}" data-av="notify" role="switch" aria-checked="${!!AV.st.notify}"><span>有合适的球友或球局时提醒我</span><i></i></button>`:''}${ME&&AV.st&&(AV.st.women_can||AV.st.women_only)?`<button type="button" class="em-t av-switch${AV.st.women_only?' on':''}" data-av="women" role="switch" aria-checked="${!!AV.st.women_only}"><span>只和女生匹配</span><i></i></button>`:''}${AV.st&&AV.st.need_place?'<p class="av-lock">未开定位且未设常去场地，暂时无法匹配。请在「我的」设置常去场地。</p>':''}${AV.fail?'<p class="av-err">保存失败，所选时间已保留</p>':''}<button type="button" class="btn btn-p w100" data-av="save"${avCanSave()?'':' disabled'}>${AV.fail?'重试':avSaveLabel()}</button>${AV.sel.size?'<button type="button" class="btn btn-link w100" data-av="clear">停止匹配</button>':''}`;
  if(n==='found'){const g=GAMES.find(x=>x.id===AV.found);if(!g)return'';const c=V(g);
    return `<div class="sh-t">${avDayName(avIso(c.start))}${NBQ_AVAIL_PARTS[nbqAvailPartOf(avHour(c.start))||0][0]}有可加入的球局</div><div class="av-game"><b class="num">${hm(c.start)}</b><div><b>${esc(c.v.short)}</b><span>${TYPE[c.game_type]} · UTR ${lvl(c)}</span></div><em>缺${c.spots}</em></div><button type="button" class="btn btn-p w100" data-av="view" data-g="${esc(c.id)}">查看球局</button><button type="button" class="btn btn-link w100" data-av="close">暂不加入</button>`}
  if(n==='reveal'&&i)return `${avX()}<div class="av-stage">${avDuo('breathe')}<div class="sh-t">你的${avWhen(i)}</div><p class="sh-s">有人也空着</p></div><button type="button" class="btn btn-p w100" data-av="see">看看是谁</button>`;
  if(n==='intro'&&i){const o=i.other,u=U(o.id),due=avDue(i);
    return `${avX()}<div class="av-stage">${u?`<div class="av-face">${av(u)}</div>`:''}<div class="sh-t">${avName(o)}${avLv(o)?' · '+avLv(o):''}</div><div class="av-tags">${[avWhy(o),avWhen(i)+'都有空'].filter(Boolean).map(t=>`<span>${t}</span>`).join('')}</div></div>${avInfo(i)}
      <p class="av-lock">开始时间可另行商定 · ${due?due+' 前有效':'开打前 2 小时失效'}</p>${avSteps(0)}<button type="button" class="btn btn-p w100" data-av="yes">想打</button>${NBQ_AVAIL_DAY_ON?'<button type="button" class="btn btn-link w100" data-av="decline">这次先不了</button>':'<button type="button" class="btn btn-link w100" data-av="no">这次先不了 · 对方不会知道</button>'}<button type="button" class="av-go av-more" data-av="card" data-u="${esc(o.id)}">查看资料</button>`}
  if(n==='miss'&&AV.miss)return avMissHTML();
  if(n==='decline'&&i)return `${avX()}<div class="av-meet"><div class="sh-t">这次先不了 · 对方不会知道</div><button type="button" class="av-opt" data-av="noTime">时间不巧<small>这一段先熄掉，以后还可能遇见</small></button><button type="button" class="av-opt" data-av="noFit">不太合适<small>以后不再为你们配对</small></button></div>`;
  if(n==='wait'&&i){const due=avDue(i);
    return `${avX()}<div class="av-stage">${avDuo('breathe')}<div class="sh-t">已经告诉${avName(i.other)}了</div><p class="sh-s">${due?due+' 前':'开打前 2 小时内'}对方也想打就通知你<br>没有回应自动结束，对方看不到你的回答</p></div>${avSteps(1)}<button type="button" class="btn btn-s w100" data-av="withdraw">撤回</button>`}
  if(n==='done'&&i&&i.game_id){const u=U(i.other.id);
    return `${avX()}<div class="av-stage">${NBQ_AVAIL_DAY_ON?avBallHTML():avDuo('hit')}<div class="sh-t">${avName(i.other)}也想打，已约好</div><div class="av-pair">${ME?av(ME):''}${u?av(u):''}</div></div>${avInfo(i)}<button type="button" class="btn btn-p w100" data-av="chat" data-g="${esc(i.game_id)}">打个招呼</button>`}
  return'';
}
/* 失望之后的浮层（F3）：「周六下午这场满了。」「周六你还有哪段有空？」＋那天的时段；那场所在的一段排第一，灯微微亮一下 */
function avMissHTML(){const m=AV.miss,dn=avDayName(m.day),pn=m.p!==null&&NBQ_AVAIL_PARTS[m.p]?NBQ_AVAIL_PARTS[m.p][0]:'',lit=avLitSet();
  const what=`${dn}${pn}${m.st==='cancelled'?'那场取消了':m.st==='rejected'?'这场没排上':'这场满了'}。`;
  const rows=(m.o<0?[]:avDayParts(m.o)).sort((a,b)=>(b===m.p)-(a===m.p)).map((r,i)=>{const k=nbqAvailKey(m.day,r),h=avRowHTML(k,r,i,lit.has(k));return i===0&&r===m.p&&!lit.has(k)?h.replace('class="av-row','class="av-row av-hint'):h}).join('');
  return `${avX()}<div class="sh-t">${what}</div><div class="av-day avi-body"><p>${dn}你还有哪段有空？</p><div class="av-rows" role="group" aria-label="有空的时段">${rows}</div>${AV.dayErr?'<p class="av-err">没存上，再点一下</p>':''}</div><div class="avi-foot">${avMissFoot()}</div>`}
function avMissFoot(){const m=AV.miss,mine=m?[...avLitSet()].filter(k=>nbqAvailUnkey(k).day===m.day):[];
  return m&&m.lit&&mine.length?`<p class="av-note">已留 ${nbqAvailSummary(mine,avDayName)} · 只有你自己看得到</p><button type="button" class="btn btn-p w100" data-av="missDone">回到球局</button>`:'<button type="button" class="btn btn-link w100" data-av="missNo">先不用</button>'}
function avShowing(){return document.querySelector('#sheet.show .av-sheet,#mbg.show .av-sheet')}
function avOpenSheet(name){const prev=AV.sheet;AV.sheet=name;const h=avSheetHTML();if(!h){AV.sheet=prev;return}
  INV_OPEN(`<div class="av-sheet" data-sheet="${name}">${h}</div>`);avGridWire()}
// 只重画开着的那一张（选格子不走这里：格子原地改，免得丢滚动位置）
function avRedraw(){const box=avShowing();if(!box||box.dataset.sheet!==AV.sheet)return;const h=avSheetHTML();if(h){box.innerHTML=h;avGridWire()}}
function avClose(){const box=avShowing();AV.sheet=null;if(box)INV_CLOSE()}
function avPick(from,keys,pre){if(AV.st&&AV.st.off){toast('该功能暂停使用');return}
  AV.hl=new Set(keys||[]);AV.draft=new Set(AV.sel);if(pre)AV.draft.add(pre);AV.fail=false;AV.from=from;avEv('avail_open',{from});avOpenSheet('pick')}
function avToggle(el,on){const k=el.dataset.k;on?AV.draft.add(k):AV.draft.delete(k);el.classList.toggle('on',on);el.classList.toggle('hl',!on&&AV.hl.has(k));el.setAttribute('aria-pressed',on);
  const ok=document.querySelector('[data-av="save"]');if(ok){ok.textContent=avSaveLabel();ok.disabled=!avCanSave()}}
// 点和划都能选。划的时候不能带动弹层下滑关闭和页面滚动：格子区 touch-action:none，并拦住触摸事件往外传
function avGridWire(){const g=document.querySelector('.av-sheet .av-grid');if(!g||g._wired)return;g._wired=1;let paint=null,dragged=false;
  const put=el=>{if(el&&el.classList.contains('av-cell')&&!el.disabled&&paint!==null&&el.classList.contains('on')!==paint)avToggle(el,paint)};
  ['touchstart','touchmove','touchend'].forEach(n=>g.addEventListener(n,e=>e.stopPropagation(),{passive:true}));
  g.addEventListener('pointerdown',e=>{const el=e.target.closest('.av-cell');if(!el||el.disabled)return;paint=!el.classList.contains('on');dragged=true;put(el);try{el.releasePointerCapture(e.pointerId)}catch(_){}});
  g.addEventListener('pointermove',e=>{if(paint===null)return;e.preventDefault();put(document.elementFromPoint(e.clientX,e.clientY))});
  ['pointerup','pointercancel','pointerleave'].forEach(n=>g.addEventListener(n,()=>{paint=null}));
  // 键盘 / 读屏触发的点击没有 pointerdown，单独处理
  g.addEventListener('click',e=>{const el=e.target.closest('.av-cell');e.stopPropagation();if(dragged){dragged=false;return}if(el&&!el.disabled)avToggle(el,!el.classList.contains('on'))})}

/* ---------- 有结果以后：从哪里进哪一屏 ---------- */
const avSummary=sep=>nbqAvailSummary([...AV.sel],avDayName,sep);
const avTalked=gid=>{if(avMem().done.includes('chat:'+gid))return true;const t=THREADS.find(x=>x.game_id===gid);return !!(t&&ME&&tMsgs(t).some(m=>m.from===ME.id))};
// 第一次见到这条引荐先揭晓，之后直接进对方资料那一屏
function avOpenIntro(){const i=avIntro();if(!i)return;
  if(i.game_id){avTalked(i.game_id)?avOpenChat(i.game_id):avOpenSheet('done');return}
  if(i.mine){avOpenSheet('wait');return}
  const m=avMem(),k='seen:'+i.id;if(m.done.includes(k)){avOpenSheet('intro');return}
  m.done.push(k);avMemSave(m);avEv('avail_intro',{});avOpenSheet('reveal')}
// 场地未订、自己还没开口时：聊天快捷短语换成开场白，点一句就发出去
function avQuick(t){const i=avIntro(),g=t&&i&&t.game_id===i.game_id&&GAMES.find(x=>x.id===t.game_id);
  if(!g||g.note!==GAME_TBD||!ME||tMsgs(t).some(m=>m.from===ME.id))return null;
  const hi=`嗨，${WD[cwOf(new Date(i.starts_at)).getDay()]}见！`,court=i.courts&&i.courts[0];
  return [g.host_id===ME.id?hi+'场地我来订':hi,court?court+' 可以吗？':'这个时间可以改一下吗？']}
