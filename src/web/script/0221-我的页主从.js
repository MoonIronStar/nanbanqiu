// 网页端「我的」页主从布局（ADR 0027 §3，P3，NBQ_ME2_ON 开）：左名片摘要 · 中行清单（不含手帐，顶栏已有）· 右就地展开
// 「场边」照旧跳到场边页的相册；其余行只换右侧内容，选中项记在 UI.meSel
const ME2W_PANE={venues:()=>meClubsCardHTML(),rackets:()=>rkSectionHTML('web'),
  buddies:()=>partnersHTML()||`<div class="card me2w-empty">还没有${NBQ_BUDDIES_ON?'球友':'常一起打的人'}，多约几场就有了。</div>`,
  settings:()=>`<div class="card">${settingsHTML()}</div>`};
function me2WebHTML(){const rows=meRowsModel('web',me2Input()).groups,ids=rows.flat().map(r=>r.id),sel=ids.includes(UI.meSel)&&ME2W_PANE[UI.meSel]?UI.meSel:'venues';
  const row=r=>{const pane=!!ME2W_PANE[r.id],on=r.id===sel,ico=r.id==='rackets'?RK_ICO:`<svg><use href="#${ME2_IC[r.id]||'i-gear'}"/></svg>`;
    return `<button class="me2-row${on?' on':''}" data-me2="${r.id}" ${pane?`data-a="me2Pick" data-v="${r.id}"${on?' aria-current="true"':''}`:`data-a="${r.a}"`}><span class="me2-ico">${ico}</span><span class="me2-v"><b>${r.t}</b>${r.sub?`<small>${esc(r.sub)}</small>`:''}</span>${r.dot?'<i class="me2-dot" aria-label="有待确认"></i>':''}${r.val?`<span class="me2-val">${esc(r.val)}</span>`:''}<svg class="ch"><use href="#i-ch"/></svg></button>`};
  return `<div class="me2w"><div class="me2w-l">${me2Card()}</div><nav class="me2w-nav" aria-label="资料与装备">${rows.map(g=>`<div class="me2-g">${g.map(row).join('')}</div>`).join('')}</nav><section class="me2w-pane" data-pane="${sel}">${ME2W_PANE[sel]()}</section></div>`}
