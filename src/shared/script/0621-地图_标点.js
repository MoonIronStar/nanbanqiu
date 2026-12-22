/* ===== 地图：标一个新地点、给已有地点写感受（ADR 0033）=====
 * 标点三步：① 地图正中出准星，拖地图对准 →「就是这里」② 问服务器附近有没有已经标过的（有就先问是不是同一个，是就去它那里写感受）
 *   ③ 弹层填：类型（正式练习墙 / 适合对墙打）、名字（可不填）、感受（必填）、照片（可选，一张，走场边同一条照片管线）→ 提交审核。
 * 写感受：弹层只有感受 + 照片。两种都要登录；规则（新号、城市范围、30 天一次、限频）都在服务器，这里只把错误码翻成人话。
 * 写入一律带幂等键（NBQ_IDEM），成功后重读服务器；失败保留已填内容。 */
const MP_W={mode:null,no:null,kind:'wall',attrs:{},ph:null,q:null,busy:false,lat:null,lng:null};
const mpNeedLogin=then=>{if(mpUid())return false;openAuth(()=>{mpLoad();then()},'登录后可以标记'+mpL().noun+'、写感受');return true};
function mpAct(k,b){
  if(k==='add'){if(mpNeedLogin(()=>mpPickStart()))return;return mpPickStart()}
  if(k==='feel'){if(mpNeedLogin(()=>mpCompose('feel',MP.d.no)))return;return mpCompose('feel',MP.d.no)}
  if(k==='pickno'){MP.pick=null;mpDraw();return}
  if(k==='pickok')return mpPickDone();
  if(k==='same'){MP.pick=null;return mpGo(+b.dataset.no)}
  if(k==='notsame'){MP.pick=null;mpDraw();return mpCompose('add')}
  if(k==='kind'){MP_W.kind=b.dataset.v;document.querySelectorAll('.mp-sheetbox [data-mp="kind"]').forEach(x=>x.setAttribute('aria-pressed',x===b?'true':'false'));return}
  if(k==='attr'){const a=b.dataset.k,v=b.dataset.v,on=MP_W.attrs[a]===v;if(on)delete MP_W.attrs[a];else MP_W.attrs[a]=v;   // 再点一下 = 取消（不填 = 不清楚）
    b.parentNode.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',!on&&x===b?'true':'false'));return}
  if(k==='attrn'){const a=mpL().attrs.find(x=>x.k===b.dataset.k),cur=+MP_W.attrs[a.k]||0,n=cur+ +b.dataset.d;   // − 减到最小再按一下 = 不填
    if(n<a.n[0])delete MP_W.attrs[a.k];else MP_W.attrs[a.k]=String(Math.min(a.n[1],n));const o=b.parentNode.querySelector('output');if(o)o.textContent=MP_W.attrs[a.k]||'—';return}
  if(k==='tag'){const t=document.getElementById('mpBody');if(!t)return;const v=mpTagToggle(t.value,b.dataset.v);if(v.length>t.maxLength&&t.maxLength>0){toast('字数满了');return}t.value=v;return mpTagSync()}
  if(k==='photo'){const f=document.querySelector('.mp-sheetbox [data-mpfile]');return f&&f.click()}
  if(k==='phdel'){if(MP_W.q&&MP_W.ph)MP_W.q.cancel(MP_W.ph.name);MP_W.ph=null;return mpPhDraw()}
  if(k==='phretry'){if(MP_W.q&&MP_W.ph)MP_W.q.retry(MP_W.ph.name);return}
  if(k==='submit')return mpSubmit();
  if(k==='cancel')return mpSheetClose()}
// ① 准星：地图正中就是要标的位置
function mpPickStart(){if(!MP.lf){toast('地图还没加载出来，稍后再试');return}MP.pick={step:'aim'};mpTrack('map_place_start');if(MP.lf&&MP.lf.getZoom()<15)MP.lf.setZoom(16);mpDraw()}
function mpPickHTML(){const P=MP.pick;
  if(P.step==='near')return `<p class="mp-q">附近已经有人标过，是同一个地方吗？</p>${P.near.map(p=>`<button class="mp-card" data-mp="same" data-no="${p.no}">${mpPh(p)}<span class="mp-cb"><b>${esc(mpTitle(p))}</b><small>${esc(mpKind(p.kind))} · 约 ${Math.round(+p.m||0)} 米</small><span class="mp-cl">是它，去写感受</span></span></button>`).join('')}
    <div class="mp-acts"><button class="mp-btn" data-mp="pickno">取消</button><button class="mp-btn p" data-mp="notsame">不是，继续标</button></div>`;
  return `<p class="mp-q"><b>拖动地图，对准位置</b></p>
    <div class="mp-acts"><button class="mp-btn" data-mp="pickno">取消</button><button class="mp-btn p" data-mp="pickok"${P.busy?' disabled':''}>${P.busy?'正在查附近…':'就是这里'}</button></div>`}
// ② 问附近：查不到（断网）也让继续，服务器审核时还会再看重复
async function mpPickDone(){const P=MP.pick;if(!P||P.busy||!MP.lf)return;const c=MP.lf.getCenter();MP_W.lat=+c.lat.toFixed(6);MP_W.lng=+c.lng.toFixed(6);
  let near=[];if(mpReal()){P.busy=true;mpDraw();const r=await NBQ_NET.post('/api/map/'+MP.layer+'/nearby',{lat:MP_W.lat,lng:MP_W.lng});P.busy=false;
    if(MP.pick!==P)return;if(r&&r.ok&&r.data&&Array.isArray(r.data.places))near=r.data.places.filter(x=>x.status==='verified').slice(0,3);
    else if(r&&!r.ok&&r.code&&r.code!=='busy_retry'&&r.status!==0){toast(apiErrText(r.code),{kind:'err'});mpDraw();return}}
  if(near.length){MP.pick={step:'near',near};mpDraw();return}
  MP.pick=null;mpDraw();mpCompose('add')}
// ③ 表单
function mpCompose(mode,no){const L=mpL(),add=mode==='add';Object.assign(MP_W,{mode,no:no||null,ph:null,busy:false,kind:Object.keys(L.kinds)[0],attrs:{}});if(MP_W.q)MP_W.q=null;
  mpSheet(`<div class="mp-form"><h3 class="mp-fh">${add?'标一个'+esc(L.noun):'写写你的感受'}</h3>
    ${add&&!mpOneKind()?`<div class="mp-seg" role="group" aria-label="类型">${Object.entries(L.kinds).map(([k,t])=>`<button type="button" data-mp="kind" data-v="${k}" aria-pressed="${k===MP_W.kind}">${esc(t)}</button>`).join('')}</div>`:''}
    ${add?`<label class="mp-lab">名字<small>可不填</small><input id="mpName" maxlength="60" enterkeyhint="done" autocomplete="off" placeholder="${esc(L.namePh)}"></label>${mpAttrsHTML(L)}`:''}
    <label class="mp-lab">${add?'你的感受':'感受'}<textarea id="mpBody" rows="3" maxlength="${mpBodyMax()}" placeholder="${esc(L.feelPh)}"></textarea></label>
    <div class="mp-tags" role="group" aria-label="常写的几点">${L.tags.map(s=>`<button type="button" class="mp-tag" data-mp="tag" data-v="${esc(s)}" aria-pressed="false">${esc(s)}</button>`).join('')}</div>
    <div class="mp-phbox" data-mpph></div><input type="file" accept="image/*" hidden data-mpfile>
    <button class="mp-btn p mp-go" data-mp="submit">${add?'提交审核':'发布'}</button></div>`,()=>mpSheetClose());
  const f=document.querySelector('.mp-sheetbox [data-mpfile]');if(f)f.addEventListener('change',()=>{const x=f.files&&f.files[0];f.value='';if(x)mpPhPick(x)});
  const t=document.getElementById('mpBody');if(t)t.addEventListener('input',mpTagSync);
  document.querySelectorAll('.mp-sheetbox .mp-tags,.mp-sheetbox .mp-attrs').forEach(g=>g.addEventListener('mousedown',e=>e.preventDefault()));   // 正在打字时点标签 / 选项不抢焦点，键盘不收
  mpPhDraw()}
// 客观信息（只有带 attrs 的层）：一行一项，标签在左；选项点一下选、再点取消；片数用 − / ＋，都可以不填
const mpAttrsHTML=L=>L.attrs&&L.attrs.length?`<div class="mp-attrs">${L.attrs.map(a=>`<div class="mp-ar" role="group" aria-label="${esc(a.t)}"><span>${esc(a.t)}</span>${a.n
  ?`<span class="mp-step"><button type="button" data-mp="attrn" data-k="${a.k}" data-d="-1" aria-label="少一片">−</button><output>—</output><button type="button" data-mp="attrn" data-k="${a.k}" data-d="1" aria-label="多一片">＋</button></span>`
  :Object.entries(a.o).map(([v,t])=>`<button type="button" class="mp-tag" data-mp="attr" data-k="${a.k}" data-v="${v}" aria-pressed="false">${esc(t)}</button>`).join('')}</div>`).join('')}</div>`:'';
// 感受框下的标签：点一下把短语接到感受后面，再点一下拿掉；不弹键盘，可以连点几个。选没选中只看框里有没有这个短语（框里的字是唯一的状态，手改也跟着变）
const MP_TAG_SEP='，,、；;。！!？?\\s';
const mpTagRe=t=>new RegExp('(^|['+MP_TAG_SEP+'])'+t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?=$|['+MP_TAG_SEP+'])');
const mpTagHas=(v,t)=>mpTagRe(t).test(v||'');
const mpTagToggle=(v,t)=>{const s=(v||'').trim();if(!mpTagHas(s,t))return !s?t:/[，,、；;。！!？?]$/.test(s)?s+t:s+'，'+t;
  const m=mpTagRe(t).exec(s),a=s.slice(0,m.index),b=s.slice(m.index+m[0].length);return (m[1]?a+b:a+b.replace(/^[，,、；;]\s*/,'')).replace(/^[，,、；;\s]+|[，,、；;\s]+$/g,'')};
function mpTagSync(){const t=document.getElementById('mpBody');if(!t)return;document.querySelectorAll('.mp-sheetbox [data-mp="tag"]').forEach(b=>b.setAttribute('aria-pressed',mpTagHas(t.value,b.dataset.v)?'true':'false'))}
// 感受就是场边帖，字数上限跟场边配置走（服务器 map_feel_insert 用 sb_setting('post_max_len')）
const mpBodyMax=()=>{try{const n=+SB.CFG.settings.post_max_len;if(n>0)return n}catch(_){}return 60};
// 照片：可选、一张；选了就在后台压缩上传（场边同一条管线），提交时只带已经传好的
// 照片管线在场边模块里（SB.photo：压缩、三变体、上传队列）；场边没载入就不给加照片
const mpPh2=()=>typeof SB!=='undefined'&&SB&&SB.photo||null;
async function mpPhPick(file){const S=mpPh2();if(!S)return;
  const me=MP_W.ph={st:'prep'};mpPhDraw();let r;try{r=await S.run(file,S.env())}catch(e){if(MP_W.ph===me){MP_W.ph=null;mpPhDraw()}return toast(API_ERR[e.code]||'这张照片用不了，换一张试试',{kind:'err'})}
  if(MP_W.ph!==me)return;Object.assign(me,{name:r.name,w:r.w,h:r.h,st:'wait',th:await S.thumb(r.parts.t)});
  if(!mpReal()){me.st='ok';return mpPhDraw()}
  if(!MP_W.q)MP_W.q=S.queue({put:S.put(NBQ_NET),on:it=>{if(MP_W.ph&&MP_W.ph.name===it.name){MP_W.ph.st=it.st;MP_W.ph.code=it.code;mpPhDraw()}}});
  MP_W.q.add(r.name,r.parts);mpPhDraw()}
function mpPhDraw(){const el=document.querySelector('.mp-sheetbox [data-mpph]');if(!el)return;const p=MP_W.ph;
  el.innerHTML=!p?(mpPh2()?`<button type="button" class="mp-phadd" data-mp="photo"><svg><use href="#i-plus"/></svg>加一张照片<small>可选</small></button>`:'')
    :`<span class="mp-phit">${p.th?`<img src="${esc(p.th)}" alt="">`:''}<b>${p.st==='prep'?'正在处理…':p.st==='fail'?esc(API_ERR[p.code]||'照片没传上去'):p.st==='ok'?'照片已就绪':'正在上传…'}</b>
      ${p.st==='fail'?'<button type="button" data-mp="phretry">重试</button>':''}<button type="button" data-mp="phdel" aria-label="去掉照片">去掉</button></span>`}
async function mpSubmit(){if(MP_W.busy)return;const add=MP_W.mode==='add',t=document.getElementById('mpBody'),nm=document.getElementById('mpName'),body=(t&&t.value||'').trim(),name=(nm&&nm.value||'').trim();
  if(!body){toast('写一句你的感受吧');t&&t.focus({preventScroll:true});return}
  const p=MP_W.ph;if(p&&p.st!=='ok'){toast(p.st==='fail'?'照片没传上去，可以重试或去掉':'照片还在上传，稍等一下');return}
  const uid=mpUid(),photos=p?[{key:'sb/'+uid+'/'+p.name+'.jpg',w:p.w,h:p.h}]:[];
  const go=document.querySelector('.mp-sheetbox .mp-go');MP_W.busy=true;if(go)go.disabled=true;
  const end=typeof nbqPend!=='undefined'?nbqPend.begin('map:'+MP_W.mode,{verb:NBQ_PEND_V.publish,done:null,now:true,host:document.querySelector('.mp-sheetbox')}):()=>{};
  const done=(ok,msg)=>{MP_W.busy=false;end(ok);if(go)go.disabled=false;if(msg)toast(msg,ok?{}:{kind:'err'})};
  if(!mpReal()){mpDemoWrite(add,{kind:MP_W.kind,name,body,attrs:{...MP_W.attrs}});done(true);mpSheetClose();return}
  const path=add?'/api/map/'+MP.layer:'/api/map/place/'+MP_W.no+'/feel',bd=add?{kind:MP_W.kind,name:name||null,lat:MP_W.lat,lng:MP_W.lng,attrs:{...MP_W.attrs},body,photos}:{body,photos};
  const slot='map:'+path,r=await NBQ_NET.post(path,bd,{idem:NBQ_IDEM.key(slot,bd)});NBQ_IDEM.done(slot,r);
  if(!r||!r.ok){mpTrack(add?'map_place_submit':'map_feel_submit',{ok:false,reason:mpRsn(r)});return done(false,apiErrText(r&&r.code)||'没提交上去，再试一次')}
  mpTrack(add?'map_place_submit':'map_feel_submit',{ok:true,photo:photos.length>0});
  done(true,add?'提交了，审核通过后大家就能看到':'发布了');mpSheetClose();
  await mpLoad();if(add&&r.data&&r.data.no)mpGo(r.data.no);else if(!add)mpLoadOne(MP_W.no)}
// 演示模式：只改本机演示数据
function mpDemoWrite(add,v){const DM=mpDemo();if(add){const no=900+DM.places.length;DM.places.push({id:'d'+no,no,kind:v.kind,name:v.name,attrs:v.attrs,suburb:'',lat:MP_W.lat,lng:MP_W.lng,status:'pending',mine:true,cover:null,feels:1,last:{body:v.body,at:Date.now()}});
  DM.posts[no]=[{id:'dp'+no,user_id:mpUid(),body:v.body,balls:0,replies:0,publish_at:Date.now(),photos:[]}];mpLoad().then(()=>mpGo(no))}
  else{(DM.posts[MP_W.no]=DM.posts[MP_W.no]||[]).unshift({id:'dp'+Date.now(),user_id:mpUid(),body:v.body,balls:0,replies:0,publish_at:Date.now(),photos:[]});mpLoadOne(MP_W.no)}}
// 键盘弹起时把正在填的框挪进弹层可见区（公共实现 0157，ADR 0026 L5；弹层自己不写 focusin / scrollTop）
if(typeof NbqKb!=='undefined')NbqKb.reveal({match:'.mp-sheetbox input,.mp-sheetbox textarea'});
