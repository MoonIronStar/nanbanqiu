/* 打完之后 场景 10：过了 7 天再点赛后提醒，只说「过期了」用户不知道还能去哪。补一句去处。
 * 包在 rcOpen 外面，只管「超过 7 天」这一种；其他情况照原来的提示。 */
const _rxOpen=rcOpen;rcOpen=function(gid){const g=GAMES.find(x=>x.id===gid);
  if(ME&&g&&g.status!=='cancelled'&&Date.now()-rcEnd(g)>RC_WINDOW){toast('这局已经过了可以填写的时间。赛后记录只留 7 天。想再约 TA，在球员卡上随时能设。');return}
  return _rxOpen(gid)};
