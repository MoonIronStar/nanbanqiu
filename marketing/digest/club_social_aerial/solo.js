// 用法：NODE_PATH=~/.cache/nbq-tests/node_modules node solo.js <底图> <输出.jpg>
// 底图是所有者 01-01 给的 1024×1536 生成稿（本机 marketing/hires/club-social/solo-source.webp，不进仓库）。
// 取舍：只留场景（y 560–1270），原稿的手写字、黄色装饰、仿 App 卡片、口号和非正式标志全部裁掉；天空按衔接处颜色补出，宋体左对齐重排，落款用「潜水落款」。
const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const [IN,OUT]=process.argv.slice(2);const src='data:image/webp;base64,'+fs.readFileSync(IN).toString('base64');
const b=await chromium.launch({channel:'chrome'});const p=await b.newPage();await p.setContent('<canvas id=c></canvas>');
const url=await p.evaluate(async src=>{
const im=new Image();im.src=src;await im.decode();
const W=1620,H=2160,k=W/1024,Y0=560,Y1=1270,sh=(Y1-Y0)*k,top=H-sh,cv=document.getElementById('c');cv.width=W;cv.height=H;
const g=cv.getContext('2d');g.imageSmoothingQuality='high';
// 天空：衔接行横向拉伸打底，向上渐变到深蓝
const row=document.createElement('canvas');row.width=8;row.height=1;row.getContext('2d').drawImage(im,0,Y0-10,1024,14,0,0,8,1);
g.drawImage(row,0,0,W,top+140);
const l=g.createLinearGradient(0,0,0,top+60);l.addColorStop(0,'rgba(22,34,82,1)');l.addColorStop(.55,'rgba(40,62,128,.8)');l.addColorStop(1,'rgba(60,80,150,0)');g.fillStyle=l;g.fillRect(0,0,W,top+60);
// 场景：上沿羽化接进天空
const sc=document.createElement('canvas');sc.width=W;sc.height=sh;const q=sc.getContext('2d');q.imageSmoothingQuality='high';
q.drawImage(im,0,Y0,1024,Y1-Y0,0,0,W,sh);q.globalCompositeOperation='destination-out';
const f=q.createLinearGradient(0,0,0,70);f.addColorStop(0,'rgba(0,0,0,1)');f.addColorStop(1,'rgba(0,0,0,0)');q.fillStyle=f;q.fillRect(0,0,W,70);
g.drawImage(sc,0,top);
// 颗粒只补在天空上，接近底图质感；整张略收饱和度
const d=g.getImageData(0,0,W,H),px=d.data;let seed=11;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
for(let y=0;y<H;y++){const a=y<top?1:Math.max(0,1-(y-top)/70);for(let x=0;x<W;x++){const i=(y*W+x)*4,n=(rnd()-.5)*13*a,m=px[i]*.3+px[i+1]*.59+px[i+2]*.11;
 for(let c=0;c<3;c++)px[i+c]=m+(px[i+c]-m)*.88+n}}
g.putImageData(d,0,0);
const b2=g.createLinearGradient(0,H-520,0,H);b2.addColorStop(0,'rgba(10,22,30,0)');b2.addColorStop(1,'rgba(10,22,30,.9)');g.fillStyle=b2;g.fillRect(0,H-520,W,520);
const ivory='#FBF3E2',serif='"Songti SC",serif',sans='"PingFang SC",sans-serif',X=138;
const T=(t,x,y,font,fill,ls=0)=>{g.font=font;g.fillStyle=fill;g.letterSpacing=ls+'px';g.textAlign='left';g.fillText(t,x,y);return g.measureText(t).width};
const w=T('新上线',X,200,'600 34px '+sans,'#E4F27A',8);g.fillStyle='rgba(251,243,226,.5)';g.fillRect(X+w+14,174,2,30);
T('CLUB SOCIAL NIGHT',X+w+42,199,'500 30px '+sans,'rgba(251,243,226,.86)',7);
T('一个人，',X,420,'700 148px '+serif,ivory,8);
T('也能打一晚上球。',X,614,'700 148px '+serif,ivory,8);
T('附近俱乐部的 Club Social，',X,748,'400 44px '+serif,'rgba(251,243,226,.9)',5);
T('几点开始、多少钱、能不能去，打开就知道。',X,822,'400 44px '+serif,'rgba(251,243,226,.9)',5);
// 潜水落款（同 aerial.js c 版）
const m=1.5,cy=1999;const dot=(x,y,r)=>{g.beginPath();g.arc(W/2+x*m,cy-26*m+y*m,r*m,0,7)};
g.fillStyle='#C6EA3D';dot(-14,-4,11);g.fill();dot(6,8,7);g.fill();g.strokeStyle='#12242A';g.lineWidth=2.5*m;g.stroke();
g.font='700 60px '+sans;g.letterSpacing='21px';g.fillStyle='#fff';g.fillText('南伴球',W/2-(g.measureText('南伴球').width-21)/2,cy+22*m);
const parts=[['WWW',13],['.',13],['NANBANQI',2],['U',13],['.',13],['AP',13],['P',0]];
g.font='400 24px "Avenir Next"';g.fillStyle='rgba(225,228,245,.5)';
const run=at=>{let x=0;for(const[t,ls]of parts){g.letterSpacing=ls*1.5+'px';if(at!==null)g.fillText(t,at+x,H-52);x+=g.measureText(t).width}return x};
run((W-run(null))/2);
return cv.toDataURL('image/jpeg',.94)},src);
fs.writeFileSync(OUT,Buffer.from(url.split(',')[1],'base64'));await b.close()})();
