/* 打完一场之后出哪张卡（方案 v3 U9 / §3）。纯函数、不碰页面和存储；赛后、回声、约下次各模块接线时先问它。接线：赛后卡完成后的「下周同一时间？」（开关后）。
 * 场 = { endAt: 结束时刻, closed: 赛后卡已填完, bad: 爽约 / 没打成 / 举报, gift: 有收到的好意或里程碑, tx: 有事务变更待看, safety: 有申诉待处理 }
 * 已问过 = { recap, next, echo }。返回 'tx' | 'safety' | 'echo' | 'recap' | 'next' | null。
 * 上限：主动找两次（赛后卡、次日回声各一次）；「约下次」跟在填完赛后卡后面，只问一次。 */
function nbqAfterGame(game,asked,now){
  if(game.tx)return 'tx';if(game.safety)return 'safety';
  const age=now-game.endAt;if(age<0||age>7*864e5)return null;
  const echoAt=+cwDayStart(game.endAt,1)+9*36e5;   // 球局城市的次日 9 点
  if(!game.bad&&game.gift&&!asked.echo&&now>=echoAt)return 'echo';   // 先给后要
  if(!game.closed&&!asked.recap&&age>=36e5)return 'recap';
  if(!game.bad&&game.closed&&!asked.next)return 'next';
  return null}
/* 接线（开关 NBQ_AFTERGAME_ON，各环境默认关；本机 nbq_ff_aftergame=1 打开；远程 off_aftergame）：
 * 「下周同一时间？」先问 nbqAfterGame——这场没打成 / 我没去 / 有爽约反馈或申诉就不问，问过一次不再问（记在本机，丢了最多再问一次）。回声卡等模块还没有，不接。 */
const NBQ_AFTERGAME_ON=nbqFF('NBQ_AFTERGAME_ON',(()=>{try{return localStorage.getItem('nbq_ff_aftergame')==='1'}catch(_){return false}})());
const AG_KEY='nbq_ag_next';
const agAsked=()=>{try{const a=JSON.parse(localStorage.getItem(AG_KEY)||'[]');return Array.isArray(a)?a:[]}catch(_){return[]}};
function agBad(g){const os=rcOthers(g,ME.id);
  return !!coOf(g.id,ME.id)||os.some(u=>coOf(g.id,u)==='off'||pv2NsOn(g.id,u))||[ME.id,...os].some(u=>nsConfirmed(g.id,u))||!!NS_APPEAL[nsKey(g.id,ME.id)]}
function agAskNext(g){const k=ME.id+'|'+g.id,asked=agAsked();
  return nbqAfterGame({endAt:+new Date(g.starts_at)+(g.duration_min||90)*6e4,closed:true,bad:agBad(g)},{recap:true,next:asked.includes(k)},Date.now())==='next'}
if(typeof r1Next==='function'){const _r1Next=r1Next;r1Next=function(gid){
  if(!NBQ_AFTERGAME_ON)return _r1Next(gid);
  const g=GAMES.find(x=>x.id===gid);if(!g||!agAskNext(g))return false;
  const shown=_r1Next(gid);if(shown){try{localStorage.setItem(AG_KEY,JSON.stringify([...agAsked(),ME.id+'|'+gid].slice(-50)))}catch(_){}}return shown}}
