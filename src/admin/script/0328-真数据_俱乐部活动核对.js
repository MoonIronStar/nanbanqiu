/* =====================================================================
 * 真数据 · 待审核页的「俱乐部活动待核对」（ADR 0034，球场 social）。放在「俱乐部活动信息待审核」下面。
 *   一行 = 一场草稿活动（多是批量导入的）：球场、名称、怎么参加、外人能不能去、费用、时间规则、来源链接、把握和备注。
 *   打开来源核对后：上线（下次核对 90 天后）/ 季节停 / 结束。不知道怎么参加或没有时间规则的不能上线（库里也挡）。
 *   上线错了能撤回（#1621）：切到「上线 / 暂停 / 季节停 / 已结束」，改回草稿、暂停或结束。
 *   规则全在 admin_social_verify 里；权限 venue.review。
 * ===================================================================== */
const SVR={st:'draft',items:null,total:0,err:null,loading:false,loadedAt:0,busy:new Set()};
const SVR_ACCESS={drop_in:'直接来',weekly_signup:'每周报名',season_team:'报名赛季',booking:'要预约',members:'只给会员',members_guest:'会员带客',unknown:'不知道怎么参加'};
const SVR_VIS={yes:'外人能来',trial:'外人能试打',guest:'会员带才行',sub_only:'只能替补',no:'外人不能来',unknown:'没写外人能不能来'};
const SVR_ST={draft:'草稿',active:'上线',paused:'暂停',seasonal_off:'季节停',ended:'已结束'};
// 每种状态下能点什么：[改成的状态, 按钮字, 点之前要确认的话（空 = 直接改）]
const SVR_END=['ended','结束','标成结束？这场活动不再出现。'],SVR_BACK=['draft','改回草稿','改回草稿？球友立刻看不到这场活动。'];
const SVR_ACT={draft:[['active','核对过，上线',''],['seasonal_off','季节停','标成季节停？前台会显示这段时间不办。'],SVR_END],
  active:[SVR_BACK,['paused','暂停','暂停？球友立刻看不到这场活动。'],['seasonal_off','季节停','标成季节停？前台会显示这段时间不办。'],SVR_END],
  paused:[['active','恢复上线',''],SVR_BACK,SVR_END],seasonal_off:[['active','恢复上线',''],SVR_BACK,SVR_END],ended:[SVR_BACK]};
const SVR_DONE={draft:'已改回草稿',active:'已上线，90 天后提醒再核对',paused:'已暂停',seasonal_off:'已标成季节停',ended:'已标成结束'};
const SVR_DOW=['','一','二','三','四','五','六','日'],SVR_CONF={high:'把握高',medium:'把握中',low:'把握低'};
function svrTime(t){const d=(t.dow||[]).map(x=>SVR_DOW[x]).join('、'),hm=t.start?(t.end?`${t.start}–${t.end}`:`${t.start} 开始`):'没写几点';
  const w=t.repeat==='weekly'?`每周${d}`:t.repeat==='monthly'?`每月第 ${(t.month_week||[]).map(x=>x===-1?'最后':x).join('、')} 个周${d}`:`${t.on_date||''}`;
  return esc(`${w} ${hm}${t.note?`（${t.note}）`:''}`)}
function svrFee(x){const m=x.fee_member,v=x.fee_visitor;if(m==null&&v==null)return x.fee_note?esc(x.fee_note):'没写费用';
  return esc([m!=null?`会员 $${m}`:'',v!=null?`非会员 $${v}`:'',x.fee_note||''].filter(Boolean).join('，'))}
async function svrLoad(){if(SVR.loading)return;SVR.loading=true;const st=SVR.st,r=await admApi('GET',`/social/sessions?status=${st}&limit=50`);SVR.loading=false;
  if(st!==SVR.st)return svrLoad();   // 读的途中换了状态页：丢掉旧结果重读
  SVR.loadedAt=Date.now();
  if(r.status===401)return toLogin('登录已过期，请重新登录');
  if(r.ok&&r.body&&Array.isArray(r.body.items)){SVR.items=r.body.items;SVR.total=+r.body.total||0;SVR.err=null}else SVR.err=r.status===403?'你的角色不能核对俱乐部活动':realErr(r);
  if(RL.me&&S.page==='review')render()}
async function svrVerify(x,status,force){if(SVR.busy.has(x.no))return;SVR.busy.add(x.no);render();
  let r=await admApi('POST','/social/verify',{no:+x.no,status,rev:x.rev,force:!!force});SVR.busy.delete(x.no);if(r.status===401)return toLogin('登录已过期，请重新登录');
  // 别人刚改过这场（#1621）：问一次再带 force；不改就重读给他看最新的
  if(r.status===409&&r.error==='venue_stale'){if(confirm('这场活动刚被别人改过。仍然按你的操作改吗？'))return svrVerify(x,status,true);SVR.items=null;render();return svrLoad()}
  admToast(r.ok?SVR_DONE[status]:r.error==='invalid'?'上线前要知道怎么参加、有时间规则':realErr(r));await svrLoad()}
function svrRow(x,can){const b=SVR.busy.has(x.no)?' disabled':'',a=`data-no="${+x.no}"${b}${can?'':' disabled title="需要'+esc(admNeed('venue.review'))+'"'}`;
  const live=x.access!=='unknown'&&(x.times||[]).length>0,src=x.source&&x.source.url;
  return `<tr><td><b>${esc(x.venue&&x.venue.name||'')}</b><br><small style="color:var(--mut)">${esc(x.venue&&x.venue.suburb||'')} · #${+x.no} · ${esc(SVR_CONF[x.confidence]||'')}</small></td>
    <td><b>${esc(x.title)}</b>${x.title_zh?` · ${esc(x.title_zh)}`:''}<br>${esc(SVR_ACCESS[x.access]||x.access)} · ${esc(SVR_VIS[x.visitors]||x.visitors)} · ${svrFee(x)}
      <br><small>${(x.times||[]).map(svrTime).join('<br>')||'<span style="color:var(--warn)">没有时间规则</span>'}</small>
      ${x.how_to_join?`<br><small style="color:var(--mut)">怎么报名：${esc(x.how_to_join)}</small>`:''}${x.note?`<br><small style="color:var(--mut)">备注：${esc(x.note)}</small>`:''}
      ${src?`<br><small><a href="${esc(src)}" target="_blank" rel="noopener noreferrer">打开来源核对</a></small>`:''}</td>
    <td><div class="rowacts">${SVR_ACT[SVR.st].map(([to,label],n)=>`<button class="btn sm${to==='active'&&!n?' p':''}" data-svr="${to}" ${a}${to!=='active'||live?'':' disabled title="先补怎么参加和时间规则"'}>${label}</button>`).join('')}</div></td></tr>`}
function svrCard(){if(SVR.items===null&&!SVR.err&&!SVR.loading)svrLoad();else if(!SVR.loading&&Date.now()-SVR.loadedAt>30000)svrLoad();
  const can=realCan('venue.review');
  const head=`<div class="ch"><b>俱乐部活动待核对</b><small>${SVR.items?`${SVR_ST[SVR.st]} ${SVR.total} 场${SVR.total>SVR.items.length?`，这里先列 ${SVR.items.length} 场`:''}`:''}</small><button class="btn sm" data-svr="reload" style="margin-left:auto">刷新</button></div>
    <div class="rowacts">${Object.entries(SVR_ST).map(([k,v])=>`<button class="btn sm${k===SVR.st?' p':''}" data-svr="tab" data-st="${k}" aria-pressed="${k===SVR.st}">${v}</button>`).join('')}</div>`;
  if(SVR.items===null)return `<div class="card">${head}<p class="cap">${SVR.err?esc(SVR.err)+' <button class="btn sm" data-svr="reload">重试</button>':'读取中…'}</p></div>`;
  return `<div class="card">${head}${SVR.err?`<p class="cap" style="color:var(--crit)">${esc(SVR.err)}（下面是上次读到的）</p>`:''}
  ${SVR.items.length?`<table><thead><tr><th>球场</th><th>活动</th><th></th></tr></thead><tbody>${SVR.items.map(x=>svrRow(x,can)).join('')}</tbody></table>`:`<div class="empty">${SVR.st==='draft'?'没有待核对的俱乐部活动 ✓':`没有${SVR_ST[SVR.st]}的活动`}</div>`}
  <p class="cap">打开来源确认时间、费用、外人能不能去都对，再点「核对过，上线」；上线后球友在「今晚去哪打」能看到。把握高的排在前面。</p></div>`}
if(NBQ_MODE==='real'){const _rv=REAL_PAGES.review;REAL_PAGES.review=()=>_rv()+svrCard();
  REAL_RESET.push(()=>{Object.assign(SVR,{st:'draft',items:null,total:0,err:null,loading:false,loadedAt:0});SVR.busy.clear()});
  document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-svr]');if(!b||b.disabled)return;const k=b.dataset.svr;
    if(k==='reload'){SVR.items=null;SVR.err=null;render();return svrLoad()}
    if(k==='tab'){if(b.dataset.st!==SVR.st){SVR.st=b.dataset.st;SVR.items=null;SVR.err=null;render();svrLoad()}return}
    const x=SVR.items&&SVR.items.find(y=>+y.no===+b.dataset.no),act=x&&SVR_ACT[SVR.st].find(z=>z[0]===k);
    if(act&&(!act[2]||confirm(act[2])))return svrVerify(x,k)})}
