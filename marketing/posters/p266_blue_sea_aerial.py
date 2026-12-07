from lib import SERIF, SANS

META = dict(
    id=266, slug='blue-sea-aerial', title='周末去看海', lines=['周末去看海', '海就在三号场'],
    style=['俯拍', '极简', '蓝色球场'], tone='亮色', demo=True,
    concept='清晨俯拍一片空旷的蓝色硬地：浅蓝外场包着深蓝场地，像从高处看海；低角度阳光把两个小人、球网和半空的球拉出长影，角上一棵树投下斑驳光斑。海的平静辽阔从球场本身来，不画真的海。',
    use='品牌宣传 / 小红书封面：周末约球、蓝色硬地场',
)

# 画面由页面内的脚本按固定随机种子生成（与定稿一致），build.py 用浏览器渲染时会执行。
HTML = r'''<!DOCTYPE html>
<html><head><meta charset="utf-8">
<style>html,body{margin:0}svg{display:block}
.serif{font-family:__SERIF__}
.sans{font-family:__SANS__}</style></head><body>
<svg id="p" xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350">
<defs>
  <linearGradient id="light" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#ffe9c4" stop-opacity="0.30"/>
    <stop offset="0.45" stop-color="#fff1d8" stop-opacity="0.04"/>
    <stop offset="1" stop-color="#0a2360" stop-opacity="0.30"/>
  </linearGradient>
  <filter id="depth" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency="0.0035 0.006" numOctaves="3" seed="11"/>
    <feColorMatrix values="0 0 0 0 0.05  0 0 0 0 0.16  0 0 0 0 0.42  0 0 0 0.55 -0.22"/>
  </filter>
  <filter id="grain" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="3"/>
    <feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.07 0"/>
  </filter>
  <filter id="b2" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2"/></filter>
  <filter id="b5" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5"/></filter>
  <filter id="b12" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="12"/></filter>
  <linearGradient id="grass" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#1d6d50"/><stop offset="1" stop-color="#11503b"/>
  </linearGradient>
  <radialGradient id="ballGlow"><stop offset="0" stop-color="#efff9a" stop-opacity="0.5"/><stop offset="1" stop-color="#efff9a" stop-opacity="0"/></radialGradient>
  <clipPath id="surf"><rect x="0" y="0" width="1080" height="1236"/></clipPath>
</defs>
<!-- surround (lighter blue) and court (deep blue) -->
<rect width="1080" height="1350" fill="#3f80cc"/>
<g id="court"></g>
<rect width="1080" height="1236" filter="url(#depth)"/>
<g id="lines"></g>
<g id="shadows" clip-path="url(#surf)"></g>
<g id="things"></g>
<g id="dapple" clip-path="url(#surf)"></g>
<rect width="1080" height="1236" fill="url(#light)"/>
<!-- fence & grass -->
<rect x="0" y="1236" width="1080" height="114" fill="url(#grass)"/>
<rect x="0" y="1236" width="1080" height="16" fill="#0c3a2b" opacity="0.35" filter="url(#b5)"/>
<g id="fence"></g>
<rect width="1080" height="1350" filter="url(#grain)"/>
<g id="type"></g>
</svg>
<script>
const NS='http://www.w3.org/2000/svg';
function rng(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const R=rng(77);
const el=(t,a,p)=>{const e=document.createElementNS(NS,t);for(const k in a)e.setAttribute(k,a[k]);p&&p.appendChild(e);return e};
const $=i=>document.getElementById(i);
const S=46, CX=520, TOP=58;           // 46 px per metre, top-down
const X=m=>CX+m*S, Y=m=>TOP+m*S;      // m along length from far baseline
const DX=5.485, SX=4.115, LEN=23.77, NET=LEN/2;
/* sun low from the upper-left (morning): shadows fall to lower-right */
const SH=[1.25,1.6]; // shadow direction per metre of height (x,y), ~ elevation 25°

/* court */
el('rect',{x:X(-DX),y:Y(0),width:2*DX*S,height:LEN*S,fill:'#2152a8'},$('court'));
/* lines */
const W5=0.05*S, W10=0.1*S, LC='#f5f8fc', L=$('lines');
const v=(x,y1,y2,w)=>el('rect',{x:X(x)-w/2,y:Y(y1),width:w,height:(y2-y1)*S,fill:LC},L);
const h=(y,x1,x2,w)=>el('rect',{x:X(x1),y:Y(y)-w/2,width:(x2-x1)*S,height:w,fill:LC},L);
v(-DX,0,LEN,W5); v(DX,0,LEN,W5); v(-SX,0,LEN,W5); v(SX,0,LEN,W5);
h(0,-DX,DX,W10); h(LEN,-DX,DX,W10);
h(NET-6.4,-SX,SX,W5); h(NET+6.4,-SX,SX,W5);
v(0,NET-6.4,NET+6.4,W5);
v(0,0,0.15,W5); v(0,LEN-0.15,LEN,W5);

/* net + its long morning shadow */
const nh=1.07, sh=$('shadows'), th=$('things');
const nxl=X(-DX-0.914), nxr=X(DX+0.914), ny=Y(NET);
el('polygon',{points:`${nxl},${ny} ${nxr},${ny} ${nxr+SH[0]*0.914*S},${ny+SH[1]*0.914*S} ${nxl+SH[0]*0.914*S},${ny+SH[1]*0.914*S}`,fill:'#0d2c6e',opacity:0.2,filter:'url(#b2)'},sh);
for(let i=0;i<46;i++){const x=nxl+(nxr-nxl)*i/46+SH[0]*0.5*S;el('line',{x1:x-SH[0]*0.45*S,y1:ny+2,x2:x+SH[0]*0.45*S,y2:ny+SH[1]*0.914*S-2,stroke:'#0f3277',opacity:0.10,'stroke-width':0.8},sh);}
el('rect',{x:nxl,y:ny-1.5,width:nxr-nxl,height:3,fill:'#0f2a5c',opacity:0.85},th);
el('rect',{x:nxl,y:ny-1.5,width:nxr-nxl,height:1.6,fill:'#ffffff',opacity:0.95},th);
for(const x of [nxl,nxr]){el('circle',{cx:x,cy:ny,r:3.6,fill:'#22324a'},th);
  el('line',{x1:x,y1:ny,x2:x+SH[0]*nh*S,y2:ny+SH[1]*nh*S,stroke:'#123a86','stroke-width':4,opacity:0.32,'stroke-linecap':'round'},sh);}

/* players, seen from above, with long soft shadows */
function player(mx,my,cap,shirt,face){
  const x=X(mx),y=Y(my), L=1.75;
  const ex=x+SH[0]*L*S, ey=y+SH[1]*L*S;
  el('path',{d:`M${x-8},${y+3} L${ex-6},${ey+2} Q${ex+2},${ey+10} ${ex+8},${ey-1} L${x+8},${y-3} Z`,fill:'#0c2a6a',opacity:0.34,filter:'url(#b2)'},sh);
  const g=el('g',{transform:`translate(${x} ${y}) rotate(${face}) scale(1.25)`},th);
  el('ellipse',{cx:0,cy:0,rx:11.5,ry:6.2,fill:shirt},g);     // shoulders
  el('ellipse',{cx:-11,cy:3.5,rx:3,ry:2.4,fill:'#efcfae'},g); // hands
  el('ellipse',{cx:11,cy:3.5,rx:3,ry:2.4,fill:'#efcfae'},g);
  el('circle',{cx:0,cy:0,r:5.6,fill:cap},g);                  // cap
  el('ellipse',{cx:0,cy:5.6,rx:4.2,ry:2.2,fill:cap,opacity:0.9},g); // visor
}
player(1.6,LEN-0.6,'#f7f4ec','#ffffff',0);
player(-1.3,1.0,'#176b4d','#fbfaf6',180);

/* the ball, in flight: ball and its shadow apart */
const bx=X(0.9), by=Y(NET+3.2), bH=1.1;
el('ellipse',{cx:bx+SH[0]*bH*S,cy:by+SH[1]*bH*S,rx:5,ry:4,fill:'#0a2462',opacity:0.55,filter:'url(#b2)'},sh);
el('circle',{cx:bx,cy:by,r:26,fill:'url(#ballGlow)'},th);
el('circle',{cx:bx,cy:by,r:6.2,fill:'#dff35c'},th);
el('path',{d:`M${bx-5},${by-3.4} q3.8,3.4 0,6.8 M${bx+5},${by-3.4} q-3.8,3.4 0,6.8`,stroke:'#f7ffd8','stroke-width':0.9,fill:'none'},th);

/* a tree just in the corner, seen from above, and its dappled shade */
const dp=$('dapple');
const crown=(x,y)=>Math.min(Math.hypot((x+40)/330,(y+60)/300),Math.hypot((x-250)/180,(y+40)/150),Math.hypot((x+30)/170,(y-250)/150));
const shadeOff=[150,190];
const dg=el('g',{opacity:0.42,filter:'url(#b2)'},dp);
for(let i=0;i<2600;i++){const x=-80+R()*700,y=-80+R()*640;const d=crown(x-shadeOff[0],y-shadeOff[1]);
  if(d>1.02||R()<Math.pow(d,2)*0.9)continue;const r=7+R()*15;
  el('ellipse',{cx:x,cy:y,rx:r,ry:r*(0.55+R()*0.4),transform:`rotate(${(R()*180)|0} ${x.toFixed(1)} ${y.toFixed(1)})`,fill:'#0a2565'},dg);}
for(let i=0;i<220;i++){const x=-40+R()*640,y=-40+R()*600;const d=crown(x-shadeOff[0],y-shadeOff[1]);
  if(d>0.9||d<0.15)continue;const r=1.6+R()*4.2;
  el('ellipse',{cx:x,cy:y,rx:r*1.2,ry:r,fill:R()<0.5?'#fff3d4':'#ffe1a2',opacity:(0.45+R()*0.45).toFixed(2),filter:'url(#b2)'},dp);
  if(R()<0.3)el('circle',{cx:x,cy:y,r:0.8+R()*1.2,fill:'#fffbee',opacity:0.95},dp);}
/* the crown itself: lit from the upper-left */
const cg=el('g',{},dp);
el('path',{d:'M-60,-60 L420,-60 C 430,40 360,120 260,140 C 220,260 150,330 40,330 C -20,330 -60,300 -60,280 Z',fill:'#0e5139',opacity:0.0},cg);
const greens=['#0e5139','#176b4d','#1f7a55','#2f8a6e','#3fa474','#4db27f','#6cc597','#8ed9b0'];
const blobs=[];for(let i=0;i<900;i++){const x=-80+R()*560,y=-80+R()*480;if(crown(x,y)<0.97)blobs.push([x,y]);}
// dark under-layer
for(const [x,y] of blobs)el('circle',{cx:x+6,cy:y+8,r:22+R()*10,fill:'#0b4231'},cg);
// clusters, each lit from upper-left
blobs.sort((p,q)=>(p[0]+p[1])-(q[0]+q[1]));
for(const [x,y] of blobs.filter((_,i)=>i%3==0)){
  const base=Math.max(0,Math.min(1,0.95-((x+60)+(y+60))/760));
  for(let j=0;j<16;j++){const a=R()*6.28,d=Math.sqrt(R())*20;const px=x+Math.cos(a)*d,py=y+Math.sin(a)*d;
    const lit=base+(-(Math.cos(a)+Math.sin(a))*d/40)+(R()-0.5)*0.25;
    const k=Math.max(1,Math.min(7,Math.round(lit*7)));const r=5+R()*7;
    el('ellipse',{cx:px,cy:py,rx:r,ry:r*0.78,transform:`rotate(${(R()*180)|0} ${px.toFixed(1)} ${py.toFixed(1)})`,fill:greens[k]},cg);}
}
/* fence line along the grass edge */
const f=$('fence');
el('rect',{x:0,y:1234,width:1080,height:3,fill:'#20303f',opacity:0.7},f);
for(let x=24;x<1080;x+=96)el('circle',{cx:x,cy:1235.5,r:3.4,fill:'#20303f',opacity:0.8},f);

/* typography: vertical, in the quiet blue margin */
const T=$('type');
function vtext(str,x,y0,size,step,attrs){[...str].forEach((c,i)=>{const t=el('text',Object.assign({x,y:y0+i*step,'text-anchor':'middle'},attrs),T);t.textContent=c;});}
vtext('周末去看海',968,216,62,84,{class:'serif','font-size':62,'font-weight':600,fill:'#fbf6ea','letter-spacing':0});
vtext('海就在三号场',896,226,24,40,{class:'sans','font-size':24,fill:'#e4edf9',opacity:0.85});
el('circle',{cx:968,cy:216+5*84-28,r:5,fill:'#fbf6ea',opacity:0.0},T);
const lab=el('text',{x:1010,y:1196,'text-anchor':'end',class:'sans','font-size':12,fill:'#e4edf9',opacity:0.7,'letter-spacing':7},T);lab.textContent='COURT 3 · 7:00 AM';
const f1=el('text',{x:72,y:1300,class:'sans','font-size':20,fill:'#eaf1e8','letter-spacing':4,opacity:0.92},T);f1.textContent='约个球 · 墨尔本';
const wm=el('text',{x:994,y:1308,'text-anchor':'end',class:'serif','font-size':36,'font-weight':600,fill:'#f6efe0','letter-spacing':6},T);wm.textContent='南伴球';
el('circle',{cx:1008,cy:1295,r:5.5,fill:'#dff35c'},T);
</script></body></html>
'''


def svg():
    return HTML.replace('__SERIF__', SERIF).replace('__SANS__', SANS)
