/* ===== 比赛页：外壳（ADR 0041；方案 docs/design/比赛_产品方案.md §2）=====
 * 开关 NBQ_COMPETE_ON：预览站开、正式站关；本机 nbq_ff_compete=1 开 / =0 关；后台 off_compete 远程熄灭。关 = 什么都不挂，和没有这功能一样。
 * 地址 #/compete（六类和名录）、#/compete/<类型>（一类的详情），不用登录，链接可单独分享。只有墨尔本。
 * 数据是随网站发布的 /compete.json（tools/site.mjs 合成），打开这页才读；过期判断在 0660，这里只画 cpView 的结果。 */
const NBQ_COMPETE_ON=nbqFF('NBQ_COMPETE_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_compete');if(v==='1'||v==='0')return v==='1'}catch(_){}return typeof NBQ_ENV!=='undefined'&&NBQ_ENV==='staging'})());
const CP={state:'idle',doc:null,at:0,busy:null,top:0,f:{type:'',area:'',day:''}},CP_TTL=36e5;
const cpOn=()=>NBQ_COMPETE_ON&&CITY.key==='melb';
const cpAt=()=>{const m=/^#\/compete(?:\/([a-z]{1,20}))?\/?$/.exec(location.hash||'');return m?{type:m[1]||''}:null};
const cpNow=()=>Date.now();
// 读数据：一小时内复用；失败时手上有旧的就接着用（过期规则照样生效，不会显示错的）
function cpLoad(force){if(!force&&CP.doc&&Date.now()-CP.at<CP_TTL)return Promise.resolve();if(CP.busy)return CP.busy;
  if(!CP.doc)CP.state='loading';cpDraw();
  return CP.busy=(async()=>{try{const r=await fetch('/compete.json',{cache:'no-cache',signal:typeof AbortSignal!=='undefined'&&AbortSignal.timeout?AbortSignal.timeout(12e3):undefined}),d=r.ok?await r.json():null;
      if(!d||d.v!==1||!Array.isArray(d.types))throw new Error('bad');CP.doc=d;CP.at=Date.now();CP.state='ok'}
    catch(_){CP.state=CP.doc?'ok':'fail'}
    finally{CP.busy=null;cpDraw()}})()}
const cpBar=(t,share)=>`<div class="cp-bar"><button class="cp-x" data-cp="back" aria-label="返回"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg></button><b>${esc(t)}</b>${share?'<button class="cp-share" data-cp="share">分享</button>':'<i></i>'}</div>`;
function cpHTML(at){if(CP.state==='fail')return cpBar('网球比赛')+'<div class="cp-body"><div class="cp-empty"><b>没加载出来</b><span>检查一下网络再试</span><button class="cp-btn" data-cp="retry">重试</button></div></div>';
  if(CP.state!=='ok')return cpBar('网球比赛')+'<div class="cp-body" aria-busy="true"><div class="cp-skel"><i></i><i></i><i></i></div></div>';
  const v=cpView(CP.doc,cpNow(),CITY.tz),t=at.type&&v.types.find(x=>x.id===at.type);
  return cpBar(t?t.name:'网球比赛',true)+`<div class="cp-body"><div class="cp-in">${t?cpTypeHTML(v,t):cpHomeHTML(v)}</div></div>`}
function cpDraw(){const pg=document.getElementById('cpPage'),at=cpAt();if(!pg||pg.hidden||!at)return;const b=pg.querySelector('.cp-body'),y=b&&pg.dataset.at===at.type?b.scrollTop:at.type?0:CP.top;
  try{pg.innerHTML=cpHTML(at)}catch(e){console.error(e);CP.state='fail';pg.innerHTML=cpHTML(at)}
  pg.dataset.at=at.type;pg.querySelector('.cp-body').scrollTop=y}
function cpSync(){const pg=document.getElementById('cpPage');if(!pg)return;const at=cpAt(),was=!pg.hidden;
  if(was&&pg.dataset.at===''&&at&&at.type){const b=pg.querySelector('.cp-body');if(b)CP.top=b.scrollTop}   // 进详情前记住名录看到哪
  pg.hidden=!at;document.documentElement.classList.toggle('cp-on',!!at);if(!at){CP.top=0;delete pg.dataset.at;return}
  cpDraw();cpLoad()}
// 进一层压一层历史；直接打开链接进来的没有上一层，返回 = 详情回名录、名录回首页
const cpDepth=()=>{const s=history.state;return s&&s.cp>0?s.cp:0};
function cpGo(type){if(!cpOn())return;history.pushState({cp:cpDepth()+1},'',location.pathname+location.search+'#/compete'+(type?'/'+type:''));cpSync();if(typeof snRouteSync==='function')snRouteSync()}   // 从 Club Social 详情进来：那一页要收起
function cpBack(){if(cpDepth())return history.back();const at=cpAt();history.replaceState(null,'',location.pathname+location.search+(at&&at.type?'#/compete':'#/'));cpSync()}
function cpDrop(){history.replaceState(null,'',location.pathname+location.search+'#/');cpSync()}
function cpShare(){const u=location.origin+location.pathname+location.hash,t=document.querySelector('#cpPage .cp-bar b').textContent;
  if(navigator.share)return navigator.share({title:t,url:u}).catch(()=>{});copy(u,'链接已复制')}
function cpClick(e){const b=e.target.closest('[data-cp]');if(!b)return;const k=b.dataset.cp;
  if(k==='open')return cpGo('');if(k==='type')return cpGo(b.dataset.v);if(k==='back')return cpBack();if(k==='retry')return cpLoad(true);if(k==='share')return cpShare();
  if(k==='hide')return cpEntryHide();if(k==='social'){cpDrop();return}
  if(k==='f'){const f=b.dataset.k;CP.f[f]=CP.f[f]===b.dataset.v?'':b.dataset.v;return cpDraw()}}
// 外壳调用：host 挂载点。出错不能挡首页
function cpStart(host){if(!cpOn())return;
  try{const p=document.createElement('div');p.id='cpPage';p.className='cp-page';p.hidden=true;p.setAttribute('role','region');p.setAttribute('aria-label','网球比赛');host.appendChild(p);
    document.addEventListener('click',cpClick);addEventListener('hashchange',cpSync);addEventListener('popstate',cpSync);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden&&cpAt()){cpDraw();cpLoad()}});   // 放一夜再回来：按新的一天重画
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&cpAt()&&!document.querySelector('.mbg.show,.sheet.show'))cpBack()});cpSync()}catch(e){console.error(e)}}
