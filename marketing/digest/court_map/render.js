// 墨尔本公共网球场地图海报定稿版（索引 286）。由 make.py 拼进 HTML；改版先读 .claude/skills/nanbanqiu-map-poster/纸地图海报.md
const W=1080,H=1440,D=2,cv=document.getElementById('c'),x=cv.getContext('2d',{willReadFrequently:true});x.scale(D,D);
cv.style.cssText='width:1080px;height:1440px';
const SER='"Songti SC","STSong",serif',SAN='"PingFang SC",sans-serif',MONO='"Menlo","PingFang SC",monospace';
let seed=11;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
function txt(g,s,a,b,font,col,o={}){g.save();g.font=font;g.fillStyle=col;g.textAlign=o.al||'left';g.letterSpacing=(o.ls||0)+'px';
  const dx=o.al==='center'?(o.ls||0)/2:o.al==='right'?(o.ls||0):0;if(o.bold){g.strokeStyle=col;g.lineWidth=o.bold;g.lineJoin='round';g.strokeText(s,a+dx,b)}g.fillText(s,a+dx,b);g.restore()}
function grain(amt){const id=x.getImageData(0,0,cv.width,cv.height),a=id.data;for(let i=0;i<a.length;i+=4){const n=(rnd()-.5)*amt;a[i]+=n;a[i+1]+=n;a[i+2]+=n}x.putImageData(id,0,0)}
const CS0=Math.cos(37.86*Math.PI/180);
function mapDraw(g,G,c){const path=(rings,close)=>{for(const r of rings){r.forEach((p,i)=>{const q=G(p[0],p[1]);i?g.lineTo(...q):g.moveTo(...q)});if(close)g.closePath()}};
  g.lineCap='round';g.lineJoin='round';
  if(c.green){g.fillStyle=c.green;for(const f of GEO.green){g.beginPath();path(f,true);g.fill('evenodd')}}
  g.fillStyle=c.sea;g.strokeStyle=c.sea;g.lineWidth=1;for(const f of GEO.water){g.beginPath();path(f,true);g.fill('evenodd');g.stroke()}
  g.strokeStyle=c.sea;g.lineWidth=1.6;g.beginPath();path(GEO.river,false);g.stroke();
  for(const[k,w]of[['r',.45],['s',.7],['p',1],['t',1.4],['m',2]]){g.strokeStyle=c[k]||c.road;g.lineWidth=w*(c.w||1);g.beginPath();path(GEO[k],false);g.stroke()}}
function miniCourt(g,a,b,len,o={}){const wid=len*.52;g.save();g.translate(a,b);g.rotate(o.rot||0);
  g.save();g.shadowColor='rgba(0,0,0,.3)';g.shadowBlur=6;g.shadowOffsetY=3*D;g.fillStyle=o.col||'#1F6A4C';g.fillRect(-len/2-3,-wid/2-3,len+6,wid+6);g.restore();
  g.strokeStyle='#fff';g.lineWidth=Math.max(1,len*.032);g.strokeRect(-len/2,-wid/2,len,wid);g.beginPath();const s=wid*.125,sv=len*.27;
  g.moveTo(-len/2,-wid/2+s);g.lineTo(len/2,-wid/2+s);g.moveTo(-len/2,wid/2-s);g.lineTo(len/2,wid/2-s);g.moveTo(-sv,-wid/2+s);g.lineTo(-sv,wid/2-s);g.moveTo(sv,-wid/2+s);g.lineTo(sv,wid/2-s);g.moveTo(-sv,0);g.lineTo(sv,0);g.stroke();
  g.lineWidth*=1.8;g.beginPath();g.moveTo(0,-wid/2-2);g.lineTo(0,wid/2+2);g.stroke();g.restore()}
const LOGO="<svg viewBox=\"0.0 0.0 356.8 150.4\" xmlns=\"http://www.w3.org/2000/svg\" role=\"img\"><g transform=\"translate(155.34 0)\"><g transform=\"translate(0.00 0.00) scale(0.6150)\"><circle cx=\"26.0\" cy=\"26.0\" r=\"26.0\" fill=\"#C6EA3D\"/><circle cx=\"61.22\" cy=\"59.92\" r=\"16.5\" fill=\"#C6EA3D\"/></g></g><g fill=\"#FFFFFF\"><path transform=\"translate(-5.60 141.30) scale(0.1000 -0.1000)\" d=\"M56.19970703125 766.822021484375H944.240234375V654.9189453125H56.19970703125ZM275.720703125 336.8798828125H723.23876953125V243.91748046875H275.720703125ZM254.720703125 177.900146484375H745.0390625V81.59765625H254.720703125ZM439.87841796875 291.11865234375H553.341552734375V-61H439.87841796875ZM93.658447265625 579.76123046875H817.99853515625V469.63818359375H214.141845703125V-87.16064453125H93.658447265625ZM783.837890625 579.76123046875H907.221435546875V32.921875Q907.221435546875 -10.35888671875 895.26123046875 -33.559326171875Q883.301025390625 -56.759765625 852.6005859375 -69.340087890625Q821.900146484375 -81.92041015625 777.3900146484375 -84.48046875Q732.8798828125 -87.04052734375 672.43994140625 -87.04052734375Q668.31982421875 -64.43994140625 656.6295166015625 -35.1591796875Q644.939208984375 -5.87841796875 632.9189453125 14.60205078125Q657.87841796875 13.60205078125 684.0281982421875 12.7120361328125Q710.177978515625 11.822021484375 731.5079345703125 12.322021484375Q752.837890625 12.822021484375 760.27783203125 12.822021484375Q774.27783203125 13.0419921875 779.057861328125 17.5419921875Q783.837890625 22.0419921875 783.837890625 33.48193359375ZM313.759765625 442.898681640625 409.302490234375 470.83935546875Q426.84228515625 446.51953125 442.5521240234375 415.979736328125Q458.261962890625 385.43994140625 466.261962890625 362.340087890625L366.1591796875 328.71923828125Q359.939208984375 352.59912109375 344.7293701171875 384.8089599609375Q329.51953125 417.018798828125 313.759765625 442.898681640625ZM595.9580078125 468.819091796875 697.060791015625 440.658447265625Q677.28076171875 404.898681640625 657.5709228515625 371.319091796875Q637.861083984375 337.739501953125 620.3212890625 313.31982421875L535.138916015625 338.92041015625Q546.018798828125 357.240234375 557.338623046875 380.0Q568.658447265625 402.759765625 578.8682861328125 426.1295166015625Q589.078125 449.499267578125 595.9580078125 468.819091796875ZM435.75830078125 843.020263671875H567.261962890625V502.138916015625H435.75830078125Z\"/><path transform=\"translate(126.40 141.30) scale(0.1000 -0.1000)\" d=\"M582.299560546875 836.380615234375H703.343017578125V-89.500732421875H582.299560546875ZM358.88134765625 533.301025390625H931.060791015625V422.177978515625H358.88134765625ZM318.221435546875 287.861083984375H972.28076171875V176.738037109375H318.221435546875ZM355.1201171875 762.099853515625 456.0029296875 799.620849609375Q474.102783203125 767.40087890625 490.5926513671875 729.5709228515625Q507.08251953125 691.740966796875 520.3524169921875 655.6309814453125Q533.622314453125 619.52099609375 539.2822265625 590.9609375L431.1591796875 547.659912109375Q426.279296875 575.659912109375 414.5694580078125 612.7698974609375Q402.859619140625 649.8798828125 387.539794921875 688.9898681640625Q372.219970703125 728.099853515625 355.1201171875 762.099853515625ZM828.279296875 807.060791015625 951.44287109375 764.979736328125Q933.662841796875 727.419677734375 914.6129150390625 688.759765625Q895.56298828125 650.099853515625 877.18310546875 615.1099853515625Q858.80322265625 580.1201171875 842.703369140625 552.460205078125L744.820556640625 590.981201171875Q760.140380859375 620.201171875 775.7901611328125 657.861083984375Q791.43994140625 695.52099609375 805.5897216796875 734.7908935546875Q819.739501953125 774.060791015625 828.279296875 807.060791015625ZM254.538330078125 847.28076171875 366.221435546875 811.19970703125Q332.221435546875 726.419677734375 285.7713623046875 641.5694580078125Q239.3212890625 556.71923828125 185.5911865234375 481.198974609375Q131.861083984375 405.6787109375 74.740966796875 349.11865234375Q69.620849609375 363.819091796875 58.6005859375 387.1497802734375Q47.580322265625 410.48046875 35.0 434.0911865234375Q22.419677734375 457.701904296875 12.179443359375 472.40234375Q59.939208984375 517.942138671875 105.259033203125 577.8118896484375Q150.578857421875 637.681640625 189.0086669921875 706.7713623046875Q227.4384765625 775.861083984375 254.538330078125 847.28076171875ZM158.138916015625 570.83935546875 271.942138671875 684.642578125 272.382080078125 683.642578125V-86.720703125H158.138916015625Z\"/><path transform=\"translate(258.40 141.30) scale(0.1000 -0.1000)\" d=\"M373.759765625 687.681640625H966.380615234375V578.338623046875H373.759765625ZM604.898681640625 848.720703125H720.701904296875V44.622314453125Q720.701904296875 0.341552734375 710.2518310546875 -25.6490478515625Q699.8017578125 -51.6396484375 673.661376953125 -65.780029296875Q647.52099609375 -80.700439453125 608.4508056640625 -85.6005859375Q569.380615234375 -90.500732421875 512.8408203125 -90.500732421875Q511.060791015625 -74.020263671875 504.2706298828125 -53.419677734375Q497.48046875 -32.819091796875 488.8502197265625 -11.718505859375Q480.219970703125 9.382080078125 471.759765625 25.08251953125Q508.71923828125 24.08251953125 540.47900390625 23.6925048828125Q572.23876953125 23.302490234375 583.458740234375 23.5224609375Q594.6787109375 23.742431640625 599.7886962890625 28.3524169921875Q604.898681640625 32.96240234375 604.898681640625 44.40234375ZM328.279296875 122.102783203125Q363.1591796875 146.96240234375 412.1591796875 184.2120361328125Q461.1591796875 221.461669921875 516.1591796875 265.3212890625Q571.1591796875 309.180908203125 623.59912109375 352.260498046875L664.1201171875 267.418212890625Q599.04052734375 200.55859375 529.3408203125 134.8690185546875Q459.64111328125 69.179443359375 400.201171875 15.07958984375ZM379.819091796875 492.138916015625 472.461669921875 533Q492.221435546875 506.1201171875 511.1512451171875 474.6302490234375Q530.0810546875 443.140380859375 546.180908203125 412.6505126953125Q562.28076171875 382.16064453125 569.940673828125 357.500732421875L471.177978515625 311.51953125Q464.51806640625 336.179443359375 449.6982421875 367.4493408203125Q434.87841796875 398.71923828125 416.7286376953125 431.59912109375Q398.578857421875 464.47900390625 379.819091796875 492.138916015625ZM857.318359375 537.099853515625 961.3212890625 483.658447265625Q933.76123046875 448.338623046875 903.4913330078125 411.138916015625Q873.221435546875 373.939208984375 843.62158203125 340.9095458984375Q814.021728515625 307.8798828125 787.921875 282.1201171875L704.51953125 329.661376953125Q729.619384765625 356.981201171875 757.7691650390625 392.680908203125Q785.9189453125 428.380615234375 812.5687255859375 466.580322265625Q839.218505859375 504.780029296875 857.318359375 537.099853515625ZM750.820556640625 782.179443359375 817.062255859375 843.64111328125Q848.72216796875 822.981201171875 883.6121826171875 794.601318359375Q918.502197265625 766.221435546875 937.062255859375 743.781494140625L867.140380859375 674.419677734375Q849.700439453125 698.07958984375 816.200439453125 728.9095458984375Q782.700439453125 759.739501953125 750.820556640625 782.179443359375ZM716.36181640625 559.4384765625Q731.921875 468.379150390625 753.5318603515625 396.8096923828125Q775.141845703125 325.240234375 806.4117431640625 268.440673828125Q837.681640625 211.64111328125 881.2713623046875 165.781494140625Q924.861083984375 119.921875 983.940673828125 79.062255859375Q963.340087890625 63.36181640625 942.1295166015625 37.4710693359375Q920.9189453125 11.580322265625 909.898681640625 -12.580322265625Q844.9189453125 36.299560546875 797.4290771484375 91.2894287109375Q749.939208984375 146.279296875 715.999267578125 211.819091796875Q682.059326171875 277.35888671875 658.1092529296875 358.4486083984375Q634.1591796875 439.538330078125 617.0390625 541.39794921875ZM35.71923828125 792.00146484375H354.340087890625V680.87841796875H35.71923828125ZM41.0390625 504.12158203125H339.68017578125V393.778564453125H41.0390625ZM21.0390625 118.901611328125Q64.1591796875 130.12158203125 118.779296875 145.341552734375Q173.3994140625 160.5615234375 234.3494873046875 178.781494140625Q295.299560546875 197.00146484375 355.299560546875 215.221435546875L373.340087890625 107.99853515625Q289.900146484375 80.99853515625 203.780029296875 53.99853515625Q117.659912109375 26.99853515625 45.859619140625 4.4384765625ZM141.078125 746.700439453125H252.981201171875V132.620849609375L141.078125 114.04052734375Z\"/></g></svg>\n";
function brand(cx,cy,w){const k=w/356.8;x.save();x.translate(cx-w/2,cy-150.4*k/2);x.scale(k,k);
  x.save();x.translate(155.34,0);x.scale(.615,.615);x.fillStyle='#C6EA3D';for(const[a,b,r]of[[26,26,26],[61.22,59.92,16.5]]){x.beginPath();x.arc(a,b,r,0,7);x.fill()}x.restore();
  x.fillStyle='#fff';for(const m of LOGO.matchAll(/translate\(([-\d.]+) 141\.30\) scale\([^)]*\)" d="([^"]+)"/g)){x.save();x.translate(+m[1],141.3);x.scale(.1,-.1);x.fill(new Path2D(m[2]));x.restore()}x.restore()}
const N=COURTS.length,NC=COURTS.reduce((s,c)=>s+c.c,0);
function vBase(SUB){
  // 干净的深绿：上亮下沉的柔和过渡，不做旧、不打光斑
  let g=x.createLinearGradient(0,0,0,H);g.addColorStop(0,'#2E7456');g.addColorStop(.55,'#27654B');g.addColorStop(1,'#1C4F3A');x.fillStyle=g;x.fillRect(0,0,W,H);
  g=x.createRadialGradient(540,520,0,540,520,900);g.addColorStop(0,'rgba(190,236,205,.10)');g.addColorStop(1,'rgba(190,236,205,0)');x.fillStyle=g;x.fillRect(0,0,W,H);
  x.fillStyle='rgba(248,244,230,.55)';x.fillRect(46,0,2.5,1203);x.fillRect(1031.5,0,2.5,1203);x.fillRect(46,1201,988,3);x.fillRect(538.5,1188,3,13);
  const PW=920,PH=776,M=20,m=document.createElement('canvas');m.width=PW*D;m.height=PH*D;const q=m.getContext('2d');q.scale(D,D);
  q.fillStyle='#F6F0DE';q.fillRect(0,0,PW,PH);
  q.save();q.beginPath();q.rect(M,M,PW-2*M,PH-2*M);q.clip();q.fillStyle='#F1EAD3';q.fillRect(0,0,PW,PH);q.translate(PW/2,PH/2);
  const SC=1100,G=(lng,lat)=>[(lng-144.978)*SC,(-37.846-lat)*SC/CS0];
  mapDraw(q,G,{sea:'#A7CBD1',green:'rgba(146,178,108,.36)',road:'rgba(146,116,76,.20)',p:'rgba(146,116,76,.28)',t:'rgba(197,128,66,.42)',m:'rgba(208,126,62,.72)'});
  const pts=COURTS.map(c=>{const[a,b]=G(c.lng,c.lat);return{x:a,y:b,ox:a,oy:b}});
  for(let k=0;k<600;k++){for(let i=0;i<pts.length;i++)for(let j=i+1;j<pts.length;j++){const p=pts[i],r=pts[j],dx=r.x-p.x,dy=r.y-p.y,ux=58-Math.abs(dx),uy=38-Math.abs(dy);if(ux>0&&uy>0){if(ux/58<uy/38){const s=(dx<0?-1:1)*ux/2;p.x-=s;r.x+=s}else{const s=(dy<0?-1:1)*uy/2;p.y-=s;r.y+=s}}}for(const p of pts){p.x+=(p.ox-p.x)*.006;p.y+=(p.oy-p.y)*.006}}
  for(const p of pts)miniCourt(q,p.x,p.y,41,{col:'#1F6A4C'});
  const halo=(s,a,b,font,col,ls=2)=>{q.save();q.font=font;q.textAlign='center';q.letterSpacing=ls+'px';q.lineWidth=6;q.strokeStyle='rgba(246,240,222,.92)';q.lineJoin='round';q.strokeText(s,a,b);q.fillStyle=col;q.fillText(s,a,b);q.restore()};
  const at=(sub,up,dx=0)=>{const l=pts.filter((p,i)=>COURTS[i].s===sub),a=l.reduce((t,p)=>t+p.x,0)/l.length+dx,b=up?Math.min(...l.map(p=>p.y))-23:Math.max(...l.map(p=>p.y))+36;halo(sub,a,b,`500 15px ${SAN}`,'#4A3A22',.5)};
  at('Deer Park',false);at('Yarraville',true);at('Altona Meadows',false,14);{const i=COURTS.findIndex(c=>c.n.startsWith('Oaktree'));halo('Werribee',pts[i].x+8,pts[i].y+36,`500 15px ${SAN}`,'#4A3A22',.5)}at('Hoppers Crossing',true,4);at('Clayton',false,-6);at('Rowville',false);at('Bayswater',true);
  {const[a,b]=G(144.963,-37.814);halo('CBD',a+24,b+20,`700 20px ${SAN}`,'#4A3A22',3)}
  q.restore();
  q.strokeStyle='rgba(74,58,34,.45)';q.lineWidth=1.2;q.strokeRect(M,M,PW-2*M,PH-2*M);
  txt(q,'位置为示意 · © OpenStreetMap',M,PH-6,`300 10.5px ${SAN}`,'rgba(74,58,34,.75)',{al:'left'});
  // 三折：逐竖条错位 + 明暗
  const key=[4,-3,3,-4],pw=PW/3,off=s=>{const i=Math.min(2,s/pw|0),t=s/pw-i;return key[i]+(key[i+1]-key[i])*t};
  const outline=()=>{x.beginPath();for(let i=0;i<=3;i++){const a=-PW/2+i*pw,b=-PH/2+key[i];i?x.lineTo(a,b):x.moveTo(a,b)}for(let i=3;i>=0;i--)x.lineTo(-PW/2+i*pw,PH/2+key[i]);x.closePath()};
  x.save();x.translate(540,779);x.rotate(-.012);x.scale(.944,.944);
  for(const[bl,a,ox,oy]of[[54,.30,0,26],[12,.20,0,6]]){x.save();x.shadowColor=`rgba(0,22,12,${a})`;x.shadowBlur=bl*D;x.shadowOffsetX=ox*D;x.shadowOffsetY=oy*D;x.fillStyle='#F6F0DE';outline();x.fill();x.restore()}
  for(let s=0;s<PW;s++)x.drawImage(m,s*D,0,Math.min(2,PW-s)*D,PH*D,-PW/2+s,-PH/2+off(s),Math.min(2,PW-s),PH);
  x.save();outline();x.clip();
  [['rgba(255,252,235,.20)','rgba(80,55,15,.05)'],['rgba(80,55,15,.12)','rgba(80,55,15,.02)'],['rgba(255,252,235,.14)','rgba(80,55,15,.08)']].forEach(([a,b],i)=>{const h=x.createLinearGradient(-PW/2+i*pw,0,-PW/2+(i+1)*pw,0);h.addColorStop(0,a);h.addColorStop(1,b);x.fillStyle=h;x.fillRect(-PW/2+i*pw,-PH/2,pw,PH)});
  const h=x.createLinearGradient(0,-30,0,30);h.addColorStop(0,'rgba(60,40,10,0)');h.addColorStop(.5,'rgba(60,40,10,.07)');h.addColorStop(.52,'rgba(255,255,255,.14)');h.addColorStop(1,'rgba(255,255,255,0)');x.fillStyle=h;x.fillRect(-PW/2,-30,PW,60);
  x.restore();x.restore();
  {const T1='Open to everyone.';let fs=120;x.save();do{fs-=2;x.font=`400 ${fs}px "Baskerville",serif`}while(x.measureText(T1).width>880);x.restore();txt(x,T1,540,196,`400 ${fs}px "Baskerville",serif`,'#F8F3E4',{al:'center'})}
  SUB();
  txt(x,`${N} 处 · ${NC} 片 · 免费 · 不用预约`,540,1262,`300 20px ${SAN}`,'rgba(248,243,228,.86)',{al:'center',ls:8});
  brand(540,1328,106);
  txt(x,'W W W  .  NANBANQIU  .  A P P',540,1388,`100 12px ${SAN}`,'rgba(243,236,221,.58)',{al:'center',ls:5});
  grain(2)};
function vnoise(x,y,z){const h=(i,j,k)=>{let n=(i*374761393+j*668265263+k*1442695041)|0;n=Math.imul(n^(n>>>13),1274126177);return((n^(n>>>16))>>>0)/4294967295};
 const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z),s=t=>t*t*(3-2*t),u=s(x-i),v=s(y-j),w=s(z-k),l=(a,b,t)=>a+(b-a)*t;
 return l(l(l(h(i,j,k),h(i+1,j,k),u),l(h(i,j+1,k),h(i+1,j+1,k),u),v),l(l(h(i,j,k+1),h(i+1,j,k+1),u),l(h(i,j+1,k+1),h(i+1,j+1,k+1),u),v),w)}
// 网球：按真实缝线的球面曲线逐像素着色（绒面噪声 + 缝槽 + 毛边），光从左上，和纸地图投影一致
function tennisBall(g,cx,cy,r,rot){
 const a=.72,b=.28,c=2*Math.sqrt(a*b),seam=[];for(let i=0;i<900;i++){const t=i/900*2*Math.PI,p=[a*Math.cos(t)+b*Math.cos(3*t),a*Math.sin(t)-b*Math.sin(3*t),c*Math.sin(2*t)],n=Math.hypot(...p);seam.push([p[0]/n,p[1]/n,p[2]/n])}
 const[rx,ry,rz]=rot,R=p=>{let[X,Y,Z]=p,t;t=Y*Math.cos(rx)-Z*Math.sin(rx);Z=Y*Math.sin(rx)+Z*Math.cos(rx);Y=t;t=X*Math.cos(ry)+Z*Math.sin(ry);Z=-X*Math.sin(ry)+Z*Math.cos(ry);X=t;t=X*Math.cos(rz)-Y*Math.sin(rz);Y=X*Math.sin(rz)+Y*Math.cos(rz);X=t;return[X,Y,Z]};
 const sm=seam.map(R),P=r*D,pad=Math.ceil(P*.08),N=Math.ceil(2*(P+pad)),o=document.createElement('canvas');o.width=o.height=N;const q=o.getContext('2d'),im=q.createImageData(N,N),d=im.data;
 const L=(()=>{const v=[-.52,-.62,.59],n=Math.hypot(...v);return v.map(t=>t/n)})(),f=P/88;
 for(let py=0;py<N;py++)for(let px=0;px<N;px++){let u=(px-N/2)/P,v=(py-N/2)/P;
  const fz=(vnoise(px*.7/f,py*.7/f,3)-.5)*.018+(vnoise(px*1.6/f,py*1.6/f,9)-.5)*.012,rr=Math.hypot(u,v)-fz,al=Math.min(1,Math.max(0,(1.012-rr)*P/1.6));if(!al)continue;
  const m=Math.min(.999,Math.hypot(u,v)),k=Math.hypot(u,v)||1,nx=u/k*m,ny=v/k*m,nz=Math.sqrt(1-m*m);
  let best=-1;for(const s of sm){const t=s[0]*nx+s[1]*ny+s[2]*nz;if(t>best)best=t}
  let dist=Math.acos(Math.min(1,best));
  const F=38,n1=vnoise(nx*F,ny*F,nz*F),n2=vnoise(nx*F*2.3+7,ny*F*2.3,nz*F*2.3),n3=vnoise(nx*7,ny*7+4,nz*7),felt=(n1-.5)*.07+(n2-.5)*.07;
  dist+=(n2-.5)*.008;
  let col=[216,241,62].map(t=>t*(1+felt));
  const W=.072;const inS=Math.min(1,Math.max(0,(W-dist)/.018));
  const white=[255,255,248].map(t=>t*(1+felt*.45));col=col.map((t,i)=>t+(white[i]-t)*inS);
  const groove=Math.exp(-(((dist-W-.006)/.022)**2));col=col.map((t,i)=>t*(1-[.16,.12,.3][i]*groove));
  const nd=nx*L[0]+ny*L[1]+nz*L[2],dif=Math.max(0,(nd+.7)/1.7);
  let lit=.64+.44*dif;
  col=col.map(t=>t*lit);
  const bounce=Math.max(0,ny*.8+nx*.3)*(1-nz)*.55;col=[col[0]+10*bounce,col[1]+26*bounce,col[2]+22*bounce];
  const sheen=Math.pow(1-nz,2.2)*Math.max(0,.35+dif)*.55;col=col.map((t,i)=>t+([250,255,196][i]-t)*sheen*.5);const hl=Math.pow(Math.max(0,nd),7)*.34;col=col.map((t,i)=>t+([255,255,224][i]-t)*hl);
  const j=(py*N+px)*4;d[j]=col[0];d[j+1]=col[1];d[j+2]=col[2];d[j+3]=255*al}
 q.putImageData(im,0,0);
 // 毛边上的细绒
 const h=q;h.lineCap='round';for(let i=0;i<380;i++){const t=rnd()*2*Math.PI,r0=P*(.975+rnd()*.025),len=P*(.018+rnd()*.022),t2=t+(rnd()-.5)*.9,up=Math.cos(t)*L[0]+Math.sin(t)*L[1];
  const x0=N/2+Math.cos(t)*r0,y0=N/2+Math.sin(t)*r0;h.strokeStyle=up>.2?`rgba(240,255,150,${.4+rnd()*.3})`:`rgba(184,212,56,${.35+rnd()*.3})`;h.lineWidth=.8*f;h.beginPath();h.moveTo(x0,y0);h.lineTo(x0+Math.cos(t2)*len,y0+Math.sin(t2)*len);h.stroke()}
 // 投影：远处一层软影 + 贴地一层接触影
 g.save();for(const[dx,dy,sx,sy,al]of[[.3,.52,1.18,.9,.26],[.1,.84,.66,.26,.34]]){g.save();g.translate(cx+dx*r,cy+dy*r);g.scale(sx,sy);const s=g.createRadialGradient(0,0,0,0,0,r);s.addColorStop(0,`rgba(12,22,8,${al})`);s.addColorStop(.55,`rgba(12,22,8,${al*.7})`);s.addColorStop(1,'rgba(12,22,8,0)');g.fillStyle=s;g.beginPath();g.arc(0,0,r,0,7);g.fill();g.restore()}g.restore();
 g.drawImage(o,cx-N/2/D,cy-N/2/D,N/D,N/D)}
// 立体球场：从纸地图上弹起
// false=绿场（定稿） true=米白
function subCourt(cream){const base=284,parts=['墨尔本','公共网球场','地图'],F=[`300 25px ${SAN}`,`600 33px ${SAN}`,`300 25px ${SAN}`],ls=8,gap=18,CL=400,CH=80;
  const w=parts.map((t,i)=>{x.save();x.font=F[i];x.letterSpacing=ls+'px';const n=x.measureText(t).width-ls;x.restore();return n});
  let a=540-CL/2-gap-w[0];const soft='rgba(248,243,228,.85)',kx=a+w[0]+gap,mx=kx+CL/2,cy=base-12,top=cy-CH/2,bg=cream?'#F8F3E4':'#1B5A41',ln=cream?'#1F6A4C':'#FBF8EC';
  x.save();x.shadowColor='rgba(0,26,16,.34)';x.shadowBlur=10*D;x.shadowOffsetY=5*D;x.fillStyle=bg;x.fillRect(kx,top,CL,CH);x.restore();
  // 场地颗粒
  x.save();x.beginPath();x.rect(kx,top,CL,CH);x.clip();for(let i=0;i<2600;i++){x.fillStyle=rnd()<.5?(cream?'rgba(120,96,50,.10)':'rgba(255,255,255,.08)'):(cream?'rgba(255,255,255,.5)':'rgba(0,0,0,.13)');x.fillRect(kx+rnd()*CL,top+rnd()*CH,1.1,1.1)}x.restore();
  const m=6,al=8,sv=60,L=kx+m,R=kx+CL-m,T=top+m,B=top+CH-m;
  x.strokeStyle=ln;x.lineWidth=2;x.strokeRect(L,T,R-L,B-T);
  x.lineWidth=1.4;x.beginPath();for(const y of[T+al,B-al]){x.moveTo(L,y);x.lineTo(R,y)}
  for(const p of[L+sv,R-sv]){x.moveTo(p,T+al);x.lineTo(p,B-al)}x.moveTo(L,cy);x.lineTo(L+sv,cy);x.moveTo(R-sv,cy);x.lineTo(R,cy);x.stroke();
  // 球网：只露出场外两端和边线处，不穿过字
  x.fillStyle=cream?'#F8F3E4':'#FBF8EC';x.fillRect(mx-1.5,top-9,3,9);x.fillRect(mx-1.5,top+CH,3,9);
  x.fillStyle=ln;x.fillRect(mx-1.5,top,3,m+al);x.fillRect(mx-1.5,B-al,3,m+al);
  txt(x,parts[0],a,base-2,F[0],soft,{ls});txt(x,parts[1],mx,cy+12,F[1],cream?'#17503A':'#FBF8EC',{al:'center',ls});txt(x,parts[2],kx+CL+gap,base-2,F[2],soft,{ls})}
vBase(()=>{subCourt(false);
  // 第三行：第一期上线，两侧一对短细线
  const T='第一期上线',F=`300 21px ${SAN}`,ls=10,y=372;x.save();x.font=F;x.letterSpacing=ls+'px';const w=x.measureText(T).width-ls;x.restore();
  txt(x,T,540,y,F,'rgba(248,243,228,.82)',{al:'center',ls});x.fillStyle='rgba(248,243,228,.45)';for(const s of[-1,1])x.fillRect(540+s*(w/2+22)-(s<0?44:0),y-8,44,1.2)});
tennisBall(x,968,1130,40,[.5,.5,.3]);
const o=document.createElement('pre');o.id='out';o.textContent=cv.toDataURL('image/png').split(',')[1];document.body.appendChild(o);
