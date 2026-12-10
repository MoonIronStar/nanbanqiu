function playerCard(uid){const u=U(uid),s=stats(uid),home=(u.home_club_ids||[])[0],top=bdgTop(s);
  return `<div class="pc th-${u.card_theme||'court'}" data-card="${uid}"><svg class="court" viewBox="0 0 300 430" fill="none" stroke="#fff" stroke-width="2"><rect x="40" y="40" width="220" height="350"/><path d="M40 215h220M70 40v350M230 40v350M70 130h160M70 300h160M150 130v170"/></svg><i class="pc-light"></i><i class="pc-grain"></i>
    <div class="pc-top"><div class="pc-rt"><b>${f1(u.ntrp)}</b><span>UTR</span></div><div class="pc-lv"><b>Lv${s.lv+1}</b><span>${LV[s.lv][1]}</span></div></div>
    <div class="pc-av wdc ${u.avatar_kind==='animal'&&sealOf(u).endsWith('-g')?'glass':''}" data-ini="${esc((String(u.name||'?').trim()[0]||'?').toUpperCase())}" data-bg="${esc(u.color||'')}">${stampSVG(s=>avContent(u,s),u.color,128,String(u.id)+(u.animal||'')+u.color+(u.seal_roll||0),u.avatar_kind==='animal'?sealOf(u):'bw-rd',String(u.id)+(u.animal||''))}</div>
    <div class="pc-name">${esc(cardName(u))}</div><div class="pc-club">${home?clubLabelHTML(VEN[home].name):esc(CITY.zh)+' · 南伴球'}</div>
    <div class="pc-stats"><div><b class="num">${s.played}</b><span>场次</span></div><div><b class="num">${s.hosted}</b><span>组织</span></div><div><b class="num">${s.kudos}</b><span>好评</span></div>
      <div><b class="num">${s.streak}</b><span>连续周</span></div><div><b class="num">${s.clubs}</b><span>CLUB</span></div><div><b class="num">${s.played?Math.round(s.att*100)+'%':'—'}</b><span>赴约率</span></div></div>
    <div class="pc-foot"><span class="pc-no">NO. ${fmtNo(u.no)}</span><span class="bdg">${top.map(b=>`<i title="${b.name}">${b.mini}</i>`).join('')}</span></div><div class="pc-qrw"><div class="t"><b>扫码约我打球</b></div><div class="pc-qr"></div></div></div>`}
// 「我的」页一列渲染（ADR 0027 P1，NBQ_ME2_ON 开）：行清单全来自 meRowsModel，这里只画；名片压缩留给 P2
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
// 通知引导 → 名片上方可关闭细条（关后 7 天不再出）；设置里「提醒方式」常驻
const ME2_NR_KEY='nbq_me2_nr_x',ME2_NR_DAYS=7;
function me2NrHidden(){try{const t=+localStorage.getItem(ME2_NR_KEY);return !!t&&Date.now()-t<ME2_NR_DAYS*864e5}catch(_){return false}}
function me2Strip(){return PUSH.enabled||ENV==='wechat'||me2NrHidden()?'':`<div class="me2-strip"><button class="me2-sb" data-a="nrSet"><svg><use href="#i-bell"/></svg><span>打开通知，不错过球友消息</span></button><button class="me2-x" data-a="me2NrX" aria-label="关闭，7 天后再提醒"><svg><use href="#i-plus"/></svg></button></div>`}
function me2HTML(){const m=meRowsModel('pwa',me2Input()),row=r=>{const at=r.act?`data-act="${r.act}"`:`data-a="${r.a==='partners'?'mePartners':r.a}"`,ico=r.id==='rackets'?RK_ICO:`<svg><use href="#${ME2_IC[r.id]||'i-gear'}"/></svg>`;
    return `<button class="me2-row${r.hi?' hi':''}" ${at}><span class="me2-ico">${ico}</span><span class="me2-v"><b>${r.t}</b>${r.sub?`<small>${esc(r.sub)}</small>`:''}</span>${r.dot?'<i class="me2-dot" aria-label="有待确认"></i>':''}${r.val?`<span class="me2-val">${esc(r.val)}</span>`:''}<svg class="ch"><use href="#i-ch"/></svg></button>`};
  return `${me2Strip()}${me2Card()}<div class="me2">${m.groups.map(g=>`<div class="me2-g">${g.map(row).join('')}</div>`).join('')}</div>`}
function renderMe(){
  if(!ME){$('#meBody').innerHTML=authView({out:()=>loginCTA('登录南伴球','i-user')+commHTML()});return}
  if(typeof NBQ_ME2_ON!=='undefined'&&NBQ_ME2_ON){$('#meBody').innerHTML=me2HTML();return}
  const s=stats(ME.id),pct=s.next?Math.round((s.points-LV[s.lv][0])/(s.next[0]-LV[s.lv][0])*100):100;
  const freq={};api.mine().filter(c=>c.past&&(c.mine==='approved'||c.isHost)).forEach(c=>freq[c.venue_id]=(freq[c.venue_id]||0)+1);
  const often=Object.entries(freq).filter(([id])=>!myClubIds().includes(id)).sort((a,b)=>b[1]-a[1]).slice(0,2);
  $('#meBody').innerHTML=`<div data-a="myCard" style="cursor:pointer">${playerCard(ME.id)}</div>
  <div class="me-acts"><button data-a="custom"><svg><use href="#i-palette"/></svg>个性化</button><button data-a="saveCard" data-u="${ME.id}"><svg><use href="#i-share"/></svg>分享</button></div>
  <div class="lvbox"><div class="t"><b>${JOURNEY[s.lv].e} Lv${s.lv+1} ${LV[s.lv][1]}</b><button class="lvc-info" data-sx="lvinfo">等级说明 ›</button></div>${journeyPath(s)}<p class="jhint">${s.hint}</p></div>
  <div class="sec-t"><span>我的 Club</span><button data-a="editClubs">编辑</button></div>
  <div class="group">${myClubIds().map(id=>{const v=VEN[id];return `<div class="club"><span class="ci"><svg><use href="#i-court"/></svg></span><span class="v"><b>${esc(v.name)}</b><small>${esc(v.suburb)} · ${surfTxt(v)} · ${km(LOC,v).toFixed(1)} km</small></span><span class="pill p-green">Home</span></div>`}).join('')}
    ${often.map(([id,n])=>{const v=VEN[id];return `<div class="club"><span class="ci" style="background:#F0F2F0;color:var(--mut)"><svg><use href="#i-court"/></svg></span><span class="v"><b>${esc(v.name)}</b><small>最近打过 ${n} 次</small></span><button class="pill p-gray" data-a="addClub" data-v="${id}">+ Home</button></div>`}).join('')}
    ${!myClubIds().length&&!often.length?`<button class="club" data-a="editClubs"><span class="ci"><svg><use href="#i-plus"/></svg></span><span class="v"><b>添加我的 Club</b><small>会员 Club 可多选，主 Club 显示在球员卡上</small></span></button>`:''}</div>
  ${utSectionHTML('pwa')}
  ${rkSectionHTML('pwa')}
  ${typeof NBQ_GROWTH_ON!=='undefined'&&NBQ_GROWTH_ON?`<div class="group sz-in"><button class="li" data-a="szGo"><span class="ico" style="background:var(--g)"><svg><use href="#i-cal"/></svg></span><span class="v">我的网球手帐<small>打过的球、上过的课，写下来</small></span><svg class="ch"><use href="#i-ch"/></svg></button></div>`:''}
  ${partnersHTML()}
  <div class="sec-t">更多</div><div class="group"><button class="li" data-a="sbAlbum"><span class="ico sb"><svg><use href="#i-side"/></svg></span><span class="v">我发布的场边</span><svg class="ch"><use href="#i-ch"/></svg></button>
    <button class="li" data-a="settings"><span class="ico" style="background:#667085"><svg><use href="#i-gear"/></svg></span><span class="v">设置</span><svg class="ch"><use href="#i-ch"/></svg></button></div>
  ${PUSH.enabled||ENV==='wechat'?'':`<div class="group" style="margin-top:14px"><button class="li" data-a="nrSet"><span class="ico" style="background:#E5484D"><svg><use href="#i-bell"/></svg></span><span class="v">${a2n('通知未开启','打开通知，不错过球友消息')}</span><svg class="ch"><use href="#i-ch"/></svg></button></div>`}`;
}
// 设置子页（#134 P2）：设置收进「我的」页底部的「设置」行（顶部只留一个消息铃铛）
function settingsHTML(){return `<h3 class="sh-t">设置</h3>
  <div class="group">
    <button class="li" data-a="nrSet"><span class="ico" style="background:#E5484D"><svg><use href="#i-bell"/></svg></span><span class="v">提醒方式<small>${PUSH.enabled?'已开启':ENV==='wechat'?'微信内不可用':'未开启'}</small></span>${PUSH.enabled?'<span class="pill p-green">已开启</span>':'<svg class="ch"><use href="#i-ch"/></svg>'}</button>
    ${ENV!=='pwa'?(a2pOn()&&a2pDecide('settings').screen==='installed'?`<div class="li"><span class="ico" style="background:var(--g)"><svg><use href="#i-home"/></svg></span><span class="v">${a2n('添加到主屏幕','放到桌面')}<small>从桌面图标打开，就能收到提醒</small></span><span class="pill p-green">已添加</span></div>`:`<button class="li" data-a="${ENV==='wechat'?'wxguide':'a2hs'}"><span class="ico" style="background:var(--g)"><svg><use href="#i-home"/></svg></span><span class="v">${a2n('添加到主屏幕','放到桌面')}</span><svg class="ch"><use href="#i-ch"/></svg></button>`):''}
    <button class="li" data-em="settings"><span class="ico" style="background:#3B82F6"><svg><use href="#i-mail"/></svg></span><span class="v">邮件提醒<small>${ME.email?esc(ME.email):'默认不发'}</small></span><svg class="ch"><use href="#i-ch"/></svg></button>
    <button class="li" data-sx="gender"><span class="ico" style="background:#C2476B"><svg><use href="#i-user"/></svg></span><span class="v">性别<small>${ME.gender==='f'?'女生':ME.gender==='m'?'男生':'未填写'}</small></span><svg class="ch"><use href="#i-ch"/></svg></button>
    ${invSetHTML('li')}<button class="li" data-a="blocklist"><span class="ico" style="background:#667085"><svg><use href="#i-ban"/></svg></span><span class="v">屏蔽名单<small>${ME.blocked.size?ME.blocked.size+' 人':'暂无'}</small></span><svg class="ch"><use href="#i-ch"/></svg></button>${anPrivHTML('li')}${pvExportHTML('li')}
    <button class="li" data-a="community"><span class="ico" style="background:#07C160"><svg><use href="#i-wx"/></svg></span><span class="v">微信约球群<small>球场优惠 · 线下约局</small></span><svg class="ch"><use href="#i-ch"/></svg></button></div>
  <div class="sec-t">帮助</div><div class="group">
    <button class="li" data-a="safety"><span class="ico" style="background:var(--g)"><svg><use href="#i-shield"/></svg></span><span class="v">安全须知</span><svg class="ch"><use href="#i-ch"/></svg></button>
    <button class="li" data-a="contact"><span class="ico" style="background:#2F80ED"><svg><use href="#i-mail"/></svg></span><span class="v">联系我们 / 举报</span><svg class="ch"><use href="#i-ch"/></svg></button>
    <button class="li" data-a="logout"><span class="ico" style="background:#98A2B3"><svg><use href="#i-out"/></svg></span><span class="v">退出登录</span></button></div>
  ${pvLegalHTML()}`}
function openSettings(){if(!ME){openAuth(openSettings,'登录后才能打开设置');return}openSheet(settingsHTML(),true);if(typeof a2pRecheck==='function')a2pRecheck()}
