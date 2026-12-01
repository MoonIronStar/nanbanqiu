/* ===== 键盘逐帧时间线（Issue #951 P0：只测量，不改任何行为）=====
   为什么：抖动是「过程」，截图只是一个瞬间；PR #940 五轮都在修瞬间。这里每次聚焦 / 失焦后用 rAF 录 2 秒：
   vv 高度 / 偏移、innerHeight、外壳与弹层的上下沿、活动元素，并算出摘要（最大单帧位移、折返次数、灰底帧、稳定用时）。
   触发：网址加 ?dbg，或预览站（NBQ_ENV==='staging'）。只读 DOM，不写样式、不加定时补丁。
   用法：真机操作一遍后点左上浮层的「复制」，把 JSON 贴回 Issue #951；控制台 NBQ_KBTL.log 是全部记录。
   摘要口径：maxStep = 外壳 / 弹层上下沿相邻帧最大位移；reversals = 上下沿运动方向折返次数（≥2px 的移动才算）；
   grayVV = 外壳没盖住 vv 可视区的帧；grayIdle = 没有输入框聚焦、外壳却不是整屏的帧（vv 晚到时 grayVV 看不见，靠它）；
   settleMs = 最后一次移动 >1px 的时刻；endFull = 最后一帧外壳 = 整屏。 */
function nbqKbAnalyze(F){
  const o={n:F.length,maxStep:0,reversals:0,grayVV:0,grayIdle:0,settleMs:0,endFull:false,endVvTop:0,endScrollY:0};
  if(!F.length)return o;
  const K=['dT','dB','sT','sB'],dir={};
  F.forEach((f,i)=>{
    if(f.dT>f.vvTop+1||f.dB<f.vvTop+f.vvH-1)o.grayVV++;
    if(!f.typing&&(Math.abs(f.dT)>1||Math.abs(f.dB-f.innerH)>1))o.grayIdle++;
    const p=F[i-1];if(!p)return;let moved=false;
    K.forEach(k=>{const d=f[k]-p[k],a=Math.abs(d);if(a>o.maxStep)o.maxStep=a;if(a>1)moved=true;
      if(a>=2){const s=d>0?1:-1;if(dir[k]&&dir[k]!==s)o.reversals++;dir[k]=s}});
    if(moved)o.settleMs=Math.round(f.t-F[0].t)});
  const L=F[F.length-1];
  o.endFull=Math.abs(L.dT)<=1&&Math.abs(L.dB-L.innerH)<=1;o.endVvTop=Math.round(L.vvTop);o.endScrollY=Math.round(L.y);
  return o}
(function(){
  const vv=window.visualViewport,dev=()=>{const x=document.querySelector('.device');return x&&x.isConnected?x:null};   // 每帧重取并先断言还在页面里：外壳被重渲染换掉后，旧节点读出来全是 0（M13）
  if(!vv||!dev())return;
  if(!(/[?&]dbg\b/.test(location.search)||typeof NBQ_ENV!=='undefined'&&NBQ_ENV==='staging'))return;
  const env=/MicroMessenger/i.test(navigator.userAgent)?'wechat':(navigator.standalone||matchMedia('(display-mode:standalone)').matches)?'standalone':'safari-tab';
  const mode=window.NBQ_KBMODE||'js',T0=performance.now(),log=[];
  const act=()=>{let a=document.activeElement;while(a&&a.shadowRoot&&a.shadowRoot.activeElement)a=a.shadowRoot.activeElement;return a&&a!==document.body?a.tagName+(a.id?'#'+a.id:''):''};
  const typing=a=>/^(INPUT|TEXTAREA|SELECT)/.test(a);
  const rec={n:0},pre=document.createElement('pre'),btn=document.createElement('button');
  pre.style.cssText='position:fixed;left:6px;top:calc(env(safe-area-inset-top) + 64px);z-index:99999;margin:0;padding:6px 8px;border-radius:8px;background:rgba(0,0,0,.72);color:#ff9;font:11px/1.35 ui-monospace,monospace;white-space:pre-wrap;max-width:70vw';
  pre.textContent='键盘时间线：等待聚焦 / 失焦';
  btn.textContent='复制';btn.style.cssText='display:block;margin-top:4px;font:11px ui-monospace,monospace';
  btn.addEventListener('pointerdown',e=>e.preventDefault());   // 不抢焦点，免得点按钮自己就触发失焦
  btn.addEventListener('click',()=>{const r=log.filter(x=>x.sum).pop()||log[log.length-1];try{navigator.clipboard.writeText(JSON.stringify(r))}catch(_){}});   // 复制最近一条录完的（切换输入框时前一条会被截断）
  pre.appendChild(btn);document.body.appendChild(pre);
  function start(ev){
    const r={ev,act:act(),env,mode,at:Math.round(performance.now()-T0),frames:[],sum:null};log.push(r);rec.n++;const t0=performance.now(),id=rec.n;
    (function tick(){
      if(id!==rec.n)return;                                   // 被新一次聚焦 / 失焦接替
      const t=performance.now()-t0,d=dev(),S=document.getElementById('sheet');
      if(!d){r.miss=(r.miss|0)+1;if(t<2000)return requestAnimationFrame(tick)}   // 外壳暂时不在：记缺帧，不记假数据
      else{const a=d.getBoundingClientRect(),s=S?S.getBoundingClientRect():{top:0,bottom:0};
      r.frames.push({t:Math.round(t*10)/10,vvH:vv.height,vvTop:vv.offsetTop,innerH:innerHeight,dT:a.top,dB:a.bottom,sT:s.top,sB:s.bottom,typing:typing(act()),y:scrollY});
      if(t<2000)return requestAnimationFrame(tick)}
      r.sum=nbqKbAnalyze(r.frames);if(r.miss)r.sum.miss=r.miss;
      pre.firstChild.textContent=`${ev} ${r.act||'-'} [${env}/${mode}]\n帧${r.sum.n} 最大单帧${r.sum.maxStep.toFixed(1)}px 折返${r.sum.reversals}\n灰底vv ${r.sum.grayVV} / 空闲 ${r.sum.grayIdle}\n稳定${r.sum.settleMs}ms 终态${r.sum.endFull?'整屏':'未满'} vvTop${r.sum.endVvTop} scrollY${r.sum.endScrollY}\n`}
    )()}
  addEventListener('focusin',()=>start('focusin'),true);addEventListener('focusout',()=>start('focusout'),true);   // 捕获阶段：先于 0285 的类切换，第一帧 = 切换前的画面，才能量到聚焦那一帧的跳
  window.NBQ_KBTL={log,analyze:nbqKbAnalyze};
})();
