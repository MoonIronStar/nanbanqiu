/* ===== 带二维码的邀请图（NBQ_SHAREQR_ON，Issue #1676）：发到微信群 / 朋友圈，长按识别就能看到这一局。
 * 小红书那张「球票」照旧不带二维码（平台会限流），两张图互不影响。 ===== */
const inviteHead=c=>gClosed(c)||(c.spots<=0?'已经约满了':c.spots===1?'还差一个人':`还差 ${c.spots} 个人`);
function inviteHTML(c){const url=shareURL('https://nanbanqiu.app/g/'+c.share_code,'xhs');let q='';try{q=qrDataUrl(url,'#123D2A')}catch(e){}
  return `<div class="inv"><div class="inv-b"><i></i><b>南伴球</b><span>${esc(CITY.zh)}网球约球</span></div>
    <div class="inv-d">${xhsDate(c.start)}</div><div class="inv-t">${hm(c.start)}</div><div class="inv-v">${esc(c.v.short)}</div>
    <div class="inv-n">${inviteHead(c)}</div><div class="inv-m">${TYPE[c.game_type]} · ${typeof lvTag==='function'?lvTag(c):'UTR '+lvl(c)}</div>
    <div class="inv-q">${q?`<img src="${q}" alt="扫码看这一局">`:''}<p><b>长按识别</b>看这一局</p></div></div>`}
function inviteBlob(c){const t=document.createElement('div');t.style.cssText='position:fixed;left:-9999px;top:0';t.innerHTML=inviteHTML(c);document.body.appendChild(t);
  return nbqShotAtLeast1080(t.firstElementChild).finally(()=>t.remove())}
