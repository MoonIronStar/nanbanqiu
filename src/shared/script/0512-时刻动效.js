/* ===================== 时刻动效：5 套（docs/design/美好时刻_游戏化方案.md §4.2）=====================
 * 起步 start 蹦球 · 足迹 trail 彩带 · 相遇 meet 双球相碰 · 善意 kind 升起的光点 · 贡献 give 落针涟漪。
 * 每一套都是「给定时间 t 画一帧」的纯函数（逐帧可定格、可测），只用一张 canvas，粒子 ≤ 60，不引第三方库，没有声音。
 *   nbqFx.play(主题, 容器, {size, n}) → {stop}   size = 量级 1–4（足迹用），n = 几位球友（善意用）/ 第几场（足迹用）
 *   nbqFx.frame(主题, ctx, t秒, w, h, {size, n})     画任意一帧
 * 减少动态效果 / 页面不可见：直接给最终画面。原型页 docs/design/原型_时刻动效.html 嵌的是这同一份代码。 */
const nbqFx=(()=>{
  const C={lime:'#C6EA3D',mint:'#9BE3BF',white:'#FFFFFF',clay:'#E8895A',warm:'#FFF4C8',green:'#22966A',line:'rgba(255,255,255,.34)'};
  const DUR={start:2.6,trail:3.2,meet:2.8,kind:4.2,give:3};
  const rnd=s=>()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t^=t+Math.imul(t^t>>>7,61|t);return((t^t>>>14)>>>0)/4294967296};
  const clamp=v=>v<0?0:v>1?1:v,ease=v=>1-Math.pow(1-clamp(v),3),inOut=v=>(v=clamp(v))<.5?4*v*v*v:1-Math.pow(-2*v+2,3)/2;
  const dot=(c,x,y,r,f,a=1)=>{if(r<=0||a<=0)return;c.globalAlpha=clamp(a);c.fillStyle=f;c.beginPath();c.arc(x,y,r,0,7);c.fill();c.globalAlpha=1};
  const ball=(c,x,y,r,sx=1,sy=1,f=C.lime)=>{c.save();c.translate(x,y);c.scale(sx,sy);dot(c,0,0,r,f);c.strokeStyle='rgba(255,255,255,.85)';c.lineWidth=r*.13;c.lineCap='round';
    c.beginPath();c.arc(-r*1.25,0,r,-.85,.85);c.stroke();c.beginPath();c.arc(r*1.25,0,r,2.29,3.99);c.stroke();c.restore()};
  const path=(c,pts,p,w,f)=>{if(p<=0)return;const L=[];let all=0;for(let i=1;i<pts.length;i++){const d=Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]);L.push(d);all+=d}
    let left=all*clamp(p);c.strokeStyle=f;c.lineWidth=w;c.lineCap='round';c.beginPath();c.moveTo(pts[0][0],pts[0][1]);
    for(let i=1;i<pts.length&&left>0;i++){const k=Math.min(1,left/(L[i-1]||1));c.lineTo(pts[i-1][0]+(pts[i][0]-pts[i-1][0])*k,pts[i-1][1]+(pts[i][1]-pts[i-1][1])*k);left-=L[i-1]}c.stroke()};
  // 球场线（俯视半场），p = 画出进度
  const court=(c,w,h,p,a=1)=>{const x0=w*.12,x1=w*.88,y0=h*.56,y1=h*.92,m=(x0+x1)/2;c.globalAlpha=a;
    path(c,[[x0,y0],[x1,y0],[x1,y1],[x0,y1],[x0,y0]],p,2,C.line);path(c,[[x0,(y0+y1)/2],[x1,(y0+y1)/2]],p*1.4-.3,2,C.line);path(c,[[m,y0],[m,(y0+y1)/2]],p*1.6-.6,2,C.line);c.globalAlpha=1};
  const draw={
    // 蹦球：三下越跳越低，落稳后球场线亮起
    start(c,t,w,h){const r=Math.min(w,h)*.075,floor=h*.74-r,seg=[[0,.55,floor*.92,true],[.55,.5,floor*.42,false],[1.05,.36,floor*.16,false],[1.41,.24,floor*.05,false]];
      let y=floor,x=w*(.3+.2*ease(t/1.65)),sq=0;
      for(const[t0,d,hh,drop]of seg)if(t>=t0&&t<t0+d){const k=(t-t0)/d;y=drop?floor-hh*(1-k*k):floor-hh*4*k*(1-k)}
      for(const t0 of[.55,1.05,1.41,1.65]){const k=(t-t0+.05)/.12;if(k>0&&k<1)sq=Math.sin(k*Math.PI)*(t0<1?.22:.1)}
      court(c,w,h,ease((t-1.55)/.9));dot(c,x,h*.74,r*(1.1-.5*clamp((floor-y)/floor)),'#000',.22);ball(c,x,y+r*sq,r,1+sq,1-sq)},
    // 彩带：量级 1 一小束 · 2 现版 · 3 左右两阵 · 4 球场线先画出、彩带落满
    trail(c,t,w,h,o){const size=Math.max(1,Math.min(4,o.size||2)),n=[0,9,16,36,60][size],R=rnd(7),col=[C.lime,C.white,C.mint],wait=size===4?.8:0;
      if(size===4)court(c,w,h,ease(t/.9));
      for(let i=0;i<n;i++){const a=R(),b=R(),d=R(),e=R(),side=size===3?(i%2?1:-1):0,t1=t-wait-d*(size===4?1.1:.45);if(t1<0)continue;
        let x,y;if(side){const k=t1;x=w/2+side*(w*.52)-side*k*w*(.22+.28*a);y=h*.5-k*h*(.45+.35*b)+k*k*h*.34}
        else{x=w*(size===1?.3+.4*a:a)+Math.sin(t1*3+e*7)*10;y=-14+t1*h*(.34+.22*b)}
        if(y>h+10&&!(i%4===0&&t1>1.9))continue;const rest=i%4===0,stay=rest&&t1>1.9;if(stay){x=w*(.08+.84*a);y=h*(.84+.12*b)}
        c.save();c.translate(x,y);c.rotate(e*6+(stay?0:t1*(a-.5)*9));c.globalAlpha=stay?clamp((t1-1.9)/.5)*.7:clamp(1-(t1-1.9)/.7);c.fillStyle=col[i%3];c.fillRect(-3,-6,6,12*(.35+.65*Math.abs(Math.cos(t1*5+a*6))));c.restore()}c.globalAlpha=1;
      // 彩带落下后画面中间不能空着：有场次就亮出数字，没有就落一颗球
      const m=ease((t-1.7)/.7);if(m<=0)return;const s=Math.min(w,h);
      if(o.n){c.globalAlpha=m;c.fillStyle=C.lime;c.font=`900 ${Math.round(s*.42*(.85+.15*m))}px system-ui,sans-serif`;c.textAlign='center';c.textBaseline='middle';c.fillText(String(o.n),w/2,h*.46);c.globalAlpha=1}
      else{c.globalAlpha=m;dot(c,w/2,h*.62,s*.1*m,'#000',.2*m);ball(c,w/2,h*.46-(1-m)*h*.3,s*.12);c.globalAlpha=1}},
    // 双球相碰：两侧抛来轻轻一碰，两道弧线交成结，两个头像靠在一起
    meet(c,t,w,h){const r=Math.min(w,h)*.07,cx=w/2,cy=h*.46,k=inOut(t/1.15),back=ease((t-1.15)/.5);
      for(const s of[-1,1]){const sx=cx+s*w*.46,sy=h*.2,qx=cx+s*w*.16,qy=h*.04,pts=[];
        for(let i=0;i<=24;i++){const u=k*i/24;pts.push([(1-u)*(1-u)*sx+2*(1-u)*u*qx+u*u*(cx+s*r),(1-u)*(1-u)*sy+2*(1-u)*u*qy+u*u*cy])}
        path(c,pts,1,2.5,s<0?'rgba(198,234,61,.55)':'rgba(232,137,90,.6)');const end=pts[pts.length-1];
        ball(c,end[0]+s*Math.sin(back*Math.PI)*r*.8,end[1],r,1,1,s<0?C.lime:C.clay)}
      const flash=(t-1.15)/.6;if(flash>0&&flash<1){c.strokeStyle=C.warm;c.lineWidth=2;c.globalAlpha=1-flash;c.beginPath();c.arc(cx,cy,r*.6+flash*r*3,0,7);c.stroke();c.globalAlpha=1}
      const m=ease((t-1.6)/.7);if(m>0){const R=r*1.15,gap=R*(1.9-1.0*m);for(const s of[-1,1]){dot(c,cx+s*gap*.82,h*.74,R,s<0?C.lime:C.clay,m);dot(c,cx+s*gap*.82,h*.74,R*.82,'#0F4A35',m)}
        path(c,[[cx,cy+r],[cx,h*.74-R]],m,2,C.line)}},
    // 升起的光点：几位球友就几颗，慢慢升起、停住、轻轻呼吸
    kind(c,t,w,h,o){const n=Math.max(1,Math.min(30,o.n||1)),R=rnd(11);
      for(let i=0;i<n;i++){const a=R(),b=R(),d=R(),x=w*(n===1?.5:.14+.72*((i+.5)/n))+(a-.5)*w*.06,y1=h*(.3+.3*b),k=ease((t-d*1.1)/2.4);if(k<=0)continue;
        const y=h*1.04+(y1-h*1.04)*k+Math.sin(t*1.3+i)*3*k,r=Math.max(3,Math.min(w,h)*(n>12?.014:.022)),br=.85+.15*Math.sin(t*2+i*1.7);
        const g=c.createRadialGradient(x,y,0,x,y,r*4.5);g.addColorStop(0,'rgba(255,244,200,.55)');g.addColorStop(1,'rgba(255,244,200,0)');c.globalAlpha=k*br;c.fillStyle=g;c.beginPath();c.arc(x,y,r*4.5,0,7);c.fill();c.globalAlpha=1;dot(c,x,y,r,C.warm,k*br)}},
    // 落针涟漪：地图上落下一枚针，一圈圈扩开，附近亮起
    give(c,t,w,h){const cx=w/2,cy=h*.6,s=Math.min(w,h),R=rnd(5);
      c.strokeStyle='rgba(255,255,255,.09)';c.lineWidth=7;for(const[a,b,d,e]of[[0,.42,1,.55],[0,.8,1,.66],[.22,0,.34,1],[.74,0,.62,1]]){c.beginPath();c.moveTo(a*w,b*h);c.lineTo(d*w,e*h);c.stroke()}
      for(let i=0;i<3;i++){const k=(t-.6-i*.38)/1.3;if(k>0&&k<1){c.strokeStyle=C.lime;c.lineWidth=2.5*(1-k);c.globalAlpha=.8*(1-k);c.beginPath();c.ellipse(cx,cy,k*s*.46,k*s*.26,0,0,7);c.stroke();c.globalAlpha=1}}
      for(let i=0;i<7;i++){const an=R()*6.283,rr=.2+R()*.24,x=cx+Math.cos(an)*s*rr,y=cy+Math.sin(an)*s*rr*.56,k=ease((t-.9-rr*2)/.4);dot(c,x,y,3+2*k,k>0?C.mint:'rgba(255,255,255,.22)',k>0?.4+.6*k:1)}
      const k=clamp(t/.55),land=(t-.55)/.25,bounce=land>0&&land<1?Math.sin(land*Math.PI)*s*.03:0,y=cy-(1-k*k)*h*.62-bounce,r=s*.055;
      dot(c,cx,cy,r*.5*(.4+.6*k),'#000',.28);c.fillStyle=C.lime;c.beginPath();c.moveTo(cx,y);c.quadraticCurveTo(cx-r*1.35,y-r*1.5,cx-r,y-r*2.3);c.arc(cx,y-r*2.3,r,Math.PI,0);c.quadraticCurveTo(cx+r*1.35,y-r*1.5,cx,y);c.fill();dot(c,cx,y-r*2.3,r*.4,'#0F4A35')}};
  const frame=(theme,c,t,w,h,o)=>{c.clearRect(0,0,w,h);(draw[theme]||draw.trail)(c,t,w,h,o||{})};
  const still=()=>!!window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function play(theme,host,o={}){const cv=document.createElement('canvas');cv.className='nbqfx';cv.setAttribute('aria-hidden','true');host.prepend(cv);
    const w=host.clientWidth||320,h=host.clientHeight||320,dpr=Math.min(2,window.devicePixelRatio||1),c=cv.getContext('2d');cv.width=w*dpr;cv.height=h*dpr;cv.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';c.setTransform(dpr,0,0,dpr,0,0);
    const dur=(DUR[theme]||3)*(window.NBQ_FX_SPEED===0?0:1),end=()=>frame(theme,c,DUR[theme]||3,w,h,o);let raf=0,t0=null,done=false;
    const stop=()=>{done=true;cancelAnimationFrame(raf);cv.remove()};
    if(!dur||still()||document.visibilityState==='hidden')end();
    else{const step=now=>{if(done||!cv.isConnected)return;if(t0===null)t0=now;const t=(now-t0)/1000;if(t>=dur){end();return}frame(theme,c,t,w,h,o);raf=requestAnimationFrame(step)};raf=requestAnimationFrame(step)}
    return{stop,canvas:cv}}
  return{play,frame,DUR,themes:Object.keys(draw)}})();
