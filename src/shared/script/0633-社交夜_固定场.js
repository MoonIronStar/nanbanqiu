/* ===== 详情底部的主按钮和分享（规则纯函数在 0630；页面在 0631） ===== */
const snWdOf=ymd=>SN_WD[new Date(Date.parse(ymd+'T00:00:00Z')).getUTCDay()];
// 这场最近的下一次（今天还没结束的优先）
const snTarget=(c,tonight,nowT,up)=>{if(tonight&&snPhase(tonight,c.now)!=='over')return tonight;const n=nowT||up;return n?Object.assign({date:c.today},n):null};
// 底部只有一个主按钮
function snDetActs(x,act,u){if(!act)return '';const b=x.access==='booking'?'去官网预订':snGroup(x)==='ask'?'去官网报名':'看俱乐部官网',
  label={call:'打电话确认',nav:'导航过去',join:b,site:b}[act];
  return `<div class="csn-bar"><a class="csn-btn p" data-act="${act}" href="${esc(u[act])}"${act==='call'?'':' target="_blank" rel="noopener noreferrer"'}>${label}</a></div>`}
function snShare(){const no=SN.d.no,p=SN.d.pick;if(!no)return;const url=location.origin+location.pathname+'#/social/'+no,
  title=p?[p.wd,p.start,p.name].filter(Boolean).join(' ')+'，一起去打球？':'一起去打球？';
  if(navigator.share)return navigator.share({title,text:title,url}).catch(e=>{if(!e||e.name!=='AbortError')copy(url,'链接已复制')});
  copy(url,'链接已复制')}
function snKeepScroll(f){const q=()=>[document.getElementById('snBody'),document.querySelector('#snDet .csn-dsc')],at=q().map(e=>e?e.scrollTop:0);f();q().forEach((e,i)=>{if(e)e.scrollTop=at[i]})}
