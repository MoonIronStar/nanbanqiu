// 用法：NODE_PATH=~/.cache/nbq-tests/node_modules node solo.js <底图> <输出.jpg>
// 底图是所有者 01-01 给的 1024×1536 生成稿（本机 marketing/hires/club-social/solo-source.webp，不进仓库）。
// 取舍：只留场景（y 560–1270），原稿的手写字、装饰、仿 App 卡片和非正式标志全部裁掉；天空按衔接处颜色补出，宋体左对齐重排，落款用「潜水落款」。
// 01-01 精修：两盏高杆灯去光晕（按环形中值扣掉外圈亮量，灯头不动）、保边降噪压颗粒、标题 156→112；
// 「附近」依据：社交场次按定位距离排、只留当前距离圈（src/shared/script/0636、0631）。
// 小字信息出处：docs/design/俱乐部模块_总方案.md §2、§4（发现页按日期、详情的时间 / 费用 / 参加方式、直接去=导航、要报名=官网）。不写场次数量、覆盖范围和「已核对」。
const {chromium}=require('playwright');const fs=require('fs');
const SIGN=fs.readFileSync(__dirname+'/../../logos/03_点式签名-居中.svg');
// 定向（01-01）：功能名大字做主角（所有者喜欢这个框架和衬线斜体）；说明用大白话；「一个人出门，一群人打球」是叙事句，不作标题。
(async()=>{const [IN,OUT]=process.argv.slice(2);const src='data:image/webp;base64,'+fs.readFileSync(IN).toString('base64');
const b=await chromium.launch({channel:'chrome'});const p=await b.newPage();await p.setContent('<canvas id=c></canvas>');
const url=await p.evaluate(async([src,mark])=>{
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
const b2=g.createLinearGradient(0,H-360,0,H);b2.addColorStop(0,'rgba(10,22,30,0)');b2.addColorStop(1,'rgba(10,22,30,.72)');g.fillStyle=b2;g.fillRect(0,H-360,W,360);
// 版面（01-01 重排）：四边同一边距 M；三层——功能名（主角）→ 一句叙事 → 同一字号的三行说明；去掉短横线，落款移到右下，不压球拍
const ink=a=>'rgba(251,243,226,'+a+')',serif='"Songti SC",serif',sans='"PingFang SC",sans-serif',M=144;
const T=(t,x,y,font,fill,ls=0)=>{g.font=font;g.fillStyle=fill;g.letterSpacing=ls+'px';g.textAlign='left';g.fillText(t,x,y);return g.measureText(t).width-ls};
// 页头（01-01）：杂志刊头式——两端小字 + 细线，功能名撑满版心
const R=W-M,TR=(t,y,font,fill,ls)=>{g.font=font;g.letterSpacing=ls+'px';T(t,R-(g.measureText(t).width-ls),y,font,fill,ls)};
T('南伴球新功能',M,176,'500 30px '+sans,ink(.82),12);TR('现已上线',176,'600 30px '+sans,'#DCEA85',12);
g.fillStyle=ink(.3);g.fillRect(M,208,R-M,1.5);
const face=n=>'italic 400 '+n+'px Baskerville,"Times New Roman",serif';
g.letterSpacing='0px';g.font=face(300);let m=g.measureText('Club Social');const fs2=300*(R-M)/(m.actualBoundingBoxLeft+m.actualBoundingBoxRight);
g.font=face(fs2);m=g.measureText('Club Social');const base=262+m.actualBoundingBoxAscent;
g.fillStyle='#FFF6DC';g.fillText('Club Social',M+m.actualBoundingBoxLeft,base);
T('一个人出门，一群人打球。',M,base+160,'400 60px '+serif,ink(.98),8);
['不用凑人，不用组局。','挑一场附近俱乐部的社交球。','时间、费用、怎么参加，打开南伴球就能看。'].forEach((t,i)=>T(t,M,base+272+i*72,'400 39px '+serif,ink(.84),4));
// 落款：标志用 marketing/logos/03_点式签名-居中.svg（两个纯色点，不描边、不带球缝：缩小后球缝像黑圈）；网址为「潜水网址」（所有者 12-29，见复用/dive_url.py：淡、拉开字距）
// 克制版（01-01）：缩小、往角上收（边距 E 小于正文的 M）；标志在网址正上方居中，不右对齐
const E=96,parts=[['WWW',15],['.',15],['NANBANQI',2.5],['U',15],['.',15],['AP',15],['P',0]];
g.font='400 20px "Avenir Next"';g.fillStyle='rgba(214,211,245,.34)';
const run=at=>{let x=0;for(const[t,ls]of parts){g.letterSpacing=ls+'px';if(at!==null)g.fillText(t,at+x,H-E+4);x+=g.measureText(t).width}return x};
const uw=run(null),ux=W-E-uw;run(ux);
const lg=new Image();lg.src=mark;await lg.decode();const lw=136,lh=lw*lg.height/lg.width;g.drawImage(lg,ux+(uw-lw)/2,H-E-36-lh,lw,lh);
return cv.toDataURL('image/jpeg',.94)},[src,'data:image/svg+xml;base64,'+SIGN.toString('base64')]);
fs.writeFileSync(OUT,Buffer.from(url.split(',')[1],'base64'));await b.close()})();
