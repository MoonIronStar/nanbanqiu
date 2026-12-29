/* ===== Club Social 球友纠错表单（方案 §5.2–5.4）。地址 #/social/<编号>/fix，手机整页、电脑右侧面板；独立节点，详情每分钟重画不碰它。
 * 内容只留在内存（登录、切后台回来还在）；有改动时返回先问一句。请求体由 snFixBody（0630）拼，一次只发一条。 */
const SNF={no:null,s:null,f:null,open:{},busy:false,err:'',done:false};
const snFixOn=()=>!(typeof NBQ_OFF!=='undefined'&&NBQ_OFF.includes('off_social_write'));
const snFixBlank=()=>({time:null,when:'',place:'',fee_member:'',fee_visitor:'',join:'',stop:'',stopDate:'',note:'',confirmed:false});
const snFixDirty=()=>!!SNF.s&&!SNF.done&&!!snFixBody(SNF.f,SNF.s);
const SN_ERR={venue_suggest_limit:'你最近提得有点多（同一场 30 天 3 次、每天 5 次），过几天再来。',venue_flag_limit:'今天报得有点多，明天再来。',venue_new_account:'新注册 24 小时内还不能提更正，明天再来。',
  social_off:'更正功能暂时关闭了，稍后再试。',message_link:'文字里不要带网址。',note_contact:'不要写手机号或邮箱。',network:'没发出去，网络不太好。内容还在，再点一次。'};
const SN_JOINW={go:'直接去',ask:'要先报名',members:'只给会员'};
function snFixOpen(){const D=SN.d,s=D.s;if(!s||!s.venue)return;if(SNF.no!==D.no||SNF.done)Object.assign(SNF,{no:D.no,f:snFixBlank(),open:{},err:'',done:false});SNF.s=Object.assign({},s,{no:D.no});SNF.pushed=true;location.hash='#/social/'+D.no+'/fix';snRouteSync()}
function snFixNow(){const s=SNF.s,r=snOneRule(s),p=snPrices(s).map(x=>x[0]+' '+x[1]).join('，');
  return{time:(s.times||[]).map(t=>(t.repeat==='weekly'?'每周'+(t.dow||[]).map(d=>'一二三四五六日'[d-1]).join('、'):t.on_date||'每月')+' '+[t.start,t.end].filter(Boolean).join('–')).join('；'),
    place:[s.venue.name,s.venue.suburb].filter(Boolean).join('，'),fee:p,join:SN_JOINW[snJoinNow(s)]||''}}
const snInp=(k,label,v,o)=>`<label class="csn-fl"><span>${label}</span><input id="csn_${k}" data-fix="${k}" value="${esc(v||'')}" ${o||''} enterkeyhint="done"></label><p class="csn-bad" data-bad="${k}">${esc(snBadText(v||''))}</p>`;
function snFixEdit(k){const f=SNF.f,r=snOneRule(SNF.s);
  if(k==='time'){if(!r)return snInp('when','实际是什么时间？',f.when,'maxlength="60"');const t=f.time||{dow:r.dow[0],start:r.start||'',end:r.end||''};
    return `<div class="csn-trow"><select data-fix="dow" aria-label="星期">${[...'一二三四五六日'].map((w,i)=>`<option value="${i+1}"${+t.dow===i+1?' selected':''}>周${w}</option>`).join('')}</select><input type="time" data-fix="start" value="${esc(t.start)}" aria-label="开始"><input type="time" data-fix="end" value="${esc(t.end)}" aria-label="结束"></div>`}
  if(k==='place')return snInp('place','实际在哪里打？场地名或地址',f.place,'maxlength="60"');
  if(k==='fee')return `<div class="csn-frow">${snInp('fee_member','会员',f.fee_member,'type="number" inputmode="decimal" min="0" max="500"')}${snInp('fee_visitor','非会员',f.fee_visitor,'type="number" inputmode="decimal" min="0" max="500"')}</div>`;
  return `<div class="csn-radios" role="radiogroup">${Object.entries(SN_JOINW).map(([v,t])=>`<label><input type="radio" name="csnJoin" data-fix="join" value="${v}"${f.join===v?' checked':''}>${t}</label>`).join('')}</div>`}
function snFixHTML(){const top=`<div class="csn-dt"><button class="csn-x" data-fixa="back" aria-label="返回"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg></button></div>`;
  if(SNF.done)return top+`<div class="csn-empty"><b>收到了，谢谢你</b><span>${SNF.done==='demo'?'这是演示数据，没有真的提交':'我们核对后会更新这一页，让下一位球友少跑冤枉路。'}</span></div>`;
  const f=SNF.f,now=snFixNow(),all=f.stop==='forever',c=snClock(),x=snItems().find(i=>i.no===SNF.no&&i.date>=c.today),next=((SNF.s.next||[]).find(n=>n.date>=c.today)||x||{}).date;
  const rows=[['time','时间'],['place','地点'],['fee','费用'],['join','参加']].map(([k,t])=>{const on=SNF.open[k],v=now[k];
    return `<div class="csn-fr"><div class="csn-fh"><span>${t}</span><b class="${on&&v?'old':''}">${esc(v||'还没有')}</b><button data-fixa="edit" data-k="${k}">${on?'撤销':v?'改正':'补充'}</button></div>${on?snFixEdit(k):''}</div>`}).join('');
  return top+`<div class="csn-dsc csn-form"><h2>哪些信息要更新一下？</h2>${all?'':rows}
  <label class="csn-ck"><input type="checkbox" data-fix="stopOn"${f.stop?' checked':''}>这场活动停办了</label>
  ${f.stop?`<div class="csn-radios" role="radiogroup">${next?`<label><input type="radio" name="csnStop" data-fix="stop" value="once"${f.stop==='once'?' checked':''}>只停 ${snMD(next)}这次</label>`:''}<label><input type="radio" name="csnStop" data-fix="stop" value="forever"${all?' checked':''}>以后都不办了</label></div>`:''}
  <label class="csn-fl"><span>还有要补充的吗？（选填）</span><textarea id="csn_note" data-fix="note" rows="4" maxlength="200" placeholder="比如：假期停到哪天、要先报名、从哪个门进">${esc(f.note)}</textarea></label><p class="csn-bad" data-bad="note">${esc(snBadText(f.note))}</p>
  <label class="csn-ck"><input type="checkbox" data-fix="confirmed"${f.confirmed?' checked':''}>我已经跟俱乐部确认过</label>
  <p class="csn-bad csn-ferr" role="alert">${esc(SNF.err)}</p></div>
  <div class="csn-bar"><button class="csn-btn p" data-fixa="send"${snFixCan()?'':' disabled'}>提交</button></div>`}
const snFixCan=()=>!SNF.busy&&snFixDirty()&&!['place','when','note'].some(k=>snBadText(SNF.f[k]));
function snFixDraw(){const el=document.getElementById('snForm');if(!el)return;const q=el.querySelector('.csn-form'),top=q?q.scrollTop:0;el.innerHTML=snFixHTML();const n=el.querySelector('.csn-form');if(n)n.scrollTop=top}
// 地址变了：进 / 出表单。有改动时返回先问
function snFixSync(){const el=document.getElementById('snForm'),at=snAt();if(!el)return;
  if(at&&at.fix){if(SNF.no!==at.no||!SNF.s){history.replaceState(null,'',location.pathname+location.search+'#/social/'+at.no);return snRouteSync()}if(el.hidden){el.hidden=false;snFixDraw()}return}
  if(el.hidden)return;if(SNF.pushed&&at&&at.no===SNF.no&&snFixDirty()&&!SNF.leaving&&!confirm('放弃这次填写？'))return history.forward();
  if(at&&snFixDirty())Object.assign(SNF,{f:snFixBlank(),open:{},err:''});SNF.leaving=false;SNF.pushed=false;el.hidden=true;el.innerHTML=''}
function snFixInput(e){const t=e.target.closest&&e.target.closest('#snForm [data-fix]');if(!t||!SNF.f)return;const f=SNF.f,k=t.dataset.fix;
  if(k==='stopOn'){f.stop=t.checked?'once':'';if(t.checked){const n=(SNF.s.next||[])[0];f.stopDate=n?n.date:'';if(!n)f.stop='forever'}return snFixDraw()}
  if(k==='stop'){f.stop=t.value;return snFixDraw()}
  if(k==='dow'||k==='start'||k==='end'){const r=snOneRule(SNF.s);f.time=Object.assign(f.time||{dow:r.dow[0],start:r.start||'',end:r.end||''},{[k]:t.value})}
  else if(k==='confirmed')f.confirmed=t.checked;else f[k]=t.value;
  SNF.err='';const bad=document.querySelector(`#snForm [data-bad="${k}"]`);if(bad)bad.textContent=snBadText(t.value);const b=document.querySelector('#snForm [data-fixa="send"]');if(b)b.disabled=!snFixCan()}
async function snFixSend(){if(!snFixCan())return;const body=snFixBody(SNF.f,SNF.s);
  if(!snReal()){SNF.done='demo';return snFixDraw()}
  if(!ME)return openAuth(()=>snFixDraw(),'登录后提交，填好的内容还在');
  SNF.busy=true;SNF.err='';snFixDraw();const key='venue_suggest',end=typeof nbqPend!=='undefined'?nbqPend.begin(key,{done:null,now:true}):null;let r;
  try{const k=NBQ_IDEM.key(key,body);r=await NBQ_NET.post('/api/venues/suggest',body,{idem:k});NBQ_IDEM.done(key,r)}catch(e){console.error(e);r={ok:false,code:'network'}}
  SNF.busy=false;if(end)end(!!(r&&r.ok));
  if(!r||r.code!=='login_required')snTrk('social_act',r&&r.ok?{no:SNF.no,act:'sent'}:{no:SNF.no,act:'send_fail',code:String(r&&(r.detail||r.code)||'network')});   // 提交漏斗（方案 §5.7）：打开 = act fix
  if(r&&r.ok)SNF.done=true;
  else if(r&&r.code==='not_found'){SNF.leaving=true;toast('这场活动已经下架了');history.back();snLoadOne(SNF.no);return}
  else if(r&&r.code!=='login_required')SNF.err=SN_ERR[r.detail]||SN_ERR[r.code]||(r.status>0&&r.status<500?apiErrText(r.code):SN_ERR.network);
  snFixDraw()}
function snFixClick(e){const b=e.target.closest&&e.target.closest('#snForm [data-fixa]');if(!b||b.disabled)return;const a=b.dataset.fixa;
  if(a==='back'){if(SNF.done)SNF.leaving=true;return history.back()}
  if(a==='send')return snFixSend();
  const k=b.dataset.k,f=SNF.f;if(SNF.open[k]){delete SNF.open[k];if(k==='time'){f.time=null;f.when=''}else if(k==='fee')f.fee_member=f.fee_visitor='';else f[k]=''}else SNF.open[k]=true;snFixDraw()}
function snFixStart(host){const el=document.createElement('div');el.id='snForm';el.className='csn-det csn-formbox';el.setAttribute('role','dialog');el.setAttribute('aria-label','更新活动信息');el.hidden=true;host.appendChild(el);
  document.addEventListener('click',snFixClick);document.addEventListener('input',snFixInput);document.addEventListener('change',snFixInput)}
// 更正被采纳的通知（social_fixed，迁移 20270216；方案 §5.7 第二期）：文案 + 点开去那一场。开关关着时 0495 已经不收这种通知
if(typeof ntfText==='function'){const _snNt=ntfText;ntfText=function(n){return n&&n.kind==='social_fixed'?['你提的更新已经改好了','下一位球友就不会白跑了，点开看看 ›']:_snNt.apply(this,arguments)}}
if(typeof nrOpen==='function'){const _snNo=nrOpen;nrOpen=function(n){if(n&&n.kind==='social_fixed'){n.read=true;nrBadge();if(NBQ_SOCIAL_ON&&n.social_no)snOpen(n.social_no);return}return _snNo.apply(this,arguments)}}
