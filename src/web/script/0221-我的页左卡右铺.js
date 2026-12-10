// 网页端「我的」页（ADR 0027 §3，P3，NBQ_ME2_ON 开）：左边只放完整球员卡（点开 = 完整球员卡，分享在里面），
// 右边一列和手机同一份行清单（0510 / 0511），点行弹窗打开。「注销账号」在设置弹层底部
function me2On(){return typeof NBQ_ME2_ON!=='undefined'&&NBQ_ME2_ON}
function me2WebHTML(){const utr=NBQ_UTR_ON;if(utr)utLoad();
  const groups=meRowsModel('web',me2Input()).groups.map(g=>g.map(r=>r.id==='rackets'&&(rkList()||[]).length?{...r,a:'me2Rk'}:r));
  if(utr)groups[0].splice(1,0,{id:'utr',a:'utOpen',t:'UTR',val:utShown()});
  return `<div class="me2w"><div class="me2w-l" data-a="myCard" role="button" tabindex="0" aria-label="查看我的球员卡">${playerCard(ME.id)}</div>
    <div class="me2">${groups.map(g=>`<div class="me2-g">${g.map(me2RowHTML).join('')}</div>`).join('')}</div></div>`}
