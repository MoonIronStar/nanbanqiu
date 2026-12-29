/* ===================== 提示协调器（T5，#1429；方案 docs/提示与弹层系统梳理_2026-12-11.md §2.2、§13 I1 / I4）=====================
 * 不是用户点出来、会抢屏幕的提示（定时器 / 异步回调里弹的），打开前先问这里：同一次打开里，同一时刻只放一个。
 *  ① nbqPromptDecide(候选集合, 现状) → {pick, level, reasons}：纯函数，不碰页面 / 存储 / 时钟（tests/unit/prompt_coord 在空沙盒里载入）。
 *     候选 = {id, level, at?}：level 0 阻断 / 用户正在做的事 · 1 刚做完某事后的情境提示 · 2 系统权限引导（定位、推送）· 3 营销 / 教育（引导条、放到桌面）；at 到达先后（可省，省了按数组顺序）。
 *     现状 = {held 正开着的提示 id 或 null, sysUsed 这次打开已放过 2 级, ctxUsed 已放过 1 级, busy 用户正在打字 / 看详情 / 聊天}。
 *     规则：有 held 时 1–3 级一律「已占」，不排队、不补位；busy 时 1–3 级让路；2 级每次打开最多 1 个，1 级最多 1 个；
 *           剩下的级别小的先、同级先到的先，选出唯一一个；0 级不受 held / busy / 预算限制（openSheet 本来就是替换），多个 0 级也只出一个。
 *     原因码（每个落选候选一个）：held · busy · sys_budget · ctx_budget · outranked · bad（id 或级别不对；没 id 的记 #序号）。同一 id 报两次只认第一次。
 *  ② 占位（接线层用）：nbqPromptTake(候选或候选数组, {busy}) 同步决定并立刻占位，同一刻后到的直接得 held，不会两个一起弹。
 *     返回 {ok, id, reason, reasons}：ok 才打开弹层；弹层关了调 nbqPromptRelease(id) 让出名额，预算不退。每个提示这次打开只记第一个落选原因（NBQ_PROMPT.why；T8 #1432 起同时发 prompt_suppressed 埋点，见文件末尾）。
 *     接线规则：先 Take 再 openSheet，中间不 await、不 setTimeout；用户自己点的入口不调 Take。协调器开时 N4 的 nbqSysTake 名额并进 sysUsed（T6 推送片起，0496）；已接：首页引导条（0502）、自动推送询问（0496）、自动定位询问（pwa 0120，T6 定位片）、申请 / 邀约 / 分享后的情境卡（nbqPromptCtx，T6 情境片）。
 *  开关 NBQ_PROMPT_COORD_ON：测试库预览站默认开、正式站默认关；本机 nbq_ff_prompt_coord=1 / 0 强制开 / 关。关 = Take 一律放行、不记任何状态。现在还没有入口接它，用户看到的一个字不变。 */
const NBQ_PROMPT_REASONS=['held','busy','sys_budget','ctx_budget','outranked','bad'];
function nbqPromptDecide(cands,st){st=st||{};const list=Array.isArray(cands)?cands:cands?[cands]:[],reasons={},seen={},ok=[];
  list.forEach((c,i)=>{const id=c&&typeof c.id==='string'?c.id:'',lv=c?c.level:undefined;
    if(id){if(seen[id])return;seen[id]=1}   // 同一 id 只认第一次报名（哪怕第一次格式不对），不会拿坏的占位、再拿好的绕过名额
    if(!id||![0,1,2,3].includes(lv)){reasons[id||'#'+i]='bad';return}
    if(lv>0){const r=st.held?'held':st.busy?'busy':lv===2&&st.sysUsed?'sys_budget':lv===1&&st.ctxUsed?'ctx_budget':'';if(r){reasons[id]=r;return}}
    ok.push({id,lv,at:typeof c.at==='number'?c.at:Infinity,i})});
  ok.sort((a,b)=>a.lv-b.lv||a.at-b.at||a.i-b.i);
  const top=ok[0];ok.slice(1).forEach(x=>{reasons[x.id]=x.lv===top.lv&&x.lv===2?'sys_budget':x.lv===top.lv&&x.lv===1?'ctx_budget':'outranked'});
  return{pick:top?top.id:null,level:top?top.lv:null,reasons}}
const NBQ_PROMPT_COORD_ON=nbqFF('NBQ_PROMPT_COORD_ON',(()=>{try{const v=localStorage.getItem('nbq_ff_prompt_coord');if(v==='1'||v==='0')return v==='1'}catch(_){}return NBQ_ENV==='staging'})());
let NBQ_PROMPT_SEEN=false;   // 协调器关着时只记「出过别的提示」（偶遇浮层让路用），不占名额
const NBQ_PROMPT={held:null,sysUsed:false,ctxUsed:false,any:false,why:{}};   // any：这次打开放过任何一个提示（只增，#1676 提示条用它让路）
function nbqPromptTake(cands,o){const list=Array.isArray(cands)?cands:[cands],first=list.find(c=>c&&c.id)||{};
  if(!NBQ_PROMPT_COORD_ON){if(first.id!=='avail_nudge')NBQ_PROMPT_SEEN=true;return{ok:true,id:first.id||null,reason:'off',reasons:{}}}   // G6：协调器关着（正式站）也记「本次弹过别的提示」，偶遇浮层让路
  const S=NBQ_PROMPT,d=nbqPromptDecide(list,{held:S.held,sysUsed:S.sysUsed,ctxUsed:S.ctxUsed,busy:!!(o&&o.busy)});
  for(const k in d.reasons)if(!(k in S.why)){S.why[k]=d.reasons[k];nbqPromptEv(0,k,d.reasons[k])}
  if(!d.pick)return{ok:false,id:null,reason:d.reasons[first.id]||'none',reasons:d.reasons};
  S.held=d.pick;if(d.pick!=='avail_nudge')S.any=true;if(d.level===2)S.sysUsed=true;if(d.level===1)S.ctxUsed=true;nbqPromptEv(1,d.pick,d.level);
  return{ok:true,id:d.pick,reason:'',reasons:d.reasons}}
// T8 埋点（#1432，事件字典 server/migrations/20261216_prompt_events.sql）：只在协调器开着时、只报字典里的提示编号；open = 本次页面载入的标识（载入时生成，不写存储）。
//   prompt_shown {id, level, open}：Take 放行（接线规则：放行后同步 openSheet）· prompt_suppressed {id, reason, open}：每个提示每次打开只记第一个落选原因（和 NBQ_PROMPT.why 同一处去重）。
//   用户关了统计（AN.off）track 自己不发；没有 track 的环境（单测沙盒）什么也不做。
const NBQ_PROMPT_EV_IDS=['acct_block','geo_auto','push_auto','a2hs_gate','intro_bar','notif_card','push_nudge','a2hs_applied','a2hs_wxbar','avail_nudge'];
const NBQ_PROMPT_OPEN='o_'+Math.random().toString(36).slice(2,12);
function nbqPromptEv(shown,id,x){if(!NBQ_PROMPT_EV_IDS.includes(id)||typeof track!=='function')return;
  try{if(shown)track('prompt_shown',{id,level:x,open:NBQ_PROMPT_OPEN});else track('prompt_suppressed',{id,reason:x,open:NBQ_PROMPT_OPEN})}catch(_){}}
// T6 情境片（#1430）：申请已发送 / 邀约已发送 / 分享后的情境卡（1 级：push_nudge、a2hs_applied）嵌在用户自己打开的弹层里，是页面内容、不挡别的弹层。
//   协调器开时：先用纯函数看一眼能不能放（不记状态）→ 不能放就走一次 Take 只为记落选原因（held / ctx_budget …）→ 能放再问卡片自己的 gate（如 a2pGate，免得白记「放到桌面出过」）→ Take 记 ctxUsed（一次打开最多 1 个情境提示）并立刻让出。
//   同一张卡重画、或这次打开再遇到同一张卡（同 id）照放，不再算一次。关开关 = 只看 gate，和现在一字不变。
let NBQ_PROMPT_CTX=null;
function nbqPromptCtx(id,gate){const g=()=>!gate||!!gate();if(!NBQ_PROMPT_COORD_ON||NBQ_PROMPT_CTX===id)return g();
  const S=NBQ_PROMPT;if(nbqPromptDecide([{id,level:1}],{held:S.held,sysUsed:S.sysUsed,ctxUsed:S.ctxUsed}).pick!==id){nbqPromptTake({id,level:1});return false}
  if(!g())return false;nbqPromptTake({id,level:1});NBQ_PROMPT_CTX=id;nbqPromptRelease(id);return true}
function nbqPromptRelease(id){if(NBQ_PROMPT.held!==null&&NBQ_PROMPT.held===id)NBQ_PROMPT.held=null}
