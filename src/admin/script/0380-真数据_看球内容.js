/* =====================================================================
 * 真数据 · 看球内容（#1006，ADR 0028）：赛程与球员表单。整份配置是一个 JSON：改页面上的副本 → 保存到草稿 → 发布；可退回旧版本。
 *   这一页改 赛期 / 球员 / 场次 / 出场预测 / 比赛 / 首页大卡（0381）；投票、碰头点、指南原样带着走。
 *   草稿可以先存不完整的，哪里不对由服务端（server/watch/content.mjs）说，有错不能发布。选填项留空 = 不存这个字段。
 * ===================================================================== */
const WTC={d:null,work:null,problems:[],changes:null,fix:[],dirty:false,err:null,loading:false,busy:false};
const wtcBlank=()=>({event:{id:'ao27',tz:'Australia/Melbourne'},players:[],sessions:[],slots:[],matches:[],cards:[],polls:[],places:[],meetTimes:{d:[],n:[]},guide:[]});
// [字段, 表头, 类型]；类型：空 = 文字，date / num / bool / list（「、」分隔）/ extra（一行一个「类型｜标题」）/ player / session / sure / status
const WTC_EVENT=[['start','开始（含资格赛）','date'],['mainStart','正赛开始','date'],['end','结束','date']];
const WTC_SEC=[
  ['players','球员',[['key','键（小写英文）'],['name','名字'],['short','简称'],['latin','英文名'],['color','颜色'],['cn','中国球员','bool'],['rank','排名','num'],['group','分组']]],
  ['sessions','场次',[['key','场次键（2027-01-18:d 日场，:n 夜场）'],['stage','阶段'],['dayTime','日场时间'],['nightTime','夜场时间'],['extra','附加活动（类型｜标题）','extra']]],
  ['slots','球员哪天出场（日历橙点）',[['player','球员','player'],['dates','日期（多个用「、」）','list'],['sure','把握','sure']]],
  ['matches','比赛',[['id','编号'],['session','场次','session'],['round','轮次'],['court','球场'],['order','第几场','num'],['notBefore','不早于'],['a','球员 A'],['b','球员 B'],['status','状态','status'],['was','原时间（有变时填）'],['source','官方来源链接'],['note','备注']]]];
/* 演示数据（同 docs/design/ao2027/preview_seed.json）：只在「从没发布过」时给个「载入演示数据」按钮，载入后还要自己保存、发布 */
const WTC_DEMO={"event":{"id":"ao27","tz":"Australia/Melbourne","start":"2027-01-11","mainStart":"2027-01-17","end":"2027-01-31"},"players":[{"key":"sinner","name":"辛纳","short":"辛纳","latin":"Sinner","color":"#e85d2a","cn":false,"group":"star"},{"key":"alcaraz","name":"阿尔卡拉斯","short":"阿尔卡","latin":"Alcaraz","color":"#2a7de8","cn":false,"group":"star"},{"key":"djokovic","name":"德约科维奇","short":"德约科","latin":"Djokovic","color":"#2a9d5c","cn":false,"group":"star"},{"key":"sabalenka","name":"萨巴伦卡","short":"萨巴伦","latin":"Sabalenka","color":"#c0392b","cn":false,"group":"star"},{"key":"swiatek","name":"斯瓦泰克","short":"斯瓦泰","latin":"Swiatek","color":"#8e44ad","cn":false,"group":"star"},{"key":"zheng","name":"郑钦文","short":"郑钦文","latin":"Zheng","color":"#d4a017","cn":true,"group":"cn"}],"sessions":[],"matches":[],"polls":[],"places":[],"guide":[],"slots":[{"player":"sinner","dates":["2027-01-17","2027-01-18"],"sure":"maybe"},{"player":"alcaraz","dates":["2027-01-17","2027-01-18"],"sure":"maybe"},{"player":"djokovic","dates":["2027-01-17","2027-01-18"],"sure":"maybe"},{"player":"sabalenka","dates":["2027-01-17","2027-01-18"],"sure":"maybe"},{"player":"swiatek","dates":["2027-01-17","2027-01-18"],"sure":"maybe"},{"player":"zheng","dates":["2027-01-17","2027-01-18"],"sure":"maybe"}],"cards":[{"id":"c1","order":1,"tone":1,"eyebrow":"倒计时","title":"澳网正赛开打","big":{"kind":"countdown","value":"2027-01-17"},"unit":"","body":{"kind":"line","text":"墨尔本公园 · 官方赛程出来后这里会更新"},"buttons":[{"label":"官网","to":{"kind":"url","value":"https://ausopen.com/whats-on"}}]},{"id":"c2","order":2,"tone":2,"eyebrow":"01-10","title":"AO Kids Tennis Day 儿","big":{"kind":"text","value":"01-10"},"unit":"","body":{"kind":"line","text":"Melbourne Park"},"buttons":[{"label":"看这天","to":{"kind":"day","value":"2027-01-10"}}]},{"id":"c3","order":3,"tone":3,"eyebrow":"01-11","title":"资格赛开打 + 球员公开训练（Rod L","big":{"kind":"text","value":"01-11"},"unit":"","body":{"kind":"line","text":"Melbourne Park"},"buttons":[{"label":"看这天","to":{"kind":"day","value":"2027-01-11"}}]},{"id":"c4","order":4,"tone":4,"eyebrow":"01-12","title":"慈善赛：阿尔卡拉斯 vs 鲁德（Char","big":{"kind":"text","value":"01-12"},"unit":"","body":{"kind":"line","text":"Rod Laver Arena"},"buttons":[{"label":"看这天","to":{"kind":"day","value":"2027-01-12"}}]}]};
const WTC_NEW={players:{cn:false},sessions:{},slots:{dates:[],sure:'maybe'},matches:{status:'set'}};
const wtcOpts=t=>t==='sure'?[['maybe','推算'],['expected','预计'],['confirmed','已确认']]:t==='status'?[['set','已排定'],['moved','有变'],['over','已结束']]
  :t==='player'?WTC.work.players.filter(p=>p.key).map(p=>[p.key,p.name||p.key]):WTC.work.sessions.filter(s=>s.key).map(s=>[s.key,s.key]);
const wtcCan=()=>realCan('watch.publish')&&!(RL.me&&Array.isArray(RL.me.cities)&&RL.me.cities.length);
function wtcTake(draft){WTC.d.draft=draft;WTC.work={...wtcBlank(),...JSON.parse(JSON.stringify(draft.doc||{}))};WTC.dirty=false}
async function wtcLoad(){if(WTC.loading)return;WTC.loading=true;const r=await admApi('GET','/watch/content');WTC.loading=false;
  if(r.status===401)return toLogin('登录已过期，请重新登录');
  if(r.ok&&r.body&&r.body.draft){WTC.d=r.body;WTC.problems=r.body.problems||[];WTC.changes=r.body.changes;WTC.fix=[];WTC.err=null;wtcTake(r.body.draft)}else WTC.err=r.status===403?'你的角色不能查看看球内容':realErr(r);
  if(RL.me&&S.page==='watch')render()}
// 保存 / 发布 / 退回共用：失败时页面上的改动原样留着
async function wtcSend(send,done){if(WTC.busy)return;WTC.busy=true;render();const r=await send();WTC.busy=false;
  if(r.status===401)return toLogin('登录已过期，请重新登录');
  if(r.ok)return done(r.body);
  if(r.body&&Array.isArray(r.body.problems))WTC.problems=r.body.problems;
  admToast(r.error==='admin_config_stale'?'别人刚发布了新版本。点「刷新」后在新版本上再改':r.body&&r.body.problems?'内容还有错，见页面上的清单':realErr(r));render()}
const wtcAgain=msg=>()=>{admToast(msg);WTC.d=null;render();wtcLoad()};
function wtcSet(el){const [sec,i,path,t]=el.dataset.wtcf.split('.'),keys=path.split('/'),f=keys.pop(),s=el.value.trim();
  const o=keys.reduce((x,k)=>x[k]||(x[k]={}),sec==='event'?WTC.work.event:WTC.work[sec][+i]);
  // 换了类型，原来填的值就对不上了
  if(f==='kind'&&o.kind!==s)for(const k of ['value','text','post','poll'])delete o[k];
  const v=t==='bool'?el.checked:t==='num'||t==='tone'?(s===''?'':+s):t==='list'?s.split(/[、,，\s]+/).filter(Boolean)
    :t==='extra'?s.split('\n').map(x=>x.trim()).filter(Boolean).map(x=>{const [kind,...rest]=x.split(/[|｜]/);return {kind:kind.trim(),title:rest.join('｜').trim()}}):s;
  if(v==='')delete o[f];else o[f]=v;WTC.dirty=true}
function wtcInput(sec,i,[f,,t=''],o){const a=`data-wtcf="${sec}.${i}.${f}.${t}"${wtcCan()?'':' disabled'}`,v=o[f]??'';
  if(t==='bool')return `<input type="checkbox" ${a}${v?' checked':''}>`;
  if(t==='extra')return `<textarea class="search" ${a} style="width:180px;min-height:44px">${esc((o[f]||[]).map(x=>x.kind+'｜'+x.title).join('\n'))}</textarea>`;
  if(['player','session','sure','status'].includes(t)){const list=wtcOpts(t),all=v&&!list.some(x=>x[0]===v)?[...list,[v,v+'（不存在）']]:list;
    return `<select class="search" ${a} style="width:150px"><option value="">（选）</option>${all.map(([k,n])=>`<option value="${esc(k)}"${k===v?' selected':''}>${esc(n)}</option>`).join('')}</select>`}
  return `<input class="search" ${a}${t==='date'?' type="date"':t==='num'?' type="number"':''} value="${esc(Array.isArray(v)?v.join('、'):String(v))}" style="width:${f==='source'?260:t==='num'?70:130}px">`}
function wtcSection([sec,title,cols]){const rows=WTC.work[sec],can=wtcCan();
  return `<div class="card"><div class="ch"><b>${esc(title)}</b><small>${rows.length} 条</small>${can?`<button class="btn sm" data-wtc="add" data-s="${sec}" style="margin-left:auto">＋ 加一条</button>`:''}</div>
  ${rows.length?`<div style="overflow-x:auto"><table><thead><tr>${cols.map(c=>`<th>${esc(c[1])}</th>`).join('')}<th></th></tr></thead><tbody>${rows.map((o,i)=>`<tr>${cols.map(c=>`<td>${wtcInput(sec,i,c,o)}</td>`).join('')}<td>${can?`<button class="btn sm" data-wtc="del" data-s="${sec}" data-i="${i}" title="删掉这一条">×</button>`:''}</td></tr>`).join('')}</tbody></table></div>`:'<p class="cap">还没有。</p>'}</div>`}
// 发布前摘要：和线上最新版比改了什么；改了已发布比赛的时间 / 场次 / 球场 / 顺序 / 对阵，要选「有变」填原时间，或勾「录错」
function wtcChanges(){const c=WTC.changes;if(!c||WTC.dirty)return WTC.changes&&WTC.dirty?'<p class="cap">有没保存的改动，保存后这里会列出和线上的差别。</p>':'';
  return `<div class="cap" style="margin-top:6px"><b>和线上比：</b>${c.lines.length?c.lines.map(esc).join('；'):'没有差别'}</div>`+
    c.need.map(x=>`<label class="cap" style="display:block;color:${x.moved||WTC.fix.includes(x.id)?'inherit':'var(--crit)'}"><input type="checkbox" data-wtcfix="${esc(x.id)}"${WTC.fix.includes(x.id)?' checked':''}${x.moved?' disabled':''}> 比赛 ${esc(x.id)} ${x.del?'被删了（含换编号重建）：勾上 = 确认录错':'的时间 / 场次 / 球场 / 顺序 / 对阵改了：'+(x.moved?'已标「有变」':'勾上 = 录错；或把状态改成「有变」并填原时间')}</label>`).join('')}
function wtcHead(){const d=WTC.d.draft,v=WTC.d.versions||[],can=wtcCan(),b=WTC.busy?' disabled':'';
  return `<div class="card"><div class="ch"><b>看球内容 ${d.version?'v'+d.version:'（还没发布过）'}</b><small>${d.has_draft?`有未发布的草稿${d.updated_by?` · ${esc(d.updated_by)} ${esc(rpAgo(d.updated_at))}`:''}`:'没有未发布的改动'}</small><button class="btn sm" data-wtc="reload" style="margin-left:auto">刷新</button></div>
  ${WTC.problems.length?`<p class="cap" style="color:var(--crit)">草稿里还有 ${WTC.problems.length} 处要改，改完才能发布：<br>${WTC.problems.slice(0,20).map(esc).join('<br>')}</p>`:''}
  ${wtcChanges()}
  ${can?`<div class="rowacts"><button class="btn sm p" data-wtc="save"${b}>保存到草稿</button><button class="btn sm" data-wtc="paste"${b}>粘贴整份 JSON</button>${!d.version&&!d.has_draft?`<button class="btn sm" data-wtc="demo"${b}>载入演示数据</button>`:''}${d.has_draft?`<input class="search" id="wtcNote" maxlength="60" placeholder="这次改了什么（发布必填）" style="width:240px"><button class="btn sm" data-wtc="publish"${b}>发布</button>`:''}</div>`:'<p class="cap">只能看：改看球内容需要超级管理员或运营，且不能是限城市的账号。</p>'}
  ${v.length?`<details style="margin-top:8px"><summary class="cap">最近的版本（可退回）</summary><table><tbody>${v.map(x=>`<tr><td class="mono">v${x.version}</td><td>${esc(x.note||'')}</td><td><small>${esc(x.published_by||'系统')} · ${esc(upDate(x.published_at))}</small></td><td>${can&&x.version!==d.version?`<button class="btn sm" data-wtc="rollback" data-v="${x.version}"${b}>退回到这一版</button>`:''}</td></tr>`).join('')}</tbody></table></details>`:''}</div>`}
function realWatchPage(){if(!realCan('watch.publish'))return '<div class="card nodata"><h2>看球内容</h2><p>你的角色不能看这一页（超级管理员和运营可以）。</p></div>';
  if(!WTC.d&&!WTC.err&&!WTC.loading)wtcLoad();
  if(!WTC.d)return `<div class="card nodata"><h2>看球内容</h2><p>${WTC.err?esc(WTC.err)+' <button class="btn sm" data-wtc="reload">重试</button>':'读取中…'}</p></div>`;
  return wtcHead()+`<div class="card"><div class="ch"><b>赛期</b></div><div class="rowacts">${WTC_EVENT.map(c=>`<label class="cap">${c[1]} ${wtcInput('event',0,c,WTC.work.event)}</label>`).join('')}</div></div>`+WTC_SEC.map(wtcSection).join('')+wtcCards()}
if(NBQ_MODE==='real'){REAL_PAGES.watch=()=>realWatchPage();
  PAGES.splice(PAGES.findIndex(p=>p[0]==='digests'),0,['watch','看球内容']);TITLES.watch='看球内容';IC.watch='<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3z"/>';
  REAL_RESET.push(()=>Object.assign(WTC,{d:null,work:null,problems:[],changes:null,fix:[],dirty:false,err:null,loading:false,busy:false}));
  for(const ev of ['input','change','compositionend'])document.addEventListener(ev,e=>{const el=e.target.closest&&e.target.closest('[data-wtcf]');if(!el||e.isComposing&&ev!=='compositionend')return;wtcSet(el);
    if(ev==='change'&&el.hasAttribute('data-wtcre'))return render();
    const [sec,i]=el.dataset.wtcf.split('.'),pv=sec==='cards'&&document.querySelector(`[data-wtcpv="${i}"]`);if(pv)pv.innerHTML=wtcPreview(WTC.work.cards[+i])});
  document.addEventListener('change',e=>{const el=e.target.closest&&e.target.closest('[data-wtcfix]');if(!el)return;const id=el.dataset.wtcfix;WTC.fix=WTC.fix.filter(x=>x!==id).concat(el.checked?[id]:[]);render()});
  document.addEventListener('click',e=>{const t=e.target.closest&&e.target.closest('[data-wtc]');if(!t||t.disabled)return;const k=t.dataset.wtc;
    if(k==='reload'){if(WTC.dirty&&!confirm('页面上有没保存的改动，刷新会丢掉。继续？'))return;WTC.d=null;WTC.err=null;render();return wtcLoad()}
    if(k==='paste'){const raw=prompt('粘贴整份看球配置 JSON（会覆盖页面上的内容，之后还要点「保存到草稿」）');if(!raw)return;let o;try{o=JSON.parse(raw)}catch(e){return admToast('不是合法的 JSON：'+e.message)}
      if(!o||typeof o!=='object'||Array.isArray(o))return admToast('应该是一个对象');WTC.work={...wtcBlank(),...o};WTC.dirty=true;admToast('已载入，点「保存到草稿」再发布');return render()}
    if(k==='demo'){if(WTC.dirty&&!confirm('页面上有没保存的改动，载入会覆盖。继续？'))return;WTC.work={...wtcBlank(),...JSON.parse(JSON.stringify(WTC_DEMO))};WTC.dirty=true;admToast('已载入演示数据，点「保存到草稿」再发布');return render()}
    if(k==='add'){WTC.work[t.dataset.s].push(JSON.parse(JSON.stringify(WTC_NEW[t.dataset.s])));WTC.dirty=true;return render()}
    if(k==='del'){WTC.work[t.dataset.s].splice(+t.dataset.i,1);WTC.dirty=true;return render()}
    const base=WTC.d.draft.version;
    if(k==='save')return wtcSend(()=>admApi('POST','/watch/content/save',{doc:WTC.work,base}),j=>{wtcTake(j.draft);WTC.problems=j.problems||[];WTC.changes=j.changes;admToast('已存进草稿（还没发布）');render()});
    if(k==='publish'){const note=($('#wtcNote')||{}).value?.trim()||'';if(WTC.dirty)return admToast('有改动还没保存，先点「保存到草稿」');if(!note)return admToast('请写一句这次改了什么');
      return wtcSend(()=>admApi('POST','/watch/content/publish',{note,base,fix:WTC.fix}),wtcAgain('已发布'))}
    if(k==='rollback')return admAskReason(`退回到 v${t.dataset.v}（作为新版本发布，草稿和没保存的改动一起清掉）`,note=>wtcSend(()=>admApi('POST','/watch/content/rollback',{version:+t.dataset.v,base,note:note.slice(0,60)}),wtcAgain('已退回（发布成了新版本）')))})}
