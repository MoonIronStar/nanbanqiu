/* ===== 我的网球手帐：足迹段 + 年度回顾（#992 P1d，ADR 0025 D6 / D7）=====
 * 足迹 = 球友时间线（grFriends：一人一行、一场一点，最多 8 人，跟年份走）· 球场条形（grPlaces）· 一些日子（grMoments：默认 6 条 + 再往前看）
 *   · 年度回顾按钮（这一年 / 「全部」时每个有记录的年份一个）。全部前台派生，不写接口。
 * 年度回顾：全屏、一屏一帧、上下滑；帧由规则层 grYearReview 给（没数据的帧不出）；一期不出「做成小海报」。 */
const szYmd=(s,y)=>(s.slice(0,4)!==String(y)?s.slice(0,4)+' 年 ':'')+grMd(s);
function szFoot(ls){const y=szToday().slice(0,4);
  if(!ls.length)return `<div class="sz-ft"><div class="sz-empty"><b>${SZ.yr==='all'?'':SZ.yr+' 年'}还没有足迹</b><p>和谁打过、去过哪儿、哪些日子，记下后都在这里。</p></div></div>`;
  const ds=ls.map(l=>grDayN(l.played_on)),yr=SZ.yr!=='all',a=yr?grDayN(SZ.yr+'-01-01'):Math.min(...ds),z=yr?grDayN(SZ.yr+'-12-31'):Math.max(...ds),x=s=>z>a?((grDayN(s)-a)/(z-a)*100).toFixed(1):50;
  const fr=grFriends(ls).map(([n,d])=>`<div class="sz-fr"><b>${esc(n)}</b><span class="sz-fd">${d.map(s=>`<i style="left:${x(s)}%"></i>`).join('')}</span><em>${d.length}</em></div>`).join('');
  const P=grPlaces(ls),pm=P.length?P[0][1]:1,pl=P.slice(0,6).map(([n,c])=>`<div class="sz-pl"><b>${esc(n)}</b><span><i style="width:${Math.max(4,c/pm*100).toFixed(0)}%"></i></span><em>${c}</em></div>`).join('');
  const M=grMoments(GROWTH.logs).filter(m=>!yr||m.d.startsWith(String(SZ.yr))),k=SZ.mn||6;
  const ys=(yr?[SZ.yr]:grYears(GROWTH.logs)).map(v=>`<button class="sz-yb" data-a="szYv" data-y="${v}">${v} 年度回顾 <span>›</span></button>`).join('');
  return `<div class="sz-ft">${fr?`<div class="sz-lab"><b>球友</b></div>${fr}`:''}${pl?`<div class="sz-lab"><b>球场</b></div>${pl}`:''}
    ${M.length?`<div class="sz-lab"><b>一些日子</b></div><ul class="sz-mm">${M.slice(0,k).map(m=>`<li><time>${szYmd(m.d,y)}</time><span>${esc(m.t)}</span></li>`).join('')}</ul>${M.length>k?'<button class="sz-older" data-a="szMm">再往前看</button>':''}`:''}${ys}</div>`}
// 一帧的内容（规则层的 k → 画面）；数字都来自 grYearReview
const GR_WK='日一二三四五六';
function szYvFrame(f,yr){const P=(h,b)=>`<section class="sz-yf" data-k="${f.k}">${h}${b||''}</section>`,big=(v,u)=>`<p class="sz-yn"><b>${v}</b>${u}</p>`;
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
  v.innerHTML=`<button class="sz-yx" data-a="szYvX" aria-label="关闭">×</button>${r.frames.map(f=>szYvFrame(f,yr)).join('')}`;
  v.addEventListener('click',e=>{if(e.target.closest('[data-a="szYvX"]'))szYvX()});document.body.appendChild(v)}   // 挂在 body：PWA 的点击只在 #dev 里分发，关闭自己接
function szYvX(){if(typeof document==='undefined')return;const v=document.querySelector('.sz-yv');if(v)v.remove()}
