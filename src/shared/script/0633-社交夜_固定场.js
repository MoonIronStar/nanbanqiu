/* ===== 收藏的场（代码里沿用固定场的名字）+ 详情底部的主按钮 =====
 * 收藏只记在本机（nbq_sn_mine），不通知任何人、不写服务器、不用登录；主动退出登录时清掉（同一台手机换人不带过去）。
 * 规则纯函数在 0630；页面在 0631，这里管本机记录、收藏列表、分享、主按钮和英文邮件。 */
const SN_MINE='nbq_sn_mine';let SN_MEM={};
function snMine(){try{return snCleanMine(JSON.parse(localStorage.getItem(SN_MINE)||'{}'))}catch(_){return SN_MEM}}
function snMineSave(m){SN_MEM=snCleanMine(m);try{localStorage.setItem(SN_MINE,JSON.stringify(SN_MEM));return true}catch(_){return false}}   // 存不下（无痕 / 满了）：这次打开期间还在
const snWdOf=ymd=>SN_WD[new Date(Date.parse(ymd+'T00:00:00Z')).getUTCDay()];
function snMineHTML(c){const fx=snFixed(snMine(),snItems(),c.today,c.now);if(!fx.length)return '';
  return `<h3 class="csn-day">我的收藏<small>仅本机</small></h3><div class="csn-list fix">${fx.map(f=>{const x=f.next;
    return x?snRow(x,c,{note:snDay(x.date,c,x)}):`<button class="csn-row" data-csn="open" data-no="${f.no}"><b class="csn-t">${esc(f.start||'—')}</b><span class="csn-m"><span class="csn-n"><b>${esc(f.name)}</b></span><span class="csn-s">下次时间待定</span></span></button>`}).join('')}</div>`}
// 这场最近的下一次（今天还没结束的优先）
const snTarget=(c,tonight,nowT,up)=>{if(tonight&&snPhase(tonight,c.now)!=='over')return tonight;const n=nowT||up;return n?Object.assign({date:c.today},n):null};
// 写好的英文邮件（点开是手机自带邮件，发之前可以改）。只给会员的问能不能以访客身份来
function snMail(x,v,t,to){if(!/^[^\s@?&#]+@[^\s@?&#]+$/.test(to||''))return '';
  const day=t?['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][new Date(t.date+'T00:00:00Z').getUTCDay()]:'',m=snMin(t?t.start:x.start),
    time=m==null?'':(Math.floor(m/60)%12||12)+(m%60?':'+String(m%60).padStart(2,'0'):'')+(m<720?'am':'pm'),
    what=[day,time,'social tennis'].filter(Boolean).join(' '),
    ask=snGroup(x)==='no'?'Is it possible for a non-member to join? If not, how can I become a member?':'Could I come along? How do I book, what is the fee, and what should I bring?',
    body=`Hi,\n\nI'd like to join your ${what} at ${v.name||snName(v)}. I'm not a member yet.\n${ask}\n\nThank you!`;
  return 'mailto:'+to+'?subject='+encodeURIComponent('Joining your '+what)+'&body='+encodeURIComponent(body)}
// 底部只有一个主按钮
function snDetActs(x,act,u){if(!act)return '';const b=x.access==='booking'?'去官网预订':snGroup(x)==='ask'?'去官网报名':'看俱乐部官网',
  label={nav:'导航过去',join:b,site:b,mail:'写邮件问俱乐部'}[act];
  return `<div class="csn-bar"><a class="csn-btn p" data-act="${act}" href="${esc(u[act])}"${act==='mail'?'':' target="_blank" rel="noopener noreferrer"'}>${label}</a>${act==='mail'?'<p class="csn-hint">英文已经写好，发之前可以改</p>':''}</div>`}
function snShare(){const no=SN.d.no,p=SN.d.pick;if(!no)return;const url=location.origin+location.pathname+'#/social/'+no,
  title=p?[p.wd,p.start,p.name].filter(Boolean).join(' ')+'，一起去打球？':'一起去打球？';
  if(navigator.share)return navigator.share({title,text:title,url}).catch(e=>{if(!e||e.name!=='AbortError')copy(url,'链接已复制')});
  copy(url,'链接已复制')}
function snMineClick(k){const m=snMine(),no=SN.d.no;if(k==='share')return snShare();if(!no)return;
  if(k==='fav'&&!m[no]){const p=SN.d.pick;if(!p)return;m[no]=Object.assign({fixed:true},p)}
  else if(k==='fav'||k==='unfix')delete m[no];
  else return;
  if(!snMineSave(m)&&typeof toast==='function')toast('这台手机存不下，关掉页面后会忘记');
  SN.sig=null;snKeepScroll(snRedraw)}
function snKeepScroll(f){const q=()=>[document.getElementById('snBody'),document.querySelector('#snDet .csn-dsc')],at=q().map(e=>e?e.scrollTop:0);f();q().forEach((e,i)=>{if(e)e.scrollTop=at[i]})}
// 主动退出登录：清掉（按全局名调用的地方才包得到，和 snLocWatch 同一做法）
function snOutWatch(){if(typeof sbaLogout!=='function')return;const o=sbaLogout;sbaLogout=function(){try{localStorage.removeItem(SN_MINE)}catch(_){}SN_MEM={};const r=o.apply(this,arguments);try{snRedraw()}catch(e){console.error(e)}return r}}
