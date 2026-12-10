// 「我的」页重排两端共用：行图标、行数据输入、压缩名片（ADR 0027）。手机画法在 pwa/0220，网页主从在 web/0221
const ME2_IC={growth:'i-cal',venues:'i-court',buddies:'i-user',partners:'i-user',album:'i-side',settings:'i-gear'};
function me2Input(){const t=typeof szToday==='function'&&typeof GROWTH!=='undefined'?szToday():'',ready=typeof szReady==='function'&&szReady(),ls=ready?GROWTH.logs||[]:[];
  const pend=ready&&typeof grPending==='function'&&grPending(szMyGames(),ls,GROWTH.skips,t)?1:0;
  return{f:{growth:typeof NBQ_GROWTH_ON!=='undefined'&&NBQ_GROWTH_ON,rackets:typeof NBQ_RACKETS_ON!=='undefined'&&NBQ_RACKETS_ON,utr:typeof NBQ_UTR_ON!=='undefined'&&NBQ_UTR_ON,buddies:!!BUDDY.ok},
    g:{loaded:ready,pending:pend,year:ls.filter(l=>String(l.played_on||'').slice(0,4)===t.slice(0,4)).length,any:ls.length>0},
    venues:myClubIds().length,rackets:typeof rkList==='function'?(rkList()||{length:null}).length:null,buddies:{n:BUDDY.list.length,pending:bdIn().length}}}
// 名片压缩（ADR 0027 §3，P2）：头像 · 名字 · Lv · NO. · UTR 大字 · 场次/好评/连续周；点名片 = 完整球员卡，点 UTR = utOpen（UTR 开关关则不可点）
function me2Card(){const u=ME,s=stats(u.id),utr=typeof NBQ_UTR_ON!=='undefined'&&NBQ_UTR_ON;if(utr&&typeof utLoad==='function')utLoad();
  const av=stampSVG(x=>avContent(u,x),u.color,56,String(u.id)+(u.animal||'')+u.color+(u.seal_roll||0),u.avatar_kind==='animal'?sealOf(u):'bw-rd',String(u.id)+(u.animal||''));
  const k=u.utr_estimated?'自评':'正式',n=typeof utShown==='function'?utShown():f1(u.ntrp);
  return `<div class="me2-card" data-a="myCard" role="button" tabindex="0" aria-label="查看我的球员卡"><span class="me2-av">${av}</span><span class="me2-id"><b class="me2-nm">${esc(cardName(u))}</b><small>Lv${s.lv+1} ${LV[s.lv][1]} · NO. ${fmtNo(u.no)}</small><span class="me2-st"><span><b class="num">${s.played}</b>场次</span><span><b class="num">${s.kudos}</b>好评</span><span><b class="num">${s.streak}</b>连续周</span></span></span>${utr?`<button class="me2-utr" data-a="utOpen" aria-label="我的 UTR：${k} ${n}，点开更新"><small>UTR</small><b>${n}</b></button>`:''}</div>`}
