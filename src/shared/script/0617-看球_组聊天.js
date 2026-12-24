/* ===== 一月看球：搭子组聊天、通知点开（#1006 §9 #28）=====
 * 读写 /api/threads/:id/messages；只在组页开着且页面可见时每 15 秒读一次，只重画聊天区（不动输入框）。
 * 「有人加入」通知（watch_join）和新消息推送（要 ?watch=1）点开都到那个组页。约看取消 / 结束：只读。 */
const AOC={tid:null,uid:null,seq:0,msgs:[],state:'loading',draft:'',sending:false};
function aoChatRows(){if(AOC.state==='loading')return '';if(AOC.state==='fail')return '<p class="ao-nopost">消息没加载出来</p>';
  return `<ul class="ao-res">${AOC.msgs.map(x=>{const u=aoUserOf(AOF.profiles,x.sender_id);return `<li>${av(u)}<div><b>${esc(u.name)}</b><p>${esc(x.body)}</p></div></li>`}).join('')}</ul>`}
/* 聊天区排在页尾：滚到页底 = 最新一条 */
function aoChatEnd(){const p=document.getElementById('aoPage');if(p&&AOC.msgs.length&&document.querySelector('#aoView:not([hidden]) #aoChat'))p.scrollTop=p.scrollHeight}
function aoChatDraw(){const e=document.getElementById('aoChat');if(e){e.innerHTML=aoChatRows();aoChatEnd()}}
async function aoChatLoad(){const tid=AOC.tid,uid=AOC.uid;if(!tid)return;const r=await aoApi('GET','/api/threads/'+tid+'/messages');if(AOC.tid!==tid||AOC.uid!==uid)return;
  if(!r.ok){if(AOC.state==='loading'){AOC.state='fail';aoChatDraw()}return}
  const l=(r.data&&r.data.messages)||[],fresh=AOC.state!=='ok'||l.length!==AOC.msgs.length||(l.length&&l[l.length-1].id!==(AOC.msgs[AOC.msgs.length-1]||{}).id);
  AOC.state='ok';if(!fresh)return;AOC.msgs=l;aoChatDraw();aoApi('POST','/api/threads/'+tid+'/read',{})}
/* 同服务端 api_message_send：场次结束（日场 18:00、夜场次日 02:00）48 小时后拒发 */
function aoChatOver(k){if(!k)return false;const s=aoSessionParts(k),end=s.night?new Date(Date.parse(s.day+'T00:00:00Z')+864e5).toISOString().slice(0,10)+'T02:00':s.day+'T18:00';
  return aoClock(Date.now()-48*36e5).at>=end}
/* 组页下半：聊天区 + 底部输入；返回 HTML，顺手换线程 */
function aoChatHTML(p){const m=p.meet,tid=m.thread||null,uid=aoUid();
  if(tid!==AOC.tid||uid!==AOC.uid){const swapped=AOC.tid&&AOC.uid!==uid;   // 换组 / 换账号：清缓存和草稿
    Object.assign(AOC,{tid,uid,seq:AOV.seq,msgs:[],state:'loading',draft:'',sending:false});
    if(swapped)setTimeout(()=>aoPostLoad(p.id,AOV.seq),0);
    if(tid)setTimeout(aoChatLoad,0)}
  else if(AOC.seq!==AOV.seq){AOC.seq=AOV.seq;if(AOC.state==='fail')AOC.state='loading';if(tid)setTimeout(()=>{aoChatEnd();aoChatLoad()},0)}   // 重进：先显示缓存，马上重读
  const shut=m.cancelled?'这个约看取消了，聊天只读':aoChatOver(p.session_key)?'这场结束超过两天了，聊天只读':!tid?'有人加入后，就能在这里聊':'';
  return `<div class="ao-chat" id="aoChat">${tid?aoChatRows():''}</div>`
    +(shut?`<div class="ao-dock ao-say"><p class="ao-none">${shut}</p></div>`:`<div class="ao-dock ao-say"><form data-ao-chat><label><input id="aoChatIn" maxlength="200" value="${esc(AOC.draft)}" placeholder="和搭子们说一句" aria-label="和搭子们说一句" autocomplete="off" enterkeyhint="send"></label><button${AOC.draft.trim()?'':' disabled'}>发送</button></form></div>`)}
async function aoChatSend(){const tid=AOC.tid,body=AOC.draft.trim();if(!tid||!body||AOC.sending)return;AOC.sending=true;
  const k='ao-chat-'+tid,b={body},r=await aoApi('POST','/api/threads/'+tid+'/messagez',b,NBQ_IDEM.key(k,b));NBQ_IDEM.done(k,r);AOC.sending=false;
  if(AOC.tid!==tid)return;
  if(!r.ok){toast(r.code==='login_required'?'登录已失效，请重新登录':apiErrText(r.code),{kind:'err'});return}   // 没发出去：字留着
  const i=document.getElementById('aoChatIn');if(AOC.draft.trim()===body){AOC.draft='';if(i){i.value='';i.parentNode.nextElementSibling.disabled=true}}aoChatLoad()}
addEventListener('input',e=>{if(e.target.id!=='aoChatIn')return;AOC.draft=e.target.value;e.target.parentNode.nextElementSibling.disabled=!AOC.draft.trim()});
addEventListener('submit',e=>{if(!e.target.closest||!e.target.closest('[data-ao-chat]'))return;e.preventDefault();aoChatSend()});
setInterval(()=>{if(AOC.tid&&AOC.uid===aoUid()&&document.visibilityState==='visible'&&document.querySelector('#aoView:not([hidden]) #aoChat'))aoChatLoad()},15000);
/* 通知点开 */
function aoGoPost(id){nbqPushShut();try{if(typeof closeModal==='function')closeModal()}catch(_){}document.getElementById('pop')?.classList.remove('show');
  if(location.hash!=='#/ao/t/'+id){location.hash='#/ao/t/'+id;AOV.depth++}}
if(typeof nrOpen==='function'){const _aoNo=nrOpen;nrOpen=function(n){if(n&&n.kind==='watch_join'){n.read=true;nrBadge();if(typeof NBQ_AO_ON!=='undefined'&&NBQ_AO_ON)aoGoPost(n.sb_post_id);return}return _aoNo.apply(this,arguments)};if(NR_PLAT==='mobile')ntfOpen=nrOpen}
if(typeof ntfText==='function'){const _aoNt=ntfText;ntfText=function(n){return n&&n.kind==='watch_join'?[(n.an||'一位球友')+' 加入了你的约看','看看搭子组 ›']:_aoNt.apply(this,arguments)}}
/* 推送点开（0494 / #1067）：正看着就只重读；读会话期间去了别处给入口 */
if(typeof NBQ_NET!=='undefined'&&NBQ_NET&&typeof nbqOpenThreadFromPush==='function'){const _aoPt=nbqOpenThreadFromPush;nbqOpenThreadFromPush=async function(tid,w){
  if(typeof NBQ_AO_ON!=='undefined'&&NBQ_AO_ON&&ME&&tid&&!THREADS.some(t=>t.id===tid)){w=w||nbqPushLate(true);const tab=UI.tab,at=location.hash;
    const r=await NBQ_NET.get('/api/threads',{watch:1}),t=r.ok&&((r.data&&r.data.threads)||[]).find(x=>x.id===tid);
    if(t&&t.post_id){if(!ME)return false;const id=t.post_id;
      if(location.hash==='#/ao/t/'+id&&!UI.detail)aoChatLoad();
      else if(lateBusy(w)||UI.tab!==tab||location.hash!==at)lateChip('新消息在这儿',()=>{sbaDropLayers();aoGoPost(id)});
      else aoGoPost(id);
      return true}}
  return _aoPt.call(this,tid,w)}}
