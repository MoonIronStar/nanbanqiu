/* ===================== 统一分享浮层：微信 / 小红书 两个标签，球员卡、徽章（以后球局）共用 =====================
 * 为什么有这个组件（2026-11-24）：球员卡、徽章各写了一套「标签 + 预览 + 生图 + 按钮」，切标签都是整块 outerHTML 重建；
 *   球员卡的预览还是整张带 SVG 滤镜的卡（每次重画，手机上 1–2 秒起步），埋点层又在每次切标签时重新 html2canvas 一遍
 *   （主线程被占几秒，点什么都没反应）。实测 4 倍降速的手机模拟下，切一次标签 7–14 秒。
 * 规矩（任何分享浮层都按这个来，不要再自己写一套）：
 *   1. 外壳只建一次。切标签只改 class / hidden / 按钮文字，不重建 DOM、不重画任何东西，O(1)。
 *   2. 预览用「生成好的那张图」（<img>），不是活的卡片 DOM；没生成好之前显示骨架（transform 动画，主线程忙时也不停）。
 *   3. 每个渠道的图只生成一次，按需生成，结果缓存；同一时刻只有一个生图任务在跑（排队），
 *      且等浮层滑入动画走完才开始（生图会占住主线程，动画中开始浮层会停在半路），保证「点击 → 界面变化」先画出来。浮层关了、换了，排队中的任务不再开始。
 *   4. 图没好之前，主按钮显示「生成中…」且不可点（系统分享必须在点击的同一刻发起，图没好去调只会被浏览器拦下）；
 *      超过 8 秒算慢：按钮放开，走「复制文案 + 提示截图」的退路，图稍后好了自动补上；生成失败给「重试」。
 *   5. 事件只通过 document 上的 `nbqshare` 事件往外报（type：open / select / render / go / sub / error），埋点在 0400 里听，
 *      这里和各业务文件都不直接调 track。
 *
 * 用法：
 *   NbqShare.open({
 *     key:'card',                       // 埋点 / 测试用的名字
 *     meta:{…},                         // 随每个事件带出去（徽章放 code，球局放 game_id）
 *     back:html,                        // 标题上方的「返回」按钮（可选，走页面原有的 data-a 动作）
 *     title:'分享球员卡', cls:'',        // cls：外层额外 class（徽章用 'bsh' 收紧预览内边距）
 *     ratio:640/520, // 分享图 宽/高；也可传 ch=>比例，让不同渠道使用不同画幅
 *     channels:[{k:'moments',label:'微信',cta:'分享到微信',app:'微信'},{k:'xhs',label:'小红书',cta:'发到小红书',app:'小红书'}],
 *     ch:'moments',                     // 默认渠道（缺省 = 第一个）；只有一个渠道时不画标签
 *     make:ch=>Promise<Blob|null>,      // 生成这个渠道的分享图（慢，只会被调一次）
 *     libs:['QRCode'],                  // 生图要用的库（0455），缺省 = 截图 + 二维码
 *     preview:(ch,M)=>html,             // 预览外壳（微信 / 小红书 的样子）；M(宽px) 给出放分享图的位置
 *     text:ch=>string,                  // 一键分享时复制的文案
 *     file:ch=>string,                  // 图片文件名
 *     subs:[{k,label,icon,run}],        // 主按钮下面的小按钮（「保存图片」是内置的，排在最前）；label 可以是函数 ch=>string
 *     tip:ch=>string,                   // 底部小字（可选）
 *     open:html=>…                      // 打开容器，缺省 SHARE_OPEN（手机 = 底部弹层，电脑 = 弹窗）；浮层是否还开着看 SHARE_VISIBLE()
 *   })
 * 对外：NbqShare.open / select / current（测试看状态）/ close。 */
var NbqShare=(function(){
  const SLOW_MS=8000;
  let S=null,Q=Promise.resolve();     // S：当前这一份；Q：生图队列（一次只跑一个 html2canvas）
  const $1=(s,q)=>s.root.querySelector(q);
  const shown=()=>typeof SHARE_VISIBLE==='function'?SHARE_VISIBLE():true;   // 浮层还开着吗（手机 = 底部弹层，电脑 = 弹窗；各端在 SHARE_OPEN 旁边定义）
  const alive=s=>S===s&&!!s.root&&s.root.isConnected&&shown();
  const emit=(s,type,d)=>{try{document.dispatchEvent(new CustomEvent('nbqshare',{detail:Object.assign({type,key:s.cfg.key,ch:s.ch,meta:s.cfg.meta},d||{})}))}catch(e){}};
  const frame=()=>new Promise(r=>requestAnimationFrame(()=>setTimeout(r,30)));   // 让出一帧：先把点击带来的界面变化画出来
  // 等浮层滑入动画走完（位置连续几帧不变）再开始生图：生图（html2canvas 复制整张卡的样式）会占住主线程 1 秒以上，
  //   动画还在跑时开始，浮层就停在半路、等生完才继续（手机上看起来是「先露一点底边，再弹出」）。最多等 1.2 秒，不会一直卡着
  const settled=s=>new Promise(res=>{const t0=performance.now();let last=null,n=0;
    const tick=()=>{if(!s.root||!s.root.isConnected)return res();const y=s.root.getBoundingClientRect().top,t=performance.now()-t0;
      if(t>=150&&last!==null&&Math.abs(y-last)<.5){if(++n>=3)return res()}else n=0;last=y;
      if(t>1200)return res();requestAnimationFrame(tick)};requestAnimationFrame(tick)});
  const chOf=(s,k)=>s.cfg.channels.find(c=>c.k===k)||s.cfg.channels[0];
  const lab=(v,k)=>typeof v==='function'?v(k):v;
  const fresh=()=>({st:'idle',blob:null,url:null,p:null});   // st：idle 没开始 · busy 生成中 · slow 超过 8 秒还没好 · ok · fail

  function dispose(s){if(!s)return;Object.values(s.a).forEach(a=>{if(a.url){try{URL.revokeObjectURL(a.url)}catch(e){}a.url=null}})}

  /** 放分享图的位置：生成好之前是骨架，好了换成 <img>，失败是「重试」 */
  const ratioOf=(s,k)=>typeof s.cfg.ratio==='function'?s.cfg.ratio(k):s.cfg.ratio;
  const mediaHTML=(s,k)=>w=>`<div class="sc-img nbqs-m" data-ch="${k}" style="width:${w}px;height:${Math.round(w/ratioOf(s,k))}px"><i class="nbqs-sk"></i></div>`;
  function paintMedia(s,k){const a=s.a[k],pane=$1(s,`.nbqs-pane[data-ch="${k}"]`);if(!pane)return;
    pane.querySelectorAll('.nbqs-m').forEach(m=>{
      if(a.url){let im=m.querySelector('img');if(!im){m.textContent='';im=document.createElement('img');im.alt='分享图';im.decoding='async';im.draggable=false;m.appendChild(im)}if(im.src!==a.url)im.src=a.url;m.classList.remove('fail')}
      else if(a.st==='fail'){m.classList.add('fail');m.innerHTML='<button type="button" class="nbqs-retry" data-nbqs="retry">重试</button>'}
      else if(!m.querySelector('.nbqs-sk')){m.classList.remove('fail');m.innerHTML='<i class="nbqs-sk"></i>'}})}

  /** 主按钮 / 小按钮 跟着「当前渠道的图」的状态走（只动 disabled、文字，不重建） */
  function sync(s){const k=s.ch,a=s.a[k],c=chOf(s,k),wait=a.st==='idle'||a.st==='busy',go=$1(s,'[data-nbqs="go"]');
    if(go){go.disabled=wait;go.classList.toggle('busy',wait);go.setAttribute('aria-busy',wait?'true':'false');
      go.innerHTML=wait?'生成中…':`<svg><use href="#i-share"/></svg>${c.cta}`}
    s.root.querySelectorAll('[data-nbqs="sub"][data-need]').forEach(b=>{b.disabled=wait});
    s.root.querySelectorAll('[data-nbqs="sub"][data-lab]').forEach(b=>{const t=b.querySelector("em.t");if(t)t.textContent=lab(s.cfg.subs.find(x=>x.k===b.dataset.k).label,k)});
    const tip=$1(s,'.sc-fine');if(tip)tip.textContent=s.cfg.tip?s.cfg.tip(k):''}

  /** 生成某个渠道的图（只做一次；排队；开始前让出一帧） */
  function ensure(s,k){const a=s.a[k];if(a.st!=='idle')return a.p;
    a.st='busy';if(k===s.ch)sync(s);
    a.p=Q=Q.catch(()=>{}).then(async()=>{
      await settled(s);await frame();
      if(!alive(s)){a.st='idle';a.p=null;return}           // 浮层已经关了 / 换了：不开始
      const t0=performance.now();let blob=null,why='';
      const slow=setTimeout(()=>{if(a.st==='busy'){a.st='slow';if(alive(s)){paintMedia(s,k);if(k===s.ch)sync(s)}emit(s,'error',{ch:k,reason:'timeout'})}},SLOW_MS);
      try{if(await nbqShotLibs(s.cfg.libs))blob=await s.cfg.make(k);else why='no_renderer'}catch(e){blob=null;why='render'}
      clearTimeout(slow);
      const ms=Math.round(performance.now()-t0);
      if(blob&&alive(s)){a.blob=blob;a.url=URL.createObjectURL(blob);a.st='ok'}
      else if(blob){a.blob=blob;a.st='ok'}                 // 浮层已关：不建地址，也就不用回收
      else{a.st='fail';why=why||'render'}
      emit(s,'render',{ch:k,ms,ok:!!blob});if(!blob)emit(s,'error',{ch:k,reason:why});
      if(alive(s)){paintMedia(s,k);if(k===s.ch)sync(s);if(a.st==='ok')warm(s)}else{dispose(s);if(S===s)S=null}});   // 浮层已经关了：图和地址都不留
    return a.p}

  /** 当前这张好了，趁用户在看，把其他渠道也在后台生好：切过去直接是图，不闪骨架、不卡一下（仍走同一个队列，一次一张） */
  function warm(s){const nx=s.cfg.channels.find(c=>s.a[c.k].st==='idle');if(!nx)return;
    setTimeout(()=>{if(alive(s)&&s.a[nx.k].st==='idle')ensure(s,nx.k)},600)}

  /** 切标签：只改 class / hidden / 文字，然后（需要的话）排队生成这个渠道的图 */
  function select(k,s){s=s||S;if(!s||!alive(s)||k===s.ch||!s.cfg.channels.some(c=>c.k===k))return;
    const from=s.ch;s.ch=k;
    s.root.dataset.ch=k;
    s.root.querySelectorAll('[role="tab"]').forEach(b=>{const on=b.dataset.v===k;b.classList.toggle('on',on);b.setAttribute('aria-selected',on?'true':'false');b.tabIndex=on?0:-1});
    s.root.querySelectorAll('.nbqs-pane').forEach(p=>{p.hidden=p.dataset.ch!==k});
    sync(s);emit(s,'select',{from});ensure(s,k)}

  /** 主按钮：复制文案 + 系统分享面板（只带图；文案在剪贴板里。图 + 文案一起交给小红书会让它读剪贴板后卡住，11-27 真机）；不支持就保存图片并提示去 App 里发布 */
  function go(s){const k=s.ch,a=s.a[k],c=chOf(s,k),text=s.cfg.text(k),blob=a.blob,name=s.cfg.file(k);
    try{navigator.clipboard&&navigator.clipboard.writeText(text).catch(()=>{})}catch(e){}
    const done=ok=>emit(s,'go',{ch:k,ok});
    const fallback=()=>{if(blob){imgSave(blob,name);toast('文案已复制')}
      else toast('文案已复制');done(!!blob)};
    const file=blob&&new File([blob],name,{type:'image/png'});
    if(file&&navigator.canShare&&navigator.canShare({files:[file]})){
      try{navigator.share({files:[file]}).then(()=>done(true),err=>{if(!err||err.name!=='AbortError'){emit(s,'error',{reason:'share_'+(err&&err.name||'error')});fallback()}else done(false)})}
      catch(err){emit(s,'error',{reason:'share_'+(err&&err.name||'error')});fallback()}
      return}
    fallback()}

  function sub(s,b){const k=s.ch,a=s.a[k],id=b.dataset.k;
    if(id==='save'){if(a.blob){imgSave(a.blob,s.cfg.file(k));emit(s,'sub',{ch:k,k:id,ok:true})}else{toast('保存失败'+(window.SC_ERR?'（'+window.SC_ERR+'）':'')+'，请截图保存');emit(s,'sub',{ch:k,k:id,ok:false})}return}
    const d=s.cfg.subs.find(x=>x.k===id);if(!d)return;let ok=true;try{ok=d.run(k)!==false}catch(e){ok=false}emit(s,'sub',{ch:k,k:id,ok})}

  function shell(s){const cfg=s.cfg,one=cfg.channels.length<2;
    const tabs=one?'':`<div class="sc-seg" role="tablist" aria-label="分享到">${cfg.channels.map(c=>`<button type="button" role="tab" class="${c.k===s.ch?'on':''}" aria-selected="${c.k===s.ch}" tabindex="${c.k===s.ch?0:-1}" data-nbqs="to" data-v="${c.k}">${c.label}</button>`).join('')}</div>`;
    const panes=cfg.channels.map(c=>`<div class="nbqs-pane" role="tabpanel" data-ch="${c.k}"${c.k===s.ch?'':' hidden'}>${cfg.preview(c.k,mediaHTML(s,c.k))}</div>`).join('');
    const subBtn=(id,label,icon,need,dyn)=>`<button type="button" data-nbqs="sub" data-k="${id}"${need?' data-need="1"':''}${dyn?' data-lab="1"':''}>${icon?`<svg><use href="#${icon}"/></svg>`:''}<em class="t">${label}</em></button>`;
    const subs=[subBtn('save','保存图片','i-dl',1,0)].concat(cfg.subs.map(d=>subBtn(d.k,lab(d.label,s.ch),d.icon,0,typeof d.label==='function'))).join('<span></span>');
    return `<div class="sc nbqs ${cfg.cls||''}" id="nbqs" data-key="${cfg.key}" data-ch="${s.ch}">${cfg.back||''}<div class="sc-h"><b>${cfg.title}</b></div>${tabs}
      <div class="sc-pv nbqs-pv">${panes}</div>
      <button type="button" class="btn btn-p sc-go busy" data-nbqs="go" disabled aria-busy="true">生成中…</button>
      <div class="sc-sub">${subs}</div><p class="sc-fine"></p></div>`}

  function open(cfg){
    if(S){dispose(S);S=null}
    cfg.subs=cfg.subs||[];
    const s={cfg,ch:cfg.ch&&cfg.channels.some(c=>c.k===cfg.ch)?cfg.ch:cfg.channels[0].k,a:{},root:null};
    cfg.channels.forEach(c=>{s.a[c.k]=fresh()});
    nbqShotLibs(cfg.libs);   // 截图、二维码库先取着：图在点「分享」之前备好，点的那一下手势还在（iOS）
    S=s;(cfg.open||SHARE_OPEN)(shell(s));
    s.root=document.getElementById('nbqs');
    if(!s.root){S=null;return null}
    sync(s);emit(s,'open');ensure(s,s.ch);return s}

  document.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('[data-nbqs]');if(!b)return;const s=S;if(!s||!alive(s)||!s.root.contains(b))return;
    e.stopPropagation();const a=b.dataset.nbqs;
    if(a==='to')select(b.dataset.v,s);
    else if(a==='go'){if(!b.disabled)go(s)}
    else if(a==='sub'){if(!b.disabled)sub(s,b)}
    else if(a==='retry'){const k=s.ch;s.a[k]=fresh();paintMedia(s,k);ensure(s,k)}},true);
  // 键盘：标签上左右键切换（tablist 的标准操作）
  document.addEventListener('keydown',e=>{const t=e.target;if(!t.closest||!(e.key==='ArrowLeft'||e.key==='ArrowRight'))return;const tab=t.closest('[data-nbqs="to"]'),s=S;if(!tab||!s||!alive(s))return;
    const L=s.cfg.channels,i=L.findIndex(c=>c.k===s.ch),n=L[(i+(e.key==='ArrowRight'?1:L.length-1))%L.length];e.preventDefault();select(n.k,s);const nb=s.root.querySelector(`[data-nbqs="to"][data-v="${n.k}"]`);if(nb)nb.focus()});

  return {open,select:k=>select(k),current:()=>S&&{key:S.cfg.key,ch:S.ch,a:Object.fromEntries(Object.entries(S.a).map(([k,v])=>[k,{st:v.st,hasBlob:!!v.blob,hasUrl:!!v.url}]))},close:()=>{if(S){dispose(S);S=null}}}
})();
