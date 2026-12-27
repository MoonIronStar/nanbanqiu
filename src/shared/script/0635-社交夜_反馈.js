/* ===== Club Social 埋点 + 「和写的一样吗」（ClubSocial_数据与运营方案 §9a、§9b）=====
 * 事件（字典「社交」类）：social_list 看到俱乐部那一块（每次打开页面每个日期一次）· social_open 打开详情 ·
 *   social_act 点了下一步（打电话 / 报名 / 官网 / 分享 / 纠错；更正提交结果 sent / send_fail+code）· social_feedback 去过之后回答一下。「使用数据」关掉时 track 自己不发。
 * 反馈：点过打电话 / 报名 / 官网的记在本机（只记编号、日期、俱乐部名），那场过了之后下次打开问一次，一键；不对的接着打开纠错表单（进审核队列）。开关关 = 一个都不接。 */
const SN_ASK_KEY='nbq_sn_ask',SN_ASK_DAYS=14;
const snTrk=(ev,p)=>{try{track(ev,p)}catch(_){}};
const snAskRead=()=>{try{const a=JSON.parse(localStorage.getItem(SN_ASK_KEY)||'null');return a&&a.no&&/^\d{4}-\d{2}-\d{2}$/.test(a.date)?a:null}catch(_){return null}};
const snAskDrop=()=>{try{localStorage.removeItem(SN_ASK_KEY)}catch(_){}};
// 现在该问的那一条：那场的日期已经过去、14 天以内
function snAskDue(today){const a=snAskRead();if(!a)return null;const age=(Date.parse(today)-Date.parse(a.date))/864e5;
  if(age>SN_ASK_DAYS){snAskDrop();return null}return age>=1?a:null}
function snAskSave(){const no=SN.d.no,p=SN.d.pick;if(!no||!p||!p.date)return;try{localStorage.setItem(SN_ASK_KEY,JSON.stringify({no,date:p.date,name:p.name}))}catch(_){}}
function snAskHTML(a){const b=(k,t)=>`<button class="csn-btn" data-csn-ask="${k}">${t}</button>`;
  return `<div class="csn-ask" role="group" aria-label="去过之后"><p>${esc(a.name)}（${snMD(a.date)}）：和这里写的一样吗？</p><div>${b('same','一样')}${b('time','时间不对')}${b('price','价格不对')}${b('closed','没开')}${b('nogo','没去')}</div></div>`}
function snAskAnswer(ans){const a=snAskRead();if(!a)return;snAskDrop();snTrk('social_feedback',{no:+a.no,ans});snRedraw();
  if(ans==='time'||ans==='price'||ans==='closed'){snOpen(+a.no);toast('谢谢，点底部「有信息要更新」告诉我们是哪里不一样')}else toast('谢谢')}
function snTrackClick(e){const q=e.target.closest('[data-csn-ask]');if(q){e.preventDefault();return snAskAnswer(q.dataset.csnAsk)}
  if(!e.target.closest('#snPage'))return;const no=+SN.d.no;if(!no)return;
  const a=e.target.closest('a[data-act],a.csn-site,.csn-hol a[href^="tel:"]'),b=e.target.closest('[data-csn="share"],[data-csn="wrong"]');
  if(a){const act=a.dataset.act||(a.classList.contains('csn-site')?'link':'call');snTrk('social_act',{no,act});snAskSave()}
  else if(b)snTrk('social_act',{no,act:b.dataset.csn==='share'?'share':'fix'})}
const SN_SEEN=new Set();let snSeenNo=null;
if(NBQ_SOCIAL_ON){
  addEventListener('click',snTrackClick,true);
  const _g=snGroupHTML;snGroupHTML=function(off,list){const k=snDateAt(snClock(),off);if(!SN_SEEN.has(k)){SN_SEEN.add(k);snTrk('social_list',{off,n:list.length})}return _g.apply(this,arguments)};
  const _s=snRouteSync;snRouteSync=function(){const r=_s.apply(this,arguments),at=snAt(),no=at&&at.no;if(no&&no!==snSeenNo)snTrk('social_open',{no,via:SN.pushed?'app':'link'});snSeenNo=no||null;return r}}
