/* ============================== 第三方库按需加载 ==============================
 * 地图 / 二维码 / 截图三个库首页用不到，改成第一次用到才从本站 /vendor/ 取（原来写在页面里，拖慢首次打开）。
 *   nbqLib('L')：取到 → true；取不到或 15 秒没回来 → false（不抛错）。同时来几次只取一次；失败后再调就是重试。
 * 分享、复制、弹新窗要在点击的手势里完成（iOS）：打开浮层时就先取，别等点「分享」那一下才取。 */
const NBQ_LIBS={L:'/vendor/leaflet/leaflet.js',QRCode:'/vendor/qrcode.min.js',html2canvas:'/vendor/html2canvas.min.js'},NBQ_LIBP={};
function nbqLib(k){if(window[k])return Promise.resolve(true);
  return NBQ_LIBP[k]||(NBQ_LIBP[k]=new Promise(res=>{const s=document.createElement('script');let t=0;
    const end=()=>{clearTimeout(t);delete NBQ_LIBP[k];const ok=!!window[k];if(!ok)s.remove();res(ok)};
    s.src=NBQ_LIBS[k];s.onload=s.onerror=end;t=setTimeout(end,15000);document.head.appendChild(s)}))}
const nbqShotLibs=(ks=['html2canvas','QRCode'])=>Promise.all(ks.map(nbqLib)).then(r=>r.every(Boolean));   // 分享图里有二维码：少一个都不生成，免得发出扫不了的假码
function nbqLibTip(el,what,again){const b=document.createElement('button');b.type='button';b.className='lib-re';b.textContent=what+'没加载出来，点这里重试';b.onclick=e=>{e.stopPropagation();b.remove();again()};el.appendChild(b)}
// 地图：库没到时调用处先画示意图，再调这里；到了只在地图还看得见时重画（用户走开了就不动，下次进来直接是真地图）
function nbqMapLib(el,again){el._again=again;if(el._wait)return;el._wait=true;
  nbqLib('L').then(ok=>{el._wait=false;if(!el.isConnected)return;if(!ok)return nbqLibTip(el,'地图',()=>nbqMapLib(el,el._again));if(el.offsetWidth)el._again()})}
const nbqMapEl=el=>{el.classList.remove('fmap');el.textContent='';return el};   // 建真地图前清掉示意图和提示
// 独立的二维码（两端共用）
function qr(el,text){if(!el)return;el.innerHTML='';el._qr=text;
  if(window.QRCode){new QRCode(el,{text,width:156,height:156,colorDark:'#1B2620',colorLight:'#ffffff',correctLevel:QRCode.CorrectLevel.M});return}
  nbqLib('QRCode').then(ok=>{if(!el.isConnected||el._qr!==text)return;ok?qr(el,text):nbqLibTip(el,'二维码',()=>qr(el,text))})}
// 画进卡片的二维码（qrSVG）：库没到时先是占位图案，到了把页面上的占位都换成真的
const nbqQrLate=()=>{nbqLib('QRCode').then(ok=>{if(ok)document.querySelectorAll('svg[data-qrw]').forEach(s=>{s.outerHTML=qrSVG(s.dataset.qrw)})})};
