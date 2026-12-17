// 一月看球手机外壳：整屏二级页盖住底栏；入口是「发现」页顶部一条（底栏 5 格已满，方案 D9）
// 直接打开看球链接：这次不弹位置授权，免得盖住（位置状态启动时才建好，所以在路由这一步记）
{const _r=anRoute;anRoute=function(){if(NBQ_AO_ON&&aoAt())LOC.asked=true;return _r.apply(this,arguments)}}
// 弹层：手机底部弹层。onClose = 用户自己关（点背景 / ×）时先退地址那一层（UI.sheetBack 接管关闭）
function aoSheet(h,onClose){openSheet('<div class="ao-sheet">'+h+'</div>');$('#sheet .grab').style.visibility='hidden';   /* 原型 v36：看球弹层不画拖动条，下拉关闭照旧 */UI.sheetBack=onClose}
function aoSheetClose(){UI.sheetBack=null;closeSheet()}
// 网球：32 视口、半径 15；两条细缝线（1.3）从球边弯进来、用球形裁切不出界，左上一点高光
const AO_BALL='<span class="ao-ball" aria-hidden="true"><i><u><svg viewBox="0 0 32 32"><defs><radialGradient id="aoBg" cx=".34" cy=".28" r=".85"><stop offset="0" stop-color="#f4ff8a"/><stop offset=".5" stop-color="#d4f13a"/><stop offset="1" stop-color="#9fc21c"/></radialGradient></defs><circle cx="16" cy="16" r="15" fill="url(#aoBg)"/><clipPath id="aoBc"><circle cx="16" cy="16" r="15"/></clipPath><g clip-path="url(#aoBc)" fill="none" stroke="#fff" stroke-width="1.3" opacity=".92"><path d="M4.4 3.2L5.96 4.86C13.5 11 13.5 21 5.96 27.14L4.4 28.8"/><path d="M27.6 3.2L26.04 4.86C18.5 11 18.5 21 26.04 27.14L27.6 28.8"/></g><ellipse cx="11" cy="8.5" rx="4" ry="2.3" fill="#fff" opacity=".35" transform="rotate(-35 11 8.5)"/></svg></u></i></span><span class="ao-bsh"></span><i class="ao-brp"></i>';
/* 球的物理（照 0502 开机引导）：自由落体 + 三次弹跳（恢复系数 .6，弹高 22→8→3px）+ 水平连续减速到停 + 触地挤压递减 + 随滚动自转 + 影子随高度；每 15ms 采样，各层 WAAPI 线性播放。
   落稳停 130ms 后球升 14px 缩到 .3 化开，数字浮出（过冲 3.5%）+ 一圈波纹 + 呼吸一次；落幕：球继续向左滚到字旁停住，字晚 2s 淡入。关动效 / 没有 WAAPI 直接是最终画面。 */
function aoBallPlay(n){const g=n.querySelector('.ao-nb');if(!g||!g.animate||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
  const q=x=>g.querySelector(x),B=q('b'),over=n.classList.contains('over'),H0=56,T0=410,HP=[22.4,8.1,2.9],SQ=[.14,.09,.04],LD=[T0];HP.forEach(h=>LD.push(LD[LD.length-1]+2*T0*Math.sqrt(h/H0)));
  const T=over?2600:1550,SW=over?0:420,E=T+SW,D=100,XE=over?-38:0,lp=(a,b,u)=>a+(b-a)*u,ez=u=>u<.5?2*u*u:1-Math.pow(-2*u+2,2)/2,
   xA=t=>XE+(26-XE)*Math.pow(Math.max(0,1-t/T),2),
   hA=t=>{if(t>=LD[3])return 0;if(t<LD[0]){const s=t/LD[0];return H0*(1-s*s)}for(let i=0;i<3;i++)if(t<LD[i+1]){const s=(t-LD[i])/(LD[i+1]-LD[i]);return 4*HP[i]*s*(1-s)}return 0},
   sq=t=>{for(let i=0;i<3;i++){const L=LD[i],a=SQ[i],P=[[L-30,1,1],[L,1+a,1-a*1.15],[L+80,1-a*.2,1+a*.25],[L+160,1,1]];if(t>=P[0][0]&&t<=P[3][0])for(let j=0;j<3;j++)if(t<=P[j+1][0]){const u=(t-P[j][0])/(P[j+1][0]-P[j][0]);return[lp(P[j][1],P[j+1][1],u),lp(P[j][2],P[j+1][2],u)]}}return[1,1]},
   sw=t=>t<T+130?0:Math.min(1,(t-T-130)/(SW-130)),ts=[];
  for(let t=0;t<E;t+=15)ts.push(t);ts.push(E);LD.forEach(l=>ts.push(l-1,l,l+1));
  const S=[...new Set(ts)].filter(t=>t<=E).sort((a,b)=>a-b),A=(e,f,d)=>e.animate(f.map(k=>({easing:'linear',...k})),{duration:E,delay:d||D,fill:'both'});
  A(q('.ao-ball'),S.map(t=>({offset:t/E,transform:'translateX('+xA(t).toFixed(2)+'px)',opacity:t<70?t/70:SW?1-Math.max(0,ez(sw(t))-.45)/.55:1})));
  A(q('.ao-ball i'),S.map(t=>{const e=ez(sw(t));return{offset:t/E,transform:'translateY('+(-hA(t)-14*e).toFixed(2)+'px) scale('+(1-.7*e).toFixed(3)+')'}}));
  A(q('.ao-ball u'),S.map(t=>{const[a,b]=sq(t);return{offset:t/E,transform:'scale('+a.toFixed(3)+','+b.toFixed(3)+')'}}));
  A(q('.ao-ball svg'),S.map(t=>({offset:t/E,transform:'rotate('+(25-(26-xA(t))*6).toFixed(1)+'deg)'})));
  A(q('.ao-bsh'),S.map(t=>{const p=Math.min(1,hA(t)/30),e=ez(sw(t));return{offset:t/E,transform:'translateX('+xA(t).toFixed(2)+'px) scale('+((1-.5*p)*(1-.6*e)).toFixed(3)+')',opacity:t<70?0:+(.34*(1-.55*p)*(1-e)).toFixed(3)}}));
  if(over)B.animate([{opacity:0,offset:0},{opacity:1,offset:1}],{duration:1000,delay:2000+D,easing:'ease-out',fill:'backwards'});   // 落幕：字晚到
  else{const d=D+T+250;   // 关键帧都显式写 opacity（没写的帧会被前后帧线性插值）
   B.animate([{opacity:0,transform:'scale(.8)',offset:0},{opacity:1,transform:'scale(1.035)',offset:.55},{opacity:1,transform:'scale(1)',offset:1}],{duration:750,delay:d,easing:'cubic-bezier(.16,1,.3,1)',fill:'both'});
   B.animate([{transform:'scale(1)'},{transform:'scale(1.035)',textShadow:'0 0 14px rgba(198,234,61,.45)'},{transform:'scale(1)'}],{duration:2800,delay:d+1100,easing:'ease-in-out'});
   q('.ao-brp').animate([{opacity:.4,transform:'scale(.45)'},{opacity:0,transform:'scale(2.1)'}],{duration:900,delay:d,easing:'cubic-bezier(.2,.7,.3,1)',fill:'both'})}}
aoStart($('#dev'),'i-back',()=>{$('#introHost').insertAdjacentHTML('beforebegin',
  (i=>'<button class="ao-entry" data-ao="open"><span class="ao-em"><b>一起看澳网</b><small>'+i.sub+'</small></span><span class="ao-n '+i.k+'"><span class="ao-nu">'+i.unit+'</span><span class="ao-nb"><b>'+i.big+'</b>'+AO_BALL+'</span></span></button>')(aoEntryInfo(Date.now())));
  aoBallPlay($('.ao-entry .ao-n'))});
