/* ===================== 我的时刻：回看 + 收下的好意（游戏化 P4，方案 §10；跟 NBQ_MOMENTS_ON 一起开）=====================
 * 入口在自己的徽章墙上方。清单就是服务器给的时刻（含看过的）；「收下的好意」只有人数和印象计数，不署名、不带日期和场次。 */
function momHistClose(){const e=document.getElementById('momHist');e&&e.remove()}
function momHistRows(){return MOM.list.filter(m=>MOM_REG[m.kind]).sort((a,b)=>String(b.happened_at).localeCompare(String(a.happened_at))).map(m=>({m,v:MOM_REG[m.kind](m)}))}
function momKindHTML(k){const n=k&&+k.people;if(!n)return'';
  return `<div class="momh-k"><b>收下的好意</b><p>${n} 位球友给你留过好印象</p><div>${(k.kinds||[]).filter(x=>IMPK[x.k]).map(x=>`<span>${IMPK[x.k][1]} ${IMPK[x.k][2]} ${+x.n}</span>`).join('')}</div></div>`}
function momHistOpen(){momHistClose();const rows=momHistRows();
  document.body.insertAdjacentHTML('beforeend',`<div id="momHist" class="bfx momh on" data-momh="bg" role="dialog" aria-label="我的时刻"><div class="bfx-c">
    <div class="bfx-n">我的时刻</div><div class="momh-s"><div class="momh-kw"></div>
    ${rows.length?rows.map(x=>`<div class="momh-r"><i>${String(x.m.happened_at).slice(0,10)}</i><b>${esc(x.v.t)}</b><span>${esc(x.v.s)}</span></div>`).join(''):'<p class="momh-e">还没有时刻。打一场球，就有第一条。</p>'}</div>
    <div class="bfx-b"><button class="bfx-p" data-momh="share">做成图片</button><button class="bfx-l" data-momh="close">关闭</button></div></div></div>`);
  MOM.kindPeople=0;
  const net=momNet();if(!net||!net.get)return;
  Promise.resolve(net.get('/api/me/kindness')).then(r=>{const w=document.querySelector('#momHist .momh-kw');if(w&&r&&r.ok&&r.data){w.innerHTML=momKindHTML(r.data.kindness);MOM.kindPeople=+(r.data.kindness&&r.data.kindness.people)||0}}).catch(()=>{})}
// 分享图：只有自己的名字和数字，不带别人的名字、头像，也不带某一场的时间
function momPosterData(){const s=stats(ME.id);return{name:cardName(U(ME.id)),rows:[[s.played,'场球'],[s.hosted,'次组局'],[MOM.kindPeople||0,'位球友记得你的好']].filter(r=>r[0]>0)}}
function momPoster(){const d=momPosterData(),W=1080,H=1440,cv=document.createElement('canvas');cv.width=W;cv.height=H;const x=cv.getContext('2d'),F='"PingFang SC","Noto Sans SC","Microsoft YaHei",system-ui,sans-serif';
  const g=x.createLinearGradient(0,0,W*.4,H);g.addColorStop(0,'#22966A');g.addColorStop(.55,'#14714F');g.addColorStop(1,'#0A3B2A');x.fillStyle=g;x.fillRect(0,0,W,H);x.textAlign='center';
  x.fillStyle='rgba(255,255,255,.75)';x.font=`600 40px ${F}`;x.fillText('我在球场的时刻',W/2,210);x.fillStyle='#fff';x.font=`800 76px ${F}`;x.fillText(d.name,W/2,320);
  d.rows.forEach((r,i)=>{const y=560+i*230;x.fillStyle='#C6EA3D';x.font=`900 150px ${F}`;x.fillText(String(r[0]),W/2,y);x.fillStyle='rgba(255,255,255,.85)';x.font=`500 40px ${F}`;x.fillText(r[1],W/2,y+62)});
  x.fillStyle='rgba(255,255,255,.9)';x.font=`800 44px ${F}`;x.fillText('南伴球',W/2,1330);x.fillStyle='rgba(255,255,255,.55)';x.font=`500 28px ${F}`;x.fillText(CITY.zh+'网球约局 · nanbanqiu.app',W/2,1380);return cv}
function momShareView(){const c=document.querySelector('#momHist .bfx-c');if(!c)return;const cv=momPoster();c._cv=cv;c.classList.add('poster');momTrack('moment_share',{action:'make'});
  c.innerHTML=`<img class="bfx-img" src="${cv.toDataURL('image/png')}" alt="我的时刻分享图"><p class="bfx-tip">长按图片也能保存</p><div class="bfx-b"><button class="bfx-p" data-momh="save">保存图片</button><button class="bfx-l" data-momh="close">完成</button></div>`}
async function momSave(){const c=document.querySelector('#momHist .bfx-c'),cv=c&&c._cv;if(!cv)return;const name='南伴球-我的时刻.png';momTrack('moment_share',{action:'save'});
  const blob=await new Promise(r=>cv.toBlob(r,'image/png'));try{const f=new File([blob],name,{type:'image/png'});if(navigator.canShare&&navigator.canShare({files:[f]})){await navigator.share({files:[f]});return}}catch(e){}
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500);toast('图片已保存')}
// 和手帐年度回顾合并：那一年有时刻就在「明年见」前面多一帧（最多 4 条标题）
if(typeof grYearReview==='function'){const _momYr=grYearReview;grYearReview=function(ls,yr){const r=_momYr(ls,yr);if(!r||!NBQ_MOMENTS_ON)return r;
    const t=momHistRows().filter(x=>String(x.m.happened_at).startsWith(String(yr))&&x.m.kind!=='recap').map(x=>x.v.t);
    if(t.length)r.frames.splice(r.frames.length-1,0,{k:'moments',n:t.length,titles:t.slice(0,4)});return r};
  const _momYf=szYvFrame;szYvFrame=function(f,yr,i,n){if(f.k!=='moments')return _momYf(f,yr,i,n);
    return `<section class="sz-yf f5" data-k="moments"><div class="sz-yi"><small>这一年的时刻</small><p class="sz-yn"><b>${+f.n}</b>个</p>${f.titles.map(t=>`<p class="sz-yq">${esc(t)}</p>`).join('')}</div><span class="sz-yno">${szP2(i+1)} / ${szP2(n)}</span><span class="sz-ytg">南伴球 · 网球手帐</span></section>`}}
const _momHistWall=bdgWall;bdgWall=function(s,uid,title){const h=_momHistWall(s,uid,title);return NBQ_MOMENTS_ON&&ME&&uid===ME.id?`<button class="momh-open" data-momh="open">我的时刻 ›</button>${h}`:h};
const _momHistClear=momClear;momClear=function(){momHistClose();return _momHistClear()};
document.addEventListener('click',e=>{const b=e.target.closest('[data-momh]');if(!b)return;const k=b.dataset.momh;if(k==='bg'&&e.target!==b)return;e.stopPropagation();
  if(k==='open')momHistOpen();else if(k==='share')momShareView();else if(k==='save')momSave();else momHistClose()},true);
