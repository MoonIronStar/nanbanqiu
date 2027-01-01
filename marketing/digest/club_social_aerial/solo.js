// 用法：NODE_PATH=~/.cache/nbq-tests/node_modules node solo.js <底图> <输出.jpg>
// 底图是所有者 01-01 给的 1024×1536 生成稿（本机 marketing/hires/club-social/solo-source.webp，不进仓库）。
// 取舍：只留场景（y 560–1270），原稿的手写字、装饰、仿 App 卡片和非正式标志全部裁掉；天空按衔接处颜色补出，宋体左对齐重排，落款用「潜水落款」。
// 01-01 精修：两盏高杆灯去光晕（按环形中值扣掉外圈亮量，灯头不动）、保边降噪压颗粒、标题 156→112；说明文字改为导语 + 三栏（选一天 / 看明白 / 去打球），写页面实际能做的事。
// 三栏出处：docs/design/俱乐部模块_总方案.md §2、§4（发现页按日期、详情的时间 / 费用 / 参加方式、直接去=导航、要报名=官网）。不写场次数量、覆盖范围和「已核对」。
const {chromium}=require('playwright');const fs=require('fs');
const COLS=[['选一天',['在发现页点日期','看当天哪几家开场']],['看明白',['几点开始、多少钱','能不能直接去']],['去打球',['直接去的，点导航','要报名的，进官网']]];
(async()=>{const [IN,OUT]=process.argv.slice(2);const src='data:image/webp;base64,'+fs.readFileSync(IN).toString('base64');
const b=await chromium.launch({channel:'chrome'});const p=await b.newPage();await p.setContent('<canvas id=c></canvas>');
const url=await p.evaluate(async([src,cols])=>{
const im=new Image();im.src=src;await im.decode();
const W=1620,H=2160,k=W/1024,Y0=560,Y1=1270,sh=Math.round((Y1-Y0)*k),top=H-sh,cv=document.getElementById('c');cv.width=W;cv.height=H;
const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;const q=c.getContext('2d',{willReadFrequently:true});q.imageSmoothingQuality='high';return[c,q]};
// 去光晕（在原图坐标上做）
const [raw,r]=canvas(1024,1536);r.drawImage(im,0,0);
const halo=(cx,cy,core,R,amt)=>{const RX=Math.ceil(R/.75),x0=cx-RX,y0=cy-R,n=2*RX+1,nh=2*R+1,d=r.getImageData(x0,y0,n,nh),px=d.data;
 const rings=Array.from({length:R+1},()=>[[],[],[]]);const at=(x,y)=>Math.round(Math.hypot((x-RX)*.75,y-R));
 for(let y=0;y<=R;y++)for(let x=0;x<n;x++){const t=at(x,y);if(t<=R)for(let c=0;c<3;c++)rings[t][c].push(px[(y*n+x)*4+c])}
 const med=rings.map(g=>g.map(a=>{a.sort((p,q)=>p-q);return a[a.length>>1]||0}));
 const bg=[0,1,2].map(c=>(med[R][c]+med[R-1][c]+med[R-2][c]+med[R-3][c])/4);
 for(let y=0;y<nh;y++)for(let x=0;x<n;x++){const t=at(x,y);if(t>R)continue;const i=(y*n+x)*4,lum=px[i]*.3+px[i+1]*.59+px[i+2]*.11;
  const g=[0,1,2].map(c=>{let s=0,m=0;for(let j=Math.max(0,t-3);j<=Math.min(R,t+3);j++){s+=med[j][c];m++}return Math.max(0,s/m-bg[c])});
  const keep=Math.min(1,Math.max(0,(lum-205)/35))*(t<core?1:0); // 灯头本身保留
  const fade=Math.min(1,(R-t)/(R*.45)),w=amt*(1-keep)*fade;for(let c=0;c<3;c++)px[i+c]-=g[c]*w}
 r.putImageData(d,x0,y0)};
halo(73,683,34,80,.62);halo(583,633,44,108,.68);
// 天空：衔接行横向拉伸打底，向上渐变到深蓝
const g=cv.getContext('2d');g.imageSmoothingQuality='high';
const [row,rq]=canvas(8,1);rq.drawImage(raw,0,Y0-10,1024,14,0,0,8,1);g.drawImage(row,0,0,W,top+140);
const l=g.createLinearGradient(0,0,0,top+60);l.addColorStop(0,'rgba(22,34,82,1)');l.addColorStop(.55,'rgba(40,62,128,.8)');l.addColorStop(1,'rgba(60,80,150,0)');g.fillStyle=l;g.fillRect(0,0,W,top+60);
// 场景：保边降噪后，上沿羽化接进天空
const [sc,q]=canvas(W,sh);q.drawImage(raw,0,Y0,1024,Y1-Y0,0,0,W,sh);
{const d=q.getImageData(0,0,W,sh),px=d.data,s=px.slice(),R=3,S2=2*24*24,rw=new Float32Array(766);
 for(let i=0;i<766;i++)rw[i]=Math.exp(-((i/1.6)**2)/S2);
 for(let y=0;y<sh;y++)for(let x=0;x<W;x++){const i=(y*W+x)*4;let a=0,b=0,c=0,n=0;
  for(let v=-R;v<=R;v++){const yy=Math.min(sh-1,Math.max(0,y+v));for(let u=-R;u<=R;u++){const j=(yy*W+Math.min(W-1,Math.max(0,x+u)))*4,
   w=rw[Math.abs(s[j]-s[i])+Math.abs(s[j+1]-s[i+1])+Math.abs(s[j+2]-s[i+2])];a+=s[j]*w;b+=s[j+1]*w;c+=s[j+2]*w;n+=w}}
  px[i]=s[i]*.2+a/n*.8;px[i+1]=s[i+1]*.2+b/n*.8;px[i+2]=s[i+2]*.2+c/n*.8}
 q.putImageData(d,0,0)}
q.globalCompositeOperation='destination-out';
const f=q.createLinearGradient(0,0,0,90);f.addColorStop(0,'rgba(0,0,0,1)');f.addColorStop(1,'rgba(0,0,0,0)');q.fillStyle=f;q.fillRect(0,0,W,90);
g.drawImage(sc,0,top);
// 天空只补一点颗粒，整张略收饱和度
const d=g.getImageData(0,0,W,H),px=d.data;let seed=11;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
for(let y=0;y<H;y++){const a=y<top?1:Math.max(0,1-(y-top)/90);for(let x=0;x<W;x++){const i=(y*W+x)*4,n=(rnd()-.5)*5*a,m=px[i]*.3+px[i+1]*.59+px[i+2]*.11;
 for(let c=0;c<3;c++)px[i+c]=m+(px[i+c]-m)*.86+n}}
g.putImageData(d,0,0);
const b2=g.createLinearGradient(0,H-420,0,H);b2.addColorStop(0,'rgba(10,22,30,0)');b2.addColorStop(1,'rgba(10,22,30,.86)');g.fillStyle=b2;g.fillRect(0,H-420,W,420);
// 版面：左边距 150，单一对齐轴；标题 → 功能说明 → 为什么上线，三级
const ink=a=>'rgba(251,243,226,'+a+')',serif='"Songti SC",serif',sans='"PingFang SC",sans-serif',X=150;
const T=(t,x,y,font,fill,ls=0)=>{g.font=font;g.fillStyle=fill;g.letterSpacing=ls+'px';g.textAlign='left';g.fillText(t,x,y);return g.measureText(t).width};
const w=T('新上线',X,176,'500 28px '+sans,'#DCEA85',7);g.fillStyle=ink(.35);g.fillRect(X+w+14,154,1.5,25);
T('CLUB SOCIAL NIGHT',X+w+40,175,'400 24px '+sans,ink(.72),6);
T('一个人出门。',X-4,370,'700 112px '+serif,ink(1),8);
T('一群人打球。',X-4,520,'700 112px '+serif,ink(1),8);
['附近俱乐部的 Club Social，按天列好了。','第一次去，也能心里有数。'].forEach((t,i)=>T(t,X,654+i*70,'400 44px '+serif,ink(.94),2));
const CW=440;g.fillStyle=ink(.32);g.fillRect(X,806,W-X*2,1.5);
cols.forEach(([h,lines],i)=>{const x=X+i*CW+(i?34:0);if(i){g.fillStyle=ink(.22);g.fillRect(X+i*CW,840,1.5,190)}
 T('0'+(i+1),x,862,'500 23px "Avenir Next"','#DCEA85',3);T(h,x,924,'700 48px '+serif,ink(1),5);
 lines.forEach((t,j)=>T(t,x,980+j*50,'300 35px '+sans,ink(.86),1))});
// 潜水落款
const m=1.25,cy=2022;const dot=(x,y,r)=>{g.beginPath();g.arc(W/2+x*m,cy-26*m+y*m,r*m,0,7)};
g.fillStyle='#C6EA3D';dot(-14,-4,11);g.fill();dot(6,8,7);g.fill();g.strokeStyle='#12242A';g.lineWidth=2.5*m;g.stroke();
g.font='600 50px '+sans;g.letterSpacing='18px';g.fillStyle='#fff';g.textAlign='left';g.fillText('南伴球',W/2-(g.measureText('南伴球').width-18)/2,cy+22*m);
const parts=[['WWW',13],['.',13],['NANBANQI',2],['U',13],['.',13],['AP',13],['P',0]];
g.font='400 23px "Avenir Next"';g.fillStyle='rgba(225,228,245,.56)';
const run=at=>{let x=0;for(const[t,ls]of parts){g.letterSpacing=ls*1.5+'px';if(at!==null)g.fillText(t,at+x,H-48);x+=g.measureText(t).width}return x};
run((W-run(null))/2);
return cv.toDataURL('image/jpeg',.94)},[src,COLS]);
fs.writeFileSync(OUT,Buffer.from(url.split(',')[1],'base64'));await b.close()})();
