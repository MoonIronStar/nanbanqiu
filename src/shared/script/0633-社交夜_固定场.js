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
  if(fx.length)h+=`<h3 class="csn-day">我的固定场<small>仅本机</small></h3><div class="csn-list fix">${fx.map(f=>{const x=f.next;
    return x?snRow(x,c,{note:snDay(x.date,c,x)}):`<button class="csn-row" data-csn="open" data-no="${f.no}"><b class="csn-t">${esc(f.start||'—')}</b><span class="csn-m"><span class="csn-n"><b>${esc(f.name)}</b></span><span class="csn-s">下次时间待定</span></span></button>`}).join('')}</div>`;
  return h}
// 这场最近的下一次（今天还没结束的优先）
const snTarget=(c,tonight,nowT,up)=>{if(tonight&&snPhase(tonight,c.now)!=='over')return tonight;const n=nowT||up;return n?Object.assign({date:c.today},n):null};
// 底部只有一个主动作，随参加方式变；说了要去（或是固定场）以后换成「记下了」+ 加到日历 / 叫上球友
function snDetActs(x,c,t,site){const m=snMine()[SN.d.no],g=snGroup(x),bar=h=>`<div class="csn-bar">${h}</div>`,
  link=label=>`<a class="csn-btn p" href="${esc(site)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
  if(m&&(m.fixed||(m.go&&!snGone(m,c.today,c.now)))){
    const head=m.fixed?'✓ 固定场':`✓ 记下了，${m.go===c.today?'':snDay(m.go,c)+' '}${esc(m.start||'')} 见`;
    return bar(`<div class="csn-ok"><b>${head}</b><button class="csn-undo" data-csn="${m.fixed?'unfix':'ungo'}">${m.fixed?'移出':'取消'}</button></div>
    ${t?`<div class="csn-two">${t.start?'<button class="csn-btn" data-csn="cal">加到日历</button>':''}<button class="csn-btn p" data-csn="share">叫上球友</button></div>`:''}`)}
  if(!t)return '';
  const go='<button class="csn-btn p" data-csn="go">我要去</button>',note=h=>`<p class="csn-hint">${h}</p>`;
  if(g==='go')return bar(go+note('只记在这台手机上，不通知任何人'));
  if(g==='ask')return bar(site?link(x.access==='booking'?'去官网预订':'去官网报名')+note('报好了？<button class="csn-link" data-csn="go">记到我的场</button>'):go+note('要先跟俱乐部说一声'));
  return site?bar(link('问问俱乐部')):''}
// 日历文件：本地时间（不带时区），提前 1 小时提醒
function snCal(){const p=SN.d.pick,no=SN.d.no;if(!p||!p.start||!no)return;const e=snEnd(p),
  f=min=>new Date(Date.parse(p.go+'T00:00:00Z')+min*6e4).toISOString().replace(/[-:]/g,'').slice(0,15),q=s=>String(s).replace(/[\\;,]/g,'\\$&'),
  ics=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//nanbanqiu//CN','BEGIN:VEVENT',`UID:social-${no}-${p.go}@nanbanqiu.app`,`DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g,'')}`,
    `DTSTART:${f(snMin(p.start))}`,`DTEND:${f(e)}`,`SUMMARY:🎾 Social Night · ${q(p.name)}`,`URL:${location.origin+location.pathname}#/social/${no}`,
    'BEGIN:VALARM','TRIGGER:-PT1H','ACTION:DISPLAY','DESCRIPTION:1 小时后打球','END:VALARM','END:VEVENT','END:VCALENDAR'].join('\r\n'),
  a=document.createElement('a');a.href=URL.createObjectURL(new Blob([ics],{type:'text/calendar'}));a.download=`social-${no}.ics`;a.click();
  if(typeof toast==='function')toast('日历文件已生成，提前 1 小时提醒')}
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
