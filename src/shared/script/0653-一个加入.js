/* ===================== 一个「加入」（#2181 原路走短，开关 NBQ_QUICKJOIN_ON）=====================
 * 点「加入」= 一次 POST /api/games/:id/enter，直接进还是等发起人确认由服务器判断；不再有写自我介绍、「申请已发送」两屏，结果就看详情页顶上的状态。
 * 页面不解释为什么有人直接进、有人要等（会露出「少遇到」，业务规则 §3.2）。开打后仍先选多久能到。
 * 测试库预览站默认开、正式站默认关；本机 nbq_ff_quickjoin=1 / 0 强制开 / 关；出事：后台 off_quickjoin（服务器同时不认「打过球」）。关 = 与原来一字不差。 */
const NBQ_QUICKJOIN_ON=nbqFF('NBQ_QUICKJOIN_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_quickjoin');if(v==='1'||v==='0')return v==='1'}catch(_){}return typeof NBQ_ENV!=='undefined'&&NBQ_ENV==='staging'})());
// 登录后接着加入的那一步打上记号：资料页按钮写「加入」，登录前不弹「放到桌面」
const qjNext=fn=>{if(NBQ_QUICKJOIN_ON)fn.qj=true;return fn};
const qjCta=()=>NBQ_QUICKJOIN_ON&&AUTH.next&&AUTH.next.qj?'加入':'开始约球';
function qjEta(id){const c=api.get(id);APPLY_ETA=0;
  UF_OPEN(`<div class="uf"><div class="uf-h">加入这局</div><p class="uf-s">已经开打，${esc(c.host.name.split(' ')[0])} 确认后再出发</p>${etaChips(c)}<div style="height:16px"></div><button class="btn btn-p w100" data-qj="${id}">加入</button></div>`)}
// 演示模式（没有服务器）：同一套判断在本机算
function qjDemo(id,eta){const c=api.get(id),p=c.mineP,no=p&&p.status==='rejected'&&['known','level','pass'].includes(p.reason);
  if(ugInstant(c)&&ugFits(c,ME)||c.start>NOW&&c.spots>0&&!no&&!lessHas(c.host_id,ME.id)&&playedTogether(ME.id,c.host_id))api.join(id);
  else api.apply(id,'',eta)}
async function qjGo(id,eta){const real=!!NBQ_NET;
  if(real){const c0=api.get(id),d=await nbqEnterGame(id,eta);if(!d)return;
    const p={game_id:id,minutes_to_start:Math.round((c0.start-Date.now())/6e4)};
    if(d.status==='approved')track('game_join_instant',p);else track('game_apply_submit',{...p,played_n:stats(ME.id).played,avatar_kind:ME.avatar_kind||'letter',has_message:false})}
  else qjDemo(id,eta);
  if(document.querySelector('#sheet.show [data-qj],#mbg.show [data-qj]'))UF_CLOSE();
  render();const c=api.get(id);if(c&&c.mine==='pending'&&typeof pnBar==='function'&&NBQ_PN_BAR_ON)pnBar('applied')}   // 开通知的底部条：加入之后才出
if(NBQ_QUICKJOIN_ON){
  const _qj=openApply;openApply=function(id){ugExpire();const c=api.get(id);if(!c)return;
    if(c.isHost||c.mine==='approved'||c.mine==='pending'){render();return}   // 登录后才发现自己已经在这一场
    if(nbqBoardOf(id)&&ugInstant(c)&&ugFits(c,ME))return _qj.apply(this,arguments);   // 本周球局单有自己的加入接口，照旧
    track('game_apply_open',{game_id:id});
    if(c.start<=NOW)qjEta(id);else return qjGo(id)};
  document.addEventListener('click',e=>{const b=e.target.closest('[data-qj]');if(!b)return;e.stopPropagation();
    if(!APPLY_ETA){toast('选一下大概多久能到');return}qjGo(b.dataset.qj,APPLY_ETA)},true)}
