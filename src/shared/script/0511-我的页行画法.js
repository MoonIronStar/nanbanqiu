// 「我的」页重排两端共用：行图标、行数据输入、一行的画法（ADR 0027）
const ME2_IC={growth:'i-cal',venues:'i-court',buddies:'i-user',partners:'i-user',album:'i-side',settings:'i-gear'};
function me2Input(){const t=typeof szToday==='function'&&typeof GROWTH!=='undefined'?szToday():'',ready=typeof szReady==='function'&&szReady(),ls=ready?GROWTH.logs||[]:[];
  const pend=ready&&typeof grPending==='function'&&grPending(szMyGames(),ls,GROWTH.skips,t)?1:0;
  return{f:{growth:typeof NBQ_GROWTH_ON!=='undefined'&&NBQ_GROWTH_ON,rackets:typeof NBQ_RACKETS_ON!=='undefined'&&NBQ_RACKETS_ON,utr:typeof NBQ_UTR_ON!=='undefined'&&NBQ_UTR_ON,buddies:!!BUDDY.ok},
    g:{loaded:ready,pending:pend,year:ls.filter(l=>String(l.played_on||'').slice(0,4)===t.slice(0,4)).length,any:ls.length>0},
    venues:myClubIds().length,rackets:typeof rkList==='function'?(rkList()||{length:null}).length:null,buddies:{n:BUDDY.ok?bdAll().length:BUDDY.list.length,pending:bdIn().length}}}
function me2RowHTML(r){if(r.id==='rackets'&&(rkList()||[]).length)r={...r,a:'me2Rk'};   // 已有球拍：先列出全部（最多 3 把），改 / 加都在列表里
const at=r.act?`data-act="${r.act}"`:`data-a="${r.a==='partners'?'mePartners':r.a}"`,ico=r.id==='rackets'?RK_ICO:r.id==='utr'?UT_ICO:`<svg><use href="#${ME2_IC[r.id]||'i-gear'}"/></svg>`;
    return `<button class="me2-row${r.hi?' hi':''}" ${at}><span class="me2-ico">${ico}</span><span class="me2-v"><b>${r.t}</b>${r.sub?`<small>${esc(r.sub)}</small>`:''}</span>${r.dot?'<i class="me2-dot" aria-label="有待确认"></i>':''}${r.val?`<span class="me2-val">${esc(r.val)}</span>`:''}<svg class="ch"><use href="#i-ch"/></svg></button>`}
