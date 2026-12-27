/* ===== 现场墙：发照片（ADR 0035）=====
 * 复用场边照片管线（0068：去 EXIF、三档尺寸、上传队列）。系统拍照或相册 ≤3 张 → 一句话（可空 ≤60）+ 在哪看（可不选）→ 发布。
 * 「在现场」要用户自己点定位确认；坐标只发给服务器算一次，不存。发不出去：图和字都留着。
 * 草稿（方案 §10 手机专有）：误触背景关掉弹层，字、在哪看和已传好的图留在本页内存里，再点相机接着写；点「取消」、发出去、换账号才清。
 *   没传完的图关掉就放弃（不承诺后台补发）；不写本机存储，杀掉页面就没了。 */
/* 看球帖详情的标题和照片（0612 调用；放在现场墙这份，算现场墙的体积预算）：墙帖可以没有字 */
const aoPostHead=p=>(p.body?`<h2 class="ao-title">${esc(p.body)}</h2>`:'')+((p.photos||[]).length?`<div class="aow-ph">${p.photos.map(f=>`<img src="${esc(f.url||f.t||f.b||'')}" alt="${esc(p.body||'照片')}" loading="lazy">`).join('')}</div>`:'');
let AOWF=null,AOW_DRAFT=null;
const AOW_SPOTS=[['stand','看台'],['grounds','园区'],['tv','电视前'],['other','别处']];
const aowReady=f=>f.items.length>0&&f.items.every(u=>u.st==='ok')&&!f.sending;
function aowFormHTML(){const f=AOWF,busy=f.items.some(u=>u.st==='proc'||u.st==='up'),bad=f.items.filter(u=>u.st==='fail').length;
  return `<div class="ao-ps aow-form"><h3>${esc(f.ask||'发到现场墙')}</h3>
  <div class="aow-picks">${f.items.map(u=>`<figure class="${u.st}">${u.url?`<img src="${u.url}" alt="">`:''}<button data-aof="rm" data-id="${u.id}" aria-label="拿掉这张">✕</button>${u.st==='ok'?'':`<figcaption>${u.st==='proc'?'处理中':u.st==='fail'?'没传上':'上传中'}</figcaption>`}</figure>`).join('')}${f.items.length<3?'<label class="aow-add"><input type="file" accept="image/*" multiple data-aof="file"><span>＋<small>拍照 / 相册</small></span></label>':''}</div>
  ${bad?'<button class="ao-quiet" data-aof="retry">重试没传上的</button>':''}
  <input id="aowText" class="ao-text" maxlength="60" aria-label="说一句" placeholder="说一句（可不写）" value="${esc(f.text)}" autocomplete="off">
  ${aoH5('在哪看')}<div class="ao-chips" role="group">${AOW_SPOTS.map(([k,t])=>`<button data-aof="spot" data-k="${k}" aria-pressed="${f.spot===k}" class="${f.spot===k?'on':''}">${t}</button>`).join('')}</div>
  <div class="ao-chips"><button data-aof="loc" aria-pressed="${f.loc==='ok'}" class="${f.loc==='ok'?'on':''}">${f.loc==='ok'?'✓ 已定位，发布时核对是否在园区':f.loc==='asking'?'定位中…':f.loc==='no'?'没拿到定位，点一下重试':'定位确认我在现场'}</button></div>
  ${f.err?`<p class="aow-err" role="alert">${esc(f.err)}</p>`:''}
  <button class="ao-cta ao-pub" data-aof="pub"${aowReady(f)?'':' disabled'}>${f.sending?'发布中…':f.err?'重试':busy?'照片上传中…':'发上墙'}</button>
  <p class="aow-tip">别拍清陌生孩子的脸；照片仅供个人分享，发出后大家都能看到。</p><button class="ao-quiet" data-aof="x">取消</button></div>`}
/* 重画整张弹层（字存在 AOWF 里不丢；正在打字时只改按钮和缩略图，键盘不收） */
function aowFormDraw(){const f=AOWF,box=document.querySelector('.aow-form');if(!f||!box)return;
  if(document.activeElement&&document.activeElement.id==='aowText'){const t=document.createElement('template');t.innerHTML=aowFormHTML();const n=t.content.firstElementChild;
    for(const sel of ['.aow-picks','.ao-pub']){const a=box.querySelector(sel),b=n.querySelector(sel);if(a&&b)a.replaceWith(b)}return}
  const t=document.createElement('template');t.innerHTML=aowFormHTML();box.replaceWith(t.content.firstElementChild)}
function aowFormClose(drop){const f=AOWF;AOWF=null;if(AOW_DRAFT&&(drop||AOW_DRAFT.uid!==aoUid()))aowDraftDrop();
  if(f){const ok=drop||f.sending?[]:f.items.filter(u=>u.st==='ok');f.items.forEach(u=>{if(ok.includes(u))return;u.url&&URL.revokeObjectURL(u.url);u.name&&f.q&&f.q.cancel(u.name)});
    if(!drop&&!f.sending&&(f.text.trim()||ok.length))AOW_DRAFT={uid:aoUid(),text:f.text,spot:f.spot,items:ok,n:f.n}}
  aoSheetClose()}
function aowDraftDrop(){if(AOW_DRAFT)AOW_DRAFT.items.forEach(u=>u.url&&URL.revokeObjectURL(u.url));AOW_DRAFT=null}
function aowCompose(ask){if(!aoUid()){openAuth(()=>{},'登录后可以发照片');return}
  const d=AOW_DRAFT&&AOW_DRAFT.uid===aoUid()?AOW_DRAFT:null;if(!d)aowDraftDrop();AOW_DRAFT=null;
  AOWF={items:d?d.items:[],text:d?d.text:'',spot:d?d.spot:'',lat:null,lng:null,loc:'',sending:false,err:'',ask:ask||'',n:d?d.n:0,q:null};aoSheet(aowFormHTML(),()=>aowFormClose())}
const aowQueue=f=>f.q||(f.q=SB.phKit.queue({put:SB.phKit.put(NBQ_NET),on:it=>{const u=f.items.find(x=>x.name===it.name);if(!u||AOWF!==f)return;u.st=it.st==='wait'?'up':it.st;if(it.st==='fail')f.err=it.code==='photos_paused'?'照片功能暂时关闭了':'';aowFormDraw()}}));
async function aowAdd(files){const f=AOWF;if(!f||!NBQ_NET){toast('现在发不了照片',{kind:'err'});return}
  const k=SB.phKit.pick(files,f.items.length);if(k.skip)toast('最多三张');
  for(const file of k.take){const u={id:String(++f.n),st:'proc',url:'',name:'',taken:0};f.items.push(u);aowFormDraw();
    try{const head=new Uint8Array(await file.slice(0,131072).arrayBuffer());u.taken=aoExifTime(head);
      const r=await SB.phKit.run(file,SB.phKit.env());if(AOWF!==f||!f.items.includes(u))continue;
      u.name=r.name;u.w=r.w;u.h=r.h;u.url=URL.createObjectURL(r.parts.t);u.st='up';aowQueue(f).add(r.name,r.parts)}
    catch(e){const i=f.items.indexOf(u);if(i>=0)f.items.splice(i,1);toast(e&&e.code==='photo_too_big'?'这张图太大了，换一张试试':'这张格式暂时不支持，换一张或截图再发',{kind:'err'})}
    aowFormDraw()}}
function aowLocate(){const f=AOWF;if(!f)return;if(f.loc==='ok'){f.loc='';f.lat=f.lng=null;aowFormDraw();return}
  if(!navigator.geolocation){f.loc='no';aowFormDraw();return}f.loc='asking';aowFormDraw();
  navigator.geolocation.getCurrentPosition(p=>{if(AOWF!==f)return;f.loc='ok';f.lat=p.coords.latitude;f.lng=p.coords.longitude;aowFormDraw()},()=>{if(AOWF!==f)return;f.loc='no';aowFormDraw()},{enableHighAccuracy:true,timeout:10000,maximumAge:6e4})}
async function aowPublish(){const f=AOWF;if(!f||!aowReady(f))return;const uid=aoUid();if(!uid){toast('登录已失效，请重新登录',{kind:'err'});return}
  f.sending=true;f.err='';aowFormDraw();
  const b={wall:true,text:f.text.trim(),photos:f.items.map(u=>({key:'sb/'+uid+'/'+u.name+'.jpg',w:u.w,h:u.h})),...(f.spot?{spot:f.spot}:{}),...(f.loc==='ok'?{lat:f.lat,lng:f.lng}:{}),...(f.items.some(u=>aoShotEarly(u.taken,Date.now()))?{taken_early:true}:{})};
  const r=await aoApi('POST','/api/watch/posts',b,NBQ_IDEM.key('ao-wall',b));NBQ_IDEM.done('ao-wall',r);
  if(AOWF!==f)return;f.sending=false;
  if(!r.ok){f.err=r.code==='login_required'?'登录已失效，请重新登录':r.status?apiErrText(r.code):'没发出去，图和字都还在。连上网后点「重试」';aowFormDraw();return}
  aowFormClose(true);toast(r.data&&r.data.held?'发出去了，审核通过后大家能看到':'上墙了');AOW.filter='';AOW.v=null;await aowLoad();
  const p=document.getElementById('aoPage'),h=document.querySelector('#aoWall .aow-hero');if(p)p.scrollTo({top:0});
  if(h&&!(r.data&&r.data.held)){const x=h.getBoundingClientRect();aowDrop(x.right-44,x.top+40)}}
document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('.aow-form [data-aof]');if(!b||!AOWF||b.disabled||b.dataset.aof==='file')return;const k=b.dataset.aof;
  if(k==='x')aowFormClose(true);else if(k==='pub')aowPublish();else if(k==='loc')aowLocate();else if(k==='spot'){AOWF.spot=AOWF.spot===b.dataset.k?'':b.dataset.k;aowFormDraw()}
  else if(k==='retry'){AOWF.err='';AOWF.items.filter(u=>u.st==='fail').forEach(u=>{u.st='up';AOWF.q.retry(u.name)});aowFormDraw()}
  else if(k==='rm'){const i=AOWF.items.findIndex(u=>u.id===b.dataset.id);if(i<0)return;const[u]=AOWF.items.splice(i,1);u.url&&URL.revokeObjectURL(u.url);u.name&&AOWF.q&&AOWF.q.cancel(u.name);aowFormDraw()}});
document.addEventListener('change',e=>{const t=e.target;if(t&&t.dataset&&t.dataset.aof==='file'){const fs=[...t.files];t.value='';aowAdd(fs)}});
document.addEventListener('input',e=>{if(AOWF&&e.target.id==='aowText')AOWF.text=e.target.value});
aoClicks.aowcam=b=>aowCompose(b.dataset.ask?aoWallPrompt(AO.doc,aoSky(aoClock(Date.now()).hm)):'');
