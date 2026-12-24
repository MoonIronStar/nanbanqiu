/* 打完一场之后出哪张卡（方案 v3 U9 / §3）。纯函数、不碰页面和存储；赛后、回声、约下次各模块接线时先问它。还没接线。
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
