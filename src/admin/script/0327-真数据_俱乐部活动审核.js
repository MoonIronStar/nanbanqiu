/* =====================================================================
 * 真数据 · 待审核页的「俱乐部活动修改」（ADR 0034，球场 social）。放在「地图新地点」下面。
 *   一行 = 一条待审核的修改：球友补充 / 纠错，或批量导入的球场档案（官网、平台、social 结论、核对日）。
 *   显示球场、改哪些字段（原来 → 改成）、依据（来源网址、备注）、提交人；通过 → 写进球场 / 活动，驳回选原因，重复标重复。
 *   提交后活动被别人改过 → 409 venue_stale，确认后带 force 再通过。导入的可以「这一页导入的全部通过」，一条一条调同一个接口。
 *   规则全在 admin_social_review 里；权限 venue.review。
 * ===================================================================== */
const SCR={items:null,err:null,loading:false,loadedAt:0,busy:new Set(),bulk:false,edit:null,draft:null};
const SCR_REASON=[['wrong','信息不对'],['unclear','说不清、核对不了'],['spam','广告 / 乱填'],['other','其他']];
const SCR_FIELD={website_url:'官网',platform:'平台',platform_slug:'平台代号',social_url:'social 页',contact_email:'邮箱',contact_phone:'电话',contact_form_url:'联系表单',courts:'场地数',geo:'坐标',
  parking_note:'停车',transport_note:'交通',social_state:'social 结论',social_checked_at:'核对日',title:'名称',title_zh:'中文名',kind:'类型',access:'怎么参加',visitors:'外人能不能去',
  audience:'对象',level_band:'水平',utr_min:'UTR 下限',utr_max:'UTR 上限',level_text:'水平说明',format:'打法',fee_member:'会员费',fee_visitor:'非会员费',fee_note:'费用说明',
  first_free:'第一次免费',trial_note:'试打说明',includes:'含',bring:'自带',how_to_join:'怎么报名',join_url:'报名链接',organizer_name:'主办',organizer_url:'主办网址',times:'时间'};
const SCR_STATE={unknown:'不知道',has_open:'有，外人能去',members_only:'只给会员',none_listed:'官网没写',site_missing:'查不到官网',closed:'已关'};
const SCR_ORIGIN={user:'球友',import:'导入',machine:'机器',admin:'后台'},SCR_OP={update:'修改',create:'新增活动',close:'说不办了',flag:'说信息不对'};
const SCR_ACCESS={drop_in:'直接去',weekly_signup:'要先报名',booking:'要先订位',season_team:'要入队',members:'只给会员',members_guest:'要会员带',unknown:'不知道'};
const SCR_VIS={yes:'能去',trial:'可以体验',guest:'会员带',sub_only:'只能当替补',no:'不能',unknown:'不知道'},SCR_DOW=['一','二','三','四','五','六','日'];
// 时间规则给人看：每周三 19:00–21:00
const scrTimes=t=>(Array.isArray(t)?t:[]).map(r=>(r.repeat==='weekly'?'每周'+(r.dow||[]).map(d=>SCR_DOW[d-1]).join('、'):r.repeat==='once'?String(r.on_date||''):'每月（'+(r.month_week||[]).join('、')+'）周'+(r.dow||[]).map(d=>SCR_DOW[d-1]).join('、'))+' '+(r.start||'时间不定')+(r.end?'–'+r.end:'')).join('；');
function scrVal(k,v){if(v===null||v===undefined||v==='')return '<small style="color:var(--mut)">空</small>';
  if(k==='times')return esc(scrTimes(v));
  if(k==='access')return esc(SCR_ACCESS[v]||v);
  if(k==='visitors')return esc(SCR_VIS[v]||v);
  if(k==='social_state')return esc(SCR_STATE[v]||v);
  if(k==='geo'){const la=+v.lat,ln=+v.lng;return `<a href="https://www.openstreetmap.org/?mlat=${la}&mlon=${ln}#map=18/${la}/${ln}" target="_blank" rel="noopener noreferrer">${la}, ${ln}</a>${v.source==='suburb_centroid'?'（区中心估值）':''}`}
  if(typeof v==='string'&&/^https:\/\//.test(v))return `<a href="${esc(v)}" target="_blank" rel="noopener noreferrer">${esc(v.replace(/^https:\/\/(www\.)?/,'').slice(0,60))}</a>`;
  return esc(typeof v==='object'?JSON.stringify(v):String(v))}
async function scrLoad(){if(SCR.loading)return;SCR.loading=true;const r=await admApi('GET','/social/queue?status=pending&limit=50');SCR.loading=false;SCR.loadedAt=Date.now();
  if(r.status===401)return toLogin('登录已过期，请重新登录');
  if(r.ok&&r.body&&Array.isArray(r.body.items)){SCR.items=r.body.items;SCR.err=null}else SCR.err=r.status===403?'你的角色不能审核球场信息':realErr(r);
  if(RL.me&&S.page==='review')render()}
async function scrReview(x,action,extra,quiet){if(SCR.busy.has(x.id))return false;SCR.busy.add(x.id);if(!quiet)render();
  let r=await admApi('POST','/social/review',Object.assign({id:x.id,action},extra||{}));
  if(r.status===409&&r.error==='venue_stale'&&!quiet&&confirm('提交以后这场活动又被改过了。仍然按这条修改通过？'))r=await admApi('POST','/social/review',Object.assign({id:x.id,action,force:true},extra||{}));
  SCR.busy.delete(x.id);if(r.status===401){toLogin('登录已过期，请重新登录');return false}
  if(!quiet){admToast(r.ok?({apply:'已通过，改动生效了',reject:'已驳回',duplicate:'已标成重复'})[action]:r.error==='state_changed'?'这条刚被别人处理过，已刷新':r.error==='venue_stale'?'没通过：活动又被改过了':realErr(r));await scrLoad()}
  return r.ok}
async function scrBulk(){const xs=(SCR.items||[]).filter(x=>x.origin==='import'&&x.status==='pending');if(!xs.length||SCR.bulk)return;
  const nv=xs.filter(x=>x.target!=='session').length,ns=xs.length-nv;
  if(!confirm(`把这一页导入的 ${xs.length} 条修改全部通过？${nv?`其中 ${nv} 条球场档案会写进球场的官网、平台、social 结论和核对日`:''}${nv&&ns?'；':''}${ns?`${ns} 条活动修改会改活动的时间、费用等信息`:''}。`))return;
  SCR.bulk=true;render();let ok=0;for(const x of xs)if(await scrReview(x,'apply',null,true))ok++;SCR.bulk=false;
  admToast(`导入的 ${xs.length} 条通过了 ${ok} 条`+(ok<xs.length?'，没通过的还在列表里':''));await scrLoad()}
async function scrRejectRun(run){if(!confirm(`驳回抓取批次 ${run} 的全部待审提醒（不只这一页）？只在这一批明显抓错时用。`))return;
  const r=await admApi('POST','/social/reject_run',{run});if(r.status===401)return toLogin('登录已过期，请重新登录');
  admToast(r.ok?`这一批驳回了 ${+r.body.rejected} 条`:realErr(r));await scrLoad()}
// ---- 改一改再通过：当前值预填上建议值；只交和当前不一样的字段 ----
const SCR_EDIT=['fee_member','fee_visitor','access','visitors','fee_note','trial_note','how_to_join','join_url'];
const scrSimple=t=>Array.isArray(t)&&t.length===1&&t[0].repeat==='weekly'&&(t[0].dow||[]).length===1?t[0]:null;
function scrDraft(x){const cur=x.session.current,d={},at=k=>x.changes&&x.changes[k]?x.changes[k].new:cur[k];SCR_EDIT.forEach(k=>{const v=at(k);d[k]=v==null?'':String(v)});
  const r=scrSimple(at('times'));if(r&&scrSimple(cur.times))Object.assign(d,{dow:String(r.dow[0]),start:r.start||'',end:r.end||''});d.verified=false;return d}
// 服务器拿 changes 整个替换建议：表单里没有的建议字段要原样带上，否则「改一改」等于悄悄丢掉
function scrChanges(x,d){const cur=x.session.current,ch={};for(const[k,v]of Object.entries(x.changes||{}))if(!SCR_EDIT.includes(k)&&!(k==='times'&&d.dow))ch[k]=v&&v.new;
  for(const k of SCR_EDIT){const was=cur[k]==null?'':String(cur[k]),v=String(d[k]==null?'':d[k]).trim();if(v===was)continue;
    ch[k]=v===''?(k==='access'||k==='visitors'?'unknown':null):k.startsWith('fee_')&&k!=='fee_note'?Number(v):v}
  // 建议里带时间就以建议那条规则为底（起止日期、备注不丢）
  const r=scrSimple(cur.times),sg=x.changes&&x.changes.times&&scrSimple(x.changes.times.new);
  if(r&&d.dow&&(sg||d.dow!==String(r.dow[0])||d.start!==(r.start||'')||d.end!==(r.end||'')))ch.times=[Object.assign({},sg||r,{dow:[+d.dow],start:d.start||null,end:d.end||null})];return ch}
function scrForm(x){const d=SCR.draft,f=(k,label,type)=>`<label style="display:block;margin:4px 0"><small>${label}</small> <input data-scr-f="${k}" type="${type||'text'}" value="${esc(d[k]||'')}"${type==='number'?' min="0" max="500" step="0.5"':''}></label>`,
    sel=(k,label,map)=>`<label style="display:block;margin:4px 0"><small>${label}</small> <select data-scr-f="${k}">${Object.entries(map).map(([v,t])=>`<option value="${v}"${String(d[k])===v?' selected':''}>${esc(t)}</option>`).join('')}</select></label>`;
  return `<tr><td colspan="3">${d.dow?sel('dow','星期',Object.fromEntries(SCR_DOW.map((t,i)=>[String(i+1),'周'+t])))+f('start','开始','time')+f('end','结束','time'):'<p class="cap">时间规则：'+esc(scrTimes(x.session.current.times)||'没有')+'（多条规则在下面「俱乐部活动待核对」里处理）</p>'}
    ${f('fee_member','会员费','number')}${f('fee_visitor','非会员费','number')}${f('fee_note','费用说明')}${sel('access','怎么参加',SCR_ACCESS)}${sel('visitors','外人能不能去',SCR_VIS)}${f('how_to_join','怎么报名')}${f('trial_note','试打说明')}${f('join_url','报名链接')}
    <label style="display:block;margin:8px 0"><input type="checkbox" data-scr-f="verified"${d.verified?' checked':''}> 我已核对，记为今天</label>
    <button class="btn sm p" data-scr="save">保存并通过</button> <button class="btn sm" data-scr="cancel">收起</button></td></tr>`}
async function scrSave(){const x=(SCR.items||[]).find(k=>k.id===SCR.edit);if(!x||!SCR.draft)return;const ch=scrChanges(x,SCR.draft),verified=!!SCR.draft.verified;
  if(!Object.keys(ch).length&&x.op!=='flag')return admToast('和现在的内容一样：没有要改的，可以驳回');
  if(await scrReview(x,'apply',{changes:ch,verified})){SCR.edit=null;SCR.draft=null;render()}}
// 停这一次：写一条单场停办记录，再把这条提交标成处理过
async function scrStop(x){const m=/\d{4}-\d{2}-\d{2}/.exec((x.evidence||{}).note||''),date=prompt('停哪一天（年-月-日）？',m?m[0]:'');if(!date)return;
  const r=await admApi('POST','/social/date',{no:x.session.no,date:date.trim(),change:'cancel'});if(r.status===401)return toLogin('登录已过期，请重新登录');
  if(!r.ok)return admToast('没记上：'+realErr(r));
  if(x.op==='flag')return scrReview(x,'apply');
  // 「说不办了」或带改动的提交不能跟着停场一起通过（通过 = 结束整场活动 / 改费用），留在队列里另外处理
  admToast('这一次停办已记下；这条提交里还有别的内容，请另外通过或驳回');await scrLoad()}
// 球友提交排最前，同一场的几条并排
const scrOrder=xs=>{const key=x=>x.session?'s'+x.session.no:'v'+(x.venue&&x.venue.id),first=new Map();
  xs.slice().sort((a,b)=>(a.origin!=='user')-(b.origin!=='user')||String(a.created_at).localeCompare(String(b.created_at))).forEach(x=>{if(!first.has(key(x)))first.set(key(x),first.size)});
  return xs.slice().sort((a,b)=>first.get(key(a))-first.get(key(b))||String(a.created_at).localeCompare(String(b.created_at)))};
function scrRow(x,i,can){const b=SCR.busy.has(x.id)||SCR.bulk?' disabled':'',a=`data-i="${i}"${b}${can?'':' disabled title="需要'+esc(admNeed('venue.review'))+'"'}`;
  const ch=Object.entries(x.changes||{}).filter(([k])=>k!=='source_id').map(([k,v])=>`<tr><td><small>${esc(SCR_FIELD[k]||k)}</small></td><td>${scrVal(k,v&&v.old)}</td><td>→ ${scrVal(k,v&&v.new)}</td></tr>`).join('');
  const ev=x.evidence||{},cur=x.session&&x.session.current,src=cur&&cur.source&&cur.source.url,old7=Date.now()-Date.parse(x.created_at)>7*864e5;
  const evs=[ev.url?scrVal('url',ev.url):'',src&&src!==ev.url?'原网页 '+scrVal('url',src):'',ev.note?`<b style="color:var(--ink)">${esc(ev.note)}</b>`:'',ev.address?esc(ev.address):'',ev.batch?'批次 '+esc(ev.batch):'',ev.run?'抓取批次 '+esc(ev.run):''].filter(Boolean).join(' · ');
  const who=x.user?`${esc(x.user.nickname||'已注销')} · 提过 ${+x.user.suggested} 条，通过 ${+x.user.applied} 条`:esc(SCR_ORIGIN[x.origin]||x.origin);
  const what=x.session?`活动 #${+x.session.no}「${esc(x.session.title)}」`:x.op==='create'?'新活动（通过后是草稿）':'球场档案';
  return `<tr><td><b>${esc(x.venue&&x.venue.name||'')}</b><br><small style="color:var(--mut)">${esc(x.venue&&x.venue.suburb||'')} · ${what} · ${esc(x.origin==='machine'&&x.op==='flag'?(ev.kind==='feedback'?'球友说没开，已自动暂停':ev.read?'已上线，和原页对不上':'页面有变化 / 打不开'):SCR_OP[x.op]||x.op)}</small>
      ${x.stale?'<br><small style="color:var(--warn)">提交以后活动又被改过</small>':''}${ev.kind==='club_confirmed'?'<br><small style="color:var(--g)">称已向俱乐部确认</small>':''}${old7?'<br><small style="color:var(--crit)">超过 7 天没处理</small>':''}<br><small style="color:var(--mut)">${who}</small></td>
    <td>${ch?`<table style="font-size:12px;margin:0 0 4px">${ch}</table>`:'<small style="color:var(--mut)">没有字段改动</small>'}${evs?`<small style="color:var(--mut)">依据：${evs}</small>`:''}</td>
    <td><div class="rowacts"><button class="btn sm p" data-scr="apply" ${a}>通过</button>${cur?`${x.op==='close'?'':`<button class="btn sm" data-scr="edit" ${a}>改一改再通过</button>`}<button class="btn sm" data-scr="stop" ${a}>停这一次</button>`:''}<button class="btn sm" data-scr="duplicate" ${a}>重复</button>
      <select data-scr-reason="${i}"${b}>${SCR_REASON.map(([k,t])=>`<option value="${k}">${esc(t)}</option>`).join('')}</select><button class="btn sm" data-scr="reject" ${a}>驳回</button>${ev.run?`<button class="btn sm" data-scr="rejectrun" ${a}>整批驳回</button>`:''}</div></td></tr>`+(SCR.edit===x.id&&cur?scrForm(x):'')}
function scrCard(){if(SCR.items===null&&!SCR.err&&!SCR.loading)scrLoad();else if(!SCR.loading&&!SCR.bulk&&!SCR.edit&&Date.now()-SCR.loadedAt>30000)scrLoad();
  const imp=(SCR.items||[]).filter(x=>x.origin==='import').length,can=realCan('venue.review');
  const head=`<div class="ch"><b>俱乐部活动信息待审核</b><small>${SCR.items?`这一页 ${SCR.items.length} 条${imp?`，导入的 ${imp} 条`:''}`:''}</small>
    ${imp&&can?`<button class="btn sm" data-scr="bulk"${SCR.bulk?' disabled':''}>${SCR.bulk?'正在通过…':'这一页导入的全部通过'}</button>`:''}<button class="btn sm" data-scr="reload" style="margin-left:auto">刷新</button></div>`;
  if(SCR.items===null)return `<div class="card">${head}<p class="cap">${SCR.err?esc(SCR.err)+' <button class="btn sm" data-scr="reload">重试</button>':'读取中…'}</p></div>`;
  return `<div class="card">${head}${SCR.err?`<p class="cap" style="color:var(--crit)">${esc(SCR.err)}（下面是上次读到的）</p>`:''}
  ${SCR.items.length?`<table><thead><tr><th>球场</th><th>改动和依据</th><th></th></tr></thead><tbody>${scrOrder(SCR.items).map(x=>scrRow(x,SCR.items.indexOf(x),can)).join('')}</tbody></table>`:'<div class="empty">没有待审核的俱乐部活动信息 ✓</div>'}
  <p class="cap">「通过」后改动写进球场或活动；球场有上线、外人能去的活动时，social 结论会自动变成「有，外人能去」。导入的活动先是草稿，核对来源后再上线。</p></div>`}
// 程序读到一致（20270225，标准 20270230 补严）：抓取作业读原页、时间对上且没有停办 / 仅限会员 / 价格矛盾的草稿，全部列出、带原文，一键整批上线；服务端逐条再核证据，没过的留在草稿
const SRM={items:null,err:null,loading:false,busy:false};
async function srmLoad(){if(SRM.loading)return;SRM.loading=true;const r=await admApi('GET','/social/read_matches');SRM.loading=false;
  if(r.ok&&Array.isArray(r.body)){SRM.items=r.body;SRM.err=null}else SRM.err=r.status===403?'你的角色不能审核球场信息':realErr(r);render()}
async function srmBatch(){const xs=SRM.items||[];if(!xs.length||SRM.busy)return;
  if(!confirm(`把程序读到一致的 ${xs.length} 场活动上线？依据是程序 14 天内读过原页：星期和开始时间对上，没写停办、仅限会员，结束时间和价格没有不同；会记成「程序读过原页」（平台条款风险已接受）。`))return;
  SRM.busy=true;render();const r=await admApi('POST','/social/verify_batch',{nos:xs.map(x=>x.no)});SRM.busy=false;
  if(r.ok&&r.body){const a=(r.body.applied||[]).length,k=(r.body.skipped||[]).length;admToast(`上线 ${a} 场`+(k?`，${k} 场没过核对留在草稿`:''))}else admToast(realErr(r));SRM.items=null;await srmLoad()}
function srmCard(){if(SRM.items===null&&!SRM.err&&!SRM.loading)srmLoad();const can=realCan('venue.review'),xs=SRM.items||[];
  if(SRM.items===null&&!SRM.err)return '';
  return `<div class="card"><div class="ch"><b>程序读到一致</b><small>${xs.length} 场草稿</small>${xs.length&&can?`<button class="btn sm" data-srm="batch"${SRM.busy?' disabled':''}>${SRM.busy?'正在上线…':'整批上线'}</button>`:''}</div>
  ${SRM.err?`<p class="cap" style="color:var(--crit)">${esc(SRM.err)}</p>`:xs.length?`<table><tbody>${xs.map(x=>`<tr><td>${esc(x.venue)}<br><small>${esc(x.title)} · ${esc(x.when||'')}</small></td><td><small>原文：${esc(x.line||'没有记下')}</small><br><a href="${esc(x.url)}" target="_blank" rel="noopener"><small>原页</small></a></td></tr>`).join('')}</tbody></table>`:'<div class="empty">没有程序读到一致的草稿</div>'}</div>`}
if(NBQ_MODE==='real')document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-srm]');if(b&&!b.disabled&&b.dataset.srm==='batch')srmBatch()});
if(NBQ_MODE==='real'){const _rv=REAL_PAGES.review;REAL_PAGES.review=()=>_rv()+srmCard()+scrCard();
  REAL_RESET.push(()=>{Object.assign(SRM,{items:null,err:null,loading:false,busy:false});Object.assign(SCR,{items:null,err:null,loading:false,loadedAt:0,bulk:false,edit:null,draft:null});SCR.busy.clear()});
  document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-scr]');if(!b||b.disabled)return;const k=b.dataset.scr;
    if(k==='reload'){SCR.items=null;SCR.err=null;render();return scrLoad()}
    if(k==='bulk')return scrBulk();
    if(k==='save')return scrSave();
    if(k==='cancel'){SCR.edit=null;SCR.draft=null;return render()}
    const i=+b.dataset.i,x=SCR.items&&SCR.items[i];if(!x)return;
    if(k==='edit'){SCR.edit=x.id;SCR.draft=scrDraft(x);return render()}
    if(k==='stop')return scrStop(x);
    if(k==='rejectrun')return scrRejectRun(x.evidence.run);
    if(k==='apply'){if(x.op==='close'&&!confirm('这会结束这场活动（以后都不办）。确认？'))return;return scrReview(x,'apply')}
    if(k==='duplicate'){if(confirm('标成重复？这条不会生效。'))scrReview(x,'duplicate');return}
    if(k==='reject'){const s=document.querySelector(`[data-scr-reason="${i}"]`);if(s&&confirm('驳回这条修改？'))scrReview(x,'reject',{reason:s.value})}})}
if(NBQ_MODE==='real'){const put=e=>{const t=e.target.closest&&e.target.closest('[data-scr-f]');if(t&&SCR.draft)SCR.draft[t.dataset.scrF]=t.type==='checkbox'?t.checked:t.value};
  document.addEventListener('input',put);document.addEventListener('change',put)}
