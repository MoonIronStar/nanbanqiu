/* ===== 场边通知（第八批 F2）：别人给我的发布点网球、回复我的发布、回复我 → 同一份消息列表 =====
 * 合并 = 数据库 sb_notify_ball / sb_notify_reply（接口文档 §14.8b）：
 *   网球 sb_ball（给作者）：第一下新建一条并提醒；还没看时，后面的并进这一条（人数 = 这一条之后点的、现在还点着的人，名字 = 最近点的人），不再提醒；
 *     看过之后再有新网球 → 新的一条；都取消了 → 没看的那条拿掉。
 *   回复 sb_reply（给作者）/ sb_reply_to（给被回复的人）：同一条发布 10 分钟内、还没看的并进同一条（人数 = 不同的人，内容 = 最近一条），不再提醒。
 * 文字 = server/notify/rules.mjs pushText（测试逐字对照）；不紧急（NR_LOW：夜里顺延到 8 点）；不发邮件（不在 EM_KIND）；
 * 推送前：发布 / 回复已不在、屏蔽了对方 → 不提醒。点开 → 场边那条发布（回复滚到那条），发布已不在 → 「这条已经不在了」；只删了回复 → 打开发布 +「这条回复已经不在了」。
 * 两端共用（F3 起）；各端只差「重画消息列表 sbNtfRedraw」「切到场边打开那条 sbShow」，写在各自的 side/0080-场边页.js。 */
const SB_NK=['sb_ball','sb_reply','sb_reply_to'];
SB_NK.forEach(k=>NR_LOW.add(k));
// 规则（合并、文字）在 0085-场边通知规则.js（纯函数，Node 直接测）
// 回复提醒的时间 = 那条回复的时间（数据库里两者同一个事务）：不然差一毫秒，合并时第一个回复的人就不算了
function sbPost(id){return SBV&&SBV.api.get(id)}
// 过时：发布不在了（真实模式：没读进来的不一定没了，点开时再读那一条）（删除 / 隐藏）、回复不在了、屏蔽了对方
// 真实模式（12-12）：通知来自服务器列表，「不在了」以服务器判的 sb_gone 为准（本机没读进来的发布 / 回复不等于不在了）
// 服务器判 sb_gone 时发布正文 / 照片还给着 = 发布还在、只是回复不在了（12-13，#1318 复核）
const sbPostSeen=n=>!!(n.pb||n.ph);
function sbGone(n){if(SBV&&SBV.api.real()){if(n.sb_gone)return n.kind!=='sb_ball'&&sbPostSeen(n)?'回复已不在':'发布已不在';if(SBV.bl&&SBV.bl.has(n.an))return '有屏蔽关系';return null}
  const p=sbPost(n.sb_post_id);if(!p)return '发布已不在';if(n.kind!=='sb_ball'&&!p.reply(n.sb_reply_id))return '回复已不在';
  if(SBV.bl&&SBV.bl.has(n.an))return '有屏蔽关系';return null}
// 列表、横幅都要重画：合并只改数字和名字，不再提醒
function sbRefresh(){nrBadge();sbNtfRedraw()}
// 本机合并只在演示模式：真实模式下通知由服务器生成（同 0495 里 notify 不动作），这里不再自造，免得和服务器那条重复
function sbNtf(o){if(!ME||!o||!o.post||(SBV&&SBV.api.real()))return;const uid=ME.id,x=o.post,now=Date.now(),p=sbPost(x.id);if(!p)return;
  const base=()=>({id:++NID,user_id:uid,kind:o.kind,game_id:null,from:null,at:now,read:false,sb_post_id:x.id,sb_count:1,an:o.actor.n,ac:o.actor.c,pb:p.body,ph:p.photos});
  if(o.kind==='sb_ball'){
    const cur=NOTIFS.find(n=>n.user_id===uid&&n.kind==='sb_ball'&&n.sb_post_id===x.id&&!n.read);
    if(!cur){if(!o.on)return;const b=p.balls.find(b=>b.n===o.actor.n),n=Object.assign(base(),{since:b?b.t:now});NOTIFS.unshift(n);nrDeliver(n);return}
    const k=sbBallTally(p.balls,cur.since);
    if(!k)NOTIFS.splice(NOTIFS.indexOf(cur),1);
    else Object.assign(cur,{sb_count:k.count,an:k.an,ac:k.ac})
    sbRefresh();return}
  const r=o.reply,me=o.kind==='sb_reply_to'?SBV.api.me:null;
  const cur=NOTIFS.find(n=>n.user_id===uid&&n.kind===o.kind&&n.sb_post_id===x.id&&sbReplyMergeable(n,now));
  if(!cur){const n=Object.assign(base(),{at:r.t||now,sb_reply_id:r.id,rb:r.x});NOTIFS.unshift(n);nrDeliver(n);return}
  Object.assign(cur,{sb_count:sbReplyCount(p.replies,cur.at,me),an:o.actor.n,ac:o.actor.c,sb_reply_id:r.id,rb:r.x});sbRefresh()}
// 文字、头像（场边的人不是球局的用户：用场边的字母头像）
{const _t=ntfText;ntfText=function(n){return n&&SB_NK.includes(n.kind)?sbNtfText(n):_t.apply(this,arguments)}}
{const _a=nrAv;nrAv=function(n,f){if(n&&SB_NK.includes(n.kind))return `<span class="av sbav" style="background:${n.ac||'#E6E3DC'}">${esc([...(n.an||'?')][0])}</span>`;return _a.apply(this,arguments)}}
{const _s=nrStale;nrStale=function(n){if(!n||!SB_NK.includes(n.kind))return _s.apply(this,arguments);return n.read?'已经看过':sbGone(n)}}
// 点开（横幅、列表、系统推送同一个入口）
{const _o=nrOpen;nrOpen=function(n){if(!n||!SB_NK.includes(n.kind))return _o.apply(this,arguments);n.read=true;nrBadge();
  // 看球帖（scene=ao27）的回复 / 网球：回看球页的帖子详情，不进场边（ADR 0035；看球页关着才按场边开）
  if(n.sc==='ao27'&&typeof NBQ_AO_ON!=='undefined'&&NBQ_AO_ON){if(NR_PLAT==='mobile'){closeSheet();if(UI.detail)closeDetail()}location.hash='#/ao/t/'+n.sb_post_id;aoSync();return}
  sbBoot();const real=SBV.api.real();
  if(real&&n.sb_gone&&!sbPostSeen(n)){toast('这条已经不在了');return}   // 发布不在了：本机缓存里还有也不打开
  // 只删了回复、发布还在 → 打开发布并提示，不去找那条回复（12-13）
  const rGone=n.kind!=='sb_ball'&&(real?!!n.sb_gone:!(sbPost(n.sb_post_id)&&sbPost(n.sb_post_id).reply(n.sb_reply_id)));
  const go=()=>{sbShow(n.sb_post_id,n.kind==='sb_ball'||rGone?null:n.sb_reply_id);if(rGone)toast('这条回复已经不在了')};
  if(sbPost(n.sb_post_id)){go();return}
  if(real)SBV.api.ensure(n.sb_post_id).then(ok=>ok?go():toast('这条已经不在了'));else toast('这条已经不在了')};ntfOpen=nrOpen}
