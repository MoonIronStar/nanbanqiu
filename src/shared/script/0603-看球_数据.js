/* ===== 一月看球：数据层（#1006 §9 #6，开工卡「公共：数据层」）=====
 * 只有一个读接口 GET /api/watch/content?v=<手上的版本>（不用登录）。先画本机缓存 nbq_ao_doc，再问服务器：版本没变不动，新版本存缓存并重画。
 * 四态（方案 §5.3）：loading 没缓存、请求没回 → 骨架｜ok 正常画（stale = 这次没连上、画的是缓存）｜empty 从没发布过｜fail 没连上又没缓存。
 * 缓存 nbq_ao_doc = {sv, version, doc}：sv 是缓存格式版本，读到别的 sv（旧格式 / 将来改格式）一律当没有缓存重新拉，不报错；登记在 tests/spec/release_contract.json 的 storage_known。
 * 出任何错只影响看球页（aoDraw 自己兜住），不挡首页。 */
const AO_LS='nbq_ao_doc',AO_SV=1,AO={doc:null,version:0,state:'loading',stale:false,busy:false};
function aoCacheRead(){try{const o=JSON.parse(localStorage.getItem(AO_LS)||'null');if(o&&o.sv===AO_SV&&o.version>0&&o.doc&&typeof o.doc==='object'&&!Array.isArray(o.doc))return o}catch(_){}return null}
function aoCacheWrite(version,doc){try{localStorage.setItem(AO_LS,JSON.stringify({sv:AO_SV,version,doc}))}catch(_){}}
async function aoFetch(v){const ac=typeof AbortController==='function'?new AbortController():null,t=setTimeout(()=>{try{ac&&ac.abort()}catch(_){}},15000);
  try{const r=await fetch('/api/watch/content'+(v>0?'?v='+v:''),{headers:{Accept:'application/json'},signal:ac?ac.signal:undefined});
    if(!r.ok)return null;const j=await r.json();return j&&typeof j.version==='number'?j:null}catch(_){return null}finally{clearTimeout(t)}}
async function aoLoad(){if(AO.busy)return;AO.busy=true;
  if(!AO.doc){const c=aoCacheRead();if(c){AO.doc=c.doc;AO.version=c.version;AO.state='ok'}}
  aoDraw();const j=await aoFetch(AO.doc?AO.version:0);AO.busy=false;
  if(!j||(j.same&&!AO.doc)){AO.stale=!!AO.doc;AO.state=AO.doc?'ok':'fail'}
  else{AO.stale=false;
    if(j.same)AO.state='ok';
    else if(!j.version||!j.doc){AO.doc=null;AO.version=0;AO.state='empty';try{localStorage.removeItem(AO_LS)}catch(_){}}
    else{AO.doc=j.doc;AO.version=j.version;AO.state='ok';aoCacheWrite(j.version,j.doc)}}
  aoDraw()}
const aoFailBar=t=>`<div class="ao-fail"><span>${t}</span><button data-ao="retry">重试</button></div>`;
/* 各区块按顺序画；后面的卡（#7 球员、#8 日历）往 aoParts 里加 */
const aoParts=[],aoAfter=[],aoClicks={};   // aoClicks：页内按钮 data-ao=<名> → 处理函数，后面的卡往里加   // aoAfter：画完之后要做的事（如大卡滚动同步页签）
function aoDraw(){const m=document.getElementById('aoMain');if(!m)return;
  try{m.innerHTML=AO.state==='loading'&&!AO.doc?'<div class="ao-skel" aria-busy="true"><i></i><i></i><i></i></div>'
    :AO.state==='fail'?aoFailBar('没连上，赛程暂时打不开')
    :AO.state==='empty'||!AO.doc?'<p class="ao-empty">赛程还在整理，开赛前会更新</p>'
    :(AO.stale?aoFailBar('没连上，现在看到的是上次的赛程'):'')+aoParts.map(f=>f(AO.doc)).join('');
    aoAfter.forEach(f=>f(m))}
  catch(e){console.error(e);m.innerHTML=aoFailBar('这一页出错了')}}
