/* =====================================================================
 * 真数据 · 待审核页的「俱乐部活动修改」（ADR 0034，球场 social）。放在「地图新地点」下面。
 *   一行 = 一条待审核的修改：球友补充 / 纠错，或批量导入的球场档案（官网、平台、social 结论、核对日）。
 *   显示球场、改哪些字段（原来 → 改成）、依据（来源网址、备注）、提交人；通过 → 写进球场 / 活动，驳回选原因，重复标重复。
 *   提交后活动被别人改过 → 409 venue_stale，确认后带 force 再通过。导入的可以「这一页导入的全部通过」，一条一条调同一个接口。
 *   规则全在 admin_social_review 里；权限 venue.review。
 * ===================================================================== */
const SCR={items:null,err:null,loading:false,loadedAt:0,busy:new Set(),bulk:false};
const SCR_REASON=[['wrong','信息不对'],['unclear','说不清、核对不了'],['spam','广告 / 乱填'],['other','其他']];
const SCR_FIELD={website_url:'官网',platform:'平台',platform_slug:'平台代号',social_url:'social 页',contact_email:'邮箱',contact_phone:'电话',contact_form_url:'联系表单',
  parking_note:'停车',transport_note:'交通',social_state:'social 结论',social_checked_at:'核对日',title:'名称',title_zh:'中文名',kind:'类型',access:'怎么参加',visitors:'外人能不能去',
  audience:'对象',level_band:'水平',utr_min:'UTR 下限',utr_max:'UTR 上限',level_text:'水平说明',format:'打法',fee_member:'会员费',fee_visitor:'非会员费',fee_note:'费用说明',
  first_free:'第一次免费',trial_note:'试打说明',includes:'含',bring:'自带',how_to_join:'怎么报名',join_url:'报名链接',organizer_name:'主办',organizer_url:'主办网址',times:'时间'};
const SCR_STATE={unknown:'不知道',has_open:'有，外人能去',members_only:'只给会员',none_listed:'官网没写',site_missing:'查不到官网',closed:'已关'};
const SCR_ORIGIN={user:'球友',import:'导入',machine:'机器',admin:'后台'},SCR_OP={update:'修改',create:'新增活动',close:'说不办了',flag:'说信息不对'};
function scrVal(k,v){if(v===null||v===undefined||v==='')return '<small style="color:var(--mut)">空</small>';
  if(k==='social_state')return esc(SCR_STATE[v]||v);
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
function scrRow(x,i,can){const b=SCR.busy.has(x.id)||SCR.bulk?' disabled':'',a=`data-i="${i}"${b}${can?'':' disabled title="需要'+esc(admNeed('venue.review'))+'"'}`;
  const ch=Object.entries(x.changes||{}).map(([k,v])=>`<tr><td><small>${esc(SCR_FIELD[k]||k)}</small></td><td>${scrVal(k,v&&v.old)}</td><td>→ ${scrVal(k,v&&v.new)}</td></tr>`).join('');
  const ev=x.evidence||{},evs=[ev.url?scrVal('url',ev.url):'',ev.note?esc(ev.note):'',ev.address?esc(ev.address):'',ev.batch?'批次 '+esc(ev.batch):''].filter(Boolean).join(' · ');
  const who=x.user?`${esc(x.user.nickname||'已注销')} · 提过 ${+x.user.suggested} 条，通过 ${+x.user.applied} 条`:esc(SCR_ORIGIN[x.origin]||x.origin);
  const what=x.session?`活动 #${+x.session.no}「${esc(x.session.title)}」`:'球场档案';
  return `<tr><td><b>${esc(x.venue&&x.venue.name||'')}</b><br><small style="color:var(--mut)">${esc(x.venue&&x.venue.suburb||'')} · ${what} · ${esc(x.origin==='machine'&&x.op==='flag'?'页面有变化 / 打不开':SCR_OP[x.op]||x.op)}</small>
      ${x.stale?'<br><small style="color:var(--warn)">提交以后活动又被改过</small>':''}<br><small style="color:var(--mut)">${who}</small></td>
    <td>${ch?`<table style="font-size:12px;margin:0 0 4px">${ch}</table>`:'<small style="color:var(--mut)">没有字段改动</small>'}${evs?`<small style="color:var(--mut)">依据：${evs}</small>`:''}</td>
    <td><div class="rowacts"><button class="btn sm p" data-scr="apply" ${a}>通过</button><button class="btn sm" data-scr="duplicate" ${a}>重复</button>
      <select data-scr-reason="${i}"${b}>${SCR_REASON.map(([k,t])=>`<option value="${k}">${esc(t)}</option>`).join('')}</select><button class="btn sm" data-scr="reject" ${a}>驳回</button></div></td></tr>`}
function scrCard(){if(SCR.items===null&&!SCR.err&&!SCR.loading)scrLoad();else if(!SCR.loading&&!SCR.bulk&&Date.now()-SCR.loadedAt>30000)scrLoad();
  const imp=(SCR.items||[]).filter(x=>x.origin==='import').length,can=realCan('venue.review');
  const head=`<div class="ch"><b>俱乐部活动信息待审核</b><small>${SCR.items?`这一页 ${SCR.items.length} 条${imp?`，导入的 ${imp} 条`:''}`:''}</small>
    ${imp&&can?`<button class="btn sm" data-scr="bulk"${SCR.bulk?' disabled':''}>${SCR.bulk?'正在通过…':'这一页导入的全部通过'}</button>`:''}<button class="btn sm" data-scr="reload" style="margin-left:auto">刷新</button></div>`;
  if(SCR.items===null)return `<div class="card">${head}<p class="cap">${SCR.err?esc(SCR.err)+' <button class="btn sm" data-scr="reload">重试</button>':'读取中…'}</p></div>`;
  return `<div class="card">${head}${SCR.err?`<p class="cap" style="color:var(--crit)">${esc(SCR.err)}（下面是上次读到的）</p>`:''}
  ${SCR.items.length?`<table><thead><tr><th>球场</th><th>改动和依据</th><th></th></tr></thead><tbody>${SCR.items.map((x,i)=>scrRow(x,i,can)).join('')}</tbody></table>`:'<div class="empty">没有待审核的俱乐部活动信息 ✓</div>'}
  <p class="cap">「通过」后改动写进球场或活动；球场有上线、外人能去的活动时，social 结论会自动变成「有，外人能去」。导入的活动先是草稿，核对来源后再上线。</p></div>`}
if(NBQ_MODE==='real'){const _rv=REAL_PAGES.review;REAL_PAGES.review=()=>_rv()+scrCard();
  REAL_RESET.push(()=>{Object.assign(SCR,{items:null,err:null,loading:false,loadedAt:0,bulk:false});SCR.busy.clear()});
  document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-scr]');if(!b||b.disabled)return;const k=b.dataset.scr;
    if(k==='reload'){SCR.items=null;SCR.err=null;render();return scrLoad()}
    if(k==='bulk')return scrBulk();
    const i=+b.dataset.i,x=SCR.items&&SCR.items[i];if(!x)return;
    if(k==='apply')return scrReview(x,'apply');
    if(k==='duplicate'){if(confirm('标成重复？这条不会生效。'))scrReview(x,'duplicate');return}
    if(k==='reject'){const s=document.querySelector(`[data-scr-reason="${i}"]`);if(s&&confirm('驳回这条修改？'))scrReview(x,'reject',{reason:s.value})}})}
