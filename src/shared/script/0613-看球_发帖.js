/* ===== 一月看球：发帖弹层（#1006 §9 #18，原型 v36 composeSheet）=====
 * 场次页（我要去之后）和球员圈底部「发帖」→ 底部弹层：一句话（≤60 字）→ POST /api/watch/posts {text, session?, player?}（幂等）。
 * 失败：提示、弹层和字都留着。场次页里「N 位球友要去」点开可以「不去了」（原型 groupSheet）。约一起看在 #26。 */
let AO_NF=null;   // 正在写的帖子 {session?, player?, text, sending}
const aoComposeDock=w=>`<div class="ao-dock"><button class="ao-cta" data-ao="compose"${w.session?` data-s="${esc(w.session)}"`:` data-p="${esc(w.player)}"`}>发帖</button></div>`;
function aoComposeHTML(){const f=AO_NF,c=f.player&&AO.doc&&aoPlayer(AO.doc,f.player);
  return `<div class="ao-ps"><h3>发帖</h3><p class="ao-lat">${esc(c?c.name:f.session?aoSesShort(f.session):'')}</p>
  <textarea id="aoText" class="ao-text" maxlength="60" rows="2" aria-label="内容" placeholder="想问什么、想说什么">${esc(f.text)}</textarea>
  <button class="ao-cta ao-pub" data-aop="pub"${f.text.trim()&&!f.sending?'':' disabled'}>发布</button><button class="ao-quiet" data-aop="x">取消</button></div>`}
function aoCompose(w){AO_NF={...w,text:'',sending:false};aoSheet(aoComposeHTML(),aoComposeClose)}
function aoComposeClose(){AO_NF=null;aoSheetClose()}
async function aoPublish(){const f=AO_NF,text=f&&f.text.trim();if(!text||f.sending)return;
  if(!aoUid()){aoComposeClose();openAuth(()=>{},'登录后可以发帖');return}
  const btn=document.querySelector('[data-aop="pub"]'),set=v=>{f.sending=v;if(btn)btn.disabled=v||!f.text.trim()};set(true);
  const b={text,...(f.session?{session:f.session}:{}),...(f.player?{player:f.player}:{})},k='ao-post',r=await aoApi('POST','/api/watch/posts',b,NBQ_IDEM.key(k,b));NBQ_IDEM.done(k,r);
  if(AO_NF!==f)return;set(false);
  if(!r.ok){toast(r.code==='login_required'?'登录已失效，请重新登录':apiErrText(r.code),{kind:'err'});return}
  aoComposeClose();toast('发布成功');AOV.state='loading';aoViewDraw();aoViewLoad();aoFeedLoad()}
addEventListener('input',e=>{if(!AO_NF||e.target.id!=='aoText')return;AO_NF.text=e.target.value;const b=document.querySelector('[data-aop="pub"]');if(b)b.disabled=!AO_NF.text.trim()||AO_NF.sending});
addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-aop]');if(!b||b.disabled)return;
  if(b.dataset.aop==='pub')aoPublish();else if(b.dataset.aop==='x')aoComposeClose();else{aoSheetClose();aoAttend(b.dataset.s,false)}});
aoClicks.compose=b=>aoCompose(b.dataset.s?{session:b.dataset.s}:{player:b.dataset.p});
aoClicks.going=b=>{const k=b.dataset.s;aoSheet(`<div class="ao-ps"><h3>${aoSesShort(k)}</h3><button class="ao-quiet" data-aop="leave" data-s="${esc(k)}">不去了</button></div>`,()=>aoSheetClose())};
