/* =====================================================================
 * 真数据 · 待审核页的「俱乐部活动待核对」（ADR 0034，球场 social）。放在「俱乐部活动信息待审核」下面。
 *   一行 = 一场草稿活动（多是批量导入的）：球场、名称、怎么参加、外人能不能去、费用、时间规则、来源链接、把握和备注。
 *   打开来源核对后：上线（下次核对 90 天后）/ 季节停 / 结束。不知道怎么参加或没有时间规则的不能上线（库里也挡）。
 *   上线错了能撤回（#1621）：切到「上线 / 暂停 / 季节停 / 已结束」，改回草稿、暂停或结束。
 *   保鲜（ADR 0036）：「该复核了」列 14 天内到期的；上线后的可以停一次 / 改时间（admin_social_date）、改球场电话（走审核队列、可撤回）；顶上一行质量指标。
 *   规则全在 admin_social_* 里；权限 venue.review。
 * ===================================================================== */
const SVR={st:'draft',items:null,total:0,err:null,loading:false,loadedAt:0,busy:new Set(),health:null,edit:null,draft:null,orig:null};
const SVR_ACCESS={drop_in:'直接来',weekly_signup:'每周报名',season_team:'报名赛季',booking:'要预约',members:'只给会员',members_guest:'会员带客',unknown:'不知道怎么参加'};
const SVR_VIS={yes:'外人能来',trial:'外人能试打',guest:'会员带才行',sub_only:'只能替补',no:'外人不能来',unknown:'没写外人能不能来'};
const SVR_ST={draft:'草稿',due:'该复核了',active:'上线',paused:'暂停',seasonal_off:'季节停',ended:'已结束'};
// 每种状态下能点什么：[改成的状态, 按钮字, 点之前要确认的话（空 = 直接改）]
const SVR_END=['ended','结束','标成结束？这场活动不再出现。'],SVR_BACK=['draft','改回草稿','改回草稿？球友立刻看不到这场活动。'];
const SVR_ACT={draft:[['active','核对过，上线',''],['seasonal_off','季节停','标成季节停？前台会显示这段时间不办。'],SVR_END],
  active:[SVR_BACK,['paused','暂停','暂停？球友立刻看不到这场活动。'],['seasonal_off','季节停','标成季节停？前台会显示这段时间不办。'],SVR_END],
  due:[['active','核对过，还是这样',''],SVR_BACK,['paused','暂停','暂停？球友立刻看不到这场活动。'],SVR_END],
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
  if(RL.me&&S.page==='review')render();
  const h=await admApi('GET','/social/health');if(h.ok&&h.body&&h.body.sessions){SVR.health=h.body;if(RL.me&&S.page==='review')render()}}
function svrHealth(){const h=SVR.health;if(!h)return '';const p=h.problems||{},bad=(p.active_without_times||0)+(p.active_on_closed_venue||0);
  const f=h.fixes,pct=(a,b)=>b?Math.round(a*100/b)+'%':'—';
  return `<p class="cap">上线 ${+h.sessions.active} 场（${h.verified_45d==null?'':`45 天内核对过 ${pct(+h.verified_45d,+h.sessions.active)}；`}新鲜 ${+h.fresh.fresh}、偏旧 ${+h.fresh.aging}、过期不列 ${+h.fresh.stale}） · 14 天内要复核 ${+h.due} · 过期超两周 ${+h.overdue} · 待审 ${+h.pending} 条（最久 ${+h.pending_oldest_days} 天） · 抓取来源 ${+h.sources.watched} 个、连续打不开 ${+h.sources.failing} · 缺电话 ${+h.venues_without_phone} 家${h.channels?` · 保鲜通道：自动盯 ${+h.channels.auto}、俱乐部确认 ${+h.channels.club}、定期人工 ${+h.channels.manual}${+h.channels.none?`、<b style="color:var(--warn)">没通道 ${+h.channels.none}（#${h.channels.none_nos.map(Number).join(' #')}）</b>`:''}`:''}${f?` · 近 90 天球友更正 ${+f.total} 条（通过 ${+f.applied}、驳回 ${+f.rejected}，通过率 ${pct(+f.applied,+f.applied+ +f.rejected)}${f.median_hours==null?'':`，处理中位 ${+f.median_hours} 小时`}）`:''}${bad?` · <b style="color:var(--warn)">数据问题 ${bad}</b>`:''}</p>`}
// 俱乐部资料该复核的（没核对过或超过 180 天）：点开核对，一样就按「核对过」；不一样走球场档案改
const SVR_GRP={website:'官网',phone:'电话',email:'邮箱',social:'社交',geo:'位置',courts:'场地数'};
function svrInfo(can){const d=SVR.health&&SVR.health.info_due;if(!d||!+d.total)return '';
  const val=f=>f.grp==='geo'?`<a href="https://www.google.com/maps?q=${esc(encodeURIComponent(f.value))}" target="_blank" rel="noopener noreferrer">在地图上看</a>`:/^https?:\/\//.test(f.value)?`<a href="${esc(f.value)}" target="_blank" rel="noopener noreferrer">${esc(f.value.replace(/^https?:\/\/(www\.)?/,'').slice(0,40))}</a>`:esc(f.value);
  return `<details><summary class="cap">俱乐部资料该复核 ${+d.total} 家（这里列 ${d.items.length} 家）</summary><table>${d.items.map(v=>`<tr><td><b>${esc(v.name)}</b></td><td>${v.fields.map(f=>`<small>${SVR_GRP[f.grp]}：${val(f)}${f.checked_at?`（上次 ${esc(f.checked_at)}）`:''}</small> <button class="btn sm" data-svr="info" data-venue="${esc(v.venue_id)}" data-grp="${esc(f.grp)}"${can?'':' disabled'}>核对过</button>`).join('<br>')}</td></tr>`).join('')}</table></details>`}
async function svrInfoCheck(venue_id,grp){const r=await admApi('POST','/social/info_check',{venue_id,grp});if(r.status===401)return toLogin('登录已过期，请重新登录');
  admToast(r.ok?'记下了，180 天后再提醒':realErr(r));await svrLoad()}
// 停一次 / 改时间：先问日期，再问几点（留空 = 停这一次；写「撤」= 撤掉这天的例外）
async function svrDate(x){const d=prompt('哪一天？（如 2027-01-13）');if(!d)return;const t=prompt('这天改成几点开始？（如 18:00）\n留空 = 这天停办；填「撤」= 撤掉这天的改动');if(t===null)return;
  const v=t.trim(),r=await admApi('POST','/social/date',Object.assign({no:+x.no,date:d.trim(),change:v==='撤'?'remove':v?'moved':'cancel'},v&&v!=='撤'?{start:v}:{}));
  if(r.status===401)return toLogin('登录已过期，请重新登录');admToast(r.ok?'记下了':r.error==='invalid'?'日期或时间写得不对（日期要是今天起半年内）':realErr(r));await svrLoad()}
async function svrPhone(x){const v=prompt(`${x.venue.name} 的俱乐部电话（座机或 1300；手机号不收；留空 = 清掉）`,x.phone||'');if(v===null)return;
  const r=await admApi('POST','/social/venue',{venue_id:x.venue.id,changes:{contact_phone:v.trim()||null}});
  if(r.status===401)return toLogin('登录已过期，请重新登录');admToast(r.ok?'电话改好了':r.error==='invalid'?'只收座机或 1300 号':realErr(r));await svrLoad()}
function svrDates(x){return(x.dates||[]).map(k=>`<br><small style="color:var(--warn)">${esc(k.date)} ${k.change==='cancel'?'停办':(k.change==='extra'?'加场 ':'改到 ')+esc(k.start||'')}${k.note?'：'+esc(k.note):''}</small>`).join('')}
// 补来源：填俱乐部自己的网页；电话 / 邮件 / 实地问到的填那个词
// 按网址认种类：社交账号和 TA 平台页不能记成官网（官网会进每周抓取）
function svrKind(u){let h='';try{h=new URL(u).hostname.toLowerCase().replace(/\.$/,'')}catch(_){return 'club_site'}
  const at=d=>h===d||h.endsWith('.'+d);
  return at('facebook.com')?'facebook':at('instagram.com')?'instagram':at('clubspark.net')||at('tennis.com.au')?'clubspark':/\.pdf($|[?#])/i.test(u)?'pdf':at('gov.au')?'council':'club_site'}
async function svrSource(x){const v=prompt('来源网址（俱乐部或市政自己的页面）；电话 / 邮件 / 实地问到的就填「电话」「邮件」「实地」',x.source&&x.source.url||'');if(v===null)return;
  const t=v.trim(),k={'电话':'phone','邮件':'email','实地':'visit'}[t];
  const r=await admApi('POST','/social/source',k?{no:+x.no,kind:k}:{no:+x.no,kind:svrKind(t),url:t});
  if(r.status===401)return toLogin('登录已过期，请重新登录');admToast(r.ok?'来源记下了':r.error==='invalid'?'要俱乐部自己的网址（第三方网站、总会首页不算）':realErr(r));await svrLoad()}
// Tennis Australia / ClubSpark 页面当来源：库里默认不放行（20270217），核对人确认自己打开过原页才带 seen
async function svrVerify(x,status,force,seen){if(SVR.busy.has(x.no))return;
  if(status==='active'&&!seen&&/^https?:\/\/([^/?#]*[.@])?(tennis\.com\.au|clubspark\.[a-z.]+)\.?(:[0-9]*)?([/?#]|$)/i.test(x.source&&x.source.url||'')){if(!confirm('这条来源是 Tennis Australia / ClubSpark 页面，草稿内容可能来自搜索缓存。\n确认你本人打开过原页、逐项核对过，再上线？'))return;seen=true}
  SVR.busy.add(x.no);render();
  const r=await admApi('POST','/social/verify',{no:+x.no,status,rev:x.rev,force:!!force,seen:!!seen});SVR.busy.delete(x.no);if(r.status===401)return toLogin('登录已过期，请重新登录');
  // 别人刚改过这场（#1621）：问一次再带 force；不改就重读给他看最新的
  if(r.status===409&&r.error==='venue_stale'){if(confirm('这场活动刚被别人改过。仍然按你的操作改吗？'))return svrVerify(x,status,true,seen);SVR.items=null;render();return svrLoad()}
  admToast(r.ok?SVR_DONE[status]:r.error==='invalid'?'上线前要知道怎么参加、有写了开始时间的规则、有俱乐部自己的来源':realErr(r));await svrLoad()}
function svrRow(x,can){const b=SVR.busy.has(x.no)?' disabled':'',a=`data-no="${+x.no}"${b}${can?'':' disabled title="需要'+esc(admNeed('venue.review'))+'"'}`;
  const live=x.access!=='unknown'&&(x.times||[]).length>0,src=x.source&&x.source.url;
  return `<tr><td><b>${esc(x.venue&&x.venue.name||'')}</b><br><small style="color:var(--mut)">${esc(x.venue&&x.venue.suburb||'')} · #${+x.no} · ${esc(SVR_CONF[x.confidence]||'')}</small></td>
    <td><b>${esc(x.title)}</b>${x.title_zh?` · ${esc(x.title_zh)}`:''}<br>${esc(SVR_ACCESS[x.access]||x.access)} · ${esc(SVR_VIS[x.visitors]||x.visitors)} · ${svrFee(x)}
      <br><small>${(x.times||[]).map(svrTime).join('<br>')||'<span style="color:var(--warn)">没有时间规则</span>'}</small>
      ${svrDates(x)}${x.phone?`<br><small style="color:var(--mut)">电话：${esc(x.phone)}</small>`:''}
      ${x.how_to_join?`<br><small style="color:var(--mut)">怎么报名：${esc(x.how_to_join)}</small>`:''}${x.note?`<br><small style="color:var(--mut)">备注：${esc(x.note)}</small>`:''}
      ${src?`<br><small><a href="${esc(src)}" target="_blank" rel="noopener noreferrer">打开来源核对</a></small>`:''}</td>
    <td><div class="rowacts">${SVR_ACT[SVR.st].map(([to,label],n)=>`<button class="btn sm${to==='active'&&!n?' p':''}" data-svr="${to}" ${a}${to!=='active'||live?'':' disabled title="先补怎么参加和时间规则"'}>${label}</button>`).join('')}${SVR.st==='ended'||SVR.st==='draft'?'':`<button class="btn sm" data-svr="date" ${a}>停一次 / 改时间</button>`}${SVR.st==='ended'?'':`<button class="btn sm" data-svr="content" ${a}>改内容</button>`}<button class="btn sm" data-svr="source" ${a}>补来源</button><button class="btn sm" data-svr="phone" ${a}>${x.phone?'改':'补'}电话</button></div></td></tr>`+(SVR.edit===x.no?sveForm(x):'')}
// ---- 改内容（#1988）：任一字段直接改，走 admin_social_session_set（记成一条后台来源的修改，能在「待审核」撤回同一套）。只交改过的字段 ----
const SVE_KIND={social:'social',social_comp:'social 赛',cardio:'cardio',round_robin:'循环赛',open_day:'开放日',come_try:'体验'},SVE_AUD='all / women / men / seniors / juniors / beginners',
  SVE_BAND={unknown:'没写',all:'都行',beginner:'初学',intermediate:'中级',advanced:'高级',mixed:'混合'},SVE_FMT={'':'没写',doubles:'双打',singles:'单打',mixed_doubles:'混双',varies:'不固定'};
// [字段, 标签, 类型, 选项]；list = 逗号分隔的词表值
const SVE_F=[['title','名称'],['title_zh','中文名'],['kind','类型','sel',SVE_KIND],['access','怎么参加','sel',SVR_ACCESS],['visitors','外人能不能来','sel',SVR_VIS],['audience','对象（'+SVE_AUD+'，逗号分开）','list'],
  ['level_band','水平','sel',SVE_BAND],['utr_min','UTR 下限','num'],['utr_max','UTR 上限','num'],['level_text','水平说明'],['format','打法','sel',SVE_FMT],['fee_member','会员费','num'],['fee_visitor','非会员费','num'],['fee_note','费用说明'],
  ['first_free','第一次免费','check'],['trial_note','试打说明'],['includes','含（balls / lights / food / drinks / bar / coach）','list'],['bring','自带'],['how_to_join','怎么报名'],['join_url','报名链接'],['organizer_name','主办'],['organizer_url','主办网址'],['note','后台备注']];
const sveStr=(v,t)=>t==='check'?!!v:t==='list'?(v||[]).join(', '):v==null?'':String(v);
// 时间规则：每条都是「每周某一天」就给星期 / 几点的框；更复杂的直接改 JSON
const sveSimple=t=>(t||[]).every(r=>r.repeat==='weekly'&&(r.dow||[]).length===1);
function sveDraft(x){const d={verified:false};for(const[k,,t]of SVE_F)d[k]=sveStr(x[k],t);
  if(sveSimple(x.times))(x.times.length?x.times:[{dow:[1]}]).forEach((r,i)=>Object.assign(d,{[`t${i}.dow`]:String(r.dow[0]),[`t${i}.start`]:r.start||'',[`t${i}.end`]:r.end||''}));
  else d.json=JSON.stringify(x.times);return d}
function sveForm(x){const d=SVR.draft,row=(k,label,inner)=>`<label style="display:block;margin:4px 0"><small>${esc(label)}</small> ${inner}</label>`,
    inp=(k,label,type)=>row(k,label,`<input data-sve="${k}" type="${type||'text'}" value="${esc(d[k]||'')}"${type==='number'?' min="0" step="0.5"':''}>`),
    sel=(k,label,map)=>row(k,label,`<select data-sve="${k}">${Object.entries(map).map(([v,t])=>`<option value="${v}"${d[k]===v?' selected':''}>${esc(t)}</option>`).join('')}</select>`),
    box=(k,label)=>row(k,label,`<input type="checkbox" data-sve="${k}"${d[k]?' checked':''}>`);
  const times='json' in d?row('json','时间规则（JSON）',`<textarea data-sve="json" rows="4" cols="60">${esc(d.json)}</textarea>`)
    :Object.keys(d).filter(k=>k.endsWith('.dow')).map(k=>{const p=k.slice(0,-4);return sel(k,'星期',Object.fromEntries(SVR_DOW.slice(1).map((t,i)=>[String(i+1),'周'+t])))+inp(p+'.start','开始','time')+inp(p+'.end','结束','time')}).join('');
  return `<tr><td colspan="3">${times}${SVE_F.map(([k,label,t,o])=>t==='sel'?sel(k,label,o):t==='check'?box(k,label):inp(k,label,t==='num'?'number':'text')).join('')}
    ${box('verified','我已核对，记为今天')}<button class="btn sm p" data-svr="save">保存</button> <button class="btn sm" data-svr="cancel">收起</button></td></tr>`}
function sveChanges(x){const d=SVR.draft,o=SVR.orig,ch={};
  for(const[k,,t]of SVE_F){if(d[k]===o[k])continue;const v=typeof d[k]==='string'?d[k].trim():d[k];
    ch[k]=t==='check'?v:t==='list'?v.split(/[,，\s]+/).filter(Boolean):v===''?({access:'unknown',visitors:'unknown',level_band:'unknown'})[k]||null:t==='num'?Number(v):v}
  if('json' in d){if(d.json!==o.json)ch.times=JSON.parse(d.json)}
  else if(Object.keys(d).some(k=>/^t\d+\./.test(k)&&d[k]!==o[k]))ch.times=Object.keys(d).filter(k=>k.endsWith('.dow')).map(k=>{const p=k.slice(0,-4),r=(x.times||[])[+p.slice(1)]||{repeat:'weekly'};
    return Object.assign({},r,{dow:[+d[k]],start:d[p+'.start']||null,end:d[p+'.end']||null})});
  return ch}
async function sveSave(){const x=(SVR.items||[]).find(y=>y.no===SVR.edit);if(!x||!SVR.draft||SVR.busy.has(x.no))return;
  let ch;try{ch=sveChanges(x)}catch(_){return admToast('时间规则的 JSON 写得不对')}
  if(!Object.keys(ch).length)return admToast('没有改动');
  SVR.busy.add(x.no);const r=await admApi('POST','/social/session',{no:+x.no,rev:+x.rev,changes:ch,verified:!!SVR.draft.verified});SVR.busy.delete(x.no);
  if(r.status===401)return toLogin('登录已过期，请重新登录');
  if(r.ok||r.error==='venue_stale'){SVR.edit=null;SVR.draft=null}
  admToast(r.ok?'改好了':r.error==='venue_stale'?'没保存：这场刚被别人改过，已重新读取，请再改一次':r.error==='invalid'?'没保存：有的值不对（上线的场次还要有开始时间和怎么参加）':realErr(r));await svrLoad()}
function svrCard(){if(SVR.items===null&&!SVR.err&&!SVR.loading)svrLoad();else if(!SVR.loading&&!SVR.edit&&Date.now()-SVR.loadedAt>30000)svrLoad();
  const can=realCan('venue.review');
  const head=`<div class="ch"><b>俱乐部活动待核对</b><small>${SVR.items?`${SVR_ST[SVR.st]} ${SVR.total} 场${SVR.total>SVR.items.length?`，这里先列 ${SVR.items.length} 场`:''}`:''}</small><button class="btn sm" data-svr="reload" style="margin-left:auto">刷新</button></div>
    <div class="rowacts">${Object.entries(SVR_ST).map(([k,v])=>`<button class="btn sm${k===SVR.st?' p':''}" data-svr="tab" data-st="${k}" aria-pressed="${k===SVR.st}">${v}</button>`).join('')}</div>`;
  if(SVR.items===null)return `<div class="card">${head}<p class="cap">${SVR.err?esc(SVR.err)+' <button class="btn sm" data-svr="reload">重试</button>':'读取中…'}</p></div>`;
  return `<div class="card">${head}${svrHealth()}${svrInfo(can)}${SVR.err?`<p class="cap" style="color:var(--crit)">${esc(SVR.err)}（下面是上次读到的）</p>`:''}
  ${SVR.items.length?`<table><thead><tr><th>球场</th><th>活动</th><th></th></tr></thead><tbody>${SVR.items.map(x=>svrRow(x,can)).join('')}</tbody></table>`:`<div class="empty">${SVR.st==='draft'?'没有待核对的俱乐部活动 ✓':`没有${SVR_ST[SVR.st]}的活动`}</div>`}
  <p class="cap">打开来源确认时间、费用、外人能不能去都对，再点「核对过，上线」；上线后球友在「今晚去哪打」能看到。把握高的排在前面。</p></div>`}
if(NBQ_MODE==='real'){const put=e=>{const t=e.target.closest&&e.target.closest('[data-sve]');if(t&&SVR.draft)SVR.draft[t.dataset.sve]=t.type==='checkbox'?t.checked:t.value};
  document.addEventListener('input',put);document.addEventListener('change',put)}
if(NBQ_MODE==='real'){const _rv=REAL_PAGES.review;REAL_PAGES.review=()=>_rv()+svrCard();
  REAL_RESET.push(()=>{Object.assign(SVR,{st:'draft',items:null,total:0,err:null,loading:false,loadedAt:0,health:null,edit:null,draft:null,orig:null});SVR.busy.clear()});
  document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-svr]');if(!b||b.disabled)return;const k=b.dataset.svr;
    if(k==='reload'){SVR.items=null;SVR.err=null;render();return svrLoad()}
    if(k==='save')return sveSave();if(k==='cancel'){SVR.edit=null;SVR.draft=null;return render()}
    if(k==='tab'){if(b.dataset.st!==SVR.st){SVR.edit=null;SVR.draft=null;SVR.st=b.dataset.st;SVR.items=null;SVR.err=null;render();svrLoad()}return}
    if(k==='info')return svrInfoCheck(b.dataset.venue,b.dataset.grp);
    const x=SVR.items&&SVR.items.find(y=>+y.no===+b.dataset.no);if(x&&k==='content'){SVR.edit=x.no;SVR.draft=sveDraft(x);SVR.orig=Object.assign({},SVR.draft);return render()}if(x&&k==='date')return svrDate(x);if(x&&k==='phone')return svrPhone(x);if(x&&k==='source')return svrSource(x);
    const act=x&&SVR_ACT[SVR.st].find(z=>z[0]===k);
    if(act&&(!act[2]||confirm(act[2])))return svrVerify(x,k)})}
