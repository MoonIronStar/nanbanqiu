/* ===== 带二维码的邀请图（NBQ_SHAREQR_ON，Issue #1676）：发到微信群 / 朋友圈，长按识别就能看到这一局。
 * 小红书那张「球票」照旧不带二维码（平台会限流），两张图互不影响。 ===== */
const inviteHead=c=>gClosed(c)||(c.spots<=0?'已经约满了':c.spots===1?'还差一个人':`还差 ${c.spots} 个人`);
// 大白话开着时（0604）会挂上 window.nbqLvTag；单独上线时写 UTR
const invLvTag=c=>window.nbqLvTag?window.nbqLvTag(c):'UTR '+lvl(c);
function inviteHTML(c){const url=shareURL('https://nanbanqiu.app/g/'+c.share_code,'xhs');const qr={dataURL:''};try{if(window.QRCode)qr.dataURL=qrDataUrl(url,'#123D2A')}catch(e){}   // 库没加载时 qrMatrix 只画装饰图案（扫不出）：邀请图宁可不放码
  return `<div class="inv"><div class="inv-b"><i></i><b>南伴球</b><span>${esc(CITY.zh)}网球约球</span></div>
    <div class="inv-d">${xhsDate(c.start)}</div><div class="inv-t">${hm(c.start)}</div><div class="inv-v">${esc(c.v.short)}</div>
    <div class="inv-n">${inviteHead(c)}</div><div class="inv-m">${TYPE[c.game_type]} · ${invLvTag(c)}</div>
    <div class="inv-q">${qr.dataURL?`<img src="${qr.dataURL}" alt="扫码看这一局">`:''}<p><b>长按识别</b>看这一局</p></div></div>`}
function inviteBlob(c){const t=document.createElement('div');t.style.cssText='position:fixed;left:-9999px;top:0';t.innerHTML=inviteHTML(c);document.body.appendChild(t);
  return nbqShotAtLeast1080(t.firstElementChild).finally(()=>t.remove())}
