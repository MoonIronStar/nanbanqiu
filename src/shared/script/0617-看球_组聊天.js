/* ===== 一月看球：搭子组聊天、通知点开（#1006 §9 #28，原型 v36 buddyPage 的 y-chat / dock）=====
 * 读写沿用聊天接口 /api/threads/:id/messages（线程号在 post.meet.thread）；只在组页开着且页面可见时每 15 秒读一次，只重画聊天区（不动输入框）。
 * 「有人加入」通知（watch_join）和新消息推送（线程默认不在列表里，要 ?watch=1）点开都到那个组页。约看取消 / 结束：只读。 */
const AOC={tid:null,msgs:[],state:'loading',draft:'',sending:false};
function aoChatRows(){if(AOC.state==='loading')return '';if(AOC.state==='fail')return '<p class="ao-nopost">消息没加载出来</p>';
  return `<ul class="ao-res">${AOC.msgs.map(x=>{const u=aoUserOf(AOF.profiles,x.sender_id);return `<li>${av(u)}<div><b>${esc(u.name)}</b><p>${esc(x.body)}</p></div></li>`}).join('')}</ul>`}
function aoChatDraw(){const e=document.getElementById('aoChat');if(e)e.innerHTML=aoChatRows()}
async function aoChatLoad(){const tid=AOC.tid;if(!tid)return;const r=await aoApi('GET','/api/threads/'+tid+'/messages');if(AOC.tid!==tid)return;
  if(!r.ok){if(AOC.state==='loading'){AOC.state='fail';aoChatDraw()}return}
  const l=(r.data&&r.data.messages)||[],fresh=AOC.state!=='ok'||l.length!==AOC.msgs.length||(l.length&&l[l.length-1].id!==(AOC.msgs[AOC.msgs.length-1]||{}).id);
  AOC.state='ok';if(!fresh)return;AOC.msgs=l;aoChatDraw();aoApi('POST','/api/threads/'+tid+'/read',{})}
/* 组页下半：聊天区 + 底部输入；返回 HTML，顺手换线程 */
function aoChatHTML(p){const m=p.meet,tid=m.thread||null;
  if(tid!==AOC.tid){Object.assign(AOC,{tid,msgs:[],state:'loading',draft:'',sending:false});if(tid)setTimeout(aoChatLoad,0)}
  const shut=m.cancelled?'这个约看取消了，聊天只读':!tid?'有人加入后，就能在这里聊':'';
  return `<div class="ao-chat" id="aoChat">${tid?aoChatRows():''}</div>`
    +(shut?`<div class="ao-dock ao-say"><p class="ao-none">${shut}</p></div>`:`<div class="ao-dock ao-say"><form data-ao-chat><label><input id="aoChatIn" maxlength="200" value="${esc(AOC.draft)}" placeholder="和搭子们说一句" aria-label="和搭子们说一句" autocomplete="off" enterkeyhint="send"></label><button${AOC.draft.trim()?'':' disabled'}>发送</button></form></div>`)}
async function aoChatSend(){const tid=AOC.tid,body=AOC.draft.trim();if(!tid||!body||AOC.sending)return;AOC.sending=true;
  const k='ao-chat-'+tid,b={body},r=await aoApi('POST','/api/threads/'+tid+'/messages',b,NBQ_IDEM.key(k,b));NBQ_IDEM.done(k,r);AOC.sending=false;
  if(AOC.tid!==tid)return;
  if(!r.ok){toast(r.code==='login_required'?'登录已失效，请重新登录':apiErrText(r.code),{kind:'err'});return}   // 没发出去：字留着
  const i=document.getElementById('aoChatIn');if(AOC.draft.trim()===body){AOC.draft='';if(i){i.value='';i.parentNode.nextElementSibling.disabled=true}}aoChatLoad()}
addEventListener('input',e=>{if(e.target.id!=='aoChatIn')return;AOC.draft=e.target.value;e.target.parentNode.nextElementSibling.disabled=!AOC.draft.trim()});
addEventListener('submit',e=>{if(!e.target.closest||!e.target.closest('[data-ao-chat]'))return;e.preventDefault();aoChatSend()});
setInterval(()=>{if(AOC.tid&&document.visibilityState==='visible'&&document.querySelector('#aoView:not([hidden]) #aoChat'))aoChatLoad()},15000);
/* 通知点开 */
function aoGoPost(id){try{if(typeof closeSheet==='function')closeSheet()}catch(_){}try{if(typeof closeModal==='function')closeModal()}catch(_){}document.getElementById('pop')?.classList.remove('show');
  if(location.hash!=='#/ao/t/'+id){location.hash='#/ao/t/'+id;AOV.depth++}}
if(typeof nrOpen==='function'){const _aoNo=nrOpen;nrOpen=function(n){if(n&&n.kind==='watch_join'){n.read=true;nrBadge();return aoGoPost(n.sb_post_id)}return _aoNo.apply(this,arguments)};if(NR_PLAT==='mobile')ntfOpen=nrOpen}
if(typeof ntfText==='function'){const _aoNt=ntfText;ntfText=function(n){return n&&n.kind==='watch_join'?[(n.an||'一位球友')+' 加入了你的约看','看看搭子组 ›']:_aoNt.apply(this,arguments)}}
if(typeof NBQ_NET!=='undefined'&&NBQ_NET&&typeof nbqOpenThreadFromPush==='function'){const _aoPt=nbqOpenThreadFromPush;nbqOpenThreadFromPush=async function(tid){
  if(typeof NBQ_AO_ON!=='undefined'&&NBQ_AO_ON&&ME&&tid&&!THREADS.some(t=>t.id===tid)){const r=await NBQ_NET.get('/api/threads',{watch:1}),t=r.ok&&((r.data&&r.data.threads)||[]).find(x=>x.id===tid);
    if(t&&t.post_id){aoGoPost(t.post_id);return true}}
  return _aoPt.apply(this,arguments)}}
