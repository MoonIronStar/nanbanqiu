/* ===== 固定场（方案 俱乐部主页与点评_产品方案.md §2）：这周我去 → 场次结束后问「下周还去吗」→ 我的固定场 =====
 * 只记在本机（nbq_sn_mine），不通知任何人、不写服务器、不用登录；主动退出登录时清掉（同一台手机换人不带过去）。
 * 规则纯函数在 0630；页面在 0631，这里只管本机记录、三处画面和它们的按钮。 */
const SN_MINE='nbq_sn_mine';let SN_MEM={};
function snMine(){try{return snCleanMine(JSON.parse(localStorage.getItem(SN_MINE)||'{}'))}catch(_){return SN_MEM}}
function snMineSave(m){SN_MEM=snCleanMine(m);try{localStorage.setItem(SN_MINE,JSON.stringify(SN_MEM));return true}catch(_){return false}}   // 存不下（无痕 / 满了）：这次打开期间还在
const snWdOf=ymd=>SN_WD[new Date(Date.parse(ymd+'T00:00:00Z')).getUTCDay()];
function snMineEntry(c){const x=snFixed(snMine(),snItems(),c.today,c.now).find(f=>f.next&&f.next.date===c.today);
  return x?{text:snWord([x.next])+'你的固定场 '+(x.next.start||'')+' '+snName(x.next.venue)}:null}
function snMineHTML(c){const m=snMine(),a=snAsk(m,c.today,c.now),fx=snFixed(m,snItems(),c.today,c.now);let h='';
  if(a)h+=`<div class="csn-ask" data-no="${a.no}"><small>${esc([a.go===c.today?'今天':a.wd,a.start,a.name].filter(Boolean).join(' · '))}</small><b>下周还去吗？</b><div><button class="csn-btn" data-csn="no" data-no="${a.no}">不去了</button><button class="csn-btn p" data-csn="yes" data-no="${a.no}">还去</button></div></div>`;
  if(fx.length)h+=`<h3 class="csn-h3 top">我的固定场</h3><div class="csn-list fix">${fx.map(f=>{const x=f.next;
    return `<button class="csn-row fix" data-csn="open" data-no="${f.no}"><b>${esc((x&&x.start)||f.start||'—')}</b><span><span>${esc(x?snName(x.venue):f.name)}</span><small>${esc(x?snDay(x.date,c,x)+(snKm(x.km)?' · '+snKm(x.km):''):'这几天没列出来，点开看下一次')}</small></span></button>`}).join('')}</div><p class="csn-only">记在这台手机上</p>`;
  return h}
function snWeekHTML(c){const w=snWeek(snItems(),c.today);if(!w.length)return '';
  return `<h3 class="csn-h3">这周还有</h3>`+w.map(d=>`<h4 class="csn-day">${esc(snWdOf(d.date))} ${+d.date.slice(5,7)} 月 ${+d.date.slice(8)} 日</h4><div class="csn-list week">${d.xs.map(x=>`<button class="csn-row" data-csn="open" data-no="${+x.no}"><b>${esc(x.start)}</b><span><span>${esc(snName(x.venue))} <small>${esc(snKm(x.km))}</small></span><small>${esc([x.venue&&x.venue.suburb,snFee(x)].filter(Boolean).join(' · '))}</small></span></button>`).join('')}</div>`).join('')}
// 这场最近的下一次（今天还没结束的优先）
const snTarget=(c,tonight,nowT,up)=>{if(tonight&&snPhase(tonight,c.now)!=='over')return tonight;const n=nowT||up;return n?Object.assign({date:c.today},n):null};
function snDetActs(x,c,tonight,nowT,up){const no=SN.d.no,m=snMine()[no],t=snTarget(c,tonight,nowT,up);if(!m&&!t)return '';
  const share=`<button class="csn-btn" data-csn="share">分享给球友</button>`;
  let main;
  if(m&&m.fixed)main=`<button class="csn-btn" data-csn="unfix">移出固定场</button>`;
  else if(m&&m.go&&!snGone(m,c.today,c.now))main=`<button class="csn-btn on" data-csn="ungo">✓ ${esc(m.go===c.today?'今天':m.wd)}去 · 取消</button>`;
  else if(t)main=`<button class="csn-btn p" data-csn="go">${snDayNum(t.date)-snDayNum(c.today)>6?'下次我去':'这周我去'}</button>`;
  else return '';
  SN.d.pick=t&&{name:snName(x.venue),start:t.start,end:t.end,wd:snWdOf(t.date),go:t.date};
  return `<div class="csn-mine">${share}${main}</div>`}
function snShare(){const no=SN.d.no,p=SN.d.pick;if(!no)return;const url=location.origin+location.pathname+'#/social/'+no,
  title=p?[p.wd,p.start,p.name].filter(Boolean).join(' ')+'，一起去打球？':'一起去打球？';
  if(navigator.share)return navigator.share({title,text:title,url}).catch(e=>{if(!e||e.name!=='AbortError')copy(url,'链接已复制')});
  copy(url,'链接已复制')}
function snMineClick(k,b){const m=snMine(),no=k==='yes'||k==='no'?+b.dataset.no:SN.d.no;if(k==='share')return snShare();if(!no)return;
  if(k==='go'){const p=SN.d.pick;if(!p)return;m[no]=Object.assign({fixed:false},p)}
  else if(k==='ungo'||k==='unfix'||k==='no')delete m[no];
  else if(k==='yes'){if(!m[no])return;m[no].fixed=true;m[no].go=null}
  else return;
  if(!snMineSave(m)&&typeof toast==='function')toast('这台手机存不下，关掉页面后会忘记');
  SN.sig=null;snKeepScroll(snRedraw)}
function snKeepScroll(f){const q=()=>[document.getElementById('snBody'),document.querySelector('#snDet .csn-dsc')],at=q().map(e=>e?e.scrollTop:0);f();q().forEach((e,i)=>{if(e)e.scrollTop=at[i]})}
// 主动退出登录：清掉（按全局名调用的地方才包得到，和 snLocWatch 同一做法）
function snOutWatch(){if(typeof sbaLogout!=='function')return;const o=sbaLogout;sbaLogout=function(){try{localStorage.removeItem(SN_MINE)}catch(_){}SN_MEM={};const r=o.apply(this,arguments);try{snRedraw()}catch(e){console.error(e)}return r}}
