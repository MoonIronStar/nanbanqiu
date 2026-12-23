/* ===== 收藏的场（代码里沿用固定场的名字）+ 详情底部的主按钮 =====
 * 收藏只记在本机（nbq_sn_mine），不通知任何人、不写服务器、不用登录；主动退出登录时清掉（同一台手机换人不带过去）。
 * 规则纯函数在 0630；页面在 0631，这里管本机记录、分享和主按钮（收藏的在发现页当段排最前）。 */
const SN_MINE='nbq_sn_mine';let SN_MEM={};
function snMine(){try{return snCleanMine(JSON.parse(localStorage.getItem(SN_MINE)||'{}'))}catch(_){return SN_MEM}}
function snMineSave(m){SN_MEM=snCleanMine(m);try{localStorage.setItem(SN_MINE,JSON.stringify(SN_MEM));return true}catch(_){return false}}   // 存不下（无痕 / 满了）：这次打开期间还在
const snWdOf=ymd=>SN_WD[new Date(Date.parse(ymd+'T00:00:00Z')).getUTCDay()];
// 这场最近的下一次（今天还没结束的优先）
const snTarget=(c,tonight,nowT,up)=>{if(tonight&&snPhase(tonight,c.now)!=='over')return tonight;const n=nowT||up;return n?Object.assign({date:c.today},n):null};
// 底部只有一个主按钮
function snDetActs(x,act,u){if(!act)return '';const b=x.access==='booking'?'去官网预订':snGroup(x)==='ask'?'去官网报名':'看俱乐部官网',
  label={nav:'导航过去',join:b,site:b}[act];
  return `<div class="csn-bar"><a class="csn-btn p" data-act="${act}" href="${esc(u[act])}" target="_blank" rel="noopener noreferrer">${label}</a></div>`}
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
