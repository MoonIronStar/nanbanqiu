/* ===== 我的网球手帐：足迹段 + 年度回顾（#992 P1d，ADR 0025 D6 / D7）=====
 * 足迹 = 球友时间线（grFriends：一人一行、一场一点，最多 8 人，跟年份走）· 球场条形（grPlaces）· 一些日子（grMoments：默认 6 条 + 再往前看）
 *   · 年度回顾按钮（这一年 / 「全部」时每个有记录的年份一个）。全部前台派生，不写接口。
 * 年度回顾：全屏、一屏一帧、上下滑；帧由规则层 grYearReview 给（没数据的帧不出）；一期不出「做成小海报」。 */
const SZ_ARW='<svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
function szFoot(ls){
  if(!ls.length)return `<div class="sz-ft"><div class="sz-emp">${GROWTH.logs.length?`<b>${SZ.yr} 年还没有足迹</b><p>看看全部。</p>`:'<b>还没有足迹</b><p>一起打的人、去过的球场、一些日子，会出现在这里。</p>'}</div></div>`;
  const ds=ls.map(l=>grDayN(l.played_on)),yr=SZ.yr!=='all',td=szToday(),Y=+td.slice(0,4),a=yr?grDayN(SZ.yr+'-01-01'):Math.min(...ds),z=yr?grDayN(SZ.yr+'-12-31'):grDayN(td),x=s=>z>a?((grDayN(s)-a)/(z-a)*100).toFixed(1):50;
  // 月轴（V68 friends()）：一年 → 1月 / 4月 / 7月 / 10月 / 12月，格线在 4·7·10 月初；全部 → 起始年月 / 各年 1 月 / 今天，格线在各年 1 月 1 日
  let gl=[],ax=[];
  if(yr){gl=['04','07','10'].map(m=>`${SZ.yr}-${m}-01`);ax=['<em class="l" style="left:0">1月</em>',...gl.map(d=>`<em style="left:${x(d)}%">${+d.slice(5,7)}月</em>`),'<em class="r" style="left:100%">12月</em>']}
  else{const first=ls.map(l=>l.played_on.slice(0,10)).sort()[0],ys=[];for(let v=+first.slice(0,4)+1;v<=Y;v++)ys.push(v);
    gl=ys.map(v=>v+'-01-01');ax=[`<em class="l" style="left:0">${first.slice(0,4)}.${+first.slice(5,7)}</em>`,...ys.filter(v=>x(v+'-01-01')>12&&x(v+'-01-01')<88).map(v=>`<em style="left:${x(v+'-01-01')}%">${v}</em>`),'<em class="r" style="left:100%">今天</em>']}
  const g=gl.map(d=>`<u style="left:${x(d)}%"></u>`).join('');
  const F=grFriends(ls),fr=F.length?`<div class="sz-frs">${F.map(([n,d])=>`<div class="sz-fr"><b>${esc(n)}</b><span class="sz-fd">${g}${d.map(s=>`<i style="left:${x(s)}%"></i>`).join('')}</span><em>${d.length}</em></div>`).join('')}</div><div class="sz-frax"><span></span><div>${ax.join('')}</div><span></span></div>`:'<p class="sz-hint">都是一个人练。</p>';
  const P=grPlaces(ls),pm=P.length?P[0][1]:1,pl=P.map(([n,c])=>`<div class="sz-pl"><div class="sz-pt"><b>${esc(n)}</b><span>${c}</span></div><div class="sz-pbar"><i style="width:${(c/pm*100).toFixed(1)}%"></i></div></div>`).join('');
  const M=grMoments(GROWTH.logs).filter(m=>!yr||m.d.startsWith(String(SZ.yr))),k=SZ.mn||6;
  const ys=(yr?[SZ.yr]:grYears(GROWTH.logs)).map((v,i)=>`<button class="sz-yb" data-a="szYv" data-y="${v}" style="margin-top:${i?12:56}px">${v} 年度回顾${SZ_ARW}</button>`).join('');
  return `<div class="sz-ft"><div class="sz-lab first"><b>球友</b></div>${fr}${pl?`<div class="sz-lab"><b>球场</b></div>${pl}`:''}
    <div class="sz-lab"><b>一些日子</b></div>${M.length?`<ul class="sz-mm">${M.slice(0,k).map(m=>`<li><small>${m.d.slice(0,10).replace(/-/g,'.')}</small><div><b>${esc(m.t)}</b></div></li>`).join('')}</ul>${M.length>k?'<button class="sz-older" data-a="szMm">再往前看</button>':''}`:'<p class="sz-hint">还没有。</p>'}${ys}</div>`}
// 一帧的内容（规则层的 k → 画面）；数字都来自 grYearReview
const GR_WK='日一二三四五六';
const GR_YC={total:'f1',dots:'f2',place:'f3',buddy:'f4',lessons:'f2',notes:'f5',good:'f6'},szP2=n=>String(n).padStart(2,'0');   // 帧底色（V68 .fm.f1–f7）：规则层 k → 版面
function szYvFrame(f,yr,i,n){const P=(h,b)=>`<section class="sz-yf ${GR_YC[f.k]||'f7'}" data-k="${f.k}"><div class="sz-yi">${h}${b||''}</div><span class="sz-yno">${szP2(i+1)} / ${szP2(n)}</span><span class="sz-ytg">南伴球 · 网球手帐</span></section>`,big=(v,u)=>`<p class="sz-yn"><b>${v}</b>${u}</p>`;
  switch(f.k){
    case'total':return P(`<small>${yr} 年</small>${big(f.n,'场球')}`,`<p>在球场上 ${f.hours} 小时${f.lesson?`，其中教练课 ${f.lesson} 节`:''}。</p><p class="sz-ym">第一场是 ${grMd(f.from)}${f.fromPlace?'，在 '+esc(f.fromPlace):''}。</p>`);
    case'dots':return P('<small>这一年的每个月</small>',`<div class="sz-yd">${f.months.map((n,i)=>`<div><span>${'<i></i>'.repeat(Math.min(n,12))}</span><em>${i+1}</em></div>`).join('')}</div>
      <p class="sz-ym">${f.topMonth?`${f.topMonth[0]} 月打得最多`:''}${f.topWeekday?`，最常在周${GR_WK[f.topWeekday[0]]}。`:''}</p>`);
    case'place':return P('<small>去得最多的球场</small>',`<p class="sz-yt">${esc(f.name)}</p>${big(f.n,'次')}`);
    case'buddy':return P('<small>最常一起打的人</small>',`<p class="sz-yt">${esc(f.name)}</p>${big(f.n,'场')}${f.news.length?`<p class="sz-ym">第一次一起打：${f.news.map(x=>`${esc(x.name)}（${grMd(x.on)}）`).join('、')}</p>`:''}`);
    case'lessons':return P('<small>教练课</small>',`${big(f.n,'节')}<p class="sz-ym">${f.coach?`多是跟 ${esc(f.coach)} 上的`:''}${f.fee?`${f.coach?'，':''}花了 ${Math.round(f.fee)} 澳元`:''}</p>`);
    case'notes':return P('<small>这一年的笔记</small>',`${big(f.n,'条')}${f.ideas.map(t=>`<p class="sz-yq">${esc(t)}</p>`).join('')}`);
    case'good':return P('<small>这一年的小进步</small>',`<p class="sz-yt">${esc(f.body)}</p><p class="sz-ym">${grMd(f.on)}${f.place?' · '+esc(f.place):''}</p>`);
    default:return P(`<p class="sz-yt">${+yr<+szToday().slice(0,4)?'这一年，谢谢球场。':'接着打。'}</p>`,`<p class="sz-ym">明年见。</p>`)}}
function szYvOpen(yr){const r=grYearReview(GROWTH.logs,yr);if(!r||typeof document==='undefined')return;szYvX();
  const v=document.createElement('div');v.className='sz-yv';v.setAttribute('role','dialog');v.setAttribute('aria-label',yr+' 年度回顾');
  v.innerHTML=`<div class="sz-ybar"><span>${yr} · 年度回顾</span><button data-a="szYvX" aria-label="关闭">关闭</button></div>${r.frames.map((f,i)=>szYvFrame(f,yr,i,r.frames.length)).join('')}`;
  v.addEventListener('click',e=>{if(e.target.closest('[data-a="szYvX"]'))szYvX()});document.body.appendChild(v);
  const fs=[...v.querySelectorAll('.sz-yf')];   // 进到眼前才显出来（V68 的 IntersectionObserver，阈值 .45）；不支持就一次全显
  if('IntersectionObserver' in window){const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting)e.target.classList.add('seen')}),{root:v,threshold:.45});fs.forEach(x=>io.observe(x))}else fs.forEach(x=>x.classList.add('seen'))}   // 挂在 body：PWA 的点击只在 #dev 里分发，关闭自己接
function szYvX(){if(typeof document==='undefined')return;const v=document.querySelector('.sz-yv');if(v)v.remove()}
