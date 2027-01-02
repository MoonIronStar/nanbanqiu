// 用法：NODE_PATH=~/.cache/nbq-tests/node_modules node aerial.js <含 src.webp 的目录> <输出目录>；底图是所有者提供的 864×1152 生成画面，不进仓库（本机在 marketing/hires/club-social/aerial-source.webp）
const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const [S,O]=process.argv.slice(2);const src='data:image/webp;base64,'+fs.readFileSync(S+'/src.webp').toString('base64');
const b=await chromium.launch({channel:'chrome'});const p=await b.newPage();await p.setContent('<canvas id=c></canvas>');
for(const v of ['a','b','c']){const url=await p.evaluate(async([src,v])=>{
const im=new Image();im.src=src;await im.decode();const w=im.width,h=im.height;
const base=document.createElement('canvas');base.width=w;base.height=h;const q=base.getContext('2d');q.drawImage(im,0,0);
const d=q.getImageData(0,0,w,h),px=d.data,o=px.slice();const sm=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t)};
// 1. 抹掉原标题：每行用左右两侧的天空插值
const k=w/864,x0=222*k,x1=645*k,y0=62*k,y1=348*k;
const avg=(y,a,b)=>{let r=[0,0,0],n=0;for(let dy=-3;dy<=3;dy++)for(let x=a;x<b;x++){const i=((y+dy)*w+x)*4;r[0]+=o[i];r[1]+=o[i+1];r[2]+=o[i+2];n++}return r.map(t=>t/n)};
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
for(let y=Math.floor(y0);y<y1;y++){const L=avg(y,Math.floor(x0-30*k),Math.floor(x0)),R=avg(y,Math.floor(x1),Math.floor(x1+30*k));
 for(let x=Math.floor(x0-14*k);x<x1+14*k;x++){const t=(x-x0)/(x1-x0),f=sm((x-(x0-14*k))/(14*k))*sm((x1+14*k-x)/(14*k))*sm((y-y0)/(12*k))*sm((y1-y)/(12*k)),i=(y*w+x)*4,nz=(rnd()-.5)*3;
  for(let c=0;c<3;c++)px[i+c]=o[i+c]*(1-f)+(L[c]+(R[c]-L[c])*Math.max(0,Math.min(1,t))+nz)*f}}
// 2. 调色：暗部提亮偏蓝紫，灯火偏暖，地平线加霞光；记下球场
const court=new ImageData(w,h),c=court.data,hz=430*k;
for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;let r=px[i],g=px[i+1],bl=px[i+2];
 const lum=(r*.3+g*.59+bl*.11)/255,isCourt=y>530*k?sm((g-118)/60)*sm((g-bl-8)/28)*sm((g-r+14)/22):0;
 const sh=1-sm(lum/.45);r+=sh*7;g+=sh*9;bl+=sh*19;
 if(r>g&&r>bl&&lum>.3){r*=1.08;g*=1.01;bl*=.9}
 const glow=Math.exp(-Math.pow((y-hz)/(62*k),2))*(1-sm((x-w*.1)/(w*.75)));r+=glow*48;g+=glow*18;bl-=glow*4;
 if(isCourt>0){r*=1+.04*isCourt;g*=1+.07*isCourt;bl*=1-.06*isCourt;c[i]=Math.min(255,r);c[i+1]=Math.min(255,g);c[i+2]=Math.min(255,bl);c[i+3]=255*isCourt}
 px[i]=Math.min(255,r);px[i+1]=Math.min(255,g);px[i+2]=Math.min(255,bl)}
q.putImageData(d,0,0);const cc=document.createElement('canvas');cc.width=w;cc.height=h;cc.getContext('2d').putImageData(court,0,0);
// 3. 放大、球场光晕
const W=1620,H=2160,s=W/864,cv=document.getElementById('c');cv.width=W;cv.height=H;const g=cv.getContext('2d');g.imageSmoothingQuality='high';
g.drawImage(base,0,0,W,H);g.globalCompositeOperation='screen';
for(const[bl,a]of[[5,.18],[20,.45],[60,.42]]){g.filter=`blur(${bl}px)`;g.globalAlpha=a;g.drawImage(cc,0,0,W,H)}
g.filter='none';g.globalAlpha=1;g.globalCompositeOperation='source-over';
const grad=(y0,y1,a,b)=>{const l=g.createLinearGradient(0,y0,0,y1);l.addColorStop(0,a);l.addColorStop(1,b);g.fillStyle=l;g.fillRect(0,y0,W,y1-y0)};
grad(0,700,'rgba(8,18,48,.42)','rgba(8,18,48,0)');grad(H-430,H,'rgba(6,14,34,0)','rgba(6,14,34,.93)');
// 4. 排版
const ivory='#FBF1DC',serif='"Songti SC",serif',sans='"PingFang SC",sans-serif';
const T=(t,x,y,f,fill,ls=0,al='center')=>{g.font=f;g.fillStyle=fill;g.letterSpacing=ls+'px';g.textAlign='left';const m=g.measureText(t).width-ls;const sx=al=='center'?x-m/2:x;g.fillText(t,sx,y);return sx+m};
const ball=(x,y,r)=>{g.save();g.shadowColor='rgba(214,242,80,.75)';g.shadowBlur=r*1.6;const rg=g.createRadialGradient(x-r*.35,y-r*.4,r*.1,x,y,r);rg.addColorStop(0,'#F0FF9A');rg.addColorStop(.6,'#CDEB3E');rg.addColorStop(1,'#8FAE22');g.fillStyle=rg;g.beginPath();g.arc(x,y,r,0,7);g.fill();g.shadowBlur=0;g.beginPath();g.arc(x,y,r,0,7);g.clip();g.strokeStyle='#FBFEEA';g.lineWidth=r*.13;for(const dir of[-1,1]){g.beginPath();g.moveTo(x+dir*r*.7,y-r*.78);g.bezierCurveTo(x+dir*r*.22,y-r*.3,x+dir*r*.22,y+r*.3,x+dir*r*.7,y+r*.78);g.stroke()}g.restore()};
g.shadowColor='rgba(4,10,30,.45)';g.shadowBlur=24;
if(v=='a'){
 T('CLUB  SOCIAL  NIGHTS',W/2,180,'500 30px '+sans,'rgba(251,241,220,.8)',9);
 T('万家灯火里',W/2,360,'700 136px '+serif,ivory,20);
 const end=T('有几盏是球场',W/2-24,536,'700 136px '+serif,ivory,20);
 g.shadowBlur=0;ball(end+44,514,24);g.shadowColor='rgba(4,10,30,.45)';g.shadowBlur=18;
 T('下班以后，去附近的俱乐部打一场',W/2,646,'300 39px '+sans,'rgba(251,241,220,.88)',7);
}else if(v=='b'){
 T('南伴球',W/2,330,'700 168px '+serif,ivory,26);
 g.shadowBlur=0;ball(W/2+322,166,27);g.shadowColor='rgba(4,10,30,.45)';g.shadowBlur=18;
 T('CLUB  SOCIAL  NIGHTS',W/2,440,'400 46px '+sans,ivory,12);
 g.fillStyle='rgba(251,241,220,.55)';g.fillRect(W/2-40,492,80,2);
 T('天一黑，球场就亮了',W/2,574,'600 46px '+serif,'rgba(251,241,220,.92)',14);
}else{
 // c（01-01 定稿方向）：所有者文案 + 两个标签；句读悬挂，汉字本身居中
 const head=(t,p,y)=>{const f='600 138px '+serif;g.font=f;g.letterSpacing='18px';const m=g.measureText(t).width-18;T(t+p,W/2-m/2,y,f,ivory,18,'left')};
 head('天黑了','，',372);head('球场亮了','。',556);
 g.shadowBlur=0;
 const wid=(t,f,ls)=>{g.font=f;g.letterSpacing=ls+'px';return g.measureText(t).width-ls};
 const f1='600 32px '+sans,f2='500 28px '+sans,t1='新上线',t2='CLUB SOCIAL NIGHT',w1=wid(t1,f1,6)+56,w2=wid(t2,f2,6)+56,gap=22,x=(W-w1-w2-gap)/2,y=642,hh=62;
 g.fillStyle='#CDEB3E';g.beginPath();g.roundRect(x,y,w1,hh,hh/2);g.fill();T(t1,x+28,y+43,f1,'#0B2236',6,'left');
 g.strokeStyle='rgba(251,241,220,.62)';g.lineWidth=2;g.beginPath();g.roundRect(x+w1+gap,y,w2,hh,hh/2);g.stroke();T(t2,x+w1+gap+28,y+41,f2,ivory,6,'left');
}
g.shadowBlur=0;
if(v=='c'){
 // 潜水落款 = 海报字标（marketing/footer.py mark，1.5 倍）+ 潜水网址（字距同 dive_url.py）
 const k=1.5,cy=1999;const dot=(x,y,r)=>{g.beginPath();g.arc(W/2+x*k,cy-26*k+y*k,r*k,0,7)};
 g.fillStyle='#C6EA3D';dot(-14,-4,11);g.fill();dot(6,8,7);g.fill();g.strokeStyle='#081429';g.lineWidth=2.5*k;g.stroke();
 g.shadowColor='rgba(4,10,30,.5)';g.shadowBlur=12;T('南伴球',W/2,cy+22*k,'700 60px '+sans,'#fff',21);g.shadowBlur=0;
 const parts=[['WWW',13],['.',13],['NANBANQI',2],['U',13],['.',13],['AP',13],['P',0]];
 g.font='400 24px "Avenir Next"';g.fillStyle='rgba(214,211,245,.42)';g.textAlign='left';
 const run=draw=>{let x=0;for(const[t,ls]of parts){g.letterSpacing=ls*1.5+'px';if(draw!==null)g.fillText(t,draw+x,H-52);x+=g.measureText(t).width}return x};
 run((W-run(null))/2);
}
else if(v=='a'){g.beginPath();g.fillStyle='#CDEB3E';g.arc(W/2-20,H-190,13,0,7);g.fill();g.beginPath();g.arc(W/2+8,H-174,8,0,7);g.fill();
 T('南伴球',W/2,H-108,'600 52px '+sans,ivory,18);}
if(v!='c')T(v=='a'?'MELBOURNE  ·  www.NanBanQiu.app':'MELBOURNE, AUSTRALIA  ·  www.NanBanQiu.app',W/2,H-56,'400 26px '+sans,'rgba(251,241,220,.72)',5);
return cv.toDataURL('image/jpeg',.94)},[src,v]);
fs.writeFileSync(O+'/aerial-'+v+'.jpg',Buffer.from(url.split(',')[1],'base64'))}await b.close()})();
