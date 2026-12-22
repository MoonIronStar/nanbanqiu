/* 场边照片文字移到图下（Issue #1676 · 功能 4 · 开关 NBQ_SBBELOW_ON）：列表里带图的卡片，照片完整露出，文字排在下面（原来压在照片上、加深色渐变）。
 * 只往场边的 shadow root 补一段样式；开关关 = 不补。大图查看、分享图不变。 */
const SB_BELOW_CSS=`
.ln.pc,.ln.pc.pt,.ln.pc.lnar,.desk .ln.pc,.desk .ln.pc.pt,.desk .ln.pc.lnar,.desk .home .ln.pc.pt{display:block;aspect-ratio:auto;height:auto;min-height:0;color:var(--ink);background:var(--sf)}
.pc .bg{position:relative;inset:auto;z-index:0;width:100%;aspect-ratio:var(--ar,1.35)}
.pc.pt .bg{aspect-ratio:4/5}
.pc .bg::after,.ln.pc .bg:has(.tn.am)::after{display:none}
.pc .bd{width:100%;padding:12px 16px 13px}
.pc .tx{color:var(--ink);text-shadow:none}
.pc .tx>.bb{background:rgba(27,38,32,.07);-webkit-backdrop-filter:none;backdrop-filter:none}
.pc .m,.pc .cnt svg,.pc .ball svg,.pc .ball .odo,.pc .ball:hover svg{color:var(--mut)}
.pc .rp{color:var(--ink2);border-left-color:var(--hair)}.pc .rp b,.pc .un{color:var(--ink)}.pc .rp em,.pc .pl.mc{color:var(--acc)}
.pc .ball.on svg,.pc .ball.on .odo{color:var(--acc)}
`;
function sbBelowStyle(host){const r=host&&host.shadowRoot;if(!NBQ_SBBELOW_ON||!r||r.querySelector('style[data-sbbelow]'))return;
  const s=document.createElement('style');s.setAttribute('data-sbbelow','');s.textContent=SB_BELOW_CSS;r.appendChild(s)}
